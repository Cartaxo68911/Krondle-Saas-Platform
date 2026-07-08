import { ENV, requireBusinessId } from "@/lib/env";
import { ApiError } from "@/lib/errors/ApiError";
import { supabase } from "@/lib/supabaseClient";

type Query = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, query?: Query) {
  const base = (ENV.API_BASE_URL ?? "").trim(); // usa sempre o backend
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost";

  const url = base ? new URL(path, base) : new URL(path, origin);

  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null) continue;
      url.searchParams.set(k, String(v));
    }
  }

  return url.toString();
}

async function parseJsonSafe(res: Response) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function apiRequest<T>(
  path: string,
  opts?: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    query?: Query;
    body?: unknown;
    headers?: Record<string, string>;
    signal?: AbortSignal;
  }
): Promise<T> {
  const method = opts?.method ?? "GET";
  const hasBody = opts?.body !== undefined;
  const isFormData = typeof FormData !== "undefined" && opts?.body instanceof FormData;

  // headers base
  const headers: Record<string, string> = {
    ...(hasBody && !isFormData ? { "Content-Type": "application/json" } : {}),
    ...(opts?.headers ?? {}),
  };

  // ✅ Admin routes
  const isAdmin = path.startsWith("/api/admin") || path.startsWith("api/admin");

  // ✅ Inject business_id automaticamente (apenas para /api/admin/**)
  // Faz isto ANTES de construir a URL.
  if (isAdmin) {
    const q = opts?.query ?? {};
    if (q.business_id == null || String(q.business_id).trim() === "") {
      opts = {
        ...opts,
        query: {
          ...q,
          business_id: requireBusinessId(),
        },
      };
    }

    // ✅ Supabase JWT -> Authorization Bearer
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;

    // Debug opcional (se quiseres)
    if ((process.env.NEXT_PUBLIC_DEBUG_API ?? "") === "1") {
      console.log("[apiRequest] admin auth path=", path);
      console.log("[apiRequest] hasSession=", !!data.session);
      console.log("[apiRequest] hasToken=", !!token);
      console.log("[apiRequest] tokenHead=", token ? token.slice(0, 12) : "NONE");
      console.log("[apiRequest] business_id=", (opts?.query as any)?.business_id);
    }

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    } else {
      console.warn("[apiRequest] Missing Supabase session for admin call:", path);
    }
  }

  // ✅ URL construída já com query final
  const url = buildUrl(path, opts?.query);

  const res = await fetch(url, {
    method,
    signal: opts?.signal,
    headers,
    body:
      !hasBody
        ? undefined
        : isFormData
        ? (opts!.body as FormData)
        : JSON.stringify(opts!.body),
  });

  const payload = await parseJsonSafe(res);

  if (!res.ok) {
    const info = {
      url,
      status: res.status,
      statusText: res.statusText,
      payload,
    };

    if (res.status >= 500) {
      console.error("[apiRequest] ERROR", info);
    } else {
      console.warn("[apiRequest] WARN", info);
    }

    const msg =
      payload &&
      typeof payload === "object" &&
      payload !== null &&
      "detail" in payload &&
      typeof (payload as any).detail === "string"
        ? (payload as any).detail
        : `HTTP ${res.status} ${res.statusText}`;

    throw new ApiError(res.status, msg, payload);
  }

  return payload as T;
}