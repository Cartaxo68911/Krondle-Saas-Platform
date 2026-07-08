import { useCallback, useMemo } from "react";
import type { StaffOption } from "../calendar.api";

const norm = (s?: string) => (s || "").trim().toLowerCase();

function normalizeHex(hex?: string | null) {
  const v = (hex || "").trim();
  if (!v) return null;
  // aceita "#rrggbb" (7) e "#rgb" (4)
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return v;
  return null;
}

export function useStaffColors(staffAll: StaffOption[]) {
  const byId = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of staffAll) {
      const hex = normalizeHex(s.color_hex);
      if (s?.id && hex) m.set(s.id, hex);
    }
    return m;
  }, [staffAll]);

  const byName = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of staffAll) {
      const hex = normalizeHex(s.color_hex);
      const key = norm(s?.name);
      if (key && hex) m.set(key, hex);
    }
    return m;
  }, [staffAll]);

  const getStaffColor = useCallback(
    (staffId?: string, staffName?: string) => {
      if (staffId && byId.has(staffId)) return byId.get(staffId)!;
      const key = norm(staffName);
      if (key && byName.has(key)) return byName.get(key)!;

      // fallback único (não palette)
      return "#4C6FFF";
    },
    [byId, byName]
  );

  return { getStaffColor };
}