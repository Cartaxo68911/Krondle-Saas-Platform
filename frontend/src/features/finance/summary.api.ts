"use client";

import { getAdminCalendarWeek } from "@/lib/api/endpoints/admin/calendar";
import {
  getAdminAppointmentsRange,
  type AdminAppointmentEventDTO,
} from "@/lib/api/endpoints/admin/appointments";
import { getAdminServices } from "@/lib/api/endpoints/admin/services";

type CalendarWeekDTO = Awaited<ReturnType<typeof getAdminCalendarWeek>>;

type PeriodTopPerformer = {
  name: string;
  revenue: number;
};

type PeriodSeries = {
  week: number[];
  month: number[];
};

export type BusinessSummaryDTO = {
  occupancy: {
    week: number;
    month: number;
  };
  revenue: {
    week: number;
    month: number;
  };
  averageRevenue: {
    week: number;
    month: number;
  };
  peakHours: {
    week: string;
    month: string;
  };
  evolution: {
    week: {
      value: number;
      positive: boolean;
      periodLabel: string;
    };
    month: {
      value: number;
      positive: boolean;
      periodLabel: string;
    };
  };
  topPerformers: {
    week: PeriodTopPerformer[];
    month: PeriodTopPerformer[];
  };
  charts: {
    revenueBars: PeriodSeries;
    averageRevenueLine: PeriodSeries;
    peakDemandLine: PeriodSeries;
    evolutionLine: PeriodSeries;
  };
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatDateLocal(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function startOfWeekMonday(date: Date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function startOfNextMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 1);
}

function startOfPreviousMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() - 1, 1);
}

function minutesBetweenLocalIso(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
}

function minutesBetweenClock(start: string, end: string) {
  const [sh, sm, ss = "0"] = start.split(":");
  const [eh, em, es = "0"] = end.split(":");

  const s = Number(sh) * 60 + Number(sm) + Math.floor(Number(ss || "0") / 60);
  const e = Number(eh) * 60 + Number(em) + Math.floor(Number(es || "0") / 60);

  return Math.max(0, e - s);
}

function roundPct(n: number) {
  return Math.round(n);
}

function roundMoney(n: number) {
  return Math.round(n * 100) / 100;
}

function computeEvolution(current: number, previous: number, periodLabel: string) {
  const raw =
    previous > 0 ? ((current - previous) / previous) * 100 : current > 0 ? 100 : 0;

  return {
    value: Math.abs(roundPct(raw)),
    positive: raw >= 0,
    periodLabel,
  };
}

function sumWorkingMinutes(calendar: CalendarWeekDTO) {
  let total = 0;

  for (const day of calendar.days ?? []) {
    for (const staff of day?.data?.staff ?? []) {
      for (const span of staff.working_spans ?? []) {
        total += minutesBetweenClock(span.start, span.end);
      }
    }
  }

  return total;
}

function sumBookedMinutes(calendar: CalendarWeekDTO) {
  let total = 0;

  for (const day of calendar.days ?? []) {
    for (const staff of day?.data?.staff ?? []) {
      for (const appt of staff.appointments ?? []) {
        if (appt.status !== "confirmed") continue;
        total += minutesBetweenLocalIso(appt.starts_at_local, appt.ends_at_local);
      }
    }
  }

  return total;
}

function computeOccupancy(calendar: CalendarWeekDTO) {
  const working = sumWorkingMinutes(calendar);
  const booked = sumBookedMinutes(calendar);

  if (!working) return 0;
  return roundPct((booked / working) * 100);
}

function getEventRevenue(
  event: AdminAppointmentEventDTO,
  priceMap: Map<string, number>
) {
  if (typeof event.price_cents_at_booking === "number") {
    return event.price_cents_at_booking / 100;
  }

  return priceMap.get(event.service_id) ?? 0;
}

function sumRevenueFromEvents(
  events: AdminAppointmentEventDTO[],
  priceMap: Map<string, number>
) {
  let total = 0;

  for (const event of events) {
    if (event.status !== "confirmed") continue;
    total += getEventRevenue(event, priceMap);
  }

  return total;
}

function computeTopPerformers(
  events: AdminAppointmentEventDTO[],
  priceMap: Map<string, number>
) {
  const totals = new Map<string, { name: string; revenue: number }>();

  for (const event of events) {
    if (event.status !== "confirmed") continue;

    const amount = getEventRevenue(event, priceMap);
    const prev = totals.get(event.staff_id);

    if (!prev) {
      totals.set(event.staff_id, {
        name: event.staff_name?.trim() || "—",
        revenue: amount,
      });
    } else {
      prev.revenue += amount;
    }
  }

  return Array.from(totals.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 3);
}

