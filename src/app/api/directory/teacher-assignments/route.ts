import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getActiveAcademicYear,
  logDirectoryAudit,
  readStudentsStore,
  verifyDirectoryManagerCaller,
  writeStudentsStore,
  type TeacherCourseAssignment,
} from "@/lib/students-store";

export async function GET(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const yearId = request.nextUrl.searchParams.get("yearId")?.trim();
  const admin = createAdminClient();

  const [store, teachersRes] = await Promise.all([
    readStudentsStore(),
    admin
      .from("profiles")
      .select("id, full_name, identification, institutional_email")
      .eq("role", "docente")
      .order("full_name", { ascending: true }),
  ]);

  const assignments = yearId
    ? store.teacherAssignments.filter((a) => a.academicYearId === yearId)
    : store.teacherAssignments;

  return NextResponse.json({
    teachers: (teachersRes.data ?? []).map((t) => ({
      id: t.id,
      fullName: t.full_name || "Docente",
      identification: t.identification || "",
      email: t.institutional_email || "",
    })),
    assignments,
  });
}

export async function PUT(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: {
    academicYearId?: unknown;
    teacherId?: unknown;
    courseKeys?: unknown;
  };
  try {
    body = (await request.json()) as {
      academicYearId?: unknown;
      teacherId?: unknown;
      courseKeys?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const requestedYearId = String(body.academicYearId ?? "").trim();
  const teacherId = String(body.teacherId ?? "").trim();
  const rawCourseKeys = Array.isArray(body.courseKeys) ? body.courseKeys : [];

  if (!teacherId) {
    return NextResponse.json(
      { error: "Selecciona un docente para asignar cursos." },
      { status: 400 }
    );
  }

  const store = await readStudentsStore();
  const targetYear =
    store.academicYears.find((y) => y.id === requestedYearId) ??
    getActiveAcademicYear(store);

  if (!targetYear) {
    return NextResponse.json(
      { error: "Crea primero un Año Lectivo antes de asignar cursos." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: teacherProfile } = await admin
    .from("profiles")
    .select("id, full_name, identification, role")
    .eq("id", teacherId)
    .maybeSingle();

  if (!teacherProfile || teacherProfile.role !== "docente") {
    return NextResponse.json(
      { error: "El usuario seleccionado no es un docente registrado." },
      { status: 404 }
    );
  }

  const cleanCourseKeys = Array.from(
    new Set(
      rawCourseKeys
        .map((k) => String(k).trim())
        .filter((k) => /^[^|]+\|[A-D]$/.test(k))
    )
  );

  const nowIso = new Date().toISOString();
  const existingIdx = store.teacherAssignments.findIndex(
    (a) => a.academicYearId === targetYear.id && a.teacherId === teacherId
  );

  let saved: TeacherCourseAssignment;
  if (existingIdx >= 0) {
    saved = {
      ...store.teacherAssignments[existingIdx],
      teacherName: teacherProfile.full_name || "Docente",
      teacherIdentification: teacherProfile.identification || "",
      courseKeys: cleanCourseKeys,
      updatedAt: nowIso,
      updatedBy: auth.fullName,
    };
    store.teacherAssignments[existingIdx] = saved;
  } else {
    saved = {
      id: crypto.randomUUID(),
      academicYearId: targetYear.id,
      teacherId,
      teacherName: teacherProfile.full_name || "Docente",
      teacherIdentification: teacherProfile.identification || "",
      courseKeys: cleanCourseKeys,
      updatedAt: nowIso,
      updatedBy: auth.fullName,
    };
    store.teacherAssignments = [saved, ...store.teacherAssignments];
  }

  await writeStudentsStore(store);

  await logDirectoryAudit({
    userId: auth.userId,
    action: "TEACHER_COURSES_ASSIGN",
    details: {
      academicYear: targetYear.label,
      teacherId,
      teacherName: saved.teacherName,
      coursesCount: cleanCourseKeys.length,
      courseKeys: cleanCourseKeys,
    },
  });

  return NextResponse.json({
    ok: true,
    assignment: saved,
    assignments: store.teacherAssignments,
  });
}
