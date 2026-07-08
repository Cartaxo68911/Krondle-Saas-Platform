import { supabase } from "@/lib/supabaseClient";

const STAFF_AVATAR_BUCKET = "staff-avatars";

export function getStaffAvatarUrl(path?: string | null) {
  if (!path) return "";
  return supabase.storage.from(STAFF_AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}