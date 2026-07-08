"use client";

import { useRouter } from "next/navigation";
import { getStaffAvatarUrl } from "@/lib/staffAvatar";
import { KrButton } from "@/components/ui/KrButton";
import type { AdminStaffDTO } from "@/lib/api/endpoints/admin/staff";

type Props = {
  items: AdminStaffDTO[];
  onEdit: (staff: AdminStaffDTO) => void;
  onDelete: (staff: AdminStaffDTO) => void;
};

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function StaffTable({ items, onEdit, onDelete }: Props) {
  const router = useRouter();

  function handleOpenPerformance(staffId: string) {
    router.push(`/admin/finance/performance-por-colaborador?staff=${staffId}`);
  }

  return (
    <div style={{ overflow: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>
            <th style={th}>Nome</th>
            <th style={th}>Função</th>
            <th style={th}>Email</th>
            <th style={th}>Telefone</th>
            <th style={th}>Estado</th>
            <th style={{ ...th, textAlign: "right" }}>
              <span style={{ display: "inline-block", width: 140, textAlign: "center" }}>
                Ações
              </span>
            </th>
          </tr>
        </thead>

        <tbody>
          {items.map((s) => (
            <tr key={s.id}>
              <td style={td}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  
                  {/* Avatar */}
                  <div
                    style={{
                      position: "relative",
                      width: 34,
                      height: 34,
                      borderRadius: 999,
                      overflow: "hidden",
                      border: "1px solid var(--border)",
                      background: "var(--panel2)",
                      flex: "0 0 auto",
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    {s.avatar_path ? (
                      <img
                        src={getStaffAvatarUrl(s.avatar_path)}
                        alt={s.name}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 800 }}>
                        {getInitials(s.name)}
                      </span>
                    )}

                    <span
                      style={{
                        position: "absolute",
                        right: 0,
                        bottom: 0,
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        background: s.color_hex || "transparent",
                        border: "1px solid var(--panel)",
                      }}
                    />
                  </div>

                  {/* Nome + ação */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    
                    {/* 🔥 NOME (clicável opcional) */}
                    <button
                      type="button"
                      onClick={() => handleOpenPerformance(s.id)}
                      style={{
                        appearance: "none",
                        border: 0,
                        background: "transparent",
                        padding: 0,
                        margin: 0,
                        font: "inherit",
                        fontWeight: 700,
                        cursor: "pointer",
                        textAlign: "left",
                        transition: "color 120ms ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.color = "#2563eb";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.color = "";
                      }}
                    >
                      {s.name}
                    </button>

                    {/* Link secundário */}
                    <button
                      type="button"
                      onClick={() => handleOpenPerformance(s.id)}
                      style={{
                        appearance: "none",
                        border: 0,
                        background: "transparent",
                        padding: 0,
                        margin: 0,
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--muted)",
                        cursor: "pointer",
                        textAlign: "left",
                        transition: "color 120ms ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.color = "#2563eb";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.color = "";
                      }}
                    >
                      Ver performance
                    </button>
                  </div>
                </div>
              </td>

              <td style={td}>{s.title ?? "—"}</td>
              <td style={td}>{s.email ?? "—"}</td>
              <td style={td}>{s.phone_e164 ?? "—"}</td>

              <td style={td}>
                <span
                  style={{
                    padding: "6px 12px",
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    fontSize: 12,
                    fontWeight: 800,
                    background: s.active
                      ? "color-mix(in srgb, var(--brand) 22%, var(--panel2))"
                      : "var(--panel2)",
                  }}
                >
                  {s.active ? "Ativo" : "Inativo"}
                </span>
              </td>

              <td style={{ ...td, textAlign: "right" }}>
                <div style={{ display: "inline-flex", gap: 8 }}>
                  <KrButton size="sm" onClick={() => onEdit(s)}>
                    Editar
                  </KrButton>

                  <KrButton
                    size="sm"
                    variant="ghost"
                    onClick={() => onDelete(s)}
                    className="krStaffDeleteBtn"
                  >
                    Eliminar
                  </KrButton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <style jsx>{`
        :global(.krStaffDeleteBtn:hover) {
          background: color-mix(in srgb, #ef4444 14%, var(--panel2)) !important;
          border-color: color-mix(in srgb, #ef4444 35%, var(--border)) !important;
          color: color-mix(in srgb, #ef4444 18%, var(--text)) !important;
        }
      `}</style>
    </div>
  );
}

const th: React.CSSProperties = {
  textAlign: "left",
  padding: "10px 8px",
  borderBottom: "1px solid var(--border)",
  fontSize: 11,
  color: "var(--muted)",
};

const td: React.CSSProperties = {
  padding: "10px 8px",
  borderBottom: "1px solid color-mix(in srgb, var(--border) 70%, transparent)",
};