import { api } from "@/lib/api";

/**
 * GET against the CRM API with an AbortSignal so superseded list requests (fast typing,
 * quick filter changes) are cancelled instead of racing. Mirrors the `crm.get` response shape.
 */
export async function crmGetAbortable<T = any>(path: string, query: Record<string, any> | undefined, signal: AbortSignal): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const qs = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return;
    qs.set(k, Array.isArray(v) ? v.join(",") : String(v));
  });
  const s = qs.toString();
  const res = await fetch(`${api.baseURL}/crm${path}${s ? `?${s}` : ""}`, {
    signal,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || "Something went wrong");
  return json as T;
}

export const isAbort = (e: unknown) => (e as any)?.name === "AbortError";

/** True while the browser tab is visible — used to pause polling in background tabs */
export const tabVisible = () => typeof document === "undefined" || document.visibilityState === "visible";
