"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import StaffHeatmap from "@/components/admin/finance/StaffHeatmap";
import {
  fetchStaffPerformance,
  type StaffActionAlertDTO,
  type StaffComparisonMetricKey,
  type StaffHeatmapCellDTO,
  type StaffInsightDTO,
  type StaffPerformanceItemDTO,
  type StaffTrendMetricDTO,
} from "@/features/finance/staff-performance.api";
import "./staff-performance.css";

type Period = "week" | "month";
type StaffPerformanceDTO = Awaited<ReturnType<typeof fetchStaffPerformance>>;

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function formatMoney(value: number) {
  return value.toLocaleString("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPercent(value: number) {
  return `${value.toFixed(0)}%`;
}

function formatMinutes(value: number) {
  return `${Math.round(value)} min`;
}

function getPeriodDescription(period: Period) {
  if (period === "week") {
    return "Leitura semanal de produtividade, ocupação, alertas e tendências por colaborador.";
  }

  return "Leitura mensal de produtividade, ocupação, alertas e tendências por colaborador.";
}

function getMetricLabel(metric: StaffComparisonMetricKey) {
  switch (metric) {
    case "bookingCount":
      return "Marcações";
    case "revenue":
      return "Receita";
    case "occupancyRate":
      return "Ocupação";
    case "averageRevenue":
      return "Receita média";
    case "cancellationRate":
      return "Cancelamento";
    default:
      return "Métrica";
  }
}

function getMetricValue(
  item: StaffPerformanceItemDTO,
  metric: StaffComparisonMetricKey
) {
  switch (metric) {
    case "bookingCount":
      return item.bookingCount;
    case "revenue":
      return item.revenue;
    case "occupancyRate":
      return item.occupancyRate;
    case "averageRevenue":
      return item.averageRevenue;
    case "cancellationRate":
      return item.cancellationRate;
    default:
      return 0;
  }
}

function formatMetricValue(metric: StaffComparisonMetricKey, value: number) {
  switch (metric) {
    case "revenue":
    case "averageRevenue":
      return `${formatMoney(value)}€`;
    case "occupancyRate":
    case "cancellationRate":
      return formatPercent(value);
    case "bookingCount":
    default:
      return String(Math.round(value));
  }
}

function getComparisonTone(
  metric: StaffComparisonMetricKey,
  left: number,
  right: number
) {
  if (left === right) return "is-equal";

  const lowerIsBetter = metric === "cancellationRate";

  if (lowerIsBetter) {
    return left < right ? "is-better" : "is-worse";
  }

  return left > right ? "is-better" : "is-worse";
}

function getInsightCardTitle(type: StaffInsightDTO["type"]) {
  switch (type) {
    case "top_performer":
      return "Top performer";
    case "risk":
      return "Risco";
    case "opportunity":
      return "Oportunidade";
    case "low_performer":
      return "Atenção";
    default:
      return "Insight";
  }
}

function getInsightTone(type: StaffInsightDTO["type"]) {
  switch (type) {
    case "top_performer":
      return "is-top";
    case "risk":
      return "is-risk";
    case "opportunity":
      return "is-opportunity";
    case "low_performer":
      return "is-low";
    default:
      return "";
  }
}

function getAlertTone(tone: StaffActionAlertDTO["tone"]) {
  switch (tone) {
    case "warning":
      return "is-warning";
    case "opportunity":
      return "is-opportunity";
    case "info":
    default:
      return "is-info";
  }
}

function formatTrendValue(
  metric: "bookings" | "revenue" | "cancellations",
  value: number
) {
  if (metric === "revenue") {
    return `${formatMoney(value)}€`;
  }

  return String(Math.round(value));
}

function getTrendDeltaLabel(
  metric: "bookings" | "revenue" | "cancellations",
  trend: StaffTrendMetricDTO
) {
  if (trend.direction === "stable") return "Sem variação";

  const absDelta = Math.abs(trend.delta);

  if (metric === "revenue") {
    return `${trend.direction === "up" ? "+" : "-"}${formatMoney(absDelta)}€`;
  }

  return `${trend.direction === "up" ? "+" : "-"}${Math.round(absDelta)}`;
}

function TrendMiniRow(props: {
  label: string;
  metric: "bookings" | "revenue" | "cancellations";
  trend: StaffTrendMetricDTO;
}) {
  const { label, metric, trend } = props;
  const max = Math.max(trend.current, trend.previous, 1);
  const previousWidth = `${(trend.previous / max) * 100}%`;
  const currentWidth = `${(trend.current / max) * 100}%`;

  return (
    <div className="krStaffTrendMini__row">
      <div className="krStaffTrendMini__head">
        <span>{label}</span>
        <strong className={`krStaffTrendMini__delta is-${trend.direction}`}>
          {getTrendDeltaLabel(metric, trend)}
        </strong>
      </div>

      <div className="krStaffTrendMini__bars">
        <div className="krStaffTrendMini__barGroup">
          <span className="krStaffTrendMini__barLabel">Anterior</span>
          <div className="krStaffTrendMini__track">
            <span
              className="krStaffTrendMini__fill is-previous"
              style={{ width: previousWidth }}
            />
          </div>
          <span className="krStaffTrendMini__value">
            {formatTrendValue(metric, trend.previous)}
          </span>
        </div>

        <div className="krStaffTrendMini__barGroup">
          <span className="krStaffTrendMini__barLabel">Atual</span>
          <div className="krStaffTrendMini__track">
            <span
              className={`krStaffTrendMini__fill is-current is-${trend.direction}`}
              style={{ width: currentWidth }}
            />
          </div>
          <span className="krStaffTrendMini__value">
            {formatTrendValue(metric, trend.current)}
          </span>
        </div>
      </div>
    </div>
  );
}

function StaffOverviewCard(props: {
  item: StaffPerformanceItemDTO;
  selected: boolean;
  onClick: () => void;
  insightTypes: StaffInsightDTO["type"][];
}) {
  const { item, selected, onClick, insightTypes } = props;

  const showTop = insightTypes.includes("top_performer");
  const showRisk = insightTypes.includes("risk");

  return (
    <button
      type="button"
      className={`krStaffPerformanceCard ${selected ? "is-selected" : ""}`}
      onClick={onClick}
    >
      <div className="krStaffPerformanceCard__header">
        <div className="krStaffPerformanceCard__identity">
          <span
            className="krStaffPerformanceCard__dot"
            style={{ backgroundColor: item.colorHex ?? undefined }}
          />
          <div>
            <strong className="krStaffPerformanceCard__name">{item.staffName}</strong>
            <span className="krStaffPerformanceCard__meta">
              {item.active ? "Ativo" : "Inativo"}
            </span>
          </div>
        </div>

        <div className="krStaffPerformanceCard__badges">
          {showTop ? <span className="krStaffPerformanceBadge is-top">Top</span> : null}
          {showRisk ? <span className="krStaffPerformanceBadge is-risk">Risco</span> : null}
        </div>
      </div>

      <div className="krStaffPerformanceCard__grid">
        <div className="krStaffPerformanceCard__metric">
          <span>Receita</span>
          <strong>{formatMoney(item.revenue)}€</strong>
        </div>

        <div className="krStaffPerformanceCard__metric">
          <span>Ocupação</span>
          <strong>{formatPercent(item.occupancyRate)}</strong>
        </div>

        <div className="krStaffPerformanceCard__metric">
          <span>Receita média</span>
          <strong>{formatMoney(item.averageRevenue)}€</strong>
        </div>

        <div className="krStaffPerformanceCard__metric">
          <span>Cancelamento</span>
          <strong>{formatPercent(item.cancellationRate)}</strong>
        </div>
      </div>
    </button>
  );
}

function getPeakHeatmapCell(cells: StaffHeatmapCellDTO[]) {
  if (!cells.length) return null;

  return [...cells].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.weekday !== b.weekday) return a.weekday - b.weekday;
    return a.hour - b.hour;
  })[0];
}

