import { useEffect, useMemo, useState } from "react";
import type { CalendarEventDomain } from "../calendar.types";
import { useCalendarWeek, clearCalendarWeekCache } from "./useCalendarWeek";
import { getAdminAppointmentsRange } from "@/lib/api/endpoints/admin/appointments";

export function useCalendarEvents(args: {
  viewType: "dayGridMonth" | "timeGridWeek" | "timeGridDay";
  staffFilterId: string;
  rangeStartDay: string;
  rangeEndDay: string;
  weekStartDay: string;
  weekRefreshKey: number;
}) {
  const { viewType, staffFilterId, rangeStartDay, rangeEndDay, weekStartDay, weekRefreshKey } = args;

  // week hook (sempre sem staffId no BE)
  const week = useCalendarWeek(weekStartDay, undefined, 7, true, weekRefreshKey);

  const [rangeLoading, setRangeLoading] = useState(false);
  const [domainEvents, setDomainEvents] = useState<CalendarEventDomain[]>([]);

  // FE staff filter
  const weekEvents = useMemo(() => {
    if (!staffFilterId) return week.events;
    return week.events.filter((e) => e.staffId === staffFilterId);
  }, [week.events, staffFilterId]);

  // Week/Day
  useEffect(() => {
    if (viewType === "dayGridMonth") return;
    setDomainEvents(weekEvents);
  }, [viewType, weekEvents]);

  // Month range
  useEffect(() => {
    if (viewType !== "dayGridMonth") return;
    if (!rangeStartDay || !rangeEndDay) return;

    const ac = new AbortController();
    setRangeLoading(true);

    getAdminAppointmentsRange({
      start_day: rangeStartDay,
      end_day: rangeEndDay,
      staff_id: staffFilterId || undefined,
      signal: ac.signal,
    })
      .then((res) => {
        const mapped: CalendarEventDomain[] = (res.events ?? []).map((a) => ({
          id: a.id,
          title: a.service_name ?? a.service_id ?? "Serviço",
          startLocal: a.starts_at_local,
          endLocal: a.ends_at_local,
          status: a.status,
          staffId: a.staff_id,
          staffName: a.staff_name ?? null,
          serviceId: a.service_id ?? null,
          serviceName: a.service_name ?? null,
        }));
        setDomainEvents(mapped);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        console.error("[useCalendarEvents] Month range fetch failed:", e);
        setDomainEvents([]);
      })
      .finally(() => setRangeLoading(false));

    return () => ac.abort();
  }, [viewType, rangeStartDay, rangeEndDay, staffFilterId]);

  const loading = viewType === "dayGridMonth" ? rangeLoading : week.loading;
  const loadedOnce = week.loadedOnce; // bom o suficiente para o teu skeleton

  function refreshWeekHard() {
    clearCalendarWeekCache();
  }

  return {
    staffAll: week.staff,
    domainEvents,
    loading,
    loadedOnce,
    timezone: week.timezone,
    workingSpans: week.workingSpans,
    refreshWeekHard,
 };
}