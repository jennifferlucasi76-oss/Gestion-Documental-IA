"use client";

import { useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

export function ResponsivePanelLayout({
  sidebar,
  headerTitle,
  headerBadge,
  headerActions,
  children,
}: {
  sidebar: ReactNode;
  headerTitle: string;
  headerBadge: string;
  headerActions: ReactNode;
  children: ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      {/* Barra lateral fija en laptops, tablets y escritorio (>= 768px) */}
      <aside className="hidden shrink-0 flex-col border-r border-ue-border bg-white md:sticky md:top-0 md:flex md:h-screen md:w-64 lg:w-72">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {sidebar}
        </div>
      </aside>

      {/* Menú lateral desplegable (Drawer) para celulares y ventanas muy angostas (< 768px) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú"
              className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-lg border border-ue-border bg-white text-foreground/70 shadow-xs transition hover:bg-ue-crimson-soft hover:text-ue-crimson"
            >
              <X className="h-4 w-4" />
            </button>
            <div
              className="flex min-h-0 flex-1 flex-col overflow-y-auto"
              onClick={(e) => {
                const target = e.target as HTMLElement;
                if (target.closest("a")) {
                  setMobileMenuOpen(false);
                }
              }}
            >
              {sidebar}
            </div>
          </aside>
        </div>
      )}

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Encabezado superior carmesí + línea dorada */}
        <header className="sticky top-0 z-20 border-b border-ue-crimson-deep bg-ue-crimson text-white shadow-sm">
          <div className="h-1 w-full bg-ue-gold" />
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú principal"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white transition hover:bg-white/20 md:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-ue-gold px-2.5 py-0.5 text-[11px] font-bold text-ue-crimson-deep">
                    {headerBadge}
                  </span>
                </div>
                <h1 className="mt-1 truncate text-base font-bold tracking-tight sm:text-xl">
                  {headerTitle}
                </h1>
              </div>
            </div>

            <div className="shrink-0">{headerActions}</div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
