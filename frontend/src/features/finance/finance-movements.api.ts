import { apiRequest } from "@/lib/api/apiClient";
import { requireBusinessId } from "@/lib/env";
import type {
  CreateFinanceMovementInput,
  FinanceMovementDTO,
  ProfitabilityPeriod,
} from "@/features/finance/profitability.types";

type FinanceMovementsListResponse = {
  period: ProfitabilityPeriod;
  items: FinanceMovementDTO[];
};

export async function fetchFinanceMovements(period: ProfitabilityPeriod) {
  return apiRequest<FinanceMovementsListResponse>("/api/admin/finance/movements", {
    query: {
      business_id: requireBusinessId(),
      period,
    },
  });
}

export async function fetchFinanceMovementsRange(params: {
  start_day: string;
  end_day: string;
  period?: ProfitabilityPeriod;
}) {
  return apiRequest<FinanceMovementsListResponse>("/api/admin/finance/movements", {
    query: {
      business_id: requireBusinessId(),
      period: params.period ?? "month",
      start_day: params.start_day,
      end_day: params.end_day,
    },
  });
}

export async function createFinanceMovement(
  input: CreateFinanceMovementInput,
): Promise<FinanceMovementDTO> {
  return apiRequest<FinanceMovementDTO>("/api/admin/finance/movements", {
    method: "POST",
    query: {
      business_id: requireBusinessId(),
    },
    body: {
      type: input.type,
      category: input.category,
      description: input.description,
      amount: input.amount,
      date: input.date,
      recurring: Boolean(input.recurring),
      recurring_frequency: input.recurring ? input.recurring_frequency ?? null : null,
      recurring_interval: input.recurring ? input.recurring_interval ?? null : null,
    },
  });
}

export async function deleteFinanceMovement(movementId: string) {
  return apiRequest<{ ok: boolean }>(`/api/admin/finance/movements/${movementId}`, {
    method: "DELETE",
    query: {
      business_id: requireBusinessId(),
    },
  });
}