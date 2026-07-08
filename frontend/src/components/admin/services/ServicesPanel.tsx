"use client";

import { getStaffAvatarUrl } from "@/lib/staffAvatar";
import { getAdminServiceStaff } from "@/lib/api/endpoints/admin/assignments";
import { useEffect, useMemo, useState } from "react";
import { KrSectionCard } from "@/components/ui/KrSectionCard";
import { KrInput } from "@/components/ui/KrInput";
import { KrButton } from "@/components/ui/KrButton";

import {
  getAdminServices,
  createAdminService,
  updateAdminService,
  deleteAdminService,
  type AdminServiceDTO as Service,
  type AdminServiceCreateDTO,
  type AdminServiceUpdateDTO,
} from "@/lib/api/endpoints/admin/services";

import ServiceModal from "./ServicesModal";
import ServiceDeleteModal from "./ServiceDeleteModel";

type LoadState = "idle" | "loading" | "error";

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

function getInitials(name: string) {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "—";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();

  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export default function ServicesPanel() {
  const [serviceStaffMap, setServiceStaffMap] = useState<
    Record<string, Array<{ id: string; name: string; avatar_path?: string | null }>>
  >({});

  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [state, setState] = useState<LoadState>("idle");
  const [error, setError] = useState<string | null>(null);

  const [items, setItems] = useState<Service[]>([]);
  const [query, setQuery] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<Service | null>(null);

  async function load(signal?: AbortSignal) {
    setState("loading");
    setError(null);

    try {
      const data = await getAdminServices({ signal });
      setItems(data);
      setState("idle");
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      setError(e?.message ?? "Erro ao carregar serviços");
      setState("error");
    }
  }

  useEffect(() => {
    const ac = new AbortController();
    load(ac.signal);
    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (!items.length) {
      setServiceStaffMap({});
      return;
    }

    const ac = new AbortController();

    Promise.all(
      items.map(async (service) => {
        try {
          const dto = await getAdminServiceStaff({
            service_id: service.id,
            signal: ac.signal,
          });

          return [service.id, dto.staff ?? []] as const;
        } catch (e: any) {
          if (e?.name === "AbortError") throw e;
          return [service.id, []] as const;
        }
      })
    )
      .then((entries) => {
        const next: Record<string, Array<{ id: string; name: string; avatar_path?: string | null }>> = {};
        const typedEntries = entries as Array<
          [string, Array<{ id: string; name: string; avatar_path?: string | null }>]
        >;

        for (const [serviceId, staff] of typedEntries) {
          next[serviceId] = staff;
        }

        setServiceStaffMap(next);
      })
      .catch((e: any) => {
        if (e?.name === "AbortError") return;
        console.error("[ServicesPanel] failed to build serviceStaffMap:", e);
      });

    return () => ac.abort();
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((s) => `${s.name}`.toLowerCase().includes(q));
  }, [items, query]);

  function onDelete(service: Service) {
    setDeleteTarget(service);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;

    setDeleteBusy(true);

    try {
      await deleteAdminService(deleteTarget.id);
      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (e) {
      console.error(e);
    } finally {
      setDeleteBusy(false);
    }
  }

  async function onCreate(values: AdminServiceCreateDTO) {
    const created = await createAdminService(values);
    setItems((prev) =>
      [created, ...prev].sort((a, b) => (a.name || "").localeCompare(b.name || ""))
    );
    setCreateOpen(false);
  }

  async function onEdit(serviceId: string, values: AdminServiceUpdateDTO) {
    const updated = await updateAdminService(serviceId, values);
    setItems((prev) => prev.map((x) => (x.id === serviceId ? updated : x)));
    setEdit(null);
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.3px" }}>Serviços</h1>
      </div>

      <KrSectionCard
        title="Lista de serviços"
        right={
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <div style={{ width: 240, minWidth: 160 }}>
              <KrInput
                placeholder="Pesquisar serviço…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                disabled={state === "loading"}
              />
            </div>

            <KrButton variant="primary" onClick={() => setCreateOpen(true)}>
              + Novo
            </KrButton>
          </div>
        }
      >
        {state === "loading" ? (
          <div style={{ padding: 10, color: "var(--muted)", fontWeight: 650 }}>A carregar…</div>
        ) : state === "error" ? (
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ color: "color-mix(in srgb, #ef4444 25%, var(--text))", fontWeight: 750 }}>
              {error ?? "Falha ao carregar"}
            </div>
            <KrButton variant="primary" onClick={() => load()}>
              Tentar novamente
            </KrButton>
          </div>
        ) : (
          <div className="krSV">
            {filtered.length === 0 ? (
              <div className="krSV__empty">Sem serviços.</div>
            ) : (
              filtered.map((s) => (
                <div key={s.id} className={cx("krSV__row", s.active ? "" : "krSV__row--off")}>
                  <div className="krSV__main">
                    <div className="krSV__left">
                      <div className="krSV__name">{s.name}</div>

                      <div className="krSV__meta">
                        {s.duration_min} min
                        {typeof s.buffer_min === "number" && s.buffer_min > 0
                          ? ` • +${s.buffer_min} Tempo extra`
                          : ""}
                        {s.price_eur ? ` • ${s.price_eur}€` : ""}
                      </div>
                    </div>

                    <div className="krSV__assigned">
                      <div className="krSV__assignedLabel">Atribuído</div>

                      <div className="krSV__assignedList">
                        {(serviceStaffMap[s.id] ?? []).length === 0 ? (
                          <span className="krSV__assignedEmpty">—</span>
                        ) : (
                          serviceStaffMap[s.id].map((staff) => (
                            <span
                              key={staff.id}
                              className="krSV__assignedBadge"
                              title={staff.name}
                              aria-label={staff.name}
                            >
                              {staff.avatar_path ? (
                                <img
                                  src={getStaffAvatarUrl(staff.avatar_path)}
                                  alt={staff.name}
                                  className="krSV__assignedAvatar"
                                />
                              ) : (
                                <span className="krSV__assignedInitials">{getInitials(staff.name)}</span>
                              )}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="krSV__right">
                    <span
                      className={cx("krSV__pill", s.active ? "krSV__pill--on" : "")}
                      title={s.active ? "Serviço ativo" : "Serviço inativo"}
                    >
                      {s.active ? "Ativo" : "Inativo"}
                    </span>

                    <KrButton size="sm" variant="ghost" onClick={() => setEdit(s)}>
                      Editar
                    </KrButton>

                    <KrButton
                      size="sm"
                      variant="ghost"
                      onClick={() => onDelete(s)}
                      className="krSV__deleteBtn"
                    >
                      Eliminar
                    </KrButton>
                  </div>
                </div>
              ))
            )}

            <style jsx>{`
              :global(.krSV__deleteBtn:hover) {
                background: color-mix(in srgb, #ef4444 14%, var(--panel2)) !important;
                border-color: color-mix(in srgb, #ef4444 35%, var(--border)) !important;
                color: color-mix(in srgb, #ef4444 18%, var(--text)) !important;
              }

              .krSV {
                display: grid;
                gap: 10px;
              }

              .krSV__empty {
                padding: 12px;
                color: var(--muted);
                font-weight: 650;
              }

              .krSV__row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 18px;
                padding: 12px;
                border-radius: 16px;
                border: 1px solid var(--border);
                background: var(--panel2);
              }

              .krSV__row--off {
                opacity: 0.72;
              }

              .krSV__main {
                min-width: 0;
                flex: 1 1 auto;
                display: flex;
                align-items: center;
                gap: 18px;
              }

              .krSV__left {
                min-width: 0;
                flex: 0 1 320px;
                display: grid;
                gap: 3px;
              }

              .krSV__name {
                font-weight: 900;
                letter-spacing: -0.15px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }

              .krSV__meta {
                font-size: 12px;
                font-weight: 650;
                color: var(--muted);
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }

              .krSV__assigned {
                min-width: 160px;
                display: grid;
                gap: 8px;
                align-content: center;
                flex: 0 1 220px;
              }

              .krSV__assignedLabel {
                font-size: 10px;
                font-weight: 800;
                color: var(--muted);
                text-transform: uppercase;
                letter-spacing: 0.05em;
              }

              .krSV__assignedList {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 8px;
              }

              .krSV__assignedBadge {
                width: 32px;
                height: 32px;
                border-radius: 999px;
                overflow: hidden;
                border: 1px solid color-mix(in srgb, var(--brand) 35%, var(--border));
                background: color-mix(in srgb, var(--brand) 14%, var(--panel2));
                color: var(--text);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 11px;
                font-weight: 900;
                letter-spacing: 0.02em;
                user-select: none;
                flex: 0 0 auto;
              }

              .krSV__assignedAvatar {
                width: 100%;
                height: 100%;
                object-fit: cover;
                display: block;
              }

              .krSV__assignedInitials {
                width: 100%;
                height: 100%;
                display: inline-flex;
                align-items: center;
                justify-content: center;
              }

              .krSV__assignedEmpty {
                font-size: 12px;
                font-weight: 700;
                color: var(--muted);
              }

              .krSV__right {
                display: flex;
                align-items: center;
                gap: 10px;
                flex: 0 0 auto;
              }

              .krSV__pill {
                padding: 7px 10px;
                border-radius: 999px;
                border: 1px solid var(--border);
                background: transparent;
                font-size: 12px;
                font-weight: 800;
                color: var(--muted);
                white-space: nowrap;
                cursor: default;
                user-select: none;
              }

              .krSV__pill--on {
                color: var(--text);
                background: color-mix(in srgb, var(--brand) 14%, var(--panel2));
                border-color: color-mix(in srgb, var(--brand) 35%, var(--border));
              }

              @media (max-width: 820px) {
                .krSV__row {
                  flex-direction: column;
                  align-items: stretch;
                }

                .krSV__main {
                  display: grid;
                  gap: 10px;
                }

                .krSV__assigned {
                  min-width: 0;
                  flex: none;
                }

                .krSV__right {
                  justify-content: space-between;
                }
              }
            `}</style>
          </div>
        )}
      </KrSectionCard>

      <ServiceModal
        open={createOpen}
        mode="create"
        onClose={() => setCreateOpen(false)}
        onSubmit={onCreate}
      />

      {edit ? (
        <ServiceModal
          open={!!edit}
          mode="edit"
          initial={edit}
          onClose={() => setEdit(null)}
          onSubmit={(vals) => onEdit(edit.id, vals)}
        />
      ) : null}

      <ServiceDeleteModal
        open={!!deleteTarget}
        serviceName={deleteTarget?.name ?? ""}
        busy={deleteBusy}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}