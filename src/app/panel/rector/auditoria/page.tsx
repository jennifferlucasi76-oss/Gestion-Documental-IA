import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  AuditComplianceWorkspace,
  type AuditLogRow,
} from "@/components/AuditComplianceWorkspace";
import {
  formatAuditDetail,
  resolveAuditEventMeta,
} from "@/lib/audit-format";

const ROLE_LABELS: Record<string, string> = {
  rector: "Rector / Directivo",
  secretaria: "Personal Administrativo",
  coordinador: "Coordinador de Área",
  docente: "Docente",
};

function formatDateTime(iso: string): string {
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

async function AuditoriaContent() {
  const profile = await requireRoleAccess("rector");
  const supabase = await createClient();

  const [logsRes, profilesRes, docsCountRes] = await Promise.all([
    supabase
      .from("audit_logs")
      .select("id, user_id, action, details, created_at")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("profiles")
      .select("id, full_name, identification, role, must_change_password"),
    supabase.from("documents").select("id", { count: "exact", head: true }),
  ]);

  const profiles = profilesRes.data ?? [];
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const totalUsers = profiles.length;
  const updatedPasswords = profiles.filter((p) => !p.must_change_password).length;
  const securityAdoptionPct =
    totalUsers > 0 ? Math.round((updatedPasswords / totalUsers) * 100) : 100;

  const logs = logsRes.data ?? [];
  const verifiedEventsCount = logs.filter((l) => l.action === "VERIFY_HASH").length;

  const initialLogs: AuditLogRow[] = logs.map((log) => {
    const actor = log.user_id ? profileMap.get(log.user_id) : undefined;
    const rawDetails = (log.details as Record<string, unknown> | null) ?? null;
    const eventMeta = resolveAuditEventMeta(log.action, rawDetails);
    return {
      id: log.id,
      action: eventMeta.code,
      actionLabel: eventMeta.label,
      actionBadgeClass: eventMeta.badgeClass,
      actorName: actor?.full_name ?? "Sistema",
      actorId: actor?.identification ?? "—",
      actorRole: actor?.role ? (ROLE_LABELS[actor.role] ?? actor.role) : "—",
      detail: formatAuditDetail(log.action, rawDetails),
      createdAtIso: log.created_at,
      createdAtLabel: formatDateTime(log.created_at),
    };
  });

  return (
    <RoleDashboardShell
      roleKey="rector"
      profile={profile}
      activeNav="auditoria"
      pageTitle="Cumplimiento y Auditoría"
    >
      <AuditComplianceWorkspace
        totalEvents={logs.length}
        totalDocuments={docsCountRes.count ?? 0}
        verifiedEventsCount={verifiedEventsCount}
        securityAdoptionPct={securityAdoptionPct}
        updatedPasswords={updatedPasswords}
        totalUsers={totalUsers}
        initialLogs={initialLogs}
      />
    </RoleDashboardShell>
  );
}

export default function CumplimientoAuditoriaPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AuditoriaContent />
    </Suspense>
  );
}
