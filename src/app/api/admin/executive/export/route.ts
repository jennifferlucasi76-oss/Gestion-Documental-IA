import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { verifyRectorApiCaller } from "@/lib/supabase/admin";
import { getExecutiveAnalytics } from "@/lib/executive-analytics";

export async function GET() {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const analytics = await getExecutiveAnalytics();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Unidad Educativa San José - SGDI-IA";
  workbook.created = new Date();

  // =========================================================================
  // HOJA 1: RESUMEN EJECUTIVO INSTITUCIONAL
  // =========================================================================
  const summarySheet = workbook.addWorksheet("Resumen Ejecutivo", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });

  summarySheet.columns = [{ width: 38 }, { width: 24 }, { width: 44 }];

  summarySheet.mergeCells("A1:C1");
  const sTitle = summarySheet.getCell("A1");
  sTitle.value =
    "UNIDAD EDUCATIVA SAN JOSÉ — CONSOLIDADO DE CONSULTA EJECUTIVA (SGDI-IA)";
  sTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  sTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  sTitle.alignment = { vertical: "middle", horizontal: "left" };
  summarySheet.getRow(1).height = 28;

  summarySheet.mergeCells("A2:C2");
  const sSub = summarySheet.getCell("A2");
  sSub.value = `Generado el ${analytics.generatedAtLabel} (Guayaquil, Ecuador) • Reporte gerencial para Rectorado`;
  sSub.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF594300" } };
  sSub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8D000" } };
  sSub.alignment = { vertical: "middle", horizontal: "left" };
  summarySheet.getRow(2).height = 20;

  const sHeader = summarySheet.getRow(4);
  sHeader.height = 24;
  ["Indicador Institucional", "Valor Actual", "Interpretación / Detalle"].forEach(
    (label, idx) => {
      const cell = sHeader.getCell(idx + 1);
      cell.value = label;
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    }
  );

  const kpiRows: Array<[string, string | number, string]> = [
    [
      "Total de Documentos Indexados",
      analytics.totalDocuments,
      `${analytics.pdfCount} PDF y ${analytics.docxCount} DOCX en repositorio privado`,
    ],
    [
      "Almacenamiento Ocupado",
      analytics.storageLabel,
      `${analytics.totalStorageBytes.toLocaleString("es-EC")} bytes totales`,
    ],
    [
      "Cobertura de Base Vectorial (pgvector)",
      `${analytics.vectorCoveragePct}%`,
      `${analytics.vectorizedDocsCount} docs indexados en ${analytics.totalChunks} fragmentos (768D)`,
    ],
    [
      "Confianza Promedio de Clasificación IA",
      analytics.avgConfidencePct !== null ? `${analytics.avgConfidencePct}%` : "Sin datos",
      `${analytics.lowConfidenceCount} documentos con confianza menor al 70%`,
    ],
    [
      "Control de Duplicidad (SHA-256)",
      analytics.duplicateGroupsCount === 0
        ? "0 duplicados"
        : `${analytics.duplicateDocumentsCount} duplicados`,
      analytics.duplicateGroupsCount === 0
        ? "Sin archivos idénticos repetidos en el repositorio"
        : `${analytics.duplicateGroupsCount} grupos de archivos con huella SHA-256 repetida`,
    ],
    [
      "Documentos por Nivel de Acceso (RLS)",
      `P:${analytics.byAccessLevel.publico} / I:${analytics.byAccessLevel.interno} / C:${analytics.byAccessLevel.confidencial}`,
      "Público / Interno / Confidencial",
    ],
    [
      "Usuarios Registrados y Seguridad",
      `${analytics.totalUsers} cuentas (${analytics.securityAdoptionPct}% seguras)`,
      "Porcentaje con contraseña segura actualizada",
    ],
    [
      "Búsquedas Semánticas Registradas",
      analytics.totalSearches,
      analytics.avgSearchLatencyMs !== null
        ? `Latencia media de búsqueda: ${analytics.avgSearchLatencyMs} ms`
        : "Sin consultas registradas todavía",
    ],
  ];

  kpiRows.forEach((vals, idx) => {
    const row = summarySheet.getRow(5 + idx);
    row.height = 22;
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = {
        name: "Calibri",
        size: 10,
        bold: cIdx <= 1,
        color: { argb: cIdx === 1 ? "FF981018" : "FF1F1718" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: idx % 2 === 1 ? "FFFDF7F7" : "FFFFFFFF" },
      };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFEADCDF" } },
      };
    });
  });

  // =========================================================================
  // HOJA 2: DISTRIBUCIÓN POR CATEGORÍA DOCUMENTAL
  // =========================================================================
  const catSheet = workbook.addWorksheet("Categorías y Almacenamiento", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });

  catSheet.columns = [
    { width: 24 },
    { width: 16 },
    { width: 14 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
  ];

  catSheet.mergeCells("A1:F1");
  const cTitle = catSheet.getCell("A1");
  cTitle.value = "DISTRIBUCIÓN POR TAXONOMÍA DOCUMENTAL Y ALMACENAMIENTO";
  cTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  cTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  catSheet.getRow(1).height = 28;

  const cGold = catSheet.getRow(2);
  cGold.height = 5;
  for (let i = 1; i <= 6; i++) {
    cGold.getCell(i).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8D000" } };
  }

  const cHead = catSheet.getRow(4);
  cHead.height = 24;
  [
    "Categoría / Tipo",
    "Nivel Acceso",
    "Documentos",
    "Participación",
    "Almacenamiento",
    "Confianza Media IA",
  ].forEach((text, i) => {
    const cell = cHead.getCell(i + 1);
    cell.value = text;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
  });

  analytics.byCategory.forEach((cat, idx) => {
    const row = catSheet.getRow(5 + idx);
    row.height = 21;
    [
      cat.name,
      cat.defaultAccessLevel,
      cat.count,
      `${cat.sharePct}%`,
      cat.storageLabel,
      cat.avgConfidencePct !== null ? `${cat.avgConfidencePct}%` : "—",
    ].forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF1F1718" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: idx % 2 === 1 ? "FFFDF7F7" : "FFFFFFFF" },
      };
      cell.border = { bottom: { style: "thin", color: { argb: "FFEADCDF" } } };
    });
  });

  // =========================================================================
  // HOJA 3: DEPENDENCIAS Y PALABRAS CLAVE PLN
  // =========================================================================
  const depSheet = workbook.addWorksheet("Dependencias y PLN", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });

  depSheet.columns = [
    { width: 32 },
    { width: 16 },
    { width: 16 },
    { width: 6 },
    { width: 26 },
    { width: 16 },
  ];

  depSheet.mergeCells("A1:F1");
  const dTitle = depSheet.getCell("A1");
  dTitle.value = "DEPENDENCIAS DE ORIGEN Y TEMÁTICAS EXTRAÍDAS POR PLN";
  dTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  dTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  depSheet.getRow(1).height = 28;

  const dHead = depSheet.getRow(4);
  dHead.height = 24;
  ["Dependencia de Origen", "Documentos", "Participación", "", "Palabra Clave PLN", "Frecuencia"].forEach(
    (text, i) => {
      if (!text) return;
      const cell = dHead.getCell(i + 1);
      cell.value = text;
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
    }
  );

  const maxRows = Math.max(analytics.byDepartment.length, analytics.topKeywords.length);
  for (let i = 0; i < maxRows; i++) {
    const row = depSheet.getRow(5 + i);
    row.height = 21;
    const dep = analytics.byDepartment[i];
    const kw = analytics.topKeywords[i];
    if (dep) {
      row.getCell(1).value = dep.name;
      row.getCell(2).value = dep.count;
      row.getCell(3).value = `${dep.sharePct}%`;
    }
    if (kw) {
      row.getCell(5).value = kw.keyword;
      row.getCell(6).value = kw.count;
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Consolidado_Ejecutivo_UE_San_Jose_${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
