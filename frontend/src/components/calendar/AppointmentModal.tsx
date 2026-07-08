"use client";

import * as React from "react";
import { createPortal } from "react-dom";

export type ReadonlyEvent = {
  id?: string;
  title?: string;
  start?: string;
  end?: string;
  extendedProps?: Record<string, any>;
};

type Props = {
  open: boolean;
  event: ReadonlyEvent | null;
  onClose: () => void;
  onCancel?: () => void;
};

export default function AppointmentModal({ open, event, onClose, onCancel }: Props) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  // lock scroll
  React.useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || !mounted) return null;

  const start = event?.start ? new Date(event.start) : null;
  const end = event?.end ? new Date(event.end) : null;

  const fmt = (d: Date) =>
    d.toLocaleString("pt-PT", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  const ex = event?.extendedProps ?? {};
  const service = ex?.service_name || event?.title || "Serviço";
  const staffName = ex?.staff_name || "—";
  const status = ex?.status || "confirmed";
  const apptId = event?.id || ex?.id || "—";

  const statusLabel = status === "cancelled" ? "Cancelado" : "Confirmado";

  function onCopy() {
    navigator.clipboard?.writeText(String(apptId)).catch(() => {});
  }

  return createPortal(
    <div className="kr-modal" role="dialog" aria-modal="true" aria-label="Detalhes da marcação">
      <div className="kr-modal__backdrop" onClick={onClose} />

      <div className="kr-modal__panel">
        <div className="kr-modal__header">
          <div className="kr-badge">
            <span className="kr-dot" />
            <span className="kr-badge__txt">{staffName}</span>
          </div>

          <button className="kr-x" onClick={onClose} aria-label="Fechar" title="Fechar">
            ✕
          </button>
        </div>

        <div className="kr-modal__body">
          <div className="kr-title">{service}</div>

          <div className="kr-grid">
            <div className="kr-card">
              <div className="kr-card__lbl">Início</div>
              <div className="kr-card__val">{start ? fmt(start) : "—"}</div>
            </div>

            <div className="kr-card">
              <div className="kr-card__lbl">Fim</div>
              <div className="kr-card__val">{end ? fmt(end) : "—"}</div>
            </div>
          </div>

          <div className="kr-row">
            <div className="kr-row__lbl">Estado</div>

            <span className={`kr-pill ${status === "cancelled" ? "kr-pill--bad" : "kr-pill--ok"}`}>
              {statusLabel}
            </span>
          </div>

          <div className="kr-row kr-row--id">
            <div className="kr-row__lbl">ID</div>
            <div className="kr-id" title={String(apptId)}>{String(apptId)}</div>
          </div>
        </div>

        <div className="kr-modal__footer">
          <button className="kr-btn" onClick={onCopy}>
            Copiar ID
          </button>

          {onCancel && status !== "cancelled" && (
            <button className="kr-btn kr-btn--danger" onClick={onCancel}>
              Cancelar
            </button>
          )}
        </div>
      </div>

      <style jsx>{`
        .kr-modal{
          position: fixed;
          inset: 0;
          z-index: 1000;
          display: flex;
          align-items: flex-start;
          justify-content: flex-end;
          padding: 14px;
        }

        .kr-modal__backdrop{
          position: absolute;
          inset: 0;
          background: rgba(0,0,0,.52);
          backdrop-filter: blur(6px);
        }

        .kr-modal__panel{
          position: relative;
          width: min(520px, calc(100vw - 28px));
          border: 1px solid var(--border);
          border-radius: 18px;
          background: var(--panel);
          box-shadow: var(--shadow);
          overflow: hidden;

          transform: translateY(8px);
          opacity: 0;
          animation: krIn 160ms ease forwards;
        }

        @keyframes krIn {
          to { transform: translateY(0); opacity: 1; }
        }

        .kr-modal__header{
          display:flex;
          align-items:center;
          justify-content:space-between;
          padding: 12px 12px 10px;
          border-bottom: 1px solid var(--border);
        }

        .kr-badge{
          display:inline-flex;
          align-items:center;
          gap: 8px;
          padding: 6px 10px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          font-size: 12px;
          font-weight: 650;
        }

        .kr-dot{
          width: 8px;
          height: 8px;
          border-radius: 999px;
          background: color-mix(in srgb, var(--brand) 65%, white 35%);
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 18%, transparent);
        }

        .kr-x{
          width: 34px;
          height: 34px;
          border-radius: 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          cursor: pointer;
          transition: background 120ms ease, transform 120ms ease;
        }
        .kr-x:hover{ background: color-mix(in srgb, var(--panel2) 70%, rgba(255,255,255,.08)); }
        .kr-x:active{ transform: translateY(1px); }

        .kr-modal__body{
          padding: 14px;
        }

        .kr-title{
          font-size: 16px;
          font-weight: 700;
          letter-spacing: -0.2px;
          color: var(--text);
          margin-bottom: 12px;
        }

        .kr-grid{
          display:grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-bottom: 12px;
        }

        .kr-card{
          border: 1px solid var(--border);
          background: var(--panel2);
          border-radius: 14px;
          padding: 10px 12px;
        }
        .kr-card__lbl{
          font-size: 11px;
          color: var(--muted);
          margin-bottom: 6px;
        }
        .kr-card__val{
          font-size: 13px;
          font-weight: 650;
          color: var(--text);
        }

        .kr-row{
          display:flex;
          align-items:center;
          justify-content:space-between;
          padding: 10px 2px;
          border-top: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
        }
        .kr-row--id{
          padding-bottom: 2px;
        }
        .kr-row__lbl{
          font-size: 12px;
          color: var(--muted);
          font-weight: 600;
        }

        .kr-pill{
          border-radius: 999px;
          padding: 6px 10px;
          font-size: 12px;
          font-weight: 700;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
        }
        .kr-pill--ok{
          border-color: color-mix(in srgb, #22c55e 35%, var(--border));
          background: color-mix(in srgb, #22c55e 14%, var(--panel2));
          color: color-mix(in srgb, #22c55e 30%, var(--text));
        }
        .kr-pill--bad{
          border-color: color-mix(in srgb, #ef4444 35%, var(--border));
          background: color-mix(in srgb, #ef4444 14%, var(--panel2));
          color: color-mix(in srgb, #ef4444 25%, var(--text));
        }

        .kr-id{
          max-width: 320px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 12px;
          color: color-mix(in srgb, var(--text) 75%, var(--muted));
          font-weight: 600;
        }

        .kr-modal__footer{
          display:flex;
          justify-content:flex-end;
          gap: 10px;
          padding: 12px 14px 14px;
          border-top: 1px solid var(--border);
        }

        .kr-btn{
          height: 36px;
          padding: 0 12px;
          border-radius: 12px;
          border: 1px solid var(--border);
          background: var(--panel2);
          color: var(--text);
          font-weight: 650;
          font-size: 12px;
          cursor: pointer;
          transition: background 120ms ease, transform 120ms ease;
        }
        .kr-btn:hover{ background: color-mix(in srgb, var(--panel2) 70%, rgba(255,255,255,.08)); }
        .kr-btn:active{ transform: translateY(1px); }

        .kr-btn--danger{
          border-color: color-mix(in srgb, #ef4444 35%, var(--border));
          background: color-mix(in srgb, #ef4444 14%, var(--panel2));
          color: color-mix(in srgb, #ef4444 20%, var(--text));
        }
      `}</style>
    </div>,
    document.body
  );
}
