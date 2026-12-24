const ROLE_LABELS: Record<string, string> = {
  rector: "Rector / Directivo",
  secretaria: "Personal Administrativo",
  coordinador: "Coordinador de Área",
  docente: "Docente",
};

const DECE_CATEGORY_LABELS: Record<string, string> = {
  rendimiento: "Rendimiento Académico",
  asistencia: "Asistencia y Permanencia",
  adaptacion_nee: "Adaptación Curricular (NEE)",
  convivencia: "Convivencia / Socioemocional",
};

const DECE_PRIORITY_LABELS: Record<string, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
};

const DECE_STATUS_LABELS: Record<string, string> = {
  abierto: "Abierto",
  en_seguimiento: "En seguimiento",
  cerrado: "Cerrado",
};

const REVIEW_STATUS_LABELS: Record<string, string> = {
  aprobado: "Aprobado",
  observado: "Con observaciones",
  pendiente_revision: "Pendiente de revisión",
};

const DELIVERABLE_LABELS: Record<string, string> = {
  planificacion: "Planificación Microcurricular",
  calificaciones: "Registro de Calificaciones",
  acta_parcial: "Acta Parcial",
};

const ACCESS_LABELS: Record<string, string> = {
  publico: "Público",
  interno: "Interno",
  confidencial: "Confidencial",
};

export interface AuditEventBadgeMeta {
  code: string;
  label: string;
  badgeClass: string;
}

export function resolveAuditEventMeta(
  action: string,
  details: Record<string, unknown> | null
): AuditEventBadgeMeta {
  const mod = String(details?.module ?? "");
  const mode = String(details?.mode ?? "");
  const op = String(details?.operation ?? "");

  if (action === "VIEW") {
    if (mod === "SEGUIMIENTO_DECE") {
      return {
        code: "SEGUIMIENTO_DECE",
        label: "Seguimiento DECE",
        badgeClass: "bg-pink-50 text-pink-700 border-pink-500/25",
      };
    }
    if (mod === "COORDINACION_REVISION") {
      return {
        code: "REVISION_DOCENTE",
        label: "Revisión docente",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-500/25",
      };
    }
    if (mode === "MODAL_PREVIEW") {
      return {
        code: "MODAL_PREVIEW",
        label: "Vista previa",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-500/25",
      };
    }
    return {
      code: "VIEW",
      label: "Consulta documental",
      badgeClass: "bg-sky-50 text-sky-700 border-sky-500/25",
    };
  }

  if (action === "DOWNLOAD" && mod === "DESPACHO_SECRETARIA") {
    return {
      code: "DESPACHO_SECRETARIA",
      label: "Despacho oficial",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-500/30",
    };
  }

  if (action === "UPDATE_TAXONOMY") {
    if (op === "VALIDATE_NLP_CLASSIFICATION") {
      return {
        code: "VALIDATE_NLP",
        label: "Validación IA",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
      };
    }
    if (op === "KNOWLEDGE_CROSS_TAG") {
      return {
        code: "KNOWLEDGE_TAG",
        label: "Etiquetado IA",
        badgeClass: "bg-purple-50 text-purple-700 border-purple-500/25",
      };
    }
  }

  const staticMap: Record<string, { label: string; badgeClass: string }> = {
    LOGIN: {
      label: "Inicio de sesión",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-500/20",
    },
    CREATE_USER: {
      label: "Usuario creado",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
    },
    BULK_IMPORT_USERS: {
      label: "Carga masiva usuarios",
      badgeClass: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
    },
    DELETE_USER: {
      label: "Usuario eliminado",
      badgeClass: "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/20",
    },
    CHANGE_PASSWORD: {
      label: "Cambio de clave",
      badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-500/20",
    },
    UPLOAD: {
      label: "Documento cargado",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
    },
    SEARCH: {
      label: "Búsqueda semántica",
      badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    },
    DOWNLOAD: {
      label: "Descarga segura",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-500/25",
    },
    VERIFY_HASH: {
      label: "Verificación SHA-256",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
    },
    DELETE_DOCUMENT: {
      label: "Documento eliminado",
      badgeClass: "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/20",
    },
    UPDATE_TAXONOMY: {
      label: "Política / Taxonomía",
      badgeClass: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
    },
    STUDENT_CREATE: {
      label: "Estudiante registrado",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
    },
    STUDENT_UPDATE: {
      label: "Estudiante actualizado",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-500/20",
    },
    STUDENT_RETIRE: {
      label: "Retiro estudiantil",
      badgeClass: "bg-amber-50 text-amber-800 border-amber-500/25",
    },
    STUDENT_RESTORE: {
      label: "Estudiante recuperado",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
    },
    STUDENT_DELETE_PERMANENT: {
      label: "Borrado definitivo",
      badgeClass: "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/20",
    },
    STUDENT_BULK_IMPORT: {
      label: "Padrón Excel cargado",
      badgeClass: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
    },
    ACADEMIC_YEAR_CREATE: {
      label: "Año lectivo creado",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
    },
    ACADEMIC_YEAR_UPDATE: {
      label: "Año lectivo editado",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-500/20",
    },
    ACADEMIC_YEAR_DELETE: {
      label: "Año lectivo eliminado",
      badgeClass: "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/20",
    },
    TEACHER_COURSES_ASSIGN: {
      label: "Asignación docente",
      badgeClass: "bg-purple-50 text-purple-700 border-purple-500/25",
    },
  };

  const found = staticMap[action];
  if (found) {
    return { code: action, ...found };
  }

  return {
    code: action,
    label: action.replace(/_/g, " ").toLowerCase(),
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  };
}

