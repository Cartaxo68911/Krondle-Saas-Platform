import {
  FINANCE_MOVEMENT_CATEGORY_LABELS,
  PROFITABILITY_INCOME_CATEGORY_LABELS,
  type FinanceMovementDTO,
  type ProfitabilityDTO,
  type ProfitabilityIncomeCategoryItemDTO,
  type ProfitabilityStaffItemDTO,
} from "./profitability.types";

/* =========================================================
   EXPENSES
========================================================= */

export function calculateExpenses(
  movements: FinanceMovementDTO[],
  revenueTotal: number,
) {
  const expenseMovements = movements.filter((movement) => movement.type === "expense");

  const total = expenseMovements.reduce((sum, movement) => sum + movement.amount, 0);

  const fixed = expenseMovements
    .filter((movement) =>
      ["rent", "utilities", "software", "salaries"].includes(movement.category),
    )
    .reduce((sum, movement) => sum + movement.amount, 0);

  const variable = total - fixed;
  const ratioVsRevenue = revenueTotal > 0 ? (total / revenueTotal) * 100 : 100;

  const categoriesMap = new Map<string, { amount: number; count: number }>();

  for (const movement of expenseMovements) {
    const current = categoriesMap.get(movement.category) ?? {
      amount: 0,
      count: 0,
    };

    current.amount += movement.amount;
    current.count += 1;

    categoriesMap.set(movement.category, current);
  }

  const categories = Array.from(categoriesMap.entries())
    .map(([category, value]) => ({
      category: category as FinanceMovementDTO["category"],
      label:
        FINANCE_MOVEMENT_CATEGORY_LABELS[
          category as keyof typeof FINANCE_MOVEMENT_CATEGORY_LABELS
        ] ?? category,
      amount: value.amount,
      sharePercent: total > 0 ? (value.amount / total) * 100 : 0,
      movementCount: value.count,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    total,
    fixed,
    variable,
    ratioVsRevenue,
    categories,
  };
}

/* =========================================================
   REVENUE BREAKDOWN
========================================================= */

export function calculateRevenueBreakdown(
  base: ProfitabilityDTO["revenue"],
  movements: FinanceMovementDTO[],
) {
  const appointmentRevenue = base.appointmentRevenue ?? 0;
  const incomeMovements = movements.filter((movement) => movement.type === "income");

  const additionalIncome = incomeMovements.reduce(
    (sum, movement) => sum + movement.amount,
    0,
  );

  const totalRevenue = appointmentRevenue + additionalIncome;
  const categoryMap = new Map<string, { amount: number; count: number }>();

  if (appointmentRevenue > 0 || base.totalBookings > 0) {
    categoryMap.set("appointments", {
      amount: appointmentRevenue,
      count: base.totalBookings,
    });
  }

  for (const movement of incomeMovements) {
    const current = categoryMap.get(movement.category) ?? {
      amount: 0,
      count: 0,
    };

    current.amount += movement.amount;
    current.count += 1;

    categoryMap.set(movement.category, current);
  }

  const categories: ProfitabilityIncomeCategoryItemDTO[] = Array.from(
    categoryMap.entries(),
  )
    .map(([category, value]) => ({
      category: category as ProfitabilityIncomeCategoryItemDTO["category"],
      label:
        PROFITABILITY_INCOME_CATEGORY_LABELS[
          category as keyof typeof PROFITABILITY_INCOME_CATEGORY_LABELS
        ] ?? category,
      amount: value.amount,
      sharePercent: totalRevenue > 0 ? (value.amount / totalRevenue) * 100 : 0,
      movementCount: value.count,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    appointmentRevenue,
    additionalIncome,
    categories,
  };
}

/* =========================================================
   NET RESULT
========================================================= */

export function calculateNetResult(
  revenueTotal: number,
  expensesTotal: number,
) {
  const amount = revenueTotal - expensesTotal;
  const marginRate = revenueTotal > 0 ? (amount / revenueTotal) * 100 : 0;

  return {
    amount,
    marginRate,
  };
}

/* =========================================================
   SCORE + DRIVERS
========================================================= */

export function buildProfitabilityScore({
  revenueTotal,
  previousRevenueTotal,
  losses,
  expenses,
  netResult,
}: {
  revenueTotal: number;
  previousRevenueTotal: number;
  losses: ProfitabilityDTO["losses"];
  expenses: ReturnType<typeof calculateExpenses>;
  netResult: ReturnType<typeof calculateNetResult>;
}) {
  let score = 100;

  const drivers: Array<{
    label: string;
    tone: "positive" | "negative" | "neutral";
  }> = [];

  if (netResult.marginRate < 10) {
    score -= 25;
    drivers.push({
      label: "Margem líquida pressionada",
      tone: "negative",
    });
  } else {
    drivers.push({
      label: "Margem líquida saudável",
      tone: "positive",
    });
  }

  if (expenses.ratioVsRevenue > 70) {
    score -= 25;
    drivers.push({
      label: "Peso dos gastos demasiado elevado",
      tone: "negative",
    });
  } else {
    drivers.push({
      label: "Peso dos gastos controlado",
      tone: "positive",
    });
  }

  if (losses.totalLostAmount > 0) {
    score -= 20;
    drivers.push({
      label: "Perdas registadas no período",
      tone: "negative",
    });
  } else {
    drivers.push({
      label: "Sem perdas registadas no período",
      tone: "positive",
    });
  }

  const delta =
    previousRevenueTotal > 0
      ? ((revenueTotal - previousRevenueTotal) / previousRevenueTotal) * 100
      : 0;

  if (delta > 0) {
    score += 10;
  } else if (delta < 0) {
    score -= 10;
  } else {
    drivers.push({
      label: "Faturação estável face ao período anterior",
      tone: "neutral",
    });
  }

  score = Math.max(0, Math.min(100, score));

  let status: "healthy" | "warning" | "critical" = "healthy";

  if (score < 40) {
    status = "critical";
  } else if (score < 70) {
    status = "warning";
  }

  return {
    value: Math.round(score),
    status,
    delta,
    drivers: drivers.slice(0, 3),
  };
}

/* =========================================================
   ISSUES
========================================================= */

type BuildProfitabilityIssuesInput = {
  revenueTotal: number;
  previousRevenueTotal: number;
  losses: ProfitabilityDTO["losses"];
  expenses: ReturnType<typeof calculateExpenses>;
  netResult: ReturnType<typeof calculateNetResult>;
  staff: ProfitabilityStaffItemDTO[];
};

export function buildProfitabilityIssues({
  revenueTotal,
  previousRevenueTotal,
  losses,
  expenses,
  netResult,
  staff,
}: BuildProfitabilityIssuesInput): ProfitabilityDTO["issues"] {
  const issues: ProfitabilityDTO["issues"] = [];

  if (netResult.marginRate < 0) {
    issues.push({
      id: "negative-margin",
      title: "Negócio a operar com prejuízo",
      description: "Os gastos estão a ultrapassar a faturação.",
      impactAmount: Math.abs(netResult.amount),
      severity: "high",
    });
  }

  if (expenses.ratioVsRevenue > 80) {
    issues.push({
      id: "high-expenses",
      title: "Peso dos gastos demasiado elevado",
      description: "Os gastos estão a consumir grande parte da faturação.",
      impactAmount: expenses.total * 0.2,
      severity: "medium",
    });
  }

  if (losses.totalLostAmount > 0) {
    issues.push({
      id: "avoidable-losses",
      title: "Existem perdas evitáveis no período",
      description:
        "Os cancelamentos e no-shows estão a retirar faturação potencial ao negócio.",
      impactAmount: losses.totalLostAmount,
      severity: losses.lossRate >= 15 ? "high" : "medium",
    });
  }

  if (previousRevenueTotal > 0 && revenueTotal < previousRevenueTotal) {
    issues.push({
      id: "revenue-down-vs-previous",
      title: "Quebra de faturação face ao período anterior",
      description:
        "A faturação total do período atual está abaixo da do período anterior.",
      impactAmount: previousRevenueTotal - revenueTotal,
      severity: "medium",
    });
  }

  if (staff.length > 0) {
    const topStaff = staff[0];
    const topShare = topStaff?.revenueShare ?? 0;

    if (topShare >= 60) {
      issues.push({
        id: "staff-revenue-concentration",
        title: "Receita demasiado concentrada num colaborador",
        description:
          "Grande parte da faturação está dependente de um único colaborador.",
        impactAmount: topStaff.revenue,
        severity: "low",
      });
    }
  }

  return issues.slice(0, 4);
}

/* =========================================================
   RECOMMENDATIONS
========================================================= */

type BuildProfitabilityRecommendationsInput = {
  revenueTotal: number;
  previousRevenueTotal: number;
  losses: ProfitabilityDTO["losses"];
  expenses: ReturnType<typeof calculateExpenses>;
  netResult: ReturnType<typeof calculateNetResult>;
  staff: ProfitabilityStaffItemDTO[];
};

export function buildProfitabilityRecommendations({
  revenueTotal,
  previousRevenueTotal,
  losses,
  expenses,
  netResult,
  staff,
}: BuildProfitabilityRecommendationsInput): ProfitabilityDTO["recommendations"] {
  const recommendations: ProfitabilityDTO["recommendations"] = [];

  if (netResult.marginRate < 20) {
    recommendations.push({
      id: "increase-margin",
      title: "Aumentar margem operacional",
      description:
        "Rever preços ou reduzir custos variáveis para melhorar rentabilidade.",
      estimatedImpactAmount: expenses.total * 0.15,
    });
  }

  if (expenses.ratioVsRevenue > 70) {
    recommendations.push({
      id: "reduce-expenses",
      title: "Reduzir peso dos gastos",
      description:
        "Otimizar custos fixos como renda, software ou utilidades.",
      estimatedImpactAmount: expenses.total * 0.2,
    });
  }

  if (losses.totalLostAmount > 0) {
    recommendations.push({
      id: "reduce-losses",
      title: "Atuar sobre cancelamentos e no-shows",
      description:
        "Implementar lembretes, confirmações e políticas de remarcação para recuperar faturação perdida.",
      estimatedImpactAmount: losses.totalLostAmount * 0.5,
    });
  }

  if (previousRevenueTotal > 0 && revenueTotal < previousRevenueTotal) {
    recommendations.push({
      id: "recover-revenue-trend",
      title: "Recuperar a tendência de faturação",
      description:
        "Analisar dias fracos, reforçar ações comerciais e acompanhar a evolução por período.",
      estimatedImpactAmount: previousRevenueTotal - revenueTotal,
    });
  }

  if (staff.length > 1) {
    const topStaff = staff[0];
    const bottomStaff = staff[staff.length - 1];

    if (
      topStaff &&
      bottomStaff &&
      topStaff.revenue > 0 &&
      bottomStaff.revenue < topStaff.revenue * 0.5
    ) {
      recommendations.push({
        id: "rebalance-staff-performance",
        title: "Equilibrar a performance entre colaboradores",
        description:
          "Replicar boas práticas dos colaboradores com melhor receita e reforçar ocupação dos restantes.",
        estimatedImpactAmount: (topStaff.revenue - bottomStaff.revenue) * 0.25,
      });
    }
  }

  return recommendations.slice(0, 4);
}