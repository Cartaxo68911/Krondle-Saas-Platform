"use client";

import type { AdminExceptionDTO } from "@/lib/api/endpoints/admin/exception";
import { KrModal, KrModalBody, KrModalHeader } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";
import { fmtExceptionRangePt } from "./exceptions.utils";

export function ExceptionDeleteModal(props: {
  open: boolean;
  item: AdminExceptionDTO | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!props.open || !props.item) return null;

  return (
    <KrModal open={props.open} onClose={props.onCancel} ariaLabel="Remover exceção" maxWidth={480}>
      <KrModalHeader
        title="Remover exceção"
        right={
          <KrButton size="sm" variant="ghost" onClick={props.onCancel}>
            ✕
          </KrButton>
        }
      />
      <KrModalBody>
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ fontWeight: 750 }}>
            Tens a certeza que queres remover:
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid var(--border)",
              background: "var(--panel2)",
              fontWeight: 900,
            }}
          >
            {fmtExceptionRangePt(props.item)}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <KrButton variant="default" onClick={props.onCancel}>
              Cancelar
            </KrButton>
            <KrButton variant="primary" onClick={props.onConfirm}>
              Remover
            </KrButton>
          </div>
        </div>
      </KrModalBody>
    </KrModal>
  );
}