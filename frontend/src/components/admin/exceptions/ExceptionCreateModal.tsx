"use client";

import { useEffect, useMemo, useState } from "react";
import { KrModal, KrModalBody, KrModalHeader } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";
import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import { KrTimeField } from "@/components/ui/KrTimeField";
import {
  addHoursToLocalParts,
  todayLocalDate,
  toLocalInputDate,
} from "./exceptions.utils";
import type { AdminExceptionType } from "@/lib/api/endpoints/admin/exception";
import styles from "./ExceptionFormModal.module.css";

function isEndAfterStart(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string
) {
  const s = new Date(`${startDate}T${startTime}:00`);
  const e = new Date(`${endDate}T${endTime}:00`);
  return e.getTime() > s.getTime();
}

export function ExceptionCreateModal(props: {
  open: boolean;
  targetMode: "business" | "staff";
  staffName?: string;
  creating?: boolean;
  onClose: () => void;
  onCreate: (patch: {
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    type: AdminExceptionType;
    reason: string;
  }) => void | Promise<void>;
}) {
  const minDate = todayLocalDate();
  const defaultType: AdminExceptionType =
    props.targetMode === "business" ? "holiday" : "impediment";

  const [startDate, setStartDate] = useState(toLocalInputDate(new Date()));
  const [startTime, setStartTime] = useState("09:00");
  const [endDate, setEndDate] = useState(toLocalInputDate(new Date()));
  const [endTime, setEndTime] = useState("10:00");
  const [type, setType] = useState<AdminExceptionType>(defaultType);
  const [reason, setReason] = useState("");
  const [endTouched, setEndTouched] = useState(false);

  useEffect(() => {
    if (!props.open) return;

    const today = toLocalInputDate(new Date());
    const nextEnd = addHoursToLocalParts(today, "09:00", 1);

    setStartDate(today);
    setStartTime("09:00");
    setEndDate(nextEnd.date);
    setEndTime(nextEnd.time);
    setType(props.targetMode === "business" ? "holiday" : "impediment");
    setReason("");
    setEndTouched(false);
  }, [props.open, props.targetMode]);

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

  function syncEndFromStart(nextStartDate: string, nextStartTime: string) {
    const nextPlusOneHour = addHoursToLocalParts(nextStartDate, nextStartTime, 1);

    if (!endTouched) {
      setEndDate(nextPlusOneHour.date);
      setEndTime(nextPlusOneHour.time);
      return;
    }

    if (!isEndAfterStart(nextStartDate, nextStartTime, endDate, endTime)) {
      setEndDate(nextPlusOneHour.date);
      setEndTime(nextPlusOneHour.time);
    }
  }

  function handleStartDateChange(nextDate: string) {
    setStartDate(nextDate);
    syncEndFromStart(nextDate, startTime);
  }

  function handleStartTimeChange(nextTime: string) {
    setStartTime(nextTime);
    syncEndFromStart(startDate, nextTime);
  }

  if (!props.open) return null;

  const title =
    props.targetMode === "business"
      ? "Nova exceção do estabelecimento"
      : `Nova exceção${props.staffName ? ` · ${props.staffName}` : ""}`;

  const canSave =
    !!startDate &&
    !!startTime &&
    !!endDate &&
    !!endTime &&
    startDate >= minDate &&
    !props.creating;

  return (
    <KrModal open={props.open} onClose={props.onClose} ariaLabel="Criar exceção" maxWidth={720}>
      <KrModalHeader
        title={title}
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
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  disabled={props.creating}
                />

                <div className={styles.timeCell}>
                  <KrTimeField
                    value={startTime}
                    onChange={handleStartTimeChange}
                    step={1}
                    disabled={props.creating}
                  />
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
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setEndTouched(true);
                  }}
                  disabled={props.creating}
                />

                <div className={styles.timeCell}>
                  <KrTimeField
                    value={endTime}
                    onChange={(value) => {
                      setEndTime(value);
                      setEndTouched(true);
                    }}
                    step={1}
                    disabled={props.creating}
                  />
                </div>
              </div>
            </div>

            <div className={styles.block}>
              <div className={styles.label}>Tipo</div>

              <KrSelect
                value={type}
                options={typeOptions}
                onChange={(v) => setType(v as AdminExceptionType)}
                disabled={props.creating}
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
                disabled={props.creating}
              />
            </div>
          </div>

          <div className={styles.actions}>
            <KrButton variant="default" onClick={props.onClose} disabled={props.creating}>
              Cancelar
            </KrButton>

            <KrButton
              variant="primary"
              onClick={() =>
                props.onCreate({ startDate, startTime, endDate, endTime, type, reason })
              }
              disabled={!canSave}
            >
              {props.creating ? "A criar…" : "Adicionar exceção"}
            </KrButton>
          </div>
        </div>
      </KrModalBody>
    </KrModal>
  );
}