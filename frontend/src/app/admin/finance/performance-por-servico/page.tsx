"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fetchServicePerformance,
  type ServicePerformanceDTO,
  type ServiceTrendSeriesDTO,
} from "@/features/finance/service-performance.api";
import "./service-performance.css";

type TrendWindow = 3 | 6;
type TrendStatus = "up" | "down" | "stable";
type OverviewMetric = "bookings" | "revenue";
type LineVariant = "soft" | "positive" | "negative";

function formatMoney(value: number) {
  return value.toLocaleString("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getTrendMeta(values: number[]) {
  const current = values[values.length - 1] ?? 0;
  const previous = values[values.length - 2] ?? 0;
  const delta = current - previous;

  let status: TrendStatus = "stable";
  let label = "Estável";

  if (delta > 0) {
    status = "up";
    label = "A subir";
  } else if (delta < 0) {
    status = "down";
    label = "A cair";
  }

  return {
    current,
    previous,
    delta,
    status,
    label,
  };
}

function getLineVariant(
  values: number[],
  fallback: LineVariant = "soft"
): LineVariant {
  const trend = getTrendMeta(values);

  if (trend.status === "up") return "positive";
  if (trend.status === "down") return "negative";
  return fallback;
}

function SummaryStyleLine({
  values,
  variant = "soft",
  width = 112,
  height = 56,
}: {
  values: number[];
  variant?: LineVariant;
  width?: number;
  height?: number;
}) {
  if (!values.length) return null;

  const padding = 6;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);

  const points = values.map((value, index) => {
    const x =
      padding +
      (index / Math.max(values.length - 1, 1)) * (width - padding * 2);

    const y =
      height -
      padding -
      ((value - min) / range) * (height - padding * 2);

    return [x, y] as const;
  });

  const linePoints = points.map(([x, y]) => `${x},${y}`).join(" ");
  const areaPoints = `${padding},${height - padding} ${linePoints} ${
    width - padding
  },${height - padding}`;

  const [lastX, lastY] = points[points.length - 1];

  const variantClass =
    variant === "positive"
      ? "isPositive"
      : variant === "negative"
        ? "isNegative"
        : "isSoft";

  return (
    <svg
      className={`krSummaryPremiumLine ${variantClass}`}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polygon className="krSummaryPremiumLine__area" points={areaPoints} />
      <polyline className="krSummaryPremiumLine__stroke" points={linePoints} />
      <circle className="krSummaryPremiumLine__dot" cx={lastX} cy={lastY} r="4" />
    </svg>
  );
}

function SummaryStyleBars({
  values,
}: {
  values: number[];
}) {
  const normalizedValues = values.length ? values : [1, 1, 1, 1, 1, 1];
  const max = Math.max(...normalizedValues, 1);

  return (
    <div className="krSummaryPremiumBars" aria-hidden="true">
      {normalizedValues.slice(-6).map((value, index) => {
        const height = 16 + (value / max) * 36;

        return (
          <span
            key={`${index}-${value}`}
            className="krSummaryPremiumBars__bar"
            style={{ height: `${height}px` }}
          />
        );
      })}
    </div>
  );
}

function TrendBadge({ values }: { values: number[] }) {
  const meta = getTrendMeta(values);

  return (
    <span
      className={`krServicePerformancePage__trendBadge krServicePerformancePage__trendBadge--${meta.status}`}
    >
      {meta.label}
    </span>
  );
}

function ServiceInsightCard({
  eyebrow,
  title,
  primary,
  secondary,
  values = [],
  tone = "default",
  visualType = "line",
  lineVariant = "soft",
}: {
  eyebrow: string;
  title: string;
  primary: string;
  secondary: string;
  values?: number[];
  tone?: "default" | "success" | "warning";
  visualType?: "line" | "bars";
  lineVariant?: LineVariant;
}) {
  return (
    <div
      className={`krServicePerformancePage__insightCard krServicePerformancePage__insightCard--${tone}`}
    >
      <div className="krServicePerformancePage__insightCardContent">
        <span className="krServicePerformancePage__insightCardEyebrow">
          {eyebrow}
        </span>
        <h3 className="krServicePerformancePage__insightCardTitle">{title}</h3>
        <strong className="krServicePerformancePage__insightCardPrimary">
          {primary}
        </strong>
        <span className="krServicePerformancePage__insightCardSecondary">
          {secondary}
        </span>
      </div>

      <div className="krServicePerformancePage__insightCardChart">
        {visualType === "bars" ? (
          <SummaryStyleBars values={values} />
        ) : (
          <SummaryStyleLine
            values={values}
            variant={lineVariant}
            width={120}
            height={60}
          />
        )}
      </div>
    </div>
  );
}

