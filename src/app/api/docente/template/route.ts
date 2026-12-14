import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { createClient } from "@/lib/supabase/server";

const CRIMSON = "981018";
const CRIMSON_DARK = "7A0C13";
const GOLD = "F8D000";
const SOFT_BG = "FDF7F7";
const BORDER_COLOR = "DEC9CC";

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: BORDER_COLOR,
};

const ALL_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
};

function makeCell(
  text: string,
  options?: {
    bold?: boolean;
    color?: string;
    fill?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    widthPct?: number;
    fontSize?: number;
  }
): TableCell {
  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    width: options?.widthPct
      ? { size: options.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    shading: options?.fill
      ? { type: ShadingType.CLEAR, color: "auto", fill: options.fill }
      : undefined,
    borders: ALL_BORDERS,
    margins: { top: 90, bottom: 90, left: 120, right: 120 },
    children: [
      new Paragraph({
        alignment: options?.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text,
            bold: options?.bold ?? false,
            color: options?.color ?? "1F1718",
            size: (options?.fontSize ?? 10) * 2,
            font: "Calibri",
          }),
        ],
      }),
    ],
  });
}

async function buildInstitutionalHeader(
  docTitle: string,
  subtitle: string
): Promise<Table> {
  let logoBuffer: Buffer | null = null;
  try {
    logoBuffer = await readFile(
      path.join(process.cwd(), "public", "logo-ue-sanjose.png")
    );
  } catch {
    logoBuffer = null;
  }

  const noBorders = {
    top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  };

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 18, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, color: "auto", fill: CRIMSON },
            borders: noBorders,
            margins: { top: 120, bottom: 120, left: 120, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: logoBuffer
                  ? [
                      new ImageRun({
                        type: "png",
                        data: logoBuffer,
                        transformation: { width: 58, height: 66 },
                      }),
                    ]
                  : [
                      new TextRun({
                        text: "UE SAN JOSÉ",
                        bold: true,
                        color: GOLD,
                        size: 20,
                        font: "Calibri",
                      }),
                    ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 82, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, color: "auto", fill: CRIMSON },
            borders: noBorders,
            margins: { top: 120, bottom: 120, left: 100, right: 140 },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: "UNIDAD EDUCATIVA SAN JOSÉ — GUAYAQUIL",
                    bold: true,
                    color: GOLD,
                    size: 19,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 40, after: 40 },
                children: [
                  new TextRun({
                    text: docTitle,
                    bold: true,
                    color: "FFFFFF",
                    size: 28,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: subtitle,
                    color: "FCEEEF",
                    size: 18,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 2,
            shading: { type: ShadingType.CLEAR, color: "auto", fill: GOLD },
            borders: noBorders,
            margins: { top: 40, bottom: 40, left: 140, right: 140 },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: "Formato Oficial SGDI-IA • Complete este documento en Word (.docx) y súbalo directamente: el sistema lo convertirá automáticamente a PDF institucional sellado con SHA-256.",
                    bold: true,
                    color: "594300",
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function makeSectionTitle(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 220, after: 100 },
    children: [
      new TextRun({
        text,
        bold: true,
        color: CRIMSON_DARK,
        size: 22,
        font: "Calibri",
      }),
    ],
  });
}

