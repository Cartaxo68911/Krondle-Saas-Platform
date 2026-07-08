"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import FullCalendar from "@/components/calendar/FullCalendarClient";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { EventContentArg } from "@fullcalendar/core";
import allLocales from "@fullcalendar/core/locales-all";
import { eventClassNames } from "@/lib/utils/calendarEventClassNames";

import "@/styles/fullcalendar-krondle.css";

import { EventDetailsModal, type EventDetails } from "@/components/calendar/EventDetailsModal";
import { NewAppointmentModal } from "@/components/calendar/NewAppointmentModal";
import DesktopDayByStaff from "@/components/calendar/DesktopDayByStaff";

import { getAdminServices } from "@/lib/api/endpoints/admin/services";
import { getAdminStaffServices } from "@/lib/api/endpoints/admin/staff";
import { getAdminAppointmentsRange } from "@/lib/api/endpoints/admin/appointments";

import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import { KrFab } from "@/components/ui/KrFab";

import { clearCalendarWeekCache } from "@/features/calendar/hooks/useCalendarWeek";
import { useCalendarController } from "@/features/calendar/hooks/useCalendarController";
import { useCalendarData } from "@/features/calendar/hooks/useCalendarData";
import { useAppointmentActions } from "@/features/calendar/hooks/useAppointmentActions";
import { useNewAppointmentFlow, type CreatePayload } from "@/features/calendar/hooks/useNewAppointmentFlow";
import { addMinutes, toLocalNaiveISO } from "@/features/calendar/calendar.utils";
import { useStaffColors } from "@/features/calendar/hooks/useStaffColors";

import "@/styles/calendar-counters.css";

/* =========================================================
   Types
========================================================= */

type FCEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  classNames?: string[];
  extendedProps?: Record<string, any>;
};

type ServiceOpt = {
  id: string;
  name: string;
  durationMin: number;
  bufferMin?: number | null;
};

/* =========================================================
   Small UI
========================================================= */

function CalendarSkeleton() {
  return (
    <div className="animate-pulse space-y-3">
      <div className="h-6 w-48 rounded bg-white/10" />
      <div className="h-10 rounded bg-white/5" />
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="h-6 rounded bg-white/10" />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 * 10 }).map((_, i) => (
          <div key={i} className="h-10 rounded bg-white/5" />
        ))}
      </div>
    </div>
  );
}

