import {
  getAdminAppointmentIncidents,
  getAdminAppointmentsRange,
} from "@/lib/api/endpoints/admin/appointments";

type Period = "week" | "month" | "quarter";

type DayBreakdownItem = {
  key: string;
  label: string;
  count: number;
};

type HourBreakdownItem = {
  key: string;
  label: string;
  count: number;
};

type TrendPoint = {
  key: string;
  label: string;
  cancellationCount: number;
  noShowCount: number;
  lostRevenue: number;
};

export type CancellationSummary = {
  totalAppointments: number;
  cancellationRate: number;
  cancellationCount: number;
  noShowRate: number;
  noShowCount: number;
  incidentRate: number;
  incidentCount: number;
  lostRevenueCancelled: number;
  lostRevenueNoShow: number;
  lostRevenueTotal: number;
  evolution: {
    cancellationRateDelta: number;
    noShowRateDelta: number;
    cancellationCountDelta: number;
    noShowCountDelta: number;
    incidentRateDelta: number;
    incidentCountDelta: number;
    totalAppointmentsDelta: number;
  };
  topCancellationDays: DayBreakdownItem[];
  topNoShowDays: DayBreakdownItem[];
  topCancellationHours: HourBreakdownItem[];
  topNoShowHours: HourBreakdownItem[];
  trendSeries: TrendPoint[];
  insight: string;
};

type FinanceEvent = {
  id: string;
  staff_id: string;
  service_id: string;
  starts_at: string;
  ends_at: string;
  starts_at_local: string;
  ends_at_local: string;
  status: "confirmed" | "completed" | "cancelled" | "no_show";
  price_cents_at_booking?: number | null;
  service_price_cents?: number | null;
  updated_at?: string;
};

const WEEKDAY_LABELS = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

const WEEKDAY_SHORT_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function toDayString(date: Date) {
  return date.toISOString().slice(0, 10);
}

function parseUtcOrLocalDate(value?: string) {
  if (!value) return new Date("");
  return new Date(value);
}

function getIncidentDate(event: FinanceEvent) {
  return parseUtcOrLocalDate(event.updated_at ?? event.starts_at);
}

function getDateRange(period: Period) {
  const now = new Date();

  const end = new Date(now);
  end.setDate(end.getDate() + 1);

  const start = new Date(now);

  if (period === "week") {
    start.setDate(start.getDate() - 7);
  } else if (period === "month") {
    start.setMonth(start.getMonth() - 1);
  } else {
    start.setMonth(start.getMonth() - 3);
  }

  return {
    start_day: toDayString(start),
    end_day: toDayString(end),
  };
}

function getPreviousDateRange(range: { start_day: string; end_day: string }) {
  const currentStart = new Date(range.start_day);
  const currentEnd = new Date(range.end_day);
  const diffMs = currentEnd.getTime() - currentStart.getTime();

  const prevStart = new Date(currentStart.getTime() - diffMs);
  const prevEnd = new Date(currentEnd.getTime() - diffMs);

  return {
    start_day: toDayString(prevStart),
    end_day: toDayString(prevEnd),
  };
}

function getEventLostRevenue(event: FinanceEvent) {
  return event.price_cents_at_booking ?? event.service_price_cents ?? 0;
}

function sumRevenue(events: FinanceEvent[]) {
  return events.reduce((sum, event) => {
    return sum + getEventLostRevenue(event);
  }, 0);
}

