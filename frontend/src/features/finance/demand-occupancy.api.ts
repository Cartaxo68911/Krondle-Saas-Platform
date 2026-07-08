import {
  getAdminAppointmentsRange,
  type AdminAppointmentEventDTO,
} from "@/lib/api/endpoints/admin/appointments";

export type DemandInsightTone = "positive" | "warning" | "neutral";
export type DemandRecommendationPriority = "high" | "medium" | "low";

export type DemandInsightDTO = {
  id: string;
  title: string;
  description: string;
  tone: DemandInsightTone;
};

export type DemandRecommendationDTO = {
  id: string;
  title: string;
  description: string;
  priority: DemandRecommendationPriority;
};

export type DemandWeekdayItemDTO = {
  weekdayIndex: number;
  weekdayLabel: string;
  bookings: number;
  occupiedMinutes: number;
};

export type DemandHourItemDTO = {
  hour: number;
  label: string;
  bookings: number;
  occupiedMinutes: number;
};

export type DemandHeatmapCellDTO = {
  weekdayIndex: number;
  weekdayLabel: string;
  hour: number;
  hourLabel: string;
  bookings: number;
  occupiedMinutes: number;
  intensity: number;
};

export type DemandTopSlotDTO = {
  weekdayIndex: number;
  weekdayLabel: string;
  hour: number;
  hourLabel: string;
  bookings: number;
  occupiedMinutes: number;
};

export type DemandEntityItemDTO = {
  id: string;
  label: string;
  bookings: number;
  occupiedMinutes: number;
  share: number;
};

export type DemandComparisonDTO = {
  currentBookings: number;
  previousBookings: number;
  bookingsDelta: number;
  currentOccupiedMinutes: number;
  previousOccupiedMinutes: number;
  occupiedMinutesDelta: number;
  currentPeakDayLabel: string;
  previousPeakDayLabel: string;
  currentPeakHourLabel: string;
  previousPeakHourLabel: string;
};

export type DemandSummaryCardDTO = {
  title: string;
  value: string;
  helper: string;
  tone?: "default" | "positive" | "negative" | "warning";
};

export type DemandDebugDTO = {
  rawAppointmentsCount: number;
  normalizedAppointmentsCount: number;
  currentAppointmentsCount: number;
  previousAppointmentsCount: number;
  inferredOpenHour: number;
  inferredCloseHour: number;
};

export type DemandOccupancyDTO = {
  generatedAt: string;
  periodStart: string;
  periodEnd: string;
  previousPeriodStart: string;
  previousPeriodEnd: string;
  totalBookings: number;
  totalOccupiedMinutes: number;
  peakWeekdayLabel: string;
  peakHourLabel: string;
  primaryWindowLabel: string;
  deadSlotLabel: string;
  comparison: DemandComparisonDTO;
  summaryCards: DemandSummaryCardDTO[];
  weekdayDemand: DemandWeekdayItemDTO[];
  hourlyDemand: DemandHourItemDTO[];
  heatmap: DemandHeatmapCellDTO[];
  deadSlots: DemandTopSlotDTO[];
  peakSlots: DemandTopSlotDTO[];
  topStaff: DemandEntityItemDTO[];
  topServices: DemandEntityItemDTO[];
  insights: DemandInsightDTO[];
  recommendations: DemandRecommendationDTO[];
  debug: DemandDebugDTO;
};

type NormalizedAppointment = {
  id: string;
  start: Date;
  end: Date;
  weekdayIndex: number;
  startHour: number;
  status: AdminAppointmentEventDTO["status"];
  durationMinutes: number;
  staffId: string;
  staffName: string;
  serviceId: string;
  serviceName: string;
};

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DEFAULT_OPEN_HOUR = 9;
const DEFAULT_CLOSE_HOUR = 20;

const NON_OCCUPYING_STATUSES = new Set<AdminAppointmentEventDTO["status"]>([
  "cancelled",
  "no_show",
]);

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function endOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

