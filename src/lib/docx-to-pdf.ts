import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

/**
 * Normaliza texto Unicode a caracteres 100% compatibles con WinAnsi (incluye tildes y ñ en español)
 * para garantizar que pdf-lib jamás falle al renderizar el PDF.
 */
function sanitizeWinAnsi(input: string): string {
  const mapped = input
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "*")
    .replace(/\u2026/g, "...")
    .replace(/\u2265/g, ">=")
    .replace(/\u2264/g, "<=")
    .replace(/\u00A0/g, " ")
    .replace(/\t/g, "    ");

  let result = "";
  for (let i = 0; i < mapped.length; i++) {
    const code = mapped.charCodeAt(i);
    if (
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 255) ||
      code === 10
    ) {
      result += mapped[i];
    } else {
      result += " ";
    }
  }
  return result;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number.parseInt(num, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : " ";
    });
}

function stripHtmlToText(html: string): string {
  return sanitizeWinAnsi(
    decodeHtmlEntities(
      html
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    )
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .trim();
}

interface ParsedCell {
  text: string;
  colSpan: number;
  isHeader: boolean;
  isBold: boolean;
}

type DocBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string; bold: boolean }
  | { type: "table"; rows: ParsedCell[][] };

function parseMammothHtml(html: string): DocBlock[] {
  const blocks: DocBlock[] = [];
  // Extraer bloques de nivel superior: tablas, encabezados, listas y párrafos
  const tokenRegex =
    /<table\b[^>]*>[\s\S]*?<\/table>|<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>|<p\b[^>]*>[\s\S]*?<\/p>|<li\b[^>]*>[\s\S]*?<\/li>/gi;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(html)) !== null) {
    const chunk = match[0];
    if (/^<table\b/i.test(chunk)) {
      const rows: ParsedCell[][] = [];
      const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let rowMatch: RegExpExecArray | null;
      while ((rowMatch = rowRegex.exec(chunk)) !== null) {
        const rowHtml = rowMatch[1];
        const cells: ParsedCell[] = [];
        const cellRegex = /<(t[dh])\b([^>]*)>([\s\S]*?)<\/\1>/gi;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRegex.exec(rowHtml)) !== null) {
          const tag = cellMatch[1].toLowerCase();
          const attrs = cellMatch[2];
          const inner = cellMatch[3];
          const spanMatch = attrs.match(/colspan=["']?(\d+)["']?/i);
          const colSpan = spanMatch ? Math.max(1, Number(spanMatch[1])) : 1;
          const text = stripHtmlToText(inner);
          const isBold =
            tag === "th" ||
            (/<strong>|<b>/i.test(inner) &&
              stripHtmlToText(inner.replace(/<(strong|b)[^>]*>[\s\S]*?<\/\1>/gi, "")).length === 0);
          cells.push({
            text,
            colSpan,
            isHeader: tag === "th",
            isBold,
          });
        }
        if (cells.length > 0) {
          rows.push(cells);
        }
      }
      if (rows.length > 0) {
        blocks.push({ type: "table", rows });
      }
    } else if (/^<h[1-6]\b/i.test(chunk)) {
      const text = stripHtmlToText(chunk);
      if (text) blocks.push({ type: "heading", text });
    } else if (/^<li\b/i.test(chunk)) {
      const text = stripHtmlToText(chunk);
      if (text) blocks.push({ type: "paragraph", text: `* ${text}`, bold: false });
    } else {
      const text = stripHtmlToText(chunk);
      if (!text) continue;
      const onlyBold =
        /<strong>|<b>/i.test(chunk) &&
        stripHtmlToText(
          chunk.replace(/<(strong|b)[^>]*>[\s\S]*?<\/\1>/gi, "")
        ).length === 0;
      const looksLikeSectionHeading =
        text.length <= 80 && (/^\d+\.\s+/.test(text) || (onlyBold && text === text.toUpperCase()));
      if (looksLikeSectionHeading) {
        blocks.push({ type: "heading", text });
      } else {
        blocks.push({ type: "paragraph", text, bold: onlyBold });
      }
    }
  }

  return blocks;
}

