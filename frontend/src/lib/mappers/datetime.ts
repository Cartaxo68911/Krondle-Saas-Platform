export type LocalDate = `${string}-${string}-${string}`; // YYYY-MM-DD
export type LocalTime = `${string}:${string}`;           // HH:mm
export type LocalDateTime = `${LocalDate}T${string}`;    // YYYY-MM-DDTHH:mm:ss

export function toLocalDateTime(
  date: LocalDate,
  time: LocalTime
): LocalDateTime {
  return `${date}T${time}:00`;
}

export function splitLocalDateTime(ldt: LocalDateTime) {
  const [date, timeWithSeconds] = ldt.split("T");
  return {
    date: date as LocalDate,
    time: timeWithSeconds.slice(0, 5) as LocalTime,
  };
}

export function isLocalDate(s: string): s is LocalDate {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function asLocalDate(s: string): LocalDate {
  if (!isLocalDate(s)) throw new Error(`Invalid LocalDate: "${s}"`);
  return s;
}