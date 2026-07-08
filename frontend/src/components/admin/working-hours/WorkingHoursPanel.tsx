"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./WorkingHours.module.css";

import { KrSectionCard } from "@/components/ui/KrSectionCard";
import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import { KrButton } from "@/components/ui/KrButton";

import { getAdminStaff, type AdminStaffDTO as Staff } from "@/lib/api/endpoints/admin/staff";
import {
  getAdminBusinessWorkingHours,
  getAdminWorkingHours,
  setAdminBusinessWorkingHoursBulk,
  setAdminWorkingHoursBulk,
  type AdminBusinessWorkingHoursDTO,
  type AdminWorkingHoursDTO,
  type AdminWorkingHoursRowIn,
} from "@/lib/api/endpoints/admin/workinghours";
import { randomId } from "@/lib/utils/randomId";

import WorkingHoursWeeklyGrid from "./WorkingHoursWeeklyGrid";

type LoadState = "idle" | "loading" | "error";
type TargetMode = "business" | "staff";
export type RowUI = AdminWorkingHoursRowIn & { _id: string };

declare global {
  interface Window {
    __krondleAvailabilityDirty?: boolean;
  }
}

export const WEEKDAYS_PT = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
];

function toHHMM(t: string) {
  return (t || "").slice(0, 5);
}

function deepEqualRows(a: RowUI[], b: RowUI[]) {
  if (a.length !== b.length) return false;

  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x.weekday !== y.weekday) return false;
    if (x.start_time !== y.start_time) return false;
    if (x.end_time !== y.end_time) return false;
  }

  return true;
}

function rowsWithinBusinessHours(businessRows: RowUI[], staffRows: RowUI[]) {
  const byDay: Record<number, Array<{ start: string; end: string }>> = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
  };

  for (const r of businessRows) {
    byDay[r.weekday].push({ start: r.start_time, end: r.end_time });
  }

  for (const day of Object.keys(byDay)) {
    byDay[Number(day)].sort((a, b) => a.start.localeCompare(b.start));
  }

  for (const r of staffRows) {
    const spans = byDay[r.weekday] || [];
    if (!spans.length) {
      return `O estabelecimento não tem horário definido para ${WEEKDAYS_PT[r.weekday]}.`;
    }

    const fits = spans.some((sp) => r.start_time >= sp.start && r.end_time <= sp.end);
    if (!fits) {
      return `O horário em ${WEEKDAYS_PT[r.weekday]} (${r.start_time}–${r.end_time}) está fora do horário do estabelecimento.`;
    }
  }

  return null;
}

function mapDtoRows(list: Array<AdminBusinessWorkingHoursDTO | AdminWorkingHoursDTO>): RowUI[] {
  return (list || [])
    .map((x) => ({
      _id: randomId(),
      weekday: x.weekday,
      start_time: toHHMM(x.start_time),
      end_time: toHHMM(x.end_time),
    }))
    .sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
}

