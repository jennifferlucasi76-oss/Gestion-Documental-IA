"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Sparkles,
  Tag,
} from "lucide-react";
import type { KnowledgeEnrichmentEntry } from "@/lib/academic-store";

export interface KnowledgeDocOption {
  id: string;
  title: string;
  fileName: string;
  categoryName: string;
  originDepartment: string | null;
  topic: string | null;
  keywords: string[];
}

const ACADEMIC_AREAS = [
  "Matemáticas",
  "Lengua y Literatura",
  "Ciencias Naturales",
  "Estudios Sociales",
  "Inglés",
  "Informática y Tecnología",
  "Educación Cultural y Artística",
  "Educación Física",
  "Emprendimiento y Gestión",
  "Gestión Pedagógica General",
];

const SUGGESTED_TAGS = [
  "planificación microcurricular",
  "evaluación formativa",
  "adaptación curricular NEE",
  "destrezas con criterio de desempeño",
  "junta de área",
  "refuerzo académico",
  "normativa MINEDUC",
  "proyecto interdisciplinario",
];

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

export function CoordinatorKnowledgeWorkspace({
  initialDocs,
  initialEnrichments,
  aiConfigured,
}: {
  initialDocs: KnowledgeDocOption[];
  initialEnrichments: KnowledgeEnrichmentEntry[];
  aiConfigured: boolean;
}) {
  const [docs, setDocs] = useState<KnowledgeDocOption[]>(initialDocs);
  const [enrichments, setEnrichments] =
    useState<KnowledgeEnrichmentEntry[]>(initialEnrichments);

  const [selectedDocId, setSelectedDocId] = useState<string>(
    initialDocs[0]?.id ?? ""
  );
  const [academicArea, setAcademicArea] = useState<string>(ACADEMIC_AREAS[0]);
  const [topic, setTopic] = useState<string>(initialDocs[0]?.topic ?? "");
  const [tagsInput, setTagsInput] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const selectedDoc = docs.find((d) => d.id === selectedDocId) ?? null;

  function handleSelectDoc(docId: string) {
    setSelectedDocId(docId);
    const found = docs.find((d) => d.id === docId);
    setTopic(found?.topic ?? "");
    setError(null);
    setSuccess(null);
  }

  function appendSuggestedTag(tag: string) {
    const current = tagsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!current.includes(tag)) {
      setTagsInput([...current, tag].join(", "));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedDocId) {
      setError("Selecciona un documento del repositorio.");
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/coordinador/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: selectedDocId,
          academicArea,
          topic,
          tags: tagsInput,
          note,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        enrichment?: KnowledgeEnrichmentEntry;
        mergedKeywords?: string[];
        reindexedVector?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.enrichment) {
        setError(
          payload.error || "No se pudo actualizar la base de conocimiento."
        );
      } else {
        setEnrichments((prev) => [payload.enrichment!, ...prev]);
        setDocs((prev) =>
          prev.map((d) =>
            d.id === selectedDocId
              ? {
                  ...d,
                  topic: payload.enrichment!.topicUpdated,
                  keywords: payload.mergedKeywords ?? d.keywords,
                }
              : d
          )
        );
        setTagsInput("");
        setNote("");
        setSuccess(
          payload.reindexedVector
            ? `Clasificación cruzada guardada y nuevo vector semántico 768D inyectado en pgvector para "${payload.enrichment.documentTitle}".`
            : `Etiquetas cruzadas guardadas para "${payload.enrichment.documentTitle}".`
        );
      }
    } catch {
      setError("Error de red al alimentar la base de conocimiento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="pl-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
            Entrenamiento Semántico • Clasificación Cruzada
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Alimentación de la Base de Conocimiento IA
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-foreground/65">
            Enriquece documentos técnicos y pedagógicos con descriptores
            curriculares y etiquetas cruzadas. Cada enriquecimiento actualiza los
            metadatos PLN e inyecta un nuevo vector 768D en{" "}
            <code className="font-mono text-xs">pgvector</code> para mejorar la
            precisión de recuperación en tu área.
          </p>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-12">
        {/* Formulario de Clasificación Cruzada */}
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold shadow-sm">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Enriquecer Documento con Etiquetas Cruzadas
              </h3>
              <p className="text-xs text-foreground/60">
                Mejora la búsqueda semántica IA para temáticas específicas de tu
                departamento
              </p>
            </div>
          </div>

          {docs.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-ue-border bg-background p-8 text-center text-sm text-ue-gray">
              Todavía no existen documentos públicos o internos en el repositorio
              para enriquecer.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Documento del Repositorio a Enriquecer *
                </label>
                <select
                  value={selectedDocId}
                  onChange={(e) => handleSelectDoc(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-ue-border bg-background px-3 py-2.5 text-xs font-medium text-foreground outline-none focus:border-ue-crimson"
                >
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      [{d.categoryName}] {d.title}
                    </option>
                  ))}
                </select>
              </div>

              {selectedDoc && (
                <div className="rounded-2xl border border-ue-border bg-background/70 p-3.5 text-xs">
                  <p className="flex items-center gap-1.5 font-bold text-foreground">
                    <FileText className="h-3.5 w-3.5 text-ue-crimson" />
                    {selectedDoc.fileName}
                  </p>
                  <p className="mt-1 text-[11px] text-ue-gray">
                    Etiquetas actuales ({selectedDoc.keywords.length}):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {selectedDoc.keywords.length === 0 ? (
                      <span className="text-[11px] italic text-ue-gray">
                        Sin etiquetas aún
                      </span>
                    ) : (
                      selectedDoc.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md border border-ue-border bg-white px-2 py-0.5 text-[10px] font-medium text-foreground/75"
                        >
                          {kw}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-foreground/75">
                    Área Académica / Técnica *
                  </label>
                  <select
                    value={academicArea}
                    onChange={(e) => setAcademicArea(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                  >
                    {ACADEMIC_AREAS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground/75">
                    Temática Pedagógica Principal
                  </label>
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Ej.: Lineamientos de evaluación trimestral BGU"
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Nuevas Etiquetas Cruzadas (separadas por comas) *
                </label>
                <input
                  type="text"
                  required
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Ej.: rúbrica, bachillerato, destrezas, matemáticas"
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SUGGESTED_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => appendSuggestedTag(tag)}
                      className="rounded-full border border-ue-border bg-background px-2.5 py-0.5 text-[10px] font-semibold text-foreground/75 transition hover:border-ue-crimson/40 hover:text-ue-crimson"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Contexto Técnico / Pedagógico para la IA (opcional)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ej.: Documento de referencia obligatorio para la junta de área y elaboración de reactivos..."
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{success}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
                ) : (
                  <Sparkles className="h-4 w-4 text-ue-gold" />
                )}
                {saving
                  ? "Re-vectorizando conocimiento..."
                  : aiConfigured
                    ? "Guardar y Re-vectorizar con IA (768D)"
                    : "Guardar Etiquetas Cruzadas"}
              </button>
            </form>
          )}
        </div>

        {/* Historial de Enriquecimientos */}
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
              <Tag className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Historial de Clasificación Cruzada ({enrichments.length})
              </h3>
              <p className="text-xs text-foreground/60">
                Aportes semánticos registrados en la base vectorial
              </p>
            </div>
          </div>

          <div className="mt-4 max-h-[460px] space-y-3 overflow-y-auto pr-1">
            {enrichments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-6 text-center text-xs text-ue-gray">
                Aún no se han registrado clasificaciones cruzadas. Selecciona un
                documento a la izquierda y agrega etiquetas pedagógicas para
                fortalecer el motor semántico.
              </div>
            ) : (
              enrichments.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-ue-border/80 bg-background/60 p-3.5 text-xs"
                >
                  <p className="font-bold text-foreground">
                    {item.documentTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-ue-crimson">
                    {item.academicArea} • {item.topicUpdated}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.addedTags.map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-ue-crimson-soft px-2 py-0.5 text-[10px] font-semibold text-ue-crimson-deep"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 inline-flex items-center gap-1 text-[10px] text-ue-gray">
                    <Clock className="h-3 w-3" />
                    {item.enrichedBy} • {formatDate(item.enrichedAt)}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
