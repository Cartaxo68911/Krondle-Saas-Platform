"use client";

import { useEffect, useMemo, useState } from "react";
import { getCancellationSummary } from "@/features/finance/cancellations.api";
import { getNiceMax } from "@/features/finance/utils/char.utils";
import "./cancellations.css";

type Period = "week" | "month" | "quarter";

type BreakdownItem = {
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

type CancellationSummary = {
  cancellationRate: number;
  cancellationCount: number;
  noShowRate: number;
  noShowCount: number;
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
  };
  topCancellationDays: BreakdownItem[];
  topNoShowDays: BreakdownItem[];
  topCancellationHours: BreakdownItem[];
  topNoShowHours: BreakdownItem[];
  trendSeries: TrendPoint[];
  insight: string;
};

const TREND_COLUMN_WIDTH = 96;
const TREND_CHART_HEIGHT = 400;
const TREND_POINT_RADIUS = 4.5;

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatCurrency(cents: number) {
  return `${(cents / 100).toFixed(2)}€`;
}

function formatDelta(value: number) {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(1)} p.p.`;
}

function formatCountDelta(value: number) {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value}`;
}

function getPeriodDescription(period: Period) {
  if (period === "week") {
    return {
      cancellation: "Percentagem de marcações canceladas nesta semana.",
      noShow: "Percentagem de faltas registadas nesta semana.",
      revenue: "Valor perdido por cancelamentos e faltas nesta semana.",
    };
  }

  if (period === "month") {
    return {
      cancellation: "Percentagem de marcações canceladas neste mês.",
      noShow: "Percentagem de faltas registadas neste mês.",
      revenue: "Valor perdido por cancelamentos e faltas neste mês.",
    };
  }

  return {
    cancellation: "Percentagem de marcações canceladas neste trimestre.",
    noShow: "Percentagem de faltas registadas neste trimestre.",
    revenue: "Valor perdido por cancelamentos e faltas neste trimestre.",
  };
}

