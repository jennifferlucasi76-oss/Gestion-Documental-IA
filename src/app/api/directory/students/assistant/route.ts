import { NextResponse, type NextRequest } from "next/server";
import {
  GRADE_OPTIONS,
  PARALLEL_OPTIONS,
  SHIFT_OPTIONS,
  getActiveAcademicYear,
  isValidEmailAddress,
  isValidTenDigitId,
  normalizeDigits,
  normalizeGradeInput,
  normalizeParallelInput,
  normalizeShiftInput,
  readStudentsStore,
  verifyDirectoryManagerCaller,
  type StudentDirectoryRecord,
} from "@/lib/students-store";
import { isAiConfigured } from "@/lib/ai";

const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";
const CHAT_MODEL = "gpt-4o-mini";

export type AssistantActionType =
  | "retire"
  | "restore"
  | "update"
  | "query"
  | "ambiguous"
  | "not_found";

export interface AssistantFieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface AssistantPlanResponse {
  actionType: AssistantActionType;
  assistantMessage: string;
  reason?: string;
  targetStudent?: StudentDirectoryRecord | null;
  matchedStudents?: StudentDirectoryRecord[];
  proposedChanges?: Partial<
    Pick<
      StudentDirectoryRecord,
      | "studentIdNumber"
      | "studentName"
      | "grade"
      | "parallel"
      | "shift"
      | "repIdNumber"
      | "repName"
      | "repEmail"
      | "repPhone"
    >
  >;
  fieldDiffs?: AssistantFieldDiff[];
  validationErrors?: string[];
  canConfirm: boolean;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function selectRelevantStudents(
  students: StudentDirectoryRecord[],
  prompt: string,
  limit = 90
): StudentDirectoryRecord[] {
  if (students.length <= limit) return students;
  const tokens = normalizeForMatch(prompt)
    .split(/[^a-z0-9@._-]+/)
    .filter((t) => t.length >= 2);

  const scored = students.map((s) => {
    const blob = normalizeForMatch(
      `${s.studentName} ${s.studentIdNumber} ${s.grade} ${s.parallel} ${s.shift} ${s.repName} ${s.repIdNumber} ${s.repEmail} ${s.status}`
    );
    let score = 0;
    for (const token of tokens) {
      if (blob.includes(token)) score += 3;
    }
    if (s.status === "retirado" && /recuper|restaur|papelera|retirad|eliminad/.test(normalizeForMatch(prompt))) {
      score += 2;
    }
    return { student: s, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.student);
}

const FIELD_LABELS: Record<string, string> = {
  studentIdNumber: "Cédula del estudiante",
  studentName: "Nombres del estudiante",
  grade: "Curso / Grado",
  parallel: "Paralelo",
  shift: "Jornada",
  repIdNumber: "Cédula del representante",
  repName: "Nombres del representante",
  repEmail: "Correo del representante",
  repPhone: "Teléfono del representante",
};

export async function POST(request: NextRequest) {
  const auth = await verifyDirectoryManagerCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        error:
          "El asistente de IA (OPENAI_API_KEY) no está configurado en el servidor.",
      },
      { status: 503 }
    );
  }

  let body: { prompt?: unknown; academicYearId?: unknown };
  try {
    body = (await request.json()) as {
      prompt?: unknown;
      academicYearId?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Cuerpo JSON inválido." },
      { status: 400 }
    );
  }

  const prompt = String(body.prompt ?? "").trim();
  const requestedYearId = String(body.academicYearId ?? "").trim();

  if (prompt.length < 3) {
    return NextResponse.json(
      { error: "Escribe una instrucción más detallada para la IA." },
      { status: 400 }
    );
  }

  const store = await readStudentsStore();
  const targetYear =
    store.academicYears.find((y) => y.id === requestedYearId) ??
    getActiveAcademicYear(store);

  if (!targetYear) {
    return NextResponse.json(
      { error: "Crea primero un Año Lectivo para usar el Asistente IA." },
      { status: 400 }
    );
  }

  const yearStudents = store.students.filter(
    (s) => s.academicYearId === targetYear.id
  );

  if (yearStudents.length === 0) {
    const emptyPlan: AssistantPlanResponse = {
      actionType: "not_found",
      assistantMessage: `El año lectivo ${targetYear.label} todavía no tiene estudiantes registrados. Sube primero un Excel o registra un estudiante individualmente.`,
      canConfirm: false,
    };
    return NextResponse.json({ ok: true, plan: emptyPlan });
  }

