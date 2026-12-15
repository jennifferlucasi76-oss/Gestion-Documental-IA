const SPANISH_STOPWORDS = new Set([
  "de", "la", "el", "en", "y", "a", "los", "las", "del", "se", "por", "para",
  "con", "un", "una", "unos", "unas", "al", "lo", "su", "sus", "que", "es",
  "son", "como", "sobre", "ante", "entre", "sin", "hacia", "desde", "hasta",
  "mas", "muy", "este", "esta", "estos", "estas", "ese", "esa", "todo", "toda",
  "todos", "todas", "pero", "si", "no", "ya", "o", "u", "mi", "tu", "nos",
  "les", "fue", "ser", "han", "hay", "puede", "pueden", "debe", "deben",
]);

/**
 * Grupos de sinónimos académicos/institucionales frecuentes en unidades educativas
 * para que el resaltado acompañe la búsqueda semántica aunque el usuario use sinónimos.
 */
const SEMANTIC_SYNONYM_GROUPS: string[][] = [
  ["examen", "examenes", "evaluacion", "evaluaciones", "prueba", "supletorio", "supletorios", "calificacion", "calificaciones", "recalendarizacion"],
  ["enfermedad", "medico", "medica", "reposo", "viral", "salud", "calamidad", "iess", "hospital", "clinico"],
  ["permiso", "autorizacion", "autorizar", "justificado", "licencia", "solicito", "solicitud"],
  ["contrasena", "contrasenas", "clave", "claves", "credencial", "credenciales", "seguridad", "acceso", "confidencial", "confidenciales"],
  ["charla", "conferencia", "taller", "escuela", "padres", "representantes", "auditorio", "ciberacoso", "crianza"],
  ["conflicto", "conflictos", "mediacion", "convivencia", "violencia", "disciplinario", "disciplinarios", "comite"],
  ["beca", "becas", "exoneracion", "merito", "pension", "pensiones", "socioeconomica"],
  ["matricula", "matriculado", "matriculada", "inscripcion", "certificado", "promocion"],
  ["alumno", "alumnos", "estudiante", "estudiantes", "estudiantil", "representado"],
  ["profesor", "profesores", "docente", "docentes", "planificacion", "planificaciones", "microcurricular"],
  ["acta", "actas", "junta", "consejo", "sesion", "resolucion", "acuerdo", "acuerdos"],
  ["salida", "excursion", "pedagogica", "transporte", "parque"],
  ["lluvia", "lluvias", "invernal", "riesgo", "riesgos", "evacuacion", "simulacro"],
  ["laboratorio", "computo", "informatica", "equipos", "inventario", "microscopios", "reactivos"],
];

function stripAccents(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Obtiene los términos significativos de la consulta + sinónimos semánticos relacionados.
 */
export function buildHighlightTerms(query: string): string[] {
  const cleaned = stripAccents(query)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !SPANISH_STOPWORDS.has(w));

  const expanded = new Set<string>(cleaned);

  for (const token of cleaned) {
    // Agregar raíz aproximada para plurales/verbos
    if (token.length >= 6) {
      expanded.add(token.slice(0, token.length - 1));
    }
    for (const group of SEMANTIC_SYNONYM_GROUPS) {
      if (
        group.some(
          (g) => g === token || (token.length >= 5 && g.startsWith(token.slice(0, 5)))
        )
      ) {
        for (const syn of group) {
          expanded.add(syn);
        }
      }
    }
  }

  // Ordenar de más largo a más corto para priorizar coincidencias completas
  return Array.from(expanded).sort((a, b) => b.length - a.length);
}

/**
 * Extrae la ventana de texto más relevante respecto a la consulta del usuario,
 * evitando mostrar solo el membrete inicial repetitivo del documento.
 */
