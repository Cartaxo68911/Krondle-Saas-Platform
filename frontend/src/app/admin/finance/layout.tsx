import type { ReactNode } from "react";
import { FinanceSectionNav } from "@/components/admin/FinanceSectionNav";

export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <section className="krFinancePage">
      <div className="krFinanceShell">
        <FinanceSectionNav />
        <div className="krFinanceBody">{children}</div>
      </div>
    </section>
  );
}