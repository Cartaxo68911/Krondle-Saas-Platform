// frontend/src/lib/api/endpoints/admin/assignments.ts
import { apiRequest } from "@/lib/api/apiClient";
import { requireBusinessId } from "@/lib/env";

export type AdminStaffServicesDTO = {
  services: Array<{
    id: string;
    name: string;
    duration_min: number;
    buffer_min?: number | null;
  }>;
};

export function getAdminStaffServices(params: { staff_id: string; signal?: AbortSignal }) {
  return apiRequest<AdminStaffServicesDTO>(`/api/admin/staff/${params.staff_id}/services`, {
    signal: params.signal,
  });
}

export function setAdminStaffServices(params: { staff_id: string; service_ids: string[] }) {
  return apiRequest<{ ok: boolean; staff_id: string; service_ids: string[] }>(
    `/api/admin/staff/${params.staff_id}/services`,
    {
      method: "PUT",
      body: { service_ids: params.service_ids },
    }
  );
}

export type AdminServiceStaffDTO = {
  staff: Array<{
    id: string;
    name: string;
    avatar_path?: string | null;
  }>;
};

export function getAdminServiceStaff(params: { service_id: string; signal?: AbortSignal }) {
  return apiRequest<AdminServiceStaffDTO>(`/api/admin/services/${params.service_id}/staff`, {
    signal: params.signal,
  });
}