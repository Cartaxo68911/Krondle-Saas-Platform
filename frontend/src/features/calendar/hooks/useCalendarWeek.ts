import { useEffect, useRef, useState } from "react";
import type { CalendarEventDomain } from "../calendar.types";
import type { CalendarExceptionLike } from "../calendar.api";
import {
  fetchCalendarWeek,
  type StaffOption,
  type WorkingSpansByStaffByDate,
} from "../calendar.api";

type State = {
  staff: StaffOption[];
  events: CalendarEventDomain[];
  timezone: string | null;
  workingSpans: WorkingSpansByStaffByDate;
  exceptions: CalendarExceptionLike[];
};

const cache = new Map<string, State>(); // cache in-memory por sessão

// ✅ refs estáveis
const EMPTY_STAFF: StaffOption[] = [];
const EMPTY_EVENTS: CalendarEventDomain[] = [];
const EMPTY_WORKING: WorkingSpansByStaffByDate = {};
const EMPTY_EXCEPTIONS: CalendarExceptionLike[] = [];


export function clearCalendarWeekCache() {
  cache.clear();
}

export function useCalendarWeek(
  startDay: string,
  staffId?: string,
  numDays: number = 7,
  enabled: boolean = true,
  refreshKey: number = 0
) {
  const [staff, setStaff] = useState<StaffOption[]>(EMPTY_STAFF);
  const [events, setEvents] = useState<CalendarEventDomain[]>(EMPTY_EVENTS);
  const [timezone, setTimezone] = useState<string | null>(null);
  const [workingSpans, setWorkingSpans] = useState<WorkingSpansByStaffByDate>(EMPTY_WORKING);
  const [exceptions, setExceptions] = useState<CalendarExceptionLike[]>(EMPTY_EXCEPTIONS);

  const [loading, setLoading] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  
 

  useEffect(() => {
    if (!enabled || !startDay) {
      abortRef.current?.abort();
      return;
    }

    const key = `${startDay}|${numDays}|${staffId ?? ""}`;

    // ✅ 1) cache instantâneo
    const cached = cache.get(key);
    if (cached) {
      setStaff(cached.staff);
      setEvents(cached.events);
      setTimezone(cached.timezone);
      setWorkingSpans(cached.workingSpans);
      setExceptions(cached.exceptions ?? EMPTY_EXCEPTIONS);

      setLoadedOnce(true);
      setLoading(false);
      setError(null);
      return;
    }

    // ✅ 2) cancela request anterior
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setLoading(true);
    setError(null);

    fetchCalendarWeek({ startDay, staffId, numDays, signal: ac.signal })
      .then((d) => {
        if (ac.signal.aborted) return;

        const next: State = {
          staff: d.staff,
          events: d.events,
          timezone: d.timezone ?? null,
          workingSpans: d.workingSpans ?? EMPTY_WORKING,
          exceptions: d.exceptions ?? EMPTY_EXCEPTIONS,
        };

        setStaff(next.staff);
        setEvents(next.events);
        setTimezone(next.timezone);
        setWorkingSpans(next.workingSpans);
        setExceptions(next.exceptions);

        cache.set(key, next);
      })
      .catch((e) => {
        if (ac.signal.aborted) return;
        console.error("[useCalendarWeek] ERROR", e);

        setStaff(EMPTY_STAFF);
        setEvents(EMPTY_EVENTS);
        setTimezone(null);
        setWorkingSpans(EMPTY_WORKING);
        setExceptions(EMPTY_EXCEPTIONS);

        setError(e instanceof Error ? e.message : "Falha a carregar calendário");
      })
      .finally(() => {
        if (ac.signal.aborted) return;
        setLoading(false);
        setLoadedOnce(true);
      });

    return () => {
      ac.abort();
    };
  }, [enabled, startDay, staffId, numDays, refreshKey]);

  if (!enabled) {
    return {
      staff: EMPTY_STAFF,
      events: EMPTY_EVENTS,
      timezone: null,
      workingSpans: EMPTY_WORKING,
      loading: false,
      loadedOnce: true,
      error: null,
      exceptions: EMPTY_EXCEPTIONS,
    };
  }

  return { staff, events, timezone, workingSpans, exceptions, loading, loadedOnce, error };
}

export function patchWeekCacheAppointmentStatus(apptId: string, status: "confirmed" | "cancelled") {
  for (const [key, state] of cache.entries()) {
    const idx = state.events.findIndex((e) => e.id === apptId);
    if (idx === -1) continue;

    const nextEvents = state.events.slice();
    nextEvents[idx] = { ...nextEvents[idx], status };

    cache.set(key, { ...state, events: nextEvents });
  }
}