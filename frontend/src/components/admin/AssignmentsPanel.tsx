"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { KrSectionCard } from "@/components/ui/KrSectionCard";
import { KrSelect, type KrSelectOption } from "@/components/ui/KrSelect";
import { KrInput } from "@/components/ui/KrInput";
import { KrButton } from "@/components/ui/KrButton";

import { getAdminStaff, type AdminStaffDTO as Staff } from "@/lib/api/endpoints/admin/staff";
import { getAdminServices, type AdminServiceDTO as Service } from "@/lib/api/endpoints/admin/services";
import { getAdminStaffServices, setAdminStaffServices } from "@/lib/api/endpoints/admin/assignments";

type LoadState = "idle" | "loading" | "error";

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export default function AssignmentsPanel() {
  const [state, setState] = useState<LoadState>("idle");
  const [error, setError] = useState<string | null>(null);

  const [staff, setStaff] = useState<Staff[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  const [staffId, setStaffId] = useState("");
  const [query, setQuery] = useState("");

  const [assigned, setAssigned] = useState<Set<string>>(new Set());
  const [assignedLoading, setAssignedLoading] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedTick, setSavedTick] = useState(0);

  const assignedBaseRef = useRef<Set<string>>(new Set()); // para “dirty check”

  // load base lists
  useEffect(() => {
    const ac = new AbortController();
    setState("loading");
    setError(null);

    Promise.all([
      getAdminStaff({ signal: ac.signal }),
      getAdminServices({ signal: ac.signal }),
    ])
      .then(([st, sv]) => {
        setStaff(st);
        setServices(sv);
        setState("idle");

        // default: primeiro staff
        if (st.length && !staffId) setStaffId(st[0].id);
      })
      .catch((e: any) => {
        if (e?.name === "AbortError") return;
        setError(e?.message ?? "Erro ao carregar dados");
        setState("error");
      });

    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // load assigned services whenever staffId changes
  useEffect(() => {
    if (!staffId) {
      setAssigned(new Set());
      assignedBaseRef.current = new Set();
      return;
    }

    const ac = new AbortController();
    setAssignedLoading(true);

    getAdminStaffServices({ staff_id: staffId, signal: ac.signal })
      .then((dto) => {
        const ids = new Set(dto.services.map((s) => s.id));
        setAssigned(ids);
        assignedBaseRef.current = new Set(ids);
      })
      .catch((e: any) => {
        if (e?.name === "AbortError") return;
        console.error("[AssignmentsPanel] load assigned failed:", e);
        setAssigned(new Set());
        assignedBaseRef.current = new Set();
      })
      .finally(() => setAssignedLoading(false));

    return () => ac.abort();
  }, [staffId]);

  const staffOptions: KrSelectOption[] = useMemo(
    () => staff.map((s) => ({ value: s.id, label: s.name })),
    [staff]
  );

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) => `${s.name}`.toLowerCase().includes(q));
  }, [services, query]);

  const dirty = useMemo(() => {
    const base = assignedBaseRef.current;
    if (base.size !== assigned.size) return true;
    for (const id of assigned) if (!base.has(id)) return true;
    return false;
  }, [assigned]);

  function toggle(serviceId: string) {
    setAssigned((prev) => {
      const next = new Set(prev);
      if (next.has(serviceId)) next.delete(serviceId);
      else next.add(serviceId);
      return next;
    });
    setSavedTick(0);
  }

  async function save() {
    if (!staffId || saving) return;
    setSaving(true);
    setError(null);

    try {
      const service_ids = Array.from(assigned);
      await setAdminStaffServices({ staff_id: staffId, service_ids });

      const committed = new Set(service_ids);
      assignedBaseRef.current = committed;
      setAssigned(committed);

      setSavedTick(Date.now());
    } catch (e: any) {
      setError(e?.message ?? "Erro ao guardar atribuições");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.3px" }}>Atribuições</h1>
        <p style={{ color: "var(--muted)", fontWeight: 650, marginTop: 6 }}>
          Liga serviços a cada colaborador (Staff ↔ Serviços).
        </p>
      </div>

      {state === "error" ? (
        <KrSectionCard
          title="Erro"
          right={
            <KrButton variant="primary" onClick={() => window.location.reload()}>
              Recarregar
            </KrButton>
          }
        >
          <div style={{ color: "color-mix(in srgb, #ef4444 25%, var(--text))", fontWeight: 750 }}>
            {error ?? "Falha ao carregar"}
          </div>
        </KrSectionCard>
      ) : (
        <KrSectionCard
          title="Serviços por colaborador"
          right={
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <div style={{ width: 260, minWidth: 180 }}>
                <KrSelect
                  value={staffId}
                  options={staffOptions}
                  onChange={(v) => setStaffId(v)}
                  placeholder={state === "loading" ? "A carregar…" : "Selecionar staff…"}
                  disabled={state === "loading" || !staffOptions.length}
                  portal={true}
                />
              </div>

              <div style={{ width: 220, minWidth: 160 }}>
                <KrInput
                  placeholder="Pesquisar serviço…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  disabled={state === "loading"}
                />
              </div>

              <KrButton
                variant="primary"
                onClick={save}
                disabled={!staffId || saving || assignedLoading || !dirty}
              >
                {saving ? "A guardar…" : "Guardar"}
              </KrButton>
            </div>
          }
        >
          <div className="krAS">
            {error ? (
              <div className="krAS__err">{error}</div>
            ) : savedTick ? (
              <div className="krAS__ok">Guardado ✅</div>
            ) : null}

            <div className="krAS__list" aria-busy={assignedLoading ? "true" : "false"}>
              {assignedLoading ? (
                <div className="krAS__loading">A carregar atribuições…</div>
              ) : filteredServices.length === 0 ? (
                <div className="krAS__empty">Sem serviços.</div>
              ) : (
                filteredServices.map((s) => {
                  const on = assigned.has(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={cx("krAS__row", on && "krAS__row--on")}
                      onClick={() => toggle(s.id)}
                      title={on ? "Remover" : "Atribuir"}
                    >
                      <div className="krAS__left">
                        <div className="krAS__name">{s.name}</div>
                        <div className="krAS__meta">
                          {s.duration_min} min{s.buffer_min ? ` • +${s.buffer_min} buffer` : ""}
                        </div>
                      </div>

                      <div className={cx("krAS__pill", on && "krAS__pill--on")}>
                        {on ? "Atribuído" : "Não atribuído"}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <style jsx>{`
              .krAS {
                display: grid;
                gap: 10px;
              }

              .krAS__err {
                padding: 10px 12px;
                border: 1px solid color-mix(in srgb, #ef4444 35%, var(--border));
                background: color-mix(in srgb, #ef4444 10%, var(--panel2));
                border-radius: 14px;
                font-weight: 750;
              }

              .krAS__ok {
                padding: 10px 12px;
                border: 1px solid color-mix(in srgb, #22c55e 35%, var(--border));
                background: color-mix(in srgb, #22c55e 10%, var(--panel2));
                border-radius: 14px;
                font-weight: 750;
              }

              .krAS__list {
                display: grid;
                gap: 10px;
              }

              .krAS__loading,
              .krAS__empty {
                padding: 12px;
                color: var(--muted);
                font-weight: 650;
              }

              .krAS__row {
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 14px;
                padding: 12px 12px;
                border-radius: 16px;
                border: 1px solid var(--border);
                background: var(--panel2);
                cursor: pointer;
                text-align: left;
                transition: background 120ms ease, border-color 120ms ease, transform 120ms ease;
              }

              .krAS__row:hover {
                background: color-mix(in srgb, var(--panel2) 72%, rgba(255, 255, 255, 0.06));
              }

              .krAS__row:active {
                transform: translateY(1px);
              }

              .krAS__row--on {
                border-color: color-mix(in srgb, var(--brand) 30%, var(--border));
                background: color-mix(in srgb, var(--brand) 10%, var(--panel2));
              }

              .krAS__left {
                min-width: 0;
                display: grid;
                gap: 3px;
              }

              .krAS__name {
                font-weight: 850;
                letter-spacing: -0.15px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }

              .krAS__meta {
                font-size: 12px;
                font-weight: 650;
                color: var(--muted);
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }

              .krAS__pill {
                flex: 0 0 auto;
                padding: 7px 10px;
                border-radius: 999px;
                border: 1px solid var(--border);
                background: transparent;
                font-size: 12px;
                font-weight: 800;
                color: var(--muted);
                white-space: nowrap;
              }

              .krAS__pill--on {
                color: var(--text);
                background: color-mix(in srgb, var(--brand) 14%, var(--panel2));
                border-color: color-mix(in srgb, var(--brand) 35%, var(--border));
              }

              @media (max-width: 820px) {
                .krAS__row {
                  flex-direction: column;
                  align-items: stretch;
                }
                .krAS__pill {
                  width: fit-content;
                }
              }
            `}</style>
          </div>
        </KrSectionCard>
      )}
    </div>
  );
}