function formatReadableFallback(details: Record<string, unknown>): string {
  const entries = Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
    .map(([k, v]) => {
      const label = k.replace(/_/g, " ");
      const value = Array.isArray(v)
        ? v.join(", ")
        : typeof v === "boolean"
          ? v
            ? "Sí"
            : "No"
          : String(v);
      return `${label}: ${value}`;
    });
  return entries.length > 0 ? entries.join(" • ") : "Operación registrada";
}

export function formatAuditDetail(
  action: string,
  details: Record<string, unknown> | null
): string {
  if (!details || Object.keys(details).length === 0) {
    return "Operación registrada en bitácora";
  }

  switch (action) {
    case "LOGIN":
      return `Inició sesión en el sistema (C.I. ${String(details.identification ?? "—")})`;

    case "CREATE_USER": {
      const roleKey = String(details.role ?? "");
      const roleName = ROLE_LABELS[roleKey] ?? roleKey;
      return `Registró nueva cuenta de usuario con C.I. ${String(details.identification ?? "—")} (Rol: ${roleName})`;
    }

    case "BULK_IMPORT_USERS":
      return `Importó usuarios desde "${String(details.file_name ?? "plantilla Excel")}": ${Number(details.created_count ?? 0)} creados, ${Number(details.skipped_existing_count ?? 0)} omitidos`;

    case "DELETE_USER": {
      const ci = details.identification
        ? ` (C.I. ${String(details.identification)})`
        : "";
      return `Eliminó una cuenta de usuario institucional${ci}`;
    }

    case "CHANGE_PASSWORD": {
      if (details.updated_by_admin) {
        return `Actualizó desde administración la contraseña del usuario C.I. ${String(details.identification ?? "—")}`;
      }
      if (details.via_recovery_email) {
        return "Restableció su contraseña mediante enlace temporal enviado al correo electrónico";
      }
      if (details.first_login_enforced) {
        return "Completó el cambio obligatorio de contraseña inicial a una clave segura";
      }
      return "Actualizó su contraseña de acceso institucional";
    }

    case "UPLOAD": {
      const fileName = String(
        details.file_name ?? details.original_file_name ?? "archivo"
      );
      const docType = String(details.document_type ?? "Clasificado");
      const confPct = Math.round(Number(details.confidence_score ?? 0) * 100);
      const ms = Number(details.processing_ms ?? 0);

      if (details.deliverable_type) {
        const delivLabel =
          DELIVERABLE_LABELS[String(details.deliverable_type)] ??
          String(details.deliverable_type);
        const area = details.academic_area
          ? ` • ${String(details.academic_area)}`
          : "";
        const course = details.grade_course
          ? ` • ${String(details.grade_course)}`
          : "";
        const converted = details.converted_docx_to_pdf
          ? " (convertido Word → PDF)"
          : "";
        return `Subió entregable docente (${delivLabel}${area}${course}): "${fileName}"${converted} • Confianza IA: ${confPct}%`;
      }

      return `Digitalizó y clasificó "${fileName}" como ${docType} (${confPct}% confianza IA • ${ms} ms)`;
    }

    case "SEARCH": {
      const q = String(details.query ?? "");
      const count = Number(details.results_count ?? 0);
      const ms = Number(details.latency_ms ?? 0);
      return `Ejecutó búsqueda semántica IA: "${q}" (${count} ${count === 1 ? "resultado" : "resultados"} en ${ms} ms)`;
    }

    case "DOWNLOAD": {
      if (details.module === "DESPACHO_SECRETARIA") {
        const code = String(details.dispatch_code ?? "—");
        const requester = String(details.requester_name ?? "Solicitante");
        const entity = details.requester_entity
          ? ` (${String(details.requester_entity)})`
          : "";
        const fileName = String(details.file_name ?? "documento");
        const emailInfo = details.email_sent
          ? ` • Enviado por correo a ${String(details.recipient_email ?? "destinatario")}`
          : " • Registro de entrega sin envío de correo";
        return `Despachó trámite ${code}: "${fileName}" para ${requester}${entity}${emailInfo}`;
      }
      return `Descargó de forma segura el documento "${String(details.file_name ?? "documento")}"`;
    }

    case "VIEW": {
      if (details.mode === "MODAL_PREVIEW") {
        return `Abrió la vista previa completa del documento "${String(details.file_name ?? "documento")}"`;
      }

      if (details.module === "SEGUIMIENTO_DECE") {
        const op = String(details.operation ?? "");
        const code = String(details.student_code ?? "—");
        const cat =
          DECE_CATEGORY_LABELS[String(details.category ?? "")] ??
          String(details.category ?? "Seguimiento");
        const prio =
          DECE_PRIORITY_LABELS[String(details.priority ?? "")] ??
          String(details.priority ?? "");
        const status =
          DECE_STATUS_LABELS[String(details.status ?? "")] ??
          String(details.status ?? "");

        if (op === "CREATE_CASE") {
          const stName = details.student_name
            ? ` • Estudiante: ${String(details.student_name)}`
            : "";
          const course = details.grade_course
            ? ` (${String(details.grade_course)})`
            : "";
          const notifyTag = details.notify_secretaria
            ? " • PDF oficial generado y notificado a Secretaría"
            : "";
          return `Registró ficha DECE (Exp. ${code}${stName}${course} • Motivo: ${cat}${prio ? ` • Prioridad: ${prio}` : ""})${notifyTag}`;
        }
        if (op === "REJECT_DECE_NOTIFICATION") {
          const stName = details.student_name
            ? ` de ${String(details.student_name)}`
            : "";
          const reason = details.rejection_reason
            ? ` — Motivo: "${String(details.rejection_reason)}"`
            : "";
          return `Rechazó y devolvió al docente el reporte DECE${stName} (Exp. ${code})${reason}`;
        }
        if (op === "UPDATE_CASE" || status) {
          return `Actualizó ficha de seguimiento DECE (Exp. ${code}${status ? ` • Nuevo estado: ${status}` : ""})`;
        }
        return `Consultó expediente del módulo Seguimiento Estudiantil DECE (Exp. ${code})`;
      }

      if (details.module === "COORDINACION_REVISION") {
        const title = String(details.deliverable_title ?? "entregable docente");
        const docente = details.docente_name
          ? ` de ${String(details.docente_name)}`
          : "";
        const version = details.version ? ` (v${String(details.version)})` : "";
        const status =
          REVIEW_STATUS_LABELS[String(details.status ?? "")] ??
          String(details.status ?? "Revisado");
        return `Revisó entregable "${title}"${docente}${version} — Dictamen: ${status}`;
      }

      if (details.file_name) {
        return `Consultó el documento "${String(details.file_name)}"`;
      }
      return formatReadableFallback(details);
    }

    case "VERIFY_HASH": {
      const fileName = String(details.file_name ?? "archivo");
      const prefix = details.batch_audit
        ? "Auditoría masiva SHA-256"
        : "Verificación SHA-256";
      return details.verified
        ? `${prefix}: integridad confirmada en "${fileName}"`
        : `${prefix}: alerta de discrepancia detectada en "${fileName}"`;
    }

    case "DELETE_DOCUMENT":
      if (details.module === "SEGUIMIENTO_DECE") {
        const code = String(details.student_code ?? "—");
        const stName = details.student_name
          ? ` de ${String(details.student_name)}`
          : "";
        return `Eliminó reporte DECE${stName} (Exp. ${code}) de la bandeja y repositorio`;
      }
      return `Eliminó permanentemente del repositorio: "${String(details.file_name ?? details.title ?? "documento")}"`;

    case "UPDATE_TAXONOMY": {
      const op = String(details.operation ?? "update");
      const catName = String(details.category_name ?? "—");
      const access =
        ACCESS_LABELS[String(details.access_level ?? "")] ??
        String(details.access_level ?? "");

      if (op === "VALIDATE_NLP_CLASSIFICATION") {
        const prev = String(details.previous_category ?? "Sin clasificar");
        return `Validó clasificación asistida IA: "${prev}" → "${catName}"${access ? ` (Acceso: ${access})` : ""}`;
      }
      if (op === "KNOWLEDGE_CROSS_TAG") {
        const tags = Array.isArray(details.tags_added)
          ? (details.tags_added as string[]).join(", ")
          : "";
        return `Enriqueció base de conocimiento en "${catName}"${tags ? ` (Etiquetas: ${tags})` : ""}`;
      }
      if (op === "create") {
        return `Creó la categoría documental "${catName}"${access ? ` (Acceso por defecto: ${access})` : ""}`;
      }
      if (op === "delete") {
        return `Eliminó la categoría documental "${catName}" de la taxonomía`;
      }
      return `Actualizó la categoría documental "${catName}"${access ? ` (Acceso: ${access})` : ""}`;
    }

    case "STUDENT_CREATE":
      return `Registró al estudiante "${String(details.studentName ?? "—")}" en el Año Lectivo ${String(details.academicYear ?? "—")}`;

    case "STUDENT_UPDATE":
      return `Actualizó datos de estudiante "${String(details.studentName ?? "—")}" en el padrón`;

    case "STUDENT_RETIRE": {
      const count = Number(details.retiredCount ?? 1);
      const reason = details.reason
        ? ` (Motivo: ${String(details.reason)})`
        : "";
      return `Envió ${count} estudiante(s) a la Papelera de Retirados${reason}`;
    }

    case "STUDENT_RESTORE":
      return `Recuperó ${Number(details.restoredCount ?? 1)} estudiante(s) desde la Papelera al padrón activo`;

    case "STUDENT_DELETE_PERMANENT":
      return `Eliminó definitivamente ${Number(details.deletedCount ?? 1)} registro(s) de la Papelera estudiantil`;

    case "STUDENT_BULK_IMPORT":
      return `Importó padrón estudiantil en Año Lectivo ${String(details.academicYear ?? "—")}: ${Number(details.createdCount ?? 0)} nuevos, ${Number(details.skippedExistingCount ?? 0)} omitidos`;

    case "ACADEMIC_YEAR_CREATE":
      return `Creó el Año Lectivo ${String(details.label ?? "—")} (Régimen: ${String(details.regime ?? "—")})`;

    case "ACADEMIC_YEAR_UPDATE":
      return `Actualizó configuración del Año Lectivo ${String(details.label ?? "—")}${details.isActive ? " (marcado como vigente)" : ""}`;

    case "ACADEMIC_YEAR_DELETE":
      return `Eliminó el Año Lectivo ${String(details.label ?? "—")} junto con ${Number(details.removedStudents ?? 0)} estudiante(s) asociados`;

    case "TEACHER_COURSES_ASSIGN": {
      const teacher = String(details.teacherName ?? "docente");
      const year = String(details.academicYear ?? "—");
      const count = Number(details.coursesCount ?? 0);
      const courses = Array.isArray(details.courseKeys)
        ? (details.courseKeys as string[])
            .map((k) => {
              const [g, p] = k.split("|");
              return p ? `${g} "${p}"` : g;
            })
            .join(", ")
        : "";
      return `Asignó ${count} curso(s) a ${teacher} en Año Lectivo ${year}${courses ? `: ${courses}` : ""}`;
    }

    default:
      return formatReadableFallback(details);
  }
}
