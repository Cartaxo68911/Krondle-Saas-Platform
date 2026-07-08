"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  AdminExceptionDTO,
  AdminExceptionType,
} from "@/lib/api/endpoints/admin/exception";

import { KrModal, KrModalBody, KrModalHeader } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";
import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import { KrTimeField } from "@/components/ui/KrTimeField";
import { todayLocalDate, toLocalInputDateTimeParts } from "./exceptions.utils";
import styles from "./ExceptionFormModal.module.css";

function normalizeType(
  raw: string | null | undefined,
  targetMode: "business" | "staff"
): AdminExceptionType {
  if (
    raw === "holiday" ||
    raw === "vacation" ||
    raw === "maintenance" ||
    raw === "impediment" ||
    raw === "medical_leave"
  ) {
    return raw;
  }

  if (raw === "time_off") return "vacation";
  if (raw === "block") return targetMode === "business" ? "holiday" : "impediment";

  return targetMode === "business" ? "holiday" : "impediment";
}

export function ExceptionEditModal(props: {
  open: boolean;
  item: AdminExceptionDTO | null;
  targetMode: "business" | "staff";
  onClose: () => void;
  onSave: (patch: {
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    type: AdminExceptionType;
    reason: string;
  }) => void | Promise<void>;
}) {
  const it = props.item;
  const minDate = todayLocalDate();

  const [startDate, setStartDate] = useState("2026-01-01");
  const [startTime, setStartTime] = useState("09:00");
  const [endDate, setEndDate] = useState("2026-01-01");
  const [endTime, setEndTime] = useState("18:00");
  const [type, setType] = useState<AdminExceptionType>(
    props.targetMode === "business" ? "holiday" : "impediment"
  );
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!props.open || !it) return;

    const s = toLocalInputDateTimeParts(new Date(it.starts_at));
    const e = toLocalInputDateTimeParts(new Date(it.ends_at));

    setStartDate(s.date);
    setStartTime(s.time);
    setEndDate(e.date);
    setEndTime(e.time);
    setType(normalizeType(it.type, props.targetMode));
    setReason(it.reason ?? "");
  }, [props.open, it, props.targetMode]);

  const typeOptions: KrSelectOption[] = useMemo(() => {
    if (props.targetMode === "business") {
      return [
        { value: "holiday", label: "Feriado" },
        { value: "vacation", label: "Férias" },
        { value: "maintenance", label: "Manutenção" },
      ];
    }

    return [
      { value: "vacation", label: "Férias" },
      { value: "impediment", label: "Impedimento" },
      { value: "medical_leave", label: "Baixa médica" },
    ];
  }, [props.targetMode]);

  if (!props.open || !it) return null;

  const canSave = !!startDate && !!startTime && !!endDate && !!endTime;

  return (
    <KrModal open={props.open} onClose={props.onClose} ariaLabel="Editar exceção" maxWidth={720}>
      <KrModalHeader
        title="Editar exceção"
        right={
          <KrButton size="sm" variant="ghost" onClick={props.onClose} aria-label="Fechar">
            ✕
          </KrButton>
        }
      />

      <KrModalBody>
        <div className={styles.modalContent}>
          <div className={styles.form}>
            <div className={styles.block}>
              <div className={styles.label}>Início</div>

              <div className={styles.dateTimeRow}>
               <input
                  className={styles.input}
                  type="date"
                  value={startDate}
                  min={minDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />

                <div className={styles.timeCell}>
                  <KrTimeField value={startTime} onChange={setStartTime} step={1} />
                </div>
              </div>
            </div>

            <div className={styles.block}>
              <div className={styles.label}>Fim</div>

              <div className={styles.dateTimeRow}>
                <input
                  className={styles.input}
                  type="date"
                  value={endDate}
                  min={startDate || minDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />

                <div className={styles.timeCell}>
                  <KrTimeField value={endTime} onChange={setEndTime} step={1} />
                </div>
              </div>
            </div>

            <div className={styles.block}>
              <div className={styles.label}>Tipo</div>

              <KrSelect
                value={type}
                options={typeOptions}
                onChange={(v) => setType(v as AdminExceptionType)}
                portal={true}
              />
            </div>

            <div className={styles.block}>
              <div className={styles.label}>Notas (opcional)</div>

              <textarea
                className={styles.textarea}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Adicionar observações ou contexto relevante"
              />
            </div>
          </div>

          <div className={styles.actions}>
            <KrButton variant="default" onClick={props.onClose}>
              Cancelar
            </KrButton>

            <KrButton
              variant="primary"
              onClick={() => props.onSave({ startDate, startTime, endDate, endTime, type, reason })}
              disabled={!canSave}
            >
              Guardar
            </KrButton>
          </div>
        </div>
      </KrModalBody>
    </KrModal>
  );
}