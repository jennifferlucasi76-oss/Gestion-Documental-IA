import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeSha256 } from "@/lib/security";
import { isMailerConfigured, sendDispatchedDocumentEmail } from "@/lib/mailer";
import { readAcademicStore, writeAcademicStore } from "@/lib/academic-store";
import {
  readSecretariaStore,
  writeSecretariaStore,
  type DispatchDeliveryChannel,
  type DispatchRecord,
  type DispatchRequestType,
} from "@/lib/secretaria-store";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
  const recipientEmail = String(body.recipientEmail ?? "").trim().toLowerCase().slice(0, 160);
  const notes = String(body.notes ?? "").trim().slice(0, 500);
  const deceCaseId =
    typeof body.deceCaseId === "string" && body.deceCaseId.trim()
      ? body.deceCaseId.trim()
      : null;
  const extraDocumentIds = Array.isArray(body.extraDocumentIds)
    ? Array.from(
        new Set(
          body.extraDocumentIds
            .map((v) => String(v ?? "").trim())
            .filter((v) => v && v !== documentId)
        )
      ).slice(0, 6)
    : [];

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

  if (deliveryChannel === "correo") {
    if (!recipientEmail || !EMAIL_REGEX.test(recipientEmail)) {
      return NextResponse.json(
        {
          error:
            "Ingresa un correo electrónico válido del destinatario para enviar el documento adjunto.",
        },
        { status: 400 }
      );
    }
    if (!isMailerConfigured()) {
      return NextResponse.json(
        {
          error:
            "El servicio SMTP no está configurado en el servidor para enviar correos.",
        },
        { status: 503 }
      );
    }
  }

  const { data: doc } = await supabase
    .from("documents")
    .select("id, title, file_name, file_type, storage_path, sha256_hash")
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
  const dispatchCode = `DESP-${year}-${seq}`;
  const dispatchedBy = profile.full_name || "Secretaría General";

  let emailSent = false;

  if (deliveryChannel === "correo") {
    // Descargar el archivo real desde Storage, verificar integridad SHA-256 y enviar adjunto
    const admin = createAdminClient();
    const { data: blob, error: dlErr } = await admin.storage
      .from("documentos")
      .download(doc.storage_path);

    if (dlErr || !blob) {
      return NextResponse.json(
        {
          error: `No se pudo recuperar el archivo original desde Storage para enviarlo: ${
            dlErr?.message ?? "desconocido"
          }`,
        },
        { status: 500 }
      );
    }

    const fileBuffer = Buffer.from(await blob.arrayBuffer());
    const liveHash = computeSha256(fileBuffer);

    if (liveHash !== doc.sha256_hash) {
      return NextResponse.json(
        {
          error:
            "Alerta de seguridad: la verificación SHA-256 del archivo no coincide con la huella registrada. Envío bloqueado.",
        },
        { status: 409 }
      );
    }

    const mimeType =
      doc.file_type === "pdf"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    // Descargar y verificar SHA-256 de documentos de respaldo adicionales (libretas, reportes de materia, actas)
    const extraAttachments: Array<{
      title: string;
      fileName: string;
      fileBuffer: Buffer;
      fileMimeType: string;
      sha256Hash: string;
    }> = [];

    if (extraDocumentIds.length > 0) {
      const { data: extraDocs } = await supabase
        .from("documents")
        .select("id, title, file_name, file_type, storage_path, sha256_hash")
        .in("id", extraDocumentIds);

      for (const ex of extraDocs ?? []) {
        const { data: exBlob } = await admin.storage
          .from("documentos")
          .download(ex.storage_path);
        if (!exBlob) continue;
        const exBuf = Buffer.from(await exBlob.arrayBuffer());
        const exHash = computeSha256(exBuf);
        if (exHash !== ex.sha256_hash) {
          return NextResponse.json(
            {
              error: `Alerta de seguridad: la verificación SHA-256 del documento adjunto "${ex.file_name}" no coincide. Envío bloqueado.`,
            },
            { status: 409 }
          );
        }
        extraAttachments.push({
          title: ex.title,
          fileName: ex.file_name,
          fileBuffer: exBuf,
          fileMimeType:
            ex.file_type === "pdf"
              ? "application/pdf"
              : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          sha256Hash: ex.sha256_hash,
        });
      }
    }

    try {
      await sendDispatchedDocumentEmail({
        to: recipientEmail,
        dispatchCode,
        requesterName,
        requesterEntity,
        requestType,
        documentTitle: doc.title,
        fileName: doc.file_name,
        fileBuffer,
        fileMimeType: mimeType,
        sha256Hash: doc.sha256_hash,
        dispatchedBy,
        notes,
        extraAttachments,
      });
      emailSent = true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo enviar el correo con el documento adjunto.";
      return NextResponse.json({ error: msg }, { status: 502 });
    }
  }

  const dispatch: DispatchRecord = {
    id: crypto.randomUUID(),
    code: dispatchCode,
    documentId: doc.id,
    documentTitle: doc.title,
    fileName: doc.file_name,
    requestType,
    requesterName,
    requesterEntity,
    recipientEmail: deliveryChannel === "correo" ? recipientEmail : null,
    emailSent,
    deliveryChannel,
    notes,
    dispatchedBy,
    dispatchedAt: new Date().toISOString(),
  };

  store.dispatches = [dispatch, ...store.dispatches].slice(0, 300);
  await writeSecretariaStore(store);

  // Si corresponde a un reporte docente DECE, marcarlo como notificado al representante
  if (deceCaseId) {
    try {
      const academicStore = await readAcademicStore();
      const targetIdx = academicStore.deceCases.findIndex(
        (c) => c.id === deceCaseId
      );
      if (targetIdx !== -1) {
        const nowIso = new Date().toISOString();
        academicStore.deceCases[targetIdx] = {
          ...academicStore.deceCases[targetIdx],
          secretariaDispatchStatus: "notificado",
          secretariaDispatchedAt: nowIso,
          secretariaDispatchedBy: dispatchedBy,
          secretariaDispatchCode: dispatch.code,
          updatedAt: nowIso,
        };
        await writeAcademicStore(academicStore);
      }
    } catch {
      // No bloquear la respuesta de despacho por sincronización auxiliar
    }
  }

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
        recipient_email: dispatch.recipientEmail,
        email_sent: emailSent,
        file_name: doc.file_name,
        dece_case_id: deceCaseId,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({ ok: true, dispatch, emailSent }, { status: 201 });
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
