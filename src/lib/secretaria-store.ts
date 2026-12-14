import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const STORAGE_BUCKET = "documentos";
const SECRETARIA_STORE_PATH = "_system/secretaria-workflow-store.json";

export interface DocumentValidationRecord {
  documentId: string;
  validatedBy: string;
  validatedAt: string;
  previousCategory: string;
  finalCategory: string;
  notes: string;
}

export type DispatchRequestType = "interna" | "externa";
export type DispatchDeliveryChannel =
  | "correo"
  | "presencial"
  | "quipux"
  | "sistema";

export interface DispatchRecord {
  id: string;
  code: string;
  documentId: string;
  documentTitle: string;
  fileName: string;
  requestType: DispatchRequestType;
  requesterName: string;
  requesterEntity: string;
  recipientEmail?: string | null;
  emailSent?: boolean;
  deliveryChannel: DispatchDeliveryChannel;
  notes: string;
  dispatchedBy: string;
  dispatchedAt: string;
}

export interface SecretariaWorkflowStore {
  validations: Record<string, DocumentValidationRecord>;
  dispatches: DispatchRecord[];
}

export async function readSecretariaStore(): Promise<SecretariaWorkflowStore> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(STORAGE_BUCKET)
    .download(SECRETARIA_STORE_PATH);

  if (error || !data) {
    return { validations: {}, dispatches: [] };
  }

  try {
    const text = await data.text();
    const parsed = JSON.parse(text) as Partial<SecretariaWorkflowStore>;
    return {
      validations:
        parsed.validations && typeof parsed.validations === "object"
          ? parsed.validations
          : {},
      dispatches: Array.isArray(parsed.dispatches) ? parsed.dispatches : [],
    };
  } catch {
    return { validations: {}, dispatches: [] };
  }
}

export async function writeSecretariaStore(
  payload: SecretariaWorkflowStore
): Promise<void> {
  const admin = createAdminClient();
  const buffer = Buffer.from(JSON.stringify(payload, null, 2), "utf8");

  const { error } = await admin.storage
    .from(STORAGE_BUCKET)
    .upload(SECRETARIA_STORE_PATH, buffer, {
      contentType: "application/json",
      upsert: true,
    });

  if (error) {
    throw new Error(
      `No se pudo guardar el registro de Secretaría en Supabase Storage: ${error.message}`
    );
  }
}