function getSparklinePoints(
  values: number[],
  width = 110,
  height = 42,
  padding = 4
) {
  if (!values.length) {
    return "";
  }

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;

  return values
    .map((value, index) => {
      const x =
        padding + (index * (width - padding * 2)) / Math.max(values.length - 1, 1);
      const y =
        height - padding - ((value - min) / range) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");
}

function renderBreakdownBars(items: BreakdownItem[], emptyLabel: string) {
  if (!items.length) {
    return <p className="krCancellationPremiumEmptyState">{emptyLabel}</p>;
  }

  const max = Math.max(...items.map((item) => item.count), 1);

  return (
    <div className="krCancellationPremiumBarList">
      {items.map((item) => {
        const width = `${(item.count / max) * 100}%`;

        return (
          <div key={item.key} className="krCancellationPremiumBarItem">
            <div className="krCancellationPremiumBarItem__head">
              <span className="krCancellationPremiumBarItem__label">{item.label}</span>
              <strong className="krCancellationPremiumBarItem__value">
                {item.count} casos
              </strong>
            </div>

            <div className="krCancellationPremiumBarItem__track">
              <span
                className="krCancellationPremiumBarItem__fill"
                style={{ width }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PremiumMiniCard(props: {
  eyebrow: string;
  value: string;
  meta: string;
  values: number[];
  tone?: "neutral" | "positive" | "negative";
}) {
  const polyline = getSparklinePoints(props.values);
  const toneClass =
    props.tone === "positive"
      ? "isPositive"
      : props.tone === "negative"
      ? "isNegative"
      : "isNeutral";

  return (
    <article className={`krCancellationPremiumMiniCard ${toneClass}`}>
      <div className="krCancellationPremiumMiniCard__content">
        <span className="krCancellationPremiumMiniCard__eyebrow">{props.eyebrow}</span>
        <strong className="krCancellationPremiumMiniCard__value">{props.value}</strong>
        <p className="krCancellationPremiumMiniCard__meta">{props.meta}</p>
      </div>

      <div className="krCancellationPremiumMiniCard__visual">
        <svg
          className={`krCancellationPremiumSparkline ${toneClass}`}
          viewBox="0 0 110 42"
          aria-hidden="true"
        >
          <polyline
            points={polyline}
            className="krCancellationPremiumSparkline__line"
          />
        </svg>
      </div>
    </article>
  );
}

function LossDonut(props: { cancelled: number; noShow: number }) {
  const total = Math.max(props.cancelled + props.noShow, 1);
  const cancelledPct = props.cancelled / total;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const cancelledDash = circumference * cancelledPct;
  const noShowDash = circumference - cancelledDash;

  return (
    <div className="krCancellationPremiumDonut">
      <svg
        className="krCancellationPremiumDonut__svg"
        viewBox="0 0 120 120"
        aria-hidden="true"
      >
        <circle
          className="krCancellationPremiumDonut__track"
          cx="60"
          cy="60"
          r={radius}
        />
        <circle
          className="krCancellationPremiumDonut__cancelled"
          cx="60"
          cy="60"
          r={radius}
          strokeDasharray={`${cancelledDash} ${circumference}`}
          strokeDashoffset="0"
        />
        <circle
          className="krCancellationPremiumDonut__noShow"
          cx="60"
          cy="60"
          r={radius}
          strokeDasharray={`${noShowDash} ${circumference}`}
          strokeDashoffset={`${-cancelledDash}`}
        />
      </svg>

      <div className="krCancellationPremiumDonut__value">
        <strong>{formatCurrency(props.cancelled + props.noShow)}</strong>
        <span>perda total</span>
      </div>
    </div>
  );
}

function buildTrendChart(valuesA: number[], valuesB: number[]) {
  const columnWidth = TREND_COLUMN_WIDTH;
  const height = TREND_CHART_HEIGHT;
  const pointCount = Math.max(valuesA.length, valuesB.length, 1);
  const width = pointCount * columnWidth;

  const allValues = [...valuesA, ...valuesB];
  const rawMax = Math.max(...allValues, 0);
  const maxY = getNiceMax(rawMax);

  const segmentCount = maxY <= 5 ? maxY : 3;
  const safeSegmentCount = Math.max(segmentCount, 1);
  const step = maxY / safeSegmentCount;

  const ticks: number[] = [];
  for (let value = maxY; value >= 0; value -= step) {
    ticks.push(Number(value.toFixed(4)));
  }

  if (ticks[ticks.length - 1] !== 0) {
    ticks.push(0);
  }

  const range = maxY || 1;

  function getX(index: number) {
    return index * columnWidth + columnWidth / 2;
  }

  function getY(value: number) {
    return height - (value / range) * height;
  }

  function buildPath(values: number[]) {
    if (!values.length) return "";

    return values
      .map((value, index) => {
        const x = getX(index);
        const y = getY(value);
        return `${index === 0 ? "M" : "L"} ${x} ${y}`;
      })
      .join(" ");
  }

  const pointsA = valuesA.map((value, index) => ({
    x: getX(index),
    y: getY(value),
    value,
  }));

  const pointsB = valuesB.map((value, index) => ({
    x: getX(index),
    y: getY(value),
    value,
  }));

  return {
    width,
    height,
    columnWidth,
    ticks,
    maxY,
    lineA: buildPath(valuesA),
    lineB: buildPath(valuesB),
    pointsA,
    pointsB,
  };
}

function formatYAxisValue(value: number) {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(1);
}

export default function CancelamentosEFaltasPage() {
  const [period, setPeriod] = useState<Period>("month");
  const [data, setData] = useState<CancellationSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const periodText = getPeriodDescription(period);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const summary = await getCancellationSummary({
          period,
          signal: controller.signal,
        });

        setData(summary);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError("Não foi possível carregar os dados de cancelamentos e faltas.");
      } finally {
        setLoading(false);
      }
    }

    load();

    return () => controller.abort();
  }, [period]);

  const chartData = useMemo(() => {
    if (!data) {
      return {
        labels: [] as string[],
        cancellationValues: [] as number[],
        noShowValues: [] as number[],
        lossValues: [] as number[],
      };
    }

    return {
      labels: data.trendSeries.map((item) => item.label),
      cancellationValues: data.trendSeries.map((item) => item.cancellationCount),
      noShowValues: data.trendSeries.map((item) => item.noShowCount),
      lossValues: data.trendSeries.map((item) => item.lostRevenue / 100),
    };
  }, [data]);

  const trendChart = useMemo(() => {
    return buildTrendChart(
      chartData.cancellationValues,
      chartData.noShowValues
    );
  }, [chartData]);

  if (loading) {
    return (
      <div className="krFinancePage">
        <div className="krFinanceShell">
          <div className="krCancellationPremiumStateCard">
            <h2 className="krCancellationPremiumStateTitle">Cancelamentos e Faltas</h2>
            <p className="krCancellationPremiumStateText">A carregar dados...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="krFinancePage">
        <div className="krFinanceShell">
          <div className="krCancellationPremiumStateCard krCancellationPremiumStateCard--error">
            <h2 className="krCancellationPremiumStateTitle">Cancelamentos e Faltas</h2>
            <p className="krCancellationPremiumStateText krCancellationPremiumStateText--error">
              {error ?? "Sem dados disponíveis."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const incidentRate = data.cancellationRate + data.noShowRate;
  const incidentTone =
    data.evolution.incidentRateDelta > 0
      ? "negative"
      : data.evolution.incidentRateDelta < 0
      ? "positive"
      : "neutral";

  return (
    <div className="krFinancePage">
      <div className="krFinanceShell">
        <div className="krCancellationPremiumPage">
          <div className="krCancellationPremiumPage__container">
            <div className="krCancellationPremiumPage__topbar">
              <div>
                <span className="krCancellationPremiumPage__eyebrow">
                  Business Analytics
                </span>
                <h1 className="krCancellationPremiumPage__title">
                  Cancelamentos e Faltas
                </h1>
                <p className="krCancellationPremiumPage__subtitle">
                  Mede perdas de marcações, receita afetada e os padrões operacionais
                  mais críticos para reduzir incidentes e proteger a rentabilidade.
                </p>
              </div>

              <div className="krFinanceSummaryTabs">
                <button
                  type="button"
                  className={`krFinanceSummaryTabs__item ${
                    period === "week" ? "isActive" : ""
                  }`}
                  onClick={() => setPeriod("week")}
                >
                  Semana
                </button>
                <button
                  type="button"
                  className={`krFinanceSummaryTabs__item ${
                    period === "month" ? "isActive" : ""
                  }`}
                  onClick={() => setPeriod("month")}
                >
                  Mês
                </button>
                <button
                  type="button"
                  className={`krFinanceSummaryTabs__item ${
                    period === "quarter" ? "isActive" : ""
                  }`}
                  onClick={() => setPeriod("quarter")}
                >
                  Trimestre
                </button>
              </div>
            </div>

            <div className="krCancellationPremiumHero">
              <div className="krCancellationPremiumHero__left">
                <span className="krCancellationPremiumHero__badge">
                  Estado operacional
                </span>
                <strong className="krCancellationPremiumHero__value">
                  {formatPercent(incidentRate)}
                </strong>
                <p className="krCancellationPremiumHero__helper">
                  Taxa combinada de cancelamentos e faltas no período.
                </p>
                <p className="krCancellationPremiumHero__delta">
                  Variação:{" "}
                  <strong
                    className={
                      data.evolution.incidentRateDelta > 0
                        ? "krCancellationPremiumHero__deltaValue krCancellationPremiumHero__deltaValue--negative"
                        : data.evolution.incidentRateDelta < 0
                        ? "krCancellationPremiumHero__deltaValue krCancellationPremiumHero__deltaValue--positive"
                        : "krCancellationPremiumHero__deltaValue"
                    }
                  >
                    {formatDelta(data.evolution.incidentRateDelta)}
                  </strong>
                </p>
              </div>

              <div className="krCancellationPremiumHero__right">
                <h2 className="krCancellationPremiumHero__title">
                  Leitura rápida do período
                </h2>

                <div className="krCancellationPremiumHero__drivers">
                  <div className="krCancellationPremiumHero__driver">
                    <span className="krCancellationPremiumHero__driverLabel">
                      Cancelamentos
                    </span>
                    <strong className="krCancellationPremiumHero__driverValue">
                      {data.cancellationCount}
                    </strong>
                  </div>

                  <div className="krCancellationPremiumHero__driver">
                    <span className="krCancellationPremiumHero__driverLabel">
                      No-shows
                    </span>
                    <strong className="krCancellationPremiumHero__driverValue">
                      {data.noShowCount}
                    </strong>
                  </div>

                  <div className="krCancellationPremiumHero__driver">
                    <span className="krCancellationPremiumHero__driverLabel">
                      Receita perdida
                    </span>
                    <strong className="krCancellationPremiumHero__driverValue">
                      {formatCurrency(data.lostRevenueTotal)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="krCancellationPremiumMiniGrid">
              <PremiumMiniCard
                eyebrow="Taxa de cancelamento"
                value={formatPercent(data.cancellationRate)}
                meta={periodText.cancellation}
                values={chartData.cancellationValues}
                tone={
                  data.evolution.cancellationRateDelta > 0 ? "negative" : "neutral"
                }
              />

              <PremiumMiniCard
                eyebrow="Taxa de no-show"
                value={formatPercent(data.noShowRate)}
                meta={periodText.noShow}
                values={chartData.noShowValues}
                tone={data.evolution.noShowRateDelta > 0 ? "negative" : "neutral"}
              />

              <PremiumMiniCard
                eyebrow="Receita perdida"
                value={formatCurrency(data.lostRevenueTotal)}
                meta={periodText.revenue}
                values={chartData.lossValues}
                tone={data.lostRevenueTotal > 0 ? "negative" : "neutral"}
              />

              <PremiumMiniCard
                eyebrow="Risco operacional"
                value={formatPercent(incidentRate)}
                meta={`Variação: ${formatDelta(data.evolution.incidentRateDelta)}`}
                values={chartData.cancellationValues.map(
                  (value, index) => value + (chartData.noShowValues[index] ?? 0)
                )}
                tone={incidentTone}
              />
            </div>

            <div className="krCancellationPremiumFeatureGrid">
              <article className="krCancellationPremiumCard krCancellationPremiumCard--trend krCancellationPremiumCard--trendHeight">
                <div className="krCancellationPremiumCard__head">
                  <div>
                    <span className="krCancellationPremiumCard__eyebrow">
                      Evolução temporal
                    </span>
                    <h2 className="krCancellationPremiumCard__title">
                      Cancelamentos e faltas
                    </h2>
                  </div>

                  <div className="krCancellationPremiumLegend">
                    <span className="krCancellationPremiumLegend__item">
                      <span className="krCancellationPremiumLegend__dot isCancelled" />
                      Cancelamentos
                    </span>
                    <span className="krCancellationPremiumLegend__item">
                      <span className="krCancellationPremiumLegend__dot isNoShow" />
                      No-shows
                    </span>
                  </div>
                </div>

                <div className="krCancellationPremiumTrend">
                  <div className="krCancellationPremiumTrendLayout">
                    <div className="krCancellationPremiumTrendLayout__yAxis">
                      {trendChart.ticks.map((value) => {
                        const top =
                          trendChart.maxY === 0
                            ? 100
                            : ((trendChart.maxY - value) / trendChart.maxY) * 100;

                        return (
                          <span key={`y-${value}`} style={{ top: `${top}%` }}>
                            {formatYAxisValue(value)}
                          </span>
                        );
                      })}
                    </div>

                    <div className="krCancellationPremiumTrendLayout__main">
                      <div className="krCancellationPremiumTrendPlotArea">
                        <svg
                          className="krCancellationPremiumTrend__chart"
                          viewBox={`0 0 ${trendChart.width} ${trendChart.height}`}
                          preserveAspectRatio="none"
                          aria-hidden="true"
                        >
                          {trendChart.ticks.map((value) => {
                            const y =
                              trendChart.maxY === 0
                                ? trendChart.height
                                : (trendChart.height *
                                    (trendChart.maxY - value)) /
                                  trendChart.maxY;

                            return (
                              <line
                                key={`grid-${value}`}
                                x1="0"
                                y1={y}
                                x2={trendChart.width}
                                y2={y}
                                className="krCancellationPremiumTrend__gridLine"
                              />
                            );
                          })}

                          <path
                            d={trendChart.lineA}
                            className="krCancellationPremiumTrend__line isCancelled"
                          />

                          <path
                            d={trendChart.lineB}
                            className="krCancellationPremiumTrend__line isNoShow"
                          />

                          {trendChart.pointsA.map((point, index) => (
                            <circle
                              key={`cancelled-point-${index}`}
                              cx={point.x}
                              cy={point.y}
                              r={TREND_POINT_RADIUS}
                              className="krCancellationPremiumTrend__point isCancelled"
                            />
                          ))}

                          {trendChart.pointsB.map((point, index) => (
                            <circle
                              key={`noshow-point-${index}`}
                              cx={point.x}
                              cy={point.y}
                              r={TREND_POINT_RADIUS}
                              className="krCancellationPremiumTrend__point isNoShow"
                            />
                          ))}
                        </svg>
                      </div>

                      <div
                        className="krCancellationPremiumTrend__labels"
                        style={{
                          gridTemplateColumns: `repeat(${Math.max(
                            chartData.labels.length,
                            1
                          )}, minmax(0, 1fr))`,
                        }}
                      >
                        {data.trendSeries.map((item) => (
                          <span key={item.key}>{item.label}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </article>

              <article className="krCancellationPremiumCard krCancellationPremiumCard--loss">
                <div className="krCancellationPremiumCard__head">
                  <div>
                    <span className="krCancellationPremiumCard__eyebrow">
                      Distribuição da perda
                    </span>
                    <h2 className="krCancellationPremiumCard__title">
                      Impacto financeiro
                    </h2>
                  </div>
                </div>

                <div className="krCancellationPremiumCard__body krCancellationPremiumCard__body--loss">
                  <LossDonut
                    cancelled={data.lostRevenueCancelled}
                    noShow={data.lostRevenueNoShow}
                  />

                  <div className="krCancellationPremiumSplit">
                    <div className="krCancellationPremiumSplit__item">
                      <span className="krCancellationPremiumSplit__label">
                        Cancelamentos
                      </span>
                      <strong className="krCancellationPremiumSplit__value">
                        {formatCurrency(data.lostRevenueCancelled)}
                      </strong>
                    </div>

                    <div className="krCancellationPremiumSplit__item">
                      <span className="krCancellationPremiumSplit__label">
                        No-shows
                      </span>
                      <strong className="krCancellationPremiumSplit__value">
                        {formatCurrency(data.lostRevenueNoShow)}
                      </strong>
                    </div>
                  </div>
                </div>
              </article>

              <article className="krCancellationPremiumCard krCancellationPremiumCard--insight">
                <span className="krCancellationPremiumCard__eyebrow">
                  Insight automático
                </span>
                <h2 className="krCancellationPremiumCard__title">
                  Leitura do negócio
                </h2>

                <div className="krCancellationPremiumInsightBody">
                  <p className="krCancellationPremiumInsightText">{data.insight}</p>

                  <div className="krCancellationPremiumInsightMeta">
                    <div className="krCancellationPremiumInsightMeta__item">
                      <span>Cancelamentos</span>
                      <strong>{data.cancellationCount}</strong>
                    </div>
                    <div className="krCancellationPremiumInsightMeta__item">
                      <span>No-shows</span>
                      <strong>{data.noShowCount}</strong>
                    </div>
                    <div className="krCancellationPremiumInsightMeta__item">
                      <span>Perda</span>
                      <strong>{formatCurrency(data.lostRevenueTotal)}</strong>
                    </div>
                  </div>
                </div>
              </article>
            </div>

            <div className="krCancellationPremiumDetailGrid">
              <article className="krCancellationPremiumDetailCard">
                <div className="krCancellationPremiumDetailCard__head">
                  <span className="krCancellationPremiumDetailCard__eyebrow">
                    Cancelamentos
                  </span>
                  <strong className="krCancellationPremiumDetailCard__value">
                    {data.cancellationCount}
                  </strong>
                </div>

                <div className="krCancellationPremiumStatsList">
                  <div className="krCancellationPremiumStatsItem">
                    <span>Variação do volume</span>
                    <strong>
                      {formatCountDelta(data.evolution.cancellationCountDelta)}
                    </strong>
                  </div>
                  <div className="krCancellationPremiumStatsItem">
                    <span>Variação da taxa</span>
                    <strong>{formatDelta(data.evolution.cancellationRateDelta)}</strong>
                  </div>
                  <div className="krCancellationPremiumStatsItem">
                    <span>Receita perdida</span>
                    <strong>{formatCurrency(data.lostRevenueCancelled)}</strong>
                  </div>
                </div>
              </article>

              <article className="krCancellationPremiumDetailCard">
                <div className="krCancellationPremiumDetailCard__head">
                  <span className="krCancellationPremiumDetailCard__eyebrow">
                    No-shows
                  </span>
                  <strong className="krCancellationPremiumDetailCard__value">
                    {data.noShowCount}
                  </strong>
                </div>

                <div className="krCancellationPremiumStatsList">
                  <div className="krCancellationPremiumStatsItem">
                    <span>Variação do volume</span>
                    <strong>{formatCountDelta(data.evolution.noShowCountDelta)}</strong>
                  </div>
                  <div className="krCancellationPremiumStatsItem">
                    <span>Variação da taxa</span>
                    <strong>{formatDelta(data.evolution.noShowRateDelta)}</strong>
                  </div>
                  <div className="krCancellationPremiumStatsItem">
                    <span>Receita perdida</span>
                    <strong>{formatCurrency(data.lostRevenueNoShow)}</strong>
                  </div>
                </div>
              </article>
            </div>

            <div className="krCancellationPremiumPatternsGrid">
              <article className="krCancellationPremiumPatternCard">
                <div className="krCancellationPremiumCard__head">
                  <div>
                    <span className="krCancellationPremiumCard__eyebrow">
                      Padrões por dias
                    </span>
                    <h2 className="krCancellationPremiumCard__title">
                      Dias mais críticos
                    </h2>
                  </div>
                </div>

                <div className="krCancellationPremiumPatternBlock">
                  <h3 className="krCancellationPremiumPatternBlock__title">
                    Dias com mais cancelamentos
                  </h3>
                  {renderBreakdownBars(
                    data.topCancellationDays,
                    "Sem cancelamentos registados."
                  )}
                </div>

                <div className="krCancellationPremiumPatternBlock">
                  <h3 className="krCancellationPremiumPatternBlock__title">
                    Dias com mais no-shows
                  </h3>
                  {renderBreakdownBars(
                    data.topNoShowDays,
                    "Sem no-shows registados."
                  )}
                </div>
              </article>

              <article className="krCancellationPremiumPatternCard">
                <div className="krCancellationPremiumCard__head">
                  <div>
                    <span className="krCancellationPremiumCard__eyebrow">
                      Padrões por horários
                    </span>
                    <h2 className="krCancellationPremiumCard__title">
                      Faixas horárias críticas
                    </h2>
                  </div>
                </div>

                <div className="krCancellationPremiumPatternBlock">
                  <h3 className="krCancellationPremiumPatternBlock__title">
                    Horários com mais cancelamentos
                  </h3>
                  {renderBreakdownBars(
                    data.topCancellationHours,
                    "Sem cancelamentos registados."
                  )}
                </div>

                <div className="krCancellationPremiumPatternBlock">
                  <h3 className="krCancellationPremiumPatternBlock__title">
                    Horários com mais no-shows
                  </h3>
                  {renderBreakdownBars(
                    data.topNoShowHours,
                    "Sem no-shows registados."
                  )}
                </div>
              </article>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}