  const candidateStudents = selectRelevantStudents(yearStudents, prompt);
  const compactCatalog = candidateStudents.map((s) => ({
    id: s.id,
    studentIdNumber: s.studentIdNumber,
    studentName: s.studentName,
    grade: s.grade,
    parallel: s.parallel,
    shift: s.shift,
    repIdNumber: s.repIdNumber,
    repName: s.repName,
    repEmail: s.repEmail,
    repPhone: s.repPhone,
    status: s.status,
  }));

  const systemPrompt = `Eres el Asistente IA de Secretaría del sistema SGDI-IA de la Unidad Educativa San José (Guayaquil).
Tu trabajo es interpretar instrucciones en lenguaje natural del funcionario (Rector o Secretaría) sobre el padrón de estudiantes y representantes del Año Lectivo "${targetYear.label}" y devolver un plan estructurado en JSON para que el usuario lo CONFIRME antes de aplicarse.

Reglas estrictas:
1. SOLO puedes referenciar IDs exactos ("id") presentes en el listado JSON de estudiantes proporcionado. Nunca inventes IDs ni estudiantes.
2. Tipos de acción ("actionType"):
   - "retire": el usuario pide eliminar, retirar o dar de baja a un estudiante específico (que esté en status "activo"). Extrae también un "reason" corto si el usuario mencionó un motivo (ej. "Retiro voluntario", "Cambio de institución"), o usa "Retiro solicitado mediante asistente IA".
   - "restore": el usuario pide recuperar, restaurar o reactivar a un estudiante específico (que esté en status "retirado").
   - "update": el usuario pide modificar uno o más datos de un estudiante o su representante (nombre, cédula, curso/grado, paralelo, jornada, representante, correo o teléfono). Incluye en "changes" SOLO los campos que el usuario pidió cambiar.
   - "query": el usuario hace una consulta informativa (ej. buscar quién es el representante, teléfono, correo, listar estudiantes de un curso, listar retirados). Incluye en "matchedStudentIds" los IDs relevantes y responde claramente en "assistantMessage".
   - "ambiguous": si la instrucción de modificar/retirar/recuperar coincide con 2 o más estudiantes (por ejemplo dos hermanos con el mismo apellido), devuelve "ambiguous", lista sus IDs en "matchedStudentIds" y pídele al usuario que seleccione a cuál se refiere.
   - "not_found": si el estudiante no existe en este año lectivo (o si pidió retirar a uno que ya está retirado, o recuperar a uno que ya está activo — explícalo claramente).
3. Catálogos válidos:
   - grade: ${GRADE_OPTIONS.join(", ")}
   - parallel: ${PARALLEL_OPTIONS.join(", ")}
   - shift: ${SHIFT_OPTIONS.join(", ")}
4. Devuelve EXCLUSIVAMENTE JSON válido con esta estructura exacta:
{
  "actionType": "retire" | "restore" | "update" | "query" | "ambiguous" | "not_found",
  "assistantMessage": "Explicación clara y amable en español para el usuario",
  "targetStudentId": "uuid-del-estudiante-o-null",
  "matchedStudentIds": ["uuid1", "uuid2"],
  "reason": "motivo de retiro si aplica o null",
  "changes": {
    "studentIdNumber": "opcional",
    "studentName": "opcional",
    "grade": "opcional",
    "parallel": "opcional",
    "shift": "opcional",
    "repIdNumber": "opcional",
    "repName": "opcional",
    "repEmail": "opcional",
    "repPhone": "opcional"
  }
}`;

  const apiKey = process.env.OPENAI_API_KEY!;
  const response = await fetch(OPENAI_CHAT_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: CHAT_MODEL,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Año lectivo actual: ${targetYear.label}\nPadrón disponible (${compactCatalog.length} registros):\n${JSON.stringify(compactCatalog)}\n\nInstrucción del usuario:\n${prompt}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    return NextResponse.json(
      {
        error: `No se pudo consultar al Asistente IA (${response.status}): ${errText.slice(0, 180)}`,
      },
      { status: 502 }
    );
  }

  const aiJson = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawContent = aiJson.choices?.[0]?.message?.content ?? "{}";