function getTimeBand(cells: StaffHeatmapCellDTO[]) {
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

  const max = Math.max(morning, afternoon, evening);

  if (max <= 0) return "Sem padrão relevante";
  if (max === morning) return "Manhã";
  if (max === afternoon) return "Tarde";
  return "Fim do dia";
}

function buildStaffInsight(item: StaffPerformanceItemDTO) {
  if (item.bookingCount === 0) {
    return "Ainda não há atividade suficiente para gerar leitura automática deste colaborador no período selecionado.";
  }

  const topService = item.topServices[0];
  const peak = getPeakHeatmapCell(item.heatmap);
  const peakText = peak
    ? `${WEEKDAY_LABELS[peak.weekday]} às ${String(peak.hour).padStart(2, "0")}h`
    : "sem pico claro";

  if (item.occupancyRate >= 75 && item.cancellationRate <= 10) {
    return `${item.staffName} apresenta uma operação muito sólida, com ocupação elevada e baixo nível de cancelamento. O pico de atividade concentra-se em ${peakText}${topService ? `, com destaque para ${topService.serviceName}.` : "."}`;
  }

  if (item.cancellationRate >= 20) {
    return `${item.staffName} mostra uma taxa de cancelamento acima do desejável, o que pode estar a penalizar a conversão da agenda. O maior foco operacional está em ${peakText}${topService ? ` e ${topService.serviceName} continua a ser o principal serviço.` : "."}`;
  }

  if (item.occupancyRate < 45 && item.bookingCount > 0) {
    return `${item.staffName} ainda tem margem de agenda por preencher. O padrão atual concentra-se em ${peakText}${topService ? ` e o serviço com maior tração é ${topService.serviceName}.` : "."}`;
  }

  return `${item.staffName} mantém um desempenho equilibrado no período, com maior concentração de agenda em ${peakText}${topService ? ` e maior peso de execução em ${topService.serviceName}.` : "."}`;
}

