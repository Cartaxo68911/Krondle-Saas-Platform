"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Item = { href: string; label: string; short: string };

const ITEMS: Item[] = [
  { href: "/admin/calendar", label: "Calendário", short: "C" },
  { href: "/admin/staff", label: "Staff", short: "S" },
  { href: "/admin/services", label: "Serviços", short: "Sv" },
  { href: "/admin/availability", label: "Disponibilidade", short: "D" },
  { href: "/admin/assignments", label: "Atribuições", short: "A" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

const DEFAULT_BUSINESS_NAME = "Estabelecimento";

export function AdminSidebar(props: {
  businessName?: string;
  open: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const businessName = props.businessName?.trim() || DEFAULT_BUSINESS_NAME;
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      await supabase.auth.signOut();
      props.onNavigate?.();
      router.replace("/login");
    } catch (error) {
      console.error("[AdminSidebar] logout failed", error);
      setIsLoggingOut(false);
    }
  }

  return (
    <aside className={`krAdminSidebar ${props.collapsed ? "isCollapsed" : ""}`}>
      <div className="krAdminBrand">
        <div className="krAdminBrand__row">
          <div className="krAdminBrand__logo" aria-hidden>
            <Image src="/krondle_bold_logo_clear.png" alt="" width={36} height={36} priority />
          </div>

          {!props.collapsed && (
            <div className="krAdminBrand__meta">
              <div className="krAdminBrand__biz">{businessName}</div>
              <div className="krAdminBrand__role">Admin</div>
            </div>
          )}
        </div>

        {!props.collapsed && (
          <div style={{ opacity: 0.9 }}>
            <Image src="/krondle_fname_clear.png" alt="Krondle" width={160} height={32} priority />
          </div>
        )}
      </div>

      <nav className="krAdminNavList">
        {ITEMS.map((it) => {
          const active = isActive(pathname, it.href);
          return (
            <Link
              key={it.href}
              href={it.href}
              onClick={props.onNavigate}
              className={`krAdminNavItem ${active ? "isActive" : ""}`}
              title={it.label}
            >
              <span className="krAdminNavItem__icon" aria-hidden>
                {it.short}
              </span>
              {!props.collapsed && <span className="krAdminNavItem__label">{it.label}</span>}
            </Link>
          );
        })}

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="krAdminNavItem krAdminNavItem--danger"
          title="Terminar sessão"
        >
          
          <span className="krAdminNavItem__icon" aria-hidden>
            →
          </span>
          {!props.collapsed && (
            <span className="krAdminNavItem__label">
              {isLoggingOut ? "A terminar sessão..." : "Terminar sessão"}
            </span>
          )}
        </button>
      </nav>
    </aside>
  );
}