  let parsed: {
    actionType?: string;
    assistantMessage?: string;
    targetStudentId?: string | null;
    matchedStudentIds?: string[];
    reason?: string | null;
    changes?: Record<string, unknown> | null;
  };
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    return NextResponse.json(
      { error: "La IA devolvió una respuesta inválida. Intenta reformular tu pedido." },
      { status: 502 }
    );
  }

  const byId = new Map(yearStudents.map((s) => [s.id, s]));
  const rawAction = String(parsed.actionType ?? "not_found");
  const actionType: AssistantActionType =
    rawAction === "retire" ||
    rawAction === "restore" ||
    rawAction === "update" ||
    rawAction === "query" ||
    rawAction === "ambiguous"
      ? rawAction
      : "not_found";

  const targetStudent =
    parsed.targetStudentId && byId.has(parsed.targetStudentId)
      ? byId.get(parsed.targetStudentId)!
      : null;

  const matchedStudents = Array.isArray(parsed.matchedStudentIds)
    ? parsed.matchedStudentIds
        .map((id) => byId.get(id))
        .filter((s): s is StudentDirectoryRecord => Boolean(s))
    : [];

  const assistantMessage =
    String(parsed.assistantMessage ?? "").trim() ||
    "Analicé tu solicitud sobre el padrón estudiantil.";

  // Validaciones estrictas de negocio antes de ofrecer el botón de Confirmar
  if (actionType === "retire") {
    if (!targetStudent) {
      return NextResponse.json({
        ok: true,
        plan: {
          actionType: "not_found",
          assistantMessage:
            "No pude identificar con certeza al estudiante a retirar. Indica su nombre completo o cédula.",
          canConfirm: false,
        } satisfies AssistantPlanResponse,
      });
    }
    if (targetStudent.status === "retirado") {
      return NextResponse.json({
        ok: true,
        plan: {
          actionType: "not_found",
          assistantMessage: `El estudiante ${targetStudent.studentName} ya se encuentra en estado Retirado / Papelera en el año lectivo ${targetYear.label}. Si deseas puedes recuperarlo.`,
          targetStudent,
          canConfirm: false,
        } satisfies AssistantPlanResponse,
      });
    }

    return NextResponse.json({
      ok: true,
      plan: {
        actionType: "retire",
        assistantMessage,
        reason:
          String(parsed.reason ?? "").trim() ||
          "Retiro solicitado mediante asistente IA",
        targetStudent,
        canConfirm: true,
      } satisfies AssistantPlanResponse,
    });
  }

  if (actionType === "restore") {
    if (!targetStudent) {
      return NextResponse.json({
        ok: true,
        plan: {
          actionType: "not_found",
          assistantMessage:
            "No encontré ese estudiante en la papelera de retirados de este año lectivo.",
          canConfirm: false,
        } satisfies AssistantPlanResponse,
      });
    }
    if (targetStudent.status === "activo") {
      return NextResponse.json({
        ok: true,
        plan: {
          actionType: "not_found",
          assistantMessage: `El estudiante ${targetStudent.studentName} ya se encuentra Activo en el año lectivo ${targetYear.label}.`,
          targetStudent,
          canConfirm: false,
        } satisfies AssistantPlanResponse,
      });
    }

    return NextResponse.json({
      ok: true,
      plan: {
        actionType: "restore",
        assistantMessage,
        targetStudent,
        canConfirm: true,
      } satisfies AssistantPlanResponse,
    });
  }

  if (actionType === "update") {
    if (!targetStudent) {
      return NextResponse.json({
        ok: true,
        plan: {
          actionType: "not_found",
          assistantMessage:
            "No pude identificar con certeza al estudiante que deseas modificar.",
          canConfirm: false,
        } satisfies AssistantPlanResponse,
      });
    }

    const rawChanges =
      parsed.changes && typeof parsed.changes === "object"
        ? parsed.changes
        : {};
    const proposedChanges: AssistantPlanResponse["proposedChanges"] = {};
    const fieldDiffs: AssistantFieldDiff[] = [];
    const validationErrors: string[] = [];

    const checkAndAdd = (
      field: keyof NonNullable<AssistantPlanResponse["proposedChanges"]>,
      normalizedValue: string | null,
      errorIfInvalid?: string
    ) => {
      if (rawChanges[field] === undefined || rawChanges[field] === null || String(rawChanges[field]).trim() === "") {
        return;
      }
      if (!normalizedValue) {
        if (errorIfInvalid) validationErrors.push(errorIfInvalid);
        return;
      }
      const beforeVal = String(targetStudent[field] ?? "");
      if (beforeVal !== normalizedValue) {
        proposedChanges[field] = normalizedValue;
        fieldDiffs.push({
          field,
          label: FIELD_LABELS[field] ?? field,
          before: beforeVal,
          after: normalizedValue,
        });
      }
    };

    if (rawChanges.studentIdNumber !== undefined && String(rawChanges.studentIdNumber).trim() !== "") {
      const digits = normalizeDigits(rawChanges.studentIdNumber);
      if (!isValidTenDigitId(digits)) {
        validationErrors.push(
          `La nueva cédula del estudiante ("${rawChanges.studentIdNumber}") debe tener exactamente 10 dígitos.`
        );
      } else if (
        yearStudents.some(
          (s) => s.id !== targetStudent.id && s.studentIdNumber === digits
        )
      ) {
        validationErrors.push(
          `La cédula ${digits} ya pertenece a otro estudiante en el año lectivo ${targetYear.label}.`
        );
      } else {
        checkAndAdd("studentIdNumber", digits);
      }
    }

    if (rawChanges.studentName !== undefined && String(rawChanges.studentName).trim() !== "") {
      const name = String(rawChanges.studentName).trim().slice(0, 120);
      checkAndAdd(
        "studentName",
        name.length >= 3 ? name : null,
        "El nombre del estudiante es demasiado corto."
      );
    }

    if (rawChanges.grade !== undefined && String(rawChanges.grade).trim() !== "") {
      const g = normalizeGradeInput(String(rawChanges.grade));
      checkAndAdd(
        "grade",
        g,
        `El curso "${rawChanges.grade}" no es válido (usa 1ro EGB a 3ro BGU).`
      );
    }

    if (rawChanges.parallel !== undefined && String(rawChanges.parallel).trim() !== "") {
      const p = normalizeParallelInput(String(rawChanges.parallel));
      checkAndAdd(
        "parallel",
        p,
        `El paralelo "${rawChanges.parallel}" no es válido (debe ser A, B, C o D).`
      );
    }

    if (rawChanges.shift !== undefined && String(rawChanges.shift).trim() !== "") {
      const sh = normalizeShiftInput(String(rawChanges.shift));
      checkAndAdd(
        "shift",
        sh,
        `La jornada "${rawChanges.shift}" no es válida (Matutina o Vespertina).`
      );
    }

    if (rawChanges.repIdNumber !== undefined && String(rawChanges.repIdNumber).trim() !== "") {
      const digits = normalizeDigits(rawChanges.repIdNumber);
      checkAndAdd(
        "repIdNumber",
        isValidTenDigitId(digits) ? digits : null,
        `La cédula del representante ("${rawChanges.repIdNumber}") debe tener exactamente 10 dígitos.`
      );
    }

    if (rawChanges.repName !== undefined && String(rawChanges.repName).trim() !== "") {
      const rName = String(rawChanges.repName).trim().slice(0, 120);
      checkAndAdd(
        "repName",
        rName.length >= 3 ? rName : null,
        "El nombre del representante es demasiado corto."
      );
    }

    if (rawChanges.repEmail !== undefined && String(rawChanges.repEmail).trim() !== "") {
      const email = String(rawChanges.repEmail).trim().toLowerCase().slice(0, 160);
      checkAndAdd(
        "repEmail",
        isValidEmailAddress(email) ? email : null,
        `El correo "${rawChanges.repEmail}" no tiene un formato válido (debe incluir @ y dominio).`
      );
    }

    if (rawChanges.repPhone !== undefined && String(rawChanges.repPhone).trim() !== "") {
      const phone = normalizeDigits(rawChanges.repPhone);
      checkAndAdd(
        "repPhone",
        isValidTenDigitId(phone) ? phone : null,
        `El teléfono "${rawChanges.repPhone}" debe tener exactamente 10 dígitos.`
      );
    }

    if (fieldDiffs.length === 0 && validationErrors.length === 0) {
      validationErrors.push(
        "No se detectaron cambios nuevos respecto a los datos actuales del estudiante."
      );
    }

    return NextResponse.json({
      ok: true,
      plan: {
        actionType: "update",
        assistantMessage,
        targetStudent,
        proposedChanges,
        fieldDiffs,
        validationErrors,
        canConfirm: validationErrors.length === 0 && fieldDiffs.length > 0,
      } satisfies AssistantPlanResponse,
    });
  }

  return NextResponse.json({
    ok: true,
    plan: {
      actionType,
      assistantMessage,
      targetStudent,
      matchedStudents:
        matchedStudents.length > 0
          ? matchedStudents
          : targetStudent
            ? [targetStudent]
            : [],
      canConfirm: false,
    } satisfies AssistantPlanResponse,
  });
}
