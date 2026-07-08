import { getAdminCalendarWeek } from "@/lib/api/endpoints/admin/calendar";
import {
  getAdminAppointmentsRange,
  type AdminAppointmentEventDTO,
} from "@/lib/api/endpoints/admin/appointments";
import { getAdminServices } from "@/lib/api/endpoints/admin/services";
import { getAdminStaff } from "@/lib/api/endpoints/admin/staff";

type CalendarWeekDTO = Awaited<ReturnType<typeof getAdminCalendarWeek>>;
type ServicesDTO = Awaited<ReturnType<typeof getAdminServices>>;
type ServiceDTO = ServicesDTO extends Array<infer T> ? T : never;

type Period = "week" | "month";

/* =========================================================
   DTOs
========================================================= */

export type StaffTopServiceDTO = {
  serviceId: string;
  serviceName: string;
  count: number;
  revenue: number;
};

export type StaffCancelledServiceDTO = {
  serviceId: string;
  serviceName: string;
  cancelledCount: number;
  noShowCount: number;
  totalLost: number;
};

export type StaffHeatmapCellDTO = {
  weekday: number;
  hour: number;
  count: number;
};

export type StaffWeeklyDistributionDTO = {
  weekday: number;
  label: string;
  bookings: number;
  completed: number;
  cancelled: number;
  revenue: number;
};

export type StaffInsightDTO = {
  type: "top_performer" | "low_performer" | "risk" | "opportunity";
  message: string;
  staffId?: string;
};

export type StaffActionAlertDTO = {
  tone: "warning" | "opportunity" | "info";
  title: string;
  message: string;
};

export type StaffTrendMetricDTO = {
  current: number;
  previous: number;
  delta: number;
  direction: "up" | "down" | "stable";
};

export type StaffTrendDTO = {
  bookings: StaffTrendMetricDTO;
  revenue: StaffTrendMetricDTO;
  cancellations: StaffTrendMetricDTO;
};

export type StaffPerformanceItemDTO = {
  staffId: string;
  staffName: string;
  active: boolean;
  colorHex?: string | null;

  bookingCount: number;
  completedCount: number;

  revenue: number;
  occupancyRate: number;
  averageRevenue: number;

  cancellationRate: number;
  totalAppointments: number;
  cancelledAppointments: number;

  repeatClientsCount: number;
  averageServiceDurationMinutes: number;

  topServices: StaffTopServiceDTO[];
  cancelledServices: StaffCancelledServiceDTO[];
  weeklyDistribution: StaffWeeklyDistributionDTO[];
  heatmap: StaffHeatmapCellDTO[];

  trend: StaffTrendDTO;
  alerts: StaffActionAlertDTO[];
};

export type StaffComparisonMetricKey =
  | "bookingCount"
  | "revenue"
  | "occupancyRate"
  | "averageRevenue"
  | "cancellationRate";

export type StaffPerformanceDTO = {
  period: Period;
  staff: StaffPerformanceItemDTO[];
  insights: StaffInsightDTO[];
};

/* =========================================================
   HELPERS
========================================================= */

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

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

function diffDays(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 86400000);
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

function getPeriodRange(period: Period) {
  const now = new Date();

  if (period === "week") {
    const startDate = startOfWeekMonday(now);
    const endDate = addDays(startDate, 7);

    return {
      startDate,
      endDate,
      start_day: formatDateLocal(startDate),
      end_day: formatDateLocal(endDate),
      numDays: 7,
    };
  }

  const startDate = startOfMonth(now);
  const endDate = startOfNextMonth(now);

  return {
    startDate,
    endDate,
    start_day: formatDateLocal(startDate),
    end_day: formatDateLocal(endDate),
    numDays: diffDays(startDate, endDate),
  };
}

