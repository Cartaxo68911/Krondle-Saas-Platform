"use client";
import StaffAlertModal from "@/components/admin/staff/StaffAlertModal";
import { useEffect, useMemo, useState } from "react";
import { KrSectionCard } from "@/components/ui/KrSectionCard";
import { KrButton } from "@/components/ui/KrButton";
import { KrInput } from "@/components/ui/KrInput";

import {
  getAdminStaff,
  createAdminStaff,
  updateAdminStaff,
  deleteAdminStaff,
  uploadAdminStaffAvatar,
  deleteAdminStaffAvatar,
  type AdminStaffDTO as Staff,
} from "@/lib/api/endpoints/admin/staff";
import {
  getAdminServices,
  type AdminServiceDTO,
} from "@/lib/api/endpoints/admin/services";
import { setAdminStaffServices } from "@/lib/api/endpoints/admin/assignments";

import StaffTable from "../../../components/admin/staff/StaffTable";
import StaffModal from "../../../components/admin/staff/StaffModal";
import StaffDeleteModal from "../../../components/admin/staff/StaffDeleteModal";

type LoadState = "idle" | "loading" | "error";

type StaffSubmitValues = {
  name: string;
  active?: boolean;
  color_hex?: string | null;
  email: string;
  phone_e164: string;
  title: string;
  notes?: string | null;
  service_ids: string[];
  avatar_file?: File | null;
  remove_avatar?: boolean;
};

export default function AdminStaffPage() {
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertMessage, setAlertMessage] = useState("");
  const [state, setState] = useState<LoadState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Staff[]>([]);
  const [services, setServices] = useState<AdminServiceDTO[]>([]);

  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<Staff | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Staff | null>(null);
  const [deleteBlockedOpen, setDeleteBlockedOpen] = useState(false);
  const [blockedStaffName, setBlockedStaffName] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  async function load(signal?: AbortSignal) {
    setState("loading");
    setError(null);

    try {
      const [staffData, servicesData] = await Promise.all([
        getAdminStaff({ signal }),
        getAdminServices({ signal }),
      ]);

      setItems(staffData);
      setServices(servicesData);
      setState("idle");
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      setError(e?.message ?? "Erro ao carregar staff");
      setState("error");
    }
  }

  useEffect(() => {
    const ac = new AbortController();
    load(ac.signal);
    return () => ac.abort();
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return items.filter((s) =>
      `${s.name} ${s.email ?? ""} ${s.phone_e164 ?? ""}`.toLowerCase().includes(q)
    );
  }, [items, query]);

  async function onCreate(values: StaffSubmitValues) {
    try {
      const { service_ids, avatar_file, remove_avatar, ...staffPayload } = values;

      const created = await createAdminStaff(staffPayload);

      await setAdminStaffServices({
        staff_id: created.id,
        service_ids,
      });

      let finalStaff = created;

      if (avatar_file instanceof File) {
        finalStaff = await uploadAdminStaffAvatar(created.id, avatar_file);
      }

      setItems((prev) => [finalStaff, ...prev]);
      setCreateOpen(false);
    } catch (e: any) {
      const msg = e?.message ?? "Erro ao criar colaborador";
      setAlertMessage(msg);
      setAlertOpen(true);
    }
  }

  async function onEdit(values: StaffSubmitValues) {
    if (!edit) return;

    try {
      const { service_ids, avatar_file, remove_avatar, ...staffPayload } = values;

      let finalStaff = await updateAdminStaff(edit.id, staffPayload);

      await setAdminStaffServices({
        staff_id: edit.id,
        service_ids,
      });

      if (avatar_file instanceof File) {
        finalStaff = await uploadAdminStaffAvatar(edit.id, avatar_file);
      } else if (remove_avatar) {
        finalStaff = await deleteAdminStaffAvatar(edit.id);
      }

      setItems((prev) => prev.map((x) => (x.id === edit.id ? finalStaff : x)));
      setEdit(null);
    } catch (e: any) {
      const msg = e?.message ?? "Erro ao editar colaborador";
      setAlertMessage(msg);
      setAlertOpen(true);
    }
  }

  function onDelete(staff: Staff) {
    setDeleteTarget(staff);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;

    setDeleteBusy(true);

    try {
      await deleteAdminStaff(deleteTarget.id);

      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));

      setDeleteTarget(null);
    } catch (e: any) {
      const msg = e?.message ?? "Erro ao eliminar colaborador";

      if (msg.includes("marcações futuras")) {
        setBlockedStaffName(deleteTarget.name);
        setDeleteTarget(null);
        setDeleteBlockedOpen(true);
        return;
      }

      console.error(e);
      setBlockedStaffName(deleteTarget.name);
      setDeleteTarget(null);
      setDeleteBlockedOpen(true);
    } finally {
      setDeleteBusy(false);
    }
  }
  
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div>
        <h1 style={{ fontSize: 28, fontWeight: 900 }}>Staff</h1>
        
      </div>

      <KrSectionCard
        title="Colaboradores"
        right={
          <div style={{ display: "flex", gap: 10 }}>
            <KrInput
              placeholder="Pesquisar..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <KrButton variant="primary" onClick={() => setCreateOpen(true)}>
              + Novo
            </KrButton>
          </div>
        }
      >
        {state === "loading" && <div>A carregar…</div>}
        {state === "error" && <div>{error}</div>}
        {state === "idle" && (
          <StaffTable items={filtered} onEdit={setEdit} onDelete={onDelete} />
        )}
      </KrSectionCard>

      <StaffModal
        open={createOpen}
        mode="create"
        allStaff={items}
        allServices={services}
        onClose={() => setCreateOpen(false)}
        onSubmit={onCreate}
      />

      {edit && (
        <StaffModal
          open={!!edit}
          mode="edit"
          initial={edit}
          allStaff={items}
          allServices={services}
          onClose={() => setEdit(null)}
          onSubmit={onEdit}
        />
      )}

      <StaffDeleteModal
        open={!!deleteTarget}
        mode="confirm"
        staffName={deleteTarget?.name ?? ""}
        busy={deleteBusy}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <StaffDeleteModal
        open={deleteBlockedOpen}
        mode="blocked"
        staffName={blockedStaffName}
        onClose={() => setDeleteBlockedOpen(false)}
      />
      <StaffAlertModal
        open={alertOpen}
        message={alertMessage}
        onClose={() => setAlertOpen(false)}
      />
    </div>
  );
}