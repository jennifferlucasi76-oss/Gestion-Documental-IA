import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { verifyRectorApiCaller } from "@/lib/supabase/admin";
import { isValidRole } from "@/lib/roles";
import {
  readEvaluationStore,
  writeEvaluationStore,
  type SatisfactionSurveyRecord,
} from "@/lib/evaluation-store";

function parseLikert(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 5) return null;
  return n;
}

export async function POST(request: NextRequest) {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const evaluatorName = String(body.evaluatorName ?? "").trim().slice(0, 120);
  const evaluatorRole = body.evaluatorRole;
  const usability = parseLikert(body.usability);
  const searchSpeed = parseLikert(body.searchSpeed);
  const aiAccuracy = parseLikert(body.aiAccuracy);
  const metadataQuality = parseLikert(body.metadataQuality);
  const securityTrust = parseLikert(body.securityTrust);
  const rawMinutes = Number(body.traditionalMinutes ?? 15);
  const traditionalMinutes =
    Number.isFinite(rawMinutes) && rawMinutes >= 1 && rawMinutes <= 240
      ? Number(rawMinutes.toFixed(1))
      : 15;
  const comments = String(body.comments ?? "").trim().slice(0, 600);

  if (evaluatorName.length < 3) {
    return NextResponse.json(
      { error: "Ingresa el nombre del evaluador (mínimo 3 caracteres)." },
      { status: 400 }
    );
  }

  if (!isValidRole(evaluatorRole)) {
    return NextResponse.json(
      { error: "Selecciona un rol institucional válido para el evaluador." },
      { status: 400 }
    );
  }

  if (
    usability === null ||
    searchSpeed === null ||
    aiAccuracy === null ||
    metadataQuality === null ||
    securityTrust === null
  ) {
    return NextResponse.json(
      { error: "Todos los criterios deben calificarse en escala Likert del 1 al 5." },
      { status: 400 }
    );
  }

  const overallScore = Number(
    (
      (usability + searchSpeed + aiAccuracy + metadataQuality + securityTrust) /
      5
    ).toFixed(2)
  );

  const record: SatisfactionSurveyRecord = {
    id: randomUUID(),
    submittedAt: new Date().toISOString(),
    evaluatorName,
    evaluatorRole,
    usability,
    searchSpeed,
    aiAccuracy,
    metadataQuality,
    securityTrust,
    traditionalMinutes,
    overallScore,
    comments,
  };

  try {
    const store = await readEvaluationStore();
    store.surveys = [record, ...store.surveys].slice(0, 300);
    await writeEvaluationStore(store);
    return NextResponse.json({ ok: true, survey: record }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "No se pudo guardar la evaluación de satisfacción.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json(
      { error: "Falta el identificador de la encuesta a eliminar." },
      { status: 400 }
    );
  }

  const store = await readEvaluationStore();
  store.surveys = store.surveys.filter((s) => s.id !== id);
  await writeEvaluationStore(store);

  return NextResponse.json({ ok: true });
}