export function extractBestExcerpt(
  text: string,
  query: string,
  maxLength = 420
): { excerpt: string; hasLeadingEllipsis: boolean; hasTrailingEllipsis: boolean } {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) {
    return {
      excerpt: compact,
      hasLeadingEllipsis: false,
      hasTrailingEllipsis: false,
    };
  }

  const terms = buildHighlightTerms(query);
  if (terms.length === 0) {
    return {
      excerpt: compact.slice(0, maxLength),
      hasLeadingEllipsis: false,
      hasTrailingEllipsis: true,
    };
  }

  const normText = stripAccents(compact);

  // Dividir en oraciones/segmentos con sus índices
  const segments: Array<{ start: number; end: number; score: number }> = [];
  const sentenceRegex = /[^.!?\n]+[.!?\n]*/g;
  let match: RegExpExecArray | null;

  while ((match = sentenceRegex.exec(compact)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const segNorm = normText.slice(start, end);

    let score = 0;
    for (const term of terms) {
      if (segNorm.includes(term)) {
        score += term.length >= 6 ? 3 : 2;
      }
    }

    // Penalizar membrete genérico superior para ir directo al contenido sustantivo
    if (
      segNorm.includes("sociedad de beneficencia") ||
      segNorm.includes("dios es amor")
    ) {
      score -= 4;
    }

    segments.push({ start, end, score });
  }

  let bestIdx = 0;
  let bestScore = -999;
  for (let i = 0; i < segments.length; i++) {
    // Evaluar ventana de 2 oraciones contiguas
    const combined =
      segments[i].score + (segments[i + 1]?.score ?? 0) * 0.6;
    if (combined > bestScore) {
      bestScore = combined;
      bestIdx = i;
    }
  }

  if (bestScore <= 0) {
    return {
      excerpt: compact.slice(0, maxLength),
      hasLeadingEllipsis: false,
      hasTrailingEllipsis: true,
    };
  }

  let windowStart = segments[bestIdx].start;
  let windowEnd = Math.min(compact.length, windowStart + maxLength);

  // Si sobra espacio al final, extender un poco hacia atrás para contexto
  if (windowEnd - windowStart < maxLength && windowStart > 0) {
    windowStart = Math.max(0, windowEnd - maxLength);
  }

  // Ajustar a límites de palabra limpia
  if (windowStart > 0) {
    const nextSpace = compact.indexOf(" ", windowStart);
    if (nextSpace > 0 && nextSpace - windowStart < 25) {
      windowStart = nextSpace + 1;
    }
  }
  if (windowEnd < compact.length) {
    const prevSpace = compact.lastIndexOf(" ", windowEnd);
    if (prevSpace > windowStart + 60) {
      windowEnd = prevSpace;
    }
  }

  return {
    excerpt: compact.slice(windowStart, windowEnd).trim(),
    hasLeadingEllipsis: windowStart > 0,
    hasTrailingEllipsis: windowEnd < compact.length,
  };
}

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

/**
 * Divide un texto plano en segmentos normales y resaltados sin sensibilidad a tildes ni mayúsculas.
 */
export function splitTextWithHighlights(
  text: string,
  query: string
): HighlightSegment[] {
  if (!text) return [];
  const terms = buildHighlightTerms(query);
  if (terms.length === 0) {
    return [{ text, highlight: false }];
  }

  // Construir mapa índice normalizado -> índice original
  const normChars: string[] = [];
  const origIndices: number[] = [];

  for (let i = 0; i < text.length; i++) {
    const decomposed = text[i]
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    for (let j = 0; j < decomposed.length; j++) {
      normChars.push(decomposed[j]);
      origIndices.push(i);
    }
  }
  const normText = normChars.join("");

  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    if (term.length < 3) continue;
    let from = 0;
    while (from < normText.length) {
      const idx = normText.indexOf(term, from);
      if (idx === -1) break;
      const before = idx > 0 ? normText[idx - 1] : " ";
      const after =
        idx + term.length < normText.length
          ? normText[idx + term.length]
          : " ";
      // Coincidir al inicio de palabra para evitar resaltar letras sueltas dentro de palabras irrelevantes
      const startsClean = !/[a-z0-9]/.test(before);
      const endsReasonable = !/[a-z0-9]/.test(after) || term.length >= 5;
      if (startsClean && endsReasonable) {
        const origStart = origIndices[idx];
        const origEnd = origIndices[idx + term.length - 1] + 1;
        ranges.push([origStart, origEnd]);
      }
      from = idx + term.length;
    }
  }

  if (ranges.length === 0) {
    return [{ text, highlight: false }];
  }

  // Fusionar rangos solapados
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const last = merged[merged.length - 1];
    if (ranges[i][0] <= last[1]) {
      last[1] = Math.max(last[1], ranges[i][1]);
    } else {
      merged.push(ranges[i]);
    }
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), highlight: false });
    }
    segments.push({ text: text.slice(start, end), highlight: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), highlight: false });
  }
  return segments;
}

/**
 * Aplica etiquetas <mark> solo sobre nodos de texto dentro de HTML convertido por Mammoth (.docx).
 */
export function highlightDocxHtml(
  html: string,
  query: string
): { html: string; matchCount: number } {
  if (!query.trim()) {
    return { html, matchCount: 0 };
  }

  let matchCount = 0;
  // Dividir por etiquetas HTML para jamás tocar atributos ni nombres de tags
  const parts = html.split(/(<[^>]+>)/g);
  const result = parts
    .map((part) => {
      if (!part || part.startsWith("<")) return part;
      const segs = splitTextWithHighlights(part, query);
      return segs
        .map((s) => {
          if (!s.highlight) return s.text;
          matchCount++;
          return `<mark class="rounded bg-[#FEF08A] px-0.5 font-semibold text-[#594300] ring-1 ring-[#F8D000]/70">${s.text}</mark>`;
        })
        .join("");
    })
    .join("");

  return { html: result, matchCount };
}
