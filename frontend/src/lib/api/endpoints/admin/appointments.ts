import { apiRequest } from "@/lib/api/apiClient";
import { requireBusinessId } from "@/lib/env";

export type AdminAppointmentEventDTO = {
  id: string;
  business_id: string;
  staff_id: string;
  staff_name?: string | null;
  service_id: string;
  service_name?: string | null;
  service_price_cents?: number | null;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  starts_at: string;
  ends_at: string;
  status: "confirmed" | "completed" | "cancelled" | "no_show";
  starts_at_local: string;
  ends_at_local: string;
  created_at?: string;
  updated_at?: string;
  price_cents_at_booking?: number | null;
};

export type AdminAppointmentsRangeDTO = {
  range: { start_day: string; end_day: string };
  timezone: string;
  events: AdminAppointmentEventDTO[];
};

export function getAdminAppointmentsRange(params: {
  start_day: string;
  end_day: string;
  staff_id?: string;
  signal?: AbortSignal;
}) {
  return apiRequest<AdminAppointmentsRangeDTO>("/api/admin/appointments/range", {
    signal: params.signal,
    query: {
      business_id: requireBusinessId(),
      start_day: params.start_day,
      end_day: params.end_day,
      staff_id: params.staff_id,
    },
  });
}

export function getAdminAppointmentIncidents(params: {
  start_day: string;
  end_day: string;
  staff_id?: string;
  signal?: AbortSignal;
}) {
  return apiRequest<AdminAppointmentsRangeDTO>("/api/admin/appointments/incidents", {
    signal: params.signal,
    query: {
      business_id: requireBusinessId(),
      start_day: params.start_day,
      end_day: params.end_day,
      staff_id: params.staff_id,
    },
  });
}

export async function adminUpdateAppointmentStatus(params: {
  appt_id: string;
  status: "confirmed" | "completed" | "cancelled" | "no_show";
  signal?: AbortSignal;
}): Promise<AdminAppointmentEventDTO> {
  return apiRequest<AdminAppointmentEventDTO>(
    `/api/admin/appointments/${params.appt_id}/status`,
    {
      method: "PATCH",
      signal: params.signal,
      query: {
        business_id: requireBusinessId(),
      },
      body: { status: params.status },
    }
  );
}

export function adminCompleteAppointment(appt_id: string, signal?: AbortSignal) {
  return adminUpdateAppointmentStatus({ appt_id, status: "completed", signal });
}

export function adminNoShowAppointment(appt_id: string, signal?: AbortSignal) {
  return adminUpdateAppointmentStatus({ appt_id, status: "no_show", signal });
}

export function adminCancelAppointment(appt_id: string, signal?: AbortSignal) {
  return adminUpdateAppointmentStatus({ appt_id, status: "cancelled", signal });
}

export function adminConfirmAppointment(appt_id: string, signal?: AbortSignal) {
  return adminUpdateAppointmentStatus({ appt_id, status: "confirmed", signal });
}

export type AdminCreateAppointmentDTO = {
  appointment: AdminAppointmentEventDTO;
};

export async function adminCreateAppointment(params: {
  staff_id: string;
  service_id: string;
  starts_at_local: string;
  ends_at_local: string;
  customer_phone_e164: string;
  customer_name?: string | null;
  signal?: AbortSignal;
}): Promise<AdminCreateAppointmentDTO> {
  return apiRequest<AdminCreateAppointmentDTO>("/api/admin/appointments", {
    method: "POST",
    signal: params.signal,
    query: {
      business_id: requireBusinessId(),
    },
    body: {
      staff_id: params.staff_id,
      service_id: params.service_id,
      starts_at_local: params.starts_at_local,
      ends_at_local: params.ends_at_local,
      customer_phone_e164: params.customer_phone_e164,
      customer_name: params.customer_name ?? null,
    },
  });
}