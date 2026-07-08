import type { AdminExceptionDTO } from "@/lib/api/endpoints/admin/exception";

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function toLocalInputDate(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function toLocalInputTime(d: Date) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function toLocalInputDateTimeParts(d: Date) {
  return { date: toLocalInputDate(d), time: toLocalInputTime(d) };
}

export function todayLocalDate() {
  return toLocalInputDate(new Date());
}

export function addHoursToLocalParts(date: string, time: string, hours: number) {
  const base = new Date(`${date}T${(time || "00:00").slice(0, 5)}:00`);
  base.setHours(base.getHours() + hours);
  return toLocalInputDateTimeParts(base);
}

export function toLocalNaiveISO(date: string, time: string) {
  const hh = (time || "00:00").slice(0, 2);
  const mm = (time || "00:00").slice(3, 5);
  return `${date}T${hh}:${mm}:00`;
}

export function typeLabelPt(t?: string | null) {
  switch (t) {
    case "holiday":
      return "Feriado";
    case "vacation":
      return "Férias";
    case "maintenance":
      return "Manutenção";
    case "impediment":
      return "Impedimento";
    case "medical_leave":
      return "Baixa médica";
    case "time_off":
      return "Férias";
    case "block":
      return "Bloqueio";
    default:
      return "Exceção";
  }
}

export function fmtExceptionRangePt(it: AdminExceptionDTO) {
  const s = new Date(it.starts_at);
  const e = new Date(it.ends_at);

  const dateFmt = new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const timeFmt = new Intl.DateTimeFormat("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const sameDay =
    s.getFullYear() === e.getFullYear() &&
    s.getMonth() === e.getMonth() &&
    s.getDate() === e.getDate();

  if (sameDay) {
    return `${dateFmt.format(s)} · ${timeFmt.format(s)}–${timeFmt.format(e)}`;
  }

  return `${dateFmt.format(s)} ${timeFmt.format(s)} → ${dateFmt.format(e)} ${timeFmt.format(e)}`;
}