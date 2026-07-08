import {
  PROFITABILITY_TREND_METRIC_LABELS,
  type FinanceMovementDTO,
  type ProfitabilityDTO,
  type ProfitabilityPeriod,
  type ProfitabilityStaffItemDTO,
  type ProfitabilityTrendBucketDTO,
} from "@/features/finance/profitability.types";
import {
  buildProfitabilityIssues,
  buildProfitabilityRecommendations,
  buildProfitabilityScore,
  calculateExpenses,
  calculateNetResult,
  calculateRevenueBreakdown,
} from "@/features/finance/profitability.rules";
import { fetchFinanceMovementsRange } from "@/features/finance/finance-movements.api";
import {
  getAdminAppointmentsRange,
  type AdminAppointmentEventDTO,
} from "@/lib/api/endpoints/admin/appointments";

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

function formatDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(base: Date, days: number) {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getDateWindow(period: ProfitabilityPeriod, offset: 0 | -1 = 0) {
  const now = new Date();

  let start = new Date(now);
  let end = new Date(now);

  if (period === "day") {
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    if (offset === -1) {
      start.setDate(start.getDate() - 1);
      end.setDate(end.getDate() - 1);
    }
  }

  if (period === "week") {
    const day = start.getDay();
    const diff = start.getDate() - day;
    start.setDate(diff);
    start.setHours(0, 0, 0, 0);

    end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    if (offset === -1) {
      start.setDate(start.getDate() - 7);
      end.setDate(end.getDate() - 7);
    }
  }

  if (period === "month") {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    start.setHours(0, 0, 0, 0);

    end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    end.setHours(23, 59, 59, 999);

    if (offset === -1) {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      start.setHours(0, 0, 0, 0);

      end = new Date(now.getFullYear(), now.getMonth(), 0);
      end.setHours(23, 59, 59, 999);
    }
  }

  return {
    start,
    end,
    start_day: formatDay(start),
    end_day: formatDay(addDays(end, 1)),
  };
}

function getDateRange(period: ProfitabilityPeriod, offset: 0 | -1 = 0) {
  const window = getDateWindow(period, offset);

  return {
    start_day: window.start_day,
    end_day: window.end_day,
  };
}

function extractPrice(event: AdminAppointmentEventDTO) {
  return (event.price_cents_at_booking ?? event.service_price_cents ?? 0) / 100;
}

function getEventDate(event: AdminAppointmentEventDTO) {
  if (event.starts_at_local) {
    return new Date(event.starts_at_local);
  }

  if (event.starts_at) {
    return new Date(event.starts_at);
  }

  return new Date("1970-01-01T00:00:00Z");
}

function getMovementDate(movement: FinanceMovementDTO) {
  const directDate = new Date(movement.date);

  if (!Number.isNaN(directDate.getTime())) {
    return directDate;
  }

  const dateWithTime = new Date(`${movement.date}T12:00:00`);

  if (!Number.isNaN(dateWithTime.getTime())) {
    return dateWithTime;
  }

  return new Date("1970-01-01T12:00:00Z");
}

function isRealRevenueEvent(event: AdminAppointmentEventDTO) {
  const now = new Date();
  const eventDate = getEventDate(event);

  if (event.status === "completed") {
    return true;
  }

  if (event.status === "confirmed" && eventDate <= now) {
    return true;
  }

  return false;
}

function buildStaffAggregation(
  events: AdminAppointmentEventDTO[],
): ProfitabilityStaffItemDTO[] {
  const map = new Map<string, ProfitabilityStaffItemDTO>();

  for (const event of events) {
    if (!isRealRevenueEvent(event)) {
      continue;
    }

    const price = extractPrice(event);
    const key = event.staff_id ?? "unknown";

    if (!map.has(key)) {
      map.set(key, {
        staffId: key,
        staffName: event.staff_name ?? "—",
        revenue: 0,
        bookings: 0,
        averageTicket: 0,
        revenueShare: 0,
      });
    }

    const item = map.get(key)!;
    item.revenue += price;
    item.bookings += 1;
  }

  const list = Array.from(map.values());
  const totalRevenue = list.reduce((sum, staff) => sum + staff.revenue, 0);

  return list
    .map((staff) => ({
      ...staff,
      revenue: roundCurrency(staff.revenue),
      averageTicket:
        staff.bookings > 0 ? roundCurrency(staff.revenue / staff.bookings) : 0,
      revenueShare:
        totalRevenue > 0
          ? roundCurrency((staff.revenue / totalRevenue) * 100)
          : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

function calculateLosses(events: AdminAppointmentEventDTO[]) {
  let cancelledCount = 0;
  let noShowCount = 0;
  let cancelledAmount = 0;
  let noShowAmount = 0;

  for (const event of events) {
    const price = extractPrice(event);

    if (event.status === "cancelled") {
      cancelledCount += 1;
      cancelledAmount += price;
    }

    if (event.status === "no_show") {
      noShowCount += 1;
      noShowAmount += price;
    }
  }

  const totalLostAmount = roundCurrency(cancelledAmount + noShowAmount);
  const completedRevenue = roundCurrency(
    events
      .filter((event) => isRealRevenueEvent(event))
      .reduce((sum, event) => sum + extractPrice(event), 0),
  );

  const totalPotentialRevenue = roundCurrency(completedRevenue + totalLostAmount);

  return {
    cancelledCount,
    noShowCount,
    cancelledAmount: roundCurrency(cancelledAmount),
    noShowAmount: roundCurrency(noShowAmount),
    totalLostAmount,
    lossRate:
      totalPotentialRevenue > 0
        ? roundCurrency((totalLostAmount / totalPotentialRevenue) * 100)
        : 0,
  };
}

function calculateRevenue(events: AdminAppointmentEventDTO[]) {
  let total = 0;
  let bookings = 0;

  for (const event of events) {
    if (!isRealRevenueEvent(event)) {
      continue;
    }

    total += extractPrice(event);
    bookings += 1;
  }

  return {
    total: roundCurrency(total),
    bookings,
  };
}

function buildRevenueBase(appointmentRevenue: number, bookings: number) {
  return {
    total: appointmentRevenue,
    average: bookings > 0 ? roundCurrency(appointmentRevenue / bookings) : 0,
    previousTotal: 0,
    delta: 0,
    averageTicket: bookings > 0 ? roundCurrency(appointmentRevenue / bookings) : 0,
    totalBookings: bookings,
    appointmentRevenue,
    additionalIncome: 0,
    categories: [],
  };
}

function isInRange(date: Date, start: Date, end: Date) {
  return date >= start && date < end;
}

function buildTrendBucketDefinitions(
  period: ProfitabilityPeriod,
  start: Date,
  end: Date,
) {
  if (period === "day") {
    return Array.from({ length: 24 }, (_, hour) => {
      const bucketStart = new Date(start);
      bucketStart.setHours(hour, 0, 0, 0);

      const bucketEnd = new Date(bucketStart);
      bucketEnd.setHours(hour + 1, 0, 0, 0);

      return {
        key: `${hour}`.padStart(2, "0"),
        label: `${`${hour}`.padStart(2, "0")}h`,
        start: bucketStart,
        end: bucketEnd,
      };
    });
  }

  if (period === "week") {
    const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

    return Array.from({ length: 7 }, (_, index) => {
      const bucketStart = addDays(start, index);
      bucketStart.setHours(0, 0, 0, 0);

      const bucketEnd = addDays(bucketStart, 1);

      return {
        key: formatDay(bucketStart),
        label: weekdayLabels[bucketStart.getDay()] ?? formatDay(bucketStart),
        start: bucketStart,
        end: bucketEnd,
      };
    });
  }

  const buckets: Array<{
    key: string;
    label: string;
    start: Date;
    end: Date;
  }> = [];

  let cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);

  while (cursor <= end) {
    const bucketStart = new Date(cursor);
    const bucketEnd = addDays(bucketStart, 1);

    buckets.push({
      key: formatDay(bucketStart),
      label: `${bucketStart.getDate()}`,
      start: bucketStart,
      end: bucketEnd,
    });

    cursor = bucketEnd;
  }

  return buckets;
}

function buildTrendBuckets(params: {
  period: ProfitabilityPeriod;
  start: Date;
  end: Date;
  events: AdminAppointmentEventDTO[];
  movements: FinanceMovementDTO[];
  markToday?: boolean;
}): ProfitabilityTrendBucketDTO[] {
  const definitions = buildTrendBucketDefinitions(
    params.period,
    params.start,
    params.end,
  );

  const now = new Date();
  const today = new Date();

  return definitions.map((definition) => {
    const isFutureBucket = params.markToday ? definition.start > now : false;

    if (isFutureBucket) {
      return {
        key: definition.key,
        label: definition.label,
        totalRevenue: null,
        appointmentRevenue: null,
        additionalIncome: null,
        expensesTotal: null,
        netResult: null,
        isToday: isSameDay(definition.start, today),
      };
    }

    const bucketEvents = params.events.filter((event) =>
      isInRange(getEventDate(event), definition.start, definition.end),
    );

    const bucketMovements = params.movements.filter((movement) =>
      isInRange(getMovementDate(movement), definition.start, definition.end),
    );

    const revenueData = calculateRevenue(bucketEvents);
    const revenueBreakdown = calculateRevenueBreakdown(
      buildRevenueBase(revenueData.total, revenueData.bookings),
      bucketMovements,
    );

    const totalRevenue = roundCurrency(
      revenueBreakdown.appointmentRevenue + revenueBreakdown.additionalIncome,
    );

    const expenses = calculateExpenses(bucketMovements, totalRevenue);
    const netResult = calculateNetResult(totalRevenue, expenses.total);

    return {
      key: definition.key,
      label: definition.label,
      totalRevenue,
      appointmentRevenue: roundCurrency(revenueBreakdown.appointmentRevenue),
      additionalIncome: roundCurrency(revenueBreakdown.additionalIncome),
      expensesTotal: roundCurrency(expenses.total),
      netResult: roundCurrency(netResult.amount),
      isToday: params.markToday ? isSameDay(definition.start, today) : false,
    };
  });
}

export async function fetchProfitability(
  period: ProfitabilityPeriod,
): Promise<ProfitabilityDTO> {
  const currentWindow = getDateWindow(period, 0);
  const previousWindow = getDateWindow(period, -1);
  const previousRange = getDateRange(period, -1);

  const [
    currentAppointments,
    previousAppointments,
    currentMovementsResponse,
    previousMovementsResponse,
  ] = await Promise.all([
    getAdminAppointmentsRange({
      start_day: currentWindow.start_day,
      end_day: currentWindow.end_day,
    }),
    getAdminAppointmentsRange({
      start_day: previousRange.start_day,
      end_day: previousRange.end_day,
    }),
    fetchFinanceMovementsRange({
      start_day: currentWindow.start_day,
      end_day: currentWindow.end_day,
      period,
    }),
    fetchFinanceMovementsRange({
      start_day: previousRange.start_day,
      end_day: previousRange.end_day,
      period,
    }),
  ]);

  const currentEvents = currentAppointments.events ?? [];
  const previousEvents = previousAppointments.events ?? [];
  const currentMovements: FinanceMovementDTO[] = currentMovementsResponse.items ?? [];
  const previousMovements: FinanceMovementDTO[] = previousMovementsResponse.items ?? [];

  const currentRevenueData = calculateRevenue(currentEvents);
  const previousRevenueData = calculateRevenue(previousEvents);

  const currentRevenueBreakdown = calculateRevenueBreakdown(
    buildRevenueBase(currentRevenueData.total, currentRevenueData.bookings),
    currentMovements,
  );

  const previousRevenueBreakdown = calculateRevenueBreakdown(
    buildRevenueBase(previousRevenueData.total, previousRevenueData.bookings),
    previousMovements,
  );

  const revenueTotal = roundCurrency(
    currentRevenueBreakdown.appointmentRevenue +
      currentRevenueBreakdown.additionalIncome,
  );

  const previousRevenueTotal = roundCurrency(
    previousRevenueBreakdown.appointmentRevenue +
      previousRevenueBreakdown.additionalIncome,
  );

  const losses = calculateLosses(currentEvents);
  const staff = buildStaffAggregation(currentEvents);

  const expenses = calculateExpenses(currentMovements, revenueTotal);
  const netResult = calculateNetResult(revenueTotal, expenses.total);

  const issues = buildProfitabilityIssues({
    revenueTotal,
    previousRevenueTotal,
    losses,
    expenses,
    netResult,
    staff,
  });

  const recommendations = buildProfitabilityRecommendations({
    revenueTotal,
    previousRevenueTotal,
    losses,
    expenses,
    netResult,
    staff,
  });

  const score = buildProfitabilityScore({
    revenueTotal,
    previousRevenueTotal,
    losses,
    expenses,
    netResult,
  });

  const trendBuckets = buildTrendBuckets({
    period,
    start: currentWindow.start,
    end: currentWindow.end,
    events: currentEvents,
    movements: currentMovements,
    markToday: true,
  });

  const previousTrendBuckets = buildTrendBuckets({
    period,
    start: previousWindow.start,
    end: previousWindow.end,
    events: previousEvents,
    movements: previousMovements,
    markToday: false,
  });

  return {
    period,
    generatedAt: new Date().toISOString(),
    score,
    revenue: {
      total: revenueTotal,
      average:
        currentRevenueData.bookings > 0
          ? roundCurrency(revenueTotal / currentRevenueData.bookings)
          : revenueTotal,
      previousTotal: previousRevenueTotal,
      delta: roundCurrency(revenueTotal - previousRevenueTotal),
      averageTicket:
        currentRevenueData.bookings > 0
          ? roundCurrency(revenueTotal / currentRevenueData.bookings)
          : revenueTotal,
      totalBookings: currentRevenueData.bookings,
      appointmentRevenue: currentRevenueBreakdown.appointmentRevenue,
      additionalIncome: currentRevenueBreakdown.additionalIncome,
      categories: currentRevenueBreakdown.categories,
    },
    losses,
    expenses,
    netResult,
    staff,
    movements: currentMovements,
    issues,
    recommendations,
    trends: {
      buckets: trendBuckets,
      previousPeriod: {
        buckets: previousTrendBuckets,
      },
      availableMetrics: Object.keys(PROFITABILITY_TREND_METRIC_LABELS) as Array<
        keyof typeof PROFITABILITY_TREND_METRIC_LABELS
      >,
    },
  };
}