"use client";

import { useMemo, type CSSProperties } from "react";

type DomainEvent = {
  id: string;
  title?: string;
  startLocal: string;
  endLocal: string;
  status: string;
  staffId?: string | null;
  staffName?: string | null;
  serviceId?: string | null;
  serviceName?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
};

type StaffItem = {
  id: string;
  name: string;
  color_hex?: string | null;
};

type Props = {
  staff: StaffItem[];
  eventsByStaff: Map<string, DomainEvent[]>;
  getStaffColor: (staffId?: string, staffName?: string) => string;
  selectedId?: string | null;
  onEventClick?: (event: DomainEvent) => void;
  dayStartMinutes?: number;
  dayEndMinutes?: number;
};

type FragmentRowProps = {
  hour: string;
  staff: StaffItem[];
  eventsByStaff: Map<string, DomainEvent[]>;
  getStaffColor: (staffId?: string, staffName?: string) => string;
  selectedId?: string | null;
  onEventClick?: (event: DomainEvent) => void;
};

function buildHourRows(startMin: number, endMin: number): string[] {
  const rows: string[] = [];
  const startHour = Math.floor(startMin / 60);
  const endHour = Math.ceil(endMin / 60);
  for (let hour = startHour; hour < endHour; hour++) {
    rows.push(`${String(hour).padStart(2, "0")}:00`);
  }
  return rows;
}

function eventStartsInHour(startLocal: string, hour: string): boolean {
  return startLocal.slice(11, 13) === hour.slice(0, 2);
}

function buildEventKey(ev: DomainEvent): string {
  return [
    String(ev.id),
    String(ev.startLocal ?? ""),
    String(ev.endLocal ?? ""),
    String(ev.staffId ?? ""),
  ].join("__");
}

function formatEventTime(ev: DomainEvent): string {
  return `${ev.startLocal.slice(11, 16)} – ${ev.endLocal.slice(11, 16)}`;
}

export default function DesktopDayByStaff({
  staff,
  eventsByStaff,
  getStaffColor,
  selectedId,
  onEventClick,
  dayStartMinutes = 9 * 60,
  dayEndMinutes = 18 * 60,
}: Props) {
  const hourRows = useMemo(
    () => buildHourRows(dayStartMinutes, dayEndMinutes),
    [dayStartMinutes, dayEndMinutes]
  );

  return (
    <div className="krSplitDay">
      <div
        className="krSplitDay__grid"
        style={{
          gridTemplateColumns: `76px repeat(${staff.length}, minmax(240px, 1fr))`,
        }}
      >
        <div className="krSplitDay__corner" />

        {staff.map((member) => {
          const headColor = getStaffColor(member.id, member.name);

          return (
            <div
              key={member.id}
              className="krSplitDay__staffHead"
              style={{ "--kr-split-staff": headColor } as CSSProperties}
            >
              <span
                className="krSplitDay__staffDot"
                style={{ backgroundColor: headColor }}
              />
              <span className="krSplitDay__staffName">{member.name}</span>
            </div>
          );
        })}

        {hourRows.map((hour) => (
          <FragmentRow
            key={hour}
            hour={hour}
            staff={staff}
            eventsByStaff={eventsByStaff}
            getStaffColor={getStaffColor}
            selectedId={selectedId}
            onEventClick={onEventClick}
          />
        ))}
      </div>
    </div>
  );
}

function FragmentRow({
  hour,
  staff,
  eventsByStaff,
  getStaffColor,
  selectedId,
  onEventClick,
}: FragmentRowProps) {
  return (
    <>
      <div className="krSplitDay__timeCell">{hour}</div>

      {staff.map((member) => {
        const events = (eventsByStaff.get(member.id) ?? []).filter((ev) =>
          eventStartsInHour(ev.startLocal, hour)
        );

        return (
          <div key={`${member.id}-${hour}`} className="krSplitDay__slotCell">
            <div className="krSplitDay__slotCellInner">
              {events.map((ev) => {
                const staffColor = getStaffColor(
                  ev.staffId ?? member.id,
                  ev.staffName ?? member.name
                );

                const eventKey = buildEventKey(ev);
                const isSelected = selectedId === String(ev.id);

                return (
                  <button
                    key={eventKey}
                    type="button"
                    className={`krSplitDay__event ${isSelected ? "isSelected" : ""}`}
                    onClick={() => onEventClick?.(ev)}
                    style={{ "--kr-split-staff": staffColor } as CSSProperties}
                    title={`${ev.serviceName ?? "Serviço"} · ${formatEventTime(ev)}`}
                  >
                    <div className="krSplitDay__eventAccent" />

                    <div className="krSplitDay__eventBody">
                      <div className="krSplitDay__eventMain">
                        {ev.serviceName ?? ev.title ?? "Serviço"} {formatEventTime(ev)}
                      </div>

                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}