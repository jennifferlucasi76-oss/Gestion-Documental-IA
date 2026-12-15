import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  logDirectoryAudit,
  readStudentsStore,
  verifyDirectoryManagerCaller,
  writeStudentsStore,
  type AcademicYearRecord,
} from "@/lib/students-store";

export async function GET() {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const store = await readStudentsStore();
  return NextResponse.json({
    academicYears: store.academicYears,
    students: store.students,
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

  const label = String(body.label ?? "").trim().slice(0, 60);
  const regime =
    String(body.regime ?? "Costa - Galápagos").trim().slice(0, 60) ||
    "Costa - Galápagos";
  const setAsActive = Boolean(body.setAsActive);

  if (label.length < 4) {
    return NextResponse.json(
      {
        error:
          "Ingresa un nombre válido para el año lectivo (ej.: 2026-2027 o 2027-2028).",
      },
      { status: 400 }
    );
  }

  const store = await readStudentsStore();
  const normalizedLabel = label.toLowerCase();
  if (
    store.academicYears.some(
      (y) => y.label.trim().toLowerCase() === normalizedLabel
    )
  ) {
    return NextResponse.json(
      { error: `El año lectivo "${label}" ya existe en el sistema.` },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const newYear: AcademicYearRecord = {
    id: `year-${crypto.randomUUID().slice(0, 8)}`,
    label,
    regime,
    isActive: setAsActive,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (setAsActive) {
    store.academicYears = store.academicYears.map((y) => ({
      ...y,
      isActive: false,
    }));
  }

  store.academicYears = [newYear, ...store.academicYears];
  await writeStudentsStore(store);

  await logDirectoryAudit({
    userId: auth.userId,
    action: "ACADEMIC_YEAR_CREATE",
    details: { yearId: newYear.id, label: newYear.label, regime: newYear.regime },
  });

  return NextResponse.json(
    { ok: true, academicYear: newYear, academicYears: store.academicYears },
    { status: 201 }
  );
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
  if (!id) {
    return NextResponse.json(
      { error: "Falta el identificador del año lectivo." },
      { status: 400 }
    );
  }

  const store = await readStudentsStore();
  const target = store.academicYears.find((y) => y.id === id);
  if (!target) {
    return NextResponse.json(
      { error: "Año lectivo no encontrado." },
      { status: 404 }
    );
  }

  if (body.label !== undefined) {
    const nextLabel = String(body.label).trim().slice(0, 60);
    if (nextLabel.length < 4) {
      return NextResponse.json(
        { error: "El nombre del año lectivo debe tener al menos 4 caracteres." },
        { status: 400 }
      );
    }
    const duplicate = store.academicYears.find(
      (y) =>
        y.id !== id && y.label.trim().toLowerCase() === nextLabel.toLowerCase()
    );
    if (duplicate) {
      return NextResponse.json(
        { error: `Ya existe otro año lectivo llamado "${nextLabel}".` },
        { status: 409 }
      );
    }
    target.label = nextLabel;
  }

  if (body.regime !== undefined) {
    const nextRegime = String(body.regime).trim().slice(0, 60);
    if (nextRegime) target.regime = nextRegime;
  }

  if (body.setAsActive === true) {
    store.academicYears = store.academicYears.map((y) => ({
      ...y,
      isActive: y.id === id,
    }));
  }

  target.updatedAt = new Date().toISOString();
  await writeStudentsStore(store);

  await logDirectoryAudit({
    userId: auth.userId,
    action: "ACADEMIC_YEAR_UPDATE",
    details: { yearId: target.id, label: target.label, isActive: target.isActive },
  });

  return NextResponse.json({
    ok: true,
    academicYear: target,
    academicYears: store.academicYears,
  });
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  const force = request.nextUrl.searchParams.get("force") === "true";

  if (!id) {
    return NextResponse.json(
      { error: "Indica el año lectivo a eliminar." },
      { status: 400 }
    );
  }

  const store = await readStudentsStore();
  if (store.academicYears.length <= 1) {
    return NextResponse.json(
      { error: "Debe existir al menos un año lectivo en el sistema." },
      { status: 400 }
    );
  }

  const target = store.academicYears.find((y) => y.id === id);
  if (!target) {
    return NextResponse.json(
      { error: "Año lectivo no encontrado." },
      { status: 404 }
    );
  }

  const linkedStudents = store.students.filter((s) => s.academicYearId === id);
  if (linkedStudents.length > 0 && !force) {
    return NextResponse.json(
      {
        error: `El año lectivo "${target.label}" tiene ${linkedStudents.length} estudiante(s) registrados. Confirma si deseas eliminarlo junto con sus registros.`,
        requiresForce: true,
        studentCount: linkedStudents.length,
      },
      { status: 409 }
    );
  }

  store.academicYears = store.academicYears.filter((y) => y.id !== id);
  store.students = store.students.filter((s) => s.academicYearId !== id);

  if (!store.academicYears.some((y) => y.isActive) && store.academicYears[0]) {
    store.academicYears[0].isActive = true;
  }

  await writeStudentsStore(store);

  await logDirectoryAudit({
    userId: auth.userId,
    action: "ACADEMIC_YEAR_DELETE",
    details: {
      yearId: target.id,
      label: target.label,
      removedStudents: linkedStudents.length,
    },
  });

  return NextResponse.json({
    ok: true,
    academicYears: store.academicYears,
    removedStudents: linkedStudents.length,
  });
}
