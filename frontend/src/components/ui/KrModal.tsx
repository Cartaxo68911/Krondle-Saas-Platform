"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { useLockBodyScroll } from "@/hooks/useLockBodyScroll";

export function KrModal(props: {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  titleId?: string;
  maxWidth?: number; // px
  children: React.ReactNode;
}) {
  const { open, onClose, ariaLabel, titleId, maxWidth = 560 } = props;

  useEscapeKey(open, onClose);
  useLockBodyScroll(open);

  // anti “close on same click”
  const openedAtRef = useRef<number>(0);
  useEffect(() => {
    if (!open) return;
    openedAtRef.current = performance.now();
  }, [open]);

  const panelStyle = useMemo<React.CSSProperties>(
    () => ({ width: `min(${maxWidth}px, calc(100vw - 28px))` }),
    [maxWidth]
  );

  const canPortal = typeof document !== "undefined" && !!document.body;
  if (!open || !canPortal) return null;

  const onBackdropClick = () => {
    const dt = performance.now() - openedAtRef.current;
    if (dt < 200) return; // ignora o clique que abriu
    onClose();
  };

  return createPortal(
    <div
      className="krModal"
      role="dialog"
      aria-modal="true"
      aria-label={titleId ? undefined : ariaLabel}
      aria-labelledby={titleId}
    >
      <div className="krModal__backdrop" onClick={onBackdropClick} />
      <div className="krModal__panel" style={panelStyle} onClick={(e) => e.stopPropagation()}>
        {props.children}
      </div>

      <style jsx>{`
        .krModal {
          position: fixed;
          inset: 0;
          z-index: 2147483647;
          display: grid;
          place-items: center;
          padding: 14px;
          box-sizing: border-box;
        }

        .krModal__backdrop {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.52);
          backdrop-filter: blur(6px);
        }

        .krModal__panel {
          position: relative;
          border: 1px solid var(--border);
          border-radius: 18px;
          background: var(--panel);
          box-shadow: var(--shadow);
          overflow: hidden;

          display: flex;
          flex-direction: column;
          max-height: calc(100dvh - 28px);

          transform: translateY(8px);
          opacity: 0;
          animation: krModalIn 160ms ease forwards;
        }

        @media (prefers-reduced-motion: reduce) {
          .krModal__panel {
            animation: none;
            transform: none;
            opacity: 1;
          }
        }
      `}</style>
    </div>,
    document.body
  );
}

export function KrModalHeader(props: {
  left?: React.ReactNode;
  title?: React.ReactNode;
  right?: React.ReactNode;
  titleId?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="krModalH">
      <div className="krModalH__row">
        <div className="krModalH__left">{props.left}</div>

        <div id={props.titleId} className="krModalH__title">
          {props.title}
        </div>

        <div className="krModalH__right">{props.right}</div>
      </div>

      {props.children ? <div className="krModalH__sub">{props.children}</div> : null}

      <style jsx>{`
        .krModalH {
          border-bottom: 1px solid var(--border);
        }

        .krModalH__row {
          display: grid;
          grid-template-columns: auto 1fr auto;
          align-items: center;
          gap: 10px;
          padding: 12px 12px 10px;
        }

        .krModalH__left,
        .krModalH__right {
          min-width: 0;
        }

        .krModalH__right {
          display: flex;
          justify-content: flex-end;
        }

        .krModalH__title {
          min-width: 0;
          text-align: center;
          font-size: 25px;
          font-weight: 900;
          color: var(--text);
          letter-spacing: -0.6px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .krModalH__sub {
          padding: 0 12px 10px;
        }
      `}</style>
    </div>
  );
}

export function KrModalBody(props: { children: React.ReactNode; gutter?: boolean | number }) {
  const pad = typeof props.gutter === "number" ? props.gutter : props.gutter ? 18 : 14;

  return (
    <div className="krModalB" style={{ padding: pad }}>
      {props.children}
      <style jsx>{`
        .krModalB {
          box-sizing: border-box;
          flex: 1 1 auto;
          min-height: 0;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;

          scrollbar-width: thin;
          scrollbar-color: color-mix(in srgb, var(--border) 75%, var(--panel)) var(--panel);
        }

        .krModalB::-webkit-scrollbar {
          width: 10px;
        }

        .krModalB::-webkit-scrollbar-track {
          background: var(--panel);
          border-left: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
        }

        .krModalB::-webkit-scrollbar-thumb {
          background: color-mix(in srgb, var(--border) 78%, var(--panel));
          border-radius: 999px;
          border: 2px solid var(--panel);
        }

        .krModalB::-webkit-scrollbar-thumb:hover {
          background: color-mix(in srgb, var(--brand) 22%, var(--border));
        }
      `}</style>
    </div>
  );
}

export function KrModalFooter(props: { left?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="krModalF">
      <div className="krModalF__left">{props.left}</div>
      <div className="krModalF__right">{props.right}</div>

      <style jsx>{`
        .krModalF {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .krModalF__left {
          min-width: 0;
        }

        .krModalF__right {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
        }

        @media (max-width: 520px) {
          .krModalF {
            flex-direction: column;
            align-items: stretch;
          }
          .krModalF__right {
            flex-direction: column;
            align-items: stretch;
          }
        }
      `}</style>
    </div>
  );
}