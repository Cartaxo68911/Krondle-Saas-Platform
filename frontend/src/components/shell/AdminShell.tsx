"use client";

import type { ReactNode } from "react";
import { useState, useEffect } from "react";

import { AdminTopbar } from "@/components/shell/AdminTopbar";
import { AdminNavDrawer } from "@/components/shell/AdminNavDrawer";

export function AdminShell({ children }: { children: ReactNode }) {
  const businessName = "Estabelecimento";
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = navOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [navOpen]);

  return (
    <div className="krAdminApp">
      <AdminTopbar
        businessName={businessName}
        onOpenMenu={() => setNavOpen(true)}
      />

      <main className="krAdminContent">{children}</main>

      <AdminNavDrawer open={navOpen} onClose={() => setNavOpen(false)} />
    </div>
  );
}