function getPreviousPeriodRange(period: Period, current: ReturnType<typeof getPeriodRange>) {
  if (period === "week") {
    const endDate = new Date(current.startDate);
    const startDate = addDays(endDate, -7);

    return {
      startDate,
      endDate,
      start_day: formatDateLocal(startDate),
      end_day: formatDateLocal(endDate),
      numDays: 7,
    };
  }

  const endDate = new Date(current.startDate);
  const startDate = new Date(endDate.getFullYear(), endDate.getMonth() - 1, 1);

  return {
    startDate,
    endDate,
    start_day: formatDateLocal(startDate),
    end_day: formatDateLocal(endDate),
    numDays: diffDays(startDate, endDate),
  };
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

function isCompleted(status: AdminAppointmentEventDTO["status"]) {
  return status === "completed";
}

function isBooked(status: AdminAppointmentEventDTO["status"]) {
  return status === "confirmed" || status === "completed";
}

function isLost(status: AdminAppointmentEventDTO["status"]) {
  return status === "cancelled" || status === "no_show";
}

function buildMetricTrend(current: number, previous: number): StaffTrendMetricDTO {
  const delta = roundMoney(current - previous);

  if (delta > 0) {
    return { current, previous, delta, direction: "up" };
  }

  if (delta < 0) {
    return { current, previous, delta, direction: "down" };
  }

  return { current, previous, delta: 0, direction: "stable" };
}

/* =========================================================
   MAPS
========================================================= */

function buildServiceNameMap(services: ServiceDTO[]) {
  const map = new Map<string, string>();

  for (const s of services) {
    map.set(s.id, s.name?.trim() || "Serviço");
  }

  return map;
}

function buildPriceMap(services: ServiceDTO[]) {
  const map = new Map<string, number>();

  for (const s of services) {
    map.set(s.id, (s.price_cents ?? 0) / 100);
  }

  return map;
}

/* =========================================================
   CALENDAR CHUNKS
========================================================= */

async function fetchCalendarChunked(
  startDate: Date,
  endDate: Date,
  signal?: AbortSignal
): Promise<CalendarWeekDTO> {
  const days: CalendarWeekDTO["days"] = [];
  let cursor = new Date(startDate);

  while (cursor < endDate) {
    const remaining = diffDays(cursor, endDate);
    const chunkDays = Math.min(remaining, 31);

    const chunk = await getAdminCalendarWeek({
      start_day: formatDateLocal(cursor),
      mode: "full",
      num_days: chunkDays,
      signal,
    });

    days.push(...(chunk.days ?? []));
    cursor = addDays(cursor, chunkDays);
  }

  return { days };
}

/* =========================================================
   OCCUPANCY
========================================================= */

function extractOccupancyByStaff(calendar: CalendarWeekDTO) {
  const workingMinutes = new Map<string, number>();
  const bookedMinutes = new Map<string, number>();

  for (const day of calendar.days ?? []) {
    for (const staff of day?.data?.staff ?? []) {
      const staffId = staff.staff_id as string | undefined;
      if (!staffId) continue;

      let dayWorking = 0;
      for (const span of staff.working_spans ?? []) {
        dayWorking += minutesBetweenClock(span.start, span.end);
      }

      let dayBooked = 0;
      for (const appt of staff.appointments ?? []) {
        if (appt.status !== "confirmed" && appt.status !== "completed") continue;
        dayBooked += minutesBetweenLocalIso(appt.starts_at_local, appt.ends_at_local);
      }

      workingMinutes.set(staffId, (workingMinutes.get(staffId) ?? 0) + dayWorking);
      bookedMinutes.set(staffId, (bookedMinutes.get(staffId) ?? 0) + dayBooked);
    }
  }

  return { workingMinutes, bookedMinutes };
}

/* =========================================================
   HEATMAP
========================================================= */

function buildHeatmap(events: AdminAppointmentEventDTO[]): StaffHeatmapCellDTO[] {
  const map = new Map<string, StaffHeatmapCellDTO>();

  for (const event of events) {
    if (!isBooked(event.status)) continue;

    const start = new Date(event.starts_at_local);
    const weekday = start.getDay();
    const hour = start.getHours();

    const key = `${weekday}-${hour}`;
    const existing = map.get(key);

    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { weekday, hour, count: 1 });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.weekday !== b.weekday) return a.weekday - b.weekday;
    return a.hour - b.hour;
  });
}

