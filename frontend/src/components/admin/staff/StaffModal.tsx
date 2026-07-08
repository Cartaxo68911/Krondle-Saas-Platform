"use client";

import { KrModal, KrModalHeader, KrModalBody } from "@/components/ui/KrModal";
import { KrButton } from "@/components/ui/KrButton";
import StaffForm from "./StaffForm";
import type {
  AdminStaffCreateDTO,
  AdminStaffUpdateDTO,
  AdminStaffDTO,
} from "@/lib/api/endpoints/admin/staff";
import type { AdminServiceDTO } from "@/lib/api/endpoints/admin/services";

type Props =
  | {
      open: boolean;
      mode: "create";
      allStaff: AdminStaffDTO[];
      allServices: AdminServiceDTO[];
      onClose: () => void;
      onSubmit: (values: any) => Promise<void>;
    }
  | {
      open: boolean;
      mode: "edit";
      initial: AdminStaffDTO;
      allStaff: AdminStaffDTO[];
      allServices: AdminServiceDTO[];
      onClose: () => void;
      onSubmit: (values: any) => Promise<void>;
    };

export default function StaffModal(props: Props) {
  const { open, mode, onClose } = props;

  return (
    <KrModal open={open} onClose={onClose} ariaLabel="Staff modal">
      <KrModalHeader
        title={mode === "create" ? "Novo Colaborador" : "Editar Colaborador"}
        right={
          <KrButton size="sm" variant="ghost" onClick={onClose} aria-label="Fechar">
            ✕
          </KrButton>
        }
      />

      <KrModalBody gutter={18}>
        {mode === "create" ? (
          <StaffForm
            mode="create"
            allStaff={props.allStaff}
            allServices={props.allServices}
            onSubmit={props.onSubmit}
            onCancel={onClose}
          />
        ) : (
          <StaffForm
            mode="edit"
            initial={props.initial}
            allStaff={props.allStaff}
            allServices={props.allServices}
            onSubmit={props.onSubmit}
            onCancel={onClose}
          />
        )}
      </KrModalBody>
    </KrModal>
  );
}