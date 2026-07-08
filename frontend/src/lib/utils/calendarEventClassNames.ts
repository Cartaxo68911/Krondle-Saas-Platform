type AppointmentStatus = "confirmed" | "cancelled";

export function eventClassNames(arg: any) {
  const status = arg?.event?.extendedProps?.status as AppointmentStatus | undefined;

  // FullCalendar pode montar "eventos" internos/temporários sem status
  if (!status) return [];

  switch (status) {
    case "cancelled":
      return ["ev-cancelled"]; // usa as tuas classes reais do CSS (recomendado)
    case "confirmed":
      return ["ev-confirmed"];
    default:
      return [];
  }
}
