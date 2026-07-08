import { apiRequest } from "@/lib/api/apiClient";
import { requireBusinessId } from "@/lib/env";

export type AdminServiceDTO = {
  id: string;
  business_id?: string;
  name: string;
  duration_min: number;
  buffer_min?: number | null;
  active: boolean;
  deleted?: boolean;

  price_cents?: number | null;
  price_eur?: string | null;
};

export type AdminServiceCreateDTO = {
  name: string;
  duration_min: number;
  buffer_min?: number | null;
  active?: boolean;
  price_eur?: string | null;
};

export type AdminServiceUpdateDTO = {
  name?: string;
  duration_min?: number;
  buffer_min?: number | null;
  active?: boolean;
  price_eur?: string | null;
};

export function getAdminServices(params?: { signal?: AbortSignal }) {
  return apiRequest<AdminServiceDTO[]>("/api/admin/services", {
    signal: params?.signal,
    query: {
      business_id: requireBusinessId(),
    },
  });
}

export function createAdminService(
  body: AdminServiceCreateDTO,
  signal?: AbortSignal
) {
  return apiRequest<AdminServiceDTO>("/api/admin/services", {
    method: "POST",
    signal,
    query: {
      business_id: requireBusinessId(),
    },
    body,
  });
}

export function updateAdminService(
  serviceId: string,
  body: AdminServiceUpdateDTO,
  signal?: AbortSignal
) {
  return apiRequest<AdminServiceDTO>(`/api/admin/services/${serviceId}`, {
    method: "PATCH",
    signal,
    query: {
      business_id: requireBusinessId(),
    },
    body,
  });
}

export function deleteAdminService(serviceId: string, signal?: AbortSignal) {
  return apiRequest<AdminServiceDTO>(`/api/admin/services/${serviceId}/delete`, {
    method: "POST",
    signal,
    query: {
      business_id: requireBusinessId(),
    },
    body: {},
  });
}