function formatHourMinute(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function computePeakHours(events: AdminAppointmentEventDTO[]) {
  const confirmed = events
    .filter((event) => event.status === "confirmed")
    .map((event) => ({
      start: new Date(event.starts_at_local),
      end: new Date(event.ends_at_local),
    }))
    .filter((event) => event.end > event.start)
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  if (confirmed.length === 0) {
    return "Sem dados";
  }

  if (confirmed.length === 1) {
    return `${formatHourMinute(confirmed[0].start)} – ${formatHourMinute(
      confirmed[0].end
    )}`;
  }

  const points: Array<{ time: number; delta: 1 | -1 }> = [];

  for (const event of confirmed) {
    points.push({ time: event.start.getTime(), delta: 1 });
    points.push({ time: event.end.getTime(), delta: -1 });
  }

  points.sort((a, b) => {
    if (a.time !== b.time) return a.time - b.time;
    return b.delta - a.delta;
  });

  let active = 0;
  let bestActive = 0;
  let bestStart: number | null = null;
  let bestEnd: number | null = null;

  for (let i = 0; i < points.length - 1; i += 1) {
    active += points[i].delta;

    const currentTime = points[i].time;
    const nextTime = points[i + 1].time;

    if (nextTime <= currentTime) continue;

    if (active > bestActive) {
      bestActive = active;
      bestStart = currentTime;
      bestEnd = nextTime;
    }
  }

  if (bestStart == null || bestEnd == null || bestActive <= 0) {
    const first = confirmed[0];
    return `${formatHourMinute(first.start)} – ${formatHourMinute(first.end)}`;
  }

  return `${formatHourMinute(new Date(bestStart))} – ${formatHourMinute(
    new Date(bestEnd)
  )}`;
}

function buildDayKeys(startDate: Date, totalDays: number) {
  return Array.from({ length: totalDays }, (_, index) =>
    formatDateLocal(addDays(startDate, index))
  );
}

function computeRevenueSeries(
  events: AdminAppointmentEventDTO[],
  priceMap: Map<string, number>,
  startDate: Date,
  totalDays: number
) {
  const keys = buildDayKeys(startDate, totalDays);
  const totals = new Map<string, number>(keys.map((key) => [key, 0]));

  for (const event of events) {
    if (event.status !== "confirmed") continue;

    const key = formatDateLocal(new Date(event.starts_at_local));
    if (!totals.has(key)) continue;

    totals.set(key, (totals.get(key) ?? 0) + getEventRevenue(event, priceMap));
  }

  return keys.map((key) => roundMoney(totals.get(key) ?? 0));
}

function computeCumulativeAverageSeries(series: number[]) {
  let runningTotal = 0;

  return series.map((value, index) => {
    runningTotal += value;
    return roundMoney(runningTotal / (index + 1));
  });
}

function computeHourlyDemandSeries(events: AdminAppointmentEventDTO[]) {
  const hours = Array.from({ length: 24 }, () => 0);

  for (const event of events) {
    if (event.status !== "confirmed") continue;

    const start = new Date(event.starts_at_local);
    const end = new Date(event.ends_at_local);

    if (!(end > start)) continue;

    const startHour = start.getHours();
    const endsOnHourBoundary =
      end.getMinutes() === 0 &&
      end.getSeconds() === 0 &&
      end.getMilliseconds() === 0;

    const rawLastHour = endsOnHourBoundary ? end.getHours() - 1 : end.getHours();
    const lastHour = Math.max(startHour, rawLastHour);

    for (let hour = startHour; hour <= lastHour; hour += 1) {
      if (hour >= 0 && hour < 24) {
        hours[hour] += 1;
      }
    }
  }

  return hours;
}

export async function fetchBusinessSummary(
  signal?: AbortSignal
): Promise<BusinessSummaryDTO> {
  const now = new Date();
  const weekStartDate = startOfWeekMonday(now);
  const nextWeekStartDate = addDays(weekStartDate, 7);
  const prevWeekStartDate = addDays(weekStartDate, -7);

  const weekStart = formatDateLocal(weekStartDate);
  const nextWeekStart = formatDateLocal(nextWeekStartDate);
  const prevWeekStart = formatDateLocal(prevWeekStartDate);

  const monthStartDate = startOfMonth(now);
  const nextMonthStartDate = startOfNextMonth(now);
  const prevMonthStartDate = startOfPreviousMonth(now);

  const monthStart = formatDateLocal(monthStartDate);
  const nextMonthStart = formatDateLocal(nextMonthStartDate);
  const prevMonthStart = formatDateLocal(prevMonthStartDate);

  const monthDays = Math.round(
    (nextMonthStartDate.getTime() - monthStartDate.getTime()) / 86400000
  );

  const [
    services,
    weekCalendar,
    monthCalendar,
    weekAppointments,
    prevWeekAppointments,
    monthAppointments,
    prevMonthAppointments,
  ] = await Promise.all([
    getAdminServices({ signal }),
    getAdminCalendarWeek({
      start_day: weekStart,
      mode: "full",
      num_days: 7,
      signal,
    }),
    getAdminCalendarWeek({
      start_day: monthStart,
      mode: "full",
      num_days: monthDays,
      signal,
    }),
    getAdminAppointmentsRange({
      start_day: weekStart,
      end_day: nextWeekStart,
      signal,
    }),
    getAdminAppointmentsRange({
      start_day: prevWeekStart,
      end_day: weekStart,
      signal,
    }),
    getAdminAppointmentsRange({
      start_day: monthStart,
      end_day: nextMonthStart,
      signal,
    }),
    getAdminAppointmentsRange({
      start_day: prevMonthStart,
      end_day: monthStart,
      signal,
    }),
  ]);

  const priceMap = new Map<string, number>();
  for (const service of services) {
    priceMap.set(service.id, (service.price_cents ?? 0) / 100);
  }

  const revenueWeek = sumRevenueFromEvents(weekAppointments.events, priceMap);
  const revenuePrevWeek = sumRevenueFromEvents(prevWeekAppointments.events, priceMap);
  const revenueMonth = sumRevenueFromEvents(monthAppointments.events, priceMap);
  const revenuePrevMonth = sumRevenueFromEvents(prevMonthAppointments.events, priceMap);

  const revenueSeriesWeek = computeRevenueSeries(
    weekAppointments.events,
    priceMap,
    weekStartDate,
    7
  );

  const revenueSeriesMonth = computeRevenueSeries(
    monthAppointments.events,
    priceMap,
    monthStartDate,
    monthDays
  );

  const averageRevenueSeriesWeek = computeCumulativeAverageSeries(revenueSeriesWeek);
  const averageRevenueSeriesMonth = computeCumulativeAverageSeries(revenueSeriesMonth);

  const peakDemandSeriesWeek = computeHourlyDemandSeries(weekAppointments.events);
  const peakDemandSeriesMonth = computeHourlyDemandSeries(monthAppointments.events);

  const topPerformersWeek = computeTopPerformers(weekAppointments.events, priceMap);
  const topPerformersMonth = computeTopPerformers(monthAppointments.events, priceMap);

  return {
    occupancy: {
      week: computeOccupancy(weekCalendar),
      month: computeOccupancy(monthCalendar),
    },
    revenue: {
      week: roundMoney(revenueWeek),
      month: roundMoney(revenueMonth),
    },
    averageRevenue: {
      week: roundMoney(revenueWeek / 7),
      month: roundMoney(revenueMonth / monthDays),
    },
    peakHours: {
      week: computePeakHours(weekAppointments.events),
      month: computePeakHours(monthAppointments.events),
    },
    evolution: {
      week: computeEvolution(revenueWeek, revenuePrevWeek, "vs semana anterior"),
      month: computeEvolution(revenueMonth, revenuePrevMonth, "vs mês anterior"),
    },
    topPerformers: {
      week: topPerformersWeek.map((item) => ({
        name: item.name,
        revenue: roundMoney(item.revenue),
      })),
      month: topPerformersMonth.map((item) => ({
        name: item.name,
        revenue: roundMoney(item.revenue),
      })),
    },
    charts: {
      revenueBars: {
        week: revenueSeriesWeek,
        month: revenueSeriesMonth,
      },
      averageRevenueLine: {
        week: averageRevenueSeriesWeek,
        month: averageRevenueSeriesMonth,
      },
      peakDemandLine: {
        week: peakDemandSeriesWeek,
        month: peakDemandSeriesMonth,
      },
      evolutionLine: {
        week: revenueSeriesWeek,
        month: revenueSeriesMonth,
      },
    },
  };
}