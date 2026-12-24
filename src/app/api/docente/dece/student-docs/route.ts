import { NextResponse, type NextRequest } from "next/server";
import type { DetectedStudentDocItem } from "@/lib/academic-store";
import { createClient } from "@/lib/supabase/server";

function norm(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const studentName = request.nextUrl.searchParams.get("studentName")?.trim() ?? "";
  const studentIdNumber =
    request.nextUrl.searchParams
      .get("studentIdNumber")
      ?.replace(/[^0-9]/g, "")
      .trim() ?? "";
  const gradeCourse = request.nextUrl.searchParams.get("gradeCourse")?.trim() ?? "";

  if (!studentName && !studentIdNumber && !gradeCourse) {
    return NextResponse.json({ matches: [] });
  }

  // Solo consulta documentos autorizados por RLS al usuario actual (Público e Interno para docentes)
  const { data: docs, error } = await supabase
    .from("documents")
    .select(
      `
      id,
      title,
      file_name,
      access_level,
      extracted_text,
      created_at,
      document_types ( name ),
      document_metadata (
        emission_date,
        topic,
        summary,
        keywords
      )
    `
    )
    .in("access_level", ["publico", "interno"])
    .order("created_at", { ascending: false })
    .limit(120);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const normName = norm(studentName);
  const nameTokens = normName
    .split(" ")
    .filter((t) => t.length >= 3);

  // Extraer grado + paralelo ej. "4to EGB \"B\" (2026-2027)" -> grade="4to egb", parallel="b"
  const courseMatch = gradeCourse.match(/^(.+?)\s*["“”']?([A-D])["“”']?(?:\s*\(|$)/i);
  const normGrade = courseMatch ? norm(courseMatch[1]) : norm(gradeCourse.replace(/\([^)]*\)/g, ""));
  const normParallel = courseMatch ? courseMatch[2].toLowerCase() : "";

  const detected: DetectedStudentDocItem[] = [];

  for (const d of docs ?? []) {
    const dt = Array.isArray(d.document_types)
      ? d.document_types[0]
      : d.document_types;
    const meta = Array.isArray(d.document_metadata)
      ? d.document_metadata[0]
      : d.document_metadata;

    const blob = norm(
      [
        d.title,
        d.file_name,
        meta?.topic ?? "",
        meta?.summary ?? "",
        ...(Array.isArray(meta?.keywords) ? meta.keywords : []),
        (d.extracted_text ?? "").slice(0, 14000),
      ].join(" ")
    );

    const hasCedula =
      studentIdNumber.length >= 8 && blob.includes(studentIdNumber);
    const hasFullName = normName.length >= 6 && blob.includes(normName);

    let matchedNameTokens = 0;
    for (const tok of nameTokens) {
      if (blob.includes(tok)) matchedNameTokens++;
    }
    const strongNameMatch =
      hasFullName ||
      (nameTokens.length >= 2 && matchedNameTokens >= Math.min(3, nameTokens.length)) ||
      (nameTokens.length >= 2 &&
        blob.includes(nameTokens[0]) &&
        blob.includes(nameTokens[1]));

    const hasGrade = normGrade.length >= 4 && blob.includes(normGrade);
    const hasGradeAndParallel =
      hasGrade &&
      (!normParallel ||
        blob.includes(`${normGrade} ${normParallel}`) ||
        blob.includes(`${normGrade} paralelo ${normParallel}`) ||
        blob.includes(`paralelo ${normParallel}`));

    let matchType: "estudiante" | "curso" | null = null;
    let matchReason = "";
    let score = 0;

    if (hasCedula && strongNameMatch) {
      matchType = "estudiante";
      matchReason = "Menciona al estudiante y su cédula";
      score = 100;
    } else if (hasCedula) {
      matchType = "estudiante";
      matchReason = `Coincidencia exacta por cédula (${studentIdNumber})`;
      score = 95;
    } else if (strongNameMatch) {
      matchType = "estudiante";
      matchReason = "Menciona al estudiante en el documento";
      score = 90;
    } else if (hasGradeAndParallel) {
      matchType = "curso";
      matchReason = `Documento del mismo curso (${gradeCourse.replace(/\s*\([^)]*\)/g, "")})`;
      score = 60;
    }

    if (matchType) {
      // Priorizar reportes/libretas/calificaciones/actas sobre otros documentos
      const titleLow = norm(`${d.title} ${d.file_name}`);
      if (
        titleLow.includes("libreta") ||
        titleLow.includes("calificacion") ||
        titleLow.includes("reporte") ||
        titleLow.includes("asistencia") ||
        titleLow.includes("acta")
      ) {
        score += 5;
      }

      detected.push({
        id: d.id,
        title: d.title,
        fileName: d.file_name,
        categoryName: dt?.name ?? "Documento",
        emissionDate: meta?.emission_date ?? null,
        matchType,
        matchReason,
        score,
      });
    }
  }

  detected.sort((a, b) => b.score - a.score);

  return NextResponse.json({ matches: detected.slice(0, 15) });
}
