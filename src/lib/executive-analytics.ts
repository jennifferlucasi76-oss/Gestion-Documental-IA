import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAiConfigured, type ExecutiveSummaryMetricsInput } from "@/lib/ai";

export interface CategoryBreakdownItem {
  id: string;
  name: string;
  defaultAccessLevel: "publico" | "interno" | "confidencial";
  count: number;
  storageBytes: number;
  storageLabel: string;
  sharePct: number;
  avgConfidencePct: number | null;
}

export interface DepartmentBreakdownItem {
  name: string;
  count: number;
  sharePct: number;
}

export interface MonthlyTrendItem {
  monthKey: string;
  label: string;
  uploads: number;
  searches: number;
}

export interface KeywordFrequencyItem {
  keyword: string;
  count: number;
}

export interface ExecutiveAnalyticsData {
  generatedAtLabel: string;
  aiConfigured: boolean;
  totalDocuments: number;
  pdfCount: number;
  docxCount: number;
  totalStorageBytes: number;
  storageLabel: string;
  totalChunks: number;
  vectorizedDocsCount: number;
  vectorCoveragePct: number;
  avgConfidencePct: number | null;
  lowConfidenceCount: number;
  duplicateGroupsCount: number;
  duplicateDocumentsCount: number;
  totalUsers: number;
  securityAdoptionPct: number;
  totalSearches: number;
  avgSearchLatencyMs: number | null;
  avgUploadProcessingMs: number | null;
  byAccessLevel: {
    publico: number;
    interno: number;
    confidencial: number;
  };
  byCategory: CategoryBreakdownItem[];
  byDepartment: DepartmentBreakdownItem[];
  monthlyTrend: MonthlyTrendItem[];
  topKeywords: KeywordFrequencyItem[];
  recentDocuments: Array<{
    id: string;
    title: string;
    fileName: string;
    fileType: string;
    categoryName: string;
    accessLevel: string;
    department: string;
    confidencePct: number | null;
    storageLabel: string;
    createdAtLabel: string;
  }>;
}

export function formatBytesLabel(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateEc(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-EC", {
      timeZone: "America/Guayaquil",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function getLastMonthsKeys(count: number): Array<{ key: string; label: string }> {
  const now = new Date();
  const months: Array<{ key: string; label: string }> = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("es-EC", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    })
      .format(d)
      .replace(".", "");
    months.push({ key, label });
  }
  return months;
}

