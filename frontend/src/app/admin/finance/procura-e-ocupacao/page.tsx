"use client";

import { useEffect, useMemo, useState } from "react";
import OccupancyHeatmap from "@/components/admin/finance/OccupancyHeatmap";
import {
  fetchDemandOccupancy,
  type DemandOccupancyDTO,
  type DemandRecommendationPriority,
} from "@/features/finance/demand-occupancy.api";
import "./demand.css";

function startOfWeek(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  const day = next.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  next.setDate(next.getDate() + diff);
  return next;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function formatDateLabel(value: string) {
  const date = new Date(value);
  return date.toLocaleDateString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatMinutesAsHours(minutes: number) {
  const hours = minutes / 60;
  return `${hours.toFixed(1)}h`;
}

function getCardToneClass(
  tone?: "default" | "positive" | "negative" | "warning"
) {
  if (tone === "positive") return "krDemandMetricCard--positive";
  if (tone === "negative") return "krDemandMetricCard--negative";
  if (tone === "warning") return "krDemandMetricCard--warning";
  return "";
}

function getInsightToneClass(tone: "positive" | "warning" | "neutral") {
  if (tone === "positive") return "krDemandInsightCard--positive";
  if (tone === "warning") return "krDemandInsightCard--warning";
  return "krDemandInsightCard--neutral";
}

function getComparisonToneClass(current: number, previous: number) {
  if (current > previous) return "krDemandComparisonCard--positive";
  if (current < previous) return "krDemandComparisonCard--warning";
  return "";
}

function getRecommendationPriorityLabel(priority: DemandRecommendationPriority) {
  if (priority === "high") return "Alta prioridade";
  if (priority === "medium") return "Prioridade média";
  return "Baixa prioridade";
}

function getRecommendationPriorityClass(priority: DemandRecommendationPriority) {
  if (priority === "high") return "krDemandRecommendationCard--high";
  if (priority === "medium") return "krDemandRecommendationCard--medium";
  return "krDemandRecommendationCard--low";
}

export default function DemandPage() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [data, setData] = useState<DemandOccupancyDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const currentWeekStart = useMemo(() => startOfWeek(new Date()), []);
  const isCurrentWeek = weekStart.getTime() === currentWeekStart.getTime();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const response = await fetchDemandOccupancy(weekStart);

        if (!cancelled) {
          setData(response);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError("Não foi possível carregar a procura da agenda.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [weekStart]);

  const weekdayRanking = useMemo(() => {
    return [...(data?.weekdayDemand ?? [])]
      .filter((item) => item.bookings > 0)
      .sort((a, b) => b.bookings - a.bookings);
  }, [data]);

  const hourlyRanking = useMemo(() => {
    return [...(data?.hourlyDemand ?? [])]
      .filter((item) => item.bookings > 0)
      .sort((a, b) => b.bookings - a.bookings);
  }, [data]);

  const maxWeekdayBookings = Math.max(
    ...weekdayRanking.map((item) => item.bookings),
    0
  );
  const maxHourlyBookings = Math.max(
    ...hourlyRanking.map((item) => item.bookings),
    0
  );

  return (
    <div className="krDemandPage">
      <div className="krDemandPage__container">
        <section className="krDemandHero">
          <div className="krDemandHero__content">
            <p className="krDemandPage__eyebrow">Business Analytics</p>
            <h1 className="krDemandPage__title">Procura e Ocupação</h1>
            <p className="krDemandPage__subtitle">
              Percebe onde a agenda ganha tração, onde está fraca e como a
              procura se distribui ao longo da semana por horário, staff e
              serviço.
            </p>

            <div className="krDemandHero__meta">
              <span>
                Período analisado:{" "}
                <strong>{formatDateLabel(weekStart.toISOString())}</strong> até{" "}
                <strong>{formatDateLabel(weekEnd.toISOString())}</strong>
              </span>
            </div>
          </div>

          <div className="krDemandHero__actions">
            <div
              className="krDemandWeekSwitcher"
              role="tablist"
              aria-label="Navegação semanal"
            >
              <button
                className="krDemandWeekSwitcher__item"
                type="button"
                onClick={() => setWeekStart((prev) => addDays(prev, -7))}
              >
                Semana anterior
              </button>

              <button
                className={`krDemandWeekSwitcher__item ${
                  isCurrentWeek ? "krDemandWeekSwitcher__item--active" : ""
                }`}
                type="button"
                onClick={() => setWeekStart(currentWeekStart)}
                aria-pressed={isCurrentWeek}
              >
                Semana atual
              </button>

              <button
                className="krDemandWeekSwitcher__item"
                type="button"
                onClick={() => setWeekStart((prev) => addDays(prev, 7))}
              >
                Semana seguinte
              </button>
            </div>
          </div>
        </section>

        {loading ? (
          <div className="krDemandPage__stateCard">
            <h2 className="krDemandPage__stateTitle">Procura e Ocupação</h2>
            <p className="krDemandPage__stateText">A carregar dados...</p>
          </div>
        ) : error ? (
          <div className="krDemandPage__stateCard krDemandPage__stateCard--error">
            <h2 className="krDemandPage__stateTitle">Procura e Ocupação</h2>
            <p className="krDemandPage__stateText krDemandPage__stateText--error">
              {error}
            </p>
          </div>
        ) : !data ? (
          <div className="krDemandPage__stateCard">
            <h2 className="krDemandPage__stateTitle">Procura e Ocupação</h2>
            <p className="krDemandPage__stateText">Sem dados para apresentar.</p>
          </div>
        ) : (
          <>
            <section className="krDemandMetrics">
              {data.summaryCards.map((card) => (
                <article
                  key={card.title}
                  className={`krDemandMetricCard ${getCardToneClass(card.tone)}`}
                >
                  <span className="krDemandMetricCard__title">{card.title}</span>
                  <strong className="krDemandMetricCard__value">
                    {card.value}
                  </strong>
                  <p className="krDemandMetricCard__helper">{card.helper}</p>
                </article>
              ))}
            </section>

            {data.recommendations.length > 0 ? (
              <section className="krDemandPanel krDemandPanel--recommendations">
                <div className="krDemandPanel__header">
                  <div>
                    <p className="krDemandPanel__label">Recomendações</p>
                    <h3>Próximas ações</h3>
                    <p>
                      O que deves atacar primeiro para melhorar a distribuição da
                      procura.
                    </p>
                  </div>
                </div>

                <div className="krDemandRecommendations">
                  {data.recommendations.map((item) => (
                    <article
                      key={item.id}
                      className={`krDemandRecommendationCard ${getRecommendationPriorityClass(
                        item.priority
                      )}`}
                    >
                      <div className="krDemandRecommendationCard__top">
                        <strong>{item.title}</strong>
                        <span className="krDemandRecommendationCard__badge">
                          {getRecommendationPriorityLabel(item.priority)}
                        </span>
                      </div>
                      <p>{item.description}</p>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="krDemandMainGrid">
              <div className="krDemandMainGrid__left">
                <article className="krDemandPanel krDemandPanel--heatmap">
                  <div className="krDemandPanel__header">
                    <div>
                      <p className="krDemandPanel__label">Heatmap</p>
                      <h3>Mapa de procura semanal</h3>
                      <p>
                        Blocos horários onde a agenda realmente concentra
                        marcações.
                      </p>
                    </div>
                  </div>

                  <OccupancyHeatmap cells={data.heatmap} />
                </article>

                {data.insights.length > 0 ? (
                  <article className="krDemandPanel krDemandPanel--insights">
                    <div className="krDemandPanel__header">
                      <div>
                        <p className="krDemandPanel__label">Leitura automática</p>
                        <h3>Insights críticos</h3>
                        <p>
                          Interpretação automática da distribuição da procura.
                        </p>
                      </div>
                    </div>

                    <div className="krDemandInsights">
                      {data.insights.map((insight) => (
                        <article
                          key={insight.id}
                          className={`krDemandInsightCard ${getInsightToneClass(
                            insight.tone
                          )}`}
                        >
                          <strong>{insight.title}</strong>
                          <p>{insight.description}</p>
                        </article>
                      ))}
                    </div>
                  </article>
                ) : null}

                <section className="krDemandBottomGrid">
                  {weekdayRanking.length > 0 ? (
                    <article className="krDemandPanel">
                      <div className="krDemandPanel__header">
                        <div>
                          <p className="krDemandPanel__label">Distribuição</p>
                          <h3>Procura por dia</h3>
                          <p>Distribuição da semana por dia útil.</p>
                        </div>
                      </div>

                      <div className="krDemandBars">
                        {weekdayRanking.map((item) => {
                          const width =
                            maxWeekdayBookings > 0
                              ? (item.bookings / maxWeekdayBookings) * 100
                              : 0;

                          return (
                            <div
                              key={item.weekdayIndex}
                              className="krDemandBarItem"
                            >
                              <div className="krDemandBarItem__top">
                                <strong>{item.weekdayLabel}</strong>
                                <span>{item.bookings} marcações</span>
                              </div>
                              <div className="krDemandBarItem__track">
                                <div
                                  className="krDemandBarItem__fill"
                                  style={{ width: `${width}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  ) : null}

                  {hourlyRanking.length > 0 ? (
                    <article className="krDemandPanel">
                      <div className="krDemandPanel__header">
                        <div>
                          <p className="krDemandPanel__label">Distribuição</p>
                          <h3>Procura por hora</h3>
                          <p>Blocos horários que puxam mais a agenda.</p>
                        </div>
                      </div>

                      <div className="krDemandBars">
                        {hourlyRanking.map((item) => {
                          const width =
                            maxHourlyBookings > 0
                              ? (item.bookings / maxHourlyBookings) * 100
                              : 0;

                          return (
                            <div key={item.hour} className="krDemandBarItem">
                              <div className="krDemandBarItem__top">
                                <strong>{item.label}</strong>
                                <span>{item.bookings} marcações</span>
                              </div>
                              <div className="krDemandBarItem__track">
                                <div
                                  className="krDemandBarItem__fill"
                                  style={{ width: `${width}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  ) : null}
                </section>
              </div>

              <aside className="krDemandMainGrid__right">
                <article className="krDemandPanel">
                  <div className="krDemandPanel__header">
                    <div>
                      <p className="krDemandPanel__label">Comparação</p>
                      <h3>Semana atual vs anterior</h3>
                      <p>Leitura curta da evolução recente.</p>
                    </div>
                  </div>

                  <div className="krDemandComparisonStack">
                    <div
                      className={`krDemandComparisonCard ${getComparisonToneClass(
                        data.comparison.currentBookings,
                        data.comparison.previousBookings
                      )}`}
                    >
                      <span>Marcações</span>
                      <strong>
                        {data.comparison.currentBookings} /{" "}
                        {data.comparison.previousBookings}
                      </strong>
                    </div>

                    <div
                      className={`krDemandComparisonCard ${getComparisonToneClass(
                        data.comparison.currentOccupiedMinutes,
                        data.comparison.previousOccupiedMinutes
                      )}`}
                    >
                      <span>Horas marcadas</span>
                      <strong>
                        {formatMinutesAsHours(
                          data.comparison.currentOccupiedMinutes
                        )}{" "}
                        /{" "}
                        {formatMinutesAsHours(
                          data.comparison.previousOccupiedMinutes
                        )}
                      </strong>
                    </div>

                    <div className="krDemandComparisonCard">
                      <span>Melhor dia</span>
                      <strong>
                        {data.comparison.currentPeakDayLabel} /{" "}
                        {data.comparison.previousPeakDayLabel}
                      </strong>
                    </div>

                    <div className="krDemandComparisonCard">
                      <span>Melhor hora</span>
                      <strong>
                        {data.comparison.currentPeakHourLabel} /{" "}
                        {data.comparison.previousPeakHourLabel}
                      </strong>
                    </div>
                  </div>
                </article>

                {data.topStaff.length > 0 ? (
                  <article className="krDemandPanel">
                    <div className="krDemandPanel__header">
                      <div>
                        <p className="krDemandPanel__label">Staff</p>
                        <h3>Colaboradores com mais procura</h3>
                        <p>Quem está a puxar a agenda nesta semana.</p>
                      </div>
                    </div>

                    <div className="krDemandEntityList">
                      {data.topStaff.map((item) => (
                        <div key={item.id} className="krDemandEntityItem">
                          <div>
                            <strong>{item.label}</strong>
                            <p>{item.bookings} marcações</p>
                          </div>
                          <span>{item.share}%</span>
                        </div>
                      ))}
                    </div>
                  </article>
                ) : null}

                {data.topServices.length > 0 ? (
                  <article className="krDemandPanel">
                    <div className="krDemandPanel__header">
                      <div>
                        <p className="krDemandPanel__label">Serviços</p>
                        <h3>Serviços com mais procura</h3>
                        <p>Que serviços estão a dominar a agenda.</p>
                      </div>
                    </div>

                    <div className="krDemandEntityList">
                      {data.topServices.map((item) => (
                        <div key={item.id} className="krDemandEntityItem">
                          <div>
                            <strong>{item.label}</strong>
                            <p>{item.bookings} marcações</p>
                          </div>
                          <span>{item.share}%</span>
                        </div>
                      ))}
                    </div>
                  </article>
                ) : null}

                {data.peakSlots.length > 0 ? (
                  <article className="krDemandPanel">
                    <div className="krDemandPanel__header">
                      <div>
                        <p className="krDemandPanel__label">Janelas</p>
                        <h3>Janelas mais fortes</h3>
                        <p>Blocos com melhor concentração.</p>
                      </div>
                    </div>

                    <div className="krDemandSlotList">
                      {data.peakSlots.map((slot) => (
                        <div
                          key={`${slot.weekdayIndex}-${slot.hour}`}
                          className="krDemandSlotItem krDemandSlotItem--peak"
                        >
                          <div>
                            <strong>
                              {slot.weekdayLabel} · {slot.hourLabel}
                            </strong>
                            <p>{slot.bookings} marcações</p>
                          </div>
                          <span>
                            {formatMinutesAsHours(slot.occupiedMinutes)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </article>
                ) : null}

                {data.deadSlots.length > 0 ? (
                  <article className="krDemandPanel">
                    <div className="krDemandPanel__header">
                      <div>
                        <p className="krDemandPanel__label">Janelas</p>
                        <h3>Horários mortos</h3>
                        <p>Blocos mais fracos da semana.</p>
                      </div>
                    </div>

                    <div className="krDemandSlotList">
                      {data.deadSlots.map((slot) => (
                        <div
                          key={`${slot.weekdayIndex}-${slot.hour}`}
                          className="krDemandSlotItem krDemandSlotItem--dead"
                        >
                          <div>
                            <strong>
                              {slot.weekdayLabel} · {slot.hourLabel}
                            </strong>
                            <p>{slot.bookings} marcações</p>
                          </div>
                          <span>
                            {formatMinutesAsHours(slot.occupiedMinutes)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </article>
                ) : null}
              </aside>
            </section>
          </>
        )}
      </div>
    </div>
  );
}