function wrapLine(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safeMax = Math.max(20, maxWidth);
  const hardLines = text.split("\n");
  const allLines: string[] = [];

  for (const part of hardLines) {
    const words = part.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (allLines.length > 0) allLines.push("");
      continue;
    }

    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= safeMax) {
        current = candidate;
      } else {
        if (current) allLines.push(current);
        if (font.widthOfTextAtSize(word, fontSize) > safeMax) {
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= safeMax) {
              chunk += ch;
            } else {
              if (chunk) allLines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) allLines.push(current);
  }

  return allLines.length > 0 ? allLines : [""];
}

function computeColumnWidths(
  rows: ParsedCell[][],
  totalCols: number,
  totalWidth: number
): number[] {
  // Calcular peso proporcional basado en longitud típica de texto por columna
  const colMaxLen = new Array<number>(totalCols).fill(4);
  for (const row of rows) {
    let colIdx = 0;
    for (const cell of row) {
      if (cell.colSpan === 1 && colIdx < totalCols) {
        const longestLine = cell.text
          .split("\n")
          .reduce((m, s) => Math.max(m, s.length), 0);
        colMaxLen[colIdx] = Math.max(colMaxLen[colIdx], Math.min(48, longestLine));
      }
      colIdx += cell.colSpan;
    }
  }

  // Ajustes ergonómicos por encabezados conocidos (N°, Cédula, Aportes, Escala)
  const firstRow = rows[0] ?? [];
  const weights = colMaxLen.map((len, idx) => {
    const h = (firstRow[idx]?.text ?? "").toLowerCase();
    if (h === "n°" || h === "n" || h === "no" || h === "#") return 4.5;
    if (h.includes("cedula") || h.includes("cédula")) return 13.5;
    if (h.includes("aporte") || h.includes("eval") || h.includes("prom") || h.includes("nota")) {
      return 8.5;
    }
    if (h.includes("escala")) return 10;
    if (h.includes("apellidos") || h.includes("nombres") || h.includes("estudiante")) {
      return Math.max(28, len * 1.15);
    }
    return Math.max(8, Math.min(36, len));
  });

  const sumWeights = weights.reduce((a, b) => a + b, 0) || totalCols;
  return weights.map((w) => (w / sumWeights) * totalWidth);
}

function isNumericOrShortBadge(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/^\d{1,3}$/.test(t)) return true;
  if (/^\d{1,2}(\.\d{1,2})?$/.test(t)) return true;
  if (/^(DAR|AAR|PAAR|NAAR|A|B|C|D)$/i.test(t)) return true;
  return false;
}

export interface ConvertDocxToPdfParams {
  title: string;
  originalFileName: string;
  extractedText: string;
  docxBuffer?: Buffer;
  deliverableTypeLabel: string;
  docenteName: string;
  docenteIdentification: string;
  academicArea: string;
  gradeCourse: string;
  academicPeriod: string;
}

/**
 * Convierte un archivo Word (.docx) en un PDF institucional de la Unidad Educativa San José
 * preservando tablas reales, columnas, encabezados y paginación limpia para sellado SHA-256.
 */