function makeSignatureTable(): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("ELABORADO POR (DOCENTE)", {
            bold: true,
            color: "FFFFFF",
            fill: CRIMSON_DARK,
            align: AlignmentType.CENTER,
            widthPct: 50,
            fontSize: 9.5,
          }),
          makeCell("REVISADO Y APROBADO POR (COORDINADOR DE ÁREA)", {
            bold: true,
            color: "FFFFFF",
            fill: CRIMSON_DARK,
            align: AlignmentType.CENTER,
            widthPct: 50,
            fontSize: 9.5,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("\n\nFirma: ____________________________\nNombre:\nC.I.:", {
            widthPct: 50,
            fontSize: 9.5,
          }),
          makeCell("\n\nFirma: ____________________________\nNombre:\nFecha de aprobación:", {
            widthPct: 50,
            fontSize: 9.5,
          }),
        ],
      }),
    ],
  });
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const type = request.nextUrl.searchParams.get("type") || "planificacion";

  let fileName = "Formato_Planificacion_Microcurricular_UE_San_Jose.docx";
  const children: Array<Paragraph | Table> = [];

  if (type === "calificaciones") {
    fileName = "Formato_Registro_Calificaciones_UE_San_Jose.docx";
    children.push(
      await buildInstitutionalHeader(
        "REGISTRO OFICIAL DE CALIFICACIONES",
        "Sociedad de Beneficencia de Señoras de Guayaquil • Gestión Académica"
      ),
      makeSectionTitle("1. DATOS INFORMATIVOS"),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Docente:", { bold: true, fill: SOFT_BG, widthPct: 20 }),
              makeCell("[Escribir nombre completo]", { widthPct: 30 }),
              makeCell("Área / Asignatura:", { bold: true, fill: SOFT_BG, widthPct: 22 }),
              makeCell("[Escribir asignatura]", { widthPct: 28 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell("Curso / Paralelo:", { bold: true, fill: SOFT_BG, widthPct: 20 }),
              makeCell('[Ej.: 1ro BGU "A"]', { widthPct: 30 }),
              makeCell("Período / Trimestre:", { bold: true, fill: SOFT_BG, widthPct: 22 }),
              makeCell("2026-2027 • Primer Trimestre", { widthPct: 28 }),
            ],
          }),
        ],
      }),
      makeSectionTitle("2. CUADRO DE CALIFICACIONES POR ESTUDIANTE"),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("N°", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, align: AlignmentType.CENTER, widthPct: 7 }),
              makeCell("Apellidos y Nombres del Estudiante", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, widthPct: 37 }),
              makeCell("Aportes (70%)", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, align: AlignmentType.CENTER, widthPct: 13 }),
              makeCell("Proyecto (15%)", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, align: AlignmentType.CENTER, widthPct: 13 }),
              makeCell("Evaluación (15%)", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, align: AlignmentType.CENTER, widthPct: 15 }),
              makeCell("Promedio Final", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, align: AlignmentType.CENTER, widthPct: 15 }),
            ],
          }),
          ...Array.from({ length: 15 }, (_, idx) =>
            new TableRow({
              children: [
                makeCell(String(idx + 1), { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 7 }),
                makeCell("", { fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 37 }),
                makeCell("", { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 13 }),
                makeCell("", { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 13 }),
                makeCell("", { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 15 }),
                makeCell("", { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 15 }),
              ],
            })
          ),
        ],
      }),
      makeSectionTitle("3. OBSERVACIONES PEDAGÓGICAS Y FIRMAS"),
      new Paragraph({
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: "Observaciones generales del curso y refuerzos académicos: ____________________________________________________________",
            size: 20,
            font: "Calibri",
          }),
        ],
      }),
      makeSignatureTable()
    );
  } else if (type === "acta_parcial") {
    fileName = "Formato_Acta_Parcial_UE_San_Jose.docx";
    children.push(
      await buildInstitutionalHeader(
        "ACTA PARCIAL DE RENDIMIENTO ACADÉMICO",
        "Junta de Curso y Coordinación de Área • Unidad Educativa San José"
      ),
      makeSectionTitle("1. IDENTIFICACIÓN DEL ACTA"),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Fecha de Emisión:", { bold: true, fill: SOFT_BG, widthPct: 28 }),
              makeCell("[DD / MM / AAAA]", { widthPct: 72 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell("Docente Responsable:", { bold: true, fill: SOFT_BG, widthPct: 28 }),
              makeCell("[Nombre completo del docente]", { widthPct: 72 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell("Área Académica y Curso:", { bold: true, fill: SOFT_BG, widthPct: 28 }),
              makeCell('[Ej.: Matemáticas — 10mo EGB "A"]', { widthPct: 72 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell("Período / Parcial:", { bold: true, fill: SOFT_BG, widthPct: 28 }),
              makeCell("2026-2027 • Primer Trimestre", { widthPct: 72 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell("Promedio General del Curso:", { bold: true, fill: SOFT_BG, widthPct: 28 }),
              makeCell("[Ej.: 8.65 / 10]", { widthPct: 72 }),
            ],
          }),
        ],
      }),
      makeSectionTitle("2. ANÁLISIS DE RENDIMIENTO Y ESTUDIANTES EN REFUERZO"),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Estudiante (o Iniciales)", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, widthPct: 30 }),
              makeCell("Promedio Parcial", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, align: AlignmentType.CENTER, widthPct: 18 }),
              makeCell("Novedad / Plan de Refuerzo o Derivación DECE", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, widthPct: 52 }),
            ],
          }),
          ...Array.from({ length: 6 }, (_, idx) =>
            new TableRow({
              children: [
                makeCell("", { fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 30 }),
                makeCell("", { align: AlignmentType.CENTER, fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 18 }),
                makeCell("", { fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 52 }),
              ],
            })
          ),
        ],
      }),
      makeSectionTitle("3. RESOLUCIONES Y COMPROMISOS DE JUNTA"),
      new Paragraph({
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: "Acuerdos establecidos para mejorar el rendimiento académico en el siguiente parcial:\n1. __________________________________________________________________________\n2. __________________________________________________________________________",
            size: 20,
            font: "Calibri",
          }),
        ],
      }),
      makeSignatureTable()
    );
  } else {
    children.push(
      await buildInstitutionalHeader(
        "PLANIFICACIÓN MICROCURRICULAR",
        "Formato Pedagógico Estandarizado (MINEDUC / Unidad Educativa San José)"
      ),
      makeSectionTitle("1. DATOS INFORMATIVOS"),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Docente:", { bold: true, fill: SOFT_BG, widthPct: 20 }),
              makeCell("[Nombre completo]", { widthPct: 30 }),
              makeCell("Área / Asignatura:", { bold: true, fill: SOFT_BG, widthPct: 22 }),
              makeCell("[Asignatura]", { widthPct: 28 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell("Grado / Curso:", { bold: true, fill: SOFT_BG, widthPct: 20 }),
              makeCell('[Ej.: 2do BGU "A"]', { widthPct: 30 }),
              makeCell("Período / Trimestre:", { bold: true, fill: SOFT_BG, widthPct: 22 }),
              makeCell("2026-2027 • Primer Trimestre", { widthPct: 28 }),
            ],
          }),
          new TableRow({
            children: [
              makeCell("Objetivo de Aprendizaje:", { bold: true, fill: SOFT_BG, widthPct: 20 }),
              makeCell("[Describir el objetivo de aprendizaje de la unidad o parcial]", { widthPct: 80 }),
            ],
          }),
        ],
      }),
      makeSectionTitle("2. MATRIZ DE PLANIFICACIÓN MICROCURRICULAR"),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Destrezas con Criterio de Desempeño", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, widthPct: 25 }),
              makeCell("Estrategias Metodológicas Activas", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, widthPct: 30 }),
              makeCell("Recursos Didácticos", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, widthPct: 20 }),
              makeCell("Indicadores y Técnica de Evaluación", { bold: true, color: "FFFFFF", fill: CRIMSON_DARK, widthPct: 25 }),
            ],
          }),
          ...Array.from({ length: 5 }, (_, idx) =>
            new TableRow({
              children: [
                makeCell("\n", { fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 25 }),
                makeCell("\n", { fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 30 }),
                makeCell("\n", { fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 20 }),
                makeCell("\n", { fill: idx % 2 === 1 ? SOFT_BG : undefined, widthPct: 25 }),
              ],
            })
          ),
        ],
      }),
      makeSectionTitle("3. ADAPTACIONES CURRICULARES (NEE) Y FIRMAS"),
      new Paragraph({
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: "Especificación de necesidad educativa y adaptación aplicada (si aplica): _________________________________________",
            size: 20,
            font: "Calibri",
          }),
        ],
      }),
      makeSignatureTable()
    );
  }

  const doc = new Document({
    creator: "Unidad Educativa San José - SGDI-IA",
    title: fileName,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 900, right: 900, bottom: 900, left: 900 },
          },
        },
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
