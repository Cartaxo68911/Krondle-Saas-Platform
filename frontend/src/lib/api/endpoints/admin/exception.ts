import { apiRequest } from "@/lib/api/apiClient";

export type AdminExceptionType =
  | "holiday"
  | "vacation"
  | "maintenance"
  | "impediment"
  | "medical_leave";

export type AdminLegacyExceptionType = "block" | "time_off";

export type AdminExceptionDTO = {
  id: string;
  business_id: string;
  staff_id?: string | null;
  starts_at: string;
  ends_at: string;
  reason?: string | null;
  type: AdminExceptionType | AdminLegacyExceptionType;
};

export type AdminExceptionCreateDTO = {
  staff_id?: string | null;
  starts_at_local: string;
  ends_at_local: string;
  reason?: string | null;
  type: AdminExceptionType;
};

export type AdminExceptionUpdateDTO = {
  starts_at_local?: string;
  ends_at_local?: string;
  reason?: string | null;
  type?: AdminExceptionType;
};

export function getAdminExceptions(params?: {
  target?: "business" | "staff";
  staff_id?: string;
  day?: string;
  signal?: AbortSignal;
}) {
  const sp = new URLSearchParams();

  if (params?.target) sp.set("target", params.target);
  if (params?.staff_id) sp.set("staff_id", params.staff_id);
  if (params?.day) sp.set("day", params.day);

  const qs = sp.toString() ? `?${sp.toString()}` : "";

  return apiRequest<AdminExceptionDTO[]>(`/api/admin/exceptions${qs}`, {
    signal: params?.signal,
  });
}

export function createAdminException(body: AdminExceptionCreateDTO) {
  return apiRequest<AdminExceptionDTO>("/api/admin/exceptions", {
    method: "POST",
    body,
  });
}

export function updateAdminException(exId: string, body: AdminExceptionUpdateDTO) {
  return apiRequest<AdminExceptionDTO>(`/api/admin/exceptions/${exId}`, {
    method: "PATCH",
    body,
  });
}

export function deleteAdminException(exId: string) {
  return apiRequest<{ ok: true }>(`/api/admin/exceptions/${exId}`, {
    method: "DELETE",
  });
}