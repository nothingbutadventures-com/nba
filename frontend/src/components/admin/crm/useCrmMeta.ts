"use client";

import { useEffect, useState } from "react";
import { crm, TeamMember } from "@/lib/crm";

export interface CustomFieldDef {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "currency" | "date" | "select" | "multiselect" | "checkbox" | "url" | "email" | "phone";
  options?: string[];
  required?: boolean;
  showInList?: boolean;
  helpText?: string;
}

export interface CrmMeta {
  stages: { key: string; probability: number }[];
  sources: string[];
  triggers: string[];
  nodeTypes: string[];
  stepTypes: string[];
  operators: string[];
  team: TeamMember[];
  tags: string[];
  mergeTags: string[];
  customFields: CustomFieldDef[];
}

const EMPTY: CrmMeta = { stages: [], sources: [], triggers: [], nodeTypes: [], stepTypes: [], operators: [], team: [], tags: [], mergeTags: [], customFields: [] };

// Module-level cache: meta is needed on almost every CRM screen, so share one request and
// serve stale-while-revalidate for 30s instead of refetching on every navigation.
let cached: CrmMeta | null = null;
let cachedAt = 0;
let inflight: Promise<CrmMeta> | null = null;

const fetchMeta = (): Promise<CrmMeta> => {
  if (!inflight) {
    inflight = crm
      .get("/meta")
      .then((r) => {
        cached = { ...EMPTY, ...r.data };
        cachedAt = Date.now();
        return cached as CrmMeta;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
};

/** Call after saving settings / creating tags so the next read is fresh */
export const invalidateCrmMeta = () => {
  cachedAt = 0;
};

export function useCrmMeta() {
  const [meta, setMeta] = useState<CrmMeta>(cached || EMPTY);
  const [loaded, setLoaded] = useState(!!cached);
  useEffect(() => {
    let alive = true;
    if (cached && Date.now() - cachedAt < 30000) {
      setMeta(cached);
      setLoaded(true);
      return;
    }
    fetchMeta()
      .then((m) => alive && setMeta(m))
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);
  return { meta, loaded };
}