export async function getExecutiveAnalytics(): Promise<ExecutiveAnalyticsData> {
  const admin = createAdminClient();

  const [docsRes, typesRes, metaRes, vectorsRes, profilesRes, logsRes] =
    await Promise.all([
      admin
        .from("documents")
        .select(
          "id, title, file_name, file_type, file_size_bytes, sha256_hash, document_type_id, confidence_score, access_level, created_at"
        )
        .order("created_at", { ascending: false }),
      admin
        .from("document_types")
        .select("id, name, default_access_level")
        .order("name", { ascending: true }),
      admin
        .from("document_metadata")
        .select("document_id, origin_department, author, topic, keywords"),
      admin.from("document_vectors").select("document_id"),
      admin.from("profiles").select("id, role, must_change_password"),
      admin
        .from("audit_logs")
        .select("action, details, created_at")
        .in("action", ["SEARCH", "UPLOAD"])
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

  const docs = docsRes.data ?? [];
  const types = typesRes.data ?? [];
  const metas = metaRes.data ?? [];
  const vectors = vectorsRes.data ?? [];
  const profiles = profilesRes.data ?? [];
  const logs = logsRes.data ?? [];

  const totalDocuments = docs.length;
  const pdfCount = docs.filter((d) => d.file_type === "pdf").length;
  const docxCount = docs.filter((d) => d.file_type === "docx").length;
  const totalStorageBytes = docs.reduce(
    (acc, d) => acc + (Number(d.file_size_bytes) || 0),
    0
  );

  // Vectores
  const totalChunks = vectors.length;
  const vectorizedDocIds = new Set(vectors.map((v) => v.document_id));
  const vectorizedDocsCount = docs.filter((d) => vectorizedDocIds.has(d.id)).length;
  const vectorCoveragePct =
    totalDocuments > 0
      ? Math.round((vectorizedDocsCount / totalDocuments) * 100)
      : 100;

  // Confianza IA
  const confidenceValues = docs
    .map((d) => d.confidence_score)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgConfidencePct =
    confidenceValues.length > 0
      ? Math.round(
          (confidenceValues.reduce((a, b) => a + b, 0) /
            confidenceValues.length) *
            100
        )
      : null;
  const lowConfidenceCount = confidenceValues.filter((v) => v < 0.7).length;

  // Duplicidad por hash SHA-256
  const hashCounts = new Map<string, number>();
  for (const d of docs) {
    if (d.sha256_hash) {
      hashCounts.set(d.sha256_hash, (hashCounts.get(d.sha256_hash) ?? 0) + 1);
    }
  }
  let duplicateGroupsCount = 0;
  let duplicateDocumentsCount = 0;
  for (const count of hashCounts.values()) {
    if (count > 1) {
      duplicateGroupsCount++;
      duplicateDocumentsCount += count - 1;
    }
  }

  // Usuarios
  const totalUsers = profiles.length;
  const updatedPasswords = profiles.filter((p) => !p.must_change_password).length;
  const securityAdoptionPct =
    totalUsers > 0 ? Math.round((updatedPasswords / totalUsers) * 100) : 100;

  // Niveles de acceso
  const byAccessLevel = {
    publico: docs.filter((d) => d.access_level === "publico").length,
    interno: docs.filter((d) => d.access_level === "interno").length,
    confidencial: docs.filter((d) => d.access_level === "confidencial").length,
  };

  // Por categoría
  const typeNameById = new Map(types.map((t) => [t.id, t.name]));
  const byCategory: CategoryBreakdownItem[] = types.map((t) => {
    const catDocs = docs.filter((d) => d.document_type_id === t.id);
    const catBytes = catDocs.reduce(
      (acc, d) => acc + (Number(d.file_size_bytes) || 0),
      0
    );
    const catConfs = catDocs
      .map((d) => d.confidence_score)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    return {
      id: t.id,
      name: t.name,
      defaultAccessLevel: t.default_access_level as
        | "publico"
        | "interno"
        | "confidencial",
      count: catDocs.length,
      storageBytes: catBytes,
      storageLabel: formatBytesLabel(catBytes),
      sharePct:
        totalDocuments > 0
          ? Math.round((catDocs.length / totalDocuments) * 100)
          : 0,
      avgConfidencePct:
        catConfs.length > 0
          ? Math.round(
              (catConfs.reduce((a, b) => a + b, 0) / catConfs.length) * 100
            )
          : null,
    };
  });

  // Metadatos: dependencias y palabras clave
  const metaByDocId = new Map(metas.map((m) => [m.document_id, m]));
  const deptCounts = new Map<string, number>();
  const keywordCounts = new Map<string, number>();

  for (const d of docs) {
    const meta = metaByDocId.get(d.id);
    const dept = meta?.origin_department?.trim() || "Sin dependencia detectada";
    deptCounts.set(dept, (deptCounts.get(dept) ?? 0) + 1);

    if (Array.isArray(meta?.keywords)) {
      for (const rawKw of meta.keywords) {
        const kw = String(rawKw).trim().toLowerCase();
        if (kw.length >= 3) {
          keywordCounts.set(kw, (keywordCounts.get(kw) ?? 0) + 1);
        }
      }
    }
  }

  const byDepartment: DepartmentBreakdownItem[] = Array.from(deptCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({
      name,
      count,
      sharePct:
        totalDocuments > 0 ? Math.round((count / totalDocuments) * 100) : 0,
    }));

  const topKeywords: KeywordFrequencyItem[] = Array.from(keywordCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([keyword, count]) => ({ keyword, count }));

  // Tendencia últimos 6 meses y latencias reales
  const months = getLastMonthsKeys(6);
  const uploadsByMonth = new Map<string, number>();
  const searchesByMonth = new Map<string, number>();

  for (const d of docs) {
    const key = d.created_at?.slice(0, 7);
    if (key) uploadsByMonth.set(key, (uploadsByMonth.get(key) ?? 0) + 1);
  }

  const searchLatencies: number[] = [];
  const uploadLatencies: number[] = [];
  let totalSearches = 0;

  for (const log of logs) {
    const details = (log.details as Record<string, unknown> | null) ?? {};
    if (log.action === "SEARCH") {
      totalSearches++;
      const key = log.created_at?.slice(0, 7);
      if (key) searchesByMonth.set(key, (searchesByMonth.get(key) ?? 0) + 1);
      const lat = Number(details.latency_ms);
      if (Number.isFinite(lat) && lat > 0) searchLatencies.push(lat);
    } else if (log.action === "UPLOAD") {
      const lat = Number(details.processing_ms);
      if (Number.isFinite(lat) && lat > 0) uploadLatencies.push(lat);
    }
  }

  const avgSearchLatencyMs =
    searchLatencies.length > 0
      ? Math.round(
          searchLatencies.reduce((a, b) => a + b, 0) / searchLatencies.length
        )
      : null;

  const avgUploadProcessingMs =
    uploadLatencies.length > 0
      ? Math.round(
          uploadLatencies.reduce((a, b) => a + b, 0) / uploadLatencies.length
        )
      : null;

  const monthlyTrend: MonthlyTrendItem[] = months.map((m) => ({
    monthKey: m.key,
    label: m.label,
    uploads: uploadsByMonth.get(m.key) ?? 0,
    searches: searchesByMonth.get(m.key) ?? 0,
  }));

  const recentDocuments = docs.slice(0, 10).map((d) => {
    const meta = metaByDocId.get(d.id);
    return {
      id: d.id,
      title: d.title,
      fileName: d.file_name,
      fileType: d.file_type.toUpperCase(),
      categoryName: d.document_type_id
        ? (typeNameById.get(d.document_type_id) ?? "Sin clasificar")
        : "Sin clasificar",
      accessLevel: d.access_level,
      department: meta?.origin_department?.trim() || "—",
      confidencePct:
        typeof d.confidence_score === "number"
          ? Math.round(d.confidence_score * 100)
          : null,
      storageLabel: formatBytesLabel(Number(d.file_size_bytes) || 0),
      createdAtLabel: formatDateEc(d.created_at),
    };
  });

  return {
    generatedAtLabel: formatDateEc(new Date().toISOString()),
    aiConfigured: isAiConfigured(),
    totalDocuments,
    pdfCount,
    docxCount,
    totalStorageBytes,
    storageLabel: formatBytesLabel(totalStorageBytes),
    totalChunks,
    vectorizedDocsCount,
    vectorCoveragePct,
    avgConfidencePct,
    lowConfidenceCount,
    duplicateGroupsCount,
    duplicateDocumentsCount,
    totalUsers,
    securityAdoptionPct,
    totalSearches,
    avgSearchLatencyMs,
    avgUploadProcessingMs,
    byAccessLevel,
    byCategory,
    byDepartment,
    monthlyTrend,
    topKeywords,
    recentDocuments,
  };
}

export function toAiSummaryInput(
  analytics: ExecutiveAnalyticsData
): ExecutiveSummaryMetricsInput {
  return {
    totalDocuments: analytics.totalDocuments,
    totalStorageBytes: analytics.totalStorageBytes,
    pdfCount: analytics.pdfCount,
    docxCount: analytics.docxCount,
    avgConfidencePct: analytics.avgConfidencePct,
    lowConfidenceCount: analytics.lowConfidenceCount,
    vectorCoveragePct: analytics.vectorCoveragePct,
    totalChunks: analytics.totalChunks,
    duplicateGroupsCount: analytics.duplicateGroupsCount,
    totalUsers: analytics.totalUsers,
    securityAdoptionPct: analytics.securityAdoptionPct,
    totalSearches: analytics.totalSearches,
    avgSearchLatencyMs: analytics.avgSearchLatencyMs,
    byCategory: analytics.byCategory.map((c) => ({
      name: c.name,
      count: c.count,
      avgConfidencePct: c.avgConfidencePct,
    })),
    byDepartment: analytics.byDepartment.map((d) => ({
      name: d.name,
      count: d.count,
    })),
    byAccessLevel: analytics.byAccessLevel,
    topKeywords: analytics.topKeywords,
  };
}
