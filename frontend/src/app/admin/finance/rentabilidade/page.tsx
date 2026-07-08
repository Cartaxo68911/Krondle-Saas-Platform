"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "./profitability.css";
import FinanceMovementModal from "@/components/admin/finance/FinanceMovementModal";
import {
  createFinanceMovement,
  deleteFinanceMovement,
} from "@/features/finance/finance-movements.api";
import { fetchProfitability } from "@/features/finance/profitability.api";
import {
  buildProfitabilityIssues,
  buildProfitabilityRecommendations,
  buildProfitabilityScore,
  calculateExpenses,
  calculateNetResult,
  calculateRevenueBreakdown,
} from "@/features/finance/profitability.rules";
import {
  FINANCE_MOVEMENT_CATEGORY_LABELS,
  FINANCE_MOVEMENT_TYPE_LABELS,
  PROFITABILITY_TREND_METRIC_LABELS,
  type CreateFinanceMovementInput,
  type FinanceMovementDTO,
  type ProfitabilityDTO,
  type ProfitabilityPeriod,
  type ProfitabilityTrendBucketDTO,
  type ProfitabilityTrendMetricKey,
} from "@/features/finance/profitability.types";

function formatMoney(value: number) {
  return value.toLocaleString("pt-PT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatNumber(value: number) {
  return value.toLocaleString("pt-PT", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function formatPercent(value: number) {
  return `${value.toLocaleString("pt-PT", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function formatMovementDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Data inválida";
  }

  return date.toLocaleDateString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getDeltaLabel(value: number) {
  if (value > 0) {
    return `+${formatMoney(value)}`;
  }

  if (value < 0) {
    return formatMoney(value);
  }

  return "0,00 €";
}

function getScoreTone(status: ProfitabilityDTO["score"]["status"]) {
  if (status === "healthy") {
    return {
      badge: "Saudável",
      heroClass: "krProfitabilityPage__hero krProfitabilityPage__hero--healthy",
    };
  }

  if (status === "warning") {
    return {
      badge: "Atenção",
      heroClass: "krProfitabilityPage__hero krProfitabilityPage__hero--warning",
    };
  }

  return {
    badge: "Crítico",
    heroClass: "krProfitabilityPage__hero krProfitabilityPage__hero--critical",
  };
}

function getIssueTone(severity: "low" | "medium" | "high") {
  if (severity === "high") {
    return {
      issueClass: "krProfitabilityPage__issue krProfitabilityPage__issue--high",
      label: "Alta",
    };
  }

  if (severity === "medium") {
    return {
      issueClass: "krProfitabilityPage__issue krProfitabilityPage__issue--medium",
      label: "Média",
    };
  }

  return {
    issueClass: "krProfitabilityPage__issue krProfitabilityPage__issue--low",
    label: "Baixa",
  };
}

function getElapsedDays(period: ProfitabilityPeriod) {
  const now = new Date();

  if (period === "day") {
    return 1;
  }

  if (period === "week") {
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay();
    const diff = startOfWeek.getDate() - day;
    startOfWeek.setDate(diff);
    startOfWeek.setHours(0, 0, 0, 0);

    const msPerDay = 1000 * 60 * 60 * 24;
    return Math.max(
      1,
      Math.floor((now.getTime() - startOfWeek.getTime()) / msPerDay) + 1,
    );
  }

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  startOfMonth.setHours(0, 0, 0, 0);

  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.max(
    1,
    Math.floor((now.getTime() - startOfMonth.getTime()) / msPerDay) + 1,
  );
}

function applyMovementToProfitability(
  base: ProfitabilityDTO,
  movements: FinanceMovementDTO[],
): ProfitabilityDTO {
  const revenueBase = {
    ...base.revenue,
    total: base.revenue.appointmentRevenue,
    average:
      base.revenue.totalBookings > 0
        ? base.revenue.appointmentRevenue / base.revenue.totalBookings
        : base.revenue.appointmentRevenue,
    averageTicket:
      base.revenue.totalBookings > 0
        ? base.revenue.appointmentRevenue / base.revenue.totalBookings
        : base.revenue.appointmentRevenue,
  };

  const revenueBreakdown = calculateRevenueBreakdown(revenueBase, movements);
  const effectiveRevenueTotal =
    revenueBreakdown.appointmentRevenue + revenueBreakdown.additionalIncome;

  const expenses = calculateExpenses(movements, effectiveRevenueTotal);
  const netResult = calculateNetResult(effectiveRevenueTotal, expenses.total);

  const issues = buildProfitabilityIssues({
    revenueTotal: effectiveRevenueTotal,
    previousRevenueTotal: base.revenue.previousTotal,
    losses: base.losses,
    expenses,
    netResult,
    staff: base.staff,
  });

  const recommendations = buildProfitabilityRecommendations({
    revenueTotal: effectiveRevenueTotal,
    previousRevenueTotal: base.revenue.previousTotal,
    losses: base.losses,
    expenses,
    netResult,
    staff: base.staff,
  });

  const score = buildProfitabilityScore({
    revenueTotal: effectiveRevenueTotal,
    previousRevenueTotal: base.revenue.previousTotal,
    losses: base.losses,
    expenses,
    netResult,
  });

  return {
    ...base,
    trends: {
      ...base.trends,
      previousPeriod: base.trends.previousPeriod
        ? {
            ...base.trends.previousPeriod,
          }
        : undefined,
    },
    revenue: {
      ...base.revenue,
      total: effectiveRevenueTotal,
      average:
        base.revenue.totalBookings > 0
          ? effectiveRevenueTotal / base.revenue.totalBookings
          : effectiveRevenueTotal,
      averageTicket:
        base.revenue.totalBookings > 0
          ? effectiveRevenueTotal / base.revenue.totalBookings
          : effectiveRevenueTotal,
      delta: effectiveRevenueTotal - base.revenue.previousTotal,
      appointmentRevenue: revenueBreakdown.appointmentRevenue,
      additionalIncome: revenueBreakdown.additionalIncome,
      categories: revenueBreakdown.categories,
    },
    score,
    expenses,
    netResult,
    movements,
    issues,
    recommendations,
  };
}

const PERIOD_OPTIONS: Array<{ key: ProfitabilityPeriod; label: string }> = [
  { key: "day", label: "Dia" },
  { key: "week", label: "Semana" },
  { key: "month", label: "Mês" },
];

const TREND_METRIC_CLASSNAMES: Record<ProfitabilityTrendMetricKey, string> = {
  total_revenue: "krProfitabilityPage__trendColor--revenue",
  appointment_revenue: "krProfitabilityPage__trendColor--appointments",
  additional_income: "krProfitabilityPage__trendColor--additional",
  expenses_total: "krProfitabilityPage__trendColor--expenses",
  net_result: "krProfitabilityPage__trendColor--net",
};

const TREND_COLUMN_WIDTH = 80;
const TREND_CHART_HEIGHT = 320;
const TREND_POINT_RADIUS = 5;
const TREND_CROSSHAIR_OFFSET = 10;

function getTrendMetricValue(
  bucket: ProfitabilityTrendBucketDTO,
  metric: ProfitabilityTrendMetricKey,
) {
  switch (metric) {
    case "total_revenue":
      return bucket.totalRevenue;
    case "appointment_revenue":
      return bucket.appointmentRevenue;
    case "additional_income":
      return bucket.additionalIncome;
    case "expenses_total":
      return bucket.expensesTotal;
    case "net_result":
      return bucket.netResult;
    default:
      return 0;
  }
}

function getTrendPointY(
  value: number,
  min: number,
  range: number,
  height: number,
) {
  return height - ((value - min) / range) * height;
}

function getTrendPointX(index: number, columnWidth: number) {
  return index * columnWidth + columnWidth / 2;
}

function buildTrendPath(
  values: number[],
  chartHeight: number,
  minValue: number,
  range: number,
  columnWidth: number,
) {
  if (values.length === 0) {
    return "";
  }

  return values
    .map((value, index) => {
      const x = getTrendPointX(index, columnWidth);
      const y = getTrendPointY(value, minValue, range, chartHeight);

      return `${index === 0 ? "M" : "L"} ${x} ${y}`;
    })
    .join(" ");
}

function getNiceStep(roughStep: number) {
  if (roughStep <= 0) {
    return 1;
  }

  const power = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / power;

  if (normalized <= 1) {
    return 1 * power;
  }

  if (normalized <= 2) {
    return 2 * power;
  }

  if (normalized <= 5) {
    return 5 * power;
  }

  return 10 * power;
}

function buildNiceTrendScale(values: number[]) {
  if (values.length === 0) {
    return {
      min: -20,
      max: 120,
      range: 140,
      ticks: [0, 20, 40, 60, 80, 100],
    };
  }

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const hasNegative = rawMin < 0;

  const baseMin = hasNegative ? rawMin : 0;
  const span = Math.max(rawMax - baseMin, 1);
  const targetTickCount = 5;
  const roughStep = span / targetTickCount;
  const niceStep = getNiceStep(roughStep);

  const realNiceMin = hasNegative ? Math.floor(baseMin / niceStep) * niceStep : 0;

  let visualMin = realNiceMin;
  if (!hasNegative) {
    visualMin = realNiceMin - niceStep;
  } else {
    visualMin = realNiceMin - niceStep;
  }

  let niceMax = Math.ceil(rawMax / niceStep) * niceStep;
  if (niceMax <= rawMax) {
    niceMax += niceStep;
  } else {
    niceMax += niceStep;
  }

  if (niceMax <= visualMin) {
    niceMax = visualMin + niceStep;
  }

  const ticks: number[] = [];
  for (
    let value = realNiceMin;
    value <= niceMax + niceStep * 0.001;
    value += niceStep
  ) {
    ticks.push(Number(value.toFixed(10)));
  }

  return {
    min: visualMin,
    max: niceMax,
    range: niceMax - visualMin || 1,
    ticks,
  };
}

function getCompareButtonLabel(period: ProfitabilityPeriod) {
  if (period === "day") {
    return "Comparar com dia anterior";
  }

  if (period === "week") {
    return "Comparar com semana anterior";
  }

  return "Comparar com mês anterior";
}

export default function ProfitabilityPage() {
  const [period, setPeriod] = useState<ProfitabilityPeriod>("month");
  const [data, setData] = useState<ProfitabilityDTO | null>(null);
  const [manualMovements, setManualMovements] = useState<FinanceMovementDTO[]>(
    [],
  );
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deletingMovementId, setDeletingMovementId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [selectedTrendMetrics, setSelectedTrendMetrics] = useState<
    ProfitabilityTrendMetricKey[]
  >([]);
  const [showPreviousPeriod, setShowPreviousPeriod] = useState(false);
  const [hoveredTrendPoint, setHoveredTrendPoint] = useState<{
    bucketKey: string;
    metric: ProfitabilityTrendMetricKey;
    label: string;
    value: number;
    previousValue: number | null;
    deltaValue: number | null;
    x: number;
    y: number;
    columnLeft: number;
  } | null>(null);
  const [trendViewportWidth, setTrendViewportWidth] = useState(0);

  const trendScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function updateViewportWidth() {
      if (!trendScrollRef.current) {
        return;
      }

      setTrendViewportWidth(trendScrollRef.current.clientWidth);
    }

    updateViewportWidth();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => {
        updateViewportWidth();
      });

      if (trendScrollRef.current) {
        observer.observe(trendScrollRef.current);
      }

      window.addEventListener("resize", updateViewportWidth);

      return () => {
        observer.disconnect();
        window.removeEventListener("resize", updateViewportWidth);
      };
    }

    window.addEventListener("resize", updateViewportWidth);

    return () => {
      window.removeEventListener("resize", updateViewportWidth);
    };
  }, []);

  const dragStateRef = useRef<{
    isDragging: boolean;
    startX: number;
    startScrollLeft: number;
  }>({
    isDragging: false,
    startX: 0,
    startScrollLeft: 0,
  });

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        setLoading(true);
        setError(null);
        setManualMovements([]);

        const result = await fetchProfitability(period);

        if (!active) {
          return;
        }

        setData(result);
      } catch (err) {
        if (!active) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar a rentabilidade.",
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [period]);

  useEffect(() => {
    if (!data) {
      return;
    }

    setSelectedTrendMetrics(data.trends.availableMetrics);
    setShowPreviousPeriod(false);
  }, [data]);

  const mergedData = useMemo(() => {
    if (!data) {
      return null;
    }

    const allMovements = [...manualMovements, ...data.movements].sort((a, b) => {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });

    return applyMovementToProfitability(data, allMovements);
  }, [data, manualMovements]);

  const scoreTone = useMemo(() => {
    if (!mergedData) {
      return null;
    }

    return getScoreTone(mergedData.score.status);
  }, [mergedData]);

  const elapsedDays = useMemo(() => getElapsedDays(period), [period]);

  const averageDailyRevenue = useMemo(() => {
    if (!mergedData) {
      return 0;
    }

    return elapsedDays > 0 ? mergedData.revenue.total / elapsedDays : 0;
  }, [mergedData, elapsedDays]);

  const previousPeriodData = useMemo(() => {
    return mergedData?.trends.previousPeriod ?? null;
  }, [mergedData]);

  const trendSeries = useMemo(() => {
    if (!mergedData) {
      return [];
    }

    return selectedTrendMetrics.map((metric) => {
      const points = mergedData.trends.buckets.map((bucket) => ({
        key: bucket.key,
        label: bucket.label,
        value: getTrendMetricValue(bucket, metric),
      }));

      return {
        metric,
        label: PROFITABILITY_TREND_METRIC_LABELS[metric],
        points,
        className: TREND_METRIC_CLASSNAMES[metric],
      };
    });
  }, [mergedData, selectedTrendMetrics]);

  const previousTrendSeries = useMemo(() => {
    if (!mergedData || !previousPeriodData || !showPreviousPeriod) {
      return [];
    }

    const currentBuckets = mergedData.trends.buckets;
    const previousBuckets = previousPeriodData.buckets ?? [];

    return selectedTrendMetrics.map((metric) => {
      const points = currentBuckets.map((currentBucket, index) => {
        const previousBucket = previousBuckets[index];

        return {
          key: `${currentBucket.key}-previous`,
          label: currentBucket.label,
          value: previousBucket ? getTrendMetricValue(previousBucket, metric) : 0,
        };
      });

      return {
        metric,
        label: PROFITABILITY_TREND_METRIC_LABELS[metric],
        points,
        className: TREND_METRIC_CLASSNAMES[metric],
      };
    });
  }, [mergedData, previousPeriodData, selectedTrendMetrics, showPreviousPeriod]);

  const trendChartMeta = useMemo(() => {
    const currentValues = trendSeries.flatMap((series) =>
      series.points.map((point) => point.value),
    );

    const previousValues = showPreviousPeriod
      ? previousTrendSeries.flatMap((series) =>
          series.points.map((point) => point.value),
        )
      : [];

    return buildNiceTrendScale([...currentValues, ...previousValues]);
  }, [trendSeries, previousTrendSeries, showPreviousPeriod]);

  const trendYAxisLabels = useMemo(() => {
    return trendChartMeta.ticks
      .slice()
      .reverse()
      .map((value, index) => {
        const ratio =
          trendChartMeta.range === 0
            ? 0
            : (trendChartMeta.max - value) / trendChartMeta.range;

        return {
          key: `tick-${index}-${value}`,
          value,
          top: `${ratio * 100}%`,
        };
      });
  }, [trendChartMeta]);

  const trendChartWidth = useMemo(() => {
    if (!mergedData) {
      return TREND_COLUMN_WIDTH;
    }

    const bucketCount = Math.max(mergedData.trends.buckets.length, 1);
    const contentWidth = Math.max(
      bucketCount * TREND_COLUMN_WIDTH,
      TREND_COLUMN_WIDTH,
    );

    return Math.max(contentWidth, trendViewportWidth || 0);
  }, [mergedData, trendViewportWidth]);

  const trendEffectiveColumnWidth = useMemo(() => {
    if (!mergedData) {
      return TREND_COLUMN_WIDTH;
    }

    const bucketCount = Math.max(mergedData.trends.buckets.length, 1);

    return trendChartWidth / bucketCount;
  }, [mergedData, trendChartWidth]);

  const trendHoverColumns = useMemo(() => {
    if (!mergedData || trendSeries.length === 0) {
      return [];
    }

    return mergedData.trends.buckets.map((bucket, index) => {
      const x = getTrendPointX(index, trendEffectiveColumnWidth);
      const entries = trendSeries.map((series) => {
        const point = series.points[index];
        const y = getTrendPointY(
          point?.value ?? 0,
          trendChartMeta.min,
          trendChartMeta.range,
          TREND_CHART_HEIGHT,
        );

        return {
          metric: series.metric,
          label: point?.label ?? bucket.label,
          value: point?.value ?? 0,
          x,
          y,
        };
      });

      return {
        bucketKey: bucket.key,
        bucketLabel: bucket.label,
        left: index * trendEffectiveColumnWidth,
        width: trendEffectiveColumnWidth,
        entries,
      };
    });
  }, [mergedData, trendSeries, trendChartMeta, trendEffectiveColumnWidth]);

  const hoveredTrendMetricClassName = hoveredTrendPoint
    ? TREND_METRIC_CLASSNAMES[hoveredTrendPoint.metric]
    : "";

  useEffect(() => {
    const viewport = trendScrollRef.current;

    if (!viewport || !mergedData) {
      return;
    }

    const todayIndex = mergedData.trends.buckets.findIndex((bucket) => bucket.isToday);
    if (todayIndex < 0) {
      viewport.scrollLeft = 0;
      return;
    }

    const targetCenter =
      todayIndex * trendEffectiveColumnWidth +
      trendEffectiveColumnWidth / 2 -
      viewport.clientWidth / 2;

    viewport.scrollLeft = Math.max(0, targetCenter);
  }, [mergedData, trendChartWidth, trendEffectiveColumnWidth]);

  function toggleTrendMetric(metric: ProfitabilityTrendMetricKey) {
    setSelectedTrendMetrics((current) => {
      if (current.includes(metric)) {
        return current.filter((item) => item !== metric);
      }

      return [...current, metric];
    });
  }

  function handleTrendMouseDown(event: React.MouseEvent<HTMLDivElement>) {
    const viewport = trendScrollRef.current;
    if (!viewport) {
      return;
    }

    dragStateRef.current = {
      isDragging: true,
      startX: event.clientX,
      startScrollLeft: viewport.scrollLeft,
    };
  }

  function handleTrendMouseMove(event: React.MouseEvent<HTMLDivElement>) {
    const viewport = trendScrollRef.current;
    const dragState = dragStateRef.current;

    if (!viewport || !dragState.isDragging) {
      return;
    }

    const deltaX = event.clientX - dragState.startX;
    viewport.scrollLeft = dragState.startScrollLeft - deltaX;
  }

  function handleTrendMouseUp() {
    dragStateRef.current.isDragging = false;
  }

  function handleTrendMouseLeave() {
    dragStateRef.current.isDragging = false;
  }

  function handleTrendColumnHover(
    column: (typeof trendHoverColumns)[number],
    event: React.MouseEvent<HTMLDivElement>,
  ) {
    if (dragStateRef.current.isDragging || column.entries.length === 0) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const relativeY = event.clientY - rect.top;

    const closestEntry = column.entries.reduce((closest, current) => {
      const currentDistance = Math.abs(current.y - relativeY);
      const closestDistance = Math.abs(closest.y - relativeY);

      return currentDistance < closestDistance ? current : closest;
    });

    let previousValue: number | null = null;

    if (showPreviousPeriod) {
      const previousSeriesForMetric = previousTrendSeries.find(
        (series) => series.metric === closestEntry.metric,
      );

      const columnIndex = trendHoverColumns.findIndex(
        (item) => item.bucketKey === column.bucketKey,
      );

      if (
        previousSeriesForMetric &&
        columnIndex >= 0 &&
        previousSeriesForMetric.points[columnIndex]
      ) {
        previousValue = previousSeriesForMetric.points[columnIndex].value;
      }
    }

    setHoveredTrendPoint({
      bucketKey: column.bucketKey,
      metric: closestEntry.metric,
      label: closestEntry.label,
      value: closestEntry.value,
      previousValue,
      deltaValue:
        previousValue !== null ? closestEntry.value - previousValue : null,
      x: closestEntry.x,
      y: closestEntry.y,
      columnLeft: column.left,
    });
  }

  function clearTrendHover() {
    if (dragStateRef.current.isDragging) {
      return;
    }

    setHoveredTrendPoint(null);
  }

  async function handleCreateMovement(input: CreateFinanceMovementInput) {
    const created = await createFinanceMovement(input);
    setManualMovements((current) => [created, ...current]);
  }

  async function handleDeleteMovement(id: string) {
    try {
      setDeletingMovementId(id);
      await deleteFinanceMovement(id);

      setManualMovements((current) => current.filter((movement) => movement.id !== id));
      setData((current) => {
        if (!current) {
          return current;
        }

        return {
          ...current,
          movements: current.movements.filter((movement) => movement.id !== id),
        };
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível apagar o movimento.",
      );
    } finally {
      setDeletingMovementId(null);
    }
  }

  if (loading) {
    return (
      <main className="krProfitabilityPage">
        <div className="krProfitabilityPage__container">
          <div className="krProfitabilityPage__stateCard">
            <div className="krProfitabilityPage__stateTitle">Rentabilidade</div>
            <div className="krProfitabilityPage__stateText">
              A carregar dados financeiros e operacionais...
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (error || !mergedData || !scoreTone) {
    return (
      <main className="krProfitabilityPage krProfitabilityPage--error">
        <div className="krProfitabilityPage__container">
          <div className="krProfitabilityPage__stateCard krProfitabilityPage__stateCard--error">
            <div className="krProfitabilityPage__stateTitle">Rentabilidade</div>
            <div className="krProfitabilityPage__stateText krProfitabilityPage__stateText--error">
              {error ?? "Não foi possível carregar a página."}
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="krProfitabilityPage">
        <div className="krProfitabilityPage__container">
          <section className="krProfitabilityPage__topbar">
            <div>
              <div className="krProfitabilityPage__title">Rentabilidade</div>
              <div className="krProfitabilityPage__subtitle">
                Leitura financeira do negócio com foco em faturação, gastos,
                perdas e resultado líquido.
              </div>
            </div>

            <div className="krProfitabilityPage__topbarActions">
              {PERIOD_OPTIONS.map((option) => {
                const active = option.key === period;

                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setPeriod(option.key)}
                    className={[
                      "krProfitabilityPage__periodButton",
                      active ? "krProfitabilityPage__periodButton--active" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {option.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setMovementModalOpen(true)}
                className="krProfitabilityPage__actionButton"
              >
                Adicionar movimento
              </button>
            </div>
          </section>

          <section className={scoreTone.heroClass}>
            <div className="krProfitabilityPage__heroLeft">
              <div className="krProfitabilityPage__heroBadge">
                Score de rentabilidade · {scoreTone.badge}
              </div>

              <div className="krProfitabilityPage__heroScore">
                {mergedData.score.value}
              </div>

              <div className="krProfitabilityPage__heroDelta">
                Variação face ao período anterior:{" "}
                <strong
                  className={
                    mergedData.score.delta >= 0
                      ? "krProfitabilityPage__heroDeltaValue--positive"
                      : "krProfitabilityPage__heroDeltaValue--negative"
                  }
                >
                  {mergedData.score.delta >= 0 ? "+" : ""}
                  {mergedData.score.delta.toLocaleString("pt-PT", {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                  %
                </strong>
              </div>
            </div>

            <div className="krProfitabilityPage__heroRight">
              <div className="krProfitabilityPage__sectionTitle--small">
                Drivers principais
              </div>

              <div className="krProfitabilityPage__driversGrid">
                {mergedData.score.drivers.map((driver, index) => (
                  <div
                    key={`${driver.label}-${index}`}
                    className="krProfitabilityPage__driverCard"
                  >
                    <div
                      className={[
                        "krProfitabilityPage__driverTone",
                        driver.tone === "positive"
                          ? "krProfitabilityPage__driverTone--positive"
                          : driver.tone === "negative"
                            ? "krProfitabilityPage__driverTone--negative"
                            : "krProfitabilityPage__driverTone--neutral",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {driver.tone === "positive"
                        ? "Positivo"
                        : driver.tone === "negative"
                          ? "Atenção"
                          : "Neutro"}
                    </div>

                    <div className="krProfitabilityPage__driverLabel">
                      {driver.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="krProfitabilityPage__statsGrid">
            {[
              {
                label: "Faturação total",
                value: formatMoney(mergedData.revenue.total),
                helper: `Período atual · ${mergedData.revenue.totalBookings} marcações`,
              },
              {
                label: "Gastos totais",
                value: formatMoney(mergedData.expenses.total),
                helper: `${formatPercent(mergedData.expenses.ratioVsRevenue)} da faturação`,
              },
              {
                label: "Resultado líquido",
                value: formatMoney(mergedData.netResult.amount),
                helper: `Margem líquida · ${formatPercent(mergedData.netResult.marginRate)}`,
              },
              {
                label: "Perdas evitáveis",
                value: formatMoney(mergedData.losses.totalLostAmount),
                helper: `${formatPercent(mergedData.losses.lossRate)} de perda estimada`,
              },
            ].map((card) => (
              <article
                key={card.label}
                className="krProfitabilityPage__card krProfitabilityPage__card--compact"
              >
                <div className="krProfitabilityPage__cardLabel">{card.label}</div>
                <div className="krProfitabilityPage__cardValue">{card.value}</div>
                <div className="krProfitabilityPage__cardHelper">{card.helper}</div>
              </article>
            ))}
          </section>

          <section className="krProfitabilityPage__splitGrid">
            <article className="krProfitabilityPage__card2">
              <div>
                <div className="krProfitabilityPage__sectionTitle">Rendimentos</div>
                <div className="krProfitabilityPage__subtitle">
                  Leitura da faturação operacional e dos rendimentos adicionais.
                </div>
              </div>

              <div className="krProfitabilityPage__subGrid krProfitabilityPage__subGrid--twoCols">
                <div className="krProfitabilityPage__subCard">
                  <div className="krProfitabilityPage__subLabel">Faturação total</div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(mergedData.revenue.total)}
                  </div>
                  <div className="krProfitabilityPage__subHelper">
                    Evolução vs período anterior:{" "}
                    <strong
                      className={
                        mergedData.revenue.delta >= 0
                          ? "krProfitabilityPage__subHelperStrong--positive"
                          : "krProfitabilityPage__subHelperStrong--negative"
                      }
                    >
                      {getDeltaLabel(mergedData.revenue.delta)}
                    </strong>
                  </div>
                </div>

                <div className="krProfitabilityPage__subCard">
                  <div className="krProfitabilityPage__subLabel">
                    Faturação de marcações
                  </div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(mergedData.revenue.appointmentRevenue)}
                  </div>
                  <div className="krProfitabilityPage__subHelper">
                    Receita operacional do período
                  </div>
                </div>

                <div className="krProfitabilityPage__subCard">
                  <div className="krProfitabilityPage__subLabel">
                    Média diária do período
                  </div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(averageDailyRevenue)}
                  </div>
                  <div className="krProfitabilityPage__subHelper">
                    {elapsedDays} dia{elapsedDays === 1 ? "" : "s"} decorridos no
                    período
                  </div>
                </div>

                <div className="krProfitabilityPage__subCard">
                  <div className="krProfitabilityPage__subLabel">
                    Rendimentos adicionais
                  </div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(mergedData.revenue.additionalIncome)}
                  </div>
                  <div className="krProfitabilityPage__subHelper">
                    Rendimentos manuais, produtos, parcerias e outros
                  </div>
                </div>
              </div>

              <div className="krProfitabilityPage__subGrid">
                <div className="krProfitabilityPage__sectionTitle--small">
                  Breakdown por categoria
                </div>

                {mergedData.revenue.categories.length === 0 ? (
                  <div className="krProfitabilityPage__emptyState">
                    Ainda não existem rendimentos categorizados neste período.
                  </div>
                ) : (
                  <div className="krProfitabilityPage__expenseBreakdown">
                    {mergedData.revenue.categories.map((category) => (
                      <div
                        key={category.category}
                        className="krProfitabilityPage__expenseBreakdownItem"
                      >
                        <div className="krProfitabilityPage__subCardRow">
                          <div>
                            <div className="krProfitabilityPage__listTitle">
                              {category.label}
                            </div>
                            <div className="krProfitabilityPage__listMeta">
                              {category.movementCount} movimento
                              {category.movementCount === 1 ? "" : "s"}
                            </div>
                          </div>

                          <div className="krProfitabilityPage__listValue">
                            <div className="krProfitabilityPage__listValueAmount">
                              {formatMoney(category.amount)}
                            </div>
                            <div className="krProfitabilityPage__listValueMeta">
                              {formatPercent(category.sharePercent)}
                            </div>
                          </div>
                        </div>

                        <div className="krProfitabilityPage__expenseBreakdownBar">
                          <div
                            className="krProfitabilityPage__expenseBreakdownBarFill"
                            style={{
                              width: `${Math.min(category.sharePercent, 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>

            <article className="krProfitabilityPage__card2">
              <div className="krProfitabilityPage__sectionTitle">Gastos</div>

              <div className="krProfitabilityPage__subtitle">
                Leitura atual dos gastos registados no período.
              </div>

              <div className="krProfitabilityPage__subGrid krProfitabilityPage__subGrid--twoCols">
                <div className="krProfitabilityPage__subCard">
                  <div className="krProfitabilityPage__subLabel">Gastos totais</div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(mergedData.expenses.total)}
                  </div>
                  <div className="krProfitabilityPage__subHelper">
                    Soma de todos os gastos registados no período
                  </div>
                </div>

                <div className="krProfitabilityPage__subCard">
                  <div className="krProfitabilityPage__subLabel">Gastos fixos</div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(mergedData.expenses.fixed)}
                  </div>
                  <div className="krProfitabilityPage__subHelper">
                    Estrutura base com recorrência ou peso estável
                  </div>
                </div>

                <div className="krProfitabilityPage__subCard">
                  <div className="krProfitabilityPage__subLabel">Gastos variáveis</div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(mergedData.expenses.variable)}
                  </div>
                  <div className="krProfitabilityPage__subHelper">
                    Gastos dependentes da operação e da atividade
                  </div>
                </div>

                <div className="krProfitabilityPage__subCard">
                  <div className="krProfitabilityPage__subLabel">Peso dos gastos</div>
                  <div className="krProfitabilityPage__subValue">
                    {formatPercent(mergedData.expenses.ratioVsRevenue)}
                  </div>
                  <div className="krProfitabilityPage__subHelper">
                    Percentagem da faturação consumida por gastos
                  </div>
                </div>
              </div>

              <div className="krProfitabilityPage__subGrid">
                <div className="krProfitabilityPage__sectionTitle--small">
                  Breakdown por categoria
                </div>

                {mergedData.expenses.categories.length === 0 ? (
                  <div className="krProfitabilityPage__emptyState">
                    Ainda não existem gastos categorizados neste período.
                  </div>
                ) : (
                  <div className="krProfitabilityPage__expenseBreakdown">
                    {mergedData.expenses.categories.map((category) => (
                      <div
                        key={category.category}
                        className="krProfitabilityPage__expenseBreakdownItem"
                      >
                        <div className="krProfitabilityPage__subCardRow">
                          <div>
                            <div className="krProfitabilityPage__listTitle">
                              {category.label}
                            </div>
                            <div className="krProfitabilityPage__listMeta">
                              {category.movementCount} movimento
                              {category.movementCount === 1 ? "" : "s"}
                            </div>
                          </div>

                          <div className="krProfitabilityPage__listValue">
                            <div className="krProfitabilityPage__listValueAmount">
                              {formatMoney(category.amount)}
                            </div>
                            <div className="krProfitabilityPage__listValueMeta">
                              {formatPercent(category.sharePercent)}
                            </div>
                          </div>
                        </div>

                        <div className="krProfitabilityPage__expenseBreakdownBar">
                          <div
                            className="krProfitabilityPage__expenseBreakdownBarFill"
                            style={{
                              width: `${Math.min(category.sharePercent, 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          </section>

          <section className="krProfitabilityPage__twoColGrid">
            <article className="krProfitabilityPage__card">
              <div className="krProfitabilityPage__sectionTitle">Perdas</div>

              <div className="krProfitabilityPage__subGrid krProfitabilityPage__subGrid--twoCols">
                <div className="krProfitabilityPage__subCard krProfitabilityPage__lossCard--cancelled">
                  <div className="krProfitabilityPage__subLabel krProfitabilityPage__lossLabel--cancelled">
                    Cancelamentos
                  </div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(mergedData.losses.cancelledAmount)}
                  </div>
                  <div className="krProfitabilityPage__subHelper krProfitabilityPage__lossHelper--cancelled">
                    {formatNumber(mergedData.losses.cancelledCount)} ocorrências
                  </div>
                </div>

                <div className="krProfitabilityPage__subCard krProfitabilityPage__lossCard--noShow">
                  <div className="krProfitabilityPage__subLabel krProfitabilityPage__lossLabel--noShow">
                    No-shows
                  </div>
                  <div className="krProfitabilityPage__subValue">
                    {formatMoney(mergedData.losses.noShowAmount)}
                  </div>
                  <div className="krProfitabilityPage__subHelper krProfitabilityPage__lossHelper--noShow">
                    {formatNumber(mergedData.losses.noShowCount)} ocorrências
                  </div>
                </div>
              </div>
            </article>

            <article className="krProfitabilityPage__card">
              <div className="krProfitabilityPage__sectionTitle">
                Resultado líquido
              </div>

              <div
                className={[
                  "krProfitabilityPage__resultBox",
                  mergedData.netResult.amount >= 0
                    ? "krProfitabilityPage__resultBox--positive"
                    : "krProfitabilityPage__resultBox--negative",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <div className="krProfitabilityPage__subLabel">
                  Resultado do período
                </div>
                <div
                  className={[
                    "krProfitabilityPage__resultValue",
                    mergedData.netResult.amount >= 0
                      ? "krProfitabilityPage__resultValue--positive"
                      : "krProfitabilityPage__resultValue--negative",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {formatMoney(mergedData.netResult.amount)}
                </div>
                <div className="krProfitabilityPage__cardHelper">
                  Margem líquida:{" "}
                  <strong>{formatPercent(mergedData.netResult.marginRate)}</strong>
                </div>
              </div>
            </article>
          </section>

          <section className="krProfitabilityPage__card krProfitabilityPage__trendSection">
            <div className="krProfitabilityPage__trendSectionHeader">
              <div className="krProfitabilityPage__sectionTitle">
                Evolução comparativa
              </div>

              <div className="krProfitabilityPage__trendHeaderInfo">
                {hoveredTrendPoint ? (
                  <div className="krProfitabilityPage__trendHoverSummary">
                    <div className="krProfitabilityPage__trendHoverSummaryTop">
                      <span className="krProfitabilityPage__trendHoverSummaryLabel">
                        {hoveredTrendPoint.label}
                      </span>
                      <span
                        className={[
                          "krProfitabilityPage__trendHoverSummaryMetricDot",
                          hoveredTrendMetricClassName,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      />
                    </div>

                    <div className="krProfitabilityPage__trendHoverSummaryMetric">
                      {PROFITABILITY_TREND_METRIC_LABELS[hoveredTrendPoint.metric]}
                    </div>

                    <div className="krProfitabilityPage__trendHoverSummaryValue">
                      {formatMoney(hoveredTrendPoint.value)}
                    </div>

                    {showPreviousPeriod && hoveredTrendPoint.previousValue !== null ? (
                      <div className="krProfitabilityPage__trendHoverComparison">
                        <div className="krProfitabilityPage__trendHoverComparisonRow">
                          <span>Período anterior</span>
                          <strong>{formatMoney(hoveredTrendPoint.previousValue)}</strong>
                        </div>

                        <div className="krProfitabilityPage__trendHoverComparisonRow">
                          <span>Diferença</span>
                          <strong
                            className={
                              (hoveredTrendPoint.deltaValue ?? 0) >= 0
                                ? "krProfitabilityPage__subHelperStrong--positive"
                                : "krProfitabilityPage__subHelperStrong--negative"
                            }
                          >
                            {(hoveredTrendPoint.deltaValue ?? 0) >= 0 ? "+" : ""}
                            {formatMoney(hoveredTrendPoint.deltaValue ?? 0)}
                          </strong>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="krProfitabilityPage__trendHeaderPill">
                    Passa o rato no gráfico para ver detalhe
                  </div>
                )}
              </div>
            </div>

            <div className="krProfitabilityPage__trendMetricChips">
              {mergedData.trends.availableMetrics.map((metric) => {
                const active = selectedTrendMetrics.includes(metric);

                return (
                  <button
                    key={metric}
                    type="button"
                    onClick={() => toggleTrendMetric(metric)}
                    className={[
                      "krProfitabilityPage__trendMetricChip",
                      active ? "krProfitabilityPage__trendMetricChip--active" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span
                      className={[
                        "krProfitabilityPage__trendMetricChipDot",
                        TREND_METRIC_CLASSNAMES[metric],
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    />
                    {PROFITABILITY_TREND_METRIC_LABELS[metric]}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setShowPreviousPeriod((current) => !current)}
                className={[
                  "krProfitabilityPage__trendMetricChip",
                  "krProfitabilityPage__compareButton",
                  showPreviousPeriod ? "krProfitabilityPage__trendMetricChip--active" : "",
                  showPreviousPeriod ? "krProfitabilityPage__compareButton--active" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {getCompareButtonLabel(period)}
              </button>
            </div>

            <div className="krProfitabilityPage__trendClassicChart">
              <div className="krProfitabilityPage__trendYAxis">
                {trendYAxisLabels.map((tick) => (
                  <div
                    key={tick.key}
                    className="krProfitabilityPage__trendYAxisTick"
                    style={{ top: tick.top }}
                  >
                    {formatMoney(tick.value)}
                  </div>
                ))}
              </div>

              <div
                ref={trendScrollRef}
                className="krProfitabilityPage__trendScrollViewport"
                onMouseDown={handleTrendMouseDown}
                onMouseMove={handleTrendMouseMove}
                onMouseUp={handleTrendMouseUp}
                onMouseLeave={() => {
                  handleTrendMouseLeave();
                  clearTrendHover();
                }}
              >
                <div
                  className={[
                    "krProfitabilityPage__trendScrollableContent",
                    period === "month"
                      ? "krProfitabilityPage__trendScrollableContent--stretch"
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  style={{ width: `${trendChartWidth}px` }}
                >
                  <div
                    className={[
                      "krProfitabilityPage__trendPlotArea",
                      "krProfitabilityPage__trendPlotArea--stretch",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <div className="krProfitabilityPage__trendGridLines">
                      {trendYAxisLabels.map((tick) => (
                        <div
                          key={`${tick.key}-line`}
                          className="krProfitabilityPage__trendGridLine"
                          style={{ top: tick.top }}
                        />
                      ))}
                    </div>

                    {hoveredTrendPoint ? (
                      <>
                        <div
                          className="krProfitabilityPage__trendHoverColumn"
                          style={{
                            left: `${hoveredTrendPoint.columnLeft}px`,
                            width: `${trendEffectiveColumnWidth}px`,
                          }}
                        />

                        <div
                          className="krProfitabilityPage__trendCrosshairLine"
                          style={{
                            left: `${hoveredTrendPoint.x + TREND_CROSSHAIR_OFFSET}px`,
                          }}
                        />
                      </>
                    ) : null}

                    <svg
                      viewBox={`0 0 ${trendChartWidth} ${TREND_CHART_HEIGHT}`}
                      className="krProfitabilityPage__trendChart"
                      preserveAspectRatio="none"
                    >
                      {showPreviousPeriod &&
                        previousTrendSeries.map((series) => {
                          const values = series.points.map((point) => point.value);
                          const path = buildTrendPath(
                            values,
                            TREND_CHART_HEIGHT,
                            trendChartMeta.min,
                            trendChartMeta.range,
                            trendEffectiveColumnWidth,
                          );

                          if (!path) {
                            return null;
                          }

                          return (
                            <g key={`previous-${series.metric}`}>
                              <path
                                d={path}
                                fill="none"
                                className={[
                                  "krProfitabilityPage__trendLine",
                                  "krProfitabilityPage__trendLine--previous",
                                  series.className,
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              />
                            </g>
                          );
                        })}

                      {trendSeries.map((series) => {
                        const values = series.points.map((point) => point.value);
                        const path = buildTrendPath(
                          values,
                          TREND_CHART_HEIGHT,
                          trendChartMeta.min,
                          trendChartMeta.range,
                          trendEffectiveColumnWidth,
                        );

                        return (
                          <g key={series.metric}>
                            <path
                              d={path}
                              fill="none"
                              className={[
                                "krProfitabilityPage__trendLine",
                                series.className,
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            />

                            {series.points.map((point, index) => {
                              const x = getTrendPointX(index, trendEffectiveColumnWidth);
                              const y = getTrendPointY(
                                point.value,
                                trendChartMeta.min,
                                trendChartMeta.range,
                                TREND_CHART_HEIGHT,
                              );

                              const isActive =
                                hoveredTrendPoint?.bucketKey === point.key &&
                                hoveredTrendPoint.metric === series.metric;

                              return (
                                <g key={`${series.metric}-${point.key}`}>
                                  {isActive ? (
                                    <circle
                                      cx={x}
                                      cy={y}
                                      r={TREND_POINT_RADIUS + 7}
                                      className={[
                                        "krProfitabilityPage__trendPointHalo",
                                        series.className,
                                      ]
                                        .filter(Boolean)
                                        .join(" ")}
                                    />
                                  ) : null}

                                  <circle
                                    cx={x}
                                    cy={y}
                                    r={isActive ? TREND_POINT_RADIUS + 2 : TREND_POINT_RADIUS}
                                    className={[
                                      "krProfitabilityPage__trendPoint",
                                      isActive
                                        ? "krProfitabilityPage__trendPoint--active"
                                        : "",
                                      series.className,
                                    ]
                                      .filter(Boolean)
                                      .join(" ")}
                                  />
                                </g>
                              );
                            })}
                          </g>
                        );
                      })}
                    </svg>

                    <div className="krProfitabilityPage__trendHoverZones">
                      {trendHoverColumns.map((column) => (
                        <div
                          key={`hover-zone-${column.bucketKey}`}
                          className="krProfitabilityPage__trendHoverZone"
                          style={{
                            left: `${column.left}px`,
                            width: `${column.width}px`,
                          }}
                          onMouseEnter={(event) => handleTrendColumnHover(column, event)}
                          onMouseMove={(event) => handleTrendColumnHover(column, event)}
                          onMouseLeave={clearTrendHover}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="krProfitabilityPage__trendXAxis">
                    {mergedData.trends.buckets.map((bucket) => (
                      <div
                        key={bucket.key}
                        className="krProfitabilityPage__trendXAxisLabel"
                        style={{ width: `${trendEffectiveColumnWidth}px` }}
                      >
                        {bucket.label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="krProfitabilityPage__twoColGrid">
            <article className="krProfitabilityPage__card">
              <div className="krProfitabilityPage__sectionTitle">
                Receita por colaborador
              </div>

              <div className="krProfitabilityPage__list">
                {mergedData.staff.length === 0 ? (
                  <div className="krProfitabilityPage__emptyState">
                    Sem dados de colaboradores para este período.
                  </div>
                ) : (
                  mergedData.staff.map((item, index) => (
                    <div key={item.staffId} className="krProfitabilityPage__listItem">
                      <div className="krProfitabilityPage__listItemGrid">
                        <div className="krProfitabilityPage__rankBadge">
                          {index + 1}
                        </div>

                        <div>
                          <div className="krProfitabilityPage__listTitle">
                            {item.staffName}
                          </div>
                          <div className="krProfitabilityPage__listMeta">
                            {item.bookings} marcações · Ticket médio{" "}
                            {formatMoney(item.averageTicket)}
                          </div>
                        </div>

                        <div className="krProfitabilityPage__listValue">
                          <div className="krProfitabilityPage__listValueAmount">
                            {formatMoney(item.revenue)}
                          </div>
                          <div className="krProfitabilityPage__listValueMeta">
                            {formatPercent(item.revenueShare)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </article>

            <article className="krProfitabilityPage__card">
              <div className="krProfitabilityPage__sectionTitle">
                Últimos movimentos
              </div>

              <div className="krProfitabilityPage__list krProfitabilityPage__movementsList">
                {mergedData.movements.length === 0 ? (
                  <div className="krProfitabilityPage__emptyState">
                    Ainda não existem movimentos registados.
                  </div>
                ) : (
                  mergedData.movements.map((movement) => (
                    <div key={movement.id} className="krProfitabilityPage__listItem">
                      <div className="krProfitabilityPage__movementItem">
                        <div>
                          <div className="krProfitabilityPage__listTitle">
                            {movement.description}
                          </div>
                          <div className="krProfitabilityPage__listMeta">
                            {FINANCE_MOVEMENT_TYPE_LABELS[movement.type]} ·{" "}
                            {FINANCE_MOVEMENT_CATEGORY_LABELS[movement.category]}
                            {movement.recurring
                              ? ` · Recorrente${
                                  movement.recurring_interval &&
                                  movement.recurring_frequency
                                    ? movement.recurring_interval === 1
                                      ? movement.recurring_frequency === "weekly"
                                        ? " semanal"
                                        : movement.recurring_frequency === "monthly"
                                          ? " mensal"
                                          : " anual"
                                      : movement.recurring_frequency === "weekly"
                                        ? ` de ${movement.recurring_interval} em ${movement.recurring_interval} semanas`
                                        : movement.recurring_frequency === "monthly"
                                          ? ` de ${movement.recurring_interval} em ${movement.recurring_interval} meses`
                                          : ` de ${movement.recurring_interval} em ${movement.recurring_interval} anos`
                                    : ""
                                }`
                              : ""}{" "}
                            · {formatMovementDate(movement.date)}
                          </div>
                        </div>

                        <div className="krProfitabilityPage__movementActions">
                          <div
                            className={[
                              "krProfitabilityPage__movementAmount",
                              movement.type === "income"
                                ? "krProfitabilityPage__movementAmount--income"
                                : "krProfitabilityPage__movementAmount--expense",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {movement.type === "income" ? "+" : "-"}
                            {formatMoney(movement.amount)}
                          </div>

                          <button
                            type="button"
                            className="krProfitabilityPage__deleteButton"
                            onClick={() => void handleDeleteMovement(movement.id)}
                            disabled={deletingMovementId === movement.id}
                          >
                            {deletingMovementId === movement.id
                              ? "A apagar..."
                              : "Apagar"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </article>
          </section>

          <section className="krProfitabilityPage__twoColGrid">
            <article className="krProfitabilityPage__card">
              <div className="krProfitabilityPage__sectionTitle">
                Problemas detetados
              </div>

              <div className="krProfitabilityPage__list">
                {mergedData.issues.length === 0 ? (
                  <div className="krProfitabilityPage__emptyState">
                    Não foram detetados problemas relevantes neste período.
                  </div>
                ) : (
                  mergedData.issues.map((issue) => {
                    const tone = getIssueTone(issue.severity);

                    return (
                      <div key={issue.id} className={tone.issueClass}>
                        <div className="krProfitabilityPage__issueHeader">
                          <div className="krProfitabilityPage__listTitle">
                            {issue.title}
                          </div>
                          <div className="krProfitabilityPage__issueBadge">
                            Severidade {tone.label}
                          </div>
                        </div>

                        <div className="krProfitabilityPage__issueDescription">
                          {issue.description}
                        </div>

                        <div className="krProfitabilityPage__issueImpact">
                          Impacto estimado: {formatMoney(issue.impactAmount)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </article>

            <article className="krProfitabilityPage__card">
              <div className="krProfitabilityPage__sectionTitle">
                Recomendações
              </div>

              <div className="krProfitabilityPage__list">
                {mergedData.recommendations.map((recommendation) => (
                  <div
                    key={recommendation.id}
                    className="krProfitabilityPage__recommendation"
                  >
                    <div className="krProfitabilityPage__listTitle">
                      {recommendation.title}
                    </div>

                    <div className="krProfitabilityPage__recommendationDescription">
                      {recommendation.description}
                    </div>

                    <div className="krProfitabilityPage__recommendationImpact">
                      Impacto potencial:{" "}
                      {formatMoney(recommendation.estimatedImpactAmount)}
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>
        </div>
      </main>

      <FinanceMovementModal
        open={movementModalOpen}
        onClose={() => setMovementModalOpen(false)}
        onSubmit={handleCreateMovement}
      />
    </>
  );
}