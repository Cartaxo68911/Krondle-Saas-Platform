import {
  getAdminAppointmentsRange,
  type AdminAppointmentEventDTO,
} from "@/lib/api/endpoints/admin/appointments";

export type Appointment = {
  id: string;
  status: "confirmed" | "cancelled";
  startsAtLocal: string;
  endsAtLocal: string;
  title: string;
};

export async function getAppointmentsRange(params: {
  start_day: string; // YYYY-MM-DD
  end_day: string;   // YYYY-MM-DD (exclusive)
  staffId?: string;
}) {
  const dto = await getAdminAppointmentsRange({
    start_day: params.start_day,
    end_day: params.end_day,
    staff_id: params.staffId,
  });

  return dto.events.map((a: AdminAppointmentEventDTO) => ({
    id: a.id,
    status: a.status,
    startsAtLocal: a.starts_at_local,
    endsAtLocal: a.ends_at_local,
    title: a.service_name ?? "Marcação",
  })) satisfies Appointment[];
}