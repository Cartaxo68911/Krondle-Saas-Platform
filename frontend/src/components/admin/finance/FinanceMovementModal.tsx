"use client";

import { useEffect, useMemo, useState } from "react";
import {
  FINANCE_MOVEMENT_CATEGORY_LABELS,
  FINANCE_MOVEMENT_RECURRING_FREQUENCY_LABELS,
  FINANCE_MOVEMENT_TYPE_LABELS,
  type CreateFinanceMovementInput,
  type FinanceMovementCategory,
  type FinanceMovementRecurringFrequency,
  type FinanceMovementType,
} from "@/features/finance/profitability.types";

type FinanceMovementModalProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: CreateFinanceMovementInput) => Promise<void> | void;
};

const INCOME_CATEGORIES: FinanceMovementCategory[] = [
  "manual_service_income",
  "product_sales",
  "partnership_income",
  "other_income",
];

const EXPENSE_CATEGORIES: FinanceMovementCategory[] = [
  "rent",
  "utilities",
  "materials",
  "salaries",
  "marketing",
  "software",
  "other_expense",
];

const RECURRING_FREQUENCIES: FinanceMovementRecurringFrequency[] = [
  "weekly",
  "monthly",
  "yearly",
];

function getTodayDateInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getDefaultCategory(type: FinanceMovementType): FinanceMovementCategory {
  return type === "income" ? "other_income" : "other_expense";
}

