export const ENV = {
  API_BASE_URL: (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000").trim(),
  BUSINESS_ID: (process.env.NEXT_PUBLIC_BUSINESS_ID ?? "").trim(),
  DEBUG_API: (process.env.NEXT_PUBLIC_DEBUG_API ?? "0").trim(),

  SUPABASE_URL: (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim(),
  SUPABASE_ANON_KEY: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim(),
} as const;

export function requireBusinessId() {
  const id = ENV.BUSINESS_ID;
  if (!id) throw new Error("Missing NEXT_PUBLIC_BUSINESS_ID in .env.local");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error(`NEXT_PUBLIC_BUSINESS_ID is not a valid UUID: "${id}"`);
  }
  return id;
}