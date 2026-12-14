import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";
import { readSecretariaStore } from "@/lib/secretaria-store";

const CHANNEL_LABEL: Record<string, string> = {
  correo: "Correo Institucional",
  presencial: "Presencial / Impreso",
  quipux: "Oficio / Quipux",
  sistema: "Descarga directa SGDI-IA",
};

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

  if (!profile || (profile.role !== "secretaria" && profile.role !== "rector")) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const store = await readSecretariaStore();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Unidad Educativa San José - Secretaría General (SGDI-IA)";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Registro de Despachos", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
  });

  sheet.columns = [
    { width: 18 },
    { width: 20 },
    { width: 14 },
    { width: 24 },
    { width: 24 },
    { width: 26 },
    { width: 32 },
    { width: 20 },
    { width: 22 },
    { width: 32 },
  ];

  sheet.mergeCells("A1:J1");
  const t = sheet.getCell("A1");
  t.value =
    "UNIDAD EDUCATIVA SAN JOSÉ — REGISTRO OFICIAL DE DESPACHOS DOCUMENTALES (SECRETARÍA)";
  t.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF981018" } };
  sheet.getRow(1).height = 28;

  sheet.mergeCells("A2:J2");
  const s = sheet.getCell("A2");
  s.value = `Generado el ${formatDateEc(new Date().toISOString())} por ${profile.full_name} • Control de entregas internas y externas`;
  s.font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF594300" } };
  s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8D000" } };
  sheet.getRow(2).height = 20;

  const hRow = sheet.getRow(4);
  hRow.height = 24;
  [
    "Código Trámite",
    "Fecha y Hora",
    "Tipo",
    "Solicitante",
    "Dependencia / Entidad",
    "Correo Destinatario",
    "Documento Despachado",
    "Canal Entrega",
    "Atendido Por",
    "Observaciones",
  ].forEach((lbl, i) => {
    const c = hRow.getCell(i + 1);
    c.value = lbl;
    c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7A0C13" } };
  });

  store.dispatches.forEach((d, idx) => {
    const r = sheet.getRow(5 + idx);
    r.height = 21;
    [
      d.code,
      formatDateEc(d.dispatchedAt),
      d.requestType === "interna" ? "Interna" : "Externa",
      d.requesterName,
      d.requesterEntity,
      d.recipientEmail || "—",
      `${d.documentTitle} (${d.fileName})`,
      CHANNEL_LABEL[d.deliveryChannel] ?? d.deliveryChannel,
      d.dispatchedBy,
      d.notes || "—",
    ].forEach((val, ci) => {
      const cell = r.getCell(ci + 1);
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

  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Registro_Despachos_Secretaria_${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
