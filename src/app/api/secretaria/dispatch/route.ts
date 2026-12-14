import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  readSecretariaStore,
  writeSecretariaStore,
  type DispatchDeliveryChannel,
  type DispatchRecord,
  type DispatchRequestType,
} from "@/lib/secretaria-store";

function isRequestType(val: string): val is DispatchRequestType {
  return val === "interna" || val === "externa";
}

function isChannel(val: string): val is DispatchDeliveryChannel {
  return (
    val === "correo" ||
    val === "presencial" ||
    val === "quipux" ||
    val === "sistema"
  );
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const store = await readSecretariaStore();
  return NextResponse.json({ dispatches: store.dispatches });
}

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
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || (profile.role !== "secretaria" && profile.role !== "rector")) {
    return NextResponse.json(
      { error: "Solo Secretaría o Rectorado puede registrar despachos." },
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
  const requestType = String(body.requestType ?? "").trim();
  const requesterName = String(body.requesterName ?? "").trim().slice(0, 120);
  const requesterEntity = String(body.requesterEntity ?? "").trim().slice(0, 140);
  const deliveryChannel = String(body.deliveryChannel ?? "correo").trim();
  const notes = String(body.notes ?? "").trim().slice(0, 500);

  if (!documentId || requesterName.length < 3 || requesterEntity.length < 2) {
    return NextResponse.json(
      {
        error:
          "Selecciona el documento a despachar y completa el nombre y dependencia/entidad solicitante.",
      },
      { status: 400 }
    );
  }

  if (!isRequestType(requestType) || !isChannel(deliveryChannel)) {
    return NextResponse.json(
      { error: "Tipo de solicitud o canal de despacho inválido." },
      { status: 400 }
    );
  }

  const { data: doc } = await supabase
    .from("documents")
    .select("id, title, file_name")
    .eq("id", documentId)
    .maybeSingle();

  if (!doc) {
    return NextResponse.json(
      { error: "El documento seleccionado no existe o no tienes acceso." },
      { status: 404 }
    );
  }

  const store = await readSecretariaStore();
  const year = new Date().getUTCFullYear();
  const seq = String(store.dispatches.length + 1).padStart(4, "0");

  const dispatch: DispatchRecord = {
    id: crypto.randomUUID(),
    code: `DESP-${year}-${seq}`,
    documentId: doc.id,
    documentTitle: doc.title,
    fileName: doc.file_name,
    requestType,
    requesterName,
    requesterEntity,
    deliveryChannel,
    notes,
    dispatchedBy: profile.full_name || "Secretaría General",
    dispatchedAt: new Date().toISOString(),
  };

  store.dispatches = [dispatch, ...store.dispatches].slice(0, 300);
  await writeSecretariaStore(store);

  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "DOWNLOAD",
      document_id: doc.id,
      details: {
        module: "DESPACHO_SECRETARIA",
        dispatch_code: dispatch.code,
        request_type: requestType,
        requester_name: requesterName,
        requester_entity: requesterEntity,
        file_name: doc.file_name,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({ ok: true, dispatch }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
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

  if (!profile || (profile.role !== "secretaria" && profile.role !== "rector")) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Falta el ID del despacho." }, { status: 400 });
  }

  const store = await readSecretariaStore();
  store.dispatches = store.dispatches.filter((d) => d.id !== id);
  await writeSecretariaStore(store);

  return NextResponse.json({ ok: true });
}
