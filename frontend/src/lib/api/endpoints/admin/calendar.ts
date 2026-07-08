import { apiRequest } from "@/lib/api/apiClient";
import { requireBusinessId } from "@/lib/env";
import type { LocalDateTime } from "@/lib/mappers/datetime";


 export type AdminCalendarAppointmentDTO = {
  id: string;
  business_id: string;
  staff_id: string;
  service_id: string;
  service_name?: string | null;
  customer_id: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  starts_at: string;              // ISO com timezone
  ends_at: string;                // ISO com timezone
  status: "confirmed" | "completed" | "cancelled" | "no_show";
  created_at: string;
  updated_at: string;
  starts_at_local: LocalDateTime; // ISO sem timezone
  ends_at_local: LocalDateTime;
};

export type AdminWorkingSpanDTO = {
  start: string; // "09:00:00"
  end: string;   // "18:00:00"
};

export type AdminAvailabilityExceptionDTO = {
  id: string;
  starts_at_local: string; // local naive ISO
  ends_at_local: string;   // local naive ISO
  reason?: string | null;
  type: "block" | "time_off" | string;
};

export type AdminCalendarStaffDayDTO = {
  staff_id: string;
  staff_name: string;
  working_spans: AdminWorkingSpanDTO[];
  appointments: AdminCalendarAppointmentDTO[];
  exceptions?: AdminAvailabilityExceptionDTO[]; 
  free_slots: unknown[];
};


export type AdminCalendarDayDTO = {
  date: string; // "YYYY-MM-DD"
  business_id: string;
  timezone: string; // "Europe/Lisbon"
  staff: AdminCalendarStaffDayDTO[];
};

export type AdminCalendarWeekDTO = {
  days: Array<{
    date: string;
    data: AdminCalendarDayDTO;
  }>;
};

export function getAdminCalendarWeek(params: {
  start_day: string;
  staff_id?: string;
  mode?: "full" | "events";
  num_days?: number;          
  signal?: AbortSignal;
}) {
  return apiRequest<AdminCalendarWeekDTO>("/api/admin/calendar/week", {
    signal: params.signal,
    query: {
      business_id: requireBusinessId(),
      start_day: params.start_day,
      staff_id: params.staff_id,
      mode: params.mode ?? "events",
      num_days: params.num_days ?? 7,     
    },
  });
}