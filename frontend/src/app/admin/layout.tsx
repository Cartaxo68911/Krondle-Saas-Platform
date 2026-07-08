import type { ReactNode } from "react";
import AdminProviders from "./providers";
import { AdminShell } from "@/components/shell/AdminShell";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminProviders>
      <AdminShell>{children}</AdminShell>
    </AdminProviders>
  );
}