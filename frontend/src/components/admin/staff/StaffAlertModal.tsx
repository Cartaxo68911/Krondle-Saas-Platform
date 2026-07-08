"use client";

import { KrModal, KrModalHeader, KrModalBody } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";

type Props = {
  open: boolean;
  title?: string;
  message: string;
  onClose: () => void;
};

export default function StaffAlertModal({
  open,
  title = "Atenção",
  message,
  onClose,
}: Props) {
  return (
    <KrModal open={open} onClose={onClose} ariaLabel="Aviso" maxWidth={460}>
      <KrModalHeader title={title} />

      <KrModalBody gutter={18}>
        <div className="krSAM">
          <div className="krSAM__text">{message}</div>

          <div className="krSAM__actions">
            <KrButton variant="primary" onClick={onClose} fullWidth>
              Fechar
            </KrButton>
          </div>
        </div>

        <style jsx>{`
          .krSAM {
            display: grid;
            gap: 18px;
          }

          .krSAM__text {
            font-size: 14px;
            font-weight: 700;
            line-height: 1.45;
            color: var(--text);
            text-align: center;
          }

          .krSAM__actions {
            display: grid;
            grid-template-columns: 1fr;
            gap: 10px;
          }
        `}</style>
      </KrModalBody>
    </KrModal>
  );
}