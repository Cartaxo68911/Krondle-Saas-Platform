"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { useLockBodyScroll } from "@/hooks/useLockBodyScroll";
import { KrButton } from "./KrButton";

export type BottomSheetVariant = "sheet" | "modal";

export function BottomSheet(props: {
  open: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
  variant?: BottomSheetVariant;
}) {
  const { open, title, onClose, children } = props;
  const variant = props.variant ?? "sheet";

  useEscapeKey(open, onClose);
  useLockBodyScroll(open);

  // anti “close on same click”
  const openedAtRef = useRef<number>(0);
  useEffect(() => {
    if (!open) return;
    openedAtRef.current = performance.now();
  }, [open]);

  // portal root
  const canPortal = typeof document !== "undefined" && !!document.body;
  if (!open || !canPortal) return null;

  // close guard
  const onBackdropClick = () => {
    const dt = performance.now() - openedAtRef.current;
    if (dt < 200) return; // ignora click que abriu
    onClose();
  };

  // Decide estilos de painel conforme variant
  const panelClass = variant === "modal" ? "krSheet__panel--modal" : "";

  // Optional: if you ever want modals to stack or different z-index
  const zIndex = 2147483646; // just below KrModal if stacked

  return createPortal(
    <div className="krSheet" style={{ zIndex }}>
      <div className="krSheet__backdrop" onClick={onBackdropClick} />
      <div className={`krSheet__panel ${panelClass}`} onClick={(e) => e.stopPropagation()}>
        {variant === "sheet" && <div className="krSheet__handle" />}

        <div className="krSheet__header">
          <div className="krSheet__title">{title ?? ""}</div>
          <KrButton
            variant="ghost"
            size="sm"
            aria-label="Fechar"
            onClick={onClose}
            className="krSheet__closeButton"
          >
            ✕
          </KrButton>
        </div>

        <div className="krSheet__body">{children}</div>
      </div>

      <style jsx>{`
        .krSheet {
          position: fixed;
          inset: 0;
          display: grid;
          place-items: end center;
          padding: 12px;
          padding-bottom: calc(12px + env(safe-area-inset-bottom));
        }

        .krSheet__backdrop {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.55);
          backdrop-filter: blur(10px);
        }

        .krSheet__panel {
          position: relative;
          width: 100%;
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 18px 18px 0 0;
          box-shadow: var(--shadow);
          max-height: min(92vh, 720px);
          overflow: hidden;
          display: flex;
          flex-direction: column;

          transform: translateY(10px);
          opacity: 0;
          animation: krSheetIn 160ms ease forwards;
        }

        @keyframes krSheetIn {
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }

        .krSheet__handle {
          width: 44px;
          height: 5px;
          background: var(--border);
          border-radius: 999px;
          margin: 10px auto 6px;
          opacity: 0.9;
        }

        .krSheet__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          border-bottom: 1px solid var(--border);
          position: sticky;
          top: 0;
          background: var(--panel);
          z-index: 1;
        }

        .krSheet__title {
          font-weight: 650;
          font-size: 13px;
          color: var(--text);
          letter-spacing: -0.2px;
        }

        .krSheet__closeButton {
          /* ensure button itself looks fine; fine to leave default */
        }

        .krSheet__body {
          padding: 12px 14px calc(16px + env(safe-area-inset-bottom));
          overflow: auto;
          -webkit-overflow-scrolling: touch;
        }

        /* Desktop modal variant */
        .krSheet__panel--modal {
          border-radius: 18px;
          max-height: min(78vh, 520px);
          width: min(520px, calc(100vw - 24px));
          margin-bottom: 12vh;
        }

        /* quando é modal, centraliza */
        .krSheet:has(.krSheet__panel--modal) {
          place-items: center;
        }

        @media (max-width: 768px) {
          .krSheet__panel--modal {
            width: 100%;
            margin-bottom: 0;
            border-radius: 18px 18px 0 0;
            place-self: end center;
          }

          .krSheet {
            padding: 0;
            padding-bottom: env(safe-area-inset-bottom);
          }

          .krSheet__panel {
            border-radius: 20px 20px 0 0;
            max-height: 92vh;
          }

        
        }
      `}</style>
    </div>,
    document.body
  );
}
