import { NextResponse, type NextRequest } from "next/server";
import type { DetectedStudentDocItem } from "@/lib/academic-store";
import { readStudentsStore } from "@/lib/students-store";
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

function hasExactPhrase(paddedText: string, phrase: string): boolean {
  const clean = phrase.trim();
  if (!clean) return false;
  return paddedText.includes(` ${clean} `);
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
  const [docsRes, studentsStore] = await Promise.all([
    supabase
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
      .limit(120),
    readStudentsStore(),
  ]);

  if (docsRes.error) {
    return NextResponse.json({ error: docsRes.error.message }, { status: 500 });
  }

  const normName = norm(studentName);
  const nameTokens = normName.split(" ").filter((t) => t.length >= 2);

  // Extraer grado + paralelo ej. "4to EGB \"B\" (2026-2027)" -> grade="4to egb", parallel="b"
  const courseMatch = gradeCourse.match(/^(.+?)\s*["“”']?([A-D])["“”']?(?:\s*\(|$)/i);
  const normGrade = courseMatch
    ? norm(courseMatch[1])
    : norm(gradeCourse.replace(/\([^)]*\)/g, ""));
  const normParallel = courseMatch ? courseMatch[2].toLowerCase() : "";

  // Índice LOPDP de OTROS estudiantes del padrón para bloquear documentos individuales ajenos
  const otherStudentCedulas = new Set<string>();
  const otherSameCourseSurnames: string[] = [];

  for (const st of studentsStore.students) {
    const stNormName = norm(st.studentName);
    const isSameStudent =
      (studentIdNumber && st.studentIdNumber === studentIdNumber) ||
      (normName && stNormName === normName);
    if (isSameStudent) continue;

    if (st.studentIdNumber && st.studentIdNumber.length >= 8) {
      otherStudentCedulas.add(st.studentIdNumber);
    }

    const stGrade = norm(st.grade);
    const stParallel = st.parallel.toLowerCase();
    if (
      normGrade &&
      stGrade === normGrade &&
      (!normParallel || stParallel === normParallel)
    ) {
      const toks = stNormName.split(" ").filter((t) => t.length >= 3);
      if (toks.length >= 2) {
        // Dos apellidos juntos (ej. "bernal paredes")
        otherSameCourseSurnames.push(`${toks[0]} ${toks[1]}`);
      }
    }
  }

  const detected: DetectedStudentDocItem[] = [];

  for (const d of docsRes.data ?? []) {
    const dt = Array.isArray(d.document_types)
      ? d.document_types[0]
      : d.document_types;
    const meta = Array.isArray(d.document_metadata)
      ? d.document_metadata[0]
      : d.document_metadata;

    const titleFileNorm = norm(`${d.title} ${d.file_name}`);
    const paddedTitleFile = ` ${titleFileNorm} `;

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
    const paddedBlob = ` ${blob} `;
    const wordsSet = new Set(blob.split(" "));

    // 1. Coincidencia exacta por cédula del estudiante (palabra completa)
    const hasCedula =
      studentIdNumber.length >= 8 && wordsSet.has(studentIdNumber);

    // 2. Coincidencia estricta por nombre del estudiante (NUNCA subcadenas como "lia" en "familia")
    const hasFullName = normName.length >= 6 && hasExactPhrase(paddedBlob, normName);

    let strongNameMatch = hasFullName;
    if (!strongNameMatch && nameTokens.length >= 3) {
      // Formato padrón: Apellido1 Apellido2 Nombre1 [Nombre2]
      const surnamesPhrase = `${nameTokens[0]} ${nameTokens[1]}`;
      const hasBothSurnames = hasExactPhrase(paddedBlob, surnamesPhrase);
      const hasFirstName = nameTokens
        .slice(2)
        .some((tok) => tok.length >= 3 && wordsSet.has(tok));
      // También cubre orden "Nombre1 Apellido1 Apellido2"
      const hasAnyTwoSurnamesAndName =
        wordsSet.has(nameTokens[0]) &&
        wordsSet.has(nameTokens[1]) &&
        hasFirstName;

      strongNameMatch = hasBothSurnames && hasFirstName
        ? true
        : hasAnyTwoSurnamesAndName &&
            (hasExactPhrase(paddedTitleFile, nameTokens[0]) ||
              hasExactPhrase(paddedBlob, `${nameTokens[2]} ${nameTokens[0]}`));
    } else if (!strongNameMatch && nameTokens.length === 2) {
      strongNameMatch =
        hasExactPhrase(paddedBlob, `${nameTokens[0]} ${nameTokens[1]}`) ||
        hasExactPhrase(paddedBlob, `${nameTokens[1]} ${nameTokens[0]}`);
    }

    // 3. Verificar si el documento pertenece individualmente a OTRO estudiante (Control LOPDP)
    const isIndividualDocType =
      titleFileNorm.includes("libreta") ||
      titleFileNorm.includes("reporte materia") ||
      titleFileNorm.includes("reporte asistencia") ||
      titleFileNorm.includes("comportamiento") ||
      titleFileNorm.includes("reporte dece") ||
      titleFileNorm.includes("certificado") ||
      titleFileNorm.includes("constancia");

    let belongsToAnotherStudent = false;
    if (!hasCedula && !strongNameMatch) {
      // a) Si menciona la cédula de otro estudiante del padrón -> excluir
      for (const word of wordsSet) {
        if (word.length === 10 && otherStudentCedulas.has(word)) {
          belongsToAnotherStudent = true;
          break;
        }
      }
      // b) Si en el título, archivo o cuerpo aparecen los dos apellidos de otro compañero del mismo curso -> excluir
      if (!belongsToAnotherStudent) {
        for (const pair of otherSameCourseSurnames) {
          if (
            hasExactPhrase(paddedTitleFile, pair) ||
            (isIndividualDocType && hasExactPhrase(paddedBlob, pair))
          ) {
            belongsToAnotherStudent = true;
            break;
          }
        }
      }
    }

    // 4. Documentos COLECTIVOS del mismo curso (solo actas de junta / nóminas / planificaciones grupales, NUNCA reportes individuales)
    const hasGrade = normGrade.length >= 4 && hasExactPhrase(paddedBlob, normGrade);
    const hasGradeAndParallel =
      hasGrade &&
      (!normParallel ||
        hasExactPhrase(paddedBlob, `${normGrade} ${normParallel}`) ||
        hasExactPhrase(paddedBlob, `${normGrade} paralelo ${normParallel}`) ||
        hasExactPhrase(paddedBlob, `paralelo ${normParallel}`));

    const isCollectiveCourseDoc =
      !isIndividualDocType &&
      !belongsToAnotherStudent &&
      (titleFileNorm.includes("acta") ||
        titleFileNorm.includes("junta") ||
        titleFileNorm.includes("consolidado") ||
        titleFileNorm.includes("nomina") ||
        titleFileNorm.includes("planificacion") ||
        titleFileNorm.includes("registro de calificaciones"));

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
    } else if (hasGradeAndParallel && isCollectiveCourseDoc) {
      matchType = "curso";
      matchReason = `Documento colectivo del curso (${gradeCourse.replace(/\s*\([^)]*\)/g, "")})`;
      score = 60;
    }

    if (matchType) {
      if (
        titleFileNorm.includes("libreta") ||
        titleFileNorm.includes("calificacion") ||
        titleFileNorm.includes("reporte") ||
        titleFileNorm.includes("asistencia") ||
        titleFileNorm.includes("acta")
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
