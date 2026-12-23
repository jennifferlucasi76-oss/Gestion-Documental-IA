"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { DocumentPreviewModal } from "@/components/DocumentPreviewModal";

export interface DigitizedDocRow {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  categoryName: string;
  accessLevel: "publico" | "interno" | "confidencial";
  confidencePct: number | null;
  createdAt: string;
}

interface BatchFileOutcome {
  fileName: string;
  status: "pending" | "processing" | "success" | "error";
  detail?: string;
}

const ACCESS_BADGE: Record<
  "publico" | "interno" | "confidencial",
  { label: string; className: string }
> = {
  publico: {
    label: "Público",
    className: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
  },
  interno: {
    label: "Interno",
    className: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
  },
  confidencial: {
    label: "Confidencial",
    className: "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/20",
  },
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

export function SecretariaIngestionWorkspace({
  initialDocs,
  aiConfigured,
}: {
  initialDocs: DigitizedDocRow[];
  aiConfigured: boolean;
}) {
  const [docs, setDocs] = useState<DigitizedDocRow[]>(initialDocs);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [accessMode, setAccessMode] = useState<"auto" | "manual">("auto");
  const [manualAccessLevel, setManualAccessLevel] = useState<
    "publico" | "interno" | "confidencial"
  >("interno");
  const [processing, setProcessing] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchFileOutcome[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkDeleteMsg, setBulkDeleteMsg] = useState<string | null>(null);
  const [verifyMap, setVerifyMap] = useState<
    Record<string, { loading: boolean; verified?: boolean }>
  >({});
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);

  const allDocsSelected =
    docs.length > 0 && docs.every((d) => selectedDocIds.has(d.id));

  function toggleSelectDoc(docId: string) {
    setSelectedDocIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  }

  function toggleSelectAllDocs() {
    if (allDocsSelected) {
      setSelectedDocIds(new Set());
    } else {
      setSelectedDocIds(new Set(docs.map((d) => d.id)));
    }
  }

  function handleFilesChange(e: ChangeEvent<HTMLInputElement>) {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length > 0) {
      setSelectedFiles((prev) => {
        const existingNames = new Set(prev.map((f) => `${f.name}-${f.size}`));
        const uniqueNew = list.filter(
          (f) => !existingNames.has(`${f.name}-${f.size}`)
        );
        return [...prev, ...uniqueNew].slice(0, 100);
      });
    }
    e.target.value = "";
  }

  function removeQueuedFile(index: number) {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleIngestBatch(e: FormEvent) {
    e.preventDefault();
    if (selectedFiles.length === 0) return;

    setProcessing(true);
    const initialQueue: BatchFileOutcome[] = selectedFiles.map((f) => ({
      fileName: f.name,
      status: "pending",
    }));
    setBatchResults(initialQueue);

    const newlyAdded: DigitizedDocRow[] = [];

    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      setBatchResults((prev) =>
        prev.map((item, idx) =>
          idx === i ? { ...item, status: "processing" } : item
        )
      );

      try {
        const formData = new FormData();
        formData.append("file", file);
        if (accessMode === "manual") {
          formData.append("accessLevel", manualAccessLevel);
        }

        const res = await fetch("/api/documents", {
          method: "POST",
          body: formData,
        });
        const payload = (await res.json()) as {
          document?: {
            id: string;
            title: string;
            file_name: string;
            file_type: string;
            file_size_bytes: number;
            access_level: "publico" | "interno" | "confidencial";
            confidence_score: number;
            documentTypeName: string;
            chunksIndexed: number;
            created_at: string;
          };
          processingMs?: number;
          error?: string;
        };

        if (!res.ok || !payload.document) {
          setBatchResults((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    ...item,
                    status: "error",
                    detail: payload.error || "Error al procesar el archivo.",
                  }
                : item
            )
          );
        } else {
          const d = payload.document;
          newlyAdded.push({
            id: d.id,
            title: d.title,
            fileName: d.file_name,
            fileType: d.file_type.toUpperCase(),
            fileSizeBytes: d.file_size_bytes,
            categoryName: d.documentTypeName,
            accessLevel: d.access_level,
            confidencePct: Math.round(d.confidence_score * 100),
            createdAt: d.created_at,
          });
          setBatchResults((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    ...item,
                    status: "success",
                    detail: `Clasificado como ${d.documentTypeName} (${Math.round(
                      d.confidence_score * 100
                    )}%) • ${d.chunksIndexed} vectores • ${(
                      (payload.processingMs ?? 0) / 1000
                    ).toFixed(1)} s`,
                  }
                : item
            )
          );
        }
      } catch {
        setBatchResults((prev) =>
          prev.map((item, idx) =>
            idx === i
              ? {
                  ...item,
                  status: "error",
                  detail: "Error de red al subir el archivo.",
                }
              : item
          )
        );
      }
    }

    if (newlyAdded.length > 0) {
      setDocs((prev) => [...newlyAdded, ...prev]);
    }
    setSelectedFiles([]);
    setProcessing(false);
  }

  async function handleVerify(docId: string) {
    setVerifyMap((prev) => ({ ...prev, [docId]: { loading: true } }));
    try {
      const res = await fetch(`/api/documents/${docId}/verify`, {
        method: "POST",
      });
      const payload = (await res.json()) as { verified?: boolean };
      setVerifyMap((prev) => ({
        ...prev,
        [docId]: { loading: false, verified: Boolean(payload.verified) },
      }));
    } catch {
      setVerifyMap((prev) => ({
        ...prev,
        [docId]: { loading: false, verified: false },
      }));
    }
  }

  async function handleDelete(docId: string) {
    if (
      !window.confirm(
        "¿Eliminar permanentemente este documento de la base de datos y Storage?"
      )
    ) {
      return;
    }
    setDeletingId(docId);
    setBulkDeleteMsg(null);
    try {
      const res = await fetch(`/api/documents/${docId}`, { method: "DELETE" });
      if (res.ok) {
        setDocs((prev) => prev.filter((d) => d.id !== docId));
        setSelectedDocIds((prev) => {
          const next = new Set(prev);
          next.delete(docId);
          return next;
        });
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleBulkDelete() {
    const ids = Array.from(selectedDocIds);
    if (ids.length === 0) return;

    if (
      !window.confirm(
        `¿Eliminar permanentemente ${ids.length} documento(s) seleccionado(s) de la base de datos y de Supabase Storage? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }

    setBulkDeleting(true);
    setBulkDeleteMsg(null);
    const deletedSet = new Set<string>();
    let failedCount = 0;

    for (const id of ids) {
      try {
        const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
        if (res.ok) {
          deletedSet.add(id);
        } else {
          failedCount++;
        }
      } catch {
        failedCount++;
      }
    }

    if (deletedSet.size > 0) {
      setDocs((prev) => prev.filter((d) => !deletedSet.has(d.id)));
    }
    setSelectedDocIds((prev) => {
      const next = new Set(prev);
      for (const id of deletedSet) next.delete(id);
      return next;
    });
    setBulkDeleteMsg(
      failedCount === 0
        ? `Se eliminaron permanentemente ${deletedSet.size} documento(s) de la base de datos y Storage.`
        : `Se eliminaron ${deletedSet.size} documento(s); ${failedCount} no se pudieron borrar.`
    );
    setBulkDeleting(false);
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="pl-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
            Secretaría General • Digitalización por Lote con IA
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Ingreso y Digitalización de Activos Documentales
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-foreground/65">
            Carga uno o varios documentos simultáneamente (PDFs, oficios, actas,
            matrículas, certificados y resoluciones). El sistema detecta
            duplicados con SHA-256, clasifica automáticamente con OpenAI y genera
            vectores 768D en <code className="font-mono text-xs">pgvector</code>.
          </p>
        </div>
      </section>

      {/* Zona de Carga Múltiple */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <form onSubmit={handleIngestBatch} className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <label className="block text-xs font-semibold text-foreground/75">
                Seleccionar uno o varios archivos (.pdf o .docx, máx. 100 por lote)
              </label>
              <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ue-crimson/35 bg-ue-crimson-soft/20 px-5 py-7 text-center transition hover:border-ue-crimson hover:bg-ue-crimson-soft/40">
                <Upload className="h-7 w-7 text-ue-crimson" />
                <p className="mt-2 text-sm font-bold text-foreground">
                  Haz clic para agregar archivos PDF o Word (.docx)
                </p>
                <p className="mt-0.5 text-xs text-ue-gray">
                  Puedes elegir múltiples documentos a la vez para digitalización
                  en cola
                </p>
                <input
                  type="file"
                  accept=".pdf,.docx"
                  multiple
                  disabled={processing}
                  onChange={handleFilesChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-col justify-between gap-4 lg:col-span-4">
              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Asignación de Nivel de Acceso (RLS)
                </label>

                <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-ue-border bg-background p-1">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => setAccessMode("auto")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
                      accessMode === "auto"
                        ? "bg-ue-crimson text-white shadow-sm"
                        : "text-foreground/70 hover:text-ue-crimson"
                    }`}
                  >
                    <Sparkles
                      className={`h-3.5 w-3.5 ${
                        accessMode === "auto"
                          ? "text-ue-gold"
                          : "text-ue-crimson/70"
                      }`}
                    />
                    Automático IA
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => setAccessMode("manual")}
                    className={`rounded-lg px-2.5 py-2 text-xs font-bold transition ${
                      accessMode === "manual"
                        ? "bg-ue-crimson text-white shadow-sm"
                        : "text-foreground/70 hover:text-ue-crimson"
                    }`}
                  >
                    Manual
                  </button>
                </div>

                {accessMode === "auto" ? (
                  <div className="mt-2.5 rounded-xl border border-emerald-600/20 bg-emerald-50/70 p-3 text-[11px] leading-relaxed text-emerald-900">
                    <strong>Modo Automático IA activo:</strong> la IA leerá cada
                    archivo y asignará automáticamente su categoría y nivel de
                    acceso (<em>Público</em>, <em>Interno</em> o{" "}
                    <em>Confidencial</em>) según la taxonomía institucional.
                  </div>
                ) : (
                  <div className="mt-2.5">
                    <select
                      value={manualAccessLevel}
                      disabled={processing}
                      onChange={(e) =>
                        setManualAccessLevel(
                          e.target.value as
                            | "publico"
                            | "interno"
                            | "confidencial"
                        )
                      }
                      className="w-full rounded-xl border border-ue-border bg-background px-3 py-2.5 text-xs font-semibold text-foreground outline-none focus:border-ue-crimson"
                    >
                      <option value="publico">
                        Público (Toda la institución)
                      </option>
                      <option value="interno">
                        Interno (Docentes y Directivos)
                      </option>
                      <option value="confidencial">
                        Confidencial (Solo Rector y Secretaría)
                      </option>
                    </select>
                    <p className="mt-1.5 text-[11px] text-ue-gray">
                      Se forzará este nivel de acceso a todos los archivos del
                      lote actual.
                    </p>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  processing || selectedFiles.length === 0 || !aiConfigured
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ue-crimson px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:cursor-not-allowed disabled:opacity-60"
              >
                {processing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
                ) : (
                  <Sparkles className="h-4 w-4 text-ue-gold" />
                )}
                {processing
                  ? "Digitalizando y clasificando..."
                  : `Ingresar ${selectedFiles.length || ""} ${
                      selectedFiles.length === 1 ? "Documento" : "Documentos"
                    } con IA`}
              </button>
            </div>
          </div>

          {/* Cola de archivos listos para subir */}
          {selectedFiles.length > 0 && (
            <div className="rounded-2xl border border-ue-border bg-background p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-foreground">
                  Cola lista para digitalizar ({selectedFiles.length}):
                </p>
                {!processing && (
                  <button
                    type="button"
                    onClick={() => setSelectedFiles([])}
                    className="text-[11px] font-semibold text-ue-crimson hover:underline"
                  >
                    Limpiar cola
                  </button>
                )}
              </div>
              <div className="mt-2.5 flex max-h-48 flex-wrap gap-2 overflow-y-auto pr-1">
                {selectedFiles.map((f, idx) => (
                  <span
                    key={`${f.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-ue-border bg-white px-3 py-1.5 text-xs font-medium text-foreground"
                  >
                    <FileText className="h-3.5 w-3.5 text-ue-crimson" />
                    <span className="max-w-[200px] truncate">{f.name}</span>
                    <span className="font-mono text-[10px] text-ue-gray">
                      {(f.size / 1024).toFixed(0)} KB
                    </span>
                    {!processing && (
                      <button
                        type="button"
                        onClick={() => removeQueuedFile(idx)}
                        className="text-ue-gray hover:text-ue-crimson"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Progreso / Resultado del Lote */}
          {batchResults.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-ue-border bg-background/60 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-ue-crimson">
                Resultado del Lote de Digitalización ({batchResults.length})
              </p>
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {batchResults.map((item, idx) => (
                <div
                  key={`${item.fileName}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ue-border bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {item.status === "processing" && (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-ue-crimson" />
                    )}
                    {item.status === "success" && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    {item.status === "error" && (
                      <AlertCircle className="h-4 w-4 shrink-0 text-ue-crimson" />
                    )}
                    {item.status === "pending" && (
                      <Clock className="h-4 w-4 shrink-0 text-ue-gray" />
                    )}
                    <span className="truncate font-semibold text-foreground">
                      {item.fileName}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] ${
                      item.status === "error"
                        ? "font-semibold text-ue-crimson"
                        : item.status === "success"
                          ? "font-semibold text-emerald-700"
                          : "text-ue-gray"
                    }`}
                  >
                    {item.detail ||
                      (item.status === "processing"
                        ? "Analizando con OpenAI..."
                        : "En espera...")}
                  </span>
                </div>
              ))}
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Activos Digitalizados Recientes */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Activos Digitalizados en el Repositorio ({docs.length})
            </h3>
            <p className="text-xs text-foreground/60">
              Verificación de integridad SHA-256, descarga y administración de
              archivos
            </p>
          </div>

          {selectedDocIds.size > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDocIds(new Set())}
                disabled={bulkDeleting}
                className="rounded-xl border border-ue-border bg-background px-3 py-2 text-xs font-semibold text-foreground/75 hover:text-ue-crimson disabled:opacity-50"
              >
                Deseleccionar
              </button>
              <button
                type="button"
                onClick={() => void handleBulkDelete()}
                disabled={bulkDeleting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
              >
                {bulkDeleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Eliminando...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar seleccionados ({selectedDocIds.size})
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {bulkDeleteMsg && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {bulkDeleteMsg}
            </span>
            <button
              type="button"
              onClick={() => setBulkDeleteMsg(null)}
              className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
              aria-label="Cerrar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="mt-4 max-h-[380px] overflow-y-auto overflow-x-auto pr-1">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-ue-border uppercase tracking-wider text-ue-gray">
                <th className="w-10 py-2.5 pr-2 text-center">
                  <input
                    type="checkbox"
                    checked={allDocsSelected}
                    onChange={toggleSelectAllDocs}
                    disabled={docs.length === 0 || bulkDeleting}
                    aria-label="Seleccionar todos los documentos"
                    className="h-4 w-4 rounded border-ue-border accent-ue-crimson"
                  />
                </th>
                <th className="py-2.5 pr-3 font-semibold">Documento</th>
                <th className="py-2.5 pr-3 font-semibold">Categoría IA</th>
                <th className="py-2.5 pr-3 font-semibold">Acceso</th>
                <th className="py-2.5 pr-3 font-semibold">Fecha</th>
                <th className="py-2.5 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ue-border/60">
              {docs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-ue-gray"
                  >
                    Aún no hay activos digitalizados en el repositorio.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const badge = ACCESS_BADGE[doc.accessLevel];
                  const vState = verifyMap[doc.id];
                  const isChecked = selectedDocIds.has(doc.id);
                  return (
                    <tr
                      key={doc.id}
                      className={`transition hover:bg-ue-crimson-soft/15 ${
                        isChecked ? "bg-ue-crimson-soft/30" : ""
                      }`}
                    >
                      <td className="py-2.5 pr-2 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectDoc(doc.id)}
                          disabled={bulkDeleting}
                          aria-label={`Seleccionar ${doc.title}`}
                          className="h-4 w-4 rounded border-ue-border accent-ue-crimson"
                        />
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-foreground">
                          {doc.title}
                        </p>
                        <p className="font-mono text-[10px] text-ue-gray">
                          {doc.fileName} ({doc.fileType} •{" "}
                          {(doc.fileSizeBytes / 1024).toFixed(1)} KB)
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-semibold text-ue-crimson">
                          {doc.categoryName}
                        </span>
                        {doc.confidencePct !== null && (
                          <p className="font-mono text-[10px] text-ue-gray">
                            Confianza: {doc.confidencePct}%
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] text-ue-gray">
                        {formatDate(doc.createdAt)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewDocId(doc.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-ue-crimson/30 bg-ue-crimson-soft/60 px-2.5 py-1 text-[11px] font-bold text-ue-crimson transition hover:bg-ue-crimson hover:text-white"
                          >
                            <Eye className="h-3 w-3" />
                            Vista previa
                          </button>

                          <button
                            type="button"
                            onClick={() => handleVerify(doc.id)}
                            disabled={vState?.loading}
                            className="inline-flex items-center gap-1 rounded-lg border border-ue-border bg-white px-2 py-1 text-[11px] font-semibold text-foreground/80 hover:border-emerald-600/40"
                          >
                            {vState?.loading ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : vState?.verified ? (
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <ShieldCheck className="h-3 w-3 text-ue-crimson/70" />
                            )}
                            {vState?.verified ? "OK" : "SHA"}
                          </button>

                          <a
                            href={`/api/documents/${doc.id}/download`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-ue-crimson px-2.5 py-1 text-[11px] font-bold text-white hover:bg-ue-crimson-dark"
                          >
                            <Download className="h-3 w-3" />
                            Abrir
                          </a>

                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            disabled={deletingId === doc.id}
                            title="Eliminar documento"
                            className="inline-flex items-center justify-center rounded-lg border border-ue-border bg-white p-1.5 text-ue-gray hover:border-ue-crimson/40 hover:text-ue-crimson disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <DocumentPreviewModal
        key={previewDocId ?? "closed"}
        documentId={previewDocId}
        onClose={() => setPreviewDocId(null)}
      />
    </div>
  );
}
