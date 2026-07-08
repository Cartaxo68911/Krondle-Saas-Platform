import { createClient } from "@supabase/supabase-js";
import { ENV } from "@/lib/env";

if (!ENV.SUPABASE_URL) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
if (!ENV.SUPABASE_ANON_KEY) throw new Error("Missing NEXT_PUBLIC_SUPABASE_ANON_KEY");

export const supabase = createClient(ENV.SUPABASE_URL, ENV.SUPABASE_ANON_KEY);

if (typeof window !== "undefined") {
  (window as any).supabase = supabase; // opcional (debug)
}