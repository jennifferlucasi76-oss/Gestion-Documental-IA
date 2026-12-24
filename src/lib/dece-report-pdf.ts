import "server-only";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

function toWinAnsi(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "*")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA1-\xFF]/g, " ");
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = toWinAnsi(text).trim();
  if (!safe) return [""];

  const out: string[] = [];
  for (const rawParagraph of safe.split("\n")) {
    const words = rawParagraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push("");
      continue;
    }
    let current = "";
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) out.push(current);
        current = w;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

export interface DeceReportPdfInput {
  reportCode: string;
  emissionDateLabel: string;
  docenteName: string;
  docenteIdentification: string;
  studentName: string;
  studentIdNumber: string | null;
  gradeCourse: string;
  categoryLabel: string;
  priorityLabel: string;
  summary: string;
  recommendations: string;
  linkedDocumentTitle: string | null;
}

export async function generateDeceReportPdf(
  input: DeceReportPdfInput
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Reporte DECE ${input.reportCode} - ${input.studentName}`);
  pdfDoc.setAuthor(input.docenteName);
  pdfDoc.setSubject("Reporte Oficial de Seguimiento Estudiantil (DECE)");
  pdfDoc.setCreator("SGDI-IA - Unidad Educativa San José (Guayaquil)");

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;

  const crimson = rgb(152 / 255, 16 / 255, 24 / 255);
  const crimsonDeep = rgb(110 / 255, 10 / 255, 16 / 255);
  const gold = rgb(248 / 255, 208 / 255, 0);
  const softBg = rgb(252 / 255, 246 / 255, 247 / 255);
  const borderCol = rgb(228 / 255, 210 / 255, 214 / 255);
  const darkText = rgb(31 / 255, 23 / 255, 24 / 255);
  const mutedText = rgb(94 / 255, 74 / 255, 78 / 255);
  const white = rgb(1, 1, 1);

  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  // 1. Encabezado carmesí + franja dorada
  const bannerHeight = 86;
  const bannerY = pageHeight - margin - bannerHeight;
  page.drawRectangle({
    x: margin,
    y: bannerY,
    width: contentWidth,
    height: bannerHeight,
    color: crimson,
  });

  // Logo institucional
  let textStartX = margin + 16;
  const logoPath = path.join(process.cwd(), "public", "logo-ue-sanjose.png");
  if (fs.existsSync(logoPath)) {
    try {
      const logoBytes = fs.readFileSync(logoPath);
      const logoImg = await pdfDoc.embedPng(logoBytes);
      const logoW = 48;
      const logoH = 56;
      page.drawImage(logoImg, {
        x: margin + 16,
        y: bannerY + (bannerHeight - logoH) / 2,
        width: logoW,
        height: logoH,
      });
      textStartX = margin + 78;
    } catch {
      // Continuar sin imagen si fallara lectura
    }
  }

  page.drawText(toWinAnsi("UNIDAD EDUCATIVA SAN JOSÉ — GUAYAQUIL"), {
    x: textStartX,
    y: bannerY + 58,
    size: 11,
    font: fontBold,
    color: gold,
  });
  page.drawText(
    toWinAnsi("REPORTE OFICIAL DE SEGUIMIENTO ESTUDIANTIL (DECE)"),
    {
      x: textStartX,
      y: bannerY + 37,
      size: 13,
      font: fontBold,
      color: white,
    }
  );
  page.drawText(
    toWinAnsi(
      `Expediente: ${input.reportCode}   |   Emitido: ${input.emissionDateLabel}   |   Reserva LOPDP`
    ),
    {
      x: textStartX,
      y: bannerY + 17,
      size: 8.5,
      font: fontRegular,
      color: rgb(253 / 255, 232 / 255, 234 / 255),
    }
  );

  // Franja dorada
  const stripeH = 18;
  const stripeY = bannerY - stripeH;
  page.drawRectangle({
    x: margin,
    y: stripeY,
    width: contentWidth,
    height: stripeH,
    color: gold,
  });
  page.drawText(
    toWinAnsi(
      'Sociedad de Beneficencia de Señoras de Guayaquil  •  "Dios es Amor"  •  Documento Oficial SGDI-IA'
    ),
    {
      x: margin + 14,
      y: stripeY + 5,
      size: 8,
      font: fontBold,
      color: crimsonDeep,
    }
  );

  let cursorY = stripeY - 22;

  // 2. Sección 1: Datos Generales del Reporte
  page.drawText(toWinAnsi("1. DATOS GENERALES DEL SEGUIMIENTO"), {
    x: margin,
    y: cursorY,
    size: 10.5,
    font: fontBold,
    color: crimson,
  });
  cursorY -= 12;

  const metaRows: Array<[string, string, string, string]> = [
    [
      "Estudiante:",
      input.studentName,
      "Cédula Est.:",
      input.studentIdNumber || "Registrada en padrón",
    ],
    [
      "Curso / Paralelo:",
      input.gradeCourse,
      "Expediente:",
      input.reportCode,
    ],
    [
      "Docente Reportante:",
      `${input.docenteName}${input.docenteIdentification ? ` (CI ${input.docenteIdentification})` : ""}`,
      "Motivo:",
      input.categoryLabel,
    ],
    [
      "Prioridad de Alerta:",
      input.priorityLabel,
      "Respaldo:",
      input.linkedDocumentTitle || "Reporte pedagógico directo",
    ],
  ];

  const colWidths = [102, 186, 76, contentWidth - 102 - 186 - 76];
  const rowH = 26;

  for (const [k1, v1, k2, v2] of metaRows) {
    cursorY -= rowH;
    let x = margin;
    const cells = [
      { txt: k1, w: colWidths[0], bold: true, bg: softBg, col: crimson },
      { txt: v1, w: colWidths[1], bold: false, bg: white, col: darkText },
      { txt: k2, w: colWidths[2], bold: true, bg: softBg, col: crimson },
      { txt: v2, w: colWidths[3], bold: false, bg: white, col: darkText },
    ];
    for (const c of cells) {
      page.drawRectangle({
        x,
        y: cursorY,
        width: c.w,
        height: rowH,
        color: c.bg,
        borderColor: borderCol,
        borderWidth: 0.7,
      });
      const lines = wrapText(
        c.txt,
        c.bold ? fontBold : fontRegular,
        8.2,
        c.w - 10
      ).slice(0, 2);
      lines.forEach((ln, idx) => {
        page.drawText(ln, {
          x: x + 5,
          y: cursorY + rowH - 10.5 - idx * 9.5,
          size: 8.2,
          font: c.bold ? fontBold : fontRegular,
          color: c.col,
        });
      });
      x += c.w;
    }
  }

  cursorY -= 24;

  // 3. Sección 2: Observación Docente
  page.drawText(
    toWinAnsi("2. DESCRIPCIÓN DE LA SITUACIÓN Y OBSERVACIÓN DOCENTE"),
    {
      x: margin,
      y: cursorY,
      size: 10.5,
      font: fontBold,
      color: crimson,
    }
  );
  cursorY -= 10;

  const summaryLines = wrapText(
    input.summary,
    fontRegular,
    9.5,
    contentWidth - 24
  ).slice(0, 14);
  const summaryBoxH = Math.max(66, summaryLines.length * 13.5 + 20);
  cursorY -= summaryBoxH;

  page.drawRectangle({
    x: margin,
    y: cursorY,
    width: contentWidth,
    height: summaryBoxH,
    color: softBg,
    borderColor: borderCol,
    borderWidth: 0.8,
  });
  summaryLines.forEach((ln, i) => {
    page.drawText(ln, {
      x: margin + 12,
      y: cursorY + summaryBoxH - 16 - i * 13.5,
      size: 9.5,
      font: fontRegular,
      color: darkText,
    });
  });

  cursorY -= 24;

  // 4. Sección 3: Acciones Pedagógicas y Recomendaciones
  page.drawText(
    toWinAnsi("3. ACCIONES PEDAGÓGICAS APLICADAS Y RECOMENDACIONES"),
    {
      x: margin,
      y: cursorY,
      size: 10.5,
      font: fontBold,
      color: crimson,
    }
  );
  cursorY -= 10;

  const recLines = wrapText(
    input.recommendations,
    fontRegular,
    9.5,
    contentWidth - 24
  ).slice(0, 10);
  const recBoxH = Math.max(54, recLines.length * 13.5 + 20);
  cursorY -= recBoxH;

  page.drawRectangle({
    x: margin,
    y: cursorY,
    width: contentWidth,
    height: recBoxH,
    color: white,
    borderColor: borderCol,
    borderWidth: 0.8,
  });
  recLines.forEach((ln, i) => {
    page.drawText(ln, {
      x: margin + 12,
      y: cursorY + recBoxH - 16 - i * 13.5,
      size: 9.5,
      font: fontRegular,
      color: darkText,
    });
  });

  cursorY -= 22;

  // 5. Nota institucional LOPDP
  const lopdpText =
    "AVISO DE CONFIDENCIALIDAD (LOPDP): Este reporte oficial ha sido generado por el docente tutor en el sistema SGDI-IA y remitido a Secretaría General para su despacho autorizado al representante legal del estudiante. Su contenido es confidencial y está protegido mediante verificación criptográfica SHA-256 y control de acceso por roles (RLS).";
  const lopdpLines = wrapText(lopdpText, fontRegular, 8.2, contentWidth - 20);
  const lopdpH = lopdpLines.length * 11.5 + 16;
  cursorY -= lopdpH;

  page.drawRectangle({
    x: margin,
    y: cursorY,
    width: contentWidth,
    height: lopdpH,
    color: rgb(255 / 255, 250 / 255, 232 / 255),
    borderColor: rgb(230 / 255, 198 / 255, 92 / 255),
    borderWidth: 0.8,
  });
  lopdpLines.forEach((ln, i) => {
    page.drawText(ln, {
      x: margin + 10,
      y: cursorY + lopdpH - 13 - i * 11.5,
      size: 8.2,
      font: i === 0 ? fontBold : fontRegular,
      color: rgb(90 / 255, 65 / 255, 0),
    });
  });

  // 6. Bloque de firmas en la parte inferior
  const sigY = Math.min(cursorY - 58, 128);
  const leftCenter = margin + contentWidth * 0.25;
  const rightCenter = margin + contentWidth * 0.75;

  const drawSignature = (cx: number, name: string, role: string) => {
    page.drawLine({
      start: { x: cx - 95, y: sigY + 26 },
      end: { x: cx + 95, y: sigY + 26 },
      thickness: 0.9,
      color: crimson,
    });
    const safeName = toWinAnsi(name);
    const safeRole = toWinAnsi(role);
    const nw = fontBold.widthOfTextAtSize(safeName, 9.2);
    const rw = fontRegular.widthOfTextAtSize(safeRole, 8);
    page.drawText(safeName, {
      x: cx - nw / 2,
      y: sigY + 12,
      size: 9.2,
      font: fontBold,
      color: darkText,
    });
    page.drawText(safeRole, {
      x: cx - rw / 2,
      y: sigY,
      size: 8,
      font: fontRegular,
      color: mutedText,
    });
  };

  drawSignature(
    leftCenter,
    input.docenteName,
    `Docente Responsable${input.docenteIdentification ? ` • CI ${input.docenteIdentification}` : ""}`
  );
  drawSignature(
    rightCenter,
    "Secretaría General / DECE",
    "Unidad Educativa San José — Guayaquil"
  );

  // Pie de página
  page.drawLine({
    start: { x: margin, y: 42 },
    end: { x: pageWidth - margin, y: 42 },
    thickness: 0.6,
    color: borderCol,
  });
  page.drawText(
    toWinAnsi(
      `SGDI-IA • Unidad Educativa San José (Guayaquil) • Expediente ${input.reportCode} • Integridad SHA-256`
    ),
    {
      x: margin,
      y: 28,
      size: 7.5,
      font: fontRegular,
      color: mutedText,
    }
  );

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
