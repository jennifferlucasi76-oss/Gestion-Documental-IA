import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  readSecretariaStore,
  writeSecretariaStore,
} from "@/lib/secretaria-store";

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || (profile.role !== "secretaria" && profile.role !== "rector")) {
    return NextResponse.json(
      { error: "Solo Secretaría o Rectorado puede validar y corregir la clasificación IA." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const documentId = String(body.documentId ?? "").trim();
  const title = String(body.title ?? "").trim().slice(0, 160);
  const documentTypeId = String(body.documentTypeId ?? "").trim();
  const accessLevel = String(body.accessLevel ?? "").trim();
  const emissionDate = String(body.emissionDate ?? "").trim() || null;
  const author = String(body.author ?? "").trim().slice(0, 160) || null;
  const originDepartment =
    String(body.originDepartment ?? "").trim().slice(0, 160) || null;
  const topic = String(body.topic ?? "").trim().slice(0, 180) || null;
  const summary = String(body.summary ?? "").trim().slice(0, 600) || null;
  const notes = String(body.notes ?? "").trim().slice(0, 400);

  const rawKeywords = Array.isArray(body.keywords)
    ? body.keywords.map((k) => String(k).trim()).filter(Boolean)
    : String(body.keywords ?? "")
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
  const keywords = Array.from(new Set(rawKeywords)).slice(0, 15);

  if (!documentId || !title || !documentTypeId) {
    return NextResponse.json(
      { error: "Completa el título y la categoría documental." },
      { status: 400 }
    );
  }

  if (
    accessLevel !== "publico" &&
    accessLevel !== "interno" &&
    accessLevel !== "confidencial"
  ) {
    return NextResponse.json(
      { error: "Nivel de acceso inválido." },
      { status: 400 }
    );
  }

  if (emissionDate && !/^\d{4}-\d{2}-\d{2}$/.test(emissionDate)) {
    return NextResponse.json(
      { error: "La fecha de emisión debe tener formato AAAA-MM-DD." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const [docRes, typeRes] = await Promise.all([
    admin
      .from("documents")
      .select("id, document_types(name)")
      .eq("id", documentId)
      .maybeSingle(),
    admin
      .from("document_types")
      .select("id, name")
      .eq("id", documentTypeId)
      .maybeSingle(),
  ]);

  if (!docRes.data || !typeRes.data) {
    return NextResponse.json(
      { error: "Documento o categoría documental no encontrada." },
      { status: 404 }
    );
  }

  const prevDt = Array.isArray(docRes.data.document_types)
    ? docRes.data.document_types[0]
    : docRes.data.document_types;

  // Actualizar documento principal en public.documents
  const { error: upDocErr } = await admin
    .from("documents")
    .update({
      title,
      document_type_id: documentTypeId,
      access_level: accessLevel,
    })
    .eq("id", documentId);

  if (upDocErr) {
    return NextResponse.json(
      { error: `No se pudo actualizar el documento: ${upDocErr.message}` },
      { status: 500 }
    );
  }

  // Actualizar o insertar metadatos PLN en public.document_metadata
  const { data: existingMeta } = await admin
    .from("document_metadata")
    .select("id")
    .eq("document_id", documentId)
    .maybeSingle();

  if (existingMeta) {
    const { error: upMetaErr } = await admin
      .from("document_metadata")
      .update({
        emission_date: emissionDate,
        author,
        origin_department: originDepartment,
        topic,
        keywords,
        summary,
      })
      .eq("id", existingMeta.id);

    if (upMetaErr) {
      return NextResponse.json(
        { error: `No se pudieron actualizar los metadatos: ${upMetaErr.message}` },
        { status: 500 }
      );
    }
  } else {
    await admin.from("document_metadata").insert({
      document_id: documentId,
      emission_date: emissionDate,
      author,
      origin_department: originDepartment,
      topic,
      keywords,
      summary,
    });
  }

  // Registrar validación humana en secretaria-store
  const validationRecord = {
    documentId,
    validatedBy: profile.full_name || "Secretaría General",
    validatedAt: new Date().toISOString(),
    previousCategory: prevDt?.name ?? "Sin clasificar",
    finalCategory: typeRes.data.name,
    notes,
  };

  const store = await readSecretariaStore();
  store.validations[documentId] = validationRecord;
  await writeSecretariaStore(store);

  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "UPDATE_TAXONOMY",
      document_id: documentId,
      details: {
        operation: "VALIDATE_NLP_CLASSIFICATION",
        category_name: typeRes.data.name,
        previous_category: prevDt?.name ?? "Sin clasificar",
        access_level: accessLevel,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({
    ok: true,
    validation: validationRecord,
    finalCategoryName: typeRes.data.name,
  });
}
