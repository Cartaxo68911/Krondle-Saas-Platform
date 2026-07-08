"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fetchBusinessSummary,
  type BusinessSummaryDTO,
} from "@/features/finance/summary.api";
import "./business-summary.css";

type SummaryPeriod = "week" | "month";
type LineVariant = "neutral" | "soft" | "positive" | "negative";

function formatMoney(value: number) {
  return value.toLocaleString("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getPeriodLabel(period: SummaryPeriod) {
  return period === "week" ? "semana" : "mês";
}

function compressSeries(
  series: number[],
  targetPoints: number,
  mode: "sum" | "avg" = "avg"
) {
  if (!series.length) return Array.from({ length: targetPoints }, () => 0);
  if (series.length <= targetPoints) return series;

  const bucketSize = series.length / targetPoints;

  return Array.from({ length: targetPoints }, (_, index) => {
    const start = Math.floor(index * bucketSize);
    const end = Math.floor((index + 1) * bucketSize);
    const slice = series.slice(start, Math.max(start + 1, end));
    const total = slice.reduce((acc, value) => acc + value, 0);

    return mode === "sum" ? total : total / slice.length;
  });
}

function buildLineGeometry(series: number[]) {
  const safeSeries = series.length ? series : [0, 0];
  const min = Math.min(...safeSeries);
  const max = Math.max(...safeSeries);
  const range = max - min || 1;

  const points = safeSeries.map((value, index) => {
    const x =
      safeSeries.length === 1 ? 54 : 4 + (100 * index) / (safeSeries.length - 1);
    const ratio = (value - min) / range;
    const y = 44 - ratio * 26;
    return { x, y };
  });

  const polyline = points.map((point) => `${point.x},${point.y}`).join(" ");
  const area = `${polyline} ${points[points.length - 1].x},52 ${points[0].x},52`;

  return { polyline, area, lastPoint: points[points.length - 1] };
}

function SummaryMiniBars({ series }: { series: number[] }) {
  const values = useMemo(() => compressSeries(series, 6, "sum"), [series]);
  const maxValue = Math.max(...values, 1);

  return (
    <div className="krSummaryPremiumBars" aria-hidden="true">
      {values.map((value, index) => {
        const height = Math.max(16, Math.round((value / maxValue) * 100));

        return (
          <span
            key={`${value}-${index}`}
            className="krSummaryPremiumBars__bar"
            style={{ height: `${height}%` }}
          />
        );
      })}
    </div>
  );
}

function SummaryMiniLine({
  series,
  variant = "neutral",
}: {
  series: number[];
  variant?: LineVariant;
}) {
  const compacted = useMemo(() => compressSeries(series, 6, "avg"), [series]);
  const { polyline, area, lastPoint } = useMemo(
    () => buildLineGeometry(compacted),
    [compacted]
  );

  const className = `krSummaryPremiumLine ${
    variant === "soft"
      ? "isSoft"
      : variant === "positive"
        ? "isPositive"
        : variant === "negative"
          ? "isNegative"
          : ""
  }`;

  return (
    <svg viewBox="0 0 108 56" className={className} aria-hidden="true">
      <path d={`M ${area}`} className="krSummaryPremiumLine__area" />
      <polyline points={polyline} className="krSummaryPremiumLine__stroke" />
      <circle
        cx={lastPoint.x}
        cy={lastPoint.y}
        r="3"
        className="krSummaryPremiumLine__dot"
      />
    </svg>
  );
}

function SummaryGauge({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="krSummaryPremiumGauge" aria-hidden="true">
      <svg viewBox="0 0 88 88" className="krSummaryPremiumGauge__svg">
        <circle
          className="krSummaryPremiumGauge__track"
          cx="44"
          cy="44"
          r={radius}
        />
        <circle
          className="krSummaryPremiumGauge__fill"
          cx="44"
          cy="44"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="krSummaryPremiumGauge__value">{clamped}%</div>
    </div>
  );
}

export default function ResumoDoNegocioPage() {
  const [data, setData] = useState<BusinessSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summaryPeriod, setSummaryPeriod] = useState<SummaryPeriod>("month");

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const summary = await fetchBusinessSummary(controller.signal);
        setData(summary);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }

        console.error("[ResumoDoNegocioPage] failed to load summary", err);
        setError("Não foi possível carregar o resumo do negócio.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();

    return () => controller.abort();
  }, []);

  if (loading) {
    return (
      <div className="krBusinessSummaryPage">
        <div className="krBusinessSummaryPage__stateCard">
          <h2 className="krBusinessSummaryPage__stateTitle">Resumo do Negócio</h2>
          <p className="krBusinessSummaryPage__stateText">
            A carregar métricas do negócio...
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="krBusinessSummaryPage">
        <div className="krBusinessSummaryPage__stateCard krBusinessSummaryPage__stateCard--error">
          <h2 className="krBusinessSummaryPage__stateTitle">Resumo do Negócio</h2>
          <p className="krBusinessSummaryPage__stateText krBusinessSummaryPage__stateText--error">
            {error ?? "Ocorreu um erro inesperado."}
          </p>
        </div>
      </div>
    );
  }

  const activeTopPerformers = data.topPerformers[summaryPeriod];
  const isPositive = data.evolution[summaryPeriod].positive;

  const insights = [
    `A taxa de ocupação do ${getPeriodLabel(summaryPeriod)} está em ${data.occupancy[summaryPeriod]}%.`,
    `O horário de pico do ${getPeriodLabel(summaryPeriod)} está concentrado em ${data.peakHours[summaryPeriod]}.`,
    activeTopPerformers.length > 0
      ? `${activeTopPerformers[0].name} lidera a faturação no ${getPeriodLabel(
          summaryPeriod
        )} com ${formatMoney(activeTopPerformers[0].revenue)}€.`
      : `Ainda não existe um colaborador líder em faturação neste ${getPeriodLabel(summaryPeriod)}.`,
    `${isPositive ? "Subida" : "Queda"} de ${
      data.evolution[summaryPeriod].value
    }% ${data.evolution[summaryPeriod].periodLabel}.`,
  ];

  return (
    <div className="krBusinessSummaryPage">
      <div className="krBusinessSummaryPage__container">
        <div className="krBusinessSummaryPage__topbar">
          <div>
            <p className="krBusinessSummaryPage__eyebrow">Área Financeira</p>
            <h1 className="krBusinessSummaryPage__title">Resumo do Negócio</h1>
            <p className="krBusinessSummaryPage__subtitle">
              Visão rápida da ocupação, faturação, evolução e principais sinais
              operacionais do negócio.
            </p>
          </div>

          <div className="krBusinessSummaryPage__topbarActions">
            <button
              type="button"
              className={`krBusinessSummaryPage__periodButton ${
                summaryPeriod === "month"
                  ? "krBusinessSummaryPage__periodButton--active"
                  : ""
              }`}
              onClick={() => setSummaryPeriod("month")}
            >
              Mês
            </button>
            <button
              type="button"
              className={`krBusinessSummaryPage__periodButton ${
                summaryPeriod === "week"
                  ? "krBusinessSummaryPage__periodButton--active"
                  : ""
              }`}
              onClick={() => setSummaryPeriod("week")}
            >
              Semana
            </button>
          </div>
        </div>

        <div className="krSummaryPremiumMiniGrid">
          <article className="krSummaryPremiumMiniCard">
            <div className="krSummaryPremiumMiniCard__content">
              <span className="krSummaryPremiumMiniCard__eyebrow">
                Taxa de ocupação
              </span>
              <div className="krSummaryPremiumMiniCard__valueRow">
                <strong className="krSummaryPremiumMiniCard__value">
                  {data.occupancy[summaryPeriod]}%
                </strong>
              </div>
              <p className="krSummaryPremiumMiniCard__meta">
                Ocupação real do {getPeriodLabel(summaryPeriod)}.
              </p>
            </div>

            <div className="krSummaryPremiumMiniCard__visual">
              <SummaryGauge value={data.occupancy[summaryPeriod]} />
            </div>
          </article>

          <article className="krSummaryPremiumMiniCard">
            <div className="krSummaryPremiumMiniCard__content">
              <span className="krSummaryPremiumMiniCard__eyebrow">
                Faturação total
              </span>
              <div className="krSummaryPremiumMiniCard__valueRow">
                <strong className="krSummaryPremiumMiniCard__value">
                  {formatMoney(data.revenue[summaryPeriod])}€
                </strong>
              </div>
              <p className="krSummaryPremiumMiniCard__meta">
                Receita total do {getPeriodLabel(summaryPeriod)}.
              </p>
            </div>

            <div className="krSummaryPremiumMiniCard__visual">
              <SummaryMiniBars series={data.charts.revenueBars[summaryPeriod]} />
            </div>
          </article>

          <article className="krSummaryPremiumMiniCard">
            <div className="krSummaryPremiumMiniCard__content">
              <span className="krSummaryPremiumMiniCard__eyebrow">
                Faturação média
              </span>
              <div className="krSummaryPremiumMiniCard__valueRow">
                <strong className="krSummaryPremiumMiniCard__value">
                  {formatMoney(data.averageRevenue[summaryPeriod])}€
                </strong>
              </div>
              <p className="krSummaryPremiumMiniCard__meta">
                Média diária por {getPeriodLabel(summaryPeriod)}.
              </p>
            </div>

            <div className="krSummaryPremiumMiniCard__visual">
              <SummaryMiniLine
                series={data.charts.averageRevenueLine[summaryPeriod]}
                variant="soft"
              />
            </div>
          </article>

          <article
            className={`krSummaryPremiumMiniCard krSummaryPremiumMiniCard--accent ${
              isPositive ? "isPositive" : "isNegative"
            }`}
          >
            <div className="krSummaryPremiumMiniCard__content">
              <span className="krSummaryPremiumMiniCard__eyebrow">Evolução</span>
              <div className="krSummaryPremiumMiniCard__valueRow">
                <strong className="krSummaryPremiumMiniCard__value">
                  {isPositive ? "+" : "-"}
                  {data.evolution[summaryPeriod].value}%
                </strong>
              </div>
              <p className="krSummaryPremiumMiniCard__meta">
                {data.evolution[summaryPeriod].periodLabel}
              </p>
            </div>

            <div className="krSummaryPremiumMiniCard__visual">
              <SummaryMiniLine
                series={data.charts.evolutionLine[summaryPeriod]}
                variant={isPositive ? "positive" : "negative"}
              />
            </div>
          </article>
        </div>

        <div className="krBusinessSummaryPage__featureGrid">
          <section className="krSummaryPremiumCard krSummaryPremiumCard--peak">
            <div className="krSummaryPremiumCard__head">
              <div>
                <span className="krSummaryPremiumCard__eyebrow">
                  Atividade do período
                </span>
                <h2 className="krSummaryPremiumCard__title">Horários de pico</h2>
              </div>

              <span className="krSummaryPremiumPill">
                {getPeriodLabel(summaryPeriod)}
              </span>
            </div>

            <div className="krSummaryPremiumPeakLayout">
              <div className="krSummaryPremiumPeakMain">
                <div className="krSummaryPremiumPeak">
                  <div className="krSummaryPremiumPeak__main">
                    {data.peakHours[summaryPeriod]}
                  </div>
                  <p className="krSummaryPremiumPeak__sub">
                    Faixa horária com maior procura no{" "}
                    {getPeriodLabel(summaryPeriod)}.
                  </p>
                </div>

                <div className="krSummaryPremiumPeak__chart">
                  <SummaryMiniLine
                    series={data.charts.peakDemandLine[summaryPeriod]}
                    variant="soft"
                  />
                </div>
              </div>

              <div className="krSummaryPremiumPeakSide">
                <div className="krSummaryPremiumPeakSide__head">
                  <span className="krSummaryPremiumCard__eyebrow">
                    Colaboradores
                  </span>
                  <h3 className="krSummaryPremiumPeakSide__title">
                    Top 3 colaboradores com maior rendimento
                  </h3>
                </div>

                {activeTopPerformers.length > 0 ? (
                  <div className="krSummaryPremiumTopList krSummaryPremiumTopList--compact">
                    {activeTopPerformers.map((item, index) => (
                      <div
                        key={`${summaryPeriod}-${item.name}-${index}`}
                        className="krSummaryPremiumTopItem krSummaryPremiumTopItem--compact"
                      >
                        <div className="krSummaryPremiumTopItem__left">
                          <span className="krSummaryPremiumTopItem__rank">
                            {index + 1}º
                          </span>
                          <div className="krSummaryPremiumTopItem__identity">
                            <span className="krSummaryPremiumTopItem__name">
                              {item.name}
                            </span>
                            <span className="krSummaryPremiumTopItem__meta">
                              Maior faturação no {getPeriodLabel(summaryPeriod)}
                            </span>
                          </div>
                        </div>

                        <strong className="krSummaryPremiumTopItem__value">
                          {formatMoney(item.revenue)}€
                        </strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="krSummaryPremiumEmpty">
                    Sem faturação registada no {getPeriodLabel(summaryPeriod)}.
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="krSummaryPremiumCard krSummaryPremiumCard--insights">
            <div className="krSummaryPremiumCard__head">
              <div>
                <span className="krSummaryPremiumCard__eyebrow">
                  Insights automáticos
                </span>
                <h2 className="krSummaryPremiumCard__title">
                  Leitura automática do negócio
                </h2>
              </div>
            </div>

            <div className="krSummaryPremiumInsightsList">
              {insights.map((item) => (
                <div key={item} className="krSummaryPremiumInsightItem">
                  <span className="krSummaryPremiumInsightItem__dot" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}