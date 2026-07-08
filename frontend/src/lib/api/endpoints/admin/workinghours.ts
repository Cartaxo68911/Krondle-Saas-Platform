import { apiRequest } from "@/lib/api/apiClient";


export type AdminBusinessWorkingHoursDTO = {
  id: string;
  business_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
};

export type AdminWorkingHoursDTO = {
  id: string;
  business_id: string;
  staff_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
};

export type AdminWorkingHoursRowIn = {
  weekday: number;
  start_time: string;
  end_time: string;
};

export function getAdminBusinessWorkingHours(params?: { signal?: AbortSignal }) {
  return apiRequest<AdminBusinessWorkingHoursDTO[]>("/api/admin/business-working-hours", {
    signal: params?.signal,
  });
}

export function setAdminBusinessWorkingHoursBulk(body: { rows: AdminWorkingHoursRowIn[] }) {
  return apiRequest<{ ok: true; inserted: number }>("/api/admin/business-working-hours/set", {
    method: "POST",
    body,
  });
}

export function getAdminWorkingHours(params?: { staff_id?: string; signal?: AbortSignal }) {
  const qs = params?.staff_id ? `?staff_id=${encodeURIComponent(params.staff_id)}` : "";
  return apiRequest<AdminWorkingHoursDTO[]>(`/api/admin/working-hours${qs}`, {
    signal: params?.signal,
  });
}

export function setAdminWorkingHoursBulk(body: { staff_id: string; rows: AdminWorkingHoursRowIn[] }) {
  return apiRequest<{ ok: true; inserted: number }>("/api/admin/working-hours/set", {
    method: "POST",
    body,
  });
}