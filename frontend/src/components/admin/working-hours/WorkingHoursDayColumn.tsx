"use client";

import styles from "./WorkingHours.module.css";
import { KrTimeField } from "@/components/ui/KrTimeField";
import type { RowUI } from "./WorkingHoursPanel";

type Props = {
  weekday: number;
  dayLabel: string;
  mode: "business" | "staff";
  rows: RowUI[];
  businessSpansForDay: RowUI[];
  onAddRow: () => void;
  onUpdateRow: (idx: number, patch: Partial<RowUI>) => void;
  onRemoveRow: (idx: number) => void;
};

function getDayMinMax(spans: RowUI[]) {
  if (!spans.length) return { minTime: undefined, maxTime: undefined };

  const sorted = [...spans].sort((a, b) => a.start_time.localeCompare(b.start_time));
  return {
    minTime: sorted[0].start_time,
    maxTime: sorted[sorted.length - 1].end_time,
  };
}

export default function WorkingHoursDayColumn(props: Props) {
  const isBlockedForStaff = props.mode === "staff" && props.businessSpansForDay.length === 0;
  const showBusinessHint = props.mode === "staff" && props.businessSpansForDay.length > 0;

  const { minTime, maxTime } =
    props.mode === "staff"
      ? getDayMinMax(props.businessSpansForDay)
      : { minTime: undefined, maxTime: undefined };

  const businessHintText = showBusinessHint
    ? `Estabelecimento: ${props.businessSpansForDay
        .map((r) => `${r.start_time}–${r.end_time}`)
        .join(" · ")}`
    : "";

  const emptyText = isBlockedForStaff
    ? "Estabelecimento fechado"
    : props.mode === "business"
      ? "Fechado neste dia"
      : "Sem horário definido";

  return (
    <div className={styles.dayRow}>
      <div className={styles.dayLabelBlock}>
        <div className={styles.dayLabelTop}>
          <div className={styles.dayName}>{props.dayLabel}</div>

          <button
            type="button"
            className={`${styles.addIconBtn} ${styles.addIconBtnMobile}`}
            onClick={props.onAddRow}
            disabled={isBlockedForStaff}
            title="Adicionar horário"
            aria-label={`Adicionar horário para ${props.dayLabel}`}
          >
            +
          </button>
        </div>

        {showBusinessHint ? (
          <div className={styles.dayMeta}>{businessHintText}</div>
        ) : (
          <div className={styles.dayMeta}>{props.rows.length === 0 ? emptyText : " "}</div>
        )}
      </div>

      <div className={styles.dayEditor}>
        {props.rows.length === 0 ? (
          <div className={styles.emptyInline}>{emptyText}</div>
        ) : (
          <div className={styles.dayList}>
            {props.rows.map((r, idx) => (
              <div key={r._id} className={styles.slot}>
                <KrTimeField
                  value={r.start_time}
                  onChange={(value) => props.onUpdateRow(idx, { start_time: value })}
                  step={1}
                  minTime={minTime}
                  maxTime={maxTime}
                />

                <div className={styles.dash}>—</div>

                <KrTimeField
                  value={r.end_time}
                  onChange={(value) => props.onUpdateRow(idx, { end_time: value })}
                  step={1}
                  minTime={minTime}
                  maxTime={maxTime}
                />

                <button
                  className={styles.remove}
                  type="button"
                  onClick={() => props.onRemoveRow(idx)}
                  title="Remover"
                  aria-label={`Remover horário ${idx + 1} de ${props.dayLabel}`}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.dayActions}>
        <button
          type="button"
          className={styles.addIconBtn}
          onClick={props.onAddRow}
          disabled={isBlockedForStaff}
          title="Adicionar horário"
          aria-label={`Adicionar horário para ${props.dayLabel}`}
        >
          +
        </button>
      </div>
    </div>
  );
}