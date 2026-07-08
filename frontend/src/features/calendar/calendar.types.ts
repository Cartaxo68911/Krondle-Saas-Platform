export type AppointmentStatus = "confirmed" | "cancelled";

export type CalendarEventDomain = {
  id: string;
  title: string;
  startLocal: string;
  endLocal: string;
  status: AppointmentStatus;
  staffId: string;
  staffName?: string | null;
  serviceId?: string | null;
  serviceName?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
};
