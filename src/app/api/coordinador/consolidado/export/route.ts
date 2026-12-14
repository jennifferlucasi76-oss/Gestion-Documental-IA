import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";
import {
  DELIVERABLE_TYPE_LABELS,
  readAcademicStore,
} from "@/lib/academic-store";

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

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || (profile.role !== "coordinador" && profile.role !== "rector")) {
    return NextResponse.json(
      { error: "Acceso restringido a Coordinación de Área." },
      { status: 403 }
    );
  }

  const areaParam = request.nextUrl.searchParams.get("area")?.trim() || "Todas las áreas";
  const store = await readAcademicStore();
  const deliverables =
    areaParam === "Todas las áreas"
      ? store.deliverables
      : store.deliverables.filter((d) => d.academicArea === areaParam);

  const approved = deliverables.filter((d) => d.status === "aprobado").length;
  const pending = deliverables.filter((d) => d.status === "pendiente_revision").length;
  const observed = deliverables.filter((d) => d.status === "observado").length;
  const compliancePct =
    deliverables.length > 0 ? Math.round((approved / deliverables.length) * 100) : 0;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Unidad Educativa San José - Coordinación de Área (SGDI-IA)";
  workbook.created = new Date();

  // HOJA 1: RESUMEN JUNTA DE ÁREA
  const summary = workbook.addWorksheet("Resumen Junta de Área", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });
  summary.columns = [{ width: 38 }, { width: 22 }, { width: 42 }];

  summary.mergeCells("A1:C1");
  const sTitle = summary.getCell("A1");
  sTitle.value = `CONSOLIDADO DE COORDINACIÓN DE ÁREA — ${areaParam.toUpperCase()}`;
  sTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  sTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  summary.getRow(1).height = 28;

  summary.mergeCells("A2:C2");
  const sSub = summary.getCell("A2");
  sSub.value = `Generado el ${formatDateEc(new Date().toISOString())} por ${profile.full_name} • Auditoría interna y Junta de Área`;
  sSub.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF594300" } };
  sSub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8D000" } };
  summary.getRow(2).height = 20;

  const sHead = summary.getRow(4);
  sHead.height = 24;
  ["Indicador del Departamento", "Valor", "Detalle"].forEach((lbl, i) => {
    const c = sHead.getCell(i + 1);
    c.value = lbl;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
  });

  const rows: Array<[string, string | number, string]> = [
    ["Total de Entregables Registrados", deliverables.length, `Filtro aplicado: ${areaParam}`],
    ["Entregables Aprobados", approved, `${compliancePct}% de cumplimiento validado`],
    ["Pendientes de Revisión", pending, "En cola de validación de Coordinación"],
    ["Con Observaciones", observed, "Devueltos para corrección docente"],
    [
      "Docentes con Entregas",
      new Set(deliverables.map((d) => d.docenteId)).size,
      "Docentes únicos con documentación indexada",
    ],
    [
      "Enriquecimientos Base de Conocimiento",
      (store.knowledgeEnrichments ?? []).length,
      "Clasificaciones cruzadas para mejora de recuperación IA",
    ],
  ];

  rows.forEach((vals, idx) => {
    const r = summary.getRow(5 + idx);
    r.height = 22;
    vals.forEach((v, ci) => {
      const cell = r.getCell(ci + 1);
      cell.value = v;
      cell.font = {
        name: "Calibri",
        size: 10,
        bold: ci <= 1,
        color: { argb: ci === 1 ? "FF981018" : "FF1F1718" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: idx % 2 === 1 ? "FFFDF7F7" : "FFFFFFFF" },
      };
      cell.border = { bottom: { style: "thin", color: { argb: "FFEADCDF" } } };
    });
  });

  // HOJA 2: DETALLE DE ENTREGABLES Y VERSIONES
  const detail = workbook.addWorksheet("Entregables y Versiones", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });
  detail.columns = [
    { width: 24 },
    { width: 14 },
    { width: 22 },
    { width: 18 },
    { width: 18 },
    { width: 32 },
    { width: 10 },
    { width: 18 },
    { width: 32 },
    { width: 20 },
  ];

  detail.mergeCells("A1:J1");
  const dTitle = detail.getCell("A1");
  dTitle.value = "INVENTARIO DE ENTREGABLES DOCENTES Y CONTROL DE VERSIONES — UE SAN JOSÉ";
  dTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  dTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  detail.getRow(1).height = 28;

  const dHead = detail.getRow(4);
  dHead.height = 24;
  [
    "Docente",
    "Cédula",
    "Tipo Entregable",
    "Área Académica",
    "Curso / Paralelo",
    "Título",
    "Versión",
    "Estado",
    "Observación Coordinación",
    "Fecha Carga",
  ].forEach((lbl, i) => {
    const c = dHead.getCell(i + 1);
    c.value = lbl;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
  });

  deliverables.forEach((d, idx) => {
    const r = detail.getRow(5 + idx);
    r.height = 21;
    [
      d.docenteName,
      d.docenteIdentification,
      DELIVERABLE_TYPE_LABELS[d.deliverableType],
      d.academicArea,
      d.gradeCourse,
      d.title,
      `v${d.version}`,
      d.status === "aprobado"
        ? "Aprobado"
        : d.status === "observado"
          ? "Con observaciones"
          : "En revisión",
      d.coordinatorFeedback || "—",
      formatDateEc(d.createdAt),
    ].forEach((v, ci) => {
      const cell = r.getCell(ci + 1);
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
      "Content-Disposition": `attachment; filename="Consolidado_Area_UE_San_Jose_${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