export default function WorkingHoursPanel(props: { hideHeader?: boolean }) {
  const [state, setState] = useState<LoadState>("idle");
  const [error, setError] = useState<string | null>(null);

  const [staff, setStaff] = useState<Staff[]>([]);
  const [staffId, setStaffId] = useState("");
  const [mode, setMode] = useState<TargetMode>("business");

  const [businessRows, setBusinessRows] = useState<RowUI[]>([]);
  const businessBaseRef = useRef<RowUI[]>([]);
  const [loadingBusiness, setLoadingBusiness] = useState(false);
  const [savingBusiness, setSavingBusiness] = useState(false);

  const [staffRows, setStaffRows] = useState<RowUI[]>([]);
  const staffBaseRef = useRef<RowUI[]>([]);
  const [loadingStaffRows, setLoadingStaffRows] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    setState("loading");
    setError(null);

    getAdminStaff({ signal: ac.signal })
      .then((st) => {
        setStaff(st);
        setState("idle");

        const activeStaff = st.filter((s) => s.active);
        if (activeStaff.length) setStaffId(activeStaff[0].id);
        else setStaffId("");
      })
      .catch((e: unknown) => {
        const err = e as { name?: string; message?: string };
        if (err?.name === "AbortError") return;
        setError(err?.message ?? "Erro ao carregar staff");
        setState("error");
      });

    return () => ac.abort();
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    setLoadingBusiness(true);

    getAdminBusinessWorkingHours({ signal: ac.signal })
      .then((list) => {
        const r = mapDtoRows(list);
        setBusinessRows(r);
        businessBaseRef.current = [...r];
      })
      .catch((e: unknown) => {
        const err = e as { name?: string; message?: string };
        if (err?.name === "AbortError") return;
        setError(err?.message ?? "Erro ao carregar horário do estabelecimento");
        setBusinessRows([]);
        businessBaseRef.current = [];
      })
      .finally(() => setLoadingBusiness(false));

    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (!staffId) {
      setStaffRows([]);
      staffBaseRef.current = [];
      return;
    }

    const ac = new AbortController();
    setLoadingStaffRows(true);

    getAdminWorkingHours({ staff_id: staffId, signal: ac.signal })
      .then((list) => {
        const r = mapDtoRows(list);
        setStaffRows(r);
        staffBaseRef.current = [...r];
      })
      .catch((e: unknown) => {
        const err = e as { name?: string; message?: string };
        if (err?.name === "AbortError") return;
        setError(err?.message ?? "Erro ao carregar horários do colaborador");
        setStaffRows([]);
        staffBaseRef.current = [];
      })
      .finally(() => setLoadingStaffRows(false));

    return () => ac.abort();
  }, [staffId]);

  const staffOptions: KrSelectOption[] = useMemo(
    () =>
      staff
        .filter((s) => s.active)
        .map((s) => ({ value: s.id, label: s.name })),
    [staff]
  );

  const rows = mode === "business" ? businessRows : staffRows;
  const setRows = mode === "business" ? setBusinessRows : setStaffRows;

  const dirtyBusiness = !deepEqualRows(businessBaseRef.current, businessRows);
  const dirtyStaff = !deepEqualRows(staffBaseRef.current, staffRows);
  const dirtyCurrent = mode === "business" ? dirtyBusiness : dirtyStaff;
  const dirtyAny = dirtyBusiness || dirtyStaff;
  const hasPendingElsewhere = mode === "business" ? dirtyStaff : dirtyBusiness;

  const loading = mode === "business" ? loadingBusiness : loadingStaffRows;
  const saving = mode === "business" ? savingBusiness : savingStaff;

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__krondleAvailabilityDirty = dirtyAny;

    return () => {
      window.__krondleAvailabilityDirty = false;
    };
  }, [dirtyAny]);

  useEffect(() => {
    if (!dirtyAny || typeof window === "undefined") return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirtyAny]);

  const byDay = useMemo(() => {
    const map: Record<number, RowUI[]> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
    };

    for (const r of rows) map[r.weekday].push(r);

    for (const wd of Object.keys(map)) {
      map[Number(wd)].sort((a, b) => a.start_time.localeCompare(b.start_time));
    }

    return map;
  }, [rows]);

  const localValidationError = useMemo(() => {
    for (const r of rows) {
      if (!r.start_time || !r.end_time) return "Há linhas com horas vazias.";
      if (r.end_time <= r.start_time) return "Há linhas onde o fim é inferior ou igual ao início.";
    }

    if (mode === "staff") {
      const outside = rowsWithinBusinessHours(businessRows, staffRows);
      if (outside) return outside;
    }

    return null;
  }, [rows, mode, businessRows, staffRows]);

  function addRow(weekday: number) {
    setRows((prev) => {
      const next = [
        ...prev,
        { _id: randomId(), weekday, start_time: "09:00", end_time: "18:00" },
      ];

      return next.sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
    });
  }

  function updateRow(weekday: number, idx: number, patch: Partial<RowUI>) {
    setRows((prev) => {
      const dayRows = prev.filter((r) => r.weekday === weekday);
      const others = prev.filter((r) => r.weekday !== weekday);

      const target = dayRows[idx];
      if (!target) return prev;

      dayRows[idx] = { ...target, ...patch };

      return [...others, ...dayRows].sort(
        (a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)
      );
    });
  }

  function removeRow(weekday: number, idx: number) {
    setRows((prev) => {
      const dayRows = prev.filter((r) => r.weekday === weekday);
      const others = prev.filter((r) => r.weekday !== weekday);
      dayRows.splice(idx, 1);

      return [...others, ...dayRows].sort(
        (a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)
      );
    });
  }

  function handleStaffChange(nextStaffId: string) {
    if (nextStaffId === staffId) return;

    if (dirtyCurrent) {
      const shouldContinue = window.confirm(
        "Tem alterações por guardar para este colaborador. Se mudar agora, essas alterações serão perdidas. Pretende continuar?"
      );

      if (!shouldContinue) return;
    }

    setStaffId(nextStaffId);
  }

  async function saveCurrent() {
    if (saving) return;
    if (mode === "staff" && !staffId) return;

    if (localValidationError) {
      setError(localValidationError);
      return;
    }

    setError(null);

    try {
      if (mode === "business") {
        setSavingBusiness(true);

        await setAdminBusinessWorkingHoursBulk({
          rows: businessRows.map(({ _id, ...rest }) => rest),
        });

        businessBaseRef.current = [...businessRows];
      } else {
        setSavingStaff(true);

        await setAdminWorkingHoursBulk({
          staff_id: staffId,
          rows: staffRows.map(({ _id, ...rest }) => rest),
        });

        staffBaseRef.current = [...staffRows];
      }
    } catch (e: unknown) {
      const err = e as { message?: string };
      setError(err?.message ?? "Erro ao guardar horários");
    } finally {
      setSavingBusiness(false);
      setSavingStaff(false);
    }
  }

  const saveDockTitle = dirtyCurrent
    ? mode === "business"
      ? "Tem alterações por guardar no estabelecimento"
      : "Tem alterações por guardar neste colaborador"
    : mode === "business"
      ? "Tem alterações por guardar noutro colaborador"
      : "Tem alterações por guardar no estabelecimento";

  const saveDockHint = dirtyCurrent
    ? "Guarde antes de sair da página ou atualizar o browser."
    : mode === "business"
      ? "Volte ao colaborador onde editou para guardar essas alterações."
      : "Volte ao estabelecimento para guardar essas alterações.";

  return (
    <div className={styles.page}>
      {!props.hideHeader && (
        <div className={styles.hero}>
          <h1 className={styles.title}>Horários</h1>
        </div>
      )}

      <KrSectionCard>
        <div className={styles.content}>
          <div className={styles.toolbar}>
            <div className={styles.toolbarLeft}>
              <div className={styles.toolbarLabelInline}>Editar horários de</div>

              <div className={styles.tabs} role="tablist" aria-label="Escopo dos horários">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "business"}
                  className={`${styles.tab} ${mode === "business" ? styles.tabActive : ""}`}
                  onClick={() => setMode("business")}
                >
                  Estabelecimento
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "staff"}
                  className={`${styles.tab} ${mode === "staff" ? styles.tabActive : ""}`}
                  onClick={() => setMode("staff")}
                >
                  Colaborador
                </button>
              </div>

              {mode === "staff" && (
                <div className={styles.staffSelect}>
                  <KrSelect
                    value={staffId}
                    options={staffOptions}
                    onChange={handleStaffChange}
                    placeholder={state === "loading" ? "A carregar…" : "Selecionar colaborador…"}
                    disabled={state === "loading" || !staffOptions.length}
                    portal={true}
                  />
                </div>
              )}
            </div>
          </div>

          {(dirtyCurrent || hasPendingElsewhere) && (
            <div className={styles.saveDock}>
              <div className={styles.saveDockCopy}>
                <div className={styles.saveDockTitle}>{saveDockTitle}</div>
                <div className={styles.saveDockHint}>{saveDockHint}</div>
              </div>

              {dirtyCurrent ? (
                <div className={styles.saveDockActions}>
                  <KrButton
                    variant="primary"
                    onClick={saveCurrent}
                    disabled={saving || loading || (mode === "staff" && !staffId) || !dirtyCurrent}
                  >
                    {saving ? "A guardar…" : "Guardar alterações"}
                  </KrButton>
                </div>
              ) : null}
            </div>
          )}

          {error ? <div className={styles.error}>{error}</div> : null}

          {loading ? (
            <div className={styles.loading}>A carregar horários…</div>
          ) : (
            <WorkingHoursWeeklyGrid
              mode={mode}
              rowsByDay={byDay}
              businessRows={businessRows}
              onAddRow={addRow}
              onUpdateRow={updateRow}
              onRemoveRow={removeRow}
            />
          )}
        </div>
      </KrSectionCard>
    </div>
  );
}