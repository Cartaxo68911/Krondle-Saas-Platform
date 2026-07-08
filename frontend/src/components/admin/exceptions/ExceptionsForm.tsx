"use client";

import { useMemo, useState } from "react";
import { KrButton } from "@/components/ui/KrButton";
import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";

export function ExceptionsForm(props: {
  disabled: boolean;
  onCreate: (payload: {
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    type: "block" | "time_off";
    reason: string;
  }) => void | Promise<void>;
  defaultStartDate: string;
  defaultStartTime: string;
  defaultEndDate: string;
  defaultEndTime: string;
}) {
  const [startDate, setStartDate] = useState(props.defaultStartDate);
  const [startTime, setStartTime] = useState(props.defaultStartTime);
  const [endDate, setEndDate] = useState(props.defaultEndDate);
  const [endTime, setEndTime] = useState(props.defaultEndTime);
  const [type, setType] = useState<"block" | "time_off">("block");
  const [reason, setReason] = useState("");

  const typeOptions: KrSelectOption[] = useMemo(
    () => [
      { value: "block", label: "Bloqueio" },
      { value: "time_off", label: "Férias" },
    ],
    []
  );

  const canAdd = !props.disabled && !!startDate && !!startTime && !!endDate && !!endTime;

  async function submit() {
    if (!canAdd) return;
    await props.onCreate({ startDate, startTime, endDate, endTime, type, reason });
    // mantém inputs (conveniente para criar em série); limpa só motivo
    setReason("");
  }

  return (
    <div className="krEXF">
      <div className="krEXF__grid">
        <div className="krEXF__field">
          <div className="krEXF__label">Início</div>
          <div className="krEXF__row">
            <input
              className="krEXF__input"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              disabled={props.disabled}
            />
            <input
              className="krEXF__input"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              disabled={props.disabled}
            />
          </div>
        </div>

        <div className="krEXF__field">
          <div className="krEXF__label">Fim</div>
          <div className="krEXF__row">
            <input
              className="krEXF__input"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              disabled={props.disabled}
            />
            <input
              className="krEXF__input"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              disabled={props.disabled}
            />
          </div>
        </div>

        <div className="krEXF__field">
          <div className="krEXF__label">Tipo</div>
          <KrSelect
            value={type}
            options={typeOptions}
            onChange={(v) => setType(v as any)}
            disabled={props.disabled}
            portal={true}
          />
        </div>

        <div className="krEXF__field krEXF__reason">
          <div className="krEXF__label">Motivo (opcional)</div>
          <input
            className="krEXF__input"
            placeholder="Ex: Formação interna"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={props.disabled}
          />
        </div>

        <div className="krEXF__btn">
          <KrButton variant="primary" onClick={submit} disabled={!canAdd}>
            Adicionar
          </KrButton>
        </div>
      </div>

      <style jsx>{`
        .krEXF {
          border: 1px solid var(--border);
          background: var(--panel2);
          border-radius: 16px;
          padding: 12px;
        }

        .krEXF__grid {
          display: grid;
          grid-template-columns: 1.2fr 1.2fr 0.9fr 1.6fr auto;
          gap: 10px;
          align-items: end;
          min-width: 0;
        }

        .krEXF__field {
          min-width: 0;
        }

        .krEXF__label {
          font-size: 11px;
          font-weight: 750;
          color: var(--muted);
          margin: 2px 0 8px;
        }

        .krEXF__row {
          display: grid;
          grid-template-columns: 1fr 110px;
          gap: 8px;
        }

        .krEXF__input {
          width: 100%;
          height: 40px;
          border-radius: 14px;
          border: 1px solid var(--border);
          background: var(--panel);
          color: var(--text);
          padding: 0 12px;
          font-weight: 750;
          outline: none;
          box-sizing: border-box;

          /* ✅ faz os pickers respeitarem dark (o máximo que os browsers deixam) */
          color-scheme: dark;
        }

        .krEXF__input:focus {
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 18%, transparent);
        }

        /* melhora ícones do date/time em dark no webkit */
        .krEXF__input::-webkit-calendar-picker-indicator {
          filter: invert(0.85);
          opacity: 0.9;
        }

        .krEXF__reason {
          min-width: 0;
        }

        .krEXF__btn {
          display: flex;
          justify-content: flex-end;
        }

        @media (max-width: 980px) {
          .krEXF__grid {
            grid-template-columns: 1fr;
          }
          .krEXF__row {
            grid-template-columns: 1fr 120px;
          }
          .krEXF__btn {
            justify-content: stretch;
          }
          .krEXF__btn :global(button) {
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}