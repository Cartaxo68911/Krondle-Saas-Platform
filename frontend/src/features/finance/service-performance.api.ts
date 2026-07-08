import {
  getAdminAppointmentsRange,
  type AdminAppointmentEventDTO,
} from "@/lib/api/endpoints/admin/appointments";
import { getAdminServices } from "@/lib/api/endpoints/admin/services";

type ServicesDTO = Awaited<ReturnType<typeof getAdminServices>>;
type ServiceDTO = ServicesDTO extends Array<infer T> ? T : never;

export type ServiceRankingItemDTO = {
  serviceId: string;
  serviceName: string;
  bookings?: number;
  revenue?: number;
};

export type ServiceTrendMonthDTO = {
  label: string;
  bookings: number;
  revenue: number;
};

export type ServiceTrendSeriesDTO = {
  serviceId: string;
  serviceName: string;
  months: ServiceTrendMonthDTO[];
};

export type ServicePerformanceDTO = {
  topBooked: ServiceRankingItemDTO[];
  topRevenue: ServiceRankingItemDTO[];
  lowDemand: ServiceRankingItemDTO[];
  trend: ServiceTrendSeriesDTO[];
};

type ServiceMetric = {
  serviceId: string;
  serviceName: string;
  bookings: number;
  revenue: number;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatDateLocal(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function startOfNextMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 1);
}

function addMonths(date: Date, months: number) {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function formatMonthLabel(date: Date) {
  const label = date.toLocaleString("pt-PT", { month: "short" });
  return label.charAt(0).toUpperCase() + label.slice(1).replace(".", "");
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function isConfirmedEvent(event: AdminAppointmentEventDTO) {
  return event.status === "confirmed";
}

function isServiceDeleted(service: ServiceDTO) {
  return "deleted" in service ? Boolean(service.deleted) : false;
}

function isServiceActive(service: ServiceDTO) {
  return "active" in service ? Boolean(service.active) : true;
}

function getServiceName(service: ServiceDTO) {
  return typeof service.name === "string" && service.name.trim()
    ? service.name.trim()
    : "Serviço";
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

function buildMonthBuckets(now = new Date(), count = 6) {
  const currentMonthStart = startOfMonth(now);
  const firstMonthStart = addMonths(currentMonthStart, -(count - 1));

  return Array.from({ length: count }, (_, index) => {
    const date = addMonths(firstMonthStart, index);

    return {
      key: monthKey(date),
      label: formatMonthLabel(date),
      start: startOfMonth(date),
      end: startOfNextMonth(date),
    };
  });
}

function buildBaseMetrics(services: ServiceDTO[]) {
  const visibleServices = services.filter((service) => !isServiceDeleted(service));

  const priceMap = new Map<string, number>();
  const metricsMap = new Map<string, ServiceMetric>();
  const activeServiceIds = new Set<string>();

  for (const service of visibleServices) {
    priceMap.set(service.id, (service.price_cents ?? 0) / 100);

    metricsMap.set(service.id, {
      serviceId: service.id,
      serviceName: getServiceName(service),
      bookings: 0,
      revenue: 0,
    });

    if (isServiceActive(service)) {
      activeServiceIds.add(service.id);
    }
  }

  return {
    visibleServices,
    priceMap,
    metricsMap,
    activeServiceIds,
  };
}

function accumulateMetricsFromEvents(
  events: AdminAppointmentEventDTO[],
  metricsMap: Map<string, ServiceMetric>,
  priceMap: Map<string, number>
) {
  for (const event of events) {
    if (!isConfirmedEvent(event)) continue;

    const metric = metricsMap.get(event.service_id);
    if (!metric) continue;

    metric.bookings += 1;
    metric.revenue += getEventRevenue(event, priceMap);
  }
}

export async function fetchServicePerformance(
  signal?: AbortSignal
): Promise<ServicePerformanceDTO> {
  const now = new Date();
  const monthBuckets = buildMonthBuckets(now, 6);

  const rangeStartDate = monthBuckets[0].start;
  const rangeEndDate = startOfNextMonth(now);

  const rangeStart = formatDateLocal(rangeStartDate);
  const rangeEnd = formatDateLocal(rangeEndDate);

  const [services, appointmentsRange] = await Promise.all([
    getAdminServices({ signal }),
    getAdminAppointmentsRange({
      start_day: rangeStart,
      end_day: rangeEnd,
      signal,
    }),
  ]);

  const { metricsMap, priceMap, activeServiceIds } = buildBaseMetrics(services);

  accumulateMetricsFromEvents(appointmentsRange.events, metricsMap, priceMap);

  const metrics = Array.from(metricsMap.values());

  const topBooked = [...metrics]
    .filter((item) => item.bookings > 0)
    .sort((a, b) => {
      if (b.bookings !== a.bookings) return b.bookings - a.bookings;
      return b.revenue - a.revenue;
    })
    .slice(0, 3)
    .map<ServiceRankingItemDTO>((item) => ({
      serviceId: item.serviceId,
      serviceName: item.serviceName,
      bookings: item.bookings,
    }));

  const topRevenue = [...metrics]
    .filter((item) => item.revenue > 0)
    .sort((a, b) => {
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return b.bookings - a.bookings;
    })
    .slice(0, 3)
    .map<ServiceRankingItemDTO>((item) => ({
      serviceId: item.serviceId,
      serviceName: item.serviceName,
      revenue: item.revenue,
    }));

  const lowDemand = [...metrics]
    .filter((item) => activeServiceIds.has(item.serviceId))
    .sort((a, b) => {
      if (a.bookings !== b.bookings) return a.bookings - b.bookings;
      return a.revenue - b.revenue;
    })
    .slice(0, 3)
    .map<ServiceRankingItemDTO>((item) => ({
      serviceId: item.serviceId,
      serviceName: item.serviceName,
      bookings: item.bookings,
    }));

  const trendCandidates = [...metrics]
    .sort((a, b) => {
        if (b.bookings !== a.bookings) return b.bookings - a.bookings;
        return b.revenue - a.revenue;
    })
    .filter((item) => item.bookings > 0);

    const priorityTrendIds = [
    ...topBooked.map((item) => item.serviceId),
    ...topRevenue.map((item) => item.serviceId),
    ...lowDemand.map((item) => item.serviceId),
    ];

    const trendServiceIds = Array.from(
    new Set([
        ...priorityTrendIds,
        ...trendCandidates.map((item) => item.serviceId),
        ...activeServiceIds,
    ])
    ).slice(0, 9);

  const trend = trendServiceIds.map<ServiceTrendSeriesDTO>((serviceId) => {
    const baseMetric = metricsMap.get(serviceId);

    const months = monthBuckets.map<ServiceTrendMonthDTO>((bucket) => {
      let bookings = 0;
      let revenue = 0;

      for (const event of appointmentsRange.events) {
        if (!isConfirmedEvent(event)) continue;
        if (event.service_id !== serviceId) continue;

        const startsAt = new Date(event.starts_at_local);
        if (Number.isNaN(startsAt.getTime())) continue;
        if (monthKey(startsAt) !== bucket.key) continue;

        bookings += 1;
        revenue += getEventRevenue(event, priceMap);
      }

      return {
        label: bucket.label,
        bookings,
        revenue,
      };
    });

    return {
      serviceId,
      serviceName: baseMetric?.serviceName ?? "Serviço",
      months,
    };
  });

  return {
    topBooked,
    topRevenue,
    lowDemand,
    trend,
  };
}