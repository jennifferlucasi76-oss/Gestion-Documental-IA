import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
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

function wrapLine(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Si una sola palabra supera el ancho máximo, trocearla suavemente
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface ConvertDocxToPdfParams {
  title: string;
  originalFileName: string;
  extractedText: string;
  deliverableTypeLabel: string;
  docenteName: string;
  docenteIdentification: string;
  academicArea: string;
  gradeCourse: string;
  academicPeriod: string;
}

/**
 * Convierte el contenido extraído de un Word (.docx) en un PDF institucional
 * de la Unidad Educativa San José listo para almacenamiento sellado con SHA-256.
 */
export async function convertDocxToInstitutionalPdf(
  params: ConvertDocxToPdfParams
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizeWinAnsi(params.title));
  pdfDoc.setAuthor(sanitizeWinAnsi(params.docenteName));
  pdfDoc.setCreator("SGDI-IA • Unidad Educativa San José (Guayaquil)");
  pdfDoc.setProducer("SGDI-IA Conversor Automático Word a PDF");

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const crimson = rgb(0.596, 0.063, 0.094); // #981018
  const crimsonDark = rgb(0.478, 0.047, 0.075); // #7A0C13
  const gold = rgb(0.973, 0.816, 0.0); // #F8D000
  const textDark = rgb(0.122, 0.09, 0.094);
  const textMuted = rgb(0.42, 0.38, 0.39);
  const softBg = rgb(0.985, 0.965, 0.968);
  const borderCol = rgb(0.89, 0.82, 0.84);

  const PAGE_W = 595.28; // A4
  const PAGE_H = 841.89;
  const MARGIN_X = 48;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const BOTTOM_LIMIT = 58;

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
  const bannerHeight = 76;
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
    const dims = logoImage.scaleToFit(50, 56);
    page.drawImage(logoImage, {
      x: MARGIN_X,
      y: PAGE_H - bannerHeight + (bannerHeight - dims.height) / 2,
      width: dims.width,
      height: dims.height,
    });
    headerTextX = MARGIN_X + dims.width + 14;
  }

  page.drawText("UNIDAD EDUCATIVA SAN JOSE - GUAYAQUIL", {
    x: headerTextX,
    y: PAGE_H - 28,
    size: 9.5,
    font: fontBold,
    color: gold,
  });

  const safeTitle = sanitizeWinAnsi(params.title).slice(0, 72);
  page.drawText(safeTitle, {
    x: headerTextX,
    y: PAGE_H - 47,
    size: 13.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText(
    sanitizeWinAnsi(
      `Documento convertido automaticamente de Word (.docx) a PDF oficial • ${params.deliverableTypeLabel}`
    ),
    {
      x: headerTextX,
      y: PAGE_H - 63,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.99, 0.93, 0.94),
    }
  );

  // Caja de metadatos del entregable
  let cursorY = PAGE_H - bannerHeight - 24;
  const metaBoxHeight = 68;
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - metaBoxHeight,
    width: CONTENT_W,
    height: metaBoxHeight,
    color: softBg,
    borderColor: borderCol,
    borderWidth: 1,
  });

  const dateEc = new Intl.DateTimeFormat("es-EC", {
    timeZone: "America/Guayaquil",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  const metaLines: Array<[string, string, string, string]> = [
    [
      "Docente:",
      `${params.docenteName} (C.I. ${params.docenteIdentification})`,
      "Area:",
      params.academicArea,
    ],
    [
      "Curso / Paralelo:",
      params.gradeCourse,
      "Periodo:",
      params.academicPeriod,
    ],
    [
      "Archivo origen:",
      params.originalFileName,
      "Sellado PDF:",
      dateEc,
    ],
  ];

  let metaY = cursorY - 17;
  for (const [k1, v1, k2, v2] of metaLines) {
    page.drawText(sanitizeWinAnsi(k1), {
      x: MARGIN_X + 10,
      y: metaY,
      size: 8.5,
      font: fontBold,
      color: crimsonDark,
    });
    page.drawText(sanitizeWinAnsi(v1).slice(0, 40), {
      x: MARGIN_X + 82,
      y: metaY,
      size: 8.5,
      font: fontRegular,
      color: textDark,
    });
    page.drawText(sanitizeWinAnsi(k2), {
      x: MARGIN_X + CONTENT_W / 2 + 12,
      y: metaY,
      size: 8.5,
      font: fontBold,
      color: crimsonDark,
    });
    page.drawText(sanitizeWinAnsi(v2).slice(0, 32), {
      x: MARGIN_X + CONTENT_W / 2 + 74,
      y: metaY,
      size: 8.5,
      font: fontRegular,
      color: textDark,
    });
    metaY -= 19;
  }

  cursorY = cursorY - metaBoxHeight - 22;

  // Contenido textual del Word renderizado con paginación limpia
  const rawParagraphs = sanitizeWinAnsi(params.extractedText)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < BOTTOM_LIMIT) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      // Barra superior ligera en páginas siguientes
      page.drawRectangle({
        x: 0,
        y: PAGE_H - 28,
        width: PAGE_W,
        height: 28,
        color: crimson,
      });
      page.drawRectangle({
        x: 0,
        y: PAGE_H - 31,
        width: PAGE_W,
        height: 3,
        color: gold,
      });
      page.drawText(
        sanitizeWinAnsi(
          `UNIDAD EDUCATIVA SAN JOSE • ${params.title.slice(0, 65)}`
        ),
        {
          x: MARGIN_X,
          y: PAGE_H - 18,
          size: 8.5,
          font: fontBold,
          color: rgb(1, 1, 1),
        }
      );
      cursorY = PAGE_H - 54;
    }
  };

  for (const para of rawParagraphs) {
    const isHeading =
      para.length <= 75 &&
      (para === para.toUpperCase() || /^\d+\.\s+/.test(para));
    const font = isHeading ? fontBold : fontRegular;
    const fontSize = isHeading ? 10.5 : 9.8;
    const lineHeight = isHeading ? 15 : 14;
    const color = isHeading ? crimsonDark : textDark;

    if (isHeading) {
      cursorY -= 4;
    }

    const wrapped = wrapLine(para, font, fontSize, CONTENT_W);
    for (const line of wrapped) {
      ensureSpace(lineHeight + 4);
      page.drawText(line, {
        x: MARGIN_X,
        y: cursorY,
        size: fontSize,
        font,
        color,
      });
      cursorY -= lineHeight;
    }
    cursorY -= 5;
  }

  // Numeración de páginas y pie institucional en todas las páginas
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 38 },
      end: { x: PAGE_W - MARGIN_X, y: 38 },
      thickness: 0.6,
      color: borderCol,
    });
    p.drawText(
      "SGDI-IA • Unidad Educativa San Jose (Guayaquil) • PDF Institucional Protegido con Integridad SHA-256",
      {
        x: MARGIN_X,
        y: 25,
        size: 7.5,
        font: fontRegular,
        color: textMuted,
      }
    );
    const pageLabel = `Pagina ${idx + 1} de ${totalPages}`;
    const labelW = fontBold.widthOfTextAtSize(pageLabel, 7.8);
    p.drawText(pageLabel, {
      x: PAGE_W - MARGIN_X - labelW,
      y: 25,
      size: 7.8,
      font: fontBold,
      color: crimsonDark,
    });
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