function ymd(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

/* =========================================================
   Page
========================================================= */

export default function CalendarPage() {
  /* -----------------------------
     Filters
  ------------------------------ */
  const [staffId, setStaffId] = useState<string>("");

  /* -----------------------------
     Calendar controller
  ------------------------------ */
  const controller = useCalendarController();

  /* -----------------------------
     Refresh key
  ------------------------------ */
  const [weekRefreshKey, setWeekRefreshKey] = useState(0);

  /* -----------------------------
     Calendar data
  ------------------------------ */
  const data = useCalendarData({
    viewType: controller.viewType,
    staffFilterId: staffId,
    rangeStartDay: controller.visibleRange.startDay,
    rangeEndDay: controller.visibleRange.endDay,
    weekStartDay: controller.weekStartDay,
    weekRefreshKey,
  });

  const loading = data.loading;
  const loadedOnce = data.loadedOnce;

  /* -----------------------------
     Staff filter side-effects
  ------------------------------ */
  const [selected, setSelected] = useState<EventDetails | null>(null);
  const { getStaffColor } = useStaffColors(data.staffAll);

  useEffect(() => {
    setSelected(null);
    setWeekRefreshKey((x) => x + 1);
    clearCalendarWeekCache();
  }, [staffId]);

  const staffFilterOptions: KrSelectOption[] = useMemo(() => {
    return [
      { value: "", label: "Todos" },
      ...data.staffAll.map((s) => ({ value: s.id, label: s.name })),
    ];
  }, [data.staffAll]);

  const mobileViewOptions: KrSelectOption[] = useMemo(
    () => [
      { value: "dayGridMonth", label: "Mês" },
      { value: "timeGridDay", label: "Dia" },
    ],
    []
  );

  const showSplitDayByStaff =
    !controller.isMobile &&
    controller.viewType === "timeGridDay";

  // Clear FullCalendar API ref when custom view is active (prevents stale nav calls)
  useEffect(() => {
    if (showSplitDayByStaff) {
      controller.calApiRef.current = null;
    }
  }, [showSplitDayByStaff, controller.calApiRef]);

  const splitDayStaff = useMemo(() => {
    const all = [...data.staffAll].sort((a, b) => a.name.localeCompare(b.name));
    if (staffId) return all.filter((s) => s.id === staffId);
    return all;
  }, [data.staffAll, staffId]);

  /* -----------------------------
     Services list
  ------------------------------ */
  const [services, setServices] = useState<ServiceOpt[]>([]);

  useEffect(() => {
    const ac = new AbortController();

    getAdminServices({ signal: ac.signal })
      .then((list) => {
        const mapped: ServiceOpt[] = (list ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          durationMin: s.duration_min,
          bufferMin: s.buffer_min ?? null,
        }));
        setServices(mapped);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        console.error("Services fetch failed:", e);
        setServices([]);
      });

    return () => ac.abort();
  }, []);

  const fetchServicesForStaff = useCallback(async (staffId: string, signal?: AbortSignal) => {
    const res = await getAdminStaffServices({ staff_id: staffId, signal });

    return (res.services ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      durationMin: s.duration_min,
      bufferMin: s.buffer_min ?? null,
    }));
  }, []);

  /* -----------------------------
     Appointment actions
  ------------------------------ */
  const onAfterServerSuccess = useCallback(() => {
    clearCalendarWeekCache();
    setWeekRefreshKey((x) => x + 1);
    window.dispatchEvent(new CustomEvent("krondle:appointments-changed"));
  }, []);

  const actions = useAppointmentActions({
    setDomainEvents: data.setDomainEvents,
    setSelected,
    onAfterServerSuccess,
  });

  /* -----------------------------
     New appointment flow
  ------------------------------ */
  const flow = useNewAppointmentFlow({
    viewType: controller.viewType,
    staffId,
    workingSpans: data.workingSpans as any,
    staffAll: data.staffAll,
    services: services.map((s) => ({ id: s.id, name: s.name })),
    domainEvents: data.domainEvents,
    setDomainEvents: data.setDomainEvents,
    onAfterServerSuccess,

    onNeedWeekForDate: (d: Date) => {
      const monday = new Date(d);
      const dow = monday.getDay();
      const diff = dow === 0 ? -6 : 1 - dow;
      monday.setDate(monday.getDate() + diff);
      monday.setHours(0, 0, 0, 0);

      const sd = ymd(monday);

      if (controller.weekStartDay !== sd) {
        controller.setWeekStartDay(sd);
        setWeekRefreshKey((k) => k + 1);
      }
    },
  });

  /* -----------------------------
     FullCalendar event mapping
  ------------------------------ */
  const fcEvents: FCEvent[] = useMemo(() => {
    return data.domainEvents
      .filter((e) => e.status !== "cancelled")
      .map((e) => ({
        id: e.id,
        title: e.serviceName ?? e.serviceId ?? "Serviço",
        start: e.startLocal,
        end: e.endLocal,
        classNames: ["ev-confirmed", selected?.id === e.id ? "ev-selected" : ""].filter(Boolean),
        extendedProps: {
          status: e.status,
          staff_id: e.staffId,
          staff_name: e.staffName,
          service_id: e.serviceId,
          service_name: e.serviceName,
          customer_name: e.customerName,
          customer_phone: e.customerPhone,
        },
      }));
  }, [data.domainEvents, selected?.id]);

  const splitDayEventsByStaff = useMemo(() => {
    const map = new Map<string, typeof data.domainEvents>();

    for (const staff of splitDayStaff) {
      map.set(staff.id, []);
    }

    for (const ev of data.domainEvents) {
      if (ev.status === "cancelled") continue;
      if (!ev.staffId) continue;

      const list = map.get(ev.staffId);
      if (list) list.push(ev);
    }

    return map;
  }, [data.domainEvents, splitDayStaff]);

  const eventContent = useCallback((arg: EventContentArg): { domNodes: Node[] } => {
    const ex: any = arg?.event?.extendedProps ?? {};
    const service = String(ex?.service_name || arg?.event?.title || "Serviço");

    const start = arg?.event?.start;
    const end = arg?.event?.end;

    const fmt = (d?: Date | null) =>
      d
        ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
        : "";

    const showTime = arg.view.type === "timeGridDay";
    const timeText = showTime && start && end ? ` ${fmt(start)} – ${fmt(end)}` : "";
    const label = `${service}${timeText}`;

    const span = document.createElement("span");
    span.className = "kr-ev-label";
    span.textContent = label;

    return { domNodes: [span] };
  }, []);

  const openEventDetails = useCallback(
    (eventLike: {
      id: string;
      title?: string;
      startLocal?: string;
      endLocal?: string;
      status?: string | null;
      staffId?: string | null;
      staffName?: string | null;
      serviceId?: string | null;
      serviceName?: string | null;
      customerName?: string | null;
      customerPhone?: string | null;
    }) => {
      const staffColor = eventLike.staffId
        ? getStaffColor(eventLike.staffId, eventLike.staffName ?? undefined)
        : undefined;

      setSelected({
        id: String(eventLike.id),
        title: String(eventLike.serviceName ?? eventLike.title ?? "Serviço"),
        startLocal: String(eventLike.startLocal ?? ""),
        endLocal: String(eventLike.endLocal ?? ""),
        status: eventLike.status ?? null,
        staffId: eventLike.staffId ?? null,
        staffName: eventLike.staffName ?? null,
        serviceId: eventLike.serviceId ?? null,
        serviceName: eventLike.serviceName ?? null,
        customerName: eventLike.customerName ?? null,
        customerPhone: eventLike.customerPhone ?? null,
        color: staffColor,
      });
    },
    [getStaffColor]
  );

  const onEventClick = useCallback(
    (arg: any) => {
      const ev = arg?.event;
      if (!ev) return;

      const ex = (ev.extendedProps ?? {}) as any;

      openEventDetails({
        id: String(ev.id),
        title: String(ev.title ?? "Serviço"),
        startLocal: String(ev.startStr ?? ""),
        endLocal: String(ev.endStr ?? ""),
        status: ex?.status ?? null,
        staffId: ex?.staff_id ?? null,
        staffName: ex?.staff_name ?? null,
        serviceId: ex?.service_id ?? null,
        serviceName: ex?.service_name ?? null,
        customerName: ex?.customer_name ?? null,
        customerPhone: ex?.customer_phone ?? null,
      });
    },
    [openEventDetails]
  );

  /* -----------------------------
     Stats base day
     - mês -> hoje
     - semana -> hoje
     - dia -> dia focado
  ------------------------------ */
  const statsBaseDay = useMemo(() => {
    if (controller.viewType === "dayGridMonth" || controller.viewType === "timeGridWeek") {
      return ymd(new Date());
    }

    return ymd(new Date(controller.focusDate));
  }, [controller.viewType, controller.focusDate]);

  /* -----------------------------
     Stats source
  ------------------------------ */
  const [statsEvents, setStatsEvents] = useState<typeof data.domainEvents>([]);

  useEffect(() => {
    if (!statsBaseDay) return;

    const ac = new AbortController();

    const d = new Date(`${statsBaseDay}T00:00:00`);
    const next = new Date(d);
    next.setDate(d.getDate() + 1);
    const endDay = ymd(next);

    getAdminAppointmentsRange({
      start_day: statsBaseDay,
      end_day: endDay,
      staff_id: staffId || undefined,
      signal: ac.signal,
    })
      .then((res) => {
        const mapped = (res.events ?? []).map((a) => ({
          id: a.id,
          title: a.service_name ?? a.service_id ?? "Serviço",
          startLocal: a.starts_at_local,
          endLocal: a.ends_at_local,
          status: a.status,
          staffId: a.staff_id,
          staffName: a.staff_name ?? null,
          serviceId: a.service_id ?? null,
          serviceName: a.service_name ?? null,
          customerName: a.customer_name ?? null,
          customerPhone: a.customer_phone ?? null,
        }));
        setStatsEvents(mapped);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        console.error("[CalendarPage] stats fetch failed:", e);
        setStatsEvents([]);
      });

    return () => ac.abort();
  }, [statsBaseDay, staffId]);

  /* -----------------------------
     Stats cards
  ------------------------------ */
  const todayStats = useMemo(() => {
    if (!statsBaseDay) {
      return {
        total: 0,
        confirmed: 0,
        cancelled: 0,
        nextTime: null as string | null,
        nextService: null as string | null,
        nextStaff: null as string | null,
        nextLabel: null as string | null,
      };
    }

    const dayEvents = statsEvents.filter((e) => e.startLocal.startsWith(statsBaseDay));
    const confirmed = dayEvents.filter((e) => e.status === "confirmed");
    const cancelled = dayEvents.filter((e) => e.status === "cancelled");

    let nextTime: string | null = null;
    let nextService: string | null = null;
    let nextStaff: string | null = null;
    let nextLabel: string | null = null;

    const now = new Date();
    const nowStr = `${ymd(now)}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(
      2,
      "0"
    )}`;

    const sorted = [...confirmed].sort((a, b) => a.startLocal.localeCompare(b.startLocal));

    if (sorted.length > 0) {
      const isTodayBase = statsBaseDay === ymd(now);
      const upcoming = isTodayBase ? sorted.filter((e) => e.startLocal > nowStr) : sorted;

      if (isTodayBase && upcoming.length > 0) {
        const next = upcoming[0];
        nextTime = next.startLocal.split("T")[1]?.slice(0, 5) ?? null;
        nextService = next.serviceName ?? null;
        nextStaff = next.staffName ?? null;
        nextLabel = "Próxima";
      } else {
        const last = sorted[sorted.length - 1];
        nextTime = last.startLocal.split("T")[1]?.slice(0, 5) ?? null;
        nextService = last.serviceName ?? null;
        nextStaff = last.staffName ?? null;
        nextLabel = "Última do dia";
      }
    }

    return {
      total: dayEvents.length,
      confirmed: confirmed.length,
      cancelled: cancelled.length,
      nextTime,
      nextService,
      nextStaff,
      nextLabel,
    };
  }, [statsEvents, statsBaseDay]);

  const currentPeriodLabel = useMemo(() => {
    switch (controller.viewType) {
      case "dayGridMonth":
        return "Mês atual";
      case "timeGridWeek":
        return "Semana atual";
      case "timeGridDay":
        return "Hoje";
      default:
        return "Atual";
    }
  }, [controller.viewType]);

  /* -----------------------------
     Dynamic calendar time bounds
  ------------------------------ */
  const calendarTimeBounds = useMemo(() => {
    const DEFAULT_MIN = 9 * 60;  // 09:00
    const DEFAULT_MAX = 18 * 60; // 18:00

    const toMin = (s: string) => {
      const parts = (s || "").split(":");
      return (parseInt(parts[0]) || 0) * 60 + (parseInt(parts[1]) || 0);
    };

    const fromMin = (m: number) => {
      const hh = String(Math.floor(m / 60)).padStart(2, "0");
      const mm = String(m % 60).padStart(2, "0");
      return `${hh}:${mm}:00`;
    };

    // Round down to nearest 30 min
    const floorHalf = (m: number) => Math.floor(m / 30) * 30;
    // Round up to nearest 30 min
    const ceilHalf = (m: number) => Math.ceil(m / 30) * 30;

    let globalMin = DEFAULT_MIN;
    let globalMax = DEFAULT_MAX;
    let found = false;

    // Source 1: businessWorkingHours (business-level schedule)
    for (const bwh of data.businessWorkingHours ?? []) {
      if (bwh.start_time && bwh.end_time) {
        const s = toMin(bwh.start_time);
        const e = toMin(bwh.end_time);
        if (!found) { globalMin = s; globalMax = e; found = true; }
        else { globalMin = Math.min(globalMin, s); globalMax = Math.max(globalMax, e); }
      }
    }

    // Source 2: workingSpans (staff-level per-day spans)
    const ws = data.workingSpans ?? {};
    for (const staffId of Object.keys(ws)) {
      for (const dateKey of Object.keys(ws[staffId])) {
        for (const span of ws[staffId][dateKey] ?? []) {
          const startVal = span?.start ?? (span as any)?.start_time;
          const endVal = span?.end ?? (span as any)?.end_time;
          if (startVal && endVal) {
            const s = toMin(startVal);
            const e = toMin(endVal);
            if (!found) { globalMin = s; globalMax = e; found = true; }
            else { globalMin = Math.min(globalMin, s); globalMax = Math.max(globalMax, e); }
          }
        }
      }
    }

    // Apply rounding
    const minMinutes = floorHalf(globalMin);
    const maxMinutes = ceilHalf(globalMax) + 30; 

    return {
      minMinutes,
      maxMinutes,
      slotMinTime: fromMin(minMinutes),
      slotMaxTime: fromMin(maxMinutes),
      scrollTime: fromMin(minMinutes),
    };
  }, [data.businessWorkingHours, data.workingSpans]);

  /* =========================================================
     Render JSX
  ========================================================= */

  return (
    <div className="px-3 space-y-4">
      {loadedOnce && (
        <div className="krCalCounters">
          <div className="krCalCounters__card krCalCounters__card--accent">
            <div className="krCalCounters__val">{todayStats.total}</div>
            <div className="krCalCounters__label">
              {controller.viewType === "timeGridDay" && statsBaseDay !== ymd(new Date())
                ? "Marcações do dia"
                : "Marcações hoje"}
            </div>
          </div>

          <div className="krCalCounters__card">
            <div className="krCalCounters__val">{todayStats.confirmed}</div>
            <div className="krCalCounters__label">Confirmadas</div>
          </div>

          <div className="krCalCounters__card">
            <div className="krCalCounters__val">{todayStats.cancelled}</div>
            <div className="krCalCounters__label">Canceladas</div>
          </div>

          {staffId && todayStats.nextTime && todayStats.nextLabel && (
            <div className="krCalCounters__card krCalCounters__card--next">
              <div className="krCalCounters__nextTime">{todayStats.nextTime}</div>
              <div className="krCalCounters__label">{todayStats.nextLabel}</div>
              <div className="krCalCounters__nextDetail">{todayStats.nextService ?? "Serviço"}</div>
            </div>
          )}
        </div>
      )}

      {!loadedOnce ? (
        <div className="rounded-2xl border border-[var(--border)] shadow-[var(--shadow)] bg-[var(--panel)] p-4">
          <CalendarSkeleton />
        </div>
      ) : (
        <div className="relative">
          <div className="krCalTop">
            <div className="krCalTop__desktop">
              <div className="krCalTop__left">
                <button className="krCalTop__icon" onClick={controller.goPrev} aria-label="Anterior">
                  ‹
                </button>
                <button className="krCalTop__icon" onClick={controller.goNext} aria-label="Seguinte">
                  ›
                </button>
                <button className="krCalTop__btn" onClick={controller.goToday}>
                  {currentPeriodLabel}
                </button>

                <div className="krCalTop__filter">
                  <KrSelect
                    value={staffId}
                    options={staffFilterOptions}
                    onChange={(v) => setStaffId(v)}
                    placeholder="Staff: Todos"
                    portal
                  />
                </div>
              </div>

              <div className="krCalTop__title">{controller.title}</div>

              <div className="krCalTop__seg">
                <button
                  className={`krCalTop__segBtn ${controller.viewType === "dayGridMonth" ? "isOn" : ""}`}
                  onClick={() => controller.setView("dayGridMonth")}
                  type="button"
                >
                  Mês
                </button>

                <button
                  className={`krCalTop__segBtn ${controller.viewType === "timeGridWeek" ? "isOn" : ""}`}
                  onClick={() => controller.setView("timeGridWeek")}
                  type="button"
                >
                  Semana
                </button>

                <button
                  className={`krCalTop__segBtn ${controller.viewType === "timeGridDay" ? "isOn" : ""}`}
                  onClick={() => controller.setView("timeGridDay")}
                  type="button"
                >
                  Dia
                </button>
              </div>
            </div>

            <div className="krCalTop__mobile">
              <div className="krCalTop__row1">
                <button className="krCalTop__icon" onClick={controller.goPrev} aria-label="Anterior">
                  ‹
                </button>

                <div className="krCalTop__title">{controller.title}</div>

                <button className="krCalTop__icon" onClick={controller.goNext} aria-label="Seguinte">
                  ›
                </button>
              </div>

              <div className="krCalTop__row2">
                {controller.viewType === "timeGridDay" && (
                  <button className="krCalTop__btn" onClick={controller.goToday}>
                    Hoje
                  </button>
                )}

                <div className="krCalTop__filter krCalTop__filter--mobile">
                  <KrSelect
                    value={controller.viewType}
                    options={mobileViewOptions}
                    onChange={(v) =>
                      controller.setView(v as "dayGridMonth" | "timeGridWeek" | "timeGridDay")
                    }
                    placeholder="Vista"
                    portal
                  />
                </div>

                <div className="krCalTop__filter krCalTop__filter--mobile">
                  <KrSelect
                    value={staffId}
                    options={staffFilterOptions}
                    onChange={(v) => setStaffId(v)}
                    placeholder="Staff: Todos"
                    portal
                  />
                </div>
              </div>
            </div>
          </div>

          <div className={`kr-cal ${loading ? "kr-loading" : ""}`}>
            {showSplitDayByStaff ? (
              <DesktopDayByStaff
                staff={splitDayStaff}
                eventsByStaff={splitDayEventsByStaff}
                getStaffColor={getStaffColor}
                selectedId={selected?.id ?? null}
                onEventClick={(ev) => openEventDetails(ev)}
                dayStartMinutes={calendarTimeBounds.minMinutes}
                dayEndMinutes={calendarTimeBounds.maxMinutes}
              />
            ) : (
              <FullCalendar
                plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
                headerToolbar={false}
                initialView={controller.viewType}
                initialDate={controller.focusDate}
                locales={allLocales}
                locale="pt"
                height="auto"
                expandRows
                fixedWeekCount={false}
                showNonCurrentDates={false}
                stickyHeaderDates
                nowIndicator
                dayMaxEvents={3}
                slotEventOverlap={false}
                eventOrder="start,-duration"
                allDaySlot={false}
                displayEventTime={false}
                slotMinTime={calendarTimeBounds.slotMinTime}
                slotMaxTime={calendarTimeBounds.slotMaxTime}
                slotDuration="00:30:00"
                scrollTime={calendarTimeBounds.scrollTime}
                slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
                datesSet={(arg) => {
                  data.markShouldRestoreScroll();
                  controller.onDatesSet(arg);
                }}
                events={fcEvents}
                eventClassNames={eventClassNames}
                eventClick={onEventClick}
                eventContent={eventContent}
                longPressDelay={220}
                selectLongPressDelay={220}
                eventLongPressDelay={220}
                selectable={!controller.isMobile}
                selectMirror={!controller.isMobile}
                dateClick={controller.isMobile ? undefined : flow.onDateClick}
                select={controller.isMobile ? undefined : flow.onSelect}
                eventDidMount={(info) => {
                  const ex = info.event.extendedProps as any;
                  const color = getStaffColor(ex?.staff_id);
                  info.el.style.setProperty("--kr-staff", color);
                }}
              />
            )}
          </div>

          <div
            className={[
              "pointer-events-none transition-opacity duration-200",
              loading ? "opacity-100" : "opacity-0",
            ].join(" ")}
          >
            <div className="fixed top-3 right-3 z-[60] rounded-full bg-black/50 px-3 py-1 text-xs text-white">
              A atualizar…
            </div>
          </div>
        </div>
      )}

      {controller.isMobile && (
        <KrFab
          ariaLabel="Nova marcação"
          onClick={() => {
            const start = new Date();
            start.setMinutes(0, 0, 0);
            const end = addMinutes(start, 30);

            flow.openDraft({
              startLocal: toLocalNaiveISO(start),
              endLocal: toLocalNaiveISO(end),
              staffId: staffId || null,
            });
          }}
        />
      )}

      <EventDetailsModal
        open={!!selected}
        event={selected}
        onClose={() => setSelected(null)}
        onCancel={actions.onCancel}
        onConfirm={actions.onConfirm}
      />

      <NewAppointmentModal
        open={flow.newOpen}
        draft={flow.newDraft}
        staff={data.staffAll.map((s) => ({ id: s.id, name: s.name }))}
        defaultStaffId={staffId || undefined}
        fetchServicesForStaff={fetchServicesForStaff}
        onClose={flow.close}
        onCreate={(payload: CreatePayload) => flow.create(payload)}
        busyRanges={flow.busyRangesForDraft}
        businessWorkingHours={data.businessWorkingHours}
        workingSpans={data.workingSpans}
        events={data.domainEvents}
        exceptions={data.exceptions}
      />
    </div>
  );
}