/* =========================================================
   TOP SERVICES
========================================================= */

function buildTopServices(
  events: AdminAppointmentEventDTO[],
  serviceNameMap: Map<string, string>,
  priceMap: Map<string, number>
): StaffTopServiceDTO[] {
  const map = new Map<string, StaffTopServiceDTO>();

  for (const event of events) {
    if (!isCompleted(event.status)) continue;

    const revenue = getEventRevenue(event, priceMap);
    const existing = map.get(event.service_id);

    if (existing) {
      existing.count += 1;
      existing.revenue += revenue;
    } else {
      map.set(event.service_id, {
        serviceId: event.service_id,
        serviceName:
          serviceNameMap.get(event.service_id) ??
          event.service_name?.trim() ??
          "Serviço",
        count: 1,
        revenue,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.revenue - a.revenue;
    })
    .slice(0, 5)
    .map((s) => ({
      ...s,
      revenue: roundMoney(s.revenue),
    }));
}

function buildCancelledServices(
  events: AdminAppointmentEventDTO[],
  serviceNameMap: Map<string, string>
): StaffCancelledServiceDTO[] {
  const map = new Map<string, StaffCancelledServiceDTO>();

  for (const event of events) {
    if (!isLost(event.status)) continue;

    const existing = map.get(event.service_id);

    if (existing) {
      if (event.status === "cancelled") existing.cancelledCount += 1;
      if (event.status === "no_show") existing.noShowCount += 1;
      existing.totalLost += 1;
    } else {
      map.set(event.service_id, {
        serviceId: event.service_id,
        serviceName:
          serviceNameMap.get(event.service_id) ??
          event.service_name?.trim() ??
          "Serviço",
        cancelledCount: event.status === "cancelled" ? 1 : 0,
        noShowCount: event.status === "no_show" ? 1 : 0,
        totalLost: 1,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      if (b.totalLost !== a.totalLost) return b.totalLost - a.totalLost;
      return a.serviceName.localeCompare(b.serviceName, "pt");
    })
    .slice(0, 5);
}

/* =========================================================
   DRILL-DOWN HELPERS
========================================================= */

function buildWeeklyDistribution(
  events: AdminAppointmentEventDTO[],
  priceMap: Map<string, number>
): StaffWeeklyDistributionDTO[] {
  const base = WEEKDAY_LABELS.map((label, weekday) => ({
    weekday,
    label,
    bookings: 0,
    completed: 0,
    cancelled: 0,
    revenue: 0,
  }));

  for (const event of events) {
    const weekday = new Date(event.starts_at_local).getDay();
    const day = base[weekday];
    if (!day) continue;

    if (isBooked(event.status)) {
      day.bookings += 1;
    }

    if (isCompleted(event.status)) {
      day.completed += 1;
      day.revenue += getEventRevenue(event, priceMap);
    }

    if (isLost(event.status)) {
      day.cancelled += 1;
    }
  }

  return base.map((day) => ({
    ...day,
    revenue: roundMoney(day.revenue),
  }));
}

function buildRepeatClientsCount(events: AdminAppointmentEventDTO[]) {
  const map = new Map<string, number>();

  for (const event of events) {
    if (!isCompleted(event.status)) continue;

    const customerKey =
      event.customer_id?.trim() ||
      event.customer_phone?.trim() ||
      event.customer_name?.trim();

    if (!customerKey) continue;

    map.set(customerKey, (map.get(customerKey) ?? 0) + 1);
  }

  let repeat = 0;

  for (const count of map.values()) {
    if (count >= 2) repeat += 1;
  }

  return repeat;
}

function buildAverageServiceDurationMinutes(events: AdminAppointmentEventDTO[]) {
  const completed = events.filter((event) => isCompleted(event.status));
  if (!completed.length) return 0;

  const totalMinutes = completed.reduce((sum, event) => {
    return sum + minutesBetweenLocalIso(event.starts_at_local, event.ends_at_local);
  }, 0);

  return Math.round(totalMinutes / completed.length);
}

function buildTrend(
  currentEvents: AdminAppointmentEventDTO[],
  previousEvents: AdminAppointmentEventDTO[],
  priceMap: Map<string, number>
): StaffTrendDTO {
  const currentBookings = currentEvents.filter((event) => isBooked(event.status)).length;
  const previousBookings = previousEvents.filter((event) => isBooked(event.status)).length;

  const currentRevenue = roundMoney(
    currentEvents
      .filter((event) => isCompleted(event.status))
      .reduce((sum, event) => sum + getEventRevenue(event, priceMap), 0)
  );

  const previousRevenue = roundMoney(
    previousEvents
      .filter((event) => isCompleted(event.status))
      .reduce((sum, event) => sum + getEventRevenue(event, priceMap), 0)
  );

  const currentCancellations = currentEvents.filter((event) => isLost(event.status)).length;
  const previousCancellations = previousEvents.filter((event) => isLost(event.status)).length;

  return {
    bookings: buildMetricTrend(currentBookings, previousBookings),
    revenue: buildMetricTrend(currentRevenue, previousRevenue),
    cancellations: buildMetricTrend(currentCancellations, previousCancellations),
  };
}

function getHeatmapBandTotals(cells: StaffHeatmapCellDTO[]) {
  let morning = 0;
  let afternoon = 0;
  let evening = 0;

  for (const cell of cells) {
    if (cell.hour < 12) {
      morning += cell.count;
    } else if (cell.hour < 17) {
      afternoon += cell.count;
    } else {
      evening += cell.count;
    }
  }

  return { morning, afternoon, evening };
}

function buildAlerts(
  item: Omit<StaffPerformanceItemDTO, "alerts">,
  teamAverageRevenue: number
): StaffActionAlertDTO[] {
  const alerts: StaffActionAlertDTO[] = [];
  const friday = item.weeklyDistribution.find((day) => day.weekday === 5);
  const bands = getHeatmapBandTotals(item.heatmap);
  const topService = item.topServices[0];

  if (bands.afternoon === 0 && item.bookingCount >= 3) {
    alerts.push({
      tone: "warning",
      title: "Agenda vazia à tarde",
      message: "A atividade está concentrada noutras faixas horárias. Há margem clara para preencher a tarde.",
    });
  }

  if (
    friday &&
    friday.cancelled >= 2 &&
    friday.cancelled >= Math.max(1, Math.round(friday.bookings * 0.35))
  ) {
    alerts.push({
      tone: "warning",
      title: "Taxa de cancelamento alta à sexta",
      message: "A sexta-feira está a concentrar perdas acima do normal. Vale rever confirmação e lembretes nesse dia.",
    });
  }

  if (
    item.averageRevenue > 0 &&
    teamAverageRevenue > 0 &&
    item.averageRevenue >= teamAverageRevenue * 1.15 &&
    item.completedCount >= 3
  ) {
    alerts.push({
      tone: "opportunity",
      title: "Bom candidato para upsell",
      message: "Este colaborador já opera com ticket médio acima da equipa e pode suportar ofertas premium ou complementares.",
    });
  }

  if (
    topService &&
    item.completedCount >= 4 &&
    topService.count / item.completedCount >= 0.65
  ) {
    alerts.push({
      tone: "info",
      title: "Procura concentrada num só serviço",
      message: `${topService.serviceName} está a absorver a maior parte da procura. Pode haver espaço para diversificação da agenda.`,
    });
  }

  return alerts.slice(0, 4);
}

/* =========================================================
   INSIGHTS
========================================================= */

function buildInsights(items: StaffPerformanceItemDTO[]): StaffInsightDTO[] {
  const insights: StaffInsightDTO[] = [];

  const staffWithRealActivity = items.filter(
    (item) =>
      item.bookingCount > 0 || item.completedCount > 0 || item.totalAppointments > 0
  );

  if (!staffWithRealActivity.length) {
    return insights;
  }

  const revenuePositive = staffWithRealActivity.filter((item) => item.revenue > 0);
  const avgPositive = staffWithRealActivity.filter((item) => item.averageRevenue > 0);
  const cancelCandidates = staffWithRealActivity.filter((item) => item.totalAppointments >= 3);
  const lowCandidates = staffWithRealActivity.filter((item) => item.bookingCount >= 3);

  const top =
    revenuePositive.length > 0
      ? [...revenuePositive].sort((a, b) => {
          if (b.revenue !== a.revenue) return b.revenue - a.revenue;
          return b.completedCount - a.completedCount;
        })[0]
      : null;

  const cancel =
    cancelCandidates.length > 0
      ? [...cancelCandidates].sort((a, b) => {
          if (b.cancellationRate !== a.cancellationRate) {
            return b.cancellationRate - a.cancellationRate;
          }
          return b.cancelledAppointments - a.cancelledAppointments;
        })[0]
      : null;

  const bestAvg =
    avgPositive.length > 0
      ? [...avgPositive].sort((a, b) => b.averageRevenue - a.averageRevenue)[0]
      : null;

  const teamAvgRevenue =
    lowCandidates.length > 0
      ? lowCandidates.reduce((sum, item) => sum + item.revenue, 0) / lowCandidates.length
      : 0;

  const low =
    lowCandidates.length > 1 && teamAvgRevenue > 0
      ? [...lowCandidates]
          .filter((item) => item.revenue < teamAvgRevenue * 0.6)
          .sort((a, b) => a.revenue - b.revenue)[0] ?? null
      : null;

  if (top) {
    insights.push({
      type: "top_performer",
      staffId: top.staffId,
      message: `${top.staffName} lidera a equipa com ${roundMoney(top.revenue)}€ faturados.`,
    });
  }

  if (
    cancel &&
    cancel.cancellationRate >= 20 &&
    cancel.cancelledAppointments >= 2 &&
    cancel.staffId !== top?.staffId
  ) {
    insights.push({
      type: "risk",
      staffId: cancel.staffId,
      message: `${cancel.staffName} apresenta risco operacional com ${cancel.cancellationRate}% de cancelamentos.`,
    });
  }

  if (bestAvg && bestAvg.averageRevenue > 0 && bestAvg.staffId !== top?.staffId) {
    insights.push({
      type: "opportunity",
      staffId: bestAvg.staffId,
      message: `${bestAvg.staffName} tem maior ticket médio (${roundMoney(
        bestAvg.averageRevenue
      )}€), potencial para upsell.`,
    });
  }

  if (
    low &&
    low.staffId !== top?.staffId &&
    low.staffId !== cancel?.staffId &&
    low.staffId !== bestAvg?.staffId
  ) {
    insights.push({
      type: "low_performer",
      staffId: low.staffId,
      message: `${low.staffName} está significativamente abaixo da média da equipa.`,
    });
  }

  return insights.slice(0, 4);
}

/* =========================================================
   MAIN
========================================================= */

export async function fetchStaffPerformance(
  period: Period,
  signal?: AbortSignal
): Promise<StaffPerformanceDTO> {
  const range = getPeriodRange(period);
  const previousRange = getPreviousPeriodRange(period, range);

  const [staff, services, appointmentsRange, previousAppointmentsRange, calendar] =
    await Promise.all([
      getAdminStaff({ signal }),
      getAdminServices({ signal }),
      getAdminAppointmentsRange({
        start_day: range.start_day,
        end_day: range.end_day,
        signal,
      }),
      getAdminAppointmentsRange({
        start_day: previousRange.start_day,
        end_day: previousRange.end_day,
        signal,
      }),
      fetchCalendarChunked(range.startDate, range.endDate, signal),
    ]);

  const priceMap = buildPriceMap(services);
  const serviceNameMap = buildServiceNameMap(services);
  const { workingMinutes, bookedMinutes } = extractOccupancyByStaff(calendar);

  const eventsByStaff = new Map<string, AdminAppointmentEventDTO[]>();
  const previousEventsByStaff = new Map<string, AdminAppointmentEventDTO[]>();

  for (const event of appointmentsRange.events) {
    const list = eventsByStaff.get(event.staff_id) ?? [];
    list.push(event);
    eventsByStaff.set(event.staff_id, list);
  }

  for (const event of previousAppointmentsRange.events) {
    const list = previousEventsByStaff.get(event.staff_id) ?? [];
    list.push(event);
    previousEventsByStaff.set(event.staff_id, list);
  }

  const baseItems = staff.map((member) => {
    const events = eventsByStaff.get(member.id) ?? [];
    const previousEvents = previousEventsByStaff.get(member.id) ?? [];

    const completedEvents = events.filter((event) => isCompleted(event.status));
    const bookedEvents = events.filter((event) => isBooked(event.status));
    const lostEvents = events.filter((event) => isLost(event.status));

    const revenue = completedEvents.reduce(
      (sum, event) => sum + getEventRevenue(event, priceMap),
      0
    );

    const bookingCount = bookedEvents.length;
    const completedCount = completedEvents.length;
    const totalAppointments = events.length;
    const cancelledAppointments = lostEvents.length;

    const working = workingMinutes.get(member.id) ?? 0;
    const booked = bookedMinutes.get(member.id) ?? 0;
    const occupancyRate = working > 0 ? (booked / working) * 100 : 0;

    const itemWithoutAlerts = {
      staffId: member.id,
      staffName: member.name?.trim() || "Colaborador",
      active: Boolean(member.active),
      colorHex: member.color_hex ?? null,

      bookingCount,
      completedCount,

      revenue: roundMoney(revenue),
      occupancyRate: roundPct(occupancyRate),
      averageRevenue: completedCount > 0 ? roundMoney(revenue / completedCount) : 0,

      cancellationRate:
        totalAppointments > 0
          ? roundPct((cancelledAppointments / totalAppointments) * 100)
          : 0,

      totalAppointments,
      cancelledAppointments,

      repeatClientsCount: buildRepeatClientsCount(events),
      averageServiceDurationMinutes: buildAverageServiceDurationMinutes(events),

      topServices: buildTopServices(events, serviceNameMap, priceMap),
      cancelledServices: buildCancelledServices(events, serviceNameMap),
      weeklyDistribution: buildWeeklyDistribution(events, priceMap),
      heatmap: buildHeatmap(events),

      trend: buildTrend(events, previousEvents, priceMap),
    };

    return itemWithoutAlerts;
  });

  const teamAverageRevenue =
    baseItems.length > 0
      ? baseItems.reduce((sum, item) => sum + item.averageRevenue, 0) / baseItems.length
      : 0;

  const items: StaffPerformanceItemDTO[] = baseItems.map((item) => ({
    ...item,
    alerts: buildAlerts(item, teamAverageRevenue),
  }));

  items.sort((a, b) => {
    if (b.revenue !== a.revenue) return b.revenue - a.revenue;
    if (b.bookingCount !== a.bookingCount) return b.bookingCount - a.bookingCount;
    return a.staffName.localeCompare(b.staffName, "pt");
  });

  const insights = buildInsights(items);

  return {
    period,
    staff: items,
    insights,
  };
}