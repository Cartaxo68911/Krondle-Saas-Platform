"use client";

import "@/styles/settings.css";
import { useTheme } from "@/components/theme/ThemeProvider";
import { KrThemeToggle } from "@/components/ui/KrThemeToggle";

export default function SettingsPage() {
  const { theme, toggle } = useTheme();

  return (
    <div className="krSettings">
      <div className="krSettings__row">
        <div className="krSettings__meta">
          <div className="krSettings__title">Definições</div>
          <div className="krSettings__desc">Alternar entre modo escuro e claro</div>
        </div>

        <KrThemeToggle checked={theme === "light"} onChange={toggle} />
      </div>
    </div>
  );
}