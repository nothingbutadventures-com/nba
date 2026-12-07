"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

export type AccessLevel = "view" | "manage";

export interface CatalogModule {
  key: string;
  label: string;
  group: string;
  paths: string[];
  exact: boolean;
  viewOnly: boolean;
}

export interface MyAccess {
  isSuperAdmin: boolean;
  hasPanelAccess: boolean;
  role: { _id: string; name: string; slug: string; color?: string; isActive: boolean } | null;
  permissions: string[];
  modules: Record<string, { view: boolean; manage: boolean }>;
  catalog: CatalogModule[];
}

const CRM_KEYS = ["crm_leads", "crm_campaigns", "crm_workflows", "crm_reports", "crm_settings"];
/** Marker for pages only an unrestricted admin may open (e.g. /admin/roles). */
export const SUPER = "__super";

interface Ctx {
  loading: boolean;
  access: MyAccess | null;
  isSuper: boolean;
  /** can the user open/see `module` (or any of several)? */
  can: (module: string | string[], level?: AccessLevel) => boolean;
  /** modules guarding a URL; null = unmapped */
  modulesForPath: (pathname: string) => string[] | null;
  canOpenPath: (pathname: string) => boolean;
  /** true when the user can open a page but not change anything on it */
  isReadOnlyPath: (pathname: string) => boolean;
  firstAllowedHref: () => string | null;
  reload: () => Promise<void>;
}

const AccessContext = createContext<Ctx | null>(null);

export function AdminAccessProvider({ children }: { children: React.ReactNode }) {
  const [access, setAccess] = useState<MyAccess | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        setAccess(null);
        return;
      }
      const res = await fetch(`${api.baseURL}/roles/my-access`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        setAccess(null);
        return;
      }
      const json = await res.json();
      setAccess(json.data as MyAccess);
    } catch {
      setAccess(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const value = useMemo<Ctx>(() => {
    const isSuper = !!access?.isSuperAdmin;
    const can = (module: string | string[], level: AccessLevel = "view") => {
      if (!access) return false;
      const list = Array.isArray(module) ? module : [module];
      return list.some((m) => {
        if (m === SUPER) return isSuper;
        if (isSuper) return true;
        return !!access.modules[m]?.[level];
      });
    };

    const modulesForPath = (pathname: string): string[] | null => {
      if (!access) return null;
      const p = pathname.replace(/\/+$/, "") || "/";
      if (p === "/admin/roles" || p.startsWith("/admin/roles/")) return [SUPER];
      let best: { key: string; len: number } | null = null;
      for (const m of access.catalog) {
        for (const prefix of m.paths) {
          const match = m.exact ? p === prefix : p === prefix || p.startsWith(prefix + "/");
          if (match && (!best || prefix.length > best.len)) best = { key: m.key, len: prefix.length };
        }
      }
      if (best) return [best.key];
      if (p === "/admin/crm" || p.startsWith("/admin/crm/")) return CRM_KEYS; // CRM overview: any CRM area
      return null;
    };

    const canOpenPath = (pathname: string) => {
      const mods = modulesForPath(pathname);
      if (!mods) return isSuper;
      return can(mods, "view");
    };

    const isReadOnlyPath = (pathname: string) => {
      if (isSuper) return false;
      const mods = modulesForPath(pathname);
      if (!mods || mods.includes(SUPER)) return false;
      const writable = mods.filter((k) => !access?.catalog.find((c) => c.key === k)?.viewOnly);
      if (!writable.length) return false; // view-only modules (dashboard/reports) have nothing to change
      return can(mods, "view") && !can(writable, "manage");
    };

    const firstAllowedHref = () => {
      if (!access) return null;
      for (const m of access.catalog) {
        if (can(m.key, "view")) return m.paths[0];
      }
      return null;
    };

    return { loading, access, isSuper, can, modulesForPath, canOpenPath, isReadOnlyPath, firstAllowedHref, reload };
  }, [access, loading, reload]);

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAdminAccess(): Ctx {
  const ctx = useContext(AccessContext);
  if (!ctx) {
    // Used outside the admin layout (e.g. shared components): behave as "no restrictions known".
    return {
      loading: false,
      access: null,
      isSuper: true,
      can: () => true,
      modulesForPath: () => null,
      canOpenPath: () => true,
      isReadOnlyPath: () => false,
      firstAllowedHref: () => "/admin",
      reload: async () => {},
    };
  }
  return ctx;
}
