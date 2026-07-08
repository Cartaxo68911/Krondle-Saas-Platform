"use client";

import { KrModal, KrModalHeader, KrModalBody } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";

type Props = {
  open: boolean;
  mode: "confirm" | "blocked";
  staffName: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm?: () => Promise<void> | void;
};

export default function StaffDeleteModal({
  open,
  mode,
  staffName,
  busy = false,
  onClose,
  onConfirm,
}: Props) {
  return (
    <KrModal open={open} onClose={onClose} ariaLabel="Eliminar colaborador" maxWidth={460}>
      <KrModalHeader
        title={mode === "blocked" ? "Não é possível eliminar" : "Confirmar eliminação"}
      />

      <KrModalBody gutter={18}>
        <div className="krSDM">
          <div className="krSDM__text">
            {mode === "blocked"
              ? `${staffName} ainda tem marcações futuras`
              : `Tens a certeza que queres eliminar ${staffName}?`}
          </div>

          <div className="krSDM__actions">
            {mode === "blocked" ? (
              <KrButton variant="primary" onClick={onClose} fullWidth>
                Fechar
              </KrButton>
            ) : (
              <>
                <KrButton variant="default" onClick={onClose} disabled={busy} fullWidth>
                  Cancelar
                </KrButton>

                <KrButton
                  variant="ghost"
                  onClick={onConfirm}
                  disabled={busy}
                  fullWidth
                  className="krSDM__deleteBtn"
                >
                  {busy ? "A eliminar…" : "Eliminar"}
                </KrButton>
              </>
            )}
          </div>
        </div>

        <style jsx>{`
          .krSDM {
            display: grid;
            gap: 18px;
          }

          .krSDM__text {
            font-size: 14px;
            font-weight: 700;
            line-height: 1.45;
            color: var(--text);
            text-align: center;
          }

          .krSDM__actions {
            display: grid;
            grid-template-columns: ${mode === "blocked" ? "1fr" : "1fr 1fr"};
            gap: 10px;
          }

          @media (max-width: 520px) {
            .krSDM__actions {
              grid-template-columns: 1fr;
            }
          }
          :global(.krSDM__deleteBtn) {
            border-color: color-mix(in srgb, #ef4444 35%, var(--border)) !important;
            background: color-mix(in srgb, #ef4444 14%, var(--panel2)) !important;
            color: color-mix(in srgb, #ef4444 18%, var(--text)) !important;
          }

          :global(.krSDM__deleteBtn:hover) {
            border-color: color-mix(in srgb, #ef4444 50%, var(--border)) !important;
            background: color-mix(in srgb, #ef4444 20%, var(--panel2)) !important;
            color: color-mix(in srgb, #ef4444 10%, var(--text)) !important;
     }
        `}</style>
      </KrModalBody>
    </KrModal>
  );
}