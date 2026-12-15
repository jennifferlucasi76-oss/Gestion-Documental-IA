import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  isValidEmailAddress,
  isValidTenDigitId,
  normalizeDigits,
  normalizeGradeInput,
  normalizeParallelInput,
  normalizeShiftInput,
  readStudentsStore,
  verifyDirectoryManagerCaller,
  writeStudentsStore,
  type StudentDirectoryRecord,
} from "@/lib/students-store";

export async function GET() {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const store = await readStudentsStore();
  return NextResponse.json({ students: store.students });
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
      { error: "El teléfono del representante debe tener exactamente 10 dígitos (ej.: 0991234567)." },
      { status: 400 }
    );
  }

  const store = await readStudentsStore();
  if (store.students.some((s) => s.studentIdNumber === studentIdNumber)) {
    return NextResponse.json(
      {
        error: `Ya existe un estudiante registrado con la cédula ${studentIdNumber}.`,
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const record: StudentDirectoryRecord = {
    id: crypto.randomUUID(),
    studentIdNumber,
    studentName,
    grade,
    parallel,
    shift,
    repIdNumber,
    repName,
    repEmail,
    repPhone,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.students = [record, ...store.students];
  await writeStudentsStore(store);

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

  const id = String(body.id ?? "").trim();
  const studentIdNumber = normalizeDigits(body.studentIdNumber);
  const studentName = String(body.studentName ?? "").trim().slice(0, 120);
  const grade = normalizeGradeInput(String(body.grade ?? ""));
  const parallel = normalizeParallelInput(String(body.parallel ?? ""));
  const shift = normalizeShiftInput(String(body.shift ?? "Matutina")) ?? "Matutina";

  const repIdNumber = normalizeDigits(body.repIdNumber);
  const repName = String(body.repName ?? "").trim().slice(0, 120);
  const repEmail = String(body.repEmail ?? "").trim().toLowerCase().slice(0, 160);
  const repPhone = normalizeDigits(body.repPhone);

  if (!id) {
    return NextResponse.json({ error: "Falta el identificador del registro." }, { status: 400 });
  }
  if (!isValidTenDigitId(studentIdNumber) || studentName.length < 3 || !grade || !parallel) {
    return NextResponse.json(
      { error: "Revisa los datos del estudiante (cédula de 10 dígitos, nombres, curso y paralelo)." },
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
      { error: "Revisa los datos del representante (cédula 10 dígitos, nombres, correo válido y teléfono 10 dígitos)." },
      { status: 400 }
    );
  }

  const store = await readStudentsStore();
  const target = store.students.find((s) => s.id === id);
  if (!target) {
    return NextResponse.json({ error: "Estudiante no encontrado." }, { status: 404 });
  }

  const duplicate = store.students.find(
    (s) => s.id !== id && s.studentIdNumber === studentIdNumber
  );
  if (duplicate) {
    return NextResponse.json(
      { error: `Otro estudiante ya utiliza la cédula ${studentIdNumber}.` },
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
  target.updatedAt = new Date().toISOString();

  await writeStudentsStore(store);

  return NextResponse.json({ ok: true, student: target });
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const queryId = request.nextUrl.searchParams.get("id")?.trim();
  let idsToDelete: string[] = [];

  if (queryId) {
    idsToDelete = [queryId];
  } else {
    try {
      const body = (await request.json()) as { ids?: unknown };
      if (Array.isArray(body.ids)) {
        idsToDelete = body.ids
          .map((x) => String(x).trim())
          .filter(Boolean);
      }
    } catch {
      // Sin cuerpo
    }
  }

  if (idsToDelete.length === 0) {
    return NextResponse.json(
      { error: "Indica al menos un estudiante a eliminar." },
      { status: 400 }
    );
  }

  const idSet = new Set(idsToDelete);
  const store = await readStudentsStore();
  const before = store.students.length;
  store.students = store.students.filter((s) => !idSet.has(s.id));
  await writeStudentsStore(store);

  return NextResponse.json({
    ok: true,
    deletedCount: before - store.students.length,
  });
}
