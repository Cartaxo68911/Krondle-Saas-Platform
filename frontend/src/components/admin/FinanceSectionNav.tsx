"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  {
    href: "/admin/finance/resumo-do-negocio",
    label: "Resumo do Negócio",
  },
  {
    href: "/admin/finance/rentabilidade",
    label: "Rentabilidade",
  },
  {
    href: "/admin/finance/performance-por-servico",
    label: "Performance por Serviço",
  },
  {
    href: "/admin/finance/performance-por-colaborador",
    label: "Performance por Colaborador",
  },
  {
    href: "/admin/finance/procura-e-ocupacao",
    label: "Procura e Ocupação",
  },
  {
    href: "/admin/finance/cancelamentos-e-faltas",
    label: "Cancelamentos e Faltas",
  },
];

function isActive(pathname: string, href: string) {
  return pathname === href;
}

export function FinanceSectionNav() {
  const pathname = usePathname();

  return (
    <div className="krFinanceTabs">
      {ITEMS.map((item) => {
        const active = isActive(pathname, item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`krFinanceTab ${active ? "isActive" : ""}`}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}