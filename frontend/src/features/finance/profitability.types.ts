export type ProfitabilityPeriod = "day" | "week" | "month";

export type FinanceMovementType = "income" | "expense";

export type FinanceMovementRecurringFrequency = "weekly" | "monthly" | "yearly";

export type FinanceMovementCategory =
  | "manual_service_income"
  | "product_sales"
  | "partnership_income"
  | "other_income"
  | "rent"
  | "utilities"
  | "materials"
  | "salaries"
  | "marketing"
  | "software"
  | "other_expense";

export type FinanceMovementDTO = {
  id: string;
  type: FinanceMovementType;
  category: FinanceMovementCategory;
  description: string;
  amount: number;
  date: string;
  recurring: boolean;
  recurring_frequency?: FinanceMovementRecurringFrequency | null;
  recurring_interval?: number | null;
};

export type CreateFinanceMovementInput = {
  type: FinanceMovementType;
  category: FinanceMovementCategory;
  description: string;
  amount: number;
  date: string;
  recurring?: boolean;
  recurring_frequency?: FinanceMovementRecurringFrequency | null;
  recurring_interval?: number | null;
};

export type ProfitabilityScoreDriverTone = "positive" | "negative" | "neutral";

export type ProfitabilityScoreDriverDTO = {
  label: string;
  tone: ProfitabilityScoreDriverTone;
};

export type ProfitabilityScoreStatus = "healthy" | "warning" | "critical";

export type ProfitabilityScoreDTO = {
  value: number;
  status: ProfitabilityScoreStatus;
  delta: number;
  drivers: ProfitabilityScoreDriverDTO[];
};

export type ProfitabilityLossesDTO = {
  cancelledCount: number;
  noShowCount: number;
  cancelledAmount: number;
  noShowAmount: number;
  totalLostAmount: number;
  lossRate: number;
};

export type ProfitabilityExpenseCategoryItemDTO = {
  category: FinanceMovementCategory;
  label: string;
  amount: number;
  sharePercent: number;
  movementCount: number;
};

export type ProfitabilityIncomeCategoryKey =
  | "appointments"
  | "manual_service_income"
  | "product_sales"
  | "partnership_income"
  | "other_income";

export type ProfitabilityIncomeCategoryItemDTO = {
  category: ProfitabilityIncomeCategoryKey;
  label: string;
  amount: number;
  sharePercent: number;
  movementCount: number;
};

export type ProfitabilityExpensesDTO = {
  total: number;
  fixed: number;
  variable: number;
  ratioVsRevenue: number;
  categories: ProfitabilityExpenseCategoryItemDTO[];
};

export type ProfitabilityNetResultDTO = {
  amount: number;
  marginRate: number;
};

export type ProfitabilityRevenueDTO = {
  total: number;
  average: number;
  previousTotal: number;
  delta: number;
  averageTicket: number;
  totalBookings: number;
  appointmentRevenue: number;
  additionalIncome: number;
  categories: ProfitabilityIncomeCategoryItemDTO[];
};

export type ProfitabilityStaffItemDTO = {
  staffId: string;
  staffName: string;
  revenue: number;
  bookings: number;
  averageTicket: number;
  revenueShare: number;
};

export type ProfitabilityIssueSeverity = "low" | "medium" | "high";

export type ProfitabilityIssueDTO = {
  id: string;
  title: string;
  description: string;
  severity: ProfitabilityIssueSeverity;
  impactAmount: number;
};

export type ProfitabilityRecommendationDTO = {
  id: string;
  title: string;
  description: string;
  estimatedImpactAmount: number;
};

/* =========================================================
   TRENDS / EVOLUTION
========================================================= */

export type ProfitabilityTrendMetricKey =
  | "total_revenue"
  | "appointment_revenue"
  | "additional_income"
  | "expenses_total"
  | "net_result";

export type ProfitabilityTrendBucketDTO = {
  key: string;
  label: string;
  totalRevenue: number | null;
  appointmentRevenue: number | null;
  additionalIncome: number | null;
  expensesTotal: number | null;
  netResult: number | null;
  isToday?: boolean;
};

export type ProfitabilityTrendSeriesPointDTO = {
  key: string;
  label: string;
  value: number | null;
};

export type ProfitabilityTrendSeriesDTO = {
  metric: ProfitabilityTrendMetricKey;
  label: string;
  points: ProfitabilityTrendSeriesPointDTO[];
};

export type ProfitabilityTrendsDTO = {
  buckets: ProfitabilityTrendBucketDTO[];
  previousPeriod?: {
    buckets: ProfitabilityTrendBucketDTO[];
  };
  availableMetrics: ProfitabilityTrendMetricKey[];
};

export type ProfitabilityDTO = {
  period: ProfitabilityPeriod;
  generatedAt: string;
  score: ProfitabilityScoreDTO;
  revenue: ProfitabilityRevenueDTO;
  losses: ProfitabilityLossesDTO;
  expenses: ProfitabilityExpensesDTO;
  netResult: ProfitabilityNetResultDTO;
  staff: ProfitabilityStaffItemDTO[];
  movements: FinanceMovementDTO[];
  issues: ProfitabilityIssueDTO[];
  recommendations: ProfitabilityRecommendationDTO[];
  trends: ProfitabilityTrendsDTO;
};

export const FINANCE_MOVEMENT_TYPE_LABELS: Record<FinanceMovementType, string> = {
  income: "Rendimento",
  expense: "Gasto",
};

export const FINANCE_MOVEMENT_RECURRING_FREQUENCY_LABELS: Record<
  FinanceMovementRecurringFrequency,
  string
> = {
  weekly: "Semanal",
  monthly: "Mensal",
  yearly: "Anual",
};

export const FINANCE_MOVEMENT_CATEGORY_LABELS: Record<
  FinanceMovementCategory,
  string
> = {
  manual_service_income: "Rendimento",
  product_sales: "Venda de produtos",
  partnership_income: "Parcerias",
  other_income: "Outros rendimentos",
  rent: "Renda",
  utilities: "Utilidades",
  materials: "Materiais",
  salaries: "Salários",
  marketing: "Marketing",
  software: "Software",
  other_expense: "Outros gastos",
};

export const PROFITABILITY_INCOME_CATEGORY_LABELS: Record<
  ProfitabilityIncomeCategoryKey,
  string
> = {
  appointments: "Marcações",
  manual_service_income: "Rendimento",
  product_sales: "Venda de produtos",
  partnership_income: "Parcerias",
  other_income: "Outros rendimentos",
};

export const PROFITABILITY_TREND_METRIC_LABELS: Record<
  ProfitabilityTrendMetricKey,
  string
> = {
  total_revenue: "Faturação total",
  appointment_revenue: "Faturação de marcações",
  additional_income: "Rendimentos adicionais",
  expenses_total: "Gastos totais",
  net_result: "Resultado líquido",
};