function ServiceOverviewBars({
  seriesList,
  metric,
  onChangeMetric,
  selectedServiceId,
  onSelect,
}: {
  seriesList: ServiceTrendSeriesDTO[];
  metric: OverviewMetric;
  onChangeMetric: (metric: OverviewMetric) => void;
  selectedServiceId: string | null;
  onSelect: (serviceId: string) => void;
}) {
  const items = useMemo(() => {
    const mapped = seriesList.map((series) => {
      const bookings = series.months.reduce((sum, month) => sum + month.bookings, 0);
      const revenue = series.months.reduce((sum, month) => sum + month.revenue, 0);
      const trendValues = series.months.map((month) =>
        metric === "bookings" ? month.bookings : month.revenue
      );

      return {
        serviceId: series.serviceId,
        serviceName: series.serviceName,
        bookings,
        revenue,
        value: metric === "bookings" ? bookings : revenue,
        trendValues,
        trendVariant: getLineVariant(trendValues, "soft"),
      };
    });

    return mapped
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [seriesList, metric]);

  const maxValue = Math.max(...items.map((item) => item.value), 1);

  return (
    <div className="krServicePerformancePage__card krServicePerformancePage__overviewCard">
      <div className="krServicePerformancePage__cardTopbar">
        <div>
          <span className="krServicePerformancePage__cardEyebrow">
            Panorama do catálogo
          </span>
          <h3 className="krServicePerformancePage__cardTitle">
            Comparação dos serviços
          </h3>
          <p className="krServicePerformancePage__cardSubtitle">
            Leitura visual dos serviços com melhor desempenho no período visível.
          </p>
        </div>

        <div className="krServicePerformancePage__miniTabs">
          <button
            type="button"
            className={`krServicePerformancePage__miniTab ${
              metric === "bookings"
                ? "krServicePerformancePage__miniTab--active"
                : ""
            }`}
            onClick={() => onChangeMetric("bookings")}
          >
            Marcações
          </button>
          <button
            type="button"
            className={`krServicePerformancePage__miniTab ${
              metric === "revenue"
                ? "krServicePerformancePage__miniTab--active"
                : ""
            }`}
            onClick={() => onChangeMetric("revenue")}
          >
            Faturação
          </button>
        </div>
      </div>

      <div className="krServicePerformancePage__overviewMeta">
        <span className="krServicePerformancePage__overviewCaption">
          {metric === "bookings"
            ? "Ranking visual por marcações confirmadas"
            : "Ranking visual por faturação estimada"}
        </span>
        <span className="krServicePerformancePage__overviewCaption">
          Top 5 serviços
        </span>
      </div>

      {items.length > 0 ? (
        <div className="krServicePerformancePage__overviewBars">
          {items.map((item) => {
            const width = `${(item.value / maxValue) * 100}%`;
            const isSelected = selectedServiceId === item.serviceId;

            return (
              <button
                key={`${metric}-${item.serviceId}`}
                type="button"
                className={`krServicePerformancePage__overviewBar ${
                  isSelected ? "isSelected" : ""
                }`}
                onClick={() => onSelect(item.serviceId)}
              >
                <div className="krServicePerformancePage__overviewBarHead">
                  <div className="krServicePerformancePage__overviewBarMain">
                    <div className="krServicePerformancePage__overviewBarIdentity">
                      <span className="krServicePerformancePage__overviewBarName">
                        {item.serviceName}
                      </span>
                      <span className="krServicePerformancePage__overviewBarMeta">
                        {item.bookings} marcações · {formatMoney(item.revenue)}€
                      </span>
                    </div>

                    <span className="krServicePerformancePage__overviewBarValue">
                      {metric === "bookings"
                        ? item.bookings
                        : `${formatMoney(item.revenue)}€`}
                    </span>
                  </div>

                  <div className="krServicePerformancePage__overviewBarVisual">
                    <SummaryStyleLine
                      values={item.trendValues}
                      variant={item.trendVariant}
                      width={96}
                      height={44}
                    />
                  </div>
                </div>

                <div className="krServicePerformancePage__overviewBarTrack">
                  <span
                    className="krServicePerformancePage__overviewBarFill"
                    style={{ width }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="krServicePerformancePage__emptyText">
          Sem dados suficientes para o panorama visual dos serviços.
        </p>
      )}
    </div>
  );
}

type RankingMode = "bookings" | "revenue";

function ServiceRankingCard({
  title,
  subtitle,
  items,
  mode,
  className = "",
  onSelect,
  selectedServiceId,
}: {
  title: string;
  subtitle: string;
  items: Array<{
    serviceId: string;
    serviceName: string;
    bookings?: number;
    revenue?: number;
  }>;
  mode: RankingMode;
  className?: string;
  onSelect: (serviceId: string) => void;
  selectedServiceId: string | null;
}) {
  return (
    <div className={`krServicePerformancePage__card ${className}`}>
      <div>
        <span className="krServicePerformancePage__cardEyebrow">Ranking</span>
        <h3 className="krServicePerformancePage__cardTitle">{title}</h3>
        <p className="krServicePerformancePage__cardSubtitle">{subtitle}</p>
      </div>

      {items.length > 0 ? (
        <div className="krServicePerformancePage__rankingList">
          {items.map((item, index) => {
            const isSelected = selectedServiceId === item.serviceId;

            return (
              <button
                key={`${mode}-${item.serviceId}-${index}`}
                type="button"
                className={`krServicePerformancePage__rankingItem ${
                  isSelected ? "isSelected" : ""
                }`}
                onClick={() => onSelect(item.serviceId)}
              >
                <span className="krServicePerformancePage__rankingItemRank">
                  {index + 1}º
                </span>

                <div className="krServicePerformancePage__rankingItemContent">
                  <span className="krServicePerformancePage__rankingItemName">
                    {item.serviceName}
                  </span>

                  <span className="krServicePerformancePage__rankingItemMeta">
                    {mode === "bookings"
                      ? `${item.bookings ?? 0} marcações`
                      : `${formatMoney(item.revenue ?? 0)}€`}
                  </span>
                </div>

                <span className="krServicePerformancePage__rankingItemValue">
                  {mode === "bookings"
                    ? item.bookings ?? 0
                    : `${formatMoney(item.revenue ?? 0)}€`}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="krServicePerformancePage__emptyText">
          Sem dados suficientes para este ranking no período analisado.
        </p>
      )}
    </div>
  );
}

function ServiceDetailCard({
  series,
}: {
  series: ServiceTrendSeriesDTO | null;
}) {
  if (!series) {
    return (
      <div className="krServicePerformancePage__detailEmpty">
        Seleciona um serviço para ver o detalhe.
      </div>
    );
  }

  const bookingsValues = series.months.map((month) => month.bookings);
  const revenueValues = series.months.map((month) => month.revenue);

  const totalBookings = bookingsValues.reduce((sum, value) => sum + value, 0);
  const totalRevenue = revenueValues.reduce((sum, value) => sum + value, 0);
  const averageTicket = totalBookings > 0 ? totalRevenue / totalBookings : 0;

  const trend = getTrendMeta(bookingsValues);

  const bestMonth =
    series.months.reduce<(typeof series.months)[number] | null>((best, month) => {
      if (!best || month.bookings > best.bookings) return month;
      return best;
    }, null) ?? null;

  return (
    <div className="krServicePerformancePage__detailCard">
      <div className="krServicePerformancePage__detailHeader">
        <div>
          <p className="krServicePerformancePage__detailEyebrow">
            Serviço em detalhe
          </p>
          <h4 className="krServicePerformancePage__detailTitle">
            {series.serviceName}
          </h4>
        </div>

        <TrendBadge values={bookingsValues} />
      </div>

      <div className="krServicePerformancePage__detailStats">
        <div className="krServicePerformancePage__detailStat">
          <span className="krServicePerformancePage__detailStatLabel">
            Marcações
          </span>
          <strong className="krServicePerformancePage__detailStatValue">
            {totalBookings}
          </strong>
        </div>

        <div className="krServicePerformancePage__detailStat">
          <span className="krServicePerformancePage__detailStatLabel">
            Faturação
          </span>
          <strong className="krServicePerformancePage__detailStatValue">
            {formatMoney(totalRevenue)}€
          </strong>
        </div>

        <div className="krServicePerformancePage__detailStat">
          <span className="krServicePerformancePage__detailStatLabel">
            Ticket médio
          </span>
          <strong className="krServicePerformancePage__detailStatValue">
            {formatMoney(averageTicket)}€
          </strong>
        </div>

        <div className="krServicePerformancePage__detailStat">
          <span className="krServicePerformancePage__detailStatLabel">
            Variação recente
          </span>
          <strong
            className={`krServicePerformancePage__detailStatValue ${
              trend.delta > 0
                ? "is-positive"
                : trend.delta < 0
                  ? "is-negative"
                  : ""
            }`}
          >
            {trend.delta > 0 ? "+" : ""}
            {trend.delta}
          </strong>
        </div>
      </div>

      <div className="krServicePerformancePage__detailFooter">
        Melhor mês:{" "}
        <strong>
          {bestMonth ? `${bestMonth.label} (${bestMonth.bookings})` : "Sem dados"}
        </strong>
      </div>
    </div>
  );
}

export default function PerformancePorServicoPage() {
  const [data, setData] = useState<ServicePerformanceDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trendWindow, setTrendWindow] = useState<TrendWindow>(6);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [overviewMetric, setOverviewMetric] =
    useState<OverviewMetric>("bookings");

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const result = await fetchServicePerformance(controller.signal);
        setData(result);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }

        console.error(
          "[PerformancePorServicoPage] failed to load service performance",
          err
        );
        setError("Não foi possível carregar a performance por serviço.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => controller.abort();
  }, []);

  const visibleTrend = useMemo(() => {
    if (!data) return [];

    return data.trend.map((series) => ({
      ...series,
      months: series.months.slice(-trendWindow),
    }));
  }, [data, trendWindow]);

  const trendMap = useMemo(() => {
    return new Map(visibleTrend.map((series) => [series.serviceId, series]));
  }, [visibleTrend]);

  const activeSelectedServiceId = useMemo(() => {
    if (selectedServiceId && trendMap.has(selectedServiceId)) {
      return selectedServiceId;
    }

    return visibleTrend[0]?.serviceId ?? null;
  }, [selectedServiceId, trendMap, visibleTrend]);

  const selectedSeries = useMemo(() => {
    if (!activeSelectedServiceId) return null;
    return trendMap.get(activeSelectedServiceId) ?? null;
  }, [activeSelectedServiceId, trendMap]);

  useEffect(() => {
    if (!selectedServiceId && visibleTrend[0]?.serviceId) {
      setSelectedServiceId(visibleTrend[0].serviceId);
    }
  }, [selectedServiceId, visibleTrend]);

  const topBookedLeader = data?.topBooked[0] ?? null;
  const topRevenueLeader = data?.topRevenue[0] ?? null;

  const topBookedSeries = useMemo(() => {
    if (!topBookedLeader) return null;
    return trendMap.get(topBookedLeader.serviceId) ?? null;
  }, [topBookedLeader, trendMap]);

  const topRevenueSeries = useMemo(() => {
    if (!topRevenueLeader) return null;
    return trendMap.get(topRevenueLeader.serviceId) ?? null;
  }, [topRevenueLeader, trendMap]);

  const serviceExecutiveMetrics = useMemo(() => {
    const totals = visibleTrend.reduce(
      (acc, series) => {
        const bookings = series.months.reduce((sum, month) => sum + month.bookings, 0);
        const revenue = series.months.reduce((sum, month) => sum + month.revenue, 0);

        const current = series.months[series.months.length - 1]?.bookings ?? 0;
        const previous = series.months[series.months.length - 2]?.bookings ?? 0;

        acc.totalBookings += bookings;
        acc.totalRevenue += revenue;

        if (current > previous) acc.growingServices += 1;
        if (current < previous) acc.fallingServices += 1;

        return acc;
      },
      {
        totalBookings: 0,
        totalRevenue: 0,
        growingServices: 0,
        fallingServices: 0,
      }
    );

    return {
      ...totals,
      averageTicket:
        totals.totalBookings > 0 ? totals.totalRevenue / totals.totalBookings : 0,
      activeServices: visibleTrend.length,
    };
  }, [visibleTrend]);

  if (loading) {
    return (
      <div className="krServicePerformancePage">
        <div className="krServicePerformancePage__stateCard">
          <h2 className="krServicePerformancePage__stateTitle">
            Performance por Serviço
          </h2>
          <p className="krServicePerformancePage__stateText">
            A carregar métricas dos serviços...
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="krServicePerformancePage">
        <div className="krServicePerformancePage__stateCard krServicePerformancePage__stateCard--error">
          <h2 className="krServicePerformancePage__stateTitle">
            Performance por Serviço
          </h2>
          <p className="krServicePerformancePage__stateText krServicePerformancePage__stateText--error">
            {error ?? "Ocorreu um erro inesperado."}
          </p>
        </div>
      </div>
    );
  }

  const leaderBookingsValues =
    topBookedSeries?.months.map((month) => month.bookings) ?? [];
  const leaderRevenueValues =
    topRevenueSeries?.months.map((month) => month.revenue) ?? [];
  const ticketValues =
    selectedSeries?.months.map((month) =>
      month.bookings > 0 ? month.revenue / month.bookings : 0
    ) ?? [];
  const momentumValues = visibleTrend.map((series) => {
    const current = series.months[series.months.length - 1]?.bookings ?? 0;
    const previous = series.months[series.months.length - 2]?.bookings ?? 0;
    return current - previous;
  });

  const momentumVariant: LineVariant =
    serviceExecutiveMetrics.growingServices > serviceExecutiveMetrics.fallingServices
      ? "positive"
      : serviceExecutiveMetrics.fallingServices > serviceExecutiveMetrics.growingServices
        ? "negative"
        : "soft";

  return (
    <div className="krServicePerformancePage">
      <div className="krServicePerformancePage__container">
        <div className="krServicePerformancePage__topbar">
          <div>
            <p className="krServicePerformancePage__eyebrow">Área Financeira</p>
            <h1 className="krServicePerformancePage__title">
              Performance por Serviço
            </h1>
            <p className="krServicePerformancePage__subtitle">
              Identifica os serviços com maior tração, os que mais faturam e os
              que estão a perder força no catálogo.
            </p>
          </div>

          <div className="krServicePerformancePage__topbarActions">
            <button
              type="button"
              className={`krServicePerformancePage__periodButton ${
                trendWindow === 6
                  ? "krServicePerformancePage__periodButton--active"
                  : ""
              }`}
              onClick={() => setTrendWindow(6)}
            >
              6 meses
            </button>
            <button
              type="button"
              className={`krServicePerformancePage__periodButton ${
                trendWindow === 3
                  ? "krServicePerformancePage__periodButton--active"
                  : ""
              }`}
              onClick={() => setTrendWindow(3)}
            >
              3 meses
            </button>
          </div>
        </div>

        <div className="krServicePerformancePage__insightsGrid">
          <ServiceInsightCard
            eyebrow="Serviço líder"
            title={topBookedLeader?.serviceName ?? "Sem dados"}
            primary={`${topBookedLeader?.bookings ?? 0} marcações`}
            secondary="Mais procurado no período visível"
            values={leaderBookingsValues}
            tone="default"
            visualType="line"
            lineVariant={getLineVariant(leaderBookingsValues)}
          />

          <ServiceInsightCard
            eyebrow="Maior receita"
            title={topRevenueLeader?.serviceName ?? "Sem dados"}
            primary={`${formatMoney(topRevenueLeader?.revenue ?? 0)}€`}
            secondary="Serviço com maior faturação"
            values={leaderRevenueValues}
            tone="success"
            visualType="bars"
            lineVariant={getLineVariant(leaderRevenueValues, "soft")}
          />

          <ServiceInsightCard
            eyebrow="Ticket médio"
            title="Receita por marcação"
            primary={`${formatMoney(serviceExecutiveMetrics.averageTicket)}€`}
            secondary={`${serviceExecutiveMetrics.totalBookings} marcações no período`}
            values={ticketValues}
            tone="default"
            visualType="line"
            lineVariant="soft"
          />

          <ServiceInsightCard
            eyebrow="Momentum do catálogo"
            title={`${serviceExecutiveMetrics.growingServices}/${serviceExecutiveMetrics.activeServices} em alta`}
            primary={
              serviceExecutiveMetrics.activeServices > 0
                ? `${Math.round(
                    (serviceExecutiveMetrics.growingServices /
                      serviceExecutiveMetrics.activeServices) *
                      100
                  )}% do catálogo`
                : "Sem dados"
            }
            secondary={`${serviceExecutiveMetrics.fallingServices} a perder força no último mês`}
            values={momentumValues}
            tone="warning"
            visualType="line"
            lineVariant={momentumVariant}
          />
        </div>

        <div className="krServicePerformancePage__grid">
          <ServiceOverviewBars
            seriesList={visibleTrend}
            metric={overviewMetric}
            onChangeMetric={setOverviewMetric}
            selectedServiceId={activeSelectedServiceId}
            onSelect={setSelectedServiceId}
          />

          <ServiceRankingCard
            title="Serviços mais marcados"
            subtitle="Top 3 por volume de marcações confirmadas no período."
            items={data.topBooked}
            mode="bookings"
            className="krServicePerformancePage__card--topBooked"
            onSelect={setSelectedServiceId}
            selectedServiceId={activeSelectedServiceId}
          />

          <ServiceRankingCard
            title="Serviços que mais faturam"
            subtitle="Top 3 por receita gerada nas marcações confirmadas."
            items={data.topRevenue}
            mode="revenue"
            className="krServicePerformancePage__card--topRevenue"
            onSelect={setSelectedServiceId}
            selectedServiceId={activeSelectedServiceId}
          />

          <ServiceRankingCard
            title="Serviços com menor procura"
            subtitle="Top 3 serviços ativos com menos marcações no período."
            items={data.lowDemand}
            mode="bookings"
            className="krServicePerformancePage__card--lowDemand"
            onSelect={setSelectedServiceId}
            selectedServiceId={activeSelectedServiceId}
          />

          <div className="krServicePerformancePage__card krServicePerformancePage__trendCard">
            <div className="krServicePerformancePage__cardTopbar">
              <div>
                <span className="krServicePerformancePage__cardEyebrow">
                  Tendência
                </span>
                <h3 className="krServicePerformancePage__cardTitle">
                  Evolução dos serviços
                </h3>
                <p className="krServicePerformancePage__cardSubtitle">
                  Evolução mensal das marcações confirmadas por serviço.
                </p>
              </div>

              <span className="krServicePerformancePage__trendCardBadge">
                Base: marcações confirmadas
              </span>
            </div>

            <ServiceDetailCard series={selectedSeries} />

            {visibleTrend.length > 0 ? (
              <div className="krServicePerformancePage__trendList">
                {visibleTrend.map((series) => {
                  const values = series.months.map((month) => month.bookings);
                  const current = values[values.length - 1] ?? 0;
                  const previous = values[values.length - 2] ?? 0;
                  const delta = current - previous;
                  const totalInWindow = values.reduce((sum, value) => sum + value, 0);
                  const isSelected = activeSelectedServiceId === series.serviceId;

                  return (
                    <button
                      key={series.serviceId}
                      type="button"
                      className={`krServicePerformancePage__trendRow ${
                        isSelected ? "isSelected" : ""
                      }`}
                      onClick={() => setSelectedServiceId(series.serviceId)}
                    >
                      <div className="krServicePerformancePage__trendRowTop">
                        <div className="krServicePerformancePage__trendRowIdentity">
                          <div className="krServicePerformancePage__trendRowTitleWrap">
                            <span className="krServicePerformancePage__trendRowName">
                              {series.serviceName}
                            </span>
                            <TrendBadge values={values} />
                          </div>

                          <span className="krServicePerformancePage__trendRowMeta">
                            {totalInWindow} marcações no período visível
                          </span>
                        </div>

                        <div className="krServicePerformancePage__trendRowSummary">
                          <span className="krServicePerformancePage__trendRowCurrent">
                            Atual: {current}
                          </span>
                          <span
                            className={`krServicePerformancePage__trendRowDelta ${
                              delta >= 0 ? "is-positive" : "is-negative"
                            }`}
                          >
                            {delta >= 0 ? "+" : ""}
                            {delta} vs mês anterior
                          </span>
                        </div>
                      </div>

                      <div className="krServicePerformancePage__trendRowChart">
                        <SummaryStyleLine
                          values={values}
                          variant={getLineVariant(values)}
                          width={220}
                          height={64}
                        />
                      </div>

                      <div className="krServicePerformancePage__trendRowMonths">
                        {series.months.map((month) => (
                          <span
                            key={`${series.serviceId}-${month.label}`}
                            className="krServicePerformancePage__trendMonth"
                          >
                            {month.label}: {month.bookings}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="krServicePerformancePage__emptyText">
                Sem dados suficientes para apresentar tendência por serviço.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}