import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  getActiveAcademicYear,
  isValidEmailAddress,
  isValidTenDigitId,
  logDirectoryAudit,
  normalizeDigits,
  normalizeGradeInput,
  normalizeParallelInput,
  normalizeShiftInput,
  readStudentsStore,
  verifyDirectoryManagerCaller,
  writeStudentsStore,
  type StudentDirectoryRecord,
} from "@/lib/students-store";

export async function GET(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const yearId = request.nextUrl.searchParams.get("yearId")?.trim();
  const store = await readStudentsStore();
  const students = yearId
    ? store.students.filter((s) => s.academicYearId === yearId)
    : store.students;

  return NextResponse.json({
    academicYears: store.academicYears,
    students,
  });
}

export async function POST(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const store = await readStudentsStore();
  const requestedYearId = String(body.academicYearId ?? "").trim();
  const resolvedYear =
    store.academicYears.find((y) => y.id === requestedYearId) ??
    getActiveAcademicYear(store);

  if (!resolvedYear) {
    return NextResponse.json(
      { error: "Crea primero un Año Lectivo antes de registrar estudiantes." },
      { status: 400 }
    );
  }

  const studentIdNumber = normalizeDigits(body.studentIdNumber);
  const studentName = String(body.studentName ?? "").trim().slice(0, 120);
  const grade = normalizeGradeInput(String(body.grade ?? ""));
  const parallel = normalizeParallelInput(String(body.parallel ?? ""));
  const shift = normalizeShiftInput(String(body.shift ?? "Matutina")) ?? "Matutina";

  const repIdNumber = normalizeDigits(body.repIdNumber);
  const repName = String(body.repName ?? "").trim().slice(0, 120);
  const repEmail = String(body.repEmail ?? "").trim().toLowerCase().slice(0, 160);
  const repPhone = normalizeDigits(body.repPhone);

  if (!isValidTenDigitId(studentIdNumber)) {
    return NextResponse.json(
      { error: "La cédula del estudiante debe tener exactamente 10 dígitos." },
      { status: 400 }
    );
  }
  if (studentName.length < 3) {
    return NextResponse.json(
      { error: "Ingresa los nombres completos del estudiante." },
      { status: 400 }
    );
  }
  if (!grade || !parallel) {
    return NextResponse.json(
      { error: "Selecciona un curso/grado y paralelo válido." },
      { status: 400 }
    );
  }
  if (!isValidTenDigitId(repIdNumber)) {
    return NextResponse.json(
      { error: "La cédula del representante debe tener exactamente 10 dígitos." },
      { status: 400 }
    );
  }
  if (repName.length < 3) {
    return NextResponse.json(
      { error: "Ingresa los nombres completos del representante legal." },
      { status: 400 }
    );
  }
  if (!isValidEmailAddress(repEmail)) {
    return NextResponse.json(
      { error: "Ingresa un correo electrónico válido para el representante." },
      { status: 400 }
    );
  }
  if (!isValidTenDigitId(repPhone)) {
    return NextResponse.json(
      {
        error:
          "El teléfono del representante debe tener exactamente 10 dígitos (ej.: 0991234567).",
      },
      { status: 400 }
    );
  }

  const existingInYear = store.students.find(
    (s) =>
      s.academicYearId === resolvedYear.id &&
      s.studentIdNumber === studentIdNumber
  );
  if (existingInYear) {
    const suffix =
      existingInYear.status === "retirado"
        ? " (se encuentra en la pestaña Retirados / Papelera y puedes recuperarlo allí)."
        : ".";
    return NextResponse.json(
      {
        error: `Ya existe un estudiante registrado con la cédula ${studentIdNumber} en el año lectivo ${resolvedYear.label}${suffix}`,
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const record: StudentDirectoryRecord = {
    id: crypto.randomUUID(),
    academicYearId: resolvedYear.id,
    studentIdNumber,
    studentName,
    grade,
    parallel,
    shift,
    repIdNumber,
    repName,
    repEmail,
    repPhone,
    status: "activo",
    deletedAt: null,
    deletedReason: null,
    deletedBy: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.students = [record, ...store.students];
  await writeStudentsStore(store);

  await logDirectoryAudit({
    userId: auth.userId,
    action: "STUDENT_CREATE",
    details: {
      studentId: record.id,
      studentName: record.studentName,
      academicYear: resolvedYear.label,
    },
  });

  return NextResponse.json({ ok: true, student: record }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const action = String(body.action ?? "update").trim();
  const viaAi = Boolean(body.viaAi);
  const store = await readStudentsStore();
  const nowIso = new Date().toISOString();

  // Acción 1: Retirar (borrado seguro recuperable) uno o varios estudiantes
  if (action === "retire") {
    const ids = Array.isArray(body.ids)
      ? body.ids.map((x) => String(x).trim()).filter(Boolean)
      : body.id
        ? [String(body.id).trim()]
        : [];
    const reason =
      String(body.reason ?? "Retiro / baja solicitada en secretaría")
        .trim()
        .slice(0, 220) || "Retiro / baja solicitada en secretaría";

    if (ids.length === 0) {
      return NextResponse.json(
        { error: "Indica al menos un estudiante para retirar." },
        { status: 400 }
      );
    }

    const idSet = new Set(ids);
    const updated: StudentDirectoryRecord[] = [];
    store.students = store.students.map((s) => {
      if (!idSet.has(s.id)) return s;
      const next: StudentDirectoryRecord = {
        ...s,
        status: "retirado",
        deletedAt: nowIso,
        deletedReason: reason,
        deletedBy: auth.fullName,
        updatedAt: nowIso,
      };
      updated.push(next);
      return next;
    });

    if (updated.length === 0) {
      return NextResponse.json(
        { error: "No se encontraron los estudiantes indicados." },
        { status: 404 }
      );
    }

    await writeStudentsStore(store);

    await logDirectoryAudit({
      userId: auth.userId,
      action: viaAi ? "STUDENT_RETIRE_AI" : "STUDENT_RETIRE",
      details: {
        count: updated.length,
        students: updated.map((u) => u.studentName),
        reason,
      },
    });

    return NextResponse.json({
      ok: true,
      updatedCount: updated.length,
      students: updated,
    });
  }

  // Acción 2: Recuperar / Restaurar uno o varios estudiantes desde la papelera
  if (action === "restore") {
    const ids = Array.isArray(body.ids)
      ? body.ids.map((x) => String(x).trim()).filter(Boolean)
      : body.id
        ? [String(body.id).trim()]
        : [];

    if (ids.length === 0) {
      return NextResponse.json(
        { error: "Indica al menos un estudiante para recuperar." },
        { status: 400 }
      );
    }

    const idSet = new Set(ids);
    const restored: StudentDirectoryRecord[] = [];
    store.students = store.students.map((s) => {
      if (!idSet.has(s.id)) return s;
      const next: StudentDirectoryRecord = {
        ...s,
        status: "activo",
        deletedAt: null,
        deletedReason: null,
        deletedBy: null,
        updatedAt: nowIso,
      };
      restored.push(next);
      return next;
    });

    if (restored.length === 0) {
      return NextResponse.json(
        { error: "No se encontraron los estudiantes a recuperar." },
        { status: 404 }
      );
    }

    await writeStudentsStore(store);

    await logDirectoryAudit({
      userId: auth.userId,
      action: viaAi ? "STUDENT_RESTORE_AI" : "STUDENT_RESTORE",
      details: {
        count: restored.length,
        students: restored.map((u) => u.studentName),
      },
    });

    return NextResponse.json({
      ok: true,
      restoredCount: restored.length,
      students: restored,
    });
  }

  // Acción 3: Modificar datos de un estudiante/representante (manual o confirmado vía IA)
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json(
      { error: "Falta el identificador del registro." },
      { status: 400 }
    );
  }

  const target = store.students.find((s) => s.id === id);
  if (!target) {
    return NextResponse.json(
      { error: "Estudiante no encontrado." },
      { status: 404 }
    );
  }

  const studentIdNumber =
    body.studentIdNumber !== undefined
      ? normalizeDigits(body.studentIdNumber)
      : target.studentIdNumber;
  const studentName =
    body.studentName !== undefined
      ? String(body.studentName).trim().slice(0, 120)
      : target.studentName;
  const grade =
    body.grade !== undefined
      ? normalizeGradeInput(String(body.grade))
      : target.grade;
  const parallel =
    body.parallel !== undefined
      ? normalizeParallelInput(String(body.parallel))
      : target.parallel;
  const shift =
    body.shift !== undefined
      ? normalizeShiftInput(String(body.shift))
      : target.shift;

  const repIdNumber =
    body.repIdNumber !== undefined
      ? normalizeDigits(body.repIdNumber)
      : target.repIdNumber;
  const repName =
    body.repName !== undefined
      ? String(body.repName).trim().slice(0, 120)
      : target.repName;
  const repEmail =
    body.repEmail !== undefined
      ? String(body.repEmail).trim().toLowerCase().slice(0, 160)
      : target.repEmail;
  const repPhone =
    body.repPhone !== undefined
      ? normalizeDigits(body.repPhone)
      : target.repPhone;

  if (
    !isValidTenDigitId(studentIdNumber) ||
    studentName.length < 3 ||
    !grade ||
    !parallel ||
    !shift
  ) {
    return NextResponse.json(
      {
        error:
          "Revisa los datos del estudiante (cédula de 10 dígitos, nombres, curso, paralelo y jornada).",
      },
      { status: 400 }
    );
  }
  if (
    !isValidTenDigitId(repIdNumber) ||
    repName.length < 3 ||
    !isValidEmailAddress(repEmail) ||
    !isValidTenDigitId(repPhone)
  ) {
    return NextResponse.json(
      {
        error:
          "Revisa los datos del representante (cédula 10 dígitos, nombres, correo válido y teléfono 10 dígitos).",
      },
      { status: 400 }
    );
  }

  const duplicate = store.students.find(
    (s) =>
      s.id !== id &&
      s.academicYearId === target.academicYearId &&
      s.studentIdNumber === studentIdNumber
  );
  if (duplicate) {
    return NextResponse.json(
      {
        error: `Otro estudiante en este año lectivo ya utiliza la cédula ${studentIdNumber}.`,
      },
      { status: 409 }
    );
  }

  target.studentIdNumber = studentIdNumber;
  target.studentName = studentName;
  target.grade = grade;
  target.parallel = parallel;
  target.shift = shift;
  target.repIdNumber = repIdNumber;
  target.repName = repName;
  target.repEmail = repEmail;
  target.repPhone = repPhone;
  target.updatedAt = nowIso;

  await writeStudentsStore(store);

  await logDirectoryAudit({
    userId: auth.userId,
    action: viaAi ? "STUDENT_UPDATE_AI" : "STUDENT_UPDATE",
    details: {
      studentId: target.id,
      studentName: target.studentName,
    },
  });

  return NextResponse.json({ ok: true, student: target });
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const queryId = request.nextUrl.searchParams.get("id")?.trim();
  const permanentQuery =
    request.nextUrl.searchParams.get("permanent") === "true";

  let idsToProcess: string[] = [];
  let permanent = permanentQuery;
  let reason = "Retiro / baja registrada en el padrón";

  if (queryId) {
    idsToProcess = [queryId];
  } else {
    try {
      const body = (await request.json()) as {
        ids?: unknown;
        permanent?: boolean;
        reason?: string;
      };
      if (Array.isArray(body.ids)) {
        idsToProcess = body.ids.map((x) => String(x).trim()).filter(Boolean);
      }
      if (body.permanent === true) permanent = true;
      if (typeof body.reason === "string" && body.reason.trim()) {
        reason = body.reason.trim().slice(0, 220);
      }
    } catch {
      // Sin cuerpo
    }
  }

  if (idsToProcess.length === 0) {
    return NextResponse.json(
      { error: "Indica al menos un estudiante a eliminar." },
      { status: 400 }
    );
  }

  const idSet = new Set(idsToProcess);
  const store = await readStudentsStore();
  const nowIso = new Date().toISOString();

  if (permanent) {
    const before = store.students.length;
    store.students = store.students.filter((s) => !idSet.has(s.id));
    await writeStudentsStore(store);
    const deletedCount = before - store.students.length;

    await logDirectoryAudit({
      userId: auth.userId,
      action: "STUDENT_DELETE_PERMANENT",
      details: { deletedCount },
    });

    return NextResponse.json({
      ok: true,
      permanent: true,
      deletedCount,
    });
  }

  // Por defecto: borrado seguro (pasa a Retirados / Papelera para poder recuperarse)
  let retiredCount = 0;
  const updatedStudents: StudentDirectoryRecord[] = [];
  store.students = store.students.map((s) => {
    if (!idSet.has(s.id)) return s;
    retiredCount++;
    const next: StudentDirectoryRecord = {
      ...s,
      status: "retirado",
      deletedAt: nowIso,
      deletedReason: reason,
      deletedBy: auth.fullName,
      updatedAt: nowIso,
    };
    updatedStudents.push(next);
    return next;
  });

  await writeStudentsStore(store);

  await logDirectoryAudit({
    userId: auth.userId,
    action: "STUDENT_RETIRE",
    details: { retiredCount, reason },
  });

  return NextResponse.json({
    ok: true,
    permanent: false,
    retiredCount,
    students: updatedStudents,
  });
}