function EvolutionPanel(props: { item: StaffPerformanceItemDTO }) {
  const { item } = props;

  return (
    <div className="krStaffPerformanceEvolution">
      <p className="krStaffPerformanceEvolution__text">
        Evolução comparativa entre o período atual e o período anterior.
      </p>

      <div className="krStaffPerformanceEvolution__rows">
        <TrendMiniRow label="Marcações" metric="bookings" trend={item.trend.bookings} />
        <TrendMiniRow label="Receita" metric="revenue" trend={item.trend.revenue} />
        <TrendMiniRow
          label="Cancelamentos"
          metric="cancellations"
          trend={item.trend.cancellations}
        />
      </div>
    </div>
  );
}

export default function PerformancePorColaboradorPage() {
  const searchParams = useSearchParams();
  const staffFromQuery = searchParams.get("staff");

  const [period, setPeriod] = useState<Period>("month");
  const [data, setData] = useState<StaffPerformanceDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [compareAId, setCompareAId] = useState<string | null>(null);
  const [compareBId, setCompareBId] = useState<string | null>(null);

  useEffect(() => {
    let controller = new AbortController();

    async function load(signal?: AbortSignal) {
      try {
        setLoading(true);
        setError(null);

        const result = await fetchStaffPerformance(period, signal);
        setData(result);

        const first = result.staff[0];
        const queryStaffExists =
          !!staffFromQuery &&
          result.staff.some((item) => item.staffId === staffFromQuery);

        setSelectedStaffId((prev) => {
          if (queryStaffExists) return staffFromQuery;
          if (prev && result.staff.some((item) => item.staffId === prev)) return prev;
          return first?.staffId ?? null;
        });

        setCompareAId((prev) => {
          if (queryStaffExists) return staffFromQuery;
          if (prev && result.staff.some((item) => item.staffId === prev)) return prev;
          return result.staff[0]?.staffId ?? null;
        });

        setCompareBId((prev) => {
          if (prev && result.staff.some((item) => item.staffId === prev)) return prev;

          const fallbackB = queryStaffExists
            ? result.staff.find((item) => item.staffId !== staffFromQuery)?.staffId
            : result.staff[1]?.staffId;

          return fallbackB ?? result.staff[0]?.staffId ?? null;
        });
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError("Não foi possível carregar a performance por colaborador.");
      } finally {
        setLoading(false);
      }
    }

    function handleAppointmentsChanged() {
      controller.abort();
      controller = new AbortController();
      void load(controller.signal);
    }

    void load(controller.signal);
    window.addEventListener("krondle:appointments-changed", handleAppointmentsChanged);

    return () => {
      controller.abort();
      window.removeEventListener(
        "krondle:appointments-changed",
        handleAppointmentsChanged
      );
    };
  }, [period, staffFromQuery]);

  const selectedStaff = useMemo(() => {
    if (!data || !selectedStaffId) return null;
    return data.staff.find((item) => item.staffId === selectedStaffId) ?? null;
  }, [data, selectedStaffId]);

  const compareA = useMemo(() => {
    if (!data || !compareAId) return null;
    return data.staff.find((item) => item.staffId === compareAId) ?? null;
  }, [data, compareAId]);

  const compareB = useMemo(() => {
    if (!data || !compareBId) return null;
    return data.staff.find((item) => item.staffId === compareBId) ?? null;
  }, [data, compareBId]);

  const comparisonMetrics: StaffComparisonMetricKey[] = [
    "bookingCount",
    "revenue",
    "occupancyRate",
    "averageRevenue",
    "cancellationRate",
  ];

  const insightMap = useMemo(() => {
    const map = new Map<string, StaffInsightDTO["type"][]>();

    for (const insight of data?.insights ?? []) {
      if (!insight.staffId) continue;
      const current = map.get(insight.staffId) ?? [];
      current.push(insight.type);
      map.set(insight.staffId, current);
    }

    return map;
  }, [data]);

  const selectedPeak = selectedStaff ? getPeakHeatmapCell(selectedStaff.heatmap) : null;
  const selectedInsight = selectedStaff ? buildStaffInsight(selectedStaff) : null;
  const selectedTimeBand = selectedStaff ? getTimeBand(selectedStaff.heatmap) : null;

  const summaryMetrics = useMemo(() => {
    if (!data?.staff.length) {
      return {
        totalRevenue: 0,
        totalBookings: 0,
        averageOccupancy: 0,
        averageCancellation: 0,
      };
    }

    const totalRevenue = data.staff.reduce((sum, item) => sum + item.revenue, 0);
    const totalBookings = data.staff.reduce((sum, item) => sum + item.bookingCount, 0);
    const averageOccupancy =
      data.staff.reduce((sum, item) => sum + item.occupancyRate, 0) / data.staff.length;
    const averageCancellation =
      data.staff.reduce((sum, item) => sum + item.cancellationRate, 0) / data.staff.length;

    return {
      totalRevenue,
      totalBookings,
      averageOccupancy,
      averageCancellation,
    };
  }, [data]);

  if (loading) {
    return (
      <div className="krFinancePage">
        <div className="krFinanceShell">
          <div className="krStaffPerformanceStateCard">
            <h2 className="krStaffPerformanceStateCard__title">
              Performance por Colaborador
            </h2>
            <p className="krStaffPerformanceStateCard__text">A carregar dados...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="krFinancePage">
        <div className="krFinanceShell">
          <div className="krStaffPerformanceStateCard krStaffPerformanceStateCard--error">
            <h2 className="krStaffPerformanceStateCard__title">
              Performance por Colaborador
            </h2>
            <p className="krStaffPerformanceStateCard__text">
              {error ?? "Sem dados disponíveis."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="krFinancePage">
      <div className="krFinanceShell">
        <div className="krStaffPerformancePremiumPage">
          <div className="krStaffPerformancePremiumPage__container">
            <section className="krStaffPerformanceHero">
              <div className="krStaffPerformanceHero__content">
                <p className="krStaffPerformanceHero__eyebrow">Business Analytics</p>
                <h1 className="krStaffPerformanceHero__title">
                  Performance por Colaborador
                </h1>
                <p className="krStaffPerformanceHero__subtitle">
                  {getPeriodDescription(period)}
                </p>

                <div className="krStaffPerformanceHero__stats">
                  <article className="krStaffPerformanceHeroStat">
                    <span className="krStaffPerformanceHeroStat__label">
                      Receita total
                    </span>
                    <strong className="krStaffPerformanceHeroStat__value">
                      {formatMoney(summaryMetrics.totalRevenue)}€
                    </strong>
                  </article>

                  <article className="krStaffPerformanceHeroStat">
                    <span className="krStaffPerformanceHeroStat__label">
                      Marcações
                    </span>
                    <strong className="krStaffPerformanceHeroStat__value">
                      {summaryMetrics.totalBookings}
                    </strong>
                  </article>

                  <article className="krStaffPerformanceHeroStat">
                    <span className="krStaffPerformanceHeroStat__label">
                      Ocupação média
                    </span>
                    <strong className="krStaffPerformanceHeroStat__value">
                      {formatPercent(summaryMetrics.averageOccupancy)}
                    </strong>
                  </article>

                  <article className="krStaffPerformanceHeroStat">
                    <span className="krStaffPerformanceHeroStat__label">
                      Cancelamento médio
                    </span>
                    <strong className="krStaffPerformanceHeroStat__value">
                      {formatPercent(summaryMetrics.averageCancellation)}
                    </strong>
                  </article>
                </div>
              </div>

              <div className="krFinanceSummaryTabs">
                <button
                  type="button"
                  className={`krFinanceSummaryTabs__item ${period === "week" ? "isActive" : ""}`}
                  onClick={() => setPeriod("week")}
                >
                  Semana
                </button>

                <button
                  type="button"
                  className={`krFinanceSummaryTabs__item ${period === "month" ? "isActive" : ""}`}
                  onClick={() => setPeriod("month")}
                >
                  Mês
                </button>
              </div>
            </section>

            <div className="krStaffPerformancePage">
              <section className="krStaffPerformanceInsights">
                <div className="krStaffPerformanceSectionHead">
                  <div>
                    <span className="krStaffPerformanceSectionHead__eyebrow">
                      Destaques da equipa
                    </span>
                    <h2 className="krStaffPerformanceSectionHead__title">
                      Insights automáticos
                    </h2>
                  </div>
                </div>

                <div className="krStaffPerformanceInsightsGrid">
                  {data.insights.length ? (
                    data.insights.map((insight, index) => (
                      <article
                        key={`${insight.type}-${insight.staffId ?? index}`}
                        className={`krStaffPerformanceInsightCard ${getInsightTone(insight.type)}`}
                      >
                        <span className="krStaffPerformanceInsightCard__eyebrow">
                          {getInsightCardTitle(insight.type)}
                        </span>
                        <p className="krStaffPerformanceInsightCard__text">
                          {insight.message}
                        </p>
                      </article>
                    ))
                  ) : (
                    <div className="krFinancePlaceholder">
                      <p>Ainda não há insights suficientes.</p>
                    </div>
                  )}
                </div>
              </section>

              <section className="krStaffPerformanceOverview">
                <div className="krStaffPerformanceSectionHead">
                  <div>
                    <span className="krStaffPerformanceSectionHead__eyebrow">
                      Visão geral
                    </span>
                    <h2 className="krStaffPerformanceSectionHead__title">
                      Ranking e evolução
                    </h2>
                  </div>
                </div>

                <div className="krStaffPerformanceOverviewGrid">
                  {data.staff.map((item) => (
                    <StaffOverviewCard
                      key={item.staffId}
                      item={item}
                      selected={selectedStaffId === item.staffId}
                      onClick={() => setSelectedStaffId(item.staffId)}
                      insightTypes={insightMap.get(item.staffId) ?? []}
                    />
                  ))}
                </div>
              </section>

              {selectedStaff ? (
                <section className="krStaffPerformanceDetail">
                  <div className="krStaffPerformanceSectionHead">
                    <div>
                      <span className="krStaffPerformanceSectionHead__eyebrow">
                        Drill-down
                      </span>
                      <h2 className="krStaffPerformanceSectionHead__title">
                        {selectedStaff.staffName}
                      </h2>
                    </div>
                  </div>

                  <div className="krStaffPerformanceDetailGrid">
                    <article className="krStaffPerformancePanel krStaffPerformancePanel--metrics">
                      <div className="krStaffPerformanceMetricGrid">
                        <div className="krStaffPerformanceMetricCard">
                          <span>Marcações</span>
                          <strong>{selectedStaff.bookingCount}</strong>
                        </div>

                        <div className="krStaffPerformanceMetricCard">
                          <span>Receita</span>
                          <strong>{formatMoney(selectedStaff.revenue)}€</strong>
                        </div>

                        <div className="krStaffPerformanceMetricCard">
                          <span>Ocupação</span>
                          <strong>{formatPercent(selectedStaff.occupancyRate)}</strong>
                        </div>

                        <div className="krStaffPerformanceMetricCard">
                          <span>Receita média</span>
                          <strong>{formatMoney(selectedStaff.averageRevenue)}€</strong>
                        </div>

                        <div className="krStaffPerformanceMetricCard">
                          <span>Taxa de cancelamento</span>
                          <strong>{formatPercent(selectedStaff.cancellationRate)}</strong>
                        </div>

                        <div className="krStaffPerformanceMetricCard">
                          <span>Canceladas</span>
                          <strong>{selectedStaff.cancelledAppointments}</strong>
                        </div>

                        <div className="krStaffPerformanceMetricCard">
                          <span>Duração média</span>
                          <strong>
                            {formatMinutes(selectedStaff.averageServiceDurationMinutes)}
                          </strong>
                        </div>
                      </div>
                    </article>

                    <article className="krStaffPerformancePanel krStaffPerformancePanel--services">
                      <div className="krStaffPerformancePanel__head">
                        <div>
                          <span className="krStaffPerformancePanel__eyebrow">
                            Execução
                          </span>
                          <h3 className="krStaffPerformancePanel__title">
                            Serviços mais realizados
                          </h3>
                        </div>
                      </div>

                      {selectedStaff.topServices.length ? (
                        <div className="krStaffPerformanceTopServices">
                          {selectedStaff.topServices.map((service, index) => (
                            <div
                              key={service.serviceId}
                              className="krStaffPerformanceTopServiceItem"
                            >
                              <div className="krStaffPerformanceTopServiceItem__left">
                                <span className="krStaffPerformanceTopServiceItem__rank">
                                  #{index + 1}
                                </span>
                                <div>
                                  <strong className="krStaffPerformanceTopServiceItem__name">
                                    {service.serviceName}
                                  </strong>
                                  <span className="krStaffPerformanceTopServiceItem__meta">
                                    {service.count} realizadas
                                  </span>
                                </div>
                              </div>

                              <strong className="krStaffPerformanceTopServiceItem__value">
                                {formatMoney(service.revenue)}€
                              </strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="krFinanceCard__hint">
                          Sem serviços concluídos no período.
                        </p>
                      )}
                    </article>

                    <article className="krStaffPerformancePanel krStaffPerformancePanel--cancelled">
                      <div className="krStaffPerformancePanel__head">
                        <div>
                          <span className="krStaffPerformancePanel__eyebrow">
                            Perdas
                          </span>
                          <h3 className="krStaffPerformancePanel__title">
                            Serviços com mais perdas
                          </h3>
                        </div>
                      </div>

                      {selectedStaff.cancelledServices.length ? (
                        <div className="krStaffPerformanceTopServices">
                          {selectedStaff.cancelledServices.map((service, index) => (
                            <div
                              key={service.serviceId}
                              className="krStaffPerformanceTopServiceItem"
                            >
                              <div className="krStaffPerformanceTopServiceItem__left">
                                <span className="krStaffPerformanceTopServiceItem__rank">
                                  #{index + 1}
                                </span>
                                <div>
                                  <strong className="krStaffPerformanceTopServiceItem__name">
                                    {service.serviceName}
                                  </strong>
                                  <span className="krStaffPerformanceTopServiceItem__meta">
                                    {service.cancelledCount} canceladas · {service.noShowCount} no-show
                                  </span>
                                </div>
                              </div>

                              <strong className="krStaffPerformanceTopServiceItem__value">
                                {formatMoney(service.totalLost)}€
                              </strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="krFinanceCard__hint">
                          Sem perdas por serviço no período.
                        </p>
                      )}
                    </article>

                    <article className="krStaffPerformancePanel krStaffPerformancePanel--evolution">
                      <div className="krStaffPerformancePanel__head">
                        <div>
                          <span className="krStaffPerformancePanel__eyebrow">
                            Evolução
                          </span>
                          <h3 className="krStaffPerformancePanel__title">
                            Evolução do colaborador
                          </h3>
                        </div>
                      </div>

                      <EvolutionPanel item={selectedStaff} />
                    </article>

                    <article className="krStaffPerformancePanel krStaffPerformancePanel--insight">
                      <div className="krStaffPerformancePanel__head">
                        <div>
                          <span className="krStaffPerformancePanel__eyebrow">
                            Leitura automática
                          </span>
                          <h3 className="krStaffPerformancePanel__title">
                            Insight e alertas acionáveis
                          </h3>
                        </div>
                      </div>

                      <div className="krStaffPerformanceInsight">
                        <p className="krStaffPerformanceInsight__text">{selectedInsight}</p>

                        <div className="krStaffPerformanceInsightMeta">
                          <div className="krStaffPerformanceInsightMeta__item">
                            <span>Pico semanal</span>
                            <strong>
                              {selectedPeak
                                ? `${WEEKDAY_LABELS[selectedPeak.weekday]} às ${String(
                                    selectedPeak.hour
                                  ).padStart(2, "0")}h`
                                : "Sem padrão"}
                            </strong>
                          </div>

                          <div className="krStaffPerformanceInsightMeta__item">
                            <span>Faixa dominante</span>
                            <strong>{selectedTimeBand}</strong>
                          </div>

                          <div className="krStaffPerformanceInsightMeta__item">
                            <span>Serviço líder</span>
                            <strong>
                              {selectedStaff.topServices[0]?.serviceName ?? "Sem destaque"}
                            </strong>
                          </div>
                        </div>

                        <div className="krStaffPerformanceAlertList">
                          {selectedStaff.alerts.length ? (
                            selectedStaff.alerts.map((alert, index) => (
                              <article
                                key={`${alert.title}-${index}`}
                                className={`krStaffPerformanceAlertCard ${getAlertTone(alert.tone)}`}
                              >
                                <strong className="krStaffPerformanceAlertCard__title">
                                  {alert.title}
                                </strong>
                                <p className="krStaffPerformanceAlertCard__text">
                                  {alert.message}
                                </p>
                              </article>
                            ))
                          ) : (
                            <article className="krStaffPerformanceAlertCard is-info">
                              <strong className="krStaffPerformanceAlertCard__title">
                                Sem alertas críticos
                              </strong>
                              <p className="krStaffPerformanceAlertCard__text">
                                Este colaborador não apresenta sinais fortes de risco ou oportunidade imediata no período.
                              </p>
                            </article>
                          )}
                        </div>
                      </div>
                    </article>

                    <article className="krStaffPerformancePanel krStaffPerformancePanel--heatmap">
                      <div className="krStaffPerformancePanel__head">
                        <div>
                          <span className="krStaffPerformancePanel__eyebrow">
                            Heatmap semanal
                          </span>
                          <h3 className="krStaffPerformancePanel__title">
                            Horas de maior atividade
                          </h3>
                        </div>
                      </div>

                      <StaffHeatmap cells={selectedStaff.heatmap} />
                    </article>
                  </div>
                </section>
              ) : null}

              <section className="krStaffPerformanceCompare">
                <div className="krStaffPerformanceSectionHead">
                  <div>
                    <span className="krStaffPerformanceSectionHead__eyebrow">
                      Comparação
                    </span>
                    <h2 className="krStaffPerformanceSectionHead__title">
                      Comparar colaboradores
                    </h2>
                  </div>
                </div>

                <div className="krStaffPerformanceCompareBox">
                  <div className="krStaffPerformanceCompareControls">
                    <label className="krStaffPerformanceSelectField">
                      <span>Colaborador A</span>
                      <select
                        value={compareAId ?? ""}
                        onChange={(event) => setCompareAId(event.target.value)}
                      >
                        {data.staff.map((item) => (
                          <option key={item.staffId} value={item.staffId}>
                            {item.staffName}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="krStaffPerformanceSelectField">
                      <span>Colaborador B</span>
                      <select
                        value={compareBId ?? ""}
                        onChange={(event) => setCompareBId(event.target.value)}
                      >
                        {data.staff.map((item) => (
                          <option key={item.staffId} value={item.staffId}>
                            {item.staffName}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {compareA && compareB ? (
                    <div className="krStaffPerformanceCompareTable">
                      <div className="krStaffPerformanceCompareTable__header">
                        <div />
                        <div>{compareA.staffName}</div>
                        <div>{compareB.staffName}</div>
                      </div>

                      {comparisonMetrics.map((metric) => {
                        const valueA = getMetricValue(compareA, metric);
                        const valueB = getMetricValue(compareB, metric);

                        return (
                          <div key={metric} className="krStaffPerformanceCompareTable__row">
                            <div className="krStaffPerformanceCompareTable__metric">
                              {getMetricLabel(metric)}
                            </div>

                            <div
                              className={`krStaffPerformanceCompareTable__value ${getComparisonTone(
                                metric,
                                valueA,
                                valueB
                              )}`}
                            >
                              {formatMetricValue(metric, valueA)}
                            </div>

                            <div
                              className={`krStaffPerformanceCompareTable__value ${getComparisonTone(
                                metric,
                                valueB,
                                valueA
                              )}`}
                            >
                              {formatMetricValue(metric, valueB)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="krFinancePlaceholder">
                      <p>Seleciona dois colaboradores para comparar.</p>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}