import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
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

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(Math.trunc(value));
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((r) => r.text ?? "")
        .join("")
        .trim();
    }
    if ("result" in value && value.result !== undefined && value.result !== null) {
      return String(value.result).trim();
    }
  }
  return String(value).trim();
}

export interface BulkStudentIssue {
  rowNumber: number;
  studentIdNumber: string;
  studentName: string;
  messages: string[];
}

export async function POST(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Envía el archivo Excel mediante multipart/form-data." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  const dryRun = String(formData.get("dryRun") ?? "") === "true";
  const requestedYearId = String(formData.get("academicYearId") ?? "").trim();

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Selecciona un archivo Excel (.xlsx)." },
      { status: 400 }
    );
  }

  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return NextResponse.json(
      { error: "Solo se admiten plantillas en formato .xlsx." },
      { status: 400 }
    );
  }

  const workbook = new ExcelJS.Workbook();
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return NextResponse.json(
      { error: "No se pudo leer el archivo Excel. Verifica que no esté corrupto." },
      { status: 400 }
    );
  }

  const sheet =
    workbook.getWorksheet("Estudiantes y Representantes") ??
    workbook.worksheets[0];

  if (!sheet) {
    return NextResponse.json(
      { error: "El archivo Excel no contiene hojas de datos." },
      { status: 400 }
    );
  }

  // Detectar fila exacta de encabezados de columnas (fila 6 en la plantilla oficial)
  // Verificamos celdas individuales para no confundir con la fila 1 del título combinado
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  let headerRowIdx = 6;
  for (let r = 1; r <= Math.min(12, sheet.rowCount); r++) {
    const row = sheet.getRow(r);
    const col2 = norm(cellToString(row.getCell(2).value));
    const col4 = norm(cellToString(row.getCell(4).value));
    const col9 = norm(cellToString(row.getCell(9).value));
    const isMergedBanner = col2 === col4 && col4 === col9;
    if (
      !isMergedBanner &&
      col2.includes("cedula") &&
      (col4.includes("curso") || col4.includes("grado")) &&
      col9.includes("correo")
    ) {
      headerRowIdx = r;
      break;
    }
  }

  const store = await readStudentsStore();
  const targetYear =
    store.academicYears.find((y) => y.id === requestedYearId) ??
    getActiveAcademicYear(store);

  if (!targetYear) {
    return NextResponse.json(
      { error: "Crea primero un Año Lectivo antes de importar un archivo Excel." },
      { status: 400 }
    );
  }

  // Unicidad solo dentro del año lectivo seleccionado
  const existingInYearMap = new Map<string, StudentDirectoryRecord>();
  for (const s of store.students) {
    if (s.academicYearId === targetYear.id) {
      existingInYearMap.set(s.studentIdNumber, s);
    }
  }

  const seenInFile = new Set<string>();
  const issues: BulkStudentIssue[] = [];
  const validNewRows: Omit<
    StudentDirectoryRecord,
    "id" | "academicYearId" | "status" | "deletedAt" | "deletedReason" | "deletedBy" | "createdAt" | "updatedAt"
  >[] = [];
  const existingMatches: Array<{
    rowNumber: number;
    studentIdNumber: string;
    studentName: string;
    inTrash: boolean;
  }> = [];
  let totalDataRows = 0;

  for (let r = headerRowIdx + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const rawStudentId = cellToString(row.getCell(2).value);
    const rawStudentName = cellToString(row.getCell(3).value);
    const rawGrade = cellToString(row.getCell(4).value);
    const rawParallel = cellToString(row.getCell(5).value);
    const rawShift = cellToString(row.getCell(6).value);
    const rawRepId = cellToString(row.getCell(7).value);
    const rawRepName = cellToString(row.getCell(8).value);
    const rawRepEmail = cellToString(row.getCell(9).value);
    const rawRepPhone = cellToString(row.getCell(10).value);

    const hasAnyInput = [
      rawStudentId,
      rawStudentName,
      rawGrade,
      rawParallel,
      rawRepId,
      rawRepName,
      rawRepEmail,
      rawRepPhone,
    ].some((v) => v.length > 0);

    if (!hasAnyInput) continue;
    totalDataRows++;

    const studentIdNumber = normalizeDigits(rawStudentId);
    const repIdNumber = normalizeDigits(rawRepId);
    const repPhone = normalizeDigits(rawRepPhone);
    const grade = normalizeGradeInput(rawGrade);
    const parallel = normalizeParallelInput(rawParallel);
    const shift = normalizeShiftInput(rawShift || "Matutina");
    const repEmail = rawRepEmail.toLowerCase();

    const rowErrors: string[] = [];

    if (!isValidTenDigitId(studentIdNumber)) {
      rowErrors.push(
        `Cédula de estudiante inválida ("${rawStudentId || "vacía"}"): debe tener exactamente 10 dígitos.`
      );
    }
    if (rawStudentName.length < 3) {
      rowErrors.push("Faltan los nombres completos del estudiante.");
    }
    if (!grade) {
      rowErrors.push(
        `Curso/grado inválido ("${rawGrade || "vacío"}"): selecciona uno de la lista (ej. 10mo EGB, 1ro BGU).`
      );
    }
    if (!parallel) {
      rowErrors.push(
        `Paralelo inválido ("${rawParallel || "vacío"}"): debe ser A, B, C o D.`
      );
    }
    if (!shift) {
      rowErrors.push(
        `Jornada inválida ("${rawShift}"): debe ser Matutina o Vespertina.`
      );
    }
    if (!isValidTenDigitId(repIdNumber)) {
      rowErrors.push(
        `Cédula de representante inválida ("${rawRepId || "vacía"}"): debe tener exactamente 10 dígitos.`
      );
    }
    if (rawRepName.length < 3) {
      rowErrors.push("Faltan los nombres completos del representante.");
    }
    if (!isValidEmailAddress(repEmail)) {
      rowErrors.push(
        `Correo de representante inválido ("${rawRepEmail || "vacío"}"): debe contener @ y dominio válido.`
      );
    }
    if (!isValidTenDigitId(repPhone)) {
      rowErrors.push(
        `Teléfono inválido ("${rawRepPhone || "vacío"}"): debe tener exactamente 10 dígitos.`
      );
    }

    if (studentIdNumber && seenInFile.has(studentIdNumber)) {
      rowErrors.push(
        `La cédula de estudiante ${studentIdNumber} está repetida dentro del mismo archivo Excel.`
      );
    } else if (studentIdNumber) {
      seenInFile.add(studentIdNumber);
    }

    if (rowErrors.length > 0) {
      issues.push({
        rowNumber: r,
        studentIdNumber: rawStudentId || "—",
        studentName: rawStudentName || "Sin nombre",
        messages: rowErrors,
      });
      continue;
    }

    const existing = existingInYearMap.get(studentIdNumber);
    if (existing) {
      existingMatches.push({
        rowNumber: r,
        studentIdNumber,
        studentName: rawStudentName,
        inTrash: existing.status === "retirado",
      });
      continue;
    }

    validNewRows.push({
      studentIdNumber,
      studentName: rawStudentName.slice(0, 120),
      grade: grade!,
      parallel: parallel!,
      shift: shift!,
      repIdNumber,
      repName: rawRepName.slice(0, 120),
      repEmail: repEmail.slice(0, 160),
      repPhone,
    });
  }

  const summary = {
    academicYearLabel: targetYear.label,
    totalRows: totalDataRows,
    newCount: validNewRows.length,
    existingCount: existingMatches.length,
    errorCount: issues.length,
    canImport: totalDataRows > 0 && issues.length === 0 && validNewRows.length > 0,
  };

  if (dryRun) {
    return NextResponse.json({
      ok: true,
      dryRun: true,
      summary,
      issues,
      existingMatches,
    });
  }

  if (totalDataRows === 0) {
    return NextResponse.json(
      { error: "El archivo Excel no contiene filas de estudiantes para importar." },
      { status: 400 }
    );
  }

  if (issues.length > 0) {
    return NextResponse.json(
      {
        error: `Se detectaron ${issues.length} fila(s) con errores. Revisa el documento antes de subirlo.`,
        summary,
        issues,
      },
      { status: 422 }
    );
  }

  if (validNewRows.length === 0) {
    return NextResponse.json(
      {
        error: `Todos los estudiantes de este Excel ya están registrados en el año lectivo ${targetYear.label} (0 nuevos para agregar).`,
        summary,
        existingMatches,
      },
      { status: 200 }
    );
  }

  const nowIso = new Date().toISOString();
  const createdRecords: StudentDirectoryRecord[] = validNewRows.map((item) => ({
    id: crypto.randomUUID(),
    academicYearId: targetYear.id,
    ...item,
    status: "activo",
    deletedAt: null,
    deletedReason: null,
    deletedBy: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  store.students = [...createdRecords, ...store.students];
  await writeStudentsStore(store);

  await logDirectoryAudit({
    userId: auth.userId,
    action: "STUDENT_BULK_IMPORT",
    details: {
      academicYear: targetYear.label,
      createdCount: createdRecords.length,
      skippedExistingCount: existingMatches.length,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      academicYearLabel: targetYear.label,
      createdCount: createdRecords.length,
      skippedExistingCount: existingMatches.length,
      createdStudents: createdRecords,
    },
    { status: 201 }
  );
}
