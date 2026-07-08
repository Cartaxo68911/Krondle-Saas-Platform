// frontend/src/lib/api/endpoints/admin/staff.ts
import { apiRequest } from "@/lib/api/apiClient";

/* =========================
   STAFF CRUD
========================= */

export type AdminStaffDTO = {
  id: string;
  name: string;
  active: boolean;

  avatar_path?: string | null;
  avatar_pos_x?: number | null;
  avatar_pos_y?: number | null;

  color_hex?: string | null;
  email?: string | null;
  phone_e164?: string | null;
  title?: string | null;
  notes?: string | null;
};

export type AdminStaffCreateDTO = {
  name: string;
  active?: boolean;

  avatar_pos_x?: number | null;
  avatar_pos_y?: number | null;

  color_hex?: string | null;
  email?: string | null;
  phone_e164?: string | null;
  title?: string | null;
  notes?: string | null;
};

export type AdminStaffUpdateDTO = {
  name?: string;
  active?: boolean;

  avatar_pos_x?: number | null;
  avatar_pos_y?: number | null;

  color_hex?: string | null;
  email?: string | null;
  phone_e164?: string | null;
  title?: string | null;
  notes?: string | null;
};

export function getAdminStaff(params?: { signal?: AbortSignal }) {
  return apiRequest<AdminStaffDTO[]>(`/api/admin/staff`, {
    signal: params?.signal,
  });
}

export function createAdminStaff(body: AdminStaffCreateDTO) {
  return apiRequest<AdminStaffDTO>(`/api/admin/staff`, {
    method: "POST",
    body,
  });
}

export function updateAdminStaff(staffId: string, body: AdminStaffUpdateDTO) {
  return apiRequest<AdminStaffDTO>(`/api/admin/staff/${staffId}`, {
    method: "PATCH",
    body,
  });
}

/* =========================
   STAFF ⇄ SERVICES
========================= */

export type AdminStaffServiceDTO = {
  id: string;
  name: string;
  duration_min: number;
  buffer_min?: number | null;
};

export type AdminStaffServicesDTO = {
  services: AdminStaffServiceDTO[];
};

export function getAdminStaffServices(params: { staff_id: string; signal?: AbortSignal }) {
  return apiRequest<AdminStaffServicesDTO>(`/api/admin/staff/${params.staff_id}/services`, {
    signal: params.signal,
  });
}

export function deactivateAdminStaff(staffId: string) {
  return apiRequest<AdminStaffDTO>(`/api/admin/staff/${staffId}/deactivate`, {
    method: "POST",
    body: {},
  });
}

export function uploadAdminStaffAvatar(staffId: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);

  return apiRequest<AdminStaffDTO>(`/api/admin/staff/${staffId}/avatar`, {
    method: "POST",
    body: formData as any,
  });
}

export function deleteAdminStaffAvatar(staffId: string) {
  return apiRequest<AdminStaffDTO>(`/api/admin/staff/${staffId}/avatar`, {
    method: "DELETE",
  });
}

export function deleteAdminStaff(staffId: string) {
  return apiRequest<AdminStaffDTO>(`/api/admin/staff/${staffId}/delete`, {
    method: "POST",
    body: {},
  });
}