"use client";

import { useTheme } from "@/components/theme/ThemeProvider";
import { KrButton } from "@/components/ui/KrButton";

export function AppHeader(props: { title?: string; onOpenFilters: () => void }) {
  const { theme, toggle } = useTheme();

  return (
    <div className="sticky top-0 z-50 border-b border-[var(--border)] backdrop-blur-[10px] bg-[linear-gradient(to_bottom,var(--panel),rgba(0,0,0,0))]">
      <div className="flex items-center justify-between px-[12px] py-[10px] max-w-[1200px] mx-auto">
        <div className="font-semibold tracking-[-0.2px] text-[15px] text-[var(--text)]">
          {props.title ?? "Calendário"}
        </div>

        <div className="flex gap-[8px]">
          <KrButton size="sm" onClick={props.onOpenFilters}>
            Filtros
          </KrButton>

          <KrButton variant="primary" size="sm" onClick={toggle} aria-label="Alternar tema">
            <span className="text-[12px] opacity-90 leading-none" aria-hidden>
              {theme === "dark" ? "☀︎" : "☾"}
            </span>
            <span className="max-[480px]:hidden">{theme === "dark" ? "Light" : "Dark"}</span>
          </KrButton>
        </div>
      </div>
    </div>
  );
}