function startOfWeek(date: Date) {
  const next = startOfDay(date);
  const day = next.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  next.setDate(next.getDate() + diff);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function weekdayLabel(index: number) {
  return WEEKDAY_LABELS[index] ?? `Dia ${index}`;
}

function hourLabel(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

function formatDelta(value: number) {
  if (value === 0) return "Estável";
  return `${value > 0 ? "+" : ""}${value}`;
}

function toDayString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseApiDate(dateValue: string) {
  const parsed = new Date(dateValue);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getDurationMinutes(start: Date, end: Date) {
  const diff = end.getTime() - start.getTime();
  if (diff <= 0) return 0;
  return Math.round(diff / 60_000);
}

function safeLabel(value: string | null | undefined, fallback: string) {
  const cleaned = value?.trim();
  return cleaned ? cleaned : fallback;
}

async function readAppointmentsRange(start: Date, end: Date): Promise<AdminAppointmentEventDTO[]> {
  const response = await getAdminAppointmentsRange({
    start_day: toDayString(start),
    end_day: toDayString(end),
  });

  return response.events ?? [];
}

function normalizeAppointments(rawItems: AdminAppointmentEventDTO[]): NormalizedAppointment[] {
  return rawItems
    .map((item) => {
      const start = parseApiDate(item.starts_at_local) ?? parseApiDate(item.starts_at);
      const end = parseApiDate(item.ends_at_local) ?? parseApiDate(item.ends_at);

      if (!start || !end || end <= start) {
        return null;
      }

      return {
        id: item.id,
        start,
        end,
        weekdayIndex: start.getDay(),
        startHour: start.getHours(),
        status: item.status,
        durationMinutes: getDurationMinutes(start, end),
        staffId: item.staff_id,
        staffName: safeLabel(item.staff_name, "Staff sem nome"),
        serviceId: item.service_id,
        serviceName: safeLabel(item.service_name, "Serviço sem nome"),
      };
    })
    .filter((item): item is NormalizedAppointment => Boolean(item));
}

function inferBusinessHours(appointments: NormalizedAppointment[]) {
  if (!appointments.length) {
    return {
      openHour: DEFAULT_OPEN_HOUR,
      closeHour: DEFAULT_CLOSE_HOUR,
    };
  }

  const minHour = Math.min(...appointments.map((item) => item.start.getHours()));
  const maxHour = Math.max(...appointments.map((item) => item.end.getHours()));

  return {
    openHour: clamp(minHour, 7, 12),
    closeHour: clamp(Math.max(maxHour + 1, minHour + 1), 13, 22),
  };
}

function buildHeatmap(
  appointments: NormalizedAppointment[],
  openHour: number,
  closeHour: number,
): DemandHeatmapCellDTO[] {
  const occupyingAppointments = appointments.filter(
    (item) => !NON_OCCUPYING_STATUSES.has(item.status),
  );

  const cells: DemandHeatmapCellDTO[] = [];

  for (let weekdayIndex = 1; weekdayIndex <= 6; weekdayIndex += 1) {
    for (let hour = openHour; hour < closeHour; hour += 1) {
      const slotAppointments = occupyingAppointments.filter(
        (item) => item.weekdayIndex === weekdayIndex && item.startHour === hour,
      );

      const bookings = slotAppointments.length;
      const occupiedMinutes = slotAppointments.reduce(
        (sum, item) => sum + item.durationMinutes,
        0,
      );

      cells.push({
        weekdayIndex,
        weekdayLabel: weekdayLabel(weekdayIndex),
        hour,
        hourLabel: hourLabel(hour),
        bookings,
        occupiedMinutes,
        intensity: 0,
      });
    }
  }

  const maxBookings = Math.max(...cells.map((cell) => cell.bookings), 0);

  return cells.map((cell) => ({
    ...cell,
    intensity:
      maxBookings > 0 ? clamp(Math.round((cell.bookings / maxBookings) * 100), 0, 100) : 0,
  }));
}

function buildWeekdayDemand(cells: DemandHeatmapCellDTO[]): DemandWeekdayItemDTO[] {
  return Array.from({ length: 6 }, (_, index) => index + 1).map((weekdayIndex) => {
    const weekdayCells = cells.filter((cell) => cell.weekdayIndex === weekdayIndex);

    return {
      weekdayIndex,
      weekdayLabel: weekdayLabel(weekdayIndex),
      bookings: weekdayCells.reduce((sum, cell) => sum + cell.bookings, 0),
      occupiedMinutes: weekdayCells.reduce((sum, cell) => sum + cell.occupiedMinutes, 0),
    };
  });
}

function buildHourlyDemand(
  cells: DemandHeatmapCellDTO[],
  openHour: number,
  closeHour: number,
): DemandHourItemDTO[] {
  return Array.from({ length: closeHour - openHour }, (_, offset) => openHour + offset).map(
    (hour) => {
      const hourCells = cells.filter((cell) => cell.hour === hour);

      return {
        hour,
        label: hourLabel(hour),
        bookings: hourCells.reduce((sum, cell) => sum + cell.bookings, 0),
        occupiedMinutes: hourCells.reduce((sum, cell) => sum + cell.occupiedMinutes, 0),
      };
    },
  );
}

function buildEntityRanking(
  appointments: NormalizedAppointment[],
  entity: "staff" | "service",
): DemandEntityItemDTO[] {
  const activeAppointments = appointments.filter((item) => !NON_OCCUPYING_STATUSES.has(item.status));
  const totalBookings = activeAppointments.length;

  const map = new Map<string, { label: string; bookings: number; occupiedMinutes: number }>();

  for (const item of activeAppointments) {
    const id = entity === "staff" ? item.staffId : item.serviceId;
    const label = entity === "staff" ? item.staffName : item.serviceName;

    const current = map.get(id) ?? { label, bookings: 0, occupiedMinutes: 0 };
    current.bookings += 1;
    current.occupiedMinutes += item.durationMinutes;
    map.set(id, current);
  }

  return [...map.entries()]
    .map(([id, value]) => ({
      id,
      label: value.label,
      bookings: value.bookings,
      occupiedMinutes: value.occupiedMinutes,
      share: totalBookings > 0 ? Math.round((value.bookings / totalBookings) * 100) : 0,
    }))
    .sort((a, b) => b.bookings - a.bookings || b.occupiedMinutes - a.occupiedMinutes)
    .slice(0, 5);
}

function findPeakWeekdayLabel(items: DemandWeekdayItemDTO[]) {
  const peak = [...items].sort((a, b) => b.bookings - a.bookings)[0];
  return peak && peak.bookings > 0 ? peak.weekdayLabel : "Sem dados";
}

function findPeakHourLabel(items: DemandHourItemDTO[]) {
  const peak = [...items].sort((a, b) => b.bookings - a.bookings)[0];
  return peak && peak.bookings > 0 ? peak.label : "Sem dados";
}

function findDeadSlotLabel(cells: DemandHeatmapCellDTO[]) {
  const deadSlot = [...cells]
    .filter((cell) => cell.bookings === 0)
    .sort((a, b) => a.hour - b.hour || a.weekdayIndex - b.weekdayIndex)[0];

  if (!deadSlot) return "Sem dados";
  return `${deadSlot.weekdayLabel} ${deadSlot.hourLabel}`;
}

function buildPrimaryWindowLabel(hourlyDemand: DemandHourItemDTO[]) {
  const windows = [
    { label: "Manhã", start: 8, end: 12 },
    { label: "Almoço", start: 12, end: 14 },
    { label: "Tarde", start: 14, end: 17 },
    { label: "Fim do dia", start: 17, end: 21 },
  ];

  const ranked = windows.map((window) => {
    const bookings = hourlyDemand
      .filter((item) => item.hour >= window.start && item.hour < window.end)
      .reduce((sum, item) => sum + item.bookings, 0);

    return { ...window, bookings };
  });

  const strongest = ranked.sort((a, b) => b.bookings - a.bookings)[0];
  if (!strongest || strongest.bookings <= 0) return "Sem padrão forte";
  return strongest.label;
}

function getWindowBreakdown(hourlyDemand: DemandHourItemDTO[]) {
  const windows = [
    { key: "morning", label: "manhã", start: 8, end: 12 },
    { key: "lunch", label: "almoço", start: 12, end: 14 },
    { key: "afternoon", label: "tarde", start: 14, end: 17 },
    { key: "evening", label: "fim do dia", start: 17, end: 21 },
  ] as const;

  const items = windows.map((window) => {
    const bookings = hourlyDemand
      .filter((item) => item.hour >= window.start && item.hour < window.end)
      .reduce((sum, item) => sum + item.bookings, 0);

    return {
      label: window.label,
      bookings,
    };
  });

  const total = items.reduce((sum, item) => sum + item.bookings, 0);

  return items
    .map((item) => ({
      ...item,
      share: total > 0 ? Math.round((item.bookings / total) * 100) : 0,
    }))
    .sort((a, b) => b.bookings - a.bookings);
}

function sortDeadSlots(cells: DemandHeatmapCellDTO[]): DemandTopSlotDTO[] {
  return [...cells]
    .filter((cell) => cell.bookings === 0)
    .sort((a, b) => a.hour - b.hour || a.weekdayIndex - b.weekdayIndex)
    .slice(0, 3)
    .map((cell) => ({
      weekdayIndex: cell.weekdayIndex,
      weekdayLabel: cell.weekdayLabel,
      hour: cell.hour,
      hourLabel: cell.hourLabel,
      bookings: cell.bookings,
      occupiedMinutes: cell.occupiedMinutes,
    }));
}

function sortPeakSlots(cells: DemandHeatmapCellDTO[]): DemandTopSlotDTO[] {
  return [...cells]
    .filter((cell) => cell.bookings > 0)
    .sort((a, b) => b.bookings - a.bookings || b.occupiedMinutes - a.occupiedMinutes)
    .slice(0, 3)
    .map((cell) => ({
      weekdayIndex: cell.weekdayIndex,
      weekdayLabel: cell.weekdayLabel,
      hour: cell.hour,
      hourLabel: cell.hourLabel,
      bookings: cell.bookings,
      occupiedMinutes: cell.occupiedMinutes,
    }));
}

function buildComparison(
  currentWeekdayDemand: DemandWeekdayItemDTO[],
  previousWeekdayDemand: DemandWeekdayItemDTO[],
  currentHourlyDemand: DemandHourItemDTO[],
  previousHourlyDemand: DemandHourItemDTO[],
): DemandComparisonDTO {
  const currentBookings = currentWeekdayDemand.reduce((sum, item) => sum + item.bookings, 0);
  const previousBookings = previousWeekdayDemand.reduce((sum, item) => sum + item.bookings, 0);

  const currentOccupiedMinutes = currentWeekdayDemand.reduce(
    (sum, item) => sum + item.occupiedMinutes,
    0,
  );
  const previousOccupiedMinutes = previousWeekdayDemand.reduce(
    (sum, item) => sum + item.occupiedMinutes,
    0,
  );

  return {
    currentBookings,
    previousBookings,
    bookingsDelta: currentBookings - previousBookings,
    currentOccupiedMinutes,
    previousOccupiedMinutes,
    occupiedMinutesDelta: currentOccupiedMinutes - previousOccupiedMinutes,
    currentPeakDayLabel: findPeakWeekdayLabel(currentWeekdayDemand),
    previousPeakDayLabel: findPeakWeekdayLabel(previousWeekdayDemand),
    currentPeakHourLabel: findPeakHourLabel(currentHourlyDemand),
    previousPeakHourLabel: findPeakHourLabel(previousHourlyDemand),
  };
}

function buildSummaryCards(
  totalBookings: number,
  peakWeekdayLabel: string,
  peakHourLabel: string,
  deadSlotLabel: string,
  primaryWindowLabel: string,
  comparison: DemandComparisonDTO,
): DemandSummaryCardDTO[] {
  return [
    {
      title: "Marcações na semana",
      value: String(totalBookings),
      helper: `Face à semana anterior: ${formatDelta(comparison.bookingsDelta)}`,
      tone:
        comparison.bookingsDelta > 0
          ? "positive"
          : comparison.bookingsDelta < 0
            ? "negative"
            : "default",
    },
    {
      title: "Dia mais forte",
      value: peakWeekdayLabel,
      helper: "Dia com maior volume de marcações",
    },
    {
      title: "Hora mais forte",
      value: peakHourLabel,
      helper: "Hora com maior concentração de bookings",
    },
    {
      title: "Faixa dominante",
      value: primaryWindowLabel,
      helper: "Período do dia com mais tração",
      tone: "positive",
    },
    {
      title: "Horário morto principal",
      value: deadSlotLabel,
      helper: "Janela mais fraca da semana",
      tone: "warning",
    },
  ];
}

function buildInsights(
  weekdayDemand: DemandWeekdayItemDTO[],
  hourlyDemand: DemandHourItemDTO[],
  deadSlots: DemandTopSlotDTO[],
  peakSlots: DemandTopSlotDTO[],
  comparison: DemandComparisonDTO,
  primaryWindowLabel: string,
  topStaff: DemandEntityItemDTO[],
  topServices: DemandEntityItemDTO[],
): DemandInsightDTO[] {
  const insights: DemandInsightDTO[] = [];

  const totalBookings = weekdayDemand.reduce((sum, item) => sum + item.bookings, 0);
  const strongestDay = [...weekdayDemand].sort((a, b) => b.bookings - a.bookings)[0];
  const strongestHour = [...hourlyDemand].sort((a, b) => b.bookings - a.bookings)[0];
  const emptyDays = weekdayDemand.filter((item) => item.bookings === 0);
  const activeDays = weekdayDemand.filter((item) => item.bookings > 0);
  const windows = getWindowBreakdown(hourlyDemand);
  const strongestWindow = windows[0];
  const secondWindow = windows[1];
  const topStaffItem = topStaff[0];
  const topServiceItem = topServices[0];

  if (strongestDay && strongestDay.bookings > 0) {
    const dayShare = totalBookings > 0 ? Math.round((strongestDay.bookings / totalBookings) * 100) : 0;

    insights.push({
      id: "peak-day",
      title: "Dia com maior procura",
      description: `${strongestDay.weekdayLabel} é o dia mais forte da semana, com ${strongestDay.bookings} marcações${dayShare > 0 ? ` (${dayShare}% do total)` : ""}.`,
      tone: "positive",
    });
  }

  if (strongestHour && strongestHour.bookings > 0) {
    insights.push({
      id: "peak-hour",
      title: "Hora com maior concentração",
      description: `${strongestHour.label} é a hora com mais bookings, o que indica maior tração nesse bloco.`,
      tone: "positive",
    });
  }

  if (primaryWindowLabel !== "Sem padrão forte" && strongestWindow && strongestWindow.bookings > 0) {
    insights.push({
      id: "window-dominance",
      title: "Faixa horária dominante",
      description: `A procura concentra-se sobretudo em ${primaryWindowLabel.toLowerCase()}, que representa ${strongestWindow.share}% das marcações do período.`,
      tone: strongestWindow.share >= 60 ? "warning" : "positive",
    });
  }

  if (emptyDays.length >= 2) {
    const labels = emptyDays.map((item) => item.weekdayLabel).join(", ");
    insights.push({
      id: "multiple-empty-days",
      title: "Dias completamente vazios",
      description: `${labels} não registaram qualquer marcação nesta semana.`,
      tone: "warning",
    });
  }

  if (activeDays.length >= 3) {
    const sortedActiveDays = [...activeDays].sort((a, b) => b.bookings - a.bookings);
    const first = sortedActiveDays[0];
    const third = sortedActiveDays[2];

    if (first && third && first.bookings >= third.bookings * 2 && third.bookings > 0) {
      insights.push({
        id: "unbalanced-week",
        title: "Semana pouco equilibrada",
        description: `Os dias fortes estão muito acima dos restantes. ${first.weekdayLabel} tem pelo menos o dobro das marcações do terceiro dia mais forte.`,
        tone: "neutral",
      });
    }
  }

  if (deadSlots.length > 0) {
    const dead = deadSlots[0];
    insights.push({
      id: "dead-slot",
      title: "Horário morto",
      description: `${dead.weekdayLabel} às ${dead.hourLabel} surge como a janela mais fraca da semana.`,
      tone: "warning",
    });
  }

  if (peakSlots.length > 0 && totalBookings > 0) {
    const topTwoBookings = peakSlots.slice(0, 2).reduce((sum, slot) => sum + slot.bookings, 0);
    const share = Math.round((topTwoBookings / totalBookings) * 100);

    if (share >= 40) {
      insights.push({
        id: "concentration",
        title: "Procura concentrada",
        description: `${share}% das marcações da semana estão concentradas nos dois blocos mais fortes.`,
        tone: share >= 60 ? "warning" : "neutral",
      });
    }
  }

  if (topStaffItem && topStaffItem.share >= 50) {
    insights.push({
      id: "staff-dependency",
      title: "Dependência de um colaborador",
      description: `${topStaffItem.label} concentra ${topStaffItem.share}% das marcações da semana.`,
      tone: "warning",
    });
  } else if (topStaffItem) {
    insights.push({
      id: "staff-leading",
      title: "Colaborador com maior tração",
      description: `${topStaffItem.label} lidera a procura com ${topStaffItem.bookings} marcações.`,
      tone: "positive",
    });
  }

  if (topServiceItem && topServiceItem.share >= 50) {
    insights.push({
      id: "service-dependency",
      title: "Dependência de um serviço",
      description: `${topServiceItem.label} representa ${topServiceItem.share}% das marcações da semana.`,
      tone: "warning",
    });
  } else if (topServiceItem) {
    insights.push({
      id: "service-leading",
      title: "Serviço com maior procura",
      description: `${topServiceItem.label} é o serviço com maior tração no período.`,
      tone: "positive",
    });
  }

  if (comparison.bookingsDelta > 0) {
    insights.push({
      id: "vs-up",
      title: "Semana em crescimento",
      description: `Houve mais ${comparison.bookingsDelta} marcações do que na semana anterior.`,
      tone: "positive",
    });
  } else if (comparison.bookingsDelta < 0) {
    insights.push({
      id: "vs-down",
      title: "Semana abaixo da anterior",
      description: `Registaram-se menos ${Math.abs(comparison.bookingsDelta)} marcações do que na semana anterior.`,
      tone: "warning",
    });
  }

  if (comparison.currentOccupiedMinutes > comparison.previousOccupiedMinutes) {
    const deltaHours = ((comparison.currentOccupiedMinutes - comparison.previousOccupiedMinutes) / 60).toFixed(1);
    insights.push({
      id: "time-up",
      title: "Mais horas ocupadas",
      description: `A agenda ganhou ${deltaHours}h marcadas face à semana anterior.`,
      tone: "positive",
    });
  } else if (comparison.currentOccupiedMinutes < comparison.previousOccupiedMinutes) {
    const deltaHours = ((comparison.previousOccupiedMinutes - comparison.currentOccupiedMinutes) / 60).toFixed(1);
    insights.push({
      id: "time-down",
      title: "Menos horas ocupadas",
      description: `A agenda perdeu ${deltaHours}h marcadas face à semana anterior.`,
      tone: "warning",
    });
  }

  if (
    strongestWindow &&
    secondWindow &&
    strongestWindow.bookings > 0 &&
    strongestWindow.share >= 65
  ) {
    insights.push({
      id: "window-concentration-risk",
      title: "Procura demasiado concentrada",
      description: `${strongestWindow.label[0].toUpperCase()}${strongestWindow.label.slice(
        1,
      )} concentra ${strongestWindow.share}% da procura. Vale reforçar ações para ${secondWindow.label}.`,
      tone: "warning",
    });
  }

  return insights.slice(0, 8);
}

function buildRecommendations(
  weekdayDemand: DemandWeekdayItemDTO[],
  hourlyDemand: DemandHourItemDTO[],
  comparison: DemandComparisonDTO,
  topStaff: DemandEntityItemDTO[],
  topServices: DemandEntityItemDTO[],
): DemandRecommendationDTO[] {
  const recommendations: DemandRecommendationDTO[] = [];

  const totalBookings = weekdayDemand.reduce((sum, item) => sum + item.bookings, 0);
  const strongestDay = [...weekdayDemand].sort((a, b) => b.bookings - a.bookings)[0];
  const weakestDay = [...weekdayDemand].sort((a, b) => a.bookings - b.bookings)[0];
  const strongestHour = [...hourlyDemand].sort((a, b) => b.bookings - a.bookings)[0];
  const windows = getWindowBreakdown(hourlyDemand);
  const strongestWindow = windows[0];
  const secondWindow = windows[1];
  const emptyDays = weekdayDemand.filter((item) => item.bookings === 0);
  const topStaffItem = topStaff[0];
  const topServiceItem = topServices[0];

  if (
    strongestDay &&
    totalBookings > 0 &&
    Math.round((strongestDay.bookings / totalBookings) * 100) >= 50
  ) {
    recommendations.push({
      id: "spread-demand-across-week",
      title: "Reduzir dependência de um único dia",
      description: `Grande parte da procura está concentrada em ${strongestDay.weekdayLabel}. Cria campanhas ou incentivos para puxar marcações para os dias mais fracos.`,
      priority: "high",
    });
  }

  if (strongestWindow && strongestWindow.share >= 65) {
    recommendations.push({
      id: "rebalance-time-windows",
      title: "Redistribuir procura por faixa horária",
      description: `A procura está demasiado concentrada em ${strongestWindow.label}. Promove horários alternativos, sobretudo ${secondWindow?.label ?? "noutras janelas"}.`,
      priority: "high",
    });
  }

  if (emptyDays.length > 0) {
    recommendations.push({
      id: "activate-empty-days",
      title: "Ativar dias sem marcações",
      description: `Existem dias sem procura (${emptyDays.map((d) => d.weekdayLabel).join(", ")}). Vale testar campanhas locais, descontos por horário ou reforço de comunicação nesses dias.`,
      priority: "high",
    });
  }

  if (comparison.bookingsDelta < 0) {
    recommendations.push({
      id: "recover-weekly-drop",
      title: "Recuperar quebra face à semana anterior",
      description: `A semana atual está abaixo da anterior. Revê os blocos fortes habituais e ativa ações rápidas para recuperar marcações já na próxima semana.`,
      priority: "high",
    });
  }

  if (topStaffItem && topStaffItem.share >= 50) {
    recommendations.push({
      id: "highlight-top-staff",
      title: "Aproveitar colaborador com maior procura",
      description: `${topStaffItem.label} concentra grande parte das marcações. Garante disponibilidade nos horários mais fortes e considera reforçar visibilidade deste colaborador.`,
      priority: "medium",
    });
  }

  if (topServiceItem && topServiceItem.share >= 50) {
    recommendations.push({
      id: "reduce-service-dependency",
      title: "Reduzir dependência de um só serviço",
      description: `${topServiceItem.label} domina a procura. Faz sentido promover serviços complementares nos dias e horas mais fracos.`,
      priority: "high",
    });
  }

  if (strongestHour && strongestHour.bookings > 0) {
    recommendations.push({
      id: "protect-peak-slot",
      title: "Proteger os blocos mais fortes",
      description: `Os horários em torno de ${strongestHour.label} concentram mais procura. Garante disponibilidade e evita perder essas janelas por má distribuição.`,
      priority: "medium",
    });
  }

  if (weakestDay && weakestDay.bookings > 0 && strongestDay && weakestDay.weekdayIndex !== strongestDay.weekdayIndex) {
    recommendations.push({
      id: "strengthen-mid-days",
      title: "Reforçar os dias intermédios",
      description: `${weakestDay.weekdayLabel} está ativo, mas ainda fraco. Trabalha este dia como alternativa aos blocos já saturados.`,
      priority: "medium",
    });
  }

  if (topServiceItem && topServiceItem.share < 50) {
    recommendations.push({
      id: "promote-secondary-services",
      title: "Promover serviços secundários",
      description: `Existe espaço para usar os blocos mais fracos para empurrar serviços fora do topo atual e equilibrar a agenda.`,
      priority: "medium",
    });
  }

  if (comparison.bookingsDelta >= 0 && comparison.currentOccupiedMinutes >= comparison.previousOccupiedMinutes) {
    recommendations.push({
      id: "maintain-healthy-pattern",
      title: "Manter padrão atual e testar expansão",
      description: `A procura está estável ou a subir. Faz sentido reforçar gradualmente os blocos mais fortes sem descurar a distribuição pelos restantes dias.`,
      priority: "low",
    });
  }

  if (!recommendations.length) {
    recommendations.push({
      id: "monitor-pattern",
      title: "Continuar a monitorizar padrão de procura",
      description: "Ainda não existe sinal suficiente para uma ação forte. Mantém acompanhamento semanal até surgir uma tendência mais clara.",
      priority: "low",
    });
  }

  const priorityOrder: Record<DemandRecommendationPriority, number> = {
    high: 0,
    medium: 1,
    low: 2,
  };

  return recommendations
    .sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])
    .slice(0, 5);
}

export async function fetchDemandOccupancy(
  referenceDateInput?: string | Date,
): Promise<DemandOccupancyDTO> {
  const referenceDate =
    referenceDateInput instanceof Date
      ? referenceDateInput
      : referenceDateInput
        ? new Date(referenceDateInput)
        : new Date();

  const currentWeekStart = startOfWeek(referenceDate);
  const currentWeekEnd = endOfDay(addDays(currentWeekStart, 6));
  const previousWeekStart = addDays(currentWeekStart, -7);
  const previousWeekEnd = endOfDay(addDays(previousWeekStart, 6));

  const rawAppointments = await readAppointmentsRange(previousWeekStart, currentWeekEnd);
  const normalized = normalizeAppointments(rawAppointments);

  const businessHours = inferBusinessHours(normalized);

  const currentAppointments = normalized.filter(
    (item) => item.start >= currentWeekStart && item.start <= currentWeekEnd,
  );

  const previousAppointments = normalized.filter(
    (item) => item.start >= previousWeekStart && item.start <= previousWeekEnd,
  );

  const currentHeatmap = buildHeatmap(
    currentAppointments,
    businessHours.openHour,
    businessHours.closeHour,
  );

  const previousHeatmap = buildHeatmap(
    previousAppointments,
    businessHours.openHour,
    businessHours.closeHour,
  );

  const weekdayDemand = buildWeekdayDemand(currentHeatmap);
  const previousWeekdayDemand = buildWeekdayDemand(previousHeatmap);

  const hourlyDemand = buildHourlyDemand(
    currentHeatmap,
    businessHours.openHour,
    businessHours.closeHour,
  );

  const previousHourlyDemand = buildHourlyDemand(
    previousHeatmap,
    businessHours.openHour,
    businessHours.closeHour,
  );

  const totalBookings = weekdayDemand.reduce((sum, item) => sum + item.bookings, 0);
  const totalOccupiedMinutes = weekdayDemand.reduce((sum, item) => sum + item.occupiedMinutes, 0);

  const comparison = buildComparison(
    weekdayDemand,
    previousWeekdayDemand,
    hourlyDemand,
    previousHourlyDemand,
  );

  const peakSlots = sortPeakSlots(currentHeatmap);
  const deadSlots = sortDeadSlots(currentHeatmap);

  const peakWeekdayLabel = findPeakWeekdayLabel(weekdayDemand);
  const peakHourLabel = findPeakHourLabel(hourlyDemand);
  const primaryWindowLabel = buildPrimaryWindowLabel(hourlyDemand);
  const deadSlotLabel = findDeadSlotLabel(currentHeatmap);
  const topStaff = buildEntityRanking(currentAppointments, "staff");
  const topServices = buildEntityRanking(currentAppointments, "service");

  return {
    generatedAt: new Date().toISOString(),
    periodStart: currentWeekStart.toISOString(),
    periodEnd: currentWeekEnd.toISOString(),
    previousPeriodStart: previousWeekStart.toISOString(),
    previousPeriodEnd: previousWeekEnd.toISOString(),
    totalBookings,
    totalOccupiedMinutes,
    peakWeekdayLabel,
    peakHourLabel,
    primaryWindowLabel,
    deadSlotLabel,
    comparison,
    summaryCards: buildSummaryCards(
      totalBookings,
      peakWeekdayLabel,
      peakHourLabel,
      deadSlotLabel,
      primaryWindowLabel,
      comparison,
    ),
    weekdayDemand,
    hourlyDemand,
    heatmap: currentHeatmap,
    deadSlots,
    peakSlots,
    topStaff,
    topServices,
    insights: buildInsights(
      weekdayDemand,
      hourlyDemand,
      deadSlots,
      peakSlots,
      comparison,
      primaryWindowLabel,
      topStaff,
      topServices,
    ),
    recommendations: buildRecommendations(
      weekdayDemand,
      hourlyDemand,
      comparison,
      topStaff,
      topServices,
    ),
    debug: {
      rawAppointmentsCount: rawAppointments.length,
      normalizedAppointmentsCount: normalized.length,
      currentAppointmentsCount: currentAppointments.length,
      previousAppointmentsCount: previousAppointments.length,
      inferredOpenHour: businessHours.openHour,
      inferredCloseHour: businessHours.closeHour,
    },
  };
}