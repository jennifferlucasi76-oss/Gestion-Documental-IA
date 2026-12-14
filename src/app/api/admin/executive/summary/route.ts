import { NextResponse } from "next/server";
import { verifyRectorApiCaller } from "@/lib/supabase/admin";
import { generateExecutiveAiReport, isAiConfigured } from "@/lib/ai";
import {
  getExecutiveAnalytics,
  toAiSummaryInput,
} from "@/lib/executive-analytics";

export async function POST() {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        error:
          "El motor de IA (OPENAI_API_KEY) no está configurado en el servidor.",
      },
      { status: 503 }
    );
  }

  try {
    const analytics = await getExecutiveAnalytics();
    const report = await generateExecutiveAiReport(toAiSummaryInput(analytics));
    return NextResponse.json({ ok: true, report });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "No se pudo generar el consolidado ejecutivo con IA.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
