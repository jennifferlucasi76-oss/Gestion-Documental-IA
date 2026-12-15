import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import {
  GRADE_OPTIONS,
  PARALLEL_OPTIONS,
  SHIFT_OPTIONS,
  getActiveAcademicYear,
  readStudentsStore,
  verifyDirectoryManagerCaller,
} from "@/lib/students-store";

export async function GET(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rawRows = Number(request.nextUrl.searchParams.get("rows") ?? "25");
  const rowCount = Number.isFinite(rawRows)
    ? Math.min(5000, Math.max(1, Math.round(rawRows)))
    : 25;

  const yearId = request.nextUrl.searchParams.get("yearId")?.trim();
  const store = await readStudentsStore();
  const targetYear =
    store.academicYears.find((y) => y.id === yearId) ??
    getActiveAcademicYear(store) ?? {
      id: "default",
      label: "2026-2027",
      regime: "Costa - Galápagos",
      isActive: true,
      createdAt: "",
      updatedAt: "",
    };

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Unidad Educativa San José - SGDI-IA";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Estudiantes y Representantes", {
    views: [{ state: "frozen", ySplit: 6, showGridLines: false }],
  });

  const catalogsSheet = workbook.addWorksheet("Catalogos", {
    state: "veryHidden",
  });
  GRADE_OPTIONS.forEach((g, idx) => {
    catalogsSheet.getCell(`A${idx + 1}`).value = g;
  });
  PARALLEL_OPTIONS.forEach((p, idx) => {
    catalogsSheet.getCell(`B${idx + 1}`).value = p;
  });
  SHIFT_OPTIONS.forEach((s, idx) => {
    catalogsSheet.getCell(`C${idx + 1}`).value = s;
  });

  sheet.columns = [
    { width: 6 },
    { width: 18 },
    { width: 30 },
    { width: 14 },
    { width: 11 },
    { width: 14 },
    { width: 20 },
    { width: 30 },
    { width: 30 },
    { width: 18 },
  ];

  sheet.mergeCells("A1:J3");
  const titleCell = sheet.getCell("A1");
  titleCell.value =
    `          UNIDAD EDUCATIVA SAN JOSÉ — GUAYAQUIL\n` +
    `          PADRÓN OFICIAL DE ESTUDIANTES Y REPRESENTANTES — AÑO LECTIVO ${targetYear.label.toUpperCase()} (${targetYear.regime})`;
  titleCell.font = {
    name: "Calibri",
    size: 12.5,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF981018" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  sheet.getRow(1).height = 22;
  sheet.getRow(2).height = 22;
  sheet.getRow(3).height = 22;

  try {
    const logoPath = path.join(process.cwd(), "public", "logo-ue-sanjose.png");
    const logoBuffer = await readFile(logoPath);
    const logoId = workbook.addImage({
      buffer: logoBuffer as unknown as ExcelJS.Buffer,
      extension: "png",
    });
    sheet.addImage(logoId, {
      tl: { col: 0.12, row: 0.15 },
      ext: { width: 52, height: 60 },
    });
  } catch {
    // Continuar sin logo si no existe
  }

  sheet.mergeCells("A4:J4");
  const info = sheet.getCell("A4");
  info.value = `Año Lectivo ${targetYear.label} • Cédulas y teléfonos deben tener exactamente 10 dígitos (formato texto). Use las listas desplegables en Curso, Paralelo y Jornada.`;
  info.font = {
    name: "Calibri",
    size: 9.5,
    italic: true,
    color: { argb: "FF594300" },
  };
  info.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF8D000" },
  };
  info.alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(4).height = 22;

  sheet.mergeCells("A5:F5");
  const bEst = sheet.getCell("A5");
  bEst.value = "DATOS DEL ESTUDIANTE";
  bEst.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  bEst.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF5E090E" } };
  bEst.alignment = { vertical: "middle", horizontal: "center" };

  sheet.mergeCells("G5:J5");
  const bRep = sheet.getCell("G5");
  bRep.value = "DATOS DEL REPRESENTANTE LEGAL (PARA DESPACHOS Y NOTIFICACIONES)";
  bRep.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  bRep.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
  bRep.alignment = { vertical: "middle", horizontal: "center" };
  sheet.getRow(5).height = 21;

  const headers = [
    "N°",
    "Cédula Estudiante *",
    "Apellidos y Nombres Estudiante *",
    "Curso / Grado *",
    "Paralelo *",
    "Jornada *",
    "Cédula Representante *",
    "Apellidos y Nombres Representante *",
    "Correo Representante *",
    "Teléfono Representante *",
  ];
  const hRow = sheet.getRow(6);
  hRow.height = 26;
  headers.forEach((h, idx) => {
    const cell = hRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
    cell.alignment = {
      vertical: "middle",
      horizontal: idx === 0 ? "center" : "left",
      wrapText: true,
    };
  });

  const startRow = 7;
  for (let i = 0; i < rowCount; i++) {
    const rIdx = startRow + i;
    const row = sheet.getRow(rIdx);
    row.height = 22;
    const bg = i % 2 === 1 ? "FFFDF7F7" : "FFFFFFFF";

    row.getCell(1).value = i + 1;
    row.getCell(1).alignment = { vertical: "middle", horizontal: "center" };

    row.getCell(2).numFmt = "@";
    row.getCell(7).numFmt = "@";
    row.getCell(10).numFmt = "@";

    row.getCell(4).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`=Catalogos!$A$1:$A$${GRADE_OPTIONS.length}`],
      showErrorMessage: true,
      errorTitle: "Curso inválido",
      error: "Selecciona un curso/grado de la lista desplegable.",
    };
    row.getCell(5).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`=Catalogos!$B$1:$B$${PARALLEL_OPTIONS.length}`],
      showErrorMessage: true,
      errorTitle: "Paralelo inválido",
      error: "Selecciona un paralelo válido (A, B, C o D).",
    };
    row.getCell(6).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`=Catalogos!$C$1:$C$${SHIFT_OPTIONS.length}`],
      showErrorMessage: true,
      errorTitle: "Jornada inválida",
      error: "Selecciona Matutina o Vespertina.",
    };

    for (let c = 1; c <= 10; c++) {
      const cell = row.getCell(c);
      cell.font = {
        name: "Calibri",
        size: 10,
        bold: c === 1,
        color: { argb: c === 1 ? "FF981018" : "FF1F1718" },
      };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFEADCDF" } },
        right: { style: "thin", color: { argb: "FFF3E8EA" } },
      };
    }
  }

  // Habilitar autofiltro en la fila 6 para ordenar A-Z / Z-A en Excel
  sheet.autoFilter = {
    from: { row: 6, column: 1 },
    to: { row: startRow + rowCount - 1, column: 10 },
  };

  const safeYearSlug = targetYear.label.replace(/[^a-zA-Z0-9_-]/g, "_");
  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Formato_Estudiantes_${safeYearSlug}_${rowCount}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
