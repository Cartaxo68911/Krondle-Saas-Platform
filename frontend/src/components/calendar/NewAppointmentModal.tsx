"use client";

import { useEffect, useMemo, useState } from "react";
import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import { KrModal, KrModalBody, KrModalHeader } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";
import { KrField } from "@/components/ui/KrField";
import { KrInput } from "@/components/ui/KrInput";

export type StaffOption = { id: string; name: string };

export type ServiceOption = {
  id: string;
  name: string;
  durationMin: number;
  bufferMin?: number | null;
};

export type WorkingSpan = { start: string; end: string };
export type WorkingSpansByStaffByDate = Record<string, Record<string, WorkingSpan[]>>;

export type BusinessWorkingHour = {
  id?: string;
  business_id?: string;
  weekday: number;
  start_time: string; 
  end_time: string;   
};

export type CalendarEventLike = {
  staffId: string | null;
  startLocal: string;
  endLocal: string;
  status?: "confirmed" | "cancelled" | string | null;
};

export type AppointmentDraft = {
  startLocal: string;
  endLocal: string;
  staffId?: string | null;
};

export type CalendarExceptionLike = {
  id: string;
  staffId: string;
  startsAtLocal: string;
  endsAtLocal: string;
  reason?: string | null;
  type?: string | null;
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function safeDate2(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

function fmtDayShort(d: Date) {
  return new Intl.DateTimeFormat("pt-PT", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(d);
}

function hhmmFromLocalNaiveISO(iso: string) {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function setTimeOnLocalNaiveISO(iso: string, hhmm: string) {
  const [hh, mm] = hhmm.split(":").map((x) => Number(x));
  const d = new Date(iso);
  d.setHours(hh || 0, mm || 0, 0, 0);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(
    d.getMinutes()
  )}:00`;
}

function addMinutesLocalNaive(isoLocalNaive: string, minutes: number) {
  const d = new Date(isoLocalNaive);
  d.setMinutes(d.getMinutes() + minutes);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(
    d.getMinutes()
  )}:00`;
}

function makeTimeOptions(stepMin = 10): KrSelectOption[] {
  const out: KrSelectOption[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += stepMin) {
      const hh = String(h).padStart(2, "0");
      const mm = String(m).padStart(2, "0");
      out.push({ value: `${hh}:${mm}`, label: `${hh}:${mm}` });
    }
  }
  return out;
}

function fmtLocal(iso: string) {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat("pt-PT", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return iso;
  }
}

function minutesFromHHMM(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  const as = new Date(aStart).getTime();
  const ae = new Date(aEnd).getTime();
  const bs = new Date(bStart).getTime();
  const be = new Date(bEnd).getTime();
  return as < be && bs < ae;
}

function minutesFromLocalISO(localIso: string) {
  return Number(localIso.slice(11, 13)) * 60 + Number(localIso.slice(14, 16));
}

function onlyDigits(s: string) {
  return s.replace(/\D/g, "");
}

function localNaiveWeekday(localIso: string) {
  const [datePart] = localIso.split("T");
  const [y, m, d] = datePart.split("-").map(Number);

  const dt = new Date(y, (m || 1) - 1, d || 1);
  const jsDay = dt.getDay(); // 0=domingo ... 6=sábado

  // converter para Mon=0 ... Sun=6
  return jsDay === 0 ? 6 : jsDay - 1;
}

function normalizeBusinessSpansForDay(
  rows: BusinessWorkingHour[],
  weekday: number
): Array<{ start: string; end: string }> {
  return (rows ?? [])
    .filter((r) => Number(r.weekday) === weekday)
    .map((r) => ({
      start: String(r.start_time).slice(0, 5),
      end: String(r.end_time).slice(0, 5),
    }))
    .sort((a, b) => a.start.localeCompare(b.start));
}

function fitsInsideAnySpan(startLocal: string, endLocal: string, spans: Array<{ start: string; end: string }>) {
  const s = minutesFromLocalISO(startLocal);
  const e = minutesFromLocalISO(endLocal);
  if (!Array.isArray(spans) || spans.length === 0) return false;

  return spans.some((sp) => {
    const a = minutesFromHHMM(sp.start);
    const b = minutesFromHHMM(sp.end);
    return s >= a && e <= b;
  });
}

const COUNTRY_PREFIXES = ["+351", "+34", "+33", "+44", "+49", "+1", "Outro…"] as const;
type CountryPrefix = (typeof COUNTRY_PREFIXES)[number];

export function NewAppointmentModal(props: {
  open: boolean;
  draft: AppointmentDraft | null;
  staff: StaffOption[];
  defaultStaffId?: string;
  busyRanges?: { startLocal: string; endLocal: string }[];
  businessWorkingHours?: BusinessWorkingHour[];
  workingSpans?: WorkingSpansByStaffByDate; // mantido por compatibilidade, mas já não usado para limitar horas
  events?: CalendarEventLike[];
  exceptions?: CalendarExceptionLike[];
  onClose: () => void;
  fetchServicesForStaff: (staffId: string, signal?: AbortSignal) => Promise<ServiceOption[]>;
  onCreate: (payload: {
    staffId: string;
    serviceId: string;
    startLocal: string;
    endLocal: string;
    customerPhoneE164: string;
    customerName?: string;
  }) => Promise<void>;
}) {
  const { open, draft, onClose } = props;

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const [staffId, setStaffId] = useState<string>("");
  const [serviceId, setServiceId] = useState<string>("");

  const [services, setServices] = useState<ServiceOption[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);

  const [editingTime, setEditingTime] = useState(false);
  const [startTime, setStartTime] = useState("10:00");

  const busyRanges = props.busyRanges ?? [];
  const businessWorkingHours = props.businessWorkingHours ?? [];

  const [prefix, setPrefix] = useState<CountryPrefix>("+351");
  const [phoneNational, setPhoneNational] = useState("");
  const [phoneFullE164, setPhoneFullE164] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);

  // defaults ao abrir
  useEffect(() => {
    if (!open || !draft) return;

    const nextStaff = draft.staffId ?? props.defaultStaffId ?? "";
    setStaffId(nextStaff);
    setServiceId("");

    setEditingTime(false);
    setStartTime(hhmmFromLocalNaiveISO(draft.startLocal));

    setPrefix("+351");
    setPhoneNational("");
    setPhoneFullE164("");
    setCustomerName("");
    setPhoneTouched(false);

    setErrorMsg("");
  }, [open, draft, props.defaultStaffId]);

  // fetch services por staff
  useEffect(() => {
    if (!open) return;

    if (!staffId) {
      setServices([]);
      setServiceId("");
      return;
    }

    const ac = new AbortController();
    setServicesLoading(true);

    props
      .fetchServicesForStaff(staffId, ac.signal)
      .then((list) => {
        setServices(list);
        if (serviceId && !list.some((s) => s.id === serviceId)) setServiceId("");
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        console.error("[NewAppointmentModal] services fetch failed:", e);
        setServices([]);
        setServiceId("");
      })
      .finally(() => setServicesLoading(false));

    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, staffId]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) ?? null,
    [serviceId, services]
  );

  const startLocalComputed = useMemo(() => {
    if (!draft) return "";
    return setTimeOnLocalNaiveISO(draft.startLocal, startTime);
  }, [draft, startTime]);

  const endLocalComputed = useMemo(() => {
    if (!draft) return "";
    const baseStart = startLocalComputed || draft.startLocal;
    const dur = selectedService?.durationMin ?? 30;
    return addMinutesLocalNaive(baseStart, dur);
  }, [draft, selectedService?.durationMin, startLocalComputed]);

  const whenLabel = useMemo(() => {
    const s = safeDate2(startLocalComputed);
    if (!s) return "—";
    return fmtDayShort(s).replace(".", "");
  }, [startLocalComputed]);

  const timeRangeLabel = useMemo(() => {
    const s = safeDate2(startLocalComputed);
    const e = safeDate2(endLocalComputed);
    if (!s || !e) return "—";
    return `${pad2(s.getHours())}:${pad2(s.getMinutes())}–${pad2(e.getHours())}:${pad2(e.getMinutes())}`;
  }, [startLocalComputed, endLocalComputed]);

  const phoneE164 = useMemo(() => {
    if (prefix === "Outro…") return phoneFullE164.trim();
    const nat = onlyDigits(phoneNational).slice(0, 9);
    return `${prefix}${nat}`;
  }, [prefix, phoneNational, phoneFullE164]);

  const phoneOk = useMemo(() => {
    if (prefix === "Outro…") return phoneE164.startsWith("+") && phoneE164.length >= 8;
    return onlyDigits(phoneNational).length === 9;
  }, [prefix, phoneE164, phoneNational]);

  const businessSpansForDay = useMemo(() => {
    if (!draft?.startLocal) return [];
    const weekday = localNaiveWeekday(draft.startLocal);
    return normalizeBusinessSpansForDay(businessWorkingHours, weekday);
  }, [businessWorkingHours, draft?.startLocal]);

  const staffOptions: KrSelectOption[] = useMemo(() => {
    const base = props.staff.map((s) => ({ value: s.id, label: s.name }));

    if (!draft) return base;

    const startL = startLocalComputed || draft.startLocal;
    const endL = endLocalComputed || addMinutesLocalNaive(startL, selectedService?.durationMin ?? 30);
    const day = startL.slice(0, 10);

    const evs = props.events ?? [];
    const exs = props.exceptions ?? [];

    // se o horário não cabe no estabelecimento, não mostra ninguém
    if (!fitsInsideAnySpan(startL, endL, businessSpansForDay)) {
      return [];
    }

    return base.filter((opt) => {
      const sid = opt.value;

      // 1) conflitos com marcações já existentes
      for (const e of evs) {
        if (!e?.staffId) continue;
        if (e.staffId !== sid) continue;
        if ((e.status ?? "confirmed") === "cancelled") continue;
        if ((e.startLocal || "").slice(0, 10) !== day) continue;

        if (overlaps(startL, endL, e.startLocal, e.endLocal)) return false;
      }

      // 2) exceções / bloqueios / férias
      for (const ex of exs) {
        if (!ex?.staffId) continue;
        if (ex.staffId !== sid) continue;
        if (overlaps(startL, endL, ex.startsAtLocal, ex.endsAtLocal)) return false;
      }

      return true;
    });
  }, [
    props.staff,
    props.events,
    props.exceptions,
    draft,
    startLocalComputed,
    endLocalComputed,
    selectedService?.durationMin,
    businessSpansForDay,
  ]);

  useEffect(() => {
    if (!open || !draft) return;

    if (staffId && !staffOptions.some((o) => o.value === staffId)) {
      setStaffId("");
      setServiceId("");
    }
  }, [open, draft, staffOptions, staffId]);

  const serviceOptions: KrSelectOption[] = useMemo(
    () => services.map((s) => ({ value: s.id, label: s.name, right: `${s.durationMin} min` })),
    [services]
  );

  const timeOptions = useMemo(() => {
    const base = makeTimeOptions(10);

    if (!draft) return base;
    if (!businessSpansForDay.length) return [];

    const dur = selectedService?.durationMin ?? 0;

    return base.filter((opt) => {
      const slotStart = setTimeOnLocalNaiveISO(draft.startLocal, opt.value);
      const slotEnd = dur ? addMinutesLocalNaive(slotStart, dur) : slotStart;

      // 1) tem de caber num span do estabelecimento
      if (!fitsInsideAnySpan(slotStart, slotEnd, businessSpansForDay)) return false;

      // 2) não pode sobrepor busyRanges do draft atual
      for (const r of busyRanges) {
        if (overlaps(slotStart, slotEnd, r.startLocal, r.endLocal)) return false;
      }

      return true;
    });
  }, [draft, busyRanges, selectedService?.durationMin, businessSpansForDay]);

  useEffect(() => {
    if (!open || !draft) return;
    if (!timeOptions.length) return;

    const exists = timeOptions.some((o) => o.value === startTime);
    if (!exists) {
      setStartTime(timeOptions[0].value);
    }
  }, [open, draft, timeOptions, startTime]);

  const prefixOptions: KrSelectOption[] = useMemo(
    () => COUNTRY_PREFIXES.map((p) => ({ value: p, label: p })),
    []
  );

  if (!open || !draft) return null;

  const name = customerName.trim();
  const canCreate =
    !!staffId &&
    !!serviceId &&
    phoneOk &&
    !!name &&
    !busy &&
    !servicesLoading &&
    !!timeOptions.length;

  async function handleCreate() {
    if (!canCreate) return;

    setBusy(true);
    setErrorMsg("");

    try {
      await props.onCreate({
        staffId,
        serviceId,
        startLocal: startLocalComputed,
        endLocal: endLocalComputed,
        customerPhoneE164: phoneE164,
        customerName: name || undefined,
      });
      onClose();
    } catch (e: any) {
      setErrorMsg(e?.message || "Falha a criar marcação");
    } finally {
      setBusy(false);
    }
  }

  return (
    <KrModal open={open} onClose={onClose} ariaLabel="Nova marcação" maxWidth={560}>
      <KrModalHeader
        title="Nova marcação"
        right={
          <KrButton size="sm" variant="ghost" onClick={onClose} aria-label="Fechar">
            ✕
          </KrButton>
        }
      />

      <KrModalBody gutter={20}>
        <div className="krNA">
          <div className="krNA__timeBlock">
            <div className="krNA__timeLabel">Horário</div>

            <div className="krNA__timeLine">
              <div className="krNA__timeDay">{whenLabel}</div>

              <div className="krNA__timeRight">
                <div className="krNA__timeRange">{timeRangeLabel}</div>

                <KrButton
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditingTime((v) => !v)}
                  disabled={busy}
                >
                  {editingTime ? "Ok" : "Alterar hora"}
                </KrButton>
              </div>
            </div>

            {editingTime ? (
              <div className="krNA__timeRow">
                <KrField label="Hora de início">
                  <KrSelect
                    portal={false}
                    value={startTime}
                    options={timeOptions}
                    onChange={(v) => setStartTime(v)}
                    disabled={busy || timeOptions.length === 0}
                    placeholder={timeOptions.length ? "Escolher hora…" : "Sem horário para este dia"}
                  />
                </KrField>
              </div>
            ) : null}
          </div>

          <div className="krNA__grid">
            <KrField label="Staff">
              <KrSelect
                portal={false}
                value={staffId}
                options={staffOptions}
                onChange={(v) => setStaffId(v)}
                disabled={busy}
                placeholder="Selecionar…"
              />
            </KrField>

            <KrField label="Serviço">
              <KrSelect
                portal={false}
                value={serviceId}
                options={serviceOptions}
                onChange={(v) => setServiceId(v)}
                disabled={busy || !staffId || servicesLoading}
                placeholder={servicesLoading ? "A carregar…" : "Selecionar…"}
              />
            </KrField>

            <div className="krNA__span2">
              <KrField label="Nome do cliente">
                <KrInput
                  placeholder="Nome do cliente"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  disabled={busy}
                />
              </KrField>
            </div>

            <div className="krNA__span2">
              <KrField label="Telemóvel">
                <div className={`krNA__phone ${phoneTouched && !phoneOk ? "krNA__phone--bad" : ""}`}>
                  <div className="krNA__prefixWrap">
                    <KrSelect
                      portal={true}
                      value={prefix}
                      options={prefixOptions}
                      onChange={(v) => setPrefix(v as CountryPrefix)}
                      disabled={busy}
                      placeholder="+351"
                    />
                  </div>

                  {prefix !== "Outro…" ? (
                    <input
                      className="krNA__phoneInput"
                      placeholder="9XXXXXXXX"
                      inputMode="numeric"
                      value={phoneNational}
                      onChange={(e) => {
                        setPhoneTouched(true);
                        setPhoneNational(onlyDigits(e.target.value).slice(0, 9));
                      }}
                      disabled={busy}
                    />
                  ) : (
                    <input
                      className="krNA__phoneInput"
                      placeholder="+3519XXXXXXXX"
                      value={phoneFullE164}
                      onChange={(e) => {
                        setPhoneTouched(true);
                        setPhoneFullE164(e.target.value);
                      }}
                      disabled={busy}
                    />
                  )}
                </div>
              </KrField>
            </div>
          </div>

          {errorMsg ? (
            <div className="krNA__error" role="alert">
              {errorMsg}
            </div>
          ) : null}

          <div className="krNA__actions">
            <KrButton variant="default" onClick={onClose} disabled={busy} fullWidth>
              Fechar
            </KrButton>

            <KrButton variant="primary" onClick={handleCreate} disabled={!canCreate} fullWidth>
              {busy ? "A criar…" : "Criar"}
            </KrButton>
          </div>
        </div>

        <style jsx>{`
          .krNA {
            display: grid;
            gap: 16px;
          }

          .krNA__timeBlock {
            padding: 4px 2px 0;
          }

          .krNA__timeLabel {
            font-size: 11px;
            font-weight: 650;
            color: var(--muted);
            margin: 2px 0 8px;
          }

          .krNA__timeLine {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 12px 14px;
            border: 1px solid var(--border);
            background: var(--panel2);
            border-radius: 16px;
          }

          .krNA__timeDay {
            font-size: 12px;
            font-weight: 750;
            color: var(--muted);
            text-transform: lowercase;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .krNA__timeRight {
            display: flex;
            align-items: center;
            gap: 10px;
            flex: 0 0 auto;
          }

          .krNA__timeRange {
            font-size: 14px;
            font-weight: 900;
            color: var(--text);
            letter-spacing: -0.2px;
            white-space: nowrap;
          }

          .krNA__timeRow {
            margin-top: 12px;
          }

          .krNA__grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 18px 14px;
            align-items: start;
          }

          .krNA__grid > * {
            min-width: 0;
          }

          .krNA :global(.krF__label),
          .krNA :global(.krField__label),
          .krNA :global(label) {
            display: block;
            margin-bottom: 8px;
            line-height: 1.15;
          }

          .krNA :global(input),
          .krNA :global(.krS__btn) {
            min-height: 42px;
          }

          .krNA__span2 {
            grid-column: 1 / -1;
            min-width: 0;
          }

          .krNA__span2 :global(input) {
            width: 100%;
            max-width: 100%;
            box-sizing: border-box;
          }

          .krNA__phone {
            display: flex;
            align-items: stretch;
            height: 44px;
            border-radius: 16px;
            border: 1px solid var(--border);
            background: var(--panel2);
            overflow: visible;
          }

          .krNA__phone--bad {
            border-color: color-mix(in srgb, #ef4444 35%, var(--border));
          }

          .krNA__prefixWrap :global(.krS__label) {
            display: none;
          }

          .krNA__prefixWrap {
            width: 110px;
            border-right: 1px solid var(--border);
            display: flex;
            align-items: stretch;
            padding: 0;
          }

          .krNA__prefixWrap :global(.krS__btn) {
            height: 100%;
            border: 0;
            border-radius: 0;
            background: transparent;
            padding: 0 12px;
          }

          .krNA__phoneInput {
            flex: 1;
            height: 100%;
            padding: 0 12px;
            border: 0;
            outline: none;
            background: transparent;
            color: var(--text);
            font-weight: 600;
            font-size: 13px;
          }

          .krNA__phoneInput::placeholder {
            color: var(--muted);
            font-weight: 600;
          }

          .krNA__actions {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            margin-top: 2px;
          }

          @media (max-width: 720px) {
            .krNA__grid {
              grid-template-columns: 1fr;
            }

            .krNA__actions {
              grid-template-columns: 1fr;
            }
          }

          .krNA__error {
            border: 1px solid color-mix(in srgb, #ef4444 35%, var(--border));
            background: color-mix(in srgb, #ef4444 12%, var(--panel2));
            color: var(--text);
            border-radius: 14px;
            padding: 10px 12px;
            font-size: 12px;
            font-weight: 650;
          }
        `}</style>
      </KrModalBody>
    </KrModal>
  );
}