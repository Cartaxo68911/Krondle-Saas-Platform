"use client";

import Image from "next/image";
import { KrButton } from "@/components/ui/KrButton";

export function AdminTopbar(props: {
  businessName: string;
  onOpenMenu: () => void;
}) {
  return (
    <header className="krAdminTopbar">
      <div className="krAdminTopbar__inner">
        <div className="krAdminTopbar__left">
          <a
            href="/admin/calendar"
            className="krAdminTopbar__brandLink"
            aria-label="Ir para o calendário"
          >
            <span className="krLogoWrap" aria-hidden="true">
              <Image
                src="/krondle_fname_clear.png"
                alt="Krondle"
                fill
                priority
                sizes="(max-width: 640px) 160px, 220px"
                style={{ objectFit: "contain" }}
              />
            </span>
          </a>
        </div>

        <div className="krAdminTopbar__center">
          <div className="krAdminTopbar__biz">{props.businessName}</div>
        </div>

        <div className="krAdminTopbar__right">
          <KrButton
            variant="ghost"
            size="sm"
            onClick={props.onOpenMenu}
            aria-label="Abrir menu"
          >
            ☰
          </KrButton>
        </div>
      </div>
    </header>
  );
}