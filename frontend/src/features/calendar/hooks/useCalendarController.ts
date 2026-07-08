// features/calendar/hooks/useCalendarController.ts
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DatesSetArg } from "@fullcalendar/core";
import { addDays, clamp, getCalendarScroller, startOfWeekMonday, toYYYYMMDD, type ViewType } from "../calendar.utils";

export type VisibleRange = { startDay: string; endDay: string; startDate: Date; endDate: Date };
export type CalendarController = {
  isMobile: boolean;
  viewType: ViewType;
  focusDate: Date;
  title: string;
  visibleRange: VisibleRange;
  weekStartDay: string;
  setWeekStartDay(sd: string): void;

  // calendar API ref passthrough
  calApiRef: React.MutableRefObject<any>;

  // nav/view actions
  goPrev(): void;
  goNext(): void;
  goToday(): void;
  setView(v: ViewType): void;

  // FullCalendar handler
  onDatesSet(arg: DatesSetArg): void;

  // scroll helpers for timeGrid
  captureScroll(): void;
};

export function useCalendarController() : CalendarController {
  const calApiRef = useRef<any>(null);

  // responsive
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 768px)");
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  // view/focus
  const [viewType, setViewType] = useState<ViewType>(isMobile ? "timeGridDay" : "dayGridMonth");
  const [focusDate, setFocusDate] = useState<Date>(() => new Date());
  const [title, setTitle] = useState("Calendário");

  useEffect(() => {
    // mantém comportamento atual: mobile => day; desktop => month
    setViewType(isMobile ? "timeGridDay" : "dayGridMonth");
  }, [isMobile]);

  // visible range (month endpoint)
  const [visibleRange, setVisibleRange] = useState<VisibleRange>(() => {
    const now = new Date();
    const start = new Date(now);
    const end = addDays(start, 1);
    return { startDay: toYYYYMMDD(start), endDay: toYYYYMMDD(end), startDate: start, endDate: end };
  });

  // week start for week hook
  const [weekStartDay, setWeekStartDay] = useState<string>(() => toYYYYMMDD(startOfWeekMonday(new Date())));

  // Keep title + visibleRange in sync when navigating without FullCalendar
  useEffect(() => {
    // only run if FullCalendar is NOT controlling things
    if (calApiRef.current) return;

    const d = focusDate;
    const monthNames = [
      "janeiro", "fevereiro", "março", "abril", "maio", "junho",
      "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
    ];

    if (viewType === "timeGridDay") {
      const dayNames = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
      setTitle(`${dayNames[d.getDay()]}, ${d.getDate()} de ${monthNames[d.getMonth()]} de ${d.getFullYear()}`);

      const next = addDays(d, 1);
      setVisibleRange({
        startDay: toYYYYMMDD(d),
        endDay: toYYYYMMDD(next),
        startDate: new Date(d),
        endDate: next,
      });
    } else if (viewType === "timeGridWeek") {
      setTitle(`${monthNames[d.getMonth()]} de ${d.getFullYear()}`);
    } else {
      setTitle(`${monthNames[d.getMonth()]} de ${d.getFullYear()}`);
    }
  }, [focusDate, viewType]);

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

  // nav
  const goPrev = useCallback(() => {
    if (calApiRef.current) {
      calApiRef.current.prev();
    } else {
      // manual fallback (e.g. custom split day view)
      setFocusDate((prev) => {
        const d = new Date(prev);
        if (viewType === "timeGridDay") d.setDate(d.getDate() - 1);
        else if (viewType === "timeGridWeek") d.setDate(d.getDate() - 7);
        else d.setMonth(d.getMonth() - 1);
        setWeekStartDay(toYYYYMMDD(startOfWeekMonday(d)));
        return d;
      });
    }
  }, [viewType]);

  const goNext = useCallback(() => {
    if (calApiRef.current) {
      calApiRef.current.next();
    } else {
      setFocusDate((prev) => {
        const d = new Date(prev);
        if (viewType === "timeGridDay") d.setDate(d.getDate() + 1);
        else if (viewType === "timeGridWeek") d.setDate(d.getDate() + 7);
        else d.setMonth(d.getMonth() + 1);
        setWeekStartDay(toYYYYMMDD(startOfWeekMonday(d)));
        return d;
      });
    }
  }, [viewType]);

  const goToday = useCallback(() => {
    if (calApiRef.current) {
      calApiRef.current.today();
    } else {
      const now = new Date();
      setFocusDate(now);
      setWeekStartDay(toYYYYMMDD(startOfWeekMonday(now)));
    }
  }, []);

  const setView = useCallback((v: ViewType) => {
    calApiRef.current?.changeView(v);
    setViewType(v);
  }, []);

  const onDatesSet = useCallback(
    (arg: DatesSetArg) => {
      // mantém comportamento atual
      captureScroll();
      restoreScrollRef.current = true;

      const vt = (arg?.view?.type || "dayGridMonth") as ViewType;
      setViewType(vt);

      const calDate = arg.view.calendar.getDate();
      setFocusDate(new Date(calDate));

      const rs = toYYYYMMDD(arg.start);
      let re = toYYYYMMDD(arg.end);
      if (re === rs) re = toYYYYMMDD(addDays(arg.start, 1));

      setVisibleRange({ startDay: rs, endDay: re, startDate: new Date(arg.start), endDate: new Date(arg.end) });

      calApiRef.current = arg.view.calendar;
      setTitle(arg.view.title);

      if (vt !== "dayGridMonth") {
        const monday = startOfWeekMonday(arg.start);
        const sd = toYYYYMMDD(monday);
        setWeekStartDay((prev) => (prev === sd ? prev : sd));
      }
    },
    [captureScroll]
  );

  // expõe um “restore” automático via side-effects (igual ao page)
  useEffect(() => {
    if (!restoreScrollRef.current) return;
    // o hook de data vai controlar quando “loading” termina e chamar restore se quiser;
    // por agora mantemos simples: o page chama restore via prop, ou implementamos no data hook.
  }, []);

  return {
    isMobile,
    viewType,
    focusDate,
    title,
    visibleRange,
    weekStartDay,
    calApiRef,
    setWeekStartDay,
    goPrev,
    goNext,
    goToday,
    setView,
    onDatesSet,
    captureScroll,
  };
}