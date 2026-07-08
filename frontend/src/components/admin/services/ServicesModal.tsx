"use client";

import { KrModal, KrModalHeader, KrModalBody } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";

import ServiceForm from "./ServiceForm";

import type {
  AdminServiceDTO,
  AdminServiceCreateDTO,
  AdminServiceUpdateDTO,
} from "@/lib/api/endpoints/admin/services";

type Props =
  | {
      open: boolean;
      mode: "create";
      onClose: () => void;
      onSubmit: (values: AdminServiceCreateDTO) => Promise<void>;
    }
  | {
      open: boolean;
      mode: "edit";
      initial: AdminServiceDTO;
      onClose: () => void;
      onSubmit: (values: AdminServiceUpdateDTO) => Promise<void>;
    };

export default function ServiceModal(props: Props) {
  const { open, mode, onClose } = props;

  return (
    <KrModal open={open} onClose={onClose} ariaLabel="Service modal" maxWidth={560}>
      <KrModalHeader
        title={mode === "create" ? "Novo serviço" : "Editar serviço"}
        right={
          <KrButton size="sm" variant="ghost" onClick={onClose} aria-label="Fechar">
            ✕
          </KrButton>
        }
      />

      {/* ✅ usa o mesmo padrão do Staff (gutter controla o “respirar” do modal) */}
      <KrModalBody gutter={18}>
        {mode === "create" ? (
          <ServiceForm mode="create" onSubmit={props.onSubmit} onCancel={onClose} />
        ) : (
          <ServiceForm mode="edit" initial={props.initial} onSubmit={props.onSubmit} onCancel={onClose} />
        )}
      </KrModalBody>
    </KrModal>
  );
}