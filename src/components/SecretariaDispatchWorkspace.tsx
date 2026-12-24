"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  FileText,
  GraduationCap,
  Inbox,
  Link2,
  Loader2,
  Mail,
  MailOpen,
  Paperclip,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { DocumentPreviewModal } from "@/components/DocumentPreviewModal";
import {
  extractBestExcerpt,
  splitTextWithHighlights,
} from "@/lib/search-highlight";
import type {
  DispatchDeliveryChannel,
  DispatchRecord,
  DispatchRequestType,
} from "@/lib/secretaria-store";

export interface DispatchableDocOption {
  id: string;
  title: string;
  fileName: string;
  categoryName: string;
  accessLevel: string;
}

export interface InternalStaffOption {
  id: string;
  fullName: string;
  identification: string;
  role: string;
  roleLabel: string;
  email: string;
}

export interface RegisteredRepresentativeOption {
  id: string;
  repIdNumber: string;
  repName: string;
  repEmail: string;
  studentIdNumber: string;
  studentName: string;
  gradeCourse: string;
}

export interface PendingDeceNotificationItem {
  caseId: string;
  studentCode: string;
  studentName: string;
  studentIdNumber: string | null;
  gradeCourse: string;
  docenteName: string;
  categoryLabel: string;
  priority: "baja" | "media" | "alta";
  summary: string;
  recommendations: string;
  reportDocumentId: string;
  reportFileName: string;
  linkedDocumentTitle: string | null;
  attachedDocuments: Array<{
    id: string;
    title: string;
    fileName: string;
  }>;
  repName: string | null;
  repIdNumber: string | null;
  repEmail: string | null;
  repPhone: string | null;
  createdAt: string;
}

interface SemanticMatch {
  document_id: string;
  title: string;
  file_name: string;
  document_type_name: string | null;
  access_level: string;
  chunk_text: string;
  summary?: string | null;
  author?: string | null;
  similarity: number;
}

interface UnifiedPersonSuggestion {
  key: string;
  kind: "representante" | "personal";
  name: string;
  identification: string;
  entityLabel: string;
  email: string;
  badgeLabel: string;
  subtitle: string;
  searchBlob: string;
}

