"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { supabase } from "@/lib/supabaseClient";

export default function AdminProviders({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function checkSession() {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      if (!data.session) {
        router.replace("/login");
        return;
      }

      setReady(true);
    }

    checkSession();

    return () => {
      mounted = false;
    };
  }, [router]);

  if (!ready) return null;

  return (
    <ThemeProvider>
      {children}
    </ThemeProvider>
  );
}