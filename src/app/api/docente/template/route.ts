import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const type = request.nextUrl.searchParams.get("type") || "planificacion";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Unidad Educativa San José - SGDI-IA";
  workbook.created = new Date();

  let fileName = "Formato_Planificacion_Microcurricular_UE_San_Jose.xlsx";

  if (type === "calificaciones") {
    fileName = "Formato_Registro_Calificaciones_UE_San_Jose.xlsx";
    const sheet = workbook.addWorksheet("Registro de Calificaciones", {
      views: [{ state: "frozen", ySplit: 6, showGridLines: true }],
    });
    sheet.columns = [
      { width: 6 },
      { width: 34 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      { width: 16 },
      { width: 22 },
    ];
    sheet.mergeCells("A1:G1");
    const t = sheet.getCell("A1");
    t.value = "UNIDAD EDUCATIVA SAN JOSÉ — REGISTRO OFICIAL DE CALIFICACIONES";
    t.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
    sheet.getRow(1).height = 28;

    sheet.mergeCells("A2:G2");
    const s = sheet.getCell("A2");
    s.value = "Formato institucional estandarizado • Completar y exportar a PDF o guardar para carga en SGDI-IA";
    s.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF594300" } };
    s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8D000" } };
    sheet.getRow(2).height = 20;

    sheet.getCell("A4").value = "Docente:";
    sheet.getCell("D4").value = "Área / Asignatura:";
    sheet.getCell("F4").value = "Curso / Paralelo:";
    ["A4", "D4", "F4"].forEach((ref) => {
      sheet.getCell(ref).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF7A0C13" } };
    });

    const headers = [
      "N°",
      "Apellidos y Nombres del Estudiante",
      "Aportes (70%)",
      "Proyecto (15%)",
      "Evaluación (15%)",
      "Promedio Final",
      "Observaciones",
    ];
    const hRow = sheet.getRow(6);
    hRow.height = 24;
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
    });

    for (let i = 1; i <= 30; i++) {
      const r = sheet.getRow(6 + i);
      r.height = 20;
      r.getCell(1).value = i;
      r.getCell(6).value = {
        formula: `IF(COUNTA(C${6 + i}:E${6 + i})=0,"",ROUND(C${6 + i}*0.7+D${6 + i}*0.15+E${6 + i}*0.15,2))`,
      };
    }
  } else if (type === "acta_parcial") {
    fileName = "Formato_Acta_Parcial_UE_San_Jose.xlsx";
    const sheet = workbook.addWorksheet("Acta Parcial", {
      views: [{ showGridLines: true }],
    });
    sheet.columns = [{ width: 26 }, { width: 42 }, { width: 26 }];
    sheet.mergeCells("A1:C1");
    const t = sheet.getCell("A1");
    t.value = "UNIDAD EDUCATIVA SAN JOSÉ — ACTA PARCIAL DE RENDIMIENTO ACADÉMICO";
    t.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
    sheet.getRow(1).height = 28;

    sheet.mergeCells("A2:C2");
    const s = sheet.getCell("A2");
    s.value = "Formato estandarizado para Junta de Curso y Coordinación de Área • SGDI-IA";
    s.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF594300" } };
    s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8D000" } };
    sheet.getRow(2).height = 20;

    const fields = [
      ["Fecha de Emisión:", ""],
      ["Docente Responsable:", ""],
      ["Área Académica:", ""],
      ["Curso / Paralelo:", ""],
      ["Período / Parcial:", ""],
      ["Promedio General del Curso:", ""],
      ["Estudiantes con Novedades / Refuerzo:", ""],
      ["Resoluciones y Compromisos Pedagógicos:", ""],
      ["Firma del Docente / Coordinador:", ""],
    ];
    fields.forEach(([label, val], idx) => {
      const r = sheet.getRow(4 + idx);
      r.height = idx >= 6 ? 34 : 22;
      r.getCell(1).value = label;
      r.getCell(1).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF7A0C13" } };
      r.getCell(2).value = val;
    });
  } else {
    const sheet = workbook.addWorksheet("Planificación Microcurricular", {
      views: [{ showGridLines: true }],
    });
    sheet.columns = [{ width: 26 }, { width: 32 }, { width: 32 }, { width: 28 }];
    sheet.mergeCells("A1:D1");
    const t = sheet.getCell("A1");
    t.value = "UNIDAD EDUCATIVA SAN JOSÉ — PLANIFICACIÓN MICROCURRICULAR";
    t.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
    sheet.getRow(1).height = 28;

    sheet.mergeCells("A2:D2");
    const s = sheet.getCell("A2");
    s.value = "Formato pedagógico oficial (MINEDUC / UE San José) • Guardar como PDF antes de subir a SGDI-IA";
    s.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF594300" } };
    s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8D000" } };
    sheet.getRow(2).height = 20;

    const info = [
      ["Docente:", "", "Área / Asignatura:", ""],
      ["Grado / Curso:", "", "Trimestre / Período:", ""],
      ["Objetivo de Aprendizaje:", "", "Eje Transversal:", ""],
    ];
    info.forEach((vals, idx) => {
      const r = sheet.getRow(4 + idx);
      r.height = 22;
      vals.forEach((v, ci) => {
        r.getCell(ci + 1).value = v;
        if (ci === 0 || ci === 2) {
          r.getCell(ci + 1).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF7A0C13" } };
        }
      });
    });

    const headers = [
      "Destreza con Criterio de Desempeño",
      "Estrategias Metodológicas Activas",
      "Recursos Didácticos",
      "Indicadores y Técnica de Evaluación",
    ];
    const hRow = sheet.getRow(8);
    hRow.height = 24;
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
    });

    for (let i = 0; i < 6; i++) {
      sheet.getRow(9 + i).height = 36;
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