const CHANNEL_LABEL: Record<DispatchDeliveryChannel, string> = {
  correo: "Correo Institucional",
  presencial: "Presencial / Impreso",
  quipux: "Oficio / Quipux",
  sistema: "Sistema SGDI-IA",
};

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-EC", {
      timeZone: "America/Guayaquil",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function SecretariaDispatchWorkspace({
  initialDispatches,
  initialPendingDeceReports = [],
  documents,
  internalStaff,
  registeredRepresentatives = [],
  aiConfigured,
}: {
  initialDispatches: DispatchRecord[];
  initialPendingDeceReports?: PendingDeceNotificationItem[];
  documents: DispatchableDocOption[];
  internalStaff: InternalStaffOption[];
  registeredRepresentatives?: RegisteredRepresentativeOption[];
  aiConfigured: boolean;
}) {
  const [dispatches, setDispatches] =
    useState<DispatchRecord[]>(initialDispatches);
  const [pendingDece, setPendingDece] = useState<PendingDeceNotificationItem[]>(
    initialPendingDeceReports
  );
  const [openedDeceId, setOpenedDeceId] = useState<string | null>(null);
  const [deceRecipientOverride, setDeceRecipientOverride] = useState<
    Record<string, string>
  >({});
  const [deceNoteOverride, setDeceNoteOverride] = useState<
    Record<string, string>
  >({});
  const [deceExcludedAttachments, setDeceExcludedAttachments] = useState<
    Record<string, string[]>
  >({});
  const [dispatchingDeceId, setDispatchingDeceId] = useState<string | null>(
    null
  );
  const [rejectingCaseId, setRejectingCaseId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [submittingRejectId, setSubmittingRejectId] = useState<string | null>(
    null
  );
  const [confirmDeleteCaseId, setConfirmDeleteCaseId] = useState<string | null>(
    null
  );
  const [deletingDeceId, setDeletingDeceId] = useState<string | null>(null);
  const [inboxFeedback, setInboxFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const dispatchFormRef = useRef<HTMLElement | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | DispatchRequestType>(
    "all"
  );

  // Buscador semántico + exacto (nombre / cédula)
  const [searchQuery, setSearchQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [matches, setMatches] = useState<SemanticMatch[] | null>(null);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);

  // Formulario de despacho
  const [selectedDocId, setSelectedDocId] = useState<string>(
    documents[0]?.id ?? ""
  );
  const [requestType, setRequestType] =
    useState<DispatchRequestType>("externa");
  const [requesterName, setRequesterName] = useState("");
  const [requesterEntity, setRequesterEntity] = useState("");
  const [deliveryChannel, setDeliveryChannel] =
    useState<DispatchDeliveryChannel>("correo");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [autoLinkedHint, setAutoLinkedHint] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Índice unificado en memoria (Personal Institucional + Representantes/Estudiantes)
  const unifiedPeople = useMemo<UnifiedPersonSuggestion[]>(() => {
    const staffItems: UnifiedPersonSuggestion[] = internalStaff.map((s) => ({
      key: `staff-${s.id}`,
      kind: "personal",
      name: s.fullName,
      identification: s.identification,
      entityLabel: `${s.roleLabel} — Unidad Educativa San José`,
      email: s.email,
      badgeLabel: s.roleLabel,
      subtitle: `${s.identification ? `CI: ${s.identification} • ` : ""}${s.email || "Sin correo"}`,
      searchBlob: normalizeText(
        `${s.fullName} ${s.identification} ${s.roleLabel} ${s.email}`
      ),
    }));

    const repItems: UnifiedPersonSuggestion[] = registeredRepresentatives.map(
      (r) => ({
        key: `rep-${r.id}`,
        kind: "representante",
        name: r.repName,
        identification: r.repIdNumber,
        entityLabel: `Representante Legal — Est.: ${r.studentName} (${r.gradeCourse})`,
        email: r.repEmail,
        badgeLabel: "Representante Legal",
        subtitle: `Est.: ${r.studentName} (${r.gradeCourse}) • CI Est.: ${r.studentIdNumber} • ${r.repEmail}`,
        searchBlob: normalizeText(
          `${r.repName} ${r.repIdNumber} ${r.studentName} ${r.studentIdNumber} ${r.gradeCourse} ${r.repEmail} representante`
        ),
      })
    );

    return [...staffItems, ...repItems];
  }, [internalStaff, registeredRepresentatives]);

  // Sugerencias en tiempo real al escribir en "Nombre del Solicitante *"
  const liveSuggestions = useMemo(() => {
    const q = normalizeText(requesterName);
    if (!q) {
      // Mostrar primero el personal institucional + primeros representantes al enfocar vacío
      return unifiedPeople.slice(0, 8);
    }
    const tokens = q.split(" ").filter(Boolean);
    const matched = unifiedPeople.filter((p) =>
      tokens.every((t) => p.searchBlob.includes(t))
    );
    return matched.slice(0, 10);
  }, [requesterName, unifiedPeople]);

  function applyPersonSelection(
    person: UnifiedPersonSuggestion,
    sourceLabel?: string
  ) {
    setRequestType(person.kind === "representante" ? "externa" : "interna");
    setRequesterName(person.name);
    setRequesterEntity(person.entityLabel);
    if (person.email) {
      setRecipientEmail(person.email);
    }
    setShowSuggestions(false);
    setAutoLinkedHint(
      sourceLabel ??
        `Datos completados desde el directorio: ${person.name} (${person.badgeLabel}).`
    );
  }

  // Enlace inteligente: detecta automáticamente qué representante o docente corresponde al documento elegido
  function detectPersonForMatch(match: SemanticMatch): UnifiedPersonSuggestion | null {
    const docText = normalizeText(
      [
        match.title,
        match.file_name,
        match.author ?? "",
        match.summary ?? "",
        match.chunk_text,
      ].join(" ")
    );

    // 1. Coincidencia exacta por cédula de estudiante o representante
    for (const r of registeredRepresentatives) {
      if (
        (r.studentIdNumber && docText.includes(r.studentIdNumber)) ||
        (r.repIdNumber && docText.includes(r.repIdNumber))
      ) {
        return (
          unifiedPeople.find((p) => p.key === `rep-${r.id}`) ?? null
        );
      }
    }

    // 2. Coincidencia exacta por cédula de docente o coordinador (priorizando sobre rector/secretaria firmantes)
    const nonSignerStaff = internalStaff.filter(
      (s) => s.role === "docente" || s.role === "coordinador"
    );
    for (const s of nonSignerStaff) {
      if (s.identification && docText.includes(s.identification)) {
        return (
          unifiedPeople.find((p) => p.key === `staff-${s.id}`) ?? null
        );
      }
    }

    // 3. Coincidencia por nombre completo (al menos 2 palabras clave del nombre) de estudiante o representante
    const matchesByTokens = (fullName: string) => {
      const words = normalizeText(fullName)
        .split(" ")
        .filter((w) => w.length >= 3);
      if (words.length < 2) return false;
      const hits = words.filter((w) => docText.includes(w)).length;
      return hits >= Math.min(3, words.length);
    };

    for (const r of registeredRepresentatives) {
      if (matchesByTokens(r.studentName) || matchesByTokens(r.repName)) {
        return (
          unifiedPeople.find((p) => p.key === `rep-${r.id}`) ?? null
        );
      }
    }

    // 4. Coincidencia por nombre de docente o coordinador
    for (const s of nonSignerStaff) {
      if (matchesByTokens(s.fullName)) {
        return (
          unifiedPeople.find((p) => p.key === `staff-${s.id}`) ?? null
        );
      }
    }

    // 5. Si el usuario buscó un nombre o cédula concreta en el buscador, usarlo como pista
    const qNorm = normalizeText(searchQuery);
    if (qNorm.length >= 3) {
      const qTokens = qNorm.split(" ").filter((t) => t.length >= 3);
      if (qTokens.length > 0) {
        const fromQuery = unifiedPeople.find((p) =>
          qTokens.every((t) => p.searchBlob.includes(t))
        );
        if (fromQuery) return fromQuery;
      }
    }

    return null;
  }

  function handleSelectDocumentForDispatch(match: SemanticMatch) {
    setSelectedDocId(match.document_id);
    setDispatchError(null);
    setDispatchSuccess(null);

    const detected = detectPersonForMatch(match);
    if (detected) {
      applyPersonSelection(
        detected,
        `Documento enlazado automáticamente con ${detected.name} (${detected.badgeLabel}). Verifica y despacha.`
      );
    } else {
      setAutoLinkedHint(
        `Documento "${match.title}" seleccionado. Escribe el nombre del solicitante para autocompletar desde el directorio.`
      );
    }
    dispatchFormRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function handleSemanticSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSearchError(
        "Escribe al menos 3 caracteres (nombre, cédula o asunto) para localizar el documento."
      );
      return;
    }

    setSearching(true);
    setSearchError(null);
    setSubmittedQuery(q);
    try {
      const res = await fetch("/api/documents/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, minSimilarity: 0.22, limit: 8 }),
      });
      const payload = (await res.json()) as {
        results?: SemanticMatch[];
        error?: string;
      };
      if (!res.ok) {
        setSearchError(payload.error || "Error en la búsqueda semántica.");
      } else {
        setMatches(payload.results ?? []);
      }
    } catch {
      setSearchError("Error de red al buscar en el repositorio.");
    } finally {
      setSearching(false);
    }
  }

  async function handleRegisterDispatch(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setDispatchError(null);
    setDispatchSuccess(null);

    try {
      const res = await fetch("/api/secretaria/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: selectedDocId,
          requestType,
          requesterName,
          requesterEntity,
          deliveryChannel,
          recipientEmail: deliveryChannel === "correo" ? recipientEmail : "",
          notes,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        dispatch?: DispatchRecord;
        emailSent?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.dispatch) {
        setDispatchError(
          payload.error || "No se pudo registrar el despacho documental."
        );
      } else {
        setDispatches((prev) => [payload.dispatch!, ...prev]);
        setRequesterName("");
        setRequesterEntity("");
        setRecipientEmail("");
        setNotes("");
        setAutoLinkedHint(null);
        setDispatchSuccess(
          payload.emailSent
            ? `Despacho ${payload.dispatch.code} enviado por correo a ${payload.dispatch.recipientEmail} con el archivo adjunto e integridad SHA-256 verificada.`
            : `Despacho ${payload.dispatch.code} registrado y auditado para "${payload.dispatch.documentTitle}".`
        );
      }
    } catch {
      setDispatchError("Error de red al registrar el despacho.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDispatch(id: string) {
    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/secretaria/dispatch?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setDispatches((prev) => prev.filter((d) => d.id !== id));
      }
    } finally {
      setDeletingId(null);
    }
  }

  function toggleDeceAttachment(caseId: string, docId: string) {
    setDeceExcludedAttachments((prev) => {
      const current = prev[caseId] ?? [];
      const next = current.includes(docId)
        ? current.filter((id) => id !== docId)
        : [...current, docId];
      return { ...prev, [caseId]: next };
    });
  }

  async function handleQuickDispatchDece(item: PendingDeceNotificationItem) {
    const targetEmail = (
      deceRecipientOverride[item.caseId] ??
      item.repEmail ??
      ""
    ).trim();
    const targetName =
      item.repName?.trim() || `Representante Legal de ${item.studentName}`;

    if (!targetEmail || !targetEmail.includes("@")) {
      setInboxFeedback({
        type: "error",
        text: `Ingresa un correo electrónico válido del representante de ${item.studentName} antes de despachar.`,
      });
      return;
    }

    const excluded = new Set(deceExcludedAttachments[item.caseId] ?? []);
    const activeExtras = (item.attachedDocuments ?? []).filter(
      (a) => !excluded.has(a.id)
    );
    const customNote = (deceNoteOverride[item.caseId] ?? "").trim();

    setDispatchingDeceId(item.caseId);
    setInboxFeedback(null);

    try {
      const res = await fetch("/api/secretaria/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: item.reportDocumentId,
          extraDocumentIds: activeExtras.map((a) => a.id),
          deceCaseId: item.caseId,
          requestType: "externa",
          requesterName: targetName,
          requesterEntity: `Representante Legal • ${item.gradeCourse}`,
          deliveryChannel: "correo",
          recipientEmail: targetEmail,
          notes:
            customNote ||
            `Notificación oficial DECE (${item.categoryLabel}) emitida por ${item.docenteName} sobre el estudiante ${item.studentName} (${item.gradeCourse}).`,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        dispatch?: DispatchRecord;
        error?: string;
      };
      if (!res.ok || !payload.dispatch) {
        setInboxFeedback({
          type: "error",
          text:
            payload.error ||
            "No se pudo enviar el reporte DECE al representante.",
        });
      } else {
        setDispatches((prev) => [payload.dispatch!, ...prev]);
        setPendingDece((prev) =>
          prev.filter((entry) => entry.caseId !== item.caseId)
        );
        setOpenedDeceId((prev) => (prev === item.caseId ? null : prev));
        setInboxFeedback({
          type: "success",
          text: `Reporte despachado (${payload.dispatch.code}) y enviado a ${targetName} (${targetEmail}) con el PDF oficial${
            activeExtras.length > 0
              ? ` + ${activeExtras.length} respaldo(s) adjunto(s)`
              : " adjunto"
          }.`,
        });
      }
    } catch {
      setInboxFeedback({
        type: "error",
        text: "Error de conexión al intentar enviar el reporte DECE al representante.",
      });
    } finally {
      setDispatchingDeceId(null);
    }
  }

  async function handleRejectDece(item: PendingDeceNotificationItem) {
    const cleanReason = rejectionReason.trim();
    if (cleanReason.length < 5) {
      setInboxFeedback({
        type: "error",
        text: "Escribe brevemente el motivo del rechazo para notificar al docente (mín. 5 caracteres).",
      });
      return;
    }

    setSubmittingRejectId(item.caseId);
    setInboxFeedback(null);
    try {
      const res = await fetch("/api/docente/dece", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.caseId,
          action: "reject_secretaria",
          rejectionReason: cleanReason,
        }),
      });
      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setInboxFeedback({
          type: "error",
          text: payload.error || "No se pudo rechazar el reporte.",
        });
      } else {
        setPendingDece((prev) =>
          prev.filter((entry) => entry.caseId !== item.caseId)
        );
        setOpenedDeceId((prev) => (prev === item.caseId ? null : prev));
        setRejectingCaseId(null);
        setRejectionReason("");
        setInboxFeedback({
          type: "success",
          text: `Reporte de ${item.studentName} rechazado y devuelto al docente ${item.docenteName} con el motivo indicado.`,
        });
      }
    } catch {
      setInboxFeedback({
        type: "error",
        text: "Error de red al rechazar el reporte.",
      });
    } finally {
      setSubmittingRejectId(null);
    }
  }

  async function handleDeleteDece(item: PendingDeceNotificationItem) {
    setDeletingDeceId(item.caseId);
    setInboxFeedback(null);
    try {
      const res = await fetch(
        `/api/docente/dece?id=${encodeURIComponent(item.caseId)}`,
        { method: "DELETE" }
      );
      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setInboxFeedback({
          type: "error",
          text: payload.error || "No se pudo eliminar el reporte.",
        });
      } else {
        setPendingDece((prev) =>
          prev.filter((entry) => entry.caseId !== item.caseId)
        );
        setOpenedDeceId((prev) => (prev === item.caseId ? null : prev));
        setConfirmDeleteCaseId(null);
        setInboxFeedback({
          type: "success",
          text: `Reporte de ${item.studentName} (${item.studentCode}) eliminado correctamente de la bandeja y del repositorio.`,
        });
      }
    } catch {
      setInboxFeedback({
        type: "error",
        text: "Error de red al eliminar el reporte.",
      });
    } finally {
      setDeletingDeceId(null);
    }
  }

  const openedDeceItem = useMemo(
    () => pendingDece.find((i) => i.caseId === openedDeceId) ?? null,
    [pendingDece, openedDeceId]
  );

  const filteredDispatches =
    typeFilter === "all"
      ? dispatches
      : dispatches.filter((d) => d.requestType === typeFilter);

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
              Atención de Solicitudes Internas y Externas
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Búsqueda Semántica y Despacho Documental
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-foreground/65">
              Busca por nombre, cédula o asunto con IA para localizar el
              documento exacto y enlazarlo automáticamente con el representante
              o docente registrado para despacharlo por correo con sello
              SHA-256.
            </p>
          </div>

          <a
            href="/api/secretaria/dispatch/export"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark"
          >
            <Download className="h-4 w-4 text-ue-gold" />
            Exportar Despachos (.xlsx)
          </a>
        </div>
      </section>

      {/* 1. Bandeja de Entrada estilo Correo Electrónico: Reportes Docentes (DECE) */}
      {(pendingDece.length > 0 || inboxFeedback) && (
        <section className="overflow-hidden rounded-3xl border-2 border-ue-crimson/25 bg-white shadow-sm">
          {/* Cabecera de la bandeja */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ue-border bg-gradient-to-r from-[#FFF8F8] via-white to-[#FFFDF4] px-6 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-ue-crimson text-ue-gold shadow-xs">
                <Inbox className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-ue-crimson-deep">
                    Bandeja de Reportes Docentes (DECE)
                  </h3>
                  <span className="rounded-full bg-ue-crimson px-2.5 py-0.5 text-[11px] font-bold text-ue-gold">
                    {pendingDece.length}{" "}
                    {pendingDece.length === 1 ? "nuevo" : "nuevos"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-foreground/65">
                  Haz clic en cualquier mensaje para abrir el detalle, revisar el
                  PDF y adjuntos, despacharlo al representante, rechazarlo o
                  eliminarlo.
                </p>
              </div>
            </div>
          </div>

          {/* Aviso de acción en bandeja */}
          {inboxFeedback && (
            <div
              className={`mx-6 mt-4 flex items-start justify-between gap-2 rounded-xl border p-3 text-xs ${
                inboxFeedback.type === "success"
                  ? "border-emerald-600/25 bg-emerald-50 text-emerald-800"
                  : "border-ue-crimson/30 bg-ue-crimson-soft/60 text-ue-crimson-deep"
              }`}
            >
              <div className="flex items-start gap-2">
                {inboxFeedback.type === "success" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                )}
                <span>{inboxFeedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setInboxFeedback(null)}
                className="rounded p-0.5 opacity-70 hover:opacity-100"
                aria-label="Cerrar mensaje"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Lista compacta estilo correo electrónico */}
          {pendingDece.length > 0 && (
            <div className="divide-y divide-ue-border/70">
              <div className="max-h-[260px] divide-y divide-ue-border/70 overflow-y-auto">
                {pendingDece.map((item) => {
                  const isOpen = openedDeceId === item.caseId;
                  const isHigh = item.priority === "alta";
                  const totalAttach = 1 + (item.attachedDocuments?.length ?? 0);
                  return (
                    <button
                      key={item.caseId}
                      type="button"
                      onClick={() => {
                        setOpenedDeceId(isOpen ? null : item.caseId);
                        setRejectingCaseId(null);
                        setConfirmDeleteCaseId(null);
                      }}
                      className={`flex w-full flex-col gap-2 px-6 py-3.5 text-left transition sm:flex-row sm:items-center sm:justify-between ${
                        isOpen
                          ? "bg-ue-crimson-soft/35"
                          : "bg-white hover:bg-background/80"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                            isOpen
                              ? "bg-ue-crimson text-ue-gold"
                              : "bg-ue-crimson-soft text-ue-crimson"
                          }`}
                        >
                          {isOpen ? (
                            <MailOpen className="h-4 w-4" />
                          ) : (
                            <Mail className="h-4 w-4" />
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                isHigh ? "bg-ue-crimson" : "bg-ue-gold-dark"
                              }`}
                              title={`Prioridad ${item.priority}`}
                            />
                            <span className="truncate text-xs font-bold text-foreground">
                              {item.docenteName}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-ue-crimson">
                              {item.studentCode}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                isHigh
                                  ? "border-ue-crimson/30 bg-ue-crimson-soft text-ue-crimson"
                                  : "border-ue-gold-dark/30 bg-ue-gold-soft text-[#7A5900]"
                              }`}
                            >
                              {item.priority.toUpperCase()}
                            </span>
                          </div>

                          <p className="mt-0.5 truncate text-xs text-foreground/85">
                            <strong className="font-semibold text-foreground">
                              {item.categoryLabel} — {item.studentName}
                            </strong>{" "}
                            <span className="text-ue-gray">
                              ({item.gradeCourse}) — {item.summary}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 pl-11 sm:pl-0">
                        <span className="inline-flex items-center gap-1 rounded-full border border-ue-border bg-background px-2 py-0.5 text-[10px] font-semibold text-foreground/75">
                          <Paperclip className="h-3 w-3 text-ue-crimson" />
                          {totalAttach} PDF
                        </span>
                        <span className="whitespace-nowrap font-mono text-[11px] text-ue-gray">
                          {formatDate(item.createdAt)}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-ue-crimson">
                          {isOpen ? "Abierto" : "Abrir"}
                          <ChevronRight
                            className={`h-4 w-4 transition-transform ${
                              isOpen ? "rotate-90" : ""
                            }`}
                          />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Panel lector tipo correo abierto */}
              {openedDeceItem && (
                <div className="bg-[#FDFBF9] p-6">
                  {(() => {
                    const item = openedDeceItem;
                    const isSending = dispatchingDeceId === item.caseId;
                    const isRejectingOpen = rejectingCaseId === item.caseId;
                    const isSubmittingReject =
                      submittingRejectId === item.caseId;
                    const isConfirmDelete = confirmDeleteCaseId === item.caseId;
                    const isDeleting = deletingDeceId === item.caseId;
                    const excludedSet = new Set(
                      deceExcludedAttachments[item.caseId] ?? []
                    );
                    const activeExtraCount = item.attachedDocuments.filter(
                      (a) => !excludedSet.has(a.id)
                    ).length;
                    const currentEmail =
                      deceRecipientOverride[item.caseId] ?? item.repEmail ?? "";
                    const currentNote = deceNoteOverride[item.caseId] ?? "";

                    return (
                      <div className="rounded-2xl border border-ue-crimson/20 bg-white p-5 shadow-xs space-y-4">
                        {/* Encabezado del correo abierto */}
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ue-border pb-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-ue-crimson px-2.5 py-0.5 font-mono text-[10px] font-bold text-ue-gold">
                                {item.studentCode}
                              </span>
                              <span className="rounded-full border border-ue-border bg-background px-2.5 py-0.5 text-[10px] font-semibold text-foreground/80">
                                {item.categoryLabel}
                              </span>
                              <span className="text-[11px] text-ue-gray">
                                Recibido: {formatDate(item.createdAt)}
                              </span>
                            </div>
                            <h4 className="text-base font-bold text-foreground">
                              Reporte de Seguimiento — {item.studentName} (
                              {item.gradeCourse})
                            </h4>
                            <p className="text-xs text-foreground/75">
                              <strong>De (Docente):</strong> {item.docenteName}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => setOpenedDeceId(null)}
                            className="inline-flex items-center gap-1 rounded-xl border border-ue-border px-2.5 py-1.5 text-xs font-semibold text-ue-gray hover:border-ue-crimson hover:text-ue-crimson"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cerrar vista
                          </button>
                        </div>

                        {/* Cuerpo del mensaje docente */}
                        <div className="space-y-2.5">
                          <div className="rounded-xl border border-ue-border/80 bg-background/60 p-3.5 text-xs leading-relaxed text-foreground/90">
                            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-ue-crimson">
                              Observación del Docente
                            </p>
                            {item.summary}
                          </div>

                          {item.recommendations && (
                            <div className="rounded-xl border border-ue-border/60 bg-white p-3 text-xs leading-relaxed text-foreground/80">
                              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-ue-gray">
                                Acciones Pedagógicas / Recomendaciones
                              </p>
                              {item.recommendations}
                            </div>
                          )}
                        </div>

                        {/* Bloque de archivos adjuntos que saldrán en el correo */}
                        <div className="rounded-2xl border border-ue-border bg-background/50 p-4 space-y-2.5">
                          <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <Paperclip className="h-3.5 w-3.5 text-ue-crimson" />
                            Archivos adjuntos para el representante (
                            {1 + activeExtraCount} archivo(s) verificados con
                            SHA-256)
                          </p>

                          <div className="grid gap-2 sm:grid-cols-2">
                            {/* PDF oficial principal (siempre incluido) */}
                            {item.reportDocumentId && (
                              <div className="flex items-center justify-between gap-2 rounded-xl border border-ue-crimson/30 bg-white px-3 py-2.5">
                                <div className="flex min-w-0 items-center gap-2">
                                  <FileText className="h-4 w-4 shrink-0 text-ue-crimson" />
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-bold text-foreground">
                                      PDF Oficial del Reporte DECE
                                    </p>
                                    <p className="truncate font-mono text-[10px] text-ue-gray">
                                      {item.reportFileName}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDocId(item.reportDocumentId)
                                  }
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-ue-crimson/30 bg-ue-crimson-soft/60 px-2.5 py-1 text-[11px] font-bold text-ue-crimson hover:bg-ue-crimson hover:text-white"
                                >
                                  <Eye className="h-3 w-3" />
                                  Ver PDF
                                </button>
                              </div>
                            )}

                            {/* Respaldos vinculados (libretas, reportes, asistencia) */}
                            {item.attachedDocuments.map((att) => {
                              const included = !excludedSet.has(att.id);
                              return (
                                <div
                                  key={att.id}
                                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                                    included
                                      ? "border-emerald-600/30 bg-white"
                                      : "border-ue-border bg-background/60 opacity-60"
                                  }`}
                                >
                                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={included}
                                      onChange={() =>
                                        toggleDeceAttachment(
                                          item.caseId,
                                          att.id
                                        )
                                      }
                                      className="h-3.5 w-3.5 shrink-0 accent-ue-crimson"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-semibold text-foreground">
                                        {att.title}
                                      </p>
                                      <p className="truncate font-mono text-[10px] text-ue-gray">
                                        {att.fileName}
                                      </p>
                                    </div>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDocId(att.id)}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-ue-border bg-white px-2 py-1 text-[11px] font-bold text-ue-crimson hover:border-ue-crimson"
                                  >
                                    <Eye className="h-3 w-3" />
                                    Ver
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Destinatario (Representante Legal) editable por si Secretaría necesita ajustar correo o nota */}
                        <div className="grid gap-3 rounded-2xl border border-emerald-600/20 bg-emerald-50/40 p-4 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900">
                              Para (Representante Legal):{" "}
                              <span className="font-semibold">
                                {item.repName || "No registrado en padrón"}
                                {item.repIdNumber
                                  ? ` • CI ${item.repIdNumber}`
                                  : ""}
                              </span>
                            </label>
                            <div className="relative mt-1.5">
                              <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-700" />
                              <input
                                type="email"
                                value={currentEmail}
                                onChange={(e) =>
                                  setDeceRecipientOverride((prev) => ({
                                    ...prev,
                                    [item.caseId]: e.target.value,
                                  }))
                                }
                                placeholder="correo.representante@ejemplo.com"
                                className="w-full rounded-xl border border-emerald-600/30 bg-white py-2 pl-9 pr-3 font-mono text-xs text-foreground outline-none focus:border-ue-crimson"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-emerald-900">
                              Mensaje adicional de Secretaría (opcional)
                            </label>
                            <input
                              type="text"
                              value={currentNote}
                              onChange={(e) =>
                                setDeceNoteOverride((prev) => ({
                                  ...prev,
                                  [item.caseId]: e.target.value,
                                }))
                              }
                              placeholder="Ej.: Se convoca a reunión presencial el viernes 08h00..."
                              className="mt-1.5 w-full rounded-xl border border-emerald-600/30 bg-white px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                            />
                          </div>
                        </div>

                        {/* Panel inline para Rechazar / Devolver al docente */}
                        {isRejectingOpen && (
                          <div className="rounded-2xl border border-amber-400/50 bg-amber-50/70 p-4 space-y-2.5">
                            <p className="text-xs font-bold text-amber-900">
                              Motivo del rechazo / devolución al docente{" "}
                              {item.docenteName}:
                            </p>
                            <textarea
                              rows={2}
                              value={rejectionReason}
                              onChange={(e) =>
                                setRejectionReason(e.target.value)
                              }
                              placeholder="Ej.: Falta adjuntar la libreta firmada del trimestre o corregir datos del curso..."
                              className="w-full rounded-xl border border-amber-400/60 bg-white px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                            />
                            <div className="flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingCaseId(null);
                                  setRejectionReason("");
                                }}
                                className="rounded-xl border border-ue-border bg-white px-3 py-1.5 text-xs font-semibold text-foreground/75 hover:bg-background"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={isSubmittingReject}
                                onClick={() => void handleRejectDece(item)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
                              >
                                {isSubmittingReject ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Ban className="h-3.5 w-3.5" />
                                )}
                                Confirmar Rechazo
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Panel inline de confirmación de eliminación */}
                        {isConfirmDelete && (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ue-crimson/35 bg-ue-crimson-soft/50 p-3.5 text-xs text-ue-crimson-deep">
                            <span>
                              ¿Seguro que deseas <strong>eliminar</strong> este
                              reporte de la bandeja y borrar su PDF borrador?
                              Esta acción quedará registrada en auditoría.
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCaseId(null)}
                                className="rounded-xl border border-ue-border bg-white px-3 py-1.5 text-xs font-semibold text-foreground/75"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleDeleteDece(item)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-ue-crimson px-3.5 py-1.5 text-xs font-bold text-white hover:bg-ue-crimson-dark disabled:opacity-60"
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                Sí, Eliminar
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Barra de acciones principales del correo abierto */}
                        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-ue-border pt-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingCaseId(
                                  isRejectingOpen ? null : item.caseId
                                );
                                setConfirmDeleteCaseId(null);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Rechazar / Devolver
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteCaseId(
                                  isConfirmDelete ? null : item.caseId
                                );
                                setRejectingCaseId(null);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-ue-crimson/30 bg-white px-3.5 py-2 text-xs font-bold text-ue-crimson transition hover:bg-ue-crimson-soft/50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Eliminar
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() => void handleQuickDispatchDece(item)}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
                          >
                            {isSending ? (
                              <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
                            ) : (
                              <Send className="h-4 w-4 text-ue-gold" />
                            )}
                            {isSending
                              ? "Verificando SHA-256 y enviando..."
                              : `Despachar al Representante (${1 + activeExtraCount} adjunto${
                                  activeExtraCount > 0 ? "s" : ""
                                })`}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 2. Localizar Expediente o Resolución con IA (en cascada, ancho completo) */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">
              Localizar Expediente o Resolución con IA
            </h3>
            <p className="text-xs text-foreground/60">
              Busca por nombre de estudiante/docente, cédula o temática
              (Público, Interno y Confidencial)
            </p>
          </div>
        </div>

          <form onSubmit={handleSemanticSearch} className="mt-4 flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ue-gray" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ej.: Bernal, 0953230844, Ezequiel, certificado laboral..."
                className="w-full rounded-xl border border-ue-border bg-background py-2.5 pl-9 pr-3 text-xs text-foreground outline-none focus:border-ue-crimson"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !aiConfigured}
              className="inline-flex items-center gap-1.5 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white hover:bg-ue-crimson-dark disabled:opacity-60"
            >
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-ue-gold" />
              ) : (
                <Search className="h-3.5 w-3.5 text-ue-gold" />
              )}
              Buscar
            </button>
          </form>

          {searchError && (
            <p className="mt-3 text-xs font-semibold text-ue-crimson">
              {searchError}
            </p>
          )}

          <div className="mt-4 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
            {matches === null ? (
              <p className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-6 text-center text-xs text-ue-gray">
                Escribe un nombre, número de cédula o motivo del trámite. Al
                seleccionar el resultado, el formulario de despacho se enlazará
                automáticamente con el solicitante y su correo.
              </p>
            ) : matches.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-6 text-center text-xs text-ue-gray">
                No se encontraron documentos con esa consulta.
              </p>
            ) : (
              matches.map((m) => {
                const isSelected = selectedDocId === m.document_id;
                const activeHighlightQuery = submittedQuery || searchQuery;
                const excerptInfo = extractBestExcerpt(
                  m.chunk_text || m.summary || m.title,
                  activeHighlightQuery,
                  260
                );
                const titleSegments = splitTextWithHighlights(
                  m.title,
                  activeHighlightQuery
                );
                const excerptSegments = splitTextWithHighlights(
                  excerptInfo.excerpt,
                  activeHighlightQuery
                );

                return (
                  <div
                    key={m.document_id}
                    className={`rounded-2xl border p-3.5 text-xs transition ${
                      isSelected
                        ? "border-ue-crimson bg-ue-crimson-soft/25 shadow-xs"
                        : "border-ue-border bg-background/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-ue-crimson px-2 py-0.5 font-mono text-[10px] font-bold text-ue-gold">
                        {Math.round(m.similarity * 100)}% relevancia
                      </span>
                      <span className="font-semibold text-ue-crimson">
                        {m.document_type_name ?? "Documento"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewDocId(m.document_id)}
                      className="mt-1.5 block text-left font-bold text-foreground transition hover:text-ue-crimson"
                    >
                      {titleSegments.map((seg, idx) =>
                        seg.highlight ? (
                          <mark
                            key={idx}
                            className="rounded bg-ue-gold/55 px-0.5 text-foreground"
                          >
                            {seg.text}
                          </mark>
                        ) : (
                          <span key={idx}>{seg.text}</span>
                        )
                      )}
                    </button>

                    <div className="mt-2 rounded-xl border-l-3 border-ue-gold bg-white/90 px-3 py-2 text-[11px] leading-relaxed text-foreground/80">
                      &ldquo;
                      {excerptInfo.hasLeadingEllipsis ? "..." : ""}
                      {excerptSegments.map((seg, idx) =>
                        seg.highlight ? (
                          <mark
                            key={idx}
                            className="rounded bg-ue-gold/55 px-0.5 font-semibold text-foreground"
                          >
                            {seg.text}
                          </mark>
                        ) : (
                          <span key={idx}>{seg.text}</span>
                        )
                      )}
                      {excerptInfo.hasTrailingEllipsis ? "..." : ""}
                      &rdquo;
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewDocId(m.document_id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-ue-crimson/30 bg-white px-2.5 py-1 text-[11px] font-bold text-ue-crimson transition hover:bg-ue-crimson-soft/40"
                        >
                          <Eye className="h-3 w-3" />
                          Vista previa
                        </button>
                        <a
                          href={`/api/documents/${m.document_id}/download`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-ue-crimson hover:underline"
                        >
                          <Download className="h-3 w-3" />
                          Descargar
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectDocumentForDispatch(m)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-ue-crimson px-3 py-1.5 text-[11px] font-bold text-white hover:bg-ue-crimson-dark"
                      >
                        <Link2 className="h-3 w-3 text-ue-gold" />
                        {isSelected
                          ? "Enlazado para Despacho"
                          : "Enlazar a Despacho"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
      </section>

      {/* 3. Registrar Despacho Oficial (en cascada debajo del localizador, ancho completo) */}
      <section
        ref={dispatchFormRef}
        className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
            <Send className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">
              Registrar Despacho Oficial
            </h3>
            <p className="text-xs text-foreground/60">
              Emite código de trámite trazable y envía el documento adjunto con
              verificación SHA-256
            </p>
          </div>
        </div>

          {autoLinkedHint && (
            <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-[11px] font-medium text-emerald-900">
              <div className="flex items-start gap-2">
                <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span>{autoLinkedHint}</span>
              </div>
              <button
                type="button"
                onClick={() => setAutoLinkedHint(null)}
                className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
                aria-label="Cerrar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <form onSubmit={handleRegisterDispatch} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Documento a Despachar *
              </label>
              <select
                value={selectedDocId}
                required
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs font-medium text-foreground outline-none focus:border-ue-crimson"
              >
                {documents.length === 0 ? (
                  <option value="">— No hay documentos en repositorio —</option>
                ) : (
                  documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      [{doc.categoryName}] {doc.title}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Tipo de Solicitud *
                </label>
                <select
                  value={requestType}
                  onChange={(e) =>
                    setRequestType(e.target.value as DispatchRequestType)
                  }
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                >
                  <option value="externa">
                    Solicitud Externa (Representante / MINEDUC)
                  </option>
                  <option value="interna">Solicitud Interna (Colegio)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Canal de Entrega *
                </label>
                <select
                  value={deliveryChannel}
                  onChange={(e) =>
                    setDeliveryChannel(
                      e.target.value as DispatchDeliveryChannel
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                >
                  <option value="correo">
                    Correo Electrónico (Envío automático con adjunto)
                  </option>
                  <option value="presencial">Presencial / Impreso</option>
                  <option value="quipux">Oficio / Quipux</option>
                  <option value="sistema">Descarga directa SGDI-IA</option>
                </select>
              </div>
            </div>

            {/* Nombre del Solicitante con autocompletado inteligente en tiempo real */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="relative">
                <label className="block text-xs font-semibold text-foreground/75">
                  Nombre del Solicitante *
                </label>
                <div className="relative mt-1">
                  <input
                    type="text"
                    required
                    minLength={3}
                    autoComplete="off"
                    value={requesterName}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => {
                      window.setTimeout(() => setShowSuggestions(false), 180);
                    }}
                    onChange={(e) => {
                      setRequesterName(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder="Escribe nombre o cédula (representante, estudiante o docente)..."
                    className="w-full rounded-xl border border-ue-border bg-background px-3 py-2 pr-8 text-xs outline-none focus:border-ue-crimson"
                  />
                  {requesterName && (
                    <button
                      type="button"
                      onClick={() => {
                        setRequesterName("");
                        setRequesterEntity("");
                        setRecipientEmail("");
                        setAutoLinkedHint(null);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ue-gray hover:text-ue-crimson"
                      aria-label="Limpiar solicitante"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Lista desplegable en tiempo real */}
                {showSuggestions && liveSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-2xl border border-ue-crimson/25 bg-white p-1.5 shadow-xl">
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ue-gray">
                      Coincidencias en directorio (clic para completar
                      Dependencia y Correo)
                    </p>
                    {liveSuggestions.map((person) => (
                      <button
                        key={person.key}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applyPersonSelection(person);
                        }}
                        className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-ue-crimson-soft/45"
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                            person.kind === "representante"
                              ? "bg-ue-crimson-soft text-ue-crimson"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {person.kind === "representante" ? (
                            <GraduationCap className="h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-foreground">
                              {person.name}
                            </span>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                person.kind === "representante"
                                  ? "bg-ue-crimson-soft text-ue-crimson"
                                  : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {person.badgeLabel}
                            </span>
                          </div>
                          <p className="truncate text-[10px] text-ue-gray">
                            {person.subtitle}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Dependencia / Entidad *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={requesterEntity}
                  onChange={(e) => setRequesterEntity(e.target.value)}
                  placeholder="Ej.: Representante Legal / Docente"
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                />
              </div>
            </div>

            {deliveryChannel === "correo" && (
              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Correo Electrónico del Destinatario *
                </label>
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ue-crimson" />
                  <input
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="Se completa automáticamente al elegir un solicitante (o escribe uno externo)"
                    className="w-full rounded-xl border border-ue-border bg-background py-2 pl-9 pr-3 text-xs text-foreground outline-none focus:border-ue-crimson"
                  />
                </div>
                <p className="mt-1 text-[11px] text-ue-gray">
                  El sistema verificará la integridad <strong>SHA-256</strong> y
                  enviará el documento adjunto con el escudo oficial de la UE
                  San José.
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Observaciones del Trámite (opcional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Número de oficio de solicitud o detalle de entrega..."
                className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
              />
            </div>

            {dispatchError && (
              <div className="flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                <span>{dispatchError}</span>
              </div>
            )}

            {dispatchSuccess && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{dispatchSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || documents.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
              ) : deliveryChannel === "correo" ? (
                <Mail className="h-4 w-4 text-ue-gold" />
              ) : (
                <Send className="h-4 w-4 text-ue-gold" />
              )}
              {submitting
                ? deliveryChannel === "correo"
                  ? "Verificando SHA-256 y enviando correo..."
                  : "Registrando despacho..."
                : deliveryChannel === "correo"
                  ? "Despachar y Enviar por Correo"
                  : "Registrar Despacho Oficial"}
            </button>
          </form>
      </section>

      {/* Historial de Despachos */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Historial de Despachos Atendidos ({dispatches.length})
            </h3>
            <p className="text-xs text-foreground/60">
              Control trazable de entregas ante solicitudes internas y externas
            </p>
          </div>

          <div className="flex gap-1.5 text-xs">
            {(
              [
                ["all", `Todos (${dispatches.length})`],
                [
                  "interna",
                  `Internas (${
                    dispatches.filter((d) => d.requestType === "interna").length
                  })`,
                ],
                [
                  "externa",
                  `Externas (${
                    dispatches.filter((d) => d.requestType === "externa").length
                  })`,
                ],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTypeFilter(k)}
                className={`rounded-xl px-3 py-1.5 font-semibold transition ${
                  typeFilter === k
                    ? "bg-ue-crimson text-white"
                    : "border border-ue-border bg-background text-foreground/75"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 max-h-[320px] overflow-y-auto overflow-x-auto pr-1">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-ue-border uppercase tracking-wider text-ue-gray">
                <th className="py-2.5 pr-3 font-semibold">Código</th>
                <th className="py-2.5 pr-3 font-semibold">Tipo</th>
                <th className="py-2.5 pr-3 font-semibold">Solicitante</th>
                <th className="py-2.5 pr-3 font-semibold">Documento</th>
                <th className="py-2.5 pr-3 font-semibold">Canal</th>
                <th className="py-2.5 pr-3 font-semibold">Fecha</th>
                <th className="py-2.5 text-right font-semibold">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ue-border/60">
              {filteredDispatches.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-sm text-ue-gray"
                  >
                    Aún no hay despachos registrados.
                  </td>
                </tr>
              ) : (
                filteredDispatches.map((d) => (
                  <tr key={d.id} className="hover:bg-ue-crimson-soft/15">
                    <td className="py-2.5 pr-3 font-mono font-bold text-ue-crimson">
                      {d.code}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          d.requestType === "externa"
                            ? "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/20"
                            : "bg-blue-50 text-blue-700 border-blue-500/20"
                        }`}
                      >
                        {d.requestType === "externa" ? "Externa" : "Interna"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-foreground">
                        {d.requesterName}
                      </p>
                      <p className="text-[10px] text-ue-gray">
                        {d.requesterEntity}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <a
                        href={`/api/documents/${d.documentId}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-ue-crimson hover:underline"
                      >
                        {d.documentTitle}
                      </a>
                    </td>
                    <td className="py-2.5 pr-3 text-foreground/75">
                      <p>{CHANNEL_LABEL[d.deliveryChannel]}</p>
                      {d.recipientEmail && (
                        <p className="font-mono text-[10px] text-emerald-700">
                          {d.emailSent ? "✓ " : ""}
                          {d.recipientEmail}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] text-ue-gray">
                      {formatDate(d.dispatchedAt)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteDispatch(d.id)}
                        disabled={deletingId === d.id}
                        title="Eliminar registro"
                        className="rounded-lg p-1.5 text-ue-gray hover:bg-ue-crimson-soft hover:text-ue-crimson disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal de Vista Previa Total del Documento */}
      <DocumentPreviewModal
        key={previewDocId ?? "closed"}
        documentId={previewDocId}
        highlightQuery={submittedQuery || searchQuery}
        onClose={() => setPreviewDocId(null)}
      />
    </div>
  );
}
