"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Item = { href: string; label: string };

const ITEMS: Item[] = [
  { href: "/admin/calendar", label: "Calendário" },
  { href: "/admin/staff", label: "Staff" },
  { href: "/admin/services", label: "Serviços" },
  { href: "/admin/availability", label: "Disponibilidade" },
  { href: "/admin/assignments", label: "Atribuições" },
  { href: "/admin/finance", label: "Área Financeira" },
  { href: "/admin/settings", label: "Definições" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function AdminNavDrawer(props: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const router = useRouter();

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  function openLogoutConfirm() {
    setConfirmOpen(true);
  }

  function closeLogoutConfirm() {
    if (isLoggingOut) return;
    setConfirmOpen(false);
  }

  async function handleLogout() {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      await supabase.auth.signOut();
      setConfirmOpen(false);
      props.onClose();
      router.replace("/login");
    } catch (error) {
      console.error("[AdminNavDrawer] logout failed", error);
      setIsLoggingOut(false);
    }
  }

  return (
    <>
      <div className={`krAdminDrawer ${props.open ? "isOpen" : ""}`} aria-hidden={!props.open}>
        <button className="krAdminDrawer__backdrop" onClick={props.onClose} aria-label="Fechar menu" />

        <div className="krAdminDrawer__panel" role="dialog" aria-label="Menu">
          <div className="krAdminDrawer__card">
            <div className="krAdminDrawer__head">
              <div>
                <div className="krAdminDrawer__title">Menu</div>
              </div>

              <button className="krAdminDrawer__close" onClick={props.onClose} aria-label="Fechar">
                ✕
              </button>
            </div>

            <nav className="krAdminDrawer__list">
              {ITEMS.map((it) => {
                const active = isActive(pathname, it.href);
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    onClick={props.onClose}
                    className={`krAdminDrawer__item ${active ? "isActive" : ""}`}
                  >
                    {it.label}
                  </Link>
                );
              })}

              <button
                type="button"
                onClick={openLogoutConfirm}
                className="krAdminDrawer__item krAdminDrawer__item--danger"
              >
                <span className="krAdminDrawer__itemIcon" aria-hidden>
                  <svg viewBox="0 0 24 24" className="krAdminDrawer__powerIcon">
                    <path
                      d="M12 3v8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M7.05 5.05a9 9 0 1 0 9.9 0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span>Terminar sessão</span>
              </button>
            </nav>
          </div>
        </div>
      </div>

      {confirmOpen && (
        <div className="krConfirmOverlay" role="dialog" aria-modal="true" aria-label="Confirmar terminar sessão">
          <button
            className="krConfirmOverlay__backdrop"
            onClick={closeLogoutConfirm}
            aria-label="Fechar confirmação"
          />

          <div className="krConfirmCard">
            <div className="krConfirmCard__top">
              <div className="krConfirmCard__icon" aria-hidden>
                <svg viewBox="0 0 24 24" className="krConfirmCard__powerIcon">
                  <path
                    d="M12 3v8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M7.05 5.05a9 9 0 1 0 9.9 0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="krConfirmCard__textWrap">
                <div className="krConfirmCard__text">Tem a certeza que quer sair?</div>
              </div>
            </div>

            <div className="krConfirmCard__actions">
              <button
                type="button"
                className="krConfirmBtn krConfirmBtn--ghost"
                onClick={closeLogoutConfirm}
                disabled={isLoggingOut}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="krConfirmBtn krConfirmBtn--danger"
                onClick={handleLogout}
                disabled={isLoggingOut}
              >
                {isLoggingOut ? "A terminar..." : "Sim, terminar sessão"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}