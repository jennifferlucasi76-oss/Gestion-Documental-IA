import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { verifyRectorApiCaller } from "@/lib/supabase/admin";
import { getEvaluationOverview } from "@/lib/evaluation-store";
import { EXCEL_ROLE_LABELS } from "@/lib/roles";

function formatDateEc(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-EC", {
      timeZone: "America/Guayaquil",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export async function GET() {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { store, stats } = await getEvaluationOverview();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Unidad Educativa San José - SGDI-IA";
  workbook.created = new Date();

  // =========================================================================
  // HOJA 1: RESUMEN DE EFECTIVIDAD (2 DIMENSIONES)
  // =========================================================================
  const summary = workbook.addWorksheet("Resumen Efectividad", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });
  summary.columns = [{ width: 40 }, { width: 22 }, { width: 42 }];

  summary.mergeCells("A1:C1");
  const title = summary.getCell("A1");
  title.value =
    "UNIDAD EDUCATIVA SAN JOSÉ — EVALUACIÓN DE EFECTIVIDAD DEL PROTOTIPO (SGDI-IA)";
  title.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  summary.getRow(1).height = 28;

  summary.mergeCells("A2:C2");
  const sub = summary.getCell("A2");
  sub.value = `Generado el ${formatDateEc(new Date().toISOString())} • Dimensiones evaluadas: (1) Rendimiento Técnico y (2) Satisfacción del Usuario`;
  sub.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF594300" } };
  sub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8D000" } };
  summary.getRow(2).height = 20;

  const hRow = summary.getRow(4);
  hRow.height = 24;
  ["Dimensión / Indicador", "Resultado", "Observación Técnica"].forEach(
    (label, idx) => {
      const c = hRow.getCell(idx + 1);
      c.value = label;
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
    }
  );

  const summaryRows: Array<[string, string | number, string]> = [
    [
      "Benchmarks Técnicos Ejecutados",
      stats.totalBenchmarks,
      "Pruebas reales de recuperación semántica sobre Supabase + OpenAI",
    ],
    [
      "Tiempo Promedio de Recuperación Semántica",
      stats.avgRecoveryMs !== null ? `${stats.avgRecoveryMs} ms` : "Sin pruebas",
      stats.avgEmbeddingMs !== null && stats.avgVectorSearchMs !== null
        ? `Embedding OpenAI: ${stats.avgEmbeddingMs} ms + pgvector HNSW: ${stats.avgVectorSearchMs} ms`
        : "Ejecuta un benchmark en vivo para registrar latencias",
    ],
    [
      "Latencia Promedio BD Relacional",
      stats.avgDbLatencyMs !== null ? `${stats.avgDbLatencyMs} ms` : "Sin pruebas",
      "Consulta directa sobre tablas documents y document_vectors",
    ],
    [
      "Precisión / Confianza Media de Clasificación IA",
      stats.avgClassificationConfidencePct !== null
        ? `${stats.avgClassificationConfidencePct}%`
        : "Sin documentos",
      `${stats.totalDocuments} documentos indexados • ${stats.vectorCoveragePct}% con embeddings 768D`,
    ],
    [
      "Reducción de Tiempo vs. Búsqueda Manual",
      stats.timeReductionPct !== null ? `${stats.timeReductionPct}%` : "Sin datos",
      `Comparado frente a ${stats.avgTraditionalMinutes} min promedio de búsqueda manual`,
    ],
    [
      "Encuestas de Satisfacción Registradas",
      stats.totalSurveys,
      "Evaluación estructurada en escala Likert (1 a 5)",
    ],
    [
      "Índice Global de Satisfacción del Usuario",
      stats.avgSatisfactionScore !== null
        ? `${stats.avgSatisfactionScore} / 5.0 (${stats.satisfactionPct}%)`
        : "Sin encuestas",
      "Promedio ponderado de usabilidad, velocidad, IA, metadatos y seguridad",
    ],
  ];

  summaryRows.forEach((vals, idx) => {
    const row = summary.getRow(5 + idx);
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
      cell.border = { bottom: { style: "thin", color: { argb: "FFEADCDF" } } };
    });
  });

  // =========================================================================
  // HOJA 2: RENDIMIENTO TÉCNICO (BENCHMARKS)
  // =========================================================================
  const techSheet = workbook.addWorksheet("Rendimiento Técnico", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });
  techSheet.columns = [
    { width: 20 },
    { width: 38 },
    { width: 14 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
    { width: 16 },
  ];

  techSheet.mergeCells("A1:H1");
  const tTitle = techSheet.getCell("A1");
  tTitle.value = "DIMENSIÓN 1: HISTORIAL DE BENCHMARKS DE RENDIMIENTO TÉCNICO";
  tTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  tTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  techSheet.getRow(1).height = 28;

  const tHead = techSheet.getRow(4);
  tHead.height = 24;
  [
    "Fecha",
    "Consulta Semántica Evaluada",
    "BD (ms)",
    "Embedding (ms)",
    "pgvector (ms)",
    "Total Recup. (ms)",
    "Resultados",
    "Top Similitud",
  ].forEach((text, i) => {
    const c = tHead.getCell(i + 1);
    c.value = text;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
  });

  store.benchmarks.forEach((b, idx) => {
    const row = techSheet.getRow(5 + idx);
    row.height = 21;
    [
      formatDateEc(b.executedAt),
      b.query,
      b.dbLatencyMs,
      b.embeddingLatencyMs,
      b.vectorSearchLatencyMs,
      b.totalRecoveryMs,
      b.resultsFound,
      b.topSimilarityPct !== null ? `${b.topSimilarityPct}%` : "—",
    ].forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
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
  // HOJA 3: SATISFACCIÓN DEL USUARIO (ESCALA LIKERT)
  // =========================================================================
  const satSheet = workbook.addWorksheet("Satisfacción del Usuario", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });
  satSheet.columns = [
    { width: 20 },
    { width: 26 },
    { width: 22 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 38 },
  ];

  satSheet.mergeCells("A1:K1");
  const uTitle = satSheet.getCell("A1");
  uTitle.value = "DIMENSIÓN 2: ENCUESTAS DE SATISFACCIÓN DEL USUARIO (ESCALA LIKERT 1-5)";
  uTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  uTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  satSheet.getRow(1).height = 28;

  const uHead = satSheet.getRow(4);
  uHead.height = 24;
  [
    "Fecha",
    "Evaluador",
    "Rol",
    "Usabilidad",
    "Velocidad",
    "Precisión IA",
    "Metadatos",
    "Seguridad",
    "Promedio /5",
    "Manual (min)",
    "Comentarios",
  ].forEach((text, i) => {
    const c = uHead.getCell(i + 1);
    c.value = text;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
  });

  store.surveys.forEach((s, idx) => {
    const row = satSheet.getRow(5 + idx);
    row.height = 21;
    [
      formatDateEc(s.submittedAt),
      s.evaluatorName,
      EXCEL_ROLE_LABELS[s.evaluatorRole] ?? s.evaluatorRole,
      s.usability,
      s.searchSpeed,
      s.aiAccuracy,
      s.metadataQuality,
      s.securityTrust,
      s.overallScore,
      s.traditionalMinutes,
      s.comments || "—",
    ].forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: "Calibri", size: 9.5, color: { argb: "FF1F1718" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: idx % 2 === 1 ? "FFFDF7F7" : "FFFFFFFF" },
      };
      cell.border = { bottom: { style: "thin", color: { argb: "FFEADCDF" } } };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Evaluacion_Prototipo_SGDI_IA_${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
