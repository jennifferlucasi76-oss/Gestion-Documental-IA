"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";

export interface AuthorizedDocItem {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  accessLevel: "publico" | "interno";
  categoryName: string;
  emissionDate: string | null;
  originDepartment: string | null;
  author: string | null;
  summary: string | null;
  keywords: string[];
  createdAt: string;
}

interface SemanticMatch {
  document_id: string;
  title: string;
  file_name: string;
  file_type: string;
  access_level: string;
  document_type_name: string | null;
  chunk_text: string;
  similarity: number;
  emission_date: string | null;
  origin_department: string | null;
  summary: string | null;
  keywords: string[] | null;
}

const ACCESS_STYLE = {
  publico: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
  interno: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
};

const QUICK_PROMPTS = [
  "Circulares o cronograma de evaluaciones y exámenes",
  "Formatos pedagógicos y lineamientos de planificación",
  "Resoluciones o memorandos para el personal docente",
];

function formatDate(iso: string | null): string {
  if (!iso) return "Sin fecha";
  try {
    return new Intl.DateTimeFormat("es-EC", {
      timeZone: "America/Guayaquil",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DocenteAcademicQueryWorkspace({
  documents,
  categories,
  aiConfigured,
}: {
  documents: AuthorizedDocItem[];
  categories: string[];
  aiConfigured: boolean;
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>("Todas");
  const [textFilter, setTextFilter] = useState("");

  // Búsqueda semántica IA
  const [semanticQuery, setSemanticQuery] = useState("");
  const [searchingAi, setSearchingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<SemanticMatch[] | null>(null);
  const [aiLatencyMs, setAiLatencyMs] = useState<number | null>(null);

  // Verificación SHA-256 por documento
  const [verifyState, setVerifyState] = useState<
    Record<string, { loading: boolean; verified?: boolean }>
  >({});

  async function runSemanticQuery(customQ?: string) {
    const q = (customQ ?? semanticQuery).trim();
    if (q.length < 3) {
      setAiError("Escribe al menos 3 caracteres para la consulta inteligente.");
      return;
    }

    setSearchingAi(true);
    setAiError(null);
    try {
      const res = await fetch("/api/documents/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          threshold: 0.25,
          limit: 8,
        }),
      });
      const payload = (await res.json()) as {
        results?: SemanticMatch[];
        latencyMs?: number;
        error?: string;
      };
      if (!res.ok) {
        setAiError(payload.error || "No se pudo completar la consulta IA.");
      } else {
        setAiResults(payload.results ?? []);
        setAiLatencyMs(payload.latencyMs ?? null);
      }
    } catch {
      setAiError("Error de conexión con el motor de búsqueda semántica.");
    } finally {
      setSearchingAi(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    runSemanticQuery();
  }

  async function handleVerifyHash(docId: string) {
    setVerifyState((prev) => ({ ...prev, [docId]: { loading: true } }));
    try {
      const res = await fetch(`/api/documents/${docId}/verify`, {
        method: "POST",
      });
      const payload = (await res.json()) as { verified?: boolean };
      setVerifyState((prev) => ({
        ...prev,
        [docId]: { loading: false, verified: Boolean(payload.verified) },
      }));
    } catch {
      setVerifyState((prev) => ({
        ...prev,
        [docId]: { loading: false, verified: false },
      }));
    }
  }

  const normalizedFilter = textFilter.trim().toLowerCase();
  const filteredCatalog = documents.filter((doc) => {
    const matchesCat =
      selectedCategory === "Todas" || doc.categoryName === selectedCategory;
    if (!matchesCat) return false;
    if (!normalizedFilter) return true;
    const haystack = [
      doc.title,
      doc.fileName,
      doc.categoryName,
      doc.originDepartment ?? "",
      doc.summary ?? "",
      ...doc.keywords,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedFilter);
  });

  return (
    <div className="space-y-6">
      {/* Encabezado y aviso de seguridad RLS */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
              Biblioteca Institucional Docente
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Consulta Académica Autorizada
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-foreground/65">
              Encuentra rápidamente circulares vigentes, directrices de
              rectorado, memorandos y formatos pedagógicos indexados mediante IA.
            </p>
          </div>

          <div className="inline-flex shrink-0 items-center gap-2 rounded-2xl border border-emerald-600/20 bg-emerald-50/80 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>RLS Activo: solo documentos Públicos e Internos</span>
          </div>
        </div>
      </section>

      {/* Buscador Semántico Rápido */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">
              Consulta Inteligente por Lenguaje Natural
            </h3>
            <p className="text-xs text-foreground/60">
              Pregunta con tus propias palabras y el sistema recupera directrices
              y circulares relevantes
            </p>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ue-gray" />
            <input
              type="text"
              value={semanticQuery}
              onChange={(e) => setSemanticQuery(e.target.value)}
              placeholder="Ej.: directrices sobre evaluaciones supletorias o calendario escolar..."
              className="w-full rounded-xl border border-ue-border bg-background py-2.5 pl-10 pr-4 text-sm text-foreground outline-none focus:border-ue-crimson focus:ring-2 focus:ring-ue-crimson/15"
            />
          </div>
          <button
            type="submit"
            disabled={searchingAi || !aiConfigured}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
          >
            {searchingAi ? (
              <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
            ) : (
              <Sparkles className="h-4 w-4 text-ue-gold" />
            )}
            Buscar con IA
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => {
                setSemanticQuery(prompt);
                runSemanticQuery(prompt);
              }}
              className="rounded-full border border-ue-border bg-background px-3 py-1 text-[11px] font-medium text-foreground/75 transition hover:border-ue-crimson/40 hover:text-ue-crimson"
            >
              {prompt}
            </button>
          ))}
        </div>

        {aiError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
            <span>{aiError}</span>
          </div>
        )}

        {aiResults !== null && (
          <div className="mt-5 space-y-3 border-t border-ue-border pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-ue-crimson">
                {aiResults.length}{" "}
                {aiResults.length === 1
                  ? "coincidencia relevante encontrada"
                  : "coincidencias relevantes encontradas"}
                {aiLatencyMs !== null ? ` (${aiLatencyMs} ms)` : ""}
              </span>
              <button
                type="button"
                onClick={() => setAiResults(null)}
                className="font-semibold text-ue-gray hover:text-ue-crimson"
              >
                Limpiar resultados
              </button>
            </div>

            {aiResults.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ue-border bg-background p-4 text-center text-xs text-ue-gray">
                No se hallaron fragmentos con alta similitud semántica para esa
                consulta en tus documentos autorizados.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {aiResults.map((match) => (
                  <div
                    key={match.document_id}
                    className="rounded-2xl border border-ue-crimson/20 bg-ue-crimson-soft/20 p-4"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="rounded-full bg-ue-crimson px-2.5 py-0.5 font-bold text-ue-gold">
                        Relevancia {Math.round(match.similarity * 100)}%
                      </span>
                      <span className="font-semibold text-ue-crimson">
                        {match.document_type_name ?? "Documento"}
                      </span>
                    </div>
                    <h4 className="mt-2 text-sm font-bold text-foreground">
                      {match.title}
                    </h4>
                    <p className="mt-1.5 line-clamp-3 rounded-xl bg-white p-2.5 text-xs italic text-foreground/75 ring-1 ring-ue-border/60">
                      &ldquo;{match.chunk_text.slice(0, 220)}...&rdquo;
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] text-ue-gray">
                        {match.origin_department ?? "Institucional"}
                      </span>
                      <a
                        href={`/api/documents/${match.document_id}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-ue-crimson px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-ue-crimson-dark"
                      >
                        <Download className="h-3 w-3" />
                        Descargar
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Catálogo Documental Autorizado */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Directrices, Circulares y Formatos Indexados ({filteredCatalog.length})
              </h3>
              <p className="text-xs text-foreground/60">
                Catálogo institucional filtrado automáticamente según tu nivel de
                acceso docente
              </p>
            </div>
          </div>

          <input
            type="text"
            value={textFilter}
            onChange={(e) => setTextFilter(e.target.value)}
            placeholder="Filtrar por título, área o etiqueta..."
            className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-ue-crimson sm:w-64"
          />
        </div>

        {/* Pills de categoría */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {["Todas", ...categories].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategory === cat
                  ? "bg-ue-crimson text-white shadow-sm"
                  : "border border-ue-border bg-background text-foreground/75 hover:border-ue-crimson/40"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="mt-5 grid max-h-[520px] gap-4 overflow-y-auto pr-1 md:grid-cols-2">
          {filteredCatalog.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-ue-border bg-background p-8 text-center text-sm text-ue-gray">
              No hay documentos autorizados que coincidan con este filtro.
            </div>
          ) : (
            filteredCatalog.map((doc) => {
              const vState = verifyState[doc.id];
              return (
                <article
                  key={doc.id}
                  className="flex flex-col justify-between rounded-2xl border border-ue-border bg-background/50 p-4 transition hover:border-ue-crimson/35"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md bg-ue-crimson-soft px-2 py-0.5 text-[11px] font-bold text-ue-crimson">
                        <FileText className="h-3 w-3" />
                        {doc.categoryName}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          ACCESS_STYLE[doc.accessLevel]
                        }`}
                      >
                        {doc.accessLevel === "publico" ? "Público" : "Interno"}
                      </span>
                    </div>

                    <h4 className="mt-2.5 text-sm font-bold text-foreground">
                      {doc.title}
                    </h4>
                    <p className="mt-0.5 font-mono text-[10px] text-ue-gray">
                      {doc.fileName} • {doc.fileType}
                    </p>

                    {doc.summary && (
                      <p className="mt-2 text-xs leading-relaxed text-foreground/75">
                        {doc.summary}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ue-gray">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3 w-3 text-ue-crimson/70" />
                        {doc.originDepartment ?? "Institucional"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-ue-crimson/70" />
                        {formatDate(doc.emissionDate ?? doc.createdAt)}
                      </span>
                    </div>

                    {doc.keywords.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {doc.keywords.slice(0, 5).map((kw) => (
                          <span
                            key={kw}
                            className="inline-flex items-center gap-1 rounded-md border border-ue-border bg-white px-2 py-0.5 text-[10px] text-foreground/70"
                          >
                            <Tag className="h-2.5 w-2.5 text-ue-crimson/70" />
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-ue-border/70 pt-3">
                    <button
                      type="button"
                      onClick={() => handleVerifyHash(doc.id)}
                      disabled={vState?.loading}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-ue-border bg-white px-2.5 py-1.5 text-[11px] font-semibold text-foreground/80 transition hover:border-emerald-600/40 hover:text-emerald-700"
                    >
                      {vState?.loading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : vState?.verified === true ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 text-ue-crimson/70" />
                      )}
                      {vState?.verified === true
                        ? "SHA-256 Válido"
                        : "Verificar Integridad"}
                    </button>

                    <a
                      href={`/api/documents/${doc.id}/download`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-ue-crimson px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-ue-crimson-dark"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar
                    </a>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
