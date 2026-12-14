import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateAreaConsolidadoReport, isAiConfigured } from "@/lib/ai";
import {
  DELIVERABLE_TYPE_LABELS,
  readAcademicStore,
} from "@/lib/academic-store";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || (profile.role !== "coordinador" && profile.role !== "rector")) {
    return NextResponse.json(
      { error: "Acceso restringido a Coordinación de Área." },
      { status: 403 }
    );
  }

  if (!isAiConfigured()) {
    return NextResponse.json(
      { error: "El motor de IA (OPENAI_API_KEY) no está configurado." },
      { status: 503 }
    );
  }

  let areaFilter = "Todas las áreas";
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (typeof body.area === "string" && body.area.trim()) {
      areaFilter = body.area.trim();
    }
  } catch {
    // Usar todas las áreas
  }

  const [store, docsCountRes] = await Promise.all([
    readAcademicStore(),
    supabase
      .from("documents")
      .select("id", { count: "exact", head: true })
      .in("access_level", ["publico", "interno"]),
  ]);

  const list =
    areaFilter === "Todas las áreas"
      ? store.deliverables
      : store.deliverables.filter((d) => d.academicArea === areaFilter);

  const approvedCount = list.filter((d) => d.status === "aprobado").length;
  const pendingCount = list.filter(
    (d) => d.status === "pendiente_revision"
  ).length;
  const observedCount = list.filter((d) => d.status === "observado").length;
  const uniqueDocentesCount = new Set(list.map((d) => d.docenteId)).size;

  const byTypeMap = new Map<string, number>();
  const byAreaMap = new Map<string, { total: number; approved: number }>();

  for (const d of list) {
    const tLabel = DELIVERABLE_TYPE_LABELS[d.deliverableType];
    byTypeMap.set(tLabel, (byTypeMap.get(tLabel) ?? 0) + 1);
    const prev = byAreaMap.get(d.academicArea) ?? { total: 0, approved: 0 };
    prev.total++;
    if (d.status === "aprobado") prev.approved++;
    byAreaMap.set(d.academicArea, prev);
  }

  try {
    const report = await generateAreaConsolidadoReport({
      areaFilter,
      totalDeliverables: list.length,
      approvedCount,
      pendingCount,
      observedCount,
      uniqueDocentesCount,
      byDeliverableType: Array.from(byTypeMap.entries()).map(([type, count]) => ({
        type,
        count,
      })),
      byArea: Array.from(byAreaMap.entries()).map(([area, v]) => ({
        area,
        total: v.total,
        approved: v.approved,
      })),
      totalRepoDocs: docsCountRes.count ?? 0,
    });

    return NextResponse.json({ ok: true, report });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "No se pudo generar el consolidado con IA.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
