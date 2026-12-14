"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Sparkles,
  Tag,
} from "lucide-react";
import type { DocumentValidationRecord } from "@/lib/secretaria-store";

export interface ClassificationDocItem {
  id: string;
  title: string;
  fileName: string;
  documentTypeId: string | null;
  categoryName: string;
  accessLevel: "publico" | "interno" | "confidencial";
  confidencePct: number | null;
  emissionDate: string | null;
  author: string | null;
  originDepartment: string | null;
  topic: string | null;
  summary: string | null;
  keywords: string[];
  validation: DocumentValidationRecord | null;
}

export interface DocTypeOptionItem {
  id: string;
  name: string;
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

export function SecretariaClassificationWorkspace({
  initialDocs,
  docTypes,
}: {
  initialDocs: ClassificationDocItem[];
  docTypes: DocTypeOptionItem[];
}) {
  const [docs, setDocs] = useState<ClassificationDocItem[]>(initialDocs);
  const [filterMode, setFilterMode] = useState<
    "pendientes" | "baja_confianza" | "validados" | "todos"
  >("pendientes");
  const [editingId, setEditingId] = useState<string | null>(null);

  // Campos del editor
  const [title, setTitle] = useState("");
  const [documentTypeId, setDocumentTypeId] = useState("");
  const [accessLevel, setAccessLevel] = useState<
    "publico" | "interno" | "confidencial"
  >("interno");
  const [emissionDate, setEmissionDate] = useState("");
  const [author, setAuthor] = useState("");
  const [originDepartment, setOriginDepartment] = useState("");
  const [topic, setTopic] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function openEditor(doc: ClassificationDocItem) {
    setEditingId(doc.id);
    setTitle(doc.title);
    setDocumentTypeId(doc.documentTypeId ?? docTypes[0]?.id ?? "");
    setAccessLevel(doc.accessLevel);
    setEmissionDate(doc.emissionDate ?? "");
    setAuthor(doc.author ?? "");
    setOriginDepartment(doc.originDepartment ?? "");
    setTopic(doc.topic ?? "");
    setKeywordsText(doc.keywords.join(", "));
    setSummary(doc.summary ?? "");
    setNotes(doc.validation?.notes ?? "");
    setError(null);
    setSuccess(null);
  }

  async function handleSaveValidation(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/secretaria/classify", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: editingId,
          title,
          documentTypeId,
          accessLevel,
          emissionDate,
          author,
          originDepartment,
          topic,
          keywords: keywordsText,
          summary,
          notes,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        validation?: DocumentValidationRecord;
        finalCategoryName?: string;
        error?: string;
      };
      if (!res.ok || !payload.validation) {
        setError(
          payload.error || "No se pudo guardar la validación de metadatos."
        );
      } else {
        const parsedKw = keywordsText
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean);
        setDocs((prev) =>
          prev.map((d) =>
            d.id === editingId
              ? {
                  ...d,
                  title,
                  documentTypeId,
                  categoryName: payload.finalCategoryName ?? d.categoryName,
                  accessLevel,
                  emissionDate: emissionDate || null,
                  author: author || null,
                  originDepartment: originDepartment || null,
                  topic: topic || null,
                  keywords: parsedKw,
                  summary: summary || null,
                  validation: payload.validation!,
                }
              : d
          )
        );
        setSuccess(
          `Documento "${title}" supervisado y validado en la categoría "${payload.finalCategoryName}".`
        );
        setEditingId(null);
      }
    } catch {
      setError("Error de red al validar la clasificación.");
    } finally {
      setSaving(false);
    }
  }

  const pendingCount = docs.filter((d) => !d.validation).length;
  const lowConfCount = docs.filter(
    (d) => d.confidencePct !== null && d.confidencePct < 80
  ).length;
  const validatedCount = docs.filter((d) => Boolean(d.validation)).length;

  const filtered = docs.filter((d) => {
    if (filterMode === "pendientes") return !d.validation;
    if (filterMode === "baja_confianza")
      return d.confidencePct !== null && d.confidencePct < 80;
    if (filterMode === "validados") return Boolean(d.validation);
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="pl-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
            Supervisión Humana en el Bucle (Human-in-the-Loop NLP)
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Clasificación Asistida por Inteligencia Artificial
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-foreground/65">
            Revisa, corrige y aprueba las categorías, niveles de confidencialidad
            y metadatos extraídos automáticamente por el modelo de Procesamiento
            de Lenguaje Natural (NLP).
          </p>
        </div>
      </section>

      {/* KPIs de Supervisión */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Pendientes de Validar
          </p>
          <p className="mt-2 text-3xl font-extrabold text-amber-600">
            {pendingCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Etiquetas sugeridas por IA esperando revisión
          </p>
        </div>
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Confianza IA &lt; 80%
          </p>
          <p className="mt-2 text-3xl font-extrabold text-ue-crimson">
            {lowConfCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Prioridad recomendada de revisión manual
          </p>
        </div>
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Validados por Secretaría
          </p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">
            {validatedCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            De {docs.length} documentos totales
          </p>
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-4 text-xs text-ue-crimson-deep">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-600/25 bg-emerald-50 p-4 text-xs text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Bandeja de Clasificación */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ["pendientes", `Pendientes (${pendingCount})`],
              ["baja_confianza", `Confianza < 80% (${lowConfCount})`],
              ["validados", `Validados (${validatedCount})`],
              ["todos", `Todos (${docs.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterMode(key)}
              className={`rounded-xl px-3.5 py-1.5 font-semibold transition ${
                filterMode === key
                  ? "bg-ue-crimson text-white shadow-sm"
                  : "border border-ue-border bg-background text-foreground/75 hover:border-ue-crimson/40"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-5 max-h-[540px] space-y-3.5 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-8 text-center text-sm text-ue-gray">
              No hay documentos en esta vista de clasificación.
            </div>
          ) : (
            filtered.map((doc) => {
              const badge = ACCESS_BADGE[doc.accessLevel];
              const isEditing = editingId === doc.id;
              return (
                <article
                  key={doc.id}
                  className="rounded-2xl border border-ue-border/85 bg-background/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-ue-crimson-soft px-2 py-0.5 text-[11px] font-bold text-ue-crimson">
                          <Sparkles className="h-3 w-3" />
                          {doc.categoryName}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {doc.confidencePct !== null && (
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                              doc.confidencePct >= 80
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            IA {doc.confidencePct}%
                          </span>
                        )}
                        {doc.validation && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                            <CheckCircle2 className="h-3 w-3" />
                            Validado
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 text-sm font-bold text-foreground">
                        {doc.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-foreground/70">
                        Dependencia:{" "}
                        <strong>{doc.originDepartment || "No detectada"}</strong>{" "}
                        • Autor: <strong>{doc.author || "No detectado"}</strong>{" "}
                        • Fecha:{" "}
                        <strong>{doc.emissionDate || "Sin fecha"}</strong>
                      </p>

                      {doc.keywords.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {doc.keywords.map((kw) => (
                            <span
                              key={kw}
                              className="inline-flex items-center gap-1 rounded-md border border-ue-border bg-white px-2 py-0.5 text-[10px] text-foreground/75"
                            >
                              <Tag className="h-2.5 w-2.5 text-ue-crimson/70" />
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`/api/documents/${doc.id}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-ue-border bg-white px-2.5 py-1.5 text-[11px] font-semibold text-foreground/80 hover:border-ue-crimson/40"
                      >
                        <Download className="h-3.5 w-3.5 text-ue-crimson" />
                        Ver
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingId(null) : openEditor(doc)
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-ue-crimson px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-ue-crimson-dark"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-ue-gold" />
                        {isEditing ? "Cerrar" : "Supervisar / Validar"}
                      </button>
                    </div>
                  </div>

                  {/* Editor de Validación NLP */}
                  {isEditing && (
                    <form
                      onSubmit={handleSaveValidation}
                      className="mt-4 space-y-3 rounded-2xl border border-ue-crimson/25 bg-white p-4"
                    >
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-1">
                          <label className="block text-[11px] font-bold text-foreground/75">
                            Título Oficial *
                          </label>
                          <input
                            type="text"
                            required
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-foreground/75">
                            Categoría Documental *
                          </label>
                          <select
                            value={documentTypeId}
                            onChange={(e) => setDocumentTypeId(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                          >
                            {docTypes.map((dt) => (
                              <option key={dt.id} value={dt.id}>
                                {dt.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-foreground/75">
                            Nivel de Acceso (RLS) *
                          </label>
                          <select
                            value={accessLevel}
                            onChange={(e) =>
                              setAccessLevel(
                                e.target.value as
                                  | "publico"
                                  | "interno"
                                  | "confidencial"
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                          >
                            <option value="publico">Público</option>
                            <option value="interno">Interno</option>
                            <option value="confidencial">Confidencial</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] font-bold text-foreground/75">
                            Fecha de Emisión (AAAA-MM-DD)
                          </label>
                          <input
                            type="date"
                            value={emissionDate}
                            onChange={(e) => setEmissionDate(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-foreground/75">
                            Autor / Firmante
                          </label>
                          <input
                            type="text"
                            value={author}
                            onChange={(e) => setAuthor(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-foreground/75">
                            Dependencia de Origen
                          </label>
                          <input
                            type="text"
                            value={originDepartment}
                            onChange={(e) => setOriginDepartment(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                          />
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-bold text-foreground/75">
                            Temática Principal
                          </label>
                          <input
                            type="text"
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-foreground/75">
                            Palabras Clave (separadas por comas)
                          </label>
                          <input
                            type="text"
                            value={keywordsText}
                            onChange={(e) => setKeywordsText(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-foreground/75">
                          Resumen PLN / Nota de Validación
                        </label>
                        <textarea
                          rows={2}
                          value={summary}
                          onChange={(e) => setSummary(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-xl border border-ue-border px-4 py-2 text-xs font-semibold text-foreground/70"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {saving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Guardar y Marcar Validado
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
