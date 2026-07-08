import type { DemandHeatmapCellDTO } from "@/features/finance/demand-occupancy.api";

type Props = {
  cells: DemandHeatmapCellDTO[];
};

const WEEKDAY_LABELS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function getCellToneClass(intensity: number, bookings: number) {
  if (bookings <= 0) return "krDemandHeatmap__cell--empty";
  if (intensity >= 80) return "krDemandHeatmap__cell--strong";
  if (intensity >= 55) return "krDemandHeatmap__cell--good";
  if (intensity >= 30) return "krDemandHeatmap__cell--mid";
  return "krDemandHeatmap__cell--low";
}

export default function OccupancyHeatmap({ cells }: Props) {
  const hours = Array.from(new Set(cells.map((cell) => cell.hour))).sort((a, b) => a - b);

  return (
    <div className="krDemandHeatmap">
      <div className="krDemandHeatmap__legend">
        <span>Menos procura</span>
        <div className="krDemandHeatmap__legendScale">
          <span className="krDemandHeatmap__legendSwatch krDemandHeatmap__cell--empty" />
          <span className="krDemandHeatmap__legendSwatch krDemandHeatmap__cell--low" />
          <span className="krDemandHeatmap__legendSwatch krDemandHeatmap__cell--mid" />
          <span className="krDemandHeatmap__legendSwatch krDemandHeatmap__cell--good" />
          <span className="krDemandHeatmap__legendSwatch krDemandHeatmap__cell--strong" />
        </div>
        <span>Mais procura</span>
      </div>

      <div className="krDemandHeatmap__grid">
        <div className="krDemandHeatmap__row krDemandHeatmap__row--header">
          <div className="krDemandHeatmap__corner">Dia / Hora</div>
          {hours.map((hour) => (
            <div key={hour} className="krDemandHeatmap__headerCell">
              {String(hour).padStart(2, "0")}:00
            </div>
          ))}
        </div>

        {WEEKDAY_LABELS.map((weekdayLabel, weekdayOffset) => {
          const weekdayIndex = weekdayOffset + 1;

          return (
            <div key={weekdayLabel} className="krDemandHeatmap__row">
              <div className="krDemandHeatmap__weekday">{weekdayLabel}</div>

              {hours.map((hour) => {
                const cell = cells.find(
                  (item) => item.weekdayIndex === weekdayIndex && item.hour === hour,
                );

                const bookings = cell?.bookings ?? 0;
                const intensity = cell?.intensity ?? 0;

                return (
                  <div
                    key={`${weekdayIndex}-${hour}`}
                    className={`krDemandHeatmap__cell ${getCellToneClass(intensity, bookings)}`}
                    title={`${weekdayLabel} ${String(hour).padStart(2, "0")}:00 · ${bookings} marcações`}
                  >
                    <span className="krDemandHeatmap__cellValue">{bookings}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}