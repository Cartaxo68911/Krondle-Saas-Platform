"use client";

import { useEffect, useMemo, useState } from "react";
import { KrModal, KrModalBody, KrModalFooter, KrModalHeader } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";

export type EventDetails = {
  id: string;
  title: string;
  startLocal: string;
  endLocal: string;
  status?: string | null;
  staffId?: string | null;
  staffName?: string | null;
  serviceId?: string | null;
  serviceName?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  color?: string;
};

function safeDate(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function fmtDay(d: Date) {
  return new Intl.DateTimeFormat("pt-PT", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(d);
}

function fmtHHMM(d: Date) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function EventDetailsModal(props: {
  open: boolean;
  event: EventDetails | null;
  onClose: () => void;
  onCancel?: (id: string) => Promise<void> | void;
  onConfirm?: (id: string) => Promise<void> | void;
}) {
  const { open, event, onClose } = props;

  const [busy, setBusy] = useState<null | "cancel" | "confirm">(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const { dayLabel, timeLabel } = useMemo(() => {
    if (!event) return { dayLabel: "—", timeLabel: "—" };
    const s = safeDate(event.startLocal);
    const e = safeDate(event.endLocal);
    if (!s || !e) return { dayLabel: "—", timeLabel: "—" };
    return { dayLabel: fmtDay(s), timeLabel: `${fmtHHMM(s)}–${fmtHHMM(e)}` };
  }, [event?.startLocal, event?.endLocal]);

  useEffect(() => {
    if (!open) return;
    setConfirmCancel(false);
  }, [open, event?.id]);

  if (!open || !event) return null;

  const eventId = event.id;
  const status = (event.status || "").toLowerCase();
  const isCancelled = status === "cancelled";

  const dot = event.color ?? "var(--brand)";
  const staffName = event.staffName ?? "Sem staff";
  const serviceTitle = event.serviceName ?? event.title ?? "Serviço";

  async function onCancelClick() {
    if (!props.onCancel) return;

    if (!confirmCancel) {
      setConfirmCancel(true);
      return;
    }

    setBusy("cancel");
    try {
      await props.onCancel(eventId);
    } finally {
      setBusy(null);
      setConfirmCancel(false);
    }
  }

  async function onConfirmClick() {
    if (!props.onConfirm) return;

    setBusy("confirm");
    try {
      await props.onConfirm(eventId);
    } finally {
      setBusy(null);
    }
  }
  const headerTitle =
    event.customerName && event.customerName.trim()
      ? `${serviceTitle} - Cliente ${event.customerName.trim()}`
      : serviceTitle;

  return (
    <KrModal open={open} onClose={onClose} ariaLabel="Detalhes da marcação" maxWidth={560}>
      <KrModalHeader
        left={null}
        title={
          <span className="krED__headerTitle" title={headerTitle}>
            {headerTitle}
          </span>
        }
        right={
          <KrButton size="sm" variant="ghost" onClick={onClose} aria-label="Fechar">
            ✕
          </KrButton>
        }
      />

      <KrModalBody>
        <div className="krED">
          <div className="krED__identity">
            {(event.customerName || event.customerPhone) ? (
              <div className="krED__metaRow">
                <span className="krED__metaIcon">📞</span>
                <span className="krED__metaText">
                  {event.customerName?.trim() || "Cliente"}{event.customerPhone ? `: ${event.customerPhone}` : ""}
                </span>
              </div>
            ) : null}

            {staffName ? (
              <div className="krED__metaRow">
                <span className="krED__metaIcon">👤</span>
                <span className="krED__metaText">Colaborador: {staffName}</span>
              </div>
            ) : null}
          </div>

          <div className="krED__when">
            <div className="krED__whenDay">{dayLabel}</div>
            <div className="krED__whenTime">{timeLabel}</div>
          </div>

          {confirmCancel && !isCancelled ? (
            <div className="krED__warn">
              Vais cancelar a marcação. Clica novamente em <b>Cancelar</b> para confirmar.
            </div>
          ) : null}

          <div className="krED__actions">
            {!isCancelled ? (
              <>
                {confirmCancel ? (
                  <KrButton onClick={() => setConfirmCancel(false)} disabled={busy !== null}>
                    Voltar
                  </KrButton>
                ) : null}

                <KrButton variant="danger" onClick={onCancelClick} disabled={busy !== null}>
                  {busy === "cancel" ? "A cancelar…" : confirmCancel ? "Confirmar cancelamento" : "Cancelar"}
                </KrButton>
              </>
            ) : (
              <KrButton variant="primary" onClick={onConfirmClick} disabled={busy !== null}>
                {busy === "confirm" ? "A confirmar…" : "Confirmar"}
              </KrButton>
            )}
          </div>
        </div>

        <style jsx>{`
    .krED {
      display: grid;
      gap: 18px;
    }

    .krED__identity {
      display: grid;
      gap: 12px;
    }

    .krED__metaRow {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .krED__metaIcon {
      width: 22px;
      flex: 0 0 22px;
      text-align: center;
      font-size: 18px;
      line-height: 1;
    }

    .krED__metaText {
      font-size: 16px;
      font-weight: 800;
      color: var(--text);
      line-height: 1.2;
    }

    .krED__when {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 16px;
      border: 1px solid var(--border);
      background: var(--panel2);
      border-radius: 18px;
    }

    .krED__whenDay {
      font-size: 12px;
      font-weight: 800;
      color: var(--muted);
      text-transform: lowercase;
    }

    .krED__whenTime {
      font-size: 15px;
      font-weight: 900;
      color: var(--text);
      letter-spacing: -0.2px;
    }

    .krED__warn {
      font-size: 15px;
      color: color-mix(in srgb, #ef4444 20%, var(--text));
      padding: 10px 12px;
      border: 1px solid color-mix(in srgb, #ef4444 28%, var(--border));
      background: color-mix(in srgb, #ef4444 10%, var(--panel2));
      border-radius: 14px;
    }

    .krED__actions {
      display: flex;
      justify-content: center;
      gap: 10px;
    }
  `}</style>
      </KrModalBody>
    </KrModal>
  );
}
