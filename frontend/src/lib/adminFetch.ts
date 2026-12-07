"use client";

import { api } from "@/lib/api";

/**
 * Several legacy admin pages call the API with a bare fetch() and no Authorization header (they relied on
 * those endpoints being open). Now that every admin endpoint is permission-checked, make sure the bearer
 * token is attached automatically — but only for requests to our own API made while on an /admin page.
 * Installed once, at module load, so it is active before any child page runs its effects.
 */
declare global {
  interface Window {
    __adminFetchPatched?: boolean;
  }
}

export function installAdminFetch() {
  if (typeof window === "undefined" || window.__adminFetchPatched) return;
  window.__adminFetchPatched = true;
  const original = window.fetch.bind(window);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith(api.baseURL) && window.location.pathname.startsWith("/admin")) {
        const token = localStorage.getItem("token");
        if (token) {
          const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
          if (!headers.has("Authorization")) {
            headers.set("Authorization", `Bearer ${token}`);
            return original(input, { ...init, headers });
          }
        }
      }
    } catch {
      /* fall through to the untouched request */
    }
    return original(input, init);
  };
}

installAdminFetch();
