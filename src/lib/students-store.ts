import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const STORAGE_BUCKET = "documentos";
const STUDENTS_STORE_PATH = "_system/students-directory.json";

export const GRADE_OPTIONS = [
  "1ro EGB",
  "2do EGB",
  "3ro EGB",
  "4to EGB",
  "5to EGB",
  "6to EGB",
  "7mo EGB",
  "8vo EGB",
  "9no EGB",
  "10mo EGB",
  "1ro BGU",
  "2do BGU",
  "3ro BGU",
] as const;

export const PARALLEL_OPTIONS = ["A", "B", "C", "D"] as const;
export const SHIFT_OPTIONS = ["Matutina", "Vespertina"] as const;

export interface StudentDirectoryRecord {
  id: string;
  studentIdNumber: string;
  studentName: string;
  grade: string;
  parallel: string;
  shift: string;
  repIdNumber: string;
  repName: string;
  repEmail: string;
  repPhone: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentsDirectoryStore {
  students: StudentDirectoryRecord[];
}

export function normalizeDigits(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[^0-9]/g, "");
}

export function isValidTenDigitId(digits: string): boolean {
  return /^\d{10}$/.test(digits);
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function normalizeGradeInput(raw: string): string | null {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!clean) return null;
  const found = GRADE_OPTIONS.find(
    (g) =>
      g
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") === clean
  );
  return found ?? null;
}

export function normalizeParallelInput(raw: string): string | null {
  const clean = raw.trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (
    clean === "A" ||
    clean === "B" ||
    clean === "C" ||
    clean === "D"
  ) {
    return clean;
  }
  return null;
}

export function normalizeShiftInput(raw: string): string | null {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (clean.startsWith("matut")) return "Matutina";
  if (clean.startsWith("vesp")) return "Vespertina";
  return null;
}

export async function verifyDirectoryManagerCaller(): Promise<
  | { ok: true; userId: string; fullName: string; role: "rector" | "secretaria" }
  | { ok: false; status: number; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, status: 401, error: "No autenticado." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    (profile.role !== "secretaria" && profile.role !== "rector")
  ) {
    return {
      ok: false,
      status: 403,
      error:
        "Acceso restringido: solo Secretaría General y Rectorado pueden gestionar el directorio de estudiantes y representantes.",
    };
  }

  return {
    ok: true,
    userId: user.id,
    fullName: profile.full_name || "Funcionario",
    role: profile.role,
  };
}

export async function readStudentsStore(): Promise<StudentsDirectoryStore> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(STORAGE_BUCKET)
    .download(STUDENTS_STORE_PATH);

  if (error || !data) {
    return { students: [] };
  }

  try {
    const text = await data.text();
    const parsed = JSON.parse(text) as Partial<StudentsDirectoryStore>;
    return {
      students: Array.isArray(parsed.students) ? parsed.students : [],
    };
  } catch {
    return { students: [] };
  }
}

export async function writeStudentsStore(
  payload: StudentsDirectoryStore
): Promise<void> {
  const admin = createAdminClient();
  const buffer = Buffer.from(JSON.stringify(payload, null, 2), "utf8");

  const { error } = await admin.storage
    .from(STORAGE_BUCKET)
    .upload(STUDENTS_STORE_PATH, buffer, {
      contentType: "application/json",
      upsert: true,
    });

  if (error) {
    throw new Error(
      `No se pudo guardar el directorio de estudiantes en Supabase Storage: ${error.message}`
    );
  }
}