function buildTopCounts(
  events: FinanceEvent[],
  getKey: (event: FinanceEvent) => string,
  getLabel: (key: string) => string,
  limit = 3
) {
  const map = new Map<string, number>();

  for (const event of events) {
    const key = getKey(event);
    map.set(key, (map.get(key) ?? 0) + 1);
  }

  return Array.from(map.entries())
    .map(([key, count]) => ({
      key,
      label: getLabel(key),
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

function buildDailyTrendSeries(
  events: FinanceEvent[],
  range: { start_day: string; end_day: string }
) {
  const start = new Date(range.start_day);
  const end = new Date(range.end_day);
  const map = new Map<string, TrendPoint>();

  const cursor = new Date(start);
  while (cursor < end) {
    const key = toDayString(cursor);
    const weekday = cursor.getDay();
    map.set(key, {
      key,
      label: WEEKDAY_SHORT_LABELS[weekday] ?? key,
      cancellationCount: 0,
      noShowCount: 0,
      lostRevenue: 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  for (const event of events) {
    const date = getIncidentDate(event);
    const key = toDayString(date);
    const point = map.get(key);
    if (!point) continue;

    if (event.status === "cancelled") {
      point.cancellationCount += 1;
      point.lostRevenue += getEventLostRevenue(event);
    }

    if (event.status === "no_show") {
      point.noShowCount += 1;
      point.lostRevenue += getEventLostRevenue(event);
    }
  }

  return Array.from(map.values());
}

function buildWeeklyTrendSeries(
  events: FinanceEvent[],
  range: { start_day: string; end_day: string }
) {
  const start = new Date(range.start_day);
  const end = new Date(range.end_day);
  const buckets: TrendPoint[] = [];

  let bucketStart = new Date(start);
  let bucketNumber = 1;

  while (bucketStart < end) {
    const bucketEnd = new Date(bucketStart);
    bucketEnd.setDate(bucketEnd.getDate() + 7);

    const key = `${toDayString(bucketStart)}_${toDayString(bucketEnd)}`;

    buckets.push({
      key,
      label: `S${bucketNumber}`,
      cancellationCount: 0,
      noShowCount: 0,
      lostRevenue: 0,
    });

    bucketStart = bucketEnd;
    bucketNumber += 1;
  }

  for (const event of events) {
    const date = getIncidentDate(event);

    for (let i = 0; i < buckets.length; i += 1) {
      const [startPart, endPart] = buckets[i].key.split("_");
      const bucketStartDate = new Date(startPart);
      const bucketEndDate = new Date(endPart);

      if (date >= bucketStartDate && date < bucketEndDate) {
        if (event.status === "cancelled") {
          buckets[i].cancellationCount += 1;
          buckets[i].lostRevenue += getEventLostRevenue(event);
        }

        if (event.status === "no_show") {
          buckets[i].noShowCount += 1;
          buckets[i].lostRevenue += getEventLostRevenue(event);
        }

        break;
      }
    }
  }

  return buckets;
}

function buildMonthlyTrendSeries(
  events: FinanceEvent[],
  range: { start_day: string; end_day: string }
) {
  const start = new Date(range.start_day);
  const end = new Date(range.end_day);
  const map = new Map<string, TrendPoint>();

  const cursor = new Date(start);
  cursor.setDate(1);

  while (cursor < end) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const key = `${year}-${String(month + 1).padStart(2, "0")}`;

    map.set(key, {
      key,
      label: cursor.toLocaleDateString("pt-PT", { month: "short" }),
      cancellationCount: 0,
      noShowCount: 0,
      lostRevenue: 0,
    });

    cursor.setMonth(cursor.getMonth() + 1);
  }

  for (const event of events) {
    const date = getIncidentDate(event);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const point = map.get(key);
    if (!point) continue;

    if (event.status === "cancelled") {
      point.cancellationCount += 1;
      point.lostRevenue += getEventLostRevenue(event);
    }

    if (event.status === "no_show") {
      point.noShowCount += 1;
      point.lostRevenue += getEventLostRevenue(event);
    }
  }

  return Array.from(map.values());
}

function buildTrendSeries(
  events: FinanceEvent[],
  period: Period,
  range: { start_day: string; end_day: string }
) {
  if (period === "week") {
    return buildDailyTrendSeries(events, range);
  }

  if (period === "month") {
    return buildWeeklyTrendSeries(events, range);
  }

  return buildMonthlyTrendSeries(events, range);
}

function calculateMetrics(params: {
  incidentEvents: FinanceEvent[];
  allAppointments: FinanceEvent[];
  period: Period;
  range: { start_day: string; end_day: string };
}) {
  const { incidentEvents, allAppointments, period, range } = params;

  const totalAppointments = allAppointments.length;

  const cancelled = incidentEvents.filter((event) => event.status === "cancelled");
  const noShow = incidentEvents.filter((event) => event.status === "no_show");

  const cancellationCount = cancelled.length;
  const noShowCount = noShow.length;
  const incidentCount = cancellationCount + noShowCount;

  const cancellationRate =
    totalAppointments > 0 ? cancellationCount / totalAppointments : 0;
  const noShowRate = totalAppointments > 0 ? noShowCount / totalAppointments : 0;
  const incidentRate = totalAppointments > 0 ? incidentCount / totalAppointments : 0;

  const lostRevenueCancelled = sumRevenue(cancelled);
  const lostRevenueNoShow = sumRevenue(noShow);
  const lostRevenueTotal = lostRevenueCancelled + lostRevenueNoShow;

  const topCancellationDays = buildTopCounts(
    cancelled,
    (event) => String(getIncidentDate(event).getDay()),
    (key) => WEEKDAY_LABELS[Number(key)] ?? "—"
  );

  const topNoShowDays = buildTopCounts(
    noShow,
    (event) => String(getIncidentDate(event).getDay()),
    (key) => WEEKDAY_LABELS[Number(key)] ?? "—"
  );

  const topCancellationHours = buildTopCounts(
    cancelled,
    (event) => String(getIncidentDate(event).getHours()),
    (key) => `${String(Number(key)).padStart(2, "0")}:00`
  );

  const topNoShowHours = buildTopCounts(
    noShow,
    (event) => String(getIncidentDate(event).getHours()),
    (key) => `${String(Number(key)).padStart(2, "0")}:00`
  );

  const trendSeries = buildTrendSeries(incidentEvents, period, range);

  return {
    totalAppointments,
    cancellationRate,
    cancellationCount,
    noShowRate,
    noShowCount,
    incidentRate,
    incidentCount,
    lostRevenueCancelled,
    lostRevenueNoShow,
    lostRevenueTotal,
    topCancellationDays,
    topNoShowDays,
    topCancellationHours,
    topNoShowHours,
    trendSeries,
  };
}

function formatCurrency(cents: number) {
  return `${(cents / 100).toFixed(2)}€`;
}

function buildInsight(data: {
  totalAppointments: number;
  cancellationCount: number;
  noShowCount: number;
  lostRevenueTotal: number;
  topCancellationDays: DayBreakdownItem[];
  topNoShowDays: DayBreakdownItem[];
}) {
  if (data.cancellationCount === 0 && data.noShowCount === 0) {
    return "Não foram registados cancelamentos nem no-shows no período analisado.";
  }

  const worstCancelDay = data.topCancellationDays[0];
  const worstNoShowDay = data.topNoShowDays[0];

  if (data.cancellationCount > 0 && data.noShowCount === 0) {
    return `Foram registados ${data.cancellationCount} cancelamentos em ${data.totalAppointments} marcações, concentrados sobretudo em ${worstCancelDay?.label ?? "dias específicos"}, com perda estimada de ${formatCurrency(data.lostRevenueTotal)}.`;
  }

  if (data.noShowCount > 0 && data.cancellationCount === 0) {
    return `Foram registados ${data.noShowCount} no-shows em ${data.totalAppointments} marcações, concentrados sobretudo em ${worstNoShowDay?.label ?? "dias específicos"}, com perda estimada de ${formatCurrency(data.lostRevenueTotal)}.`;
  }

  return `Foram registados ${data.cancellationCount} cancelamentos e ${data.noShowCount} no-shows em ${data.totalAppointments} marcações, com perda estimada de ${formatCurrency(data.lostRevenueTotal)}. Os cancelamentos destacam-se em ${worstCancelDay?.label ?? "dias específicos"} e os no-shows em ${worstNoShowDay?.label ?? "dias específicos"}.`;
}

export async function getCancellationSummary(params: {
  period: Period;
  signal?: AbortSignal;
}): Promise<CancellationSummary> {
  const currentRange = getDateRange(params.period);
  const previousRange = getPreviousDateRange(currentRange);

  const [
    currentIncidentsResponse,
    previousIncidentsResponse,
    currentAppointmentsResponse,
    previousAppointmentsResponse,
  ] = await Promise.all([
    getAdminAppointmentIncidents({
      start_day: currentRange.start_day,
      end_day: currentRange.end_day,
      signal: params.signal,
    }),
    getAdminAppointmentIncidents({
      start_day: previousRange.start_day,
      end_day: previousRange.end_day,
      signal: params.signal,
    }),
    getAdminAppointmentsRange({
      start_day: currentRange.start_day,
      end_day: currentRange.end_day,
      signal: params.signal,
    }),
    getAdminAppointmentsRange({
      start_day: previousRange.start_day,
      end_day: previousRange.end_day,
      signal: params.signal,
    }),
  ]);

  const currentIncidentEvents = (currentIncidentsResponse.events ?? []) as FinanceEvent[];
  const previousIncidentEvents = (previousIncidentsResponse.events ?? []) as FinanceEvent[];

  const currentAppointments = (currentAppointmentsResponse.events ?? []) as FinanceEvent[];
  const previousAppointments = (previousAppointmentsResponse.events ?? []) as FinanceEvent[];

  const currentMetrics = calculateMetrics({
    incidentEvents: currentIncidentEvents,
    allAppointments: currentAppointments,
    period: params.period,
    range: currentRange,
  });

  const previousMetrics = calculateMetrics({
    incidentEvents: previousIncidentEvents,
    allAppointments: previousAppointments,
    period: params.period,
    range: previousRange,
  });

  const insight = buildInsight(currentMetrics);

  return {
    ...currentMetrics,
    evolution: {
      cancellationRateDelta:
        currentMetrics.cancellationRate - previousMetrics.cancellationRate,
      noShowRateDelta:
        currentMetrics.noShowRate - previousMetrics.noShowRate,
      cancellationCountDelta:
        currentMetrics.cancellationCount - previousMetrics.cancellationCount,
      noShowCountDelta:
        currentMetrics.noShowCount - previousMetrics.noShowCount,
      incidentRateDelta:
        currentMetrics.incidentRate - previousMetrics.incidentRate,
      incidentCountDelta:
        currentMetrics.incidentCount - previousMetrics.incidentCount,
      totalAppointmentsDelta:
        currentMetrics.totalAppointments - previousMetrics.totalAppointments,
    },
    insight,
  };
}