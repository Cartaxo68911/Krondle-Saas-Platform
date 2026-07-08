"use client";

import type { StaffHeatmapCellDTO } from "@/features/finance/staff-performance.api";

type Props = {
  cells: StaffHeatmapCellDTO[];
};

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const HEATMAP_HOURS = Array.from({ length: 13 }, (_, index) => index + 8);

function getHeatmapMap(cells: StaffHeatmapCellDTO[]) {
  const map = new Map<string, number>();

  for (const cell of cells) {
    map.set(`${cell.weekday}-${cell.hour}`, cell.count);
  }

  return map;
}

function getHeatmapLevel(value: number, max: number) {
  if (value <= 0 || max <= 0) return "is-empty";

  const ratio = value / max;

  if (ratio >= 0.8) return "is-level4";
  if (ratio >= 0.55) return "is-level3";
  if (ratio >= 0.3) return "is-level2";
  return "is-level1";
}

export default function StaffHeatmap({ cells }: Props) {
  const valueMap = getHeatmapMap(cells);
  const max = Math.max(...cells.map((cell) => cell.count), 0);

  return (
    <div className="krStaffHeatmap">
      <div className="krStaffHeatmap__header">
        <div className="krStaffHeatmap__legend">
          <span className="krStaffHeatmap__legendLabel">Menos atividade</span>

          <div className="krStaffHeatmap__legendScale" aria-hidden="true">
            <span className="krStaffHeatmap__legendCell is-empty" />
            <span className="krStaffHeatmap__legendCell is-level1" />
            <span className="krStaffHeatmap__legendCell is-level2" />
            <span className="krStaffHeatmap__legendCell is-level3" />
            <span className="krStaffHeatmap__legendCell is-level4" />
          </div>

          <span className="krStaffHeatmap__legendLabel">Mais atividade</span>
        </div>
      </div>

      <div className="krStaffHeatmap__gridWrap">
        <div className="krStaffHeatmap__top">
          <div />
          {HEATMAP_HOURS.map((hour) => (
            <span key={hour} className="krStaffHeatmap__hour">
              {String(hour).padStart(2, "0")}h
            </span>
          ))}
        </div>

        <div className="krStaffHeatmap__body">
          {WEEKDAY_LABELS.map((label, weekday) => (
            <div key={label} className="krStaffHeatmap__row">
              <span className="krStaffHeatmap__weekday">{label}</span>

              {HEATMAP_HOURS.map((hour) => {
                const value = valueMap.get(`${weekday}-${hour}`) ?? 0;
                const level = getHeatmapLevel(value, max);

                return (
                  <div
                    key={`${weekday}-${hour}`}
                    className={`krStaffHeatmap__cell ${level}`}
                    title={`${label} • ${String(hour).padStart(2, "0")}:00 — ${value} marcações`}
                  >
                    <span className="krStaffHeatmap__cellValue">
                      {value > 0 ? value : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}