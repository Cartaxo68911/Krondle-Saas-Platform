// features/calendar/calendar.utils.ts
export type ViewType = "dayGridMonth" | "timeGridWeek" | "timeGridDay";

export type WorkingSpan = { start: string; end: string }; // "HH:MM:SS" ou "HH:MM"
export type WorkingSpansByStaffByDate = Record<string, Record<string, WorkingSpan[]>>;

export function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function toYYYYMMDD(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(d: Date, days: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

export function addMinutes(d: Date, minutes: number) {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() + minutes);
  return x;
}

export function startOfWeekMonday(date: Date) {
  const d = new Date(date);
  const day = d.getDay(); // 0=Dom, 1=Seg...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

// ISO local naive: YYYY-MM-DDTHH:mm:ss
export function toLocalNaiveISO(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(
    d.getMinutes()
  )}:00`;
}

export function dateToYMD(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function isDayBeforeToday(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return x.getTime() < today.getTime();
}

export function roundUpToStep(mins: number, step: number) {
  return Math.ceil(mins / step) * step;
}

export function hhmmssToMinutes(t: string) {
  const s = (t || "").slice(0, 5); // HH:MM
  const [hh, mm] = s.split(":").map((x) => Number(x));
  return (hh || 0) * 60 + (mm || 0);
}

/**
 * Encontra o próximo start (minutos no dia) >= desiredMins e dentro dos spans.
 * Retorna null se não houver.
 */
export function nextStartInSpans(desiredMins: number, spans: WorkingSpan[], step = 30) {
  if (!spans?.length) return null;

  const sorted = spans
    .map((sp) => ({ a: hhmmssToMinutes(sp.start), b: hhmmssToMinutes(sp.end) }))
    .sort((x, y) => x.a - y.a);

  for (const { a, b } of sorted) {
    const start = Math.max(desiredMins, a);
    const snapped = roundUpToStep(start, step);
    if (snapped < b) return snapped;
  }
  return null;
}

export function getCalendarScroller(): HTMLElement | null {
  return document.querySelector(".fc .fc-scroller-harness .fc-scroller") as HTMLElement | null;
}

function localIsoToMinutes(localIso: string) {
  // "YYYY-MM-DDTHH:mm:ss"
  const hh = Number(localIso.slice(11, 13));
  const mm = Number(localIso.slice(14, 16));
  return hh * 60 + mm;
}

function isIntervalWithinSpans(startM: number, endM: number, spans: WorkingSpan[]) {
  // dentro de pelo menos 1 span
  for (const sp of spans || []) {
    const a = Number(sp.start.slice(0, 2)) * 60 + Number(sp.start.slice(3, 5));
    const b = Number(sp.end.slice(0, 2)) * 60 + Number(sp.end.slice(3, 5));
    if (startM >= a && endM <= b) return true;
  }
  return false;
}