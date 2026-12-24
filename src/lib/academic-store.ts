import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const STORAGE_BUCKET = "documentos";
const ACADEMIC_STORE_PATH = "_system/academic-workflow-store.json";

export type DeliverableType =
  | "planificacion"
  | "calificaciones"
  | "acta_parcial";

export type ReviewStatus = "pendiente_revision" | "aprobado" | "observado";

export interface DeliverableRevisionEntry {
  status: ReviewStatus;
  feedback: string;
  reviewerName: string;
  reviewedAt: string;
}

export interface AcademicDeliverableRecord {
  id: string;
  documentId: string;
  title: string;
  fileName: string;
  fileType: string;
  sha256Hash: string;
  aiCategory: string;
  aiConfidencePct: number | null;
  deliverableType: DeliverableType;
  academicArea: string;
  gradeCourse: string;
  academicPeriod: string;
  version: number;
  docenteId: string;
  docenteName: string;
  docenteIdentification: string;
  status: ReviewStatus;
  coordinatorFeedback: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  revisionHistory?: DeliverableRevisionEntry[];
  createdAt: string;
}

export interface KnowledgeEnrichmentEntry {
  id: string;
  documentId: string;
  documentTitle: string;
  academicArea: string;
  addedTags: string[];
  topicUpdated: string;
  crossClassificationNote: string;
  enrichedBy: string;
  enrichedAt: string;
}

export type DeceCategory =
  | "rendimiento"
  | "asistencia"
  | "adaptacion_nee"
  | "convivencia";

export type DecePriority = "baja" | "media" | "alta";
export type DeceCaseStatus = "abierto" | "en_seguimiento" | "cerrado";

export interface DetectedStudentDocItem {
  id: string;
  title: string;
  fileName: string;
  categoryName: string;
  emissionDate: string | null;
  matchType: "estudiante" | "curso";
  matchReason: string;
  score: number;
}

export interface DeceFollowUpRecord {
  id: string;
  studentCode: string;
  studentIdNumber?: string | null;
  studentName: string;
  gradeCourse: string;
  category: DeceCategory;
  priority: DecePriority;
  status: DeceCaseStatus;
  summary: string;
  recommendations: string;
  assignedDocenteId: string;
  assignedDocenteName: string;
  createdById: string;
  createdByName: string;
  documentId: string | null;
  documentTitle: string | null;
  /** Lista de documentos de respaldo vinculados inteligentemente (libretas, reportes de materia, actas) */
  attachedDocuments?: Array<{
    id: string;
    title: string;
    fileName: string;
  }>;
  /** Flujo de notificación a Secretaría y PDF oficial generado automáticamente */
  notifySecretaria?: boolean;
  secretariaDispatchStatus?: "no_aplica" | "pendiente" | "notificado" | "rechazado";
  secretariaDispatchedAt?: string | null;
  secretariaDispatchedBy?: string | null;
  secretariaDispatchCode?: string | null;
  secretariaRejectionReason?: string | null;
  secretariaRejectedAt?: string | null;
  secretariaRejectedBy?: string | null;
  reportDocumentId?: string | null;
  reportFileName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AcademicWorkflowStore {
  deliverables: AcademicDeliverableRecord[];
  deceCases: DeceFollowUpRecord[];
  knowledgeEnrichments?: KnowledgeEnrichmentEntry[];
}

export const DELIVERABLE_TYPE_LABELS: Record<DeliverableType, string> = {
  planificacion: "Planificación Microcurricular",
  calificaciones: "Registro de Calificaciones",
  acta_parcial: "Acta Parcial",
};

export const ACADEMIC_AREAS = [
  "Matemáticas",
  "Lengua y Literatura",
  "Ciencias Naturales",
  "Estudios Sociales",
  "Inglés",
  "Informática y Tecnología",
  "Educación Cultural y Artística",
  "Educación Física",
  "Emprendimiento y Gestión",
] as const;

export const DECE_CATEGORY_LABELS: Record<DeceCategory, string> = {
  rendimiento: "Rendimiento Académico",
  asistencia: "Asistencia y Permanencia",
  adaptacion_nee: "Adaptación Curricular (NEE)",
  convivencia: "Convivencia / Socioemocional",
};

export async function readAcademicStore(): Promise<AcademicWorkflowStore> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(STORAGE_BUCKET)
    .download(ACADEMIC_STORE_PATH);

  if (error || !data) {
    return { deliverables: [], deceCases: [], knowledgeEnrichments: [] };
  }

  try {
    const text = await data.text();
    const parsed = JSON.parse(text) as Partial<AcademicWorkflowStore>;
    let deliverables = Array.isArray(parsed.deliverables)
      ? parsed.deliverables
      : [];
    const deceCases = Array.isArray(parsed.deceCases) ? parsed.deceCases : [];
    let knowledgeEnrichments = Array.isArray(parsed.knowledgeEnrichments)
      ? parsed.knowledgeEnrichments
      : [];

    // Sincronización automática: descartar entregables/enriquecimientos cuyos
    // documentos ya fueron eliminados de public.documents.
    const referencedDocIds = Array.from(
      new Set([
        ...deliverables.map((d) => d.documentId).filter(Boolean),
        ...knowledgeEnrichments.map((k) => k.documentId).filter(Boolean),
      ])
    );

    if (referencedDocIds.length > 0) {
      const { data: existingDocs, error: docsErr } = await admin
        .from("documents")
        .select("id")
        .in("id", referencedDocIds);

      if (!docsErr && Array.isArray(existingDocs)) {
        const existingSet = new Set(existingDocs.map((row) => row.id));
        const prunedDeliverables = deliverables.filter((d) =>
          existingSet.has(d.documentId)
        );
        const prunedEnrichments = knowledgeEnrichments.filter((k) =>
          existingSet.has(k.documentId)
        );

        if (
          prunedDeliverables.length !== deliverables.length ||
          prunedEnrichments.length !== knowledgeEnrichments.length
        ) {
          deliverables = prunedDeliverables;
          knowledgeEnrichments = prunedEnrichments;
          try {
            await writeAcademicStore({
              deliverables,
              deceCases,
              knowledgeEnrichments,
            });
          } catch {
            // No bloquear la lectura si falla la persistencia de limpieza
          }
        }
      }
    }

    return {
      deliverables,
      deceCases,
      knowledgeEnrichments,
    };
  } catch {
    return { deliverables: [], deceCases: [], knowledgeEnrichments: [] };
  }
}

export async function writeAcademicStore(
  payload: AcademicWorkflowStore
): Promise<void> {
  const admin = createAdminClient();
  const buffer = Buffer.from(JSON.stringify(payload, null, 2), "utf8");

  const { error } = await admin.storage
    .from(STORAGE_BUCKET)
    .upload(ACADEMIC_STORE_PATH, buffer, {
      contentType: "application/json",
      upsert: true,
    });

  if (error) {
    throw new Error(
      `No se pudo guardar el registro académico en Supabase Storage: ${error.message}`
    );
  }
}
