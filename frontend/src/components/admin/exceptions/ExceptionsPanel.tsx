"use client";

import { useEffect, useMemo, useState } from "react";
import { KrSectionCard } from "@/components/ui/KrSectionCard";
import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import { KrButton } from "@/components/ui/KrButton";
import { ExceptionDeleteModal } from "./ExceptionDeleteModal";
import { ExceptionCreateModal } from "./ExceptionCreateModal";

import { getAdminStaff, type AdminStaffDTO as Staff } from "@/lib/api/endpoints/admin/staff";
import {
  getAdminExceptions,
  createAdminException,
  updateAdminException,
  deleteAdminException,
  type AdminExceptionDTO,
  type AdminExceptionType,
} from "@/lib/api/endpoints/admin/exception";

import { ExceptionsList } from "./ExceptionsList";
import { ExceptionEditModal } from "./ExceptionEditModal";
import { Toast } from "./Toast";
import { toLocalNaiveISO } from "./exceptions.utils";
import styles from "./Exceptions.module.css";

type LoadState = "idle" | "loading" | "error";
type TargetMode = "business" | "staff";

export default function ExceptionsPanel(props: { hideHeader?: boolean }) {
  const [state, setState] = useState<LoadState>("idle");
  const [error, setError] = useState<string | null>(null);

  const [staff, setStaff] = useState<Staff[]>([]);
  const [staffId, setStaffId] = useState("");
  const [targetMode, setTargetMode] = useState<TargetMode>("staff");

  const [items, setItems] = useState<AdminExceptionDTO[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editItem, setEditItem] = useState<AdminExceptionDTO | null>(null);
  const [deleteItem, setDeleteItem] = useState<AdminExceptionDTO | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    setState("loading");
    setError(null);

    getAdminStaff({ signal: ac.signal })
      .then((st) => {
        const activeStaff = st.filter((s) => s.active);
        setStaff(activeStaff);
        setState("idle");
        if (activeStaff.length && !staffId) setStaffId(activeStaff[0].id);
      })
      .catch((e: any) => {
        if (e?.name === "AbortError") return;
        setError(e?.message ?? "Erro ao carregar staff");
        setState("error");
      });

    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const staffOptions: KrSelectOption[] = useMemo(
    () => staff.map((s) => ({ value: s.id, label: s.name })),
    [staff]
  );

  function showToast(kind: "ok" | "err", text: string) {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 2200);
  }

  useEffect(() => {
    if (targetMode === "staff" && !staffId) {
      setItems([]);
      return;
    }

    setError(null);
    setToast(null);

    const ac = new AbortController();
    setLoadingItems(true);

    getAdminExceptions({
      target: targetMode,
      staff_id: targetMode === "staff" ? staffId : undefined,
      signal: ac.signal,
    })
      .then((list) => {
        const sorted = [...(list ?? [])].sort((a, b) => {
          const ta = new Date(a.starts_at).getTime();
          const tb = new Date(b.starts_at).getTime();
          return tb - ta;
        });
        setItems(sorted);
      })
      .catch((e: any) => {
        if (e?.name === "AbortError") return;
        setError(e?.message ?? "Erro ao carregar exceções");
        setItems([]);
      })
      .finally(() => setLoadingItems(false));

    return () => ac.abort();
  }, [staffId, targetMode]);

  async function handleCreate(payload: {
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    type: AdminExceptionType;
    reason: string;
  }) {
    if (creating) return;
    if (targetMode === "staff" && !staffId) return;

    const startsLocal = toLocalNaiveISO(payload.startDate, payload.startTime);
    const endsLocal = toLocalNaiveISO(payload.endDate, payload.endTime);

    if (new Date(endsLocal).getTime() <= new Date(startsLocal).getTime()) {
      setError("O fim tem de ser depois do início.");
      return;
    }

    setCreating(true);
    setError(null);

    try {
      const created = await createAdminException({
        staff_id: targetMode === "staff" ? staffId : null,
        starts_at_local: startsLocal,
        ends_at_local: endsLocal,
        reason: payload.reason?.trim() || null,
        type: payload.type,
      });

      const next = [created, ...items].sort(
        (a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime()
      );

      setItems(next);
      setCreateOpen(false);
      showToast("ok", "Guardado ✅");
    } catch (e: any) {
      const msg = e?.message ?? "Erro ao criar exceção";
      setError(msg);
      showToast("err", msg);
    } finally {
      setCreating(false);
    }
  }

  function openEdit(it: AdminExceptionDTO) {
    setEditItem(it);
    setEditOpen(true);
  }

  function closeEdit() {
    setEditOpen(false);
    setEditItem(null);
  }

  async function handleSaveEdit(patch: {
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    type: AdminExceptionType;
    reason: string;
  }) {
    if (!editItem) return;

    const startsLocal = toLocalNaiveISO(patch.startDate, patch.startTime);
    const endsLocal = toLocalNaiveISO(patch.endDate, patch.endTime);

    if (new Date(endsLocal).getTime() <= new Date(startsLocal).getTime()) {
      setError("O fim tem de ser depois do início.");
      return;
    }

    setError(null);

    try {
      const updated = await updateAdminException(editItem.id, {
        starts_at_local: startsLocal,
        ends_at_local: endsLocal,
        reason: patch.reason?.trim() || null,
        type: patch.type,
      });

      const next = items
        .map((x) => (x.id === updated.id ? updated : x))
        .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime());

      setItems(next);
      closeEdit();
      showToast("ok", "Atualizado ✅");
    } catch (e: any) {
      const msg = e?.message ?? "Erro ao atualizar exceção";
      setError(msg);
      showToast("err", msg);
    }
  }

  function requestDelete(it: AdminExceptionDTO) {
    setDeleteItem(it);
  }

  async function confirmDelete() {
    if (!deleteItem) return;

    try {
      await deleteAdminException(deleteItem.id);
      setItems((prev) => prev.filter((x) => x.id !== deleteItem.id));
      showToast("ok", "Removido ✅");
    } catch (e: any) {
      const msg = e?.message ?? "Erro ao remover exceção";
      setError(msg);
      showToast("err", msg);
    } finally {
      setDeleteItem(null);
    }
  }

  const staffName = useMemo(
    () => staff.find((s) => s.id === staffId)?.name ?? "",
    [staff, staffId]
  );

  return (
    <div className={styles.page}>
      <Toast message={toast} />

      {!props.hideHeader && (
        <div className={styles.hero}>
          <h1 className={styles.title}>Exceções</h1>
        </div>
      )}

      <KrSectionCard>
        <div className={styles.content}>
          <div className={styles.toolbar}>
            <div className={styles.toolbarLeft}>
              <div className={styles.toolbarLabelInline}>Gerir exceções de</div>

              <div className={styles.tabs} role="tablist" aria-label="Escopo das exceções">
                <button
                  type="button"
                  role="tab"
                  aria-selected={targetMode === "business"}
                  className={`${styles.tab} ${targetMode === "business" ? styles.tabActive : ""}`}
                  onClick={() => setTargetMode("business")}
                >
                  Estabelecimento
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={targetMode === "staff"}
                  className={`${styles.tab} ${targetMode === "staff" ? styles.tabActive : ""}`}
                  onClick={() => setTargetMode("staff")}
                >
                  Colaborador
                </button>
              </div>

              {targetMode === "staff" && (
                <div className={styles.staffSelect}>
                  <KrSelect
                    value={staffId}
                    options={staffOptions}
                    onChange={(v) => setStaffId(v)}
                    placeholder={state === "loading" ? "A carregar…" : "Selecionar colaborador…"}
                    disabled={state === "loading" || !staffOptions.length}
                    portal={true}
                  />
                </div>
              )}
            </div>

            <div className={styles.toolbarRight}>
              <div className={styles.desktopCreateButton}>
                <KrButton
                  variant="primary"
                  onClick={() => setCreateOpen(true)}
                  disabled={targetMode === "staff" && !staffId}
                >
                  Adicionar exceção
                </KrButton>
              </div>
            </div>
          </div>

          {error ? <div className={styles.error}>{error}</div> : null}

          <ExceptionsList
            loading={loadingItems}
            items={items}
            onEdit={openEdit}
            onDelete={requestDelete}
          />

          <ExceptionCreateModal
            open={createOpen}
            targetMode={targetMode}
            staffName={staffName}
            creating={creating}
            onClose={() => setCreateOpen(false)}
            onCreate={handleCreate}
          />

          <ExceptionEditModal
            open={editOpen}
            item={editItem}
            targetMode={targetMode}
            onClose={closeEdit}
            onSave={handleSaveEdit}
          />

          <ExceptionDeleteModal
            open={!!deleteItem}
            item={deleteItem}
            onCancel={() => setDeleteItem(null)}
            onConfirm={confirmDelete}
          />
        </div>
      </KrSectionCard>

        <button
          type="button"
          className={styles.mobileFab}
          onClick={() => setCreateOpen(true)}
          disabled={targetMode === "staff" && !staffId}
          aria-label="Adicionar exceção"
          title="Adicionar exceção"
        >
          +
        </button>
    </div>
  );
}