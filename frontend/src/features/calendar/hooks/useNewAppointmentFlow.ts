// features/calendar/hooks/useNewAppointmentFlow.ts
"use client";

import { useCallback, useMemo, useState } from "react";
import type { CalendarEventDomain } from "../calendar.types";
import {
  addMinutes,
  dateToYMD,
  isDayBeforeToday,
  nextStartInSpans,
  roundUpToStep,
  toLocalNaiveISO,
  type ViewType,
  type WorkingSpan,
} from "../calendar.utils";
import { adminCreateAppointment } from "@/lib/api/endpoints/admin/appointments";

export type AppointmentDraft = {
  startLocal: string;
  endLocal: string;
  staffId: string | null;
};

export type CreatePayload = {
  staffId: string;
  serviceId: string;
  startLocal: string;
  endLocal: string;
  customerPhoneE164: string;
  customerName?: string;
};

export function useNewAppointmentFlow(args: {
  viewType: ViewType;
  staffId: string; // filtro FE
  workingSpans: Record<string, Record<string, WorkingSpan[]>>;
  staffAll: Array<{ id: string; name: string }>;
  services: Array<{ id: string; name: string }>;
  domainEvents: CalendarEventDomain[];
  setDomainEvents: React.Dispatch<React.SetStateAction<CalendarEventDomain[]>>;
  onAfterServerSuccess?: () => void; // clear cache + refreshKey++
  onNeedWeekForDate?: (d: Date) => void;

}) {
  const { staffId, workingSpans, staffAll, services, domainEvents, setDomainEvents, onAfterServerSuccess } = args;

  const [newOpen, setNewOpen] = useState(false);
  const [newDraft, setNewDraft] = useState<AppointmentDraft | null>(null);

  const openDraft = useCallback((draft: AppointmentDraft) => {
    setNewDraft(draft);
    setNewOpen(true);
  }, []);

  const close = useCallback(() => {
    setNewOpen(false);
    setNewDraft(null);
  }, []);

  const onDateClick = useCallback(
    (info: any) => {
      const clicked = new Date(info.date);
      args.onNeedWeekForDate?.(clicked);
      const now = new Date();

      // 1) Bloqueio passado
      if (info.view.type === "dayGridMonth") {
        if (isDayBeforeToday(clicked)) return;
      } else {
        if (clicked.getTime() < now.getTime()) return;
      }

      // 2) Normalização start
      const start = new Date(clicked);

      if (info.view.type === "dayGridMonth") {
        start.setHours(10, 0, 0, 0);
      } else {
        const cur = start.getHours() * 60 + start.getMinutes();
        const snapped = roundUpToStep(cur, 30);
        start.setHours(Math.floor(snapped / 60), snapped % 60, 0, 0);

        if (start.getTime() < now.getTime()) {
          const nowM = now.getHours() * 60 + now.getMinutes();
          const snappedNow = roundUpToStep(nowM, 30);
          start.setHours(Math.floor(snappedNow / 60), snappedNow % 60, 0, 0);
          start.setFullYear(now.getFullYear(), now.getMonth(), now.getDate());
        }
      }

      // 3) Working hours se staff selecionado
      const sid = staffId || "";
      if (sid) {
        const day = dateToYMD(start);
        const spans = (workingSpans as any)?.[sid]?.[day] as WorkingSpan[] | undefined;
        if (!spans || !spans.length) return;

        const desiredMins = start.getHours() * 60 + start.getMinutes();
        const nextM = nextStartInSpans(desiredMins, spans, 30);
        if (nextM == null) return;

        start.setHours(Math.floor(nextM / 60), nextM % 60, 0, 0);
        if (info.view.type !== "dayGridMonth" && start.getTime() < now.getTime()) return;
      }

      const end = addMinutes(start, 30);

      openDraft({
        startLocal: toLocalNaiveISO(start),
        endLocal: toLocalNaiveISO(end),
        staffId: staffId || null,
      });
    },
    [openDraft, staffId, workingSpans]
  );

  const onSelect = useCallback(
    (info: any) => {
      if (info.view.type === "dayGridMonth") return;

      const now = new Date();
      const start = new Date(info.start);
      args.onNeedWeekForDate?.(start);
      const end0 = new Date(info.end);

      if (start.getTime() < now.getTime()) return;

      const startM = start.getHours() * 60 + start.getMinutes();
      const snappedStart = roundUpToStep(startM, 30);
      start.setHours(Math.floor(snappedStart / 60), snappedStart % 60, 0, 0);

      let end = new Date(end0);
      if (end.getTime() <= start.getTime()) end = addMinutes(start, 30);

      const sid = staffId || "";
      if (sid) {
        const day = dateToYMD(start);
        const spans = (workingSpans as any)?.[sid]?.[day] as WorkingSpan[] | undefined;
        if (!spans || !spans.length) return;

        const desired = start.getHours() * 60 + start.getMinutes();
        const nextM = nextStartInSpans(desired, spans, 30);
        if (nextM == null) return;

        start.setHours(Math.floor(nextM / 60), nextM % 60, 0, 0);
        if (start.getTime() < now.getTime()) return;

        end = addMinutes(start, Math.max(30, Math.round((end.getTime() - start.getTime()) / 60000)));
      }

      openDraft({
        startLocal: toLocalNaiveISO(start),
        endLocal: toLocalNaiveISO(end),
        staffId: staffId || null,
      });
    },
    [openDraft, staffId, workingSpans]
  );

  const busyRangesForDraft = useMemo(() => {
    if (!newDraft) return [];
    const day = newDraft.startLocal.slice(0, 10);
    const sid = newDraft.staffId || staffId || "";
    if (!sid) return [];

    return domainEvents
      .filter((e) => e.staffId === sid && e.startLocal.slice(0, 10) === day)
      .map((e) => ({ startLocal: e.startLocal, endLocal: e.endLocal }));
  }, [newDraft, staffId, domainEvents]);

  const create = useCallback(
    async (payload: CreatePayload) => {

      const day = payload.startLocal.slice(0, 10); // YYYY-MM-DD

      const spansByDay = workingSpans?.[payload.staffId];
      const spansRaw = spansByDay?.[day]; // IMPORTANT: pode ser undefined se esse dia não está carregado no week cache

      // spansRaw === undefined => desconhecido (dia fora do range carregado) => NÃO bloqueamos no FE, deixamos o BE validar
      // spansRaw === [] => conhecido que não há horário nesse dia => bloqueamos no FE
      if (Array.isArray(spansRaw) && spansRaw.length === 0) {
        throw new Error("Este colaborador não tem horário definido nesse dia.");
      }

      if (Array.isArray(spansRaw) && spansRaw.length > 0) {
        const startMinutes =
          Number(payload.startLocal.slice(11, 13)) * 60 +
          Number(payload.startLocal.slice(14, 16));

        const endMinutes =
          Number(payload.endLocal.slice(11, 13)) * 60 +
          Number(payload.endLocal.slice(14, 16));

        const fitsInsideSpan = spansRaw.some((sp) => {
          const a =
            Number(sp.start.slice(0, 2)) * 60 +
            Number(sp.start.slice(3, 5));

          const b =
            Number(sp.end.slice(0, 2)) * 60 +
            Number(sp.end.slice(3, 5));

          return startMinutes >= a && endMinutes <= b;
        });

        if (!fitsInsideSpan) {
          throw new Error("Fora do horário de trabalho do colaborador.");
        }
      }

      const tempId = `tmp-${Date.now()}`;

      const staffName = staffAll.find((s) => s.id === payload.staffId)?.name ?? null;
      const serviceName = services.find((s) => s.id === payload.serviceId)?.name ?? null;

      const optimistic: CalendarEventDomain = {
        id: tempId,
        title: serviceName ?? "Serviço",
        startLocal: payload.startLocal,
        endLocal: payload.endLocal,
        status: "confirmed",
        staffId: payload.staffId,
        staffName,
        serviceId: payload.serviceId,
        serviceName,
        customerName: payload.customerName ?? null,
        customerPhone: payload.customerPhoneE164 ?? null,
      };

      setDomainEvents((prev) => [optimistic, ...prev]);

      try {
        const res = await adminCreateAppointment({
          staff_id: payload.staffId,
          service_id: payload.serviceId,
          starts_at_local: payload.startLocal,
          ends_at_local: payload.endLocal,
          customer_phone_e164: payload.customerPhoneE164,
          customer_name: payload.customerName ?? null,
        });

        const a = res.appointment;

        const created: CalendarEventDomain = {
          id: a.id,
          title: a.service_name ?? a.service_id ?? "Serviço",
          startLocal: a.starts_at_local,
          endLocal: a.ends_at_local,
          status: a.status,
          staffId: a.staff_id,
          staffName: a.staff_name ?? null,
          serviceId: a.service_id ?? null,
          serviceName: a.service_name ?? null,
          customerName: a.customer_name ?? null,
          customerPhone: a.customer_phone ?? null,
        };

        setDomainEvents((prev) => prev.map((e) => (e.id === tempId ? created : e)));
        onAfterServerSuccess?.();
      } catch (e) {
        setDomainEvents((prev) => prev.filter((e2) => e2.id !== tempId));
        throw e;
      }
    },
    [onAfterServerSuccess, services, setDomainEvents, staffAll, workingSpans]
  );

  return {
    newOpen,
    newDraft,
    openDraft,
    close,
    onDateClick,
    onSelect,
    busyRangesForDraft,
    create,
    setNewOpen,
    setNewDraft,
  };
}