export default function FinanceMovementModal({
  open,
  onClose,
  onSubmit,
}: FinanceMovementModalProps) {
  const [type, setType] = useState<FinanceMovementType>("income");
  const [category, setCategory] = useState<FinanceMovementCategory>("other_income");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayDateInputValue());
  const [recurring, setRecurring] = useState(false);
  const [recurringFrequency, setRecurringFrequency] =
    useState<FinanceMovementRecurringFrequency>("monthly");
  const [recurringInterval, setRecurringInterval] = useState("1");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableCategories = useMemo(() => {
    return type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  }, [type]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setType("income");
    setCategory("other_income");
    setDescription("");
    setAmount("");
    setDate(getTodayDateInputValue());
    setRecurring(false);
    setRecurringFrequency("monthly");
    setRecurringInterval("1");
    setSubmitting(false);
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!availableCategories.includes(category)) {
      setCategory(getDefaultCategory(type));
    }
  }, [availableCategories, category, type]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const parsedAmount = Number(amount.replace(",", "."));
    const parsedRecurringInterval = Number(recurringInterval);

    if (!description.trim()) {
      setError("Tens de indicar uma descrição.");
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Tens de indicar um valor válido superior a zero.");
      return;
    }

    if (!date) {
      setError("Tens de indicar uma data.");
      return;
    }

    if (
      recurring &&
      (!Number.isInteger(parsedRecurringInterval) || parsedRecurringInterval <= 0)
    ) {
      setError("Tens de indicar um intervalo recorrente válido.");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      await onSubmit({
        type,
        category,
        description: description.trim(),
        amount: Math.round(parsedAmount * 100) / 100,
        date,
        recurring,
        recurring_frequency: recurring ? recurringFrequency : null,
        recurring_interval: recurring ? parsedRecurringInterval : null,
      });

      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível guardar o movimento.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function getRecurringSummary() {
    if (!recurring) {
      return null;
    }

    if (recurringFrequency === "weekly") {
      return recurringInterval === "1"
        ? "Repete todas as semanas."
        : `Repete de ${recurringInterval} em ${recurringInterval} semanas.`;
    }

    if (recurringFrequency === "monthly") {
      return recurringInterval === "1"
        ? "Repete todos os meses."
        : `Repete de ${recurringInterval} em ${recurringInterval} meses.`;
    }

    return recurringInterval === "1"
      ? "Repete todos os anos."
      : `Repete de ${recurringInterval} em ${recurringInterval} anos.`;
  }

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Adicionar movimento financeiro"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(2, 6, 23, 0.72)",
        backdropFilter: "blur(8px)",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 640,
          borderRadius: 28,
          border: "1px solid rgba(148, 163, 184, 0.16)",
          background: "rgba(15, 23, 42, 0.97)",
          boxShadow: "0 28px 90px rgba(2, 6, 23, 0.55)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "24px 24px 18px",
            borderBottom: "1px solid rgba(148, 163, 184, 0.12)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 26,
                fontWeight: 800,
                letterSpacing: "-0.03em",
                color: "#e5eef8",
              }}
            >
              Adicionar movimento
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#94a3b8",
                fontSize: 14,
                lineHeight: 1.5,
              }}
            >
              Regista manualmente um rendimento ou um gasto para enriquecer a
              leitura de rentabilidade.
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              border: "1px solid rgba(148, 163, 184, 0.16)",
              background: "rgba(15, 23, 42, 0.72)",
              color: "#cbd5e1",
              borderRadius: 14,
              width: 42,
              height: 42,
              fontSize: 18,
              fontWeight: 700,
              cursor: "pointer",
            }}
            aria-label="Fechar modal"
          >
            ×
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            padding: 24,
            display: "grid",
            gap: 20,
          }}
        >
          <div
            style={{
              display: "grid",
              gap: 10,
            }}
          >
            <div
              style={{
                color: "#cbd5e1",
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              Tipo de movimento
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
              }}
            >
              {(["income", "expense"] as FinanceMovementType[]).map((option) => {
                const active = option === type;

                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setType(option)}
                    style={{
                      borderRadius: 18,
                      border: active
                        ? option === "income"
                          ? "1px solid rgba(34, 197, 94, 0.35)"
                          : "1px solid rgba(239, 68, 68, 0.35)"
                        : "1px solid rgba(148, 163, 184, 0.14)",
                      background: active
                        ? option === "income"
                          ? "rgba(34, 197, 94, 0.16)"
                          : "rgba(239, 68, 68, 0.16)"
                        : "rgba(15, 23, 42, 0.7)",
                      color: "#e5eef8",
                      padding: "14px 16px",
                      fontSize: 15,
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {FINANCE_MOVEMENT_TYPE_LABELS[option]}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 14,
            }}
          >
            <label
              style={{
                display: "grid",
                gap: 8,
              }}
            >
              <span
                style={{
                  color: "#cbd5e1",
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                Categoria
              </span>

              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as FinanceMovementCategory)
                }
                style={{
                  borderRadius: 16,
                  border: "1px solid rgba(148, 163, 184, 0.16)",
                  background: "rgba(15, 23, 42, 0.72)",
                  color: "#e5eef8",
                  padding: "12px 14px",
                  fontSize: 14,
                  outline: "none",
                }}
              >
                {availableCategories.map((item) => (
                  <option key={item} value={item}>
                    {FINANCE_MOVEMENT_CATEGORY_LABELS[item]}
                  </option>
                ))}
              </select>
            </label>

            <label
              style={{
                display: "grid",
                gap: 8,
              }}
            >
              <span
                style={{
                  color: "#cbd5e1",
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                Valor
              </span>

              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                style={{
                  borderRadius: 16,
                  border: "1px solid rgba(148, 163, 184, 0.16)",
                  background: "rgba(15, 23, 42, 0.72)",
                  color: "#e5eef8",
                  padding: "12px 14px",
                  fontSize: 14,
                  outline: "none",
                }}
              />
            </label>
          </div>

          <label
            style={{
              display: "grid",
              gap: 8,
            }}
          >
            <span
              style={{
                color: "#cbd5e1",
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              Descrição
            </span>

            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                type === "income"
                  ? "Ex.: Venda extra de produtos, parceria local"
                  : "Ex.: Compra de materiais"
              }
              style={{
                borderRadius: 16,
                border: "1px solid rgba(148, 163, 184, 0.16)",
                background: "rgba(15, 23, 42, 0.72)",
                color: "#e5eef8",
                padding: "12px 14px",
                fontSize: 14,
                outline: "none",
              }}
            />
          </label>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              gap: 14,
              alignItems: "end",
            }}
          >
            <label
              style={{
                display: "grid",
                gap: 8,
              }}
            >
              <span
                style={{
                  color: "#cbd5e1",
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                Data
              </span>

              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{
                  borderRadius: 16,
                  border: "1px solid rgba(148, 163, 184, 0.16)",
                  background: "rgba(15, 23, 42, 0.72)",
                  color: "#e5eef8",
                  padding: "12px 14px",
                  fontSize: 14,
                  outline: "none",
                }}
              />
            </label>

            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                color: "#cbd5e1",
                fontSize: 14,
                fontWeight: 700,
                paddingBottom: 12,
              }}
            >
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                style={{
                  width: 16,
                  height: 16,
                  accentColor: "#2563eb",
                  cursor: "pointer",
                }}
              />
              Recorrente
            </label>
          </div>

          {recurring ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 14,
              }}
            >
              <label
                style={{
                  display: "grid",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    color: "#cbd5e1",
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  Frequência
                </span>

                <select
                  value={recurringFrequency}
                  onChange={(e) =>
                    setRecurringFrequency(
                      e.target.value as FinanceMovementRecurringFrequency,
                    )
                  }
                  style={{
                    borderRadius: 16,
                    border: "1px solid rgba(148, 163, 184, 0.16)",
                    background: "rgba(15, 23, 42, 0.72)",
                    color: "#e5eef8",
                    padding: "12px 14px",
                    fontSize: 14,
                    outline: "none",
                  }}
                >
                  {RECURRING_FREQUENCIES.map((item) => (
                    <option key={item} value={item}>
                      {FINANCE_MOVEMENT_RECURRING_FREQUENCY_LABELS[item]}
                    </option>
                  ))}
                </select>
              </label>

              <label
                style={{
                  display: "grid",
                  gap: 8,
                }}
              >
                <span
                  style={{
                    color: "#cbd5e1",
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  Intervalo
                </span>

                <input
                  type="number"
                  min="1"
                  step="1"
                  value={recurringInterval}
                  onChange={(e) => setRecurringInterval(e.target.value)}
                  placeholder="1"
                  style={{
                    borderRadius: 16,
                    border: "1px solid rgba(148, 163, 184, 0.16)",
                    background: "rgba(15, 23, 42, 0.72)",
                    color: "#e5eef8",
                    padding: "12px 14px",
                    fontSize: 14,
                    outline: "none",
                  }}
                />
              </label>

              <div
                style={{
                  gridColumn: "1 / -1",
                  borderRadius: 16,
                  border: "1px solid rgba(59, 130, 246, 0.18)",
                  background: "rgba(30, 64, 175, 0.12)",
                  color: "#bfdbfe",
                  padding: "12px 14px",
                  fontSize: 14,
                }}
              >
                {getRecurringSummary()}
              </div>
            </div>
          ) : null}

          {error ? (
            <div
              style={{
                borderRadius: 16,
                border: "1px solid rgba(239, 68, 68, 0.25)",
                background: "rgba(127, 29, 29, 0.18)",
                color: "#fecaca",
                padding: "12px 14px",
                fontSize: 14,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {error}
            </div>
          ) : null}

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 12,
              flexWrap: "wrap",
              paddingTop: 4,
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                borderRadius: 16,
                border: "1px solid rgba(148, 163, 184, 0.16)",
                background: "rgba(15, 23, 42, 0.72)",
                color: "#cbd5e1",
                padding: "12px 16px",
                fontSize: 14,
                fontWeight: 700,
                cursor: submitting ? "not-allowed" : "pointer",
                opacity: submitting ? 0.65 : 1,
              }}
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={submitting}
              style={{
                borderRadius: 16,
                border:
                  type === "income"
                    ? "1px solid rgba(34, 197, 94, 0.35)"
                    : "1px solid rgba(239, 68, 68, 0.35)",
                background:
                  type === "income"
                    ? "rgba(34, 197, 94, 0.16)"
                    : "rgba(239, 68, 68, 0.16)",
                color: "#e5eef8",
                padding: "12px 16px",
                fontSize: 14,
                fontWeight: 800,
                cursor: submitting ? "not-allowed" : "pointer",
                opacity: submitting ? 0.65 : 1,
              }}
            >
              {submitting ? "A guardar..." : "Guardar movimento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}