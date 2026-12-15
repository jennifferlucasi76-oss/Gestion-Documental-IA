import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FilePlus2,
  GraduationCap,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readAcademicStore, DELIVERABLE_TYPE_LABELS } from "@/lib/academic-store";
import {
  formatCourseKey,
  makeCourseKey,
  readStudentsStore,
} from "@/lib/students-store";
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

async function DocenteContent() {
  const profile = await requireRoleAccess("docente");
  const supabase = await createClient();

  const [store, studentsStore, docsRes] = await Promise.all([
    readAcademicStore(),
    readStudentsStore(),
    supabase
      .from("documents")
      .select("id, title, access_level, created_at, document_types(name)")
      .in("access_level", ["publico", "interno"])
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  const activeYear =
    studentsStore.academicYears.find((y) => y.isActive) ??
    studentsStore.academicYears[0];
  const myYearAssignment = (studentsStore.teacherAssignments ?? []).find(
    (a) => a.teacherId === profile.id && a.academicYearId === activeYear?.id
  );
  const assignedKeys = new Set(myYearAssignment?.courseKeys ?? []);
  const assignedCoursesList = Array.from(assignedKeys).map(formatCourseKey);
  const assignedStudentsCount = studentsStore.students.filter(
    (s) =>
      s.status !== "retirado" &&
      s.academicYearId === activeYear?.id &&
      assignedKeys.has(makeCourseKey(s.grade, s.parallel))
  ).length;

  const myDeliverables = store.deliverables.filter(
    (d) => d.docenteId === profile.id
  );
  const pendingReviewCount = myDeliverables.filter(
    (d) => d.status === "pendiente_revision"
  ).length;
  const approvedCount = myDeliverables.filter(
    (d) => d.status === "aprobado"
  ).length;

  const myDeceCases = store.deceCases.filter(
    (c) => c.assignedDocenteId === profile.id || c.createdById === profile.id
  );
  const activeDeceCount = myDeceCases.filter((c) => c.status !== "cerrado").length;

  const authorizedDocs = docsRes.data ?? [];
  const totalAuthorizedDocs = authorizedDocs.length;

  const quickModules = [
    {
      href: "/panel/docente/entregables",
      icon: FilePlus2,
      num: "01",
      title: "Generación de Entregables",
      subtitle: "Planificaciones, notas y actas parciales",
      description:
        "Descarga los formatos oficiales y sube tus entregables académicos con clasificación automática IA y control de versiones.",
      cta: "Gestionar entregables",
    },
    {
      href: "/panel/docente/consulta",
      icon: BookOpen,
      num: "02",
      title: "Consulta Académica Autorizada",
      subtitle: "Directrices, circulares y formatos",
      description:
        "Busca rápidamente directrices institucionales, circulares y formatos pedagógicos indexados bajo tu nivel de acceso RLS.",
      cta: "Explorar biblioteca",
    },
    {
      href: "/panel/docente/seguimiento",
      icon: HeartHandshake,
      num: "03",
      title: "Seguimiento Estudiantil",
      subtitle: "Informes específicos y reportes DECE",
      description:
        "Accede de forma restringida y auditada a fichas de seguimiento, derivaciones y reportes autorizados del DECE.",
      cta: "Abrir seguimiento DECE",
    },
  ];

  return (
    <RoleDashboardShell roleKey="docente" profile={profile} activeNav="home">
      <div className="space-y-6">
        {/* Banner de bienvenida Docente */}
        <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm sm:p-7">
          <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
          <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
                Panel Académico • {profile.fullName}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Gestión Documental y Seguimiento Docente
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-foreground/70">
                Entrega estandarizada de planificaciones y calificaciones,
                consulta inteligente de directrices institucionales y seguimiento
                estudiantil autorizado con trazabilidad de seguridad.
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

          <div className="mt-4 flex flex-wrap items-center gap-2 pl-2">
            {assignedCoursesList.length > 0 ? (
              <span className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-ue-crimson/20 bg-ue-crimson-soft/40 px-3 py-1.5 text-xs font-semibold text-ue-crimson-deep">
                <GraduationCap className="h-4 w-4 text-ue-crimson" />
                Cursos asignados ({activeYear?.label}):{" "}
                <strong>{assignedCoursesList.join(" • ")}</strong> (
                {assignedStudentsCount} estudiantes autorizados)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">
                <GraduationCap className="h-4 w-4 text-amber-600" />
                Sin cursos asignados aún en {activeYear?.label ?? "el año lectivo"} —
                solicita tu carga horaria a Secretaría o Rectorado.
              </span>
            )}
          </div>
        </section>

        {/* 4 KPIs en Vivo */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Entregables Subidos
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-ue-crimson">
              {myDeliverables.length}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              {approvedCount} aprobados por Coordinación
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              En Revisión de Área
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-amber-600">
              {pendingReviewCount}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              Pendientes de validación documental
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Documentos Autorizados
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-foreground">
              {totalAuthorizedDocs}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              Directrices, circulares y formatos vigentes
            </p>
          </div>

          <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-foreground/65">
              Seguimiento DECE Activo
            </p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight text-blue-700">
              {activeDeceCount}
            </p>
            <p className="mt-1 text-xs text-ue-gray">
              {myDeceCases.length} fichas totales asignadas
            </p>
          </div>
        </section>

        {/* Tarjetas de Acceso Directo a los 3 Módulos */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-ue-crimson">
              Módulos del Docente
            </h3>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-600/20">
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

        {/* Actividad Reciente: Últimos Entregables + Últimas Directrices */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Mis Últimos Entregables
              </h3>
              <Link
                href="/panel/docente/entregables"
                className="text-xs font-bold text-ue-crimson hover:underline"
              >
                Ver todos
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {myDeliverables.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ue-border bg-background p-5 text-center text-xs text-ue-gray">
                  Aún no has subido planificaciones ni actas parciales.
                </p>
              ) : (
                myDeliverables.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-ue-border/80 bg-background/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-foreground">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-ue-gray">
                        {DELIVERABLE_TYPE_LABELS[item.deliverableType]} •{" "}
                        {item.gradeCourse} (v{item.version})
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-ue-gold-soft px-2.5 py-0.5 text-[10px] font-bold text-[#7A5900]">
                      {item.status === "aprobado"
                        ? "Aprobado"
                        : item.status === "observado"
                          ? "Observado"
                          : "En revisión"}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Últimas Directrices y Circulares
              </h3>
              <Link
                href="/panel/docente/consulta"
                className="text-xs font-bold text-ue-crimson hover:underline"
              >
                Ir a consulta
              </Link>
            </div>
            <div className="mt-4 space-y-2.5">
              {authorizedDocs.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ue-border bg-background p-5 text-center text-xs text-ue-gray">
                  Aún no hay documentos institucionales publicados.
                </p>
              ) : (
                authorizedDocs.slice(0, 4).map((doc) => {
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
                        <p className="inline-flex items-center gap-1.5 text-[11px] text-ue-gray">
                          <Clock className="h-3 w-3" />
                          {dt?.name ?? "Documento"} •{" "}
                          {formatShortDate(doc.created_at)}
                        </p>
                      </div>
                      <a
                        href={`/api/documents/${doc.id}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 rounded-lg border border-ue-crimson/30 bg-white px-2.5 py-1 text-[11px] font-bold text-ue-crimson hover:bg-ue-crimson hover:text-white"
                      >
                        Abrir
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>
    </RoleDashboardShell>
  );
}

export default function DocentePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DocenteContent />
    </Suspense>
  );
}
