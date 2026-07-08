// features/calendar/hooks/useCalendarData.ts
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CalendarEventDomain } from "../calendar.types";
import { clearCalendarWeekCache, useCalendarWeek } from "./useCalendarWeek";
import { getAdminAppointmentsRange } from "@/lib/api/endpoints/admin/appointments";
import { clamp, getCalendarScroller, type ViewType } from "../calendar.utils";
import type { WorkingSpansByStaffByDate } from "../calendar.api";
import type { StaffOption } from "../calendar.api";
import type { CalendarExceptionLike } from "../calendar.api";
import {
  getAdminBusinessWorkingHours,
  type AdminBusinessWorkingHoursDTO,
} from "@/lib/api/endpoints/admin/workinghours";

export function useCalendarData(args: {
  viewType: ViewType;
  staffFilterId: string;
  rangeStartDay: string;
  rangeEndDay: string;
  weekStartDay: string;
  weekRefreshKey: number;
}) {
  const {
    viewType,
    staffFilterId,
    rangeStartDay,
    rangeEndDay,
    weekStartDay,
    weekRefreshKey,
  } = args;

  const week = useCalendarWeek(weekStartDay, undefined, 7, true, weekRefreshKey);

  const [rangeLoading, setRangeLoading] = useState(false);
  const [domainEvents, setDomainEvents] = useState<CalendarEventDomain[]>([]);
  const [businessWorkingHours, setBusinessWorkingHours] = useState<
    AdminBusinessWorkingHoursDTO[]
  >([]);

  // scroll preserve
  const lastScrollTopRef = useRef<number>(0);
  const restoreScrollRef = useRef<boolean>(false);

  const captureScroll = useCallback(() => {
    const sc = getCalendarScroller();
    if (!sc) return;
    lastScrollTopRef.current = sc.scrollTop ?? 0;
  }, []);

  const restoreScroll = useCallback(() => {
    const sc = getCalendarScroller();
    if (!sc) return;
    const max = sc.scrollHeight - sc.clientHeight;
    sc.scrollTop = clamp(lastScrollTopRef.current, 0, Math.max(0, max));
  }, []);

  const weekEvents = useMemo(() => {
    if (!staffFilterId) return week.events;
    return week.events.filter((e) => e.staffId === staffFilterId);
  }, [week.events, staffFilterId]);

  // Business working hours
  useEffect(() => {
    const ac = new AbortController();

    getAdminBusinessWorkingHours({ signal: ac.signal })
      .then((rows) => {
        setBusinessWorkingHours(rows ?? []);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        console.error("[useCalendarData] Business working hours fetch failed:", e);
        setBusinessWorkingHours([]);
      });

    return () => ac.abort();
  }, []);

  // Week/Day => domainEvents = weekEvents
  useEffect(() => {
    if (viewType === "dayGridMonth") return;
    setDomainEvents(weekEvents);
  }, [viewType, weekEvents]);

  // Month => fetch range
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
          customerName: a.customer_name ?? null,
          customerPhone: a.customer_phone ?? null,
        }));
        setDomainEvents(mapped);
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        console.error("[useCalendarData] Month range fetch failed:", e);
        setDomainEvents([]);
      })
      .finally(() => setRangeLoading(false));

    return () => ac.abort();
  }, [viewType, rangeStartDay, rangeEndDay, staffFilterId]);

  const loading = viewType === "dayGridMonth" ? rangeLoading : week.loading;
  const loadedOnce = week.loadedOnce;

  const refreshWeekHard = useCallback(() => {
    clearCalendarWeekCache();
  }, []);

  const hardRefreshWeek = useCallback(() => {
    clearCalendarWeekCache();
    // quem usa este hook deve incrementar weekRefreshKey
  }, []);

  useEffect(() => {
    if (!restoreScrollRef.current) return;
    if (loading) return;

    restoreScrollRef.current = false;
    requestAnimationFrame(() => requestAnimationFrame(() => restoreScroll()));
  }, [loading, domainEvents, restoreScroll]);

  const markShouldRestoreScroll = useCallback(() => {
    captureScroll();
    restoreScrollRef.current = true;
  }, [captureScroll]);

  return {
    // from week
    staffAll: (week.staff ?? []) as StaffOption[],
    timezone: week.timezone,
    workingSpans: (week.workingSpans ?? {}) as WorkingSpansByStaffByDate,
    exceptions: (week.exceptions ?? []) as CalendarExceptionLike[],
    businessWorkingHours,

    // unified events
    domainEvents,
    setDomainEvents,

    loading,
    loadedOnce,

    // scroll hooks
    markShouldRestoreScroll,

    // cache helpers
    refreshWeekHard,
    hardRefreshWeek,
  };
}