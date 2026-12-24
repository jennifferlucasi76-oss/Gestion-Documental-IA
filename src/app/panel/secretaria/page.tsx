import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readAcademicStore } from "@/lib/academic-store";
import { readSecretariaStore } from "@/lib/secretaria-store";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-EC", {
      timeZone: "America/Guayaquil",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

async function SecretariaContent() {
  const profile = await requireRoleAccess("secretaria");
  const supabase = await createClient();

  const [store, academicStore, docsRes] = await Promise.all([
    readSecretariaStore(),
    readAcademicStore(),
    supabase
      .from("documents")
      .select("id, title, access_level, confidence_score, created_at, document_types(name)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const pendingDeceReports = academicStore.deceCases.filter(
    (c) => c.notifySecretaria && c.secretariaDispatchStatus === "pendiente"
  );

  const docs = docsRes.data ?? [];
  const totalDocs = docs.length;
  const confidentialCount = docs.filter(
    (d) => d.access_level === "confidencial"
  ).length;
  const pendingValidationList = docs.filter((d) => !store.validations[d.id]);
  const validatedCount = totalDocs - pendingValidationList.length;
  const dispatches = store.dispatches;

  const quickModules = [
    {
      href: "/panel/secretaria/ingesta",
      icon: Upload,
      num: "01",
      title: "Ingreso y Digitalización de Activos",
      subtitle: "Carga múltiple al repositorio privado",
      description:
        "Digitaliza uno o varios archivos simultáneamente (PDFs, oficios, actas, matrículas) con SHA-256, PLN y vectores 768D.",
      cta: "Digitalizar activos",
    },
    {
      href: "/panel/secretaria/clasificacion",
      icon: Sparkles,
      num: "02",
      title: "Clasificación Asistida por IA",
      subtitle: "Supervisión y validación NLP",
      description:
        "Supervisa, corrige y aprueba categorías, niveles de acceso y metadatos extraídos automáticamente por el modelo IA.",
      cta: "Supervisar clasificación",
    },
    {
      href: "/panel/secretaria/despacho",
      icon: Search,
      num: "03",
      title: "Bandeja y Despacho",
      subtitle: "Reportes docentes y entregas oficiales",
      description:
        "Atiende la bandeja de reportes docentes (DECE), notifica a representantes con sello SHA-256 y registra despachos trazables.",
      cta: "Ir a bandeja y despacho",
    },
  ];

  return (
    <RoleDashboardShell roleKey="secretaria" profile={profile} activeNav="home">
      <div className="space-y-6">
        {/* Banner Secretaría */}
        <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm sm:p-7">
          <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
          <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
                Secretaría General • {profile.fullName}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Gestión de Archivo, Digitalización y Despacho
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-foreground/70">
                Operación integral del repositorio documental: carga masiva de
                activos, validación asistida de metadatos NLP y atención rápida
                de requerimientos internos y externos.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/20 bg-emerald-50/75 px-3 py-2 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                RLS: Acceso Completo
              </span>
            </div>
          </div>
        </section>

        {/* Alerta de Notificaciones de Reportes Docentes (DECE) Pendientes */}
        {pendingDeceReports.length > 0 && (
          <section className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-ue-crimson/30 bg-gradient-to-r from-[#FFF4F5] to-[#FFFDF4] p-4 shadow-xs sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold">
                <Bell className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-ue-crimson-deep">
                  Tienes {pendingDeceReports.length} reporte(s) estudiantil(es)
                  DECE enviado(s) por docentes pendiente(s) de despacho
                </p>
                <p className="mt-0.5 text-xs text-foreground/75">
                  {pendingDeceReports
                    .slice(0, 2)
                    .map(
                      (r) =>
                        `${r.assignedDocenteName} → ${r.studentName} (${r.gradeCourse})`
                    )
                    .join("  •  ")}
                  {pendingDeceReports.length > 2
                    ? ` y ${pendingDeceReports.length - 2} más`
                    : ""}
                </p>
              </div>
            </div>
            <Link
              href="/panel/secretaria/despacho"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-ue-crimson-dark"
            >
              Revisar y Enviar al Representante
              <ArrowUpRight className="h-3.5 w-3.5 text-ue-gold" />
            </Link>
          </section>
        )}

        {/* 4 KPIs en Vivo */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Activos Digitalizados
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-ue-crimson">
              {totalDocs}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              {confidentialCount} confidenciales bajo protección RLS
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Pendientes de Validar NLP
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-amber-600">
              {pendingValidationList.length}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              {validatedCount} ya validados por Secretaría
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Despachos Atendidos
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-blue-700">
              {dispatches.length}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              Solicitudes internas y externas trazadas
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Integridad SHA-256
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-emerald-700">
              100%
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              Huella criptográfica y antiduplicidad activa
            </p>
          </div>
        </section>

        {/* Tarjetas de los 3 Módulos Activos */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-ue-crimson">
              Módulos de Secretaría / Personal Administrativo
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/20 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Todos los módulos activos
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {quickModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <article
                  key={mod.href}
                  className="flex flex-col justify-between rounded-2xl border border-ue-border bg-white p-6 shadow-sm transition hover:border-ue-crimson/40 hover:shadow-md hover:shadow-ue-crimson/5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold shadow-sm">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-bold text-ue-gray/70">
                        {mod.num}
                      </span>
                    </div>
                    <h4 className="mt-4 text-base font-bold text-foreground">
                      {mod.title}
                    </h4>
                    <p className="mt-0.5 text-xs font-semibold text-ue-crimson">
                      {mod.subtitle}
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-foreground/70">
                      {mod.description}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-ue-border/70 pt-4">
                    <Link
                      href={mod.href}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-ue-crimson px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark"
                    >
                      {mod.cta}
                      <ArrowUpRight className="h-3.5 w-3.5 text-ue-gold" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Colas Rápidas: Pendientes NLP + Últimos Despachos */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Pendientes de Supervisión NLP
              </h3>
              <Link
                href="/panel/secretaria/clasificacion"
                className="text-xs font-bold text-ue-crimson hover:underline"
              >
                Validar todos
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {pendingValidationList.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ue-border bg-background p-5 text-center text-xs text-ue-gray">
                  Todos los documentos actuales ya fueron supervisados y
                  validados.
                </p>
              ) : (
                pendingValidationList.slice(0, 4).map((doc) => {
                  const dt = Array.isArray(doc.document_types)
                    ? doc.document_types[0]
                    : doc.document_types;
                  return (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-ue-border/80 bg-background/60 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-foreground">
                          {doc.title}
                        </p>
                        <p className="text-[11px] text-ue-gray">
                          IA: {dt?.name ?? "Sin clasificar"}
                          {typeof doc.confidence_score === "number"
                            ? ` (${Math.round(doc.confidence_score * 100)}%)`
                            : ""}
                        </p>
                      </div>
                      <Link
                        href="/panel/secretaria/clasificacion"
                        className="shrink-0 rounded-lg bg-ue-crimson px-2.5 py-1 text-[11px] font-bold text-white hover:bg-ue-crimson-dark"
                      >
                        Revisar
                      </Link>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Últimos Despachos Documentales
              </h3>
              <Link
                href="/panel/secretaria/despacho"
                className="text-xs font-bold text-ue-crimson hover:underline"
              >
                Ver despachos
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {dispatches.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ue-border bg-background p-5 text-center text-xs text-ue-gray">
                  Aún no se han registrado despachos ante solicitudes internas o
                  externas.
                </p>
              ) : (
                dispatches.slice(0, 4).map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-ue-border/80 bg-background/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-ue-crimson">
                        {d.code}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-ue-gray">
                        <Clock className="h-3 w-3" />
                        {formatShortDate(d.dispatchedAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-semibold text-foreground">
                      {d.documentTitle}
                    </p>
                    <p className="text-[11px] text-ue-gray">
                      {d.requesterName} • {d.requesterEntity}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </RoleDashboardShell>
  );
}

export default function SecretariaPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <SecretariaContent />
    </Suspense>
  );
}
