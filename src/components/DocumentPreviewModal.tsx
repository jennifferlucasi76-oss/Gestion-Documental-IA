"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  Calendar,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  highlightDocxHtml,
  splitTextWithHighlights,
} from "@/lib/search-highlight";

interface DocumentPreviewPayload {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  confidencePct: number | null;
  accessLevel: "publico" | "interno" | "confidencial";
  categoryName: string;
  emissionDate: string | null;
  author: string | null;
  originDepartment: string | null;
  topic: string | null;
  summary: string | null;
  keywords: string[];
  extractedText: string;
  createdAt: string;
  signedPdfUrl: string | null;
  docxHtml: string | null;
}

const ACCESS_STYLE: Record<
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

export function DocumentPreviewModal({
  documentId,
  highlightQuery,
  onClose,
}: {
  documentId: string | null;
  highlightQuery?: string;
  onClose: () => void;
}) {
  const [result, setResult] = useState<{
    docId: string;
    data: DocumentPreviewPayload | null;
    error: string | null;
  } | null>(null);
  const [pdfViewMode, setPdfViewMode] = useState<"pdf" | "text">("pdf");

  useEffect(() => {
    if (!documentId) return;

    let cancelled = false;

    fetch(`/api/documents/${encodeURIComponent(documentId)}/preview`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const payload = (await res.json()) as {
          preview?: DocumentPreviewPayload;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !payload.preview) {
          setResult({
            docId: documentId,
            data: null,
            error:
              payload.error ||
              "No se pudo cargar la vista previa del documento.",
          });
        } else {
          setResult({
            docId: documentId,
            data: payload.preview,
            error: null,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResult({
            docId: documentId,
            data: null,
            error: "Error de conexión al cargar la vista previa.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [documentId]);

  const isCurrent = Boolean(documentId && result?.docId === documentId);
  const loading = Boolean(documentId && !isCurrent);
  const data = isCurrent ? (result?.data ?? null) : null;
  const error = isCurrent ? (result?.error ?? null) : null;

  // Cerrar con tecla Escape
  useEffect(() => {
    if (!documentId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [documentId, onClose]);

  if (!documentId) return null;

  const activeQuery = (highlightQuery ?? "").trim();
  const textSegments = data
    ? splitTextWithHighlights(data.extractedText, activeQuery)
    : [];
  const textMatchCount = textSegments.filter((s) => s.highlight).length;

  const docxHighlighted =
    data?.docxHtml
      ? highlightDocxHtml(data.docxHtml, activeQuery)
      : null;

  const totalMatches =
    data?.fileType === "docx" && docxHighlighted
      ? docxHighlighted.matchCount
      : textMatchCount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Vista previa del documento"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-ue-border bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado carmesí institucional + franja dorada */}
        <div className="bg-ue-crimson text-white">
          <div className="flex items-start justify-between gap-4 px-5 py-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-ue-gold px-2.5 py-0.5 text-[10px] font-bold uppercase text-ue-crimson-deep">
                  <FileText className="h-3 w-3" />
                  {data ? data.fileType.toUpperCase() : "Vista Previa"}
                </span>
                {data && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    {data.categoryName}
                  </span>
                )}
                {data && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                      ACCESS_STYLE[data.accessLevel].className
                    }`}
                  >
                    {ACCESS_STYLE[data.accessLevel].label}
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 truncate text-base font-bold sm:text-lg">
                {data ? data.title : "Cargando vista previa..."}
              </h2>
              {data && (
                <p className="truncate font-mono text-[11px] text-white/75">
                  {data.fileName} • {(data.fileSizeBytes / 1024).toFixed(1)} KB
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {data && (
                <a
                  href={`/api/documents/${encodeURIComponent(data.id)}/download`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ue-gold px-3.5 py-2 text-xs font-bold text-ue-crimson-deep shadow-sm transition hover:brightness-95"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar vista previa"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="h-1 w-full bg-ue-gold" />
        </div>

        {/* Contenido scrollable del modal */}
        <div className="flex-1 overflow-y-auto bg-[#F8F5F5] p-4 sm:p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-sm text-ue-gray">
              <Loader2 className="h-8 w-8 animate-spin text-ue-crimson" />
              <p className="mt-3 font-medium">
                Cargando documento completo desde el repositorio seguro...
              </p>
            </div>
          ) : error ? (
            <div className="flex items-start gap-3 rounded-2xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-4 text-sm text-ue-crimson-deep">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-ue-crimson" />
              <span>{error}</span>
            </div>
          ) : (
            data && (
              <div className="space-y-4">
                {/* Ficha rápida de metadatos PLN + SHA-256 */}
                <div className="rounded-2xl border border-ue-border bg-white p-4 text-xs shadow-sm">
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div className="flex items-center gap-1.5 text-foreground/80">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-ue-crimson" />
                      <span>
                        <strong>Fecha:</strong>{" "}
                        {data.emissionDate || "No detectada"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-foreground/80">
                      <User className="h-3.5 w-3.5 shrink-0 text-ue-crimson" />
                      <span className="truncate">
                        <strong>Autor:</strong> {data.author || "No detectado"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-foreground/80">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-ue-crimson" />
                      <span className="truncate">
                        <strong>Dependencia:</strong>{" "}
                        {data.originDepartment || "Institucional"}
                      </span>
                    </div>
                  </div>
                  {data.summary && (
                    <p className="mt-2.5 border-t border-ue-border/60 pt-2.5 leading-relaxed text-foreground/80">
                      <strong className="text-ue-crimson">Resumen PLN:</strong>{" "}
                      {data.summary}
                    </p>
                  )}
                  <p className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-ue-gray">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    SHA-256: {data.sha256Hash}
                  </p>
                </div>

                {/* Banner de coincidencias resaltadas + selector PDF/Texto */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {activeQuery ? (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-ue-gold-dark/30 bg-ue-gold-soft px-3.5 py-2 text-xs text-[#594300]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-ue-crimson" />
                      <span>
                        Resaltando coincidencias para{" "}
                        <strong>&ldquo;{activeQuery}&rdquo;</strong>
                        {totalMatches > 0
                          ? ` (${totalMatches} ${
                              totalMatches === 1 ? "coincidencia" : "coincidencias"
                            })`
                          : ""}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-ue-gray">
                      Vista previa íntegra del documento
                    </span>
                  )}

                  {data.fileType === "pdf" && data.signedPdfUrl && (
                    <div className="inline-flex rounded-xl border border-ue-border bg-white p-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setPdfViewMode("pdf")}
                        className={`rounded-lg px-3 py-1 font-bold transition ${
                          pdfViewMode === "pdf"
                            ? "bg-ue-crimson text-white"
                            : "text-foreground/75 hover:text-ue-crimson"
                        }`}
                      >
                        Visor PDF Original
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfViewMode("text")}
                        className={`rounded-lg px-3 py-1 font-bold transition ${
                          pdfViewMode === "text"
                            ? "bg-ue-crimson text-white"
                            : "text-foreground/75 hover:text-ue-crimson"
                        }`}
                      >
                        Texto con Resaltado
                      </button>
                    </div>
                  )}
                </div>

                {/* Cuerpo del documento completo */}
                {data.fileType === "pdf" &&
                data.signedPdfUrl &&
                pdfViewMode === "pdf" ? (
                  <div className="overflow-hidden rounded-2xl border border-ue-border bg-white shadow-sm">
                    <div className="flex items-center justify-between border-b border-ue-border bg-background px-4 py-2 text-[11px] text-ue-gray">
                      <span>
                        Visor PDF embebido seguro (enlace temporal RLS)
                      </span>
                      <a
                        href={data.signedPdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-ue-crimson hover:underline"
                      >
                        Abrir en nueva pestaña
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <iframe
                      src={data.signedPdfUrl}
                      title={data.title}
                      className="h-[62vh] w-full border-0"
                    />
                  </div>
                ) : docxHighlighted ? (
                  <div className="mx-auto max-w-4xl rounded-2xl border border-ue-border bg-white p-6 shadow-sm sm:p-8">
                    <div
                      className="space-y-3 text-sm leading-relaxed text-foreground [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-ue-crimson [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-ue-crimson-deep [&_p]:leading-relaxed [&_strong]:font-bold [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-ue-border [&_td]:p-2 [&_td]:text-xs [&_th]:border [&_th]:border-ue-border [&_th]:bg-ue-crimson-soft/60 [&_th]:p-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-bold [&_ul]:list-disc [&_ul]:pl-5"
                      dangerouslySetInnerHTML={{
                        __html: docxHighlighted.html,
                      }}
                    />
                  </div>
                ) : (
                  <div className="mx-auto max-w-4xl rounded-2xl border border-ue-border bg-white p-6 shadow-sm sm:p-8">
                    <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                      {textSegments.map((seg, i) =>
                        seg.highlight ? (
                          <mark
                            key={i}
                            className="rounded bg-[#FEF08A] px-0.5 font-semibold text-[#594300] ring-1 ring-[#F8D000]/70"
                          >
                            {seg.text}
                          </mark>
                        ) : (
                          <span key={i}>{seg.text}</span>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
