"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Mail,
  Search,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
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
  roleLabel: string;
  email: string;
}

export interface RegisteredRepresentativeOption {
  id: string;
  repName: string;
  repEmail: string;
  studentName: string;
  gradeCourse: string;
}

interface SemanticMatch {
  document_id: string;
  title: string;
  file_name: string;
  document_type_name: string | null;
  access_level: string;
  chunk_text: string;
  similarity: number;
}

const CHANNEL_LABEL: Record<DispatchDeliveryChannel, string> = {
  correo: "Correo Institucional",
  presencial: "Presencial / Impreso",
  quipux: "Oficio / Quipux",
  sistema: "Sistema SGDI-IA",
};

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
  documents,
  internalStaff,
  registeredRepresentatives = [],
  aiConfigured,
}: {
  initialDispatches: DispatchRecord[];
  documents: DispatchableDocOption[];
  internalStaff: InternalStaffOption[];
  registeredRepresentatives?: RegisteredRepresentativeOption[];
  aiConfigured: boolean;
}) {
  const [dispatches, setDispatches] =
    useState<DispatchRecord[]>(initialDispatches);
  const [typeFilter, setTypeFilter] = useState<"all" | DispatchRequestType>(
    "all"
  );

  // Buscador semántico rápido
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [matches, setMatches] = useState<SemanticMatch[] | null>(null);

  // Formulario de despacho
  const [selectedDocId, setSelectedDocId] = useState<string>(
    documents[0]?.id ?? ""
  );
  const [requestType, setRequestType] =
    useState<DispatchRequestType>("externa");
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");
  const [selectedRepId, setSelectedRepId] = useState<string>("");
  const [requesterName, setRequesterName] = useState("");
  const [requesterEntity, setRequesterEntity] = useState("");
  const [deliveryChannel, setDeliveryChannel] =
    useState<DispatchDeliveryChannel>("correo");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function handleSelectInternalStaff(staffId: string) {
    setSelectedStaffId(staffId);
    const found = internalStaff.find((s) => s.id === staffId);
    if (found) {
      setRequesterName(found.fullName);
      setRequesterEntity(found.roleLabel);
      if (found.email) {
        setRecipientEmail(found.email);
      }
    }
  }

  function handleSelectRegisteredRep(repRowId: string) {
    setSelectedRepId(repRowId);
    const found = registeredRepresentatives.find((r) => r.id === repRowId);
    if (found) {
      setRequesterName(found.repName);
      setRequesterEntity(
        `Representante • ${found.studentName} (${found.gradeCourse})`
      );
      if (found.repEmail) {
        setRecipientEmail(found.repEmail);
      }
    }
  }

  async function handleSemanticSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSearchError("Escribe al menos 3 caracteres para localizar el documento.");
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch("/api/documents/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, threshold: 0.22, limit: 6 }),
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
        setSelectedStaffId("");
        setSelectedRepId("");
        setRequesterName("");
        setRequesterEntity("");
        setRecipientEmail("");
        setNotes("");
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
              Localiza expedientes, certificados, resoluciones o archivos
              históricos con Inteligencia Artificial y registra el despacho
              formal con código de trámite y respaldo en Excel.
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

      {/* Grid Principal: Buscador Semántico + Formulario de Despacho */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Localizador Semántico */}
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Localizar Expediente o Resolución con IA
              </h3>
              <p className="text-xs text-foreground/60">
                Acceso total de Secretaría (Público, Interno y Confidencial)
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
                placeholder="Ej.: certificado de matrícula o resolución de rectorado..."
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

          <div className="mt-4 max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
            {matches === null ? (
              <p className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-6 text-center text-xs text-ue-gray">
                Escribe lo que solicita el usuario interno o externo para
                localizar el documento exacto y seleccionarlo para despacho con
                un clic.
              </p>
            ) : matches.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-6 text-center text-xs text-ue-gray">
                No se encontraron documentos con esa consulta.
              </p>
            ) : (
              matches.map((m) => (
                <div
                  key={m.document_id}
                  className="rounded-2xl border border-ue-border bg-background/60 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-ue-crimson px-2 py-0.5 font-mono text-[10px] font-bold text-ue-gold">
                      {Math.round(m.similarity * 100)}% relevancia
                    </span>
                    <span className="font-semibold text-ue-crimson">
                      {m.document_type_name ?? "Documento"}
                    </span>
                  </div>
                  <p className="mt-1.5 font-bold text-foreground">{m.title}</p>
                  <p className="mt-1 line-clamp-2 text-[11px] text-foreground/70">
                    &ldquo;{m.chunk_text.slice(0, 160)}...&rdquo;
                  </p>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <a
                      href={`/api/documents/${m.document_id}/download`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-ue-crimson hover:underline"
                    >
                      <Download className="h-3 w-3" />
                      Descargar
                    </a>
                    <button
                      type="button"
                      onClick={() => setSelectedDocId(m.document_id)}
                      className="rounded-lg bg-ue-crimson px-2.5 py-1 text-[11px] font-bold text-white hover:bg-ue-crimson-dark"
                    >
                      Seleccionar para Despacho
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Formulario de Registro de Despacho */}
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Registrar Despacho Oficial
              </h3>
              <p className="text-xs text-foreground/60">
                Emite código de trámite trazable y registra la entrega en
                bitácora
              </p>
            </div>
          </div>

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
                  onChange={(e) => {
                    const nextType = e.target.value as DispatchRequestType;
                    setRequestType(nextType);
                    setSelectedStaffId("");
                  }}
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

            {requestType === "externa" && registeredRepresentatives.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-ue-crimson">
                  Autocompletar Representante registrado (opcional)
                </label>
                <select
                  value={selectedRepId}
                  onChange={(e) => handleSelectRegisteredRep(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/25 px-3 py-2 text-xs font-medium text-foreground outline-none focus:border-ue-crimson"
                >
                  <option value="">
                    — Seleccionar representante del directorio (o llenar abajo manualmente) —
                  </option>
                  {registeredRepresentatives.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.repName} • Est.: {r.studentName} ({r.gradeCourse}) —{" "}
                      {r.repEmail}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {requestType === "interna" && internalStaff.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-ue-crimson">
                  Autocompletar funcionario registrado (opcional)
                </label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => handleSelectInternalStaff(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/25 px-3 py-2 text-xs font-medium text-foreground outline-none focus:border-ue-crimson"
                >
                  <option value="">
                    — Seleccionar docente, coordinador o directivo —
                  </option>
                  {internalStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.roleLabel})
                      {s.email ? ` • ${s.email}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Nombre del Solicitante *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  placeholder="Ej.: Sra. Verónica Quintero / Abg. Mendoza"
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                />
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
                  placeholder="Ej.: Representante Legal / Distrito 09D03"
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
                    placeholder="Ej.: representante@gmail.com (no requiere estar registrado)"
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
        </div>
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
    </div>
  );
}