export async function convertDocxToInstitutionalPdf(
  params: ConvertDocxToPdfParams
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizeWinAnsi(params.title));
  pdfDoc.setAuthor(sanitizeWinAnsi(params.docenteName));
  pdfDoc.setCreator("SGDI-IA • Unidad Educativa San José (Guayaquil)");
  pdfDoc.setProducer("SGDI-IA Conversor Automático Word a PDF con Tablas");

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const crimson = rgb(0.596, 0.063, 0.094); // #981018
  const crimsonDark = rgb(0.478, 0.047, 0.075); // #7A0C13
  const gold = rgb(0.973, 0.816, 0.0); // #F8D000
  const textDark = rgb(0.122, 0.09, 0.094);
  const textMuted = rgb(0.42, 0.38, 0.39);
  const softBg = rgb(0.985, 0.965, 0.968);
  const labelBg = rgb(0.98, 0.955, 0.96);
  const warnBg = rgb(1, 0.953, 0.804);
  const okGreen = rgb(0.06, 0.38, 0.22);
  const borderCol = rgb(0.87, 0.79, 0.81);
  const white = rgb(1, 1, 1);

  const PAGE_W = 595.28; // A4
  const PAGE_H = 841.89;
  const MARGIN_X = 40;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const BOTTOM_LIMIT = 54;

  let logoImage = null;
  try {
    const logoBytes = await readFile(
      path.join(process.cwd(), "public", "logo-ue-sanjose.png")
    );
    logoImage = await pdfDoc.embedPng(logoBytes);
  } catch {
    logoImage = null;
  }

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);

  // Encabezado institucional página 1
  const bannerHeight = 72;
  page.drawRectangle({
    x: 0,
    y: PAGE_H - bannerHeight,
    width: PAGE_W,
    height: bannerHeight,
    color: crimson,
  });
  page.drawRectangle({
    x: 0,
    y: PAGE_H - bannerHeight - 5,
    width: PAGE_W,
    height: 5,
    color: gold,
  });

  let headerTextX = MARGIN_X;
  if (logoImage) {
    const dims = logoImage.scaleToFit(48, 54);
    page.drawImage(logoImage, {
      x: MARGIN_X,
      y: PAGE_H - bannerHeight + (bannerHeight - dims.height) / 2,
      width: dims.width,
      height: dims.height,
    });
    headerTextX = MARGIN_X + dims.width + 12;
  }

  page.drawText("UNIDAD EDUCATIVA SAN JOSE - GUAYAQUIL", {
    x: headerTextX,
    y: PAGE_H - 25,
    size: 9,
    font: fontBold,
    color: gold,
  });

  const safeTitle = sanitizeWinAnsi(params.title).slice(0, 74);
  page.drawText(safeTitle, {
    x: headerTextX,
    y: PAGE_H - 43,
    size: 12.5,
    font: fontBold,
    color: white,
  });

  const dateEc = new Intl.DateTimeFormat("es-EC", {
    timeZone: "America/Guayaquil",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  page.drawText(
    sanitizeWinAnsi(
      `${params.deliverableTypeLabel} • ${params.academicArea} • ${params.gradeCourse} • Sellado PDF: ${dateEc}`
    ).slice(0, 100),
    {
      x: headerTextX,
      y: PAGE_H - 59,
      size: 8,
      font: fontRegular,
      color: rgb(0.99, 0.93, 0.94),
    }
  );

  let cursorY = PAGE_H - bannerHeight - 20;

  const addNewPage = () => {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    page.drawRectangle({
      x: 0,
      y: PAGE_H - 26,
      width: PAGE_W,
      height: 26,
      color: crimson,
    });
    page.drawRectangle({
      x: 0,
      y: PAGE_H - 29,
      width: PAGE_W,
      height: 3,
      color: gold,
    });
    page.drawText(
      sanitizeWinAnsi(`UNIDAD EDUCATIVA SAN JOSE • ${params.title.slice(0, 68)}`),
      {
        x: MARGIN_X,
        y: PAGE_H - 17,
        size: 8,
        font: fontBold,
        color: white,
      }
    );
    cursorY = PAGE_H - 48;
  };

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < BOTTOM_LIMIT) {
      addNewPage();
    }
  };

  // Extraer estructura rica (tablas + párrafos) con mammoth si contamos con el buffer .docx
  let blocks: DocBlock[] = [];
  if (params.docxBuffer) {
    try {
      const { value: html } = await mammoth.convertToHtml({
        buffer: params.docxBuffer,
      });
      blocks = parseMammothHtml(html);
    } catch {
      blocks = [];
    }
  }

  // Fallback a texto plano si no había buffer .docx o mammoth devolvió vacío
  if (blocks.length === 0) {
    const rawParas = sanitizeWinAnsi(params.extractedText)
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    blocks = rawParas.map((text) => ({
      type:
        text.length <= 75 && (text === text.toUpperCase() || /^\d+\.\s+/.test(text))
          ? "heading"
          : "paragraph",
      text,
      bold: false,
    }));
  }

  // Filtrar tabla de membrete superior repetido (el PDF ya dibujó el membrete institucional con escudo)
  let firstTableChecked = false;
  for (const block of blocks) {
    if (block.type === "heading") {
      cursorY -= 4;
      const wrapped = wrapLine(block.text, fontBold, 10, CONTENT_W);
      for (const line of wrapped) {
        ensureSpace(15);
        page.drawText(line, {
          x: MARGIN_X,
          y: cursorY,
          size: 10,
          font: fontBold,
          color: crimson,
        });
        cursorY -= 14;
      }
      cursorY -= 2;
      continue;
    }

    if (block.type === "paragraph") {
      const font = block.bold ? fontBold : fontRegular;
      const fontSize = 9;
      const lineHeight = 13;
      const wrapped = wrapLine(block.text, font, fontSize, CONTENT_W);
      for (const line of wrapped) {
        ensureSpace(lineHeight + 3);
        page.drawText(line, {
          x: MARGIN_X,
          y: cursorY,
          size: fontSize,
          font,
          color: textDark,
        });
        cursorY -= lineHeight;
      }
      cursorY -= 4;
      continue;
    }

    // Bloque de tabla real
    const rows = block.rows;
    const flatText = rows
      .flat()
      .map((c) => c.text)
      .join(" ")
      .toLowerCase();

    if (!firstTableChecked) {
      firstTableChecked = true;
      if (
        flatText.includes("unidad educativa san jos") &&
        (flatText.includes("sociedad de beneficencia") ||
          flatText.includes("formato oficial sgdi-ia") ||
          rows.length <= 2)
      ) {
        continue;
      }
    }

    // Detectar tabla de firmas al pie (contiene líneas de guiones bajos _____)
    const isSignatureTable = rows.some((r) =>
      r.some((c) => /_{6,}/.test(c.text))
    );
    if (isSignatureTable) {
      const sigCols = Math.max(1, rows[0]?.length ?? 2);
      const colW = CONTENT_W / sigCols;
      ensureSpace(64);
      cursorY -= 16;
      const baseSigY = cursorY;

      for (let cIdx = 0; cIdx < sigCols; cIdx++) {
        const cellLines = (rows[0]?.[cIdx]?.text ?? "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        const cx = MARGIN_X + cIdx * colW;
        // Línea de firma limpia
        page.drawLine({
          start: { x: cx + 28, y: baseSigY },
          end: { x: cx + colW - 28, y: baseSigY },
          thickness: 0.9,
          color: crimson,
        });
        let ly = baseSigY - 13;
        const textOnly = cellLines.filter((l) => !/^_{4,}$/.test(l));
        textOnly.forEach((line, lIdx) => {
          const f = lIdx === 0 ? fontBold : fontRegular;
          const sz = lIdx === 0 ? 8.8 : 7.8;
          const w = f.widthOfTextAtSize(line, sz);
          page.drawText(line, {
            x: cx + Math.max(6, (colW - w) / 2),
            y: ly,
            size: sz,
            font: f,
            color: lIdx === 0 ? textDark : textMuted,
          });
          ly -= 11;
        });
      }
      cursorY = baseSigY - 46;
      continue;
    }

    // Calcular total de columnas efectivas de la tabla
    const totalCols = rows.reduce(
      (maxC, r) =>
        Math.max(
          maxC,
          r.reduce((sum, cell) => sum + cell.colSpan, 0)
        ),
      1
    );

    // Detectar si es tabla clave-valor (etiquetas terminadas en ":") o tabla con encabezado carmesí
    const isKeyValueTable =
      (totalCols === 2 || totalCols === 4) &&
      rows.every((r) => (r[0]?.text ?? "").trim().endsWith(":"));

    const colWidths = computeColumnWidths(rows, totalCols, CONTENT_W);
    const cellFontSize = totalCols >= 7 ? 7.8 : totalCols >= 4 ? 8.2 : 8.8;
    const cellLineHeight = totalCols >= 7 ? 10.5 : 11.5;
    const cellPadX = totalCols >= 7 ? 4 : 6;
    const cellPadY = 4.5;

    const measureRow = (row: ParsedCell[], isHeaderRow: boolean) => {
      let colIdx = 0;
      let maxLines = 1;
      const wrappedCells: Array<{
        x: number;
        width: number;
        lines: string[];
        cell: ParsedCell;
        colIdx: number;
      }> = [];

      for (const cell of row) {
        let cellW = 0;
        for (let s = 0; s < cell.colSpan && colIdx + s < totalCols; s++) {
          cellW += colWidths[colIdx + s];
        }
        const xOffset = colWidths
          .slice(0, colIdx)
          .reduce((a, b) => a + b, 0);
        const font =
          isHeaderRow || cell.isBold || (isKeyValueTable && colIdx % 2 === 0)
            ? fontBold
            : fontRegular;
        const lines = wrapLine(
          cell.text,
          font,
          cellFontSize,
          cellW - cellPadX * 2
        );
        maxLines = Math.max(maxLines, lines.length);
        wrappedCells.push({ x: MARGIN_X + xOffset, width: cellW, lines, cell, colIdx });
        colIdx += cell.colSpan;
      }

      const rowHeight = maxLines * cellLineHeight + cellPadY * 2;
      return { rowHeight, wrappedCells };
    };

    const drawTableRow = (
      row: ParsedCell[],
      rowIndex: number,
      isHeaderRow: boolean
    ) => {
      const { rowHeight, wrappedCells } = measureRow(row, isHeaderRow);
      const rowBottomY = cursorY - rowHeight;

      // Detectar fila de alerta (nota baja PAAR/NAAR)
      const isAlertRow =
        !isHeaderRow &&
        !isKeyValueTable &&
        row.some((c) => /^(PAAR|NAAR)$/i.test(c.text.trim()));

      for (const item of wrappedCells) {
        const isKvLabel = isKeyValueTable && item.colIdx % 2 === 0;
        let fill = white;
        if (isHeaderRow) fill = crimson;
        else if (isKvLabel) fill = labelBg;
        else if (isAlertRow) fill = warnBg;
        else if (!isKeyValueTable && rowIndex % 2 === 0) fill = softBg;

        page.drawRectangle({
          x: item.x,
          y: rowBottomY,
          width: item.width,
          height: rowHeight,
          color: fill,
          borderColor: borderCol,
          borderWidth: 0.5,
        });

        const font =
          isHeaderRow || item.cell.isBold || isKvLabel
            ? fontBold
            : fontRegular;

        let textColor = textDark;
        if (isHeaderRow) textColor = white;
        else if (isKvLabel) textColor = crimson;
        else if (
          !isKeyValueTable &&
          item.colIdx === 0 &&
          /^\d+$/.test(item.cell.text.trim())
        ) {
          textColor = crimson;
        } else if (isAlertRow && /^\d+\.\d{2}$/.test(item.cell.text.trim())) {
          textColor = crimson;
        } else if (
          !isKeyValueTable &&
          item.colIdx === totalCols - 2 &&
          /^\d+\.\d{2}$/.test(item.cell.text.trim())
        ) {
          const val = Number.parseFloat(item.cell.text);
          textColor = val < 7 ? crimson : okGreen;
        }

        const shouldCenter =
          (isHeaderRow && item.width < 85) ||
          (!isKeyValueTable && isNumericOrShortBadge(item.cell.text));

        // Centrar verticalmente las líneas dentro de la celda
        const textBlockH = item.lines.length * cellLineHeight;
        let textY =
          rowBottomY +
          (rowHeight + textBlockH) / 2 -
          cellLineHeight +
          2.2;

        for (const line of item.lines) {
          const lineW = font.widthOfTextAtSize(line, cellFontSize);
          const drawX = shouldCenter
            ? item.x + Math.max(cellPadX, (item.width - lineW) / 2)
            : item.x + cellPadX;
          page.drawText(line, {
            x: drawX,
            y: textY,
            size: cellFontSize,
            font,
            color: textColor,
          });
          textY -= cellLineHeight;
        }
      }

      cursorY = rowBottomY;
    };

    const hasHeaderRow = !isKeyValueTable && rows.length >= 2;

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const isHdr = hasHeaderRow && rIdx === 0;
      const { rowHeight } = measureRow(rows[rIdx], isHdr);

      if (cursorY - rowHeight < BOTTOM_LIMIT) {
        addNewPage();
        // Repetir fila de encabezado en nueva página si es tabla de datos
        if (hasHeaderRow && rIdx > 0) {
          drawTableRow(rows[0], 0, true);
        }
      }

      drawTableRow(rows[rIdx], rIdx, isHdr);
    }

    cursorY -= 10;
  }

  // Numeración de páginas y pie institucional en todas las páginas
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 36 },
      end: { x: PAGE_W - MARGIN_X, y: 36 },
      thickness: 0.6,
      color: borderCol,
    });
    p.drawText(
      "SGDI-IA • Unidad Educativa San Jose (Guayaquil) • PDF Institucional Protegido con Integridad SHA-256",
      {
        x: MARGIN_X,
        y: 23,
        size: 7.4,
        font: fontRegular,
        color: textMuted,
      }
    );
    const pageLabel = `Pagina ${idx + 1} de ${totalPages}`;
    const labelW = fontBold.widthOfTextAtSize(pageLabel, 7.6);
    p.drawText(pageLabel, {
      x: PAGE_W - MARGIN_X - labelW,
      y: 23,
      size: 7.6,
      font: fontBold,
      color: crimsonDark,
    });
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
