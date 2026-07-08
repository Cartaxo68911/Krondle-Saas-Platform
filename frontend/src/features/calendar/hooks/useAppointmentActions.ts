// features/calendar/hooks/useAppointmentActions.ts
"use client";

import { useCallback } from "react";
import type { CalendarEventDomain } from "../calendar.types";
import { patchWeekCacheAppointmentStatus } from "./useCalendarWeek";
import {
  adminCancelAppointment,
  adminConfirmAppointment,
} from "@/lib/api/endpoints/admin/appointments";

export function useAppointmentActions(args: {
  setDomainEvents: React.Dispatch<React.SetStateAction<CalendarEventDomain[]>>;
  setSelected?: React.Dispatch<React.SetStateAction<any>>;
  onAfterServerSuccess?: () => void;
}) {
  const { setDomainEvents, setSelected, onAfterServerSuccess } = args;

  const applyStatusLocal = useCallback(
    (apptId: string, status: "confirmed" | "cancelled") => {
      setDomainEvents((prev) =>
        prev.map((e) => (e.id === apptId ? { ...e, status } : e))
      );

      patchWeekCacheAppointmentStatus(apptId, status);

      if (setSelected) {
        setSelected((prev: any) =>
          prev && prev.id === apptId ? { ...prev, status } : prev
        );
      }
    },
    [setDomainEvents, setSelected]
  );

  const onCancel = useCallback(
    async (apptId: string) => {
      applyStatusLocal(apptId, "cancelled");

      try {
        await adminCancelAppointment(apptId);
        setSelected?.(null);
        onAfterServerSuccess?.();
      } catch (e) {
        applyStatusLocal(apptId, "confirmed");
        throw e;
      }
    },
    [applyStatusLocal, onAfterServerSuccess, setSelected]
  );

  const onConfirm = useCallback(
    async (apptId: string) => {
      applyStatusLocal(apptId, "confirmed");

      try {
        await adminConfirmAppointment(apptId);
        setSelected?.(null);
        onAfterServerSuccess?.();
      } catch (e) {
        applyStatusLocal(apptId, "cancelled");
        throw e;
      }
    },
    [applyStatusLocal, onAfterServerSuccess, setSelected]
  );

  return { onCancel, onConfirm };
}