"use client";

import styles from "./WorkingHours.module.css";
import WorkingHoursDayColumn from "./WorkingHoursDayColumn";
import type { RowUI } from "./WorkingHoursPanel";

type Props = {
  mode: "business" | "staff";
  rowsByDay: Record<number, RowUI[]>;
  businessRows: RowUI[];
  onAddRow: (weekday: number) => void;
  onUpdateRow: (weekday: number, idx: number, patch: Partial<RowUI>) => void;
  onRemoveRow: (weekday: number, idx: number) => void;
};

const WEEKDAYS_PT = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
];

const GROUPS = [
  {
    key: "weekdays",
    title: "Dias úteis",
    days: [0, 1, 2, 3, 4],
  },
  {
    key: "weekend",
    title: "Fim de semana",
    days: [5, 6],
  },
] as const;

export default function WorkingHoursWeeklyGrid(props: Props) {
  return (
    <div className={styles.weekStack}>
      {GROUPS.map((group) => (
        <section key={group.key} className={styles.weekGroup}>
          <div className={styles.weekGroupHead}>
            <div className={styles.weekGroupTitle}>{group.title}</div>
          </div>

          <div className={styles.weekGroupBody}>
            {group.days.map((wd) => {
              const list = props.rowsByDay[wd] || [];
              const businessSpansForDay = props.businessRows.filter((r) => r.weekday === wd);

              return (
                <WorkingHoursDayColumn
                  key={wd}
                  weekday={wd}
                  dayLabel={WEEKDAYS_PT[wd]}
                  mode={props.mode}
                  rows={list}
                  businessSpansForDay={businessSpansForDay}
                  onAddRow={() => props.onAddRow(wd)}
                  onUpdateRow={(idx, patch) => props.onUpdateRow(wd, idx, patch)}
                  onRemoveRow={(idx) => props.onRemoveRow(wd, idx)}
                />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}