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
export const REGIME_OPTIONS = [
  "Costa - Galápagos",
  "Sierra - Amazonía",
] as const;

export type StudentRecordStatus = "activo" | "retirado";

export interface AcademicYearRecord {
  id: string;
  label: string;
  regime: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudentDirectoryRecord {
  id: string;
  academicYearId: string;
  studentIdNumber: string;
  studentName: string;
  grade: string;
  parallel: string;
  shift: string;
  repIdNumber: string;
  repName: string;
  repEmail: string;
  repPhone: string;
  status: StudentRecordStatus;
  deletedAt?: string | null;
  deletedReason?: string | null;
  deletedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherCourseAssignment {
  id: string;
  academicYearId: string;
  teacherId: string;
  teacherName: string;
  teacherIdentification: string;
  /** Claves "grade|parallel" ej. "4to EGB|B", "10mo EGB|A" */
  courseKeys: string[];
  updatedAt: string;
  updatedBy: string;
}

export interface StudentsDirectoryStore {
  academicYears: AcademicYearRecord[];
  students: StudentDirectoryRecord[];
  teacherAssignments: TeacherCourseAssignment[];
}

export function makeCourseKey(grade: string, parallel: string): string {
  return `${grade.trim()}|${parallel.trim().toUpperCase()}`;
}

export function formatCourseKey(key: string): string {
  const [grade, parallel] = key.split("|");
  if (!grade) return key;
  return parallel ? `${grade} "${parallel}"` : grade;
}

export const DEFAULT_YEAR_ID = "year-2026-2027";

function createDefaultAcademicYear(): AcademicYearRecord {
  const nowIso = new Date().toISOString();
  return {
    id: DEFAULT_YEAR_ID,
    label: "2026-2027",
    regime: "Costa - Galápagos",
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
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
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
  if (!clean) return null;

  const exact = GRADE_OPTIONS.find(
    (g) =>
      g
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") === clean
  );
  if (exact) return exact;

  // Tolerancia amigable para frases en lenguaje natural (ej. "segundo de bachillerato", "decimo", "10mo")
  const aliases: Record<string, string> = {
    "1 egb": "1ro EGB",
    "primero egb": "1ro EGB",
    "2 egb": "2do EGB",
    "segundo egb": "2do EGB",
    "3 egb": "3ro EGB",
    "tercero egb": "3ro EGB",
    "4 egb": "4to EGB",
    "cuarto egb": "4to EGB",
    "5 egb": "5to EGB",
    "quinto egb": "5to EGB",
    "6 egb": "6to EGB",
    "sexto egb": "6to EGB",
    "7 egb": "7mo EGB",
    "septimo egb": "7mo EGB",
    "8 egb": "8vo EGB",
    "octavo egb": "8vo EGB",
    "9 egb": "9no EGB",
    "noveno egb": "9no EGB",
    "10 egb": "10mo EGB",
    "decimo egb": "10mo EGB",
    "1 bgu": "1ro BGU",
    "primero bgu": "1ro BGU",
    "primero de bachillerato": "1ro BGU",
    "2 bgu": "2do BGU",
    "segundo bgu": "2do BGU",
    "segundo de bachillerato": "2do BGU",
    "3 bgu": "3ro BGU",
    "tercero bgu": "3ro BGU",
    "tercero de bachillerato": "3ro BGU",
  };

  return aliases[clean] ?? null;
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
  if (clean.startsWith("matut") || clean.includes("manana")) return "Matutina";
  if (clean.startsWith("vesp") || clean.includes("tarde")) return "Vespertina";
  return null;
}

export function getActiveAcademicYear(
  store: StudentsDirectoryStore
): AcademicYearRecord | null {
  const active = store.academicYears.find((y) => y.isActive);
  return active ?? store.academicYears[0] ?? null;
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
    return {
      academicYears: [createDefaultAcademicYear()],
      students: [],
      teacherAssignments: [],
    };
  }

  try {
    const text = await data.text();
    const parsed = JSON.parse(text) as Partial<StudentsDirectoryStore>;

    const hasExplicitYearsArray = Array.isArray(parsed.academicYears);
    const academicYears = hasExplicitYearsArray
      ? parsed.academicYears!.filter(
          (y) => y && typeof y.id === "string" && typeof y.label === "string"
        )
      : [createDefaultAcademicYear()];

    if (academicYears.length > 0 && !academicYears.some((y) => y.isActive)) {
      academicYears[0] = { ...academicYears[0], isActive: true };
    }

    const validYearIds = new Set(academicYears.map((y) => y.id));
    const fallbackYearId =
      academicYears.find((y) => y.isActive)?.id ?? academicYears[0]?.id ?? "";

    const rawStudents = Array.isArray(parsed.students) ? parsed.students : [];
    const students: StudentDirectoryRecord[] = rawStudents
      .filter((s) => validYearIds.size > 0 && (!s.academicYearId || validYearIds.has(s.academicYearId)))
      .map((s) => ({
        ...s,
        academicYearId:
          s.academicYearId && validYearIds.has(s.academicYearId)
            ? s.academicYearId
            : fallbackYearId,
        status: s.status === "retirado" ? "retirado" : "activo",
        deletedAt: s.deletedAt ?? null,
        deletedReason: s.deletedReason ?? null,
        deletedBy: s.deletedBy ?? null,
      }));

    const rawAssignments = Array.isArray(parsed.teacherAssignments)
      ? parsed.teacherAssignments
      : [];
    const teacherAssignments: TeacherCourseAssignment[] = rawAssignments
      .filter(
        (a) =>
          a &&
          typeof a.teacherId === "string" &&
          Array.isArray(a.courseKeys) &&
          validYearIds.has(a.academicYearId)
      )
      .map((a) => ({
        ...a,
        courseKeys: Array.from(
          new Set(
            a.courseKeys
              .map((k) => String(k).trim())
              .filter((k) => k.includes("|"))
          )
        ),
      }));

    return { academicYears, students, teacherAssignments };
  } catch {
    return {
      academicYears: [createDefaultAcademicYear()],
      students: [],
      teacherAssignments: [],
    };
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

export async function logDirectoryAudit(params: {
  userId: string;
  action: string;
  details: Record<string, unknown>;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      user_id: params.userId,
      action: params.action,
      details: params.details,
    });
  } catch {
    // No bloquear la operación principal si la tabla de auditoría falla
  }
}
