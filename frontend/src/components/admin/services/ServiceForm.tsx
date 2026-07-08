"use client";

import { useEffect, useMemo, useState } from "react";
import { KrField } from "@/components/ui/KrField";
import { KrInput } from "@/components/ui/KrInput";
import { KrButton } from "@/components/ui/KrButton";

import type {
  AdminServiceDTO,
  AdminServiceCreateDTO,
  AdminServiceUpdateDTO,
} from "@/lib/api/endpoints/admin/services";

type Props =
  | {
      mode: "create";
      initial?: Partial<AdminServiceDTO>;
      onSubmit: (values: AdminServiceCreateDTO) => Promise<void>;
      onCancel: () => void;
    }
  | {
      mode: "edit";
      initial: Partial<AdminServiceDTO>;
      onSubmit: (values: AdminServiceUpdateDTO) => Promise<void>;
      onCancel: () => void;
    };

function normalize(v: string) {
  const s = (v ?? "").trim();
  return s.length ? s : "";
}

function normPriceEur(v: string) {
  // aceita "12,50" e "12.50"
  const s = normalize(v).replace(",", ".");
  return s;
}

function intOrNull(v: string) {
  const s = normalize(v);
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
}

export default function ServiceForm(props: Props) {
  const { mode, initial, onSubmit, onCancel } = props;

  const [name, setName] = useState(initial?.name ?? "");
  const [priceEur, setPriceEur] = useState(initial?.price_eur ?? "");
  const [durationMin, setDurationMin] = useState(
    typeof initial?.duration_min === "number" ? String(initial.duration_min) : "30"
  );
  const [bufferMin, setBufferMin] = useState(
    typeof initial?.buffer_min === "number" ? String(initial.buffer_min) : "0"
  );
  const [active, setActive] = useState(initial?.active ?? true);

  useEffect(() => {
    setName(initial?.name ?? "");
    setPriceEur(initial?.price_eur ?? "");
    setDurationMin(typeof initial?.duration_min === "number" ? String(initial.duration_min) : "30");
    setBufferMin(typeof initial?.buffer_min === "number" ? String(initial.buffer_min) : "0");
    setActive(initial?.active ?? true);
  }, [initial]);

  const [saving, setSaving] = useState(false);

  const nameOk = useMemo(() => normalize(name).length >= 2, [name]);

  const durationOk = useMemo(() => {
    const n = intOrNull(durationMin);
    return n !== null && n > 0;
  }, [durationMin]);

  const bufferOk = useMemo(() => {
    const s = normalize(bufferMin);
    if (!s) return true; // vazio = ok (vai virar 0 no payload)
    const n = intOrNull(bufferMin);
    return n !== null && n >= 0;
    }, [bufferMin]);

  const priceOk = useMemo(() => {
    const p = normPriceEur(priceEur);
    if (!p) return false; 
    return /^\d+(\.\d{1,2})?$/.test(p);
  }, [priceEur]);

  const canSave = nameOk && durationOk && bufferOk && priceOk && !saving;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;

    setSaving(true);
    try {
      const payload: any = {
        name: normalize(name),
        active,
        };

        const dur = intOrNull(durationMin);
        const buf = intOrNull(bufferMin);

        if (mode === "create") {
        payload.duration_min = dur ?? 30;       
        payload.buffer_min = buf ?? 0;
        } else {
        // edit: só envia se válido e presente
        if (dur !== null) payload.duration_min = dur;
        if (buf !== null) payload.buffer_min = buf;
        }

        const p = normPriceEur(priceEur);
        payload.price_eur = p;

      await onSubmit(payload);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="krSE">
      <div className="krSE__stack">
        <KrField label="Nome" error={!nameOk ? "Mínimo 2 caracteres." : undefined}>
          <KrInput value={name} onChange={(e) => setName(e.target.value)} placeholder='Ex: "Corte"' />
        </KrField>

        <KrField label="Preço (€)" error={!priceOk ? "Preço obrigatório. Ex: 12.50 (ou 12,50)" : undefined}>          
          <KrInput
            value={priceEur ?? ""}
            onChange={(e) => setPriceEur(e.target.value)}
            placeholder="Ex: 12,50"
            inputMode="decimal"
            invalid={!priceOk}
          />
        </KrField>

        <KrField label="Duração (min)" error={!durationOk ? "Duração obrigatória e tem de ser > 0" : undefined}>          <KrInput
            value={durationMin}
            onChange={(e) => setDurationMin(e.target.value)}
            placeholder="Ex: 30"
            inputMode="numeric"
            invalid={!durationOk}
          />
        </KrField>

        <KrField label="Tempo extra (min)" error={!bufferOk ? "Tem de ser ≥ 0" : undefined} hint="Tempo extra após o serviço">
          <KrInput
            value={bufferMin}
            onChange={(e) => setBufferMin(e.target.value)}
            placeholder="Ex: 0"
            inputMode="numeric"
            invalid={!bufferOk}
          />
        </KrField>

        <div className="krSE__activeRow">
          <div className="krSE__activeTxt">
            <div className="krSE__activeLabel">Ativo</div>
          </div>

          <button
            type="button"
            className={`krSwitch ${active ? "isOn" : ""}`}
            role="switch"
            aria-checked={active}
            aria-label="Ativar serviço"
            onClick={() => setActive((v) => !v)}
          >
            <span className="krSwitch__thumb" />
          </button>
        </div>
      </div>

      <div className="krSE__actions">
        <KrButton variant="default" type="button" onClick={onCancel} disabled={saving} fullWidth>
          Cancelar
        </KrButton>

        <KrButton variant="primary" type="submit" disabled={!canSave} fullWidth>
          {saving ? "A guardar…" : mode === "create" ? "Criar" : "Guardar"}
        </KrButton>
      </div>

      <style jsx>{`
        .krSE {
          display: grid;
          gap: 12px;
          min-width: 0;
        }

        .krSE__stack {
          display: grid;
          gap: 14px;
          min-width: 0;
        }

        .krSE__activeRow {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 2px;
        }

        .krSE__activeTxt {
          display: grid;
          gap: 2px;
          min-width: 0;
        }

        .krSE__activeLabel {
          font-size: 13px;
          font-weight: 800;
          color: var(--text);
          line-height: 1.1;
        }

        .krSwitch {
          width: 62px;
          height: 34px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel2) 70%, rgba(255,255,255,.05));
          position: relative;
          cursor: pointer;
          padding: 0;
          transition: background 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
          flex: 0 0 auto;
        }

        .krSwitch:hover {
          background: color-mix(in srgb, var(--panel2) 62%, rgba(255,255,255,.08));
        }

        .krSwitch:focus-visible {
          outline: none;
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 25%, transparent);
          border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
        }

        .krSwitch__thumb {
          position: absolute;
          top: 50%;
          left: 6px;
          width: 24px;
          height: 24px;
          border-radius: 999px;
          transform: translateY(-50%);
          background: color-mix(in srgb, var(--text) 14%, white);
          box-shadow: 0 10px 18px rgba(0,0,0,.22);
          transition: left 160ms ease, background 160ms ease;
        }

        .krSwitch.isOn {
          background: color-mix(in srgb, var(--brand) 22%, var(--panel2));
          border-color: color-mix(in srgb, var(--brand) 40%, var(--border));
        }

        .krSwitch.isOn .krSwitch__thumb {
          left: calc(100% - 6px - 24px);
          background: white;
        }

        .krSE__actions {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-top: 2px;
        }

        @media (max-width: 520px) {
          .krSE__actions {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </form>
  );
}