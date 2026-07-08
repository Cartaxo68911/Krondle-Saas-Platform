import { apiRequest } from "@/lib/api/apiClient";
import { requireBusinessId } from "@/lib/env";

export type AdminFinanceMovementType = "income" | "expense";

export type AdminFinanceMovementCategory =
  | "manual_service_income"
  | "product_sales"
  | "other_income"
  | "rent"
  | "utilities"
  | "materials"
  | "salaries"
  | "marketing"
  | "software"
  | "other_expense";

export type AdminFinanceMovementDTO = {
  id: string;
  business_id: string;
  type: AdminFinanceMovementType;
  category: AdminFinanceMovementCategory;
  description: string;
  amount: number;
  date: string;
  recurring: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AdminFinanceMovementsListDTO = {
  period: "day" | "week" | "month";
  items: AdminFinanceMovementDTO[];
};

export async function getAdminFinanceMovements(params: {
  period: "day" | "week" | "month";
  signal?: AbortSignal;
}): Promise<AdminFinanceMovementsListDTO> {
  return apiRequest<AdminFinanceMovementsListDTO>("/api/admin/finance/movements", {
    signal: params.signal,
    query: {
      business_id: requireBusinessId(),
      period: params.period,
    },
  });
}

export async function adminCreateFinanceMovement(params: {
  type: AdminFinanceMovementType;
  category: AdminFinanceMovementCategory;
  description: string;
  amount: number;
  date: string;
  recurring?: boolean;
  signal?: AbortSignal;
}): Promise<AdminFinanceMovementDTO> {
  return apiRequest<AdminFinanceMovementDTO>("/api/admin/finance/movements", {
    method: "POST",
    signal: params.signal,
    query: {
      business_id: requireBusinessId(),
    },
    body: {
      type: params.type,
      category: params.category,
      description: params.description,
      amount: params.amount,
      date: params.date,
      recurring: Boolean(params.recurring),
    },
  });
}

export async function adminDeleteFinanceMovement(params: {
  movement_id: string;
  signal?: AbortSignal;
}): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(
    `/api/admin/finance/movements/${params.movement_id}`,
    {
      method: "DELETE",
      signal: params.signal,
      query: {
        business_id: requireBusinessId(),
      },
    },
  );
}