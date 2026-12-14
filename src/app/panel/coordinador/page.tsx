import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { requireRoleAccess } from "@/lib/auth";
import {
  DELIVERABLE_TYPE_LABELS,
  readAcademicStore,
} from "@/lib/academic-store";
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

async function CoordinadorContent() {
  const profile = await requireRoleAccess("coordinador");
  const store = await readAcademicStore();

  const deliverables = store.deliverables;
  const pendingList = deliverables.filter(
    (d) => d.status === "pendiente_revision"
  );
  const approvedCount = deliverables.filter(
    (d) => d.status === "aprobado"
  ).length;
  const areasCount = new Set(deliverables.map((d) => d.academicArea)).size;
  const enrichments = store.knowledgeEnrichments ?? [];
  const totalCrossTags = enrichments.reduce(
    (acc, e) => acc + e.addedTags.length,
    0
  );

  const quickModules = [
    {
      href: "/panel/coordinador/revision",
      icon: ClipboardCheck,
      num: "01",
      title: "Revisión y Aprobación Documental",
      subtitle: "Validación y control de versiones",
      description:
        "Valida planificaciones, registros de calificaciones y actas parciales docentes con verificación SHA-256 e historial de versiones.",
      cta: "Revisar entregables",
    },
    {
      href: "/panel/coordinador/consolidados",
      icon: Layers,
      num: "02",
      title: "Generación de Consolidados",
      subtitle: "Auditorías internas y Juntas de Área",
      description:
        "Recupera la producción documental departamental, genera actas consolidadas con OpenAI y exporta reportes en Excel.",
      cta: "Abrir consolidados",
    },
    {
      href: "/panel/coordinador/conocimiento",
      icon: Brain,
      num: "03",
      title: "Alimentación de la Base de Conocimiento",
      subtitle: "Clasificación cruzada para IA",
      description:
        "Enriquece documentos pedagógicos con etiquetas cruzadas e inyecta nuevos vectores 768D en pgvector para mayor precisión IA.",
      cta: "Alimentar base IA",
    },
  ];

  return (
    <RoleDashboardShell roleKey="coordinador" profile={profile} activeNav="home">
      <div className="space-y-6">
        {/* Banner principal Coordinador */}
        <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm sm:p-7">
          <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
          <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
                Coordinación de Área • {profile.fullName}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Validación Académica y Articulación Documental
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-foreground/70">
                Supervisa entregas docentes, genera consolidados departamentales
                para Juntas de Área y entrena la recuperación semántica con
                clasificación cruzada.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/20 bg-emerald-50/75 px-3 py-2 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                RLS: Público e Interno
              </span>
              <Link
                href="/panel/busqueda"
                className="inline-flex items-center gap-1.5 rounded-xl bg-ue-crimson px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark"
              >
                <Sparkles className="h-3.5 w-3.5 text-ue-gold" />
                Búsqueda Semántica IA
              </Link>
            </div>
          </div>
        </section>

        {/* 4 KPIs en Vivo */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Por Revisar
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-amber-600">
              {pendingList.length}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              Planificaciones y reportes docentes pendientes
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Documentos Aprobados
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-emerald-700">
              {approvedCount}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              De {deliverables.length} entregables con control de versiones
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Áreas con Producción
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-ue-crimson">
              {areasCount}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              Listas para consolidado de Junta de Área
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Etiquetas Cruzadas IA
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-blue-700">
              {totalCrossTags}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              En {enrichments.length} aportes a la base de conocimiento
            </p>
          </div>
        </section>

        {/* Tarjetas de los 3 Módulos Activos */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-ue-crimson">
              Módulos de Coordinación de Área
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

        {/* Cola rápida de Pendientes + Últimos Enriquecimientos */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Entregables Pendientes de Aprobación
              </h3>
              <Link
                href="/panel/coordinador/revision"
                className="text-xs font-bold text-ue-crimson hover:underline"
              >
                Ir a revisión
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {pendingList.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ue-border bg-background p-5 text-center text-xs text-ue-gray">
                  No hay entregas docentes pendientes por validar en este
                  momento.
                </p>
              ) : (
                pendingList.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-ue-border/80 bg-background/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-foreground">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-ue-gray">
                        {item.docenteName} •{" "}
                        {DELIVERABLE_TYPE_LABELS[item.deliverableType]} (v
                        {item.version})
                      </p>
                    </div>
                    <Link
                      href="/panel/coordinador/revision"
                      className="shrink-0 rounded-lg bg-ue-crimson px-2.5 py-1 text-[11px] font-bold text-white hover:bg-ue-crimson-dark"
                    >
                      Validar
                    </Link>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Últimos Aportes a la Base de Conocimiento
              </h3>
              <Link
                href="/panel/coordinador/conocimiento"
                className="text-xs font-bold text-ue-crimson hover:underline"
              >
                Enriquecer IA
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {enrichments.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ue-border bg-background p-5 text-center text-xs text-ue-gray">
                  Aún no has agregado etiquetas cruzadas a documentos del área.
                </p>
              ) : (
                enrichments.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-ue-border/80 bg-background/60 px-3.5 py-2.5 text-xs"
                  >
                    <p className="truncate font-bold text-foreground">
                      {item.documentTitle}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] text-ue-gray">
                      <Clock className="h-3 w-3" />
                      {item.academicArea} • +{item.addedTags.length} etiquetas •{" "}
                      {formatShortDate(item.enrichedAt)}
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

export default function CoordinadorPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <CoordinadorContent />
    </Suspense>
  );
}
