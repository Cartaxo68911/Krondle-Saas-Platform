import { getAdminCalendarWeek } from "@/lib/api/endpoints/admin/calendar";
import type { CalendarEventDomain } from "./calendar.types";

export type StaffOption = { id: string; name: string; color_hex?: string | null };
export type WorkingSpan = { start: string; end: string };
export type WorkingSpansByStaffByDate = Record<string, Record<string, WorkingSpan[]>>;

export type CalendarExceptionLike = {
  id: string;
  staffId: string;
  startsAtLocal: string;
  endsAtLocal: string;
  reason?: string | null;
  type?: string | null;
};

function normalizeHex(hex?: string | null) {
  const v = (hex || "").trim();
  if (!v) return null;
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return v;
  return null;
}

export async function fetchCalendarWeek(params: {
  startDay: string;
  staffId?: string;
  numDays?: number;
  signal?: AbortSignal;
}): Promise<{
  staff: StaffOption[];
  events: CalendarEventDomain[];
  timezone: string | null;
  workingSpans: WorkingSpansByStaffByDate;
  exceptions: CalendarExceptionLike[];
}> {
  const week = await getAdminCalendarWeek({
    start_day: params.startDay,
    staff_id: params.staffId,
    mode: "full",
    num_days: params.numDays ?? 7,
    signal: params.signal,
  });

  console.log("WEEK RAW:", week);
  console.log("FIRST STAFF RAW:", week.days?.[0]?.data?.staff?.[0]);

  const exceptions: CalendarExceptionLike[] = [];

  const staffMap = new Map<string, { name: string; color_hex: string | null }>();
  const events: CalendarEventDomain[] = [];
  const workingSpans: WorkingSpansByStaffByDate = {};
  let timezone: string | null = null;

  for (const day of week.days ?? []) {
    const date = day?.date;
    const data = day?.data;
    if (!date || !data) continue;

    timezone = timezone ?? data.timezone ?? null;

    for (const s of data.staff ?? []) {
      if (!s?.staff_id) continue;

      // ✅ guardar também a cor (se vier do BE)
      const name = (s.staff_name ?? "").trim();
      const color_hex = normalizeHex((s as any).color_hex);

      const prev = staffMap.get(s.staff_id);
      if (!prev) {
        staffMap.set(s.staff_id, { name, color_hex });
      } else {
        // preserva nome e “preenche” cor se antes não existia
        staffMap.set(s.staff_id, {
          name: prev.name || name,
          color_hex: prev.color_hex ?? color_hex,
        });
      }

      // working spans
      if (!workingSpans[s.staff_id]) workingSpans[s.staff_id] = {};
      workingSpans[s.staff_id][date] = (s.working_spans ?? []).slice();

      // appointments
      for (const a of s.appointments ?? []) {
        if (!a?.id || !a?.starts_at_local || !a?.ends_at_local) continue;

        const serviceName = a.service_name ?? null;
        const title = serviceName ?? a.service_id ?? "Serviço";

        events.push({
          id: a.id,
          title,
          startLocal: a.starts_at_local,
          endLocal: a.ends_at_local,
          status: a.status,
          staffId: a.staff_id,
          staffName: s.staff_name,
          serviceId: a.service_id ?? null,
          serviceName,
          customerName: a.customer_name ?? null,
          customerPhone: a.customer_phone ?? null,
        });
      }

      // exceptions
      for (const ex of (s as any).exceptions ?? []) {
        if (!ex?.id || !ex?.starts_at_local || !ex?.ends_at_local) continue;

        exceptions.push({
          id: ex.id,
          staffId: s.staff_id,
          startsAtLocal: ex.starts_at_local,
          endsAtLocal: ex.ends_at_local,
          reason: ex.reason ?? null,
          type: ex.type ?? null,
        });
      }
    }
  }

  const staff: StaffOption[] = Array.from(staffMap.entries())
    .map(([id, v]) => ({ id, name: v.name, color_hex: v.color_hex }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { staff, events, timezone, workingSpans, exceptions };
}