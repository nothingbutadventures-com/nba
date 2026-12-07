"use client";

import React, { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Autocomplete from "@mui/material/Autocomplete";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import { crm, STAGES, STAGE_META, SOURCE_LABELS, TeamMember } from "@/lib/crm";

export interface CrmMeta {
  stages: { key: string; probability: number }[];
  sources: string[];
  triggers: string[];
  stepTypes: string[];
  team: TeamMember[];
  tags: string[];
  mergeTags: string[];
}

let metaCache: CrmMeta | null = null;
export function useCrmMeta() {
  const [meta, setMeta] = useState<CrmMeta | null>(metaCache);
  useEffect(() => {
    if (metaCache) return;
    crm
      .get("/meta")
      .then((r) => {
        metaCache = r.data;
        setMeta(r.data);
      })
      .catch(() => {});
  }, []);
  return meta;
}

export type AudienceFilterValue = {
  stages?: string[];
  sources?: string[];
  tags?: string[];
  excludeTags?: string[];
  owner?: string;
  minScore?: number | string;
  maxScore?: number | string;
  temperature?: string;
  hasPhone?: boolean;
  subscribed?: boolean;
  destination?: string;
  country?: string;
  createdAfter?: string;
  createdBefore?: string;
  inactiveDays?: number | string;
};

const clean = (v: AudienceFilterValue): AudienceFilterValue => {
  const out: any = {};
  Object.entries(v).forEach(([k, val]) => {
    if (val === undefined || val === null || val === "" || val === false) return;
    if (Array.isArray(val) && !val.length) return;
    out[k] = val;
  });
  return out;
};

export function useMatchCount(filters: AudienceFilterValue, enabled = true) {
  const [count, setCount] = useState<number | null>(null);
  const key = JSON.stringify(filters || {});
  useEffect(() => {
    if (!enabled) return;
    setCount(null);
    const t = setTimeout(() => {
      crm
        .post("/segments/preview", { filters: JSON.parse(key) })
        .then((r) => setCount(r.data.count))
        .catch(() => setCount(null));
    }, 400);
    return () => clearTimeout(t);
  }, [key, enabled]);
  return count;
}

export default function AudienceFilters({
  value,
  onChange,
  showCount = true,
  compact,
  disabled,
}: {
  value: AudienceFilterValue;
  onChange: (v: AudienceFilterValue) => void;
  showCount?: boolean;
  compact?: boolean;
  disabled?: boolean;
}) {
  const meta = useCrmMeta();
  const v = value || {};
  const set = (patch: AudienceFilterValue) => onChange(clean({ ...v, ...patch }));
  const count = useMatchCount(clean(v), showCount);
  const active = Object.keys(clean(v)).length;
  const half = compact ? 12 : 6;

  return (
    <Box>
      <Typography variant="caption" sx={{ color: "#64748b", fontWeight: 600, display: "block", mb: 0.75 }}>
        Stages
      </Typography>
      <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", mb: 2 }}>
        {STAGES.map((s) => {
          const on = v.stages?.includes(s);
          const m = STAGE_META[s];
          return (
            <Chip
              key={s}
              size="small"
              label={m.label}
              disabled={disabled}
              onClick={() => set({ stages: on ? v.stages!.filter((x) => x !== s) : [...(v.stages || []), s] })}
              sx={{ bgcolor: on ? m.bg : "#fff", color: on ? m.color : "#64748b", border: `1px solid ${on ? m.color : "#e2e8f0"}`, cursor: "pointer" }}
            />
          );
        })}
      </Box>
      <Grid container spacing={1.5}>
        <Grid size={{ xs: 12, sm: half }}>
          <Autocomplete
            multiple
            size="small"
            disabled={disabled}
            options={(meta?.sources || Object.keys(SOURCE_LABELS)) as string[]}
            getOptionLabel={(o) => SOURCE_LABELS[o] || o}
            value={v.sources || []}
            onChange={(_, val) => set({ sources: val })}
            renderInput={(p) => <TextField {...p} label="Sources" placeholder="Any" />}
            slotProps={{ chip: { size: "small" } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: half }}>
          <TextField select size="small" fullWidth label="Owner" disabled={disabled} value={v.owner || ""} onChange={(e) => set({ owner: e.target.value })}>
            <MenuItem value="">Anyone</MenuItem>
            <MenuItem value="unassigned">Unassigned</MenuItem>
            {meta?.team.map((t) => (
              <MenuItem key={t._id} value={t._id}>
                {t.name}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: half }}>
          <Autocomplete
            multiple
            freeSolo
            size="small"
            disabled={disabled}
            options={meta?.tags || []}
            value={v.tags || []}
            onChange={(_, val) => set({ tags: val.map((x) => String(x).toLowerCase().trim()).filter(Boolean) })}
            renderInput={(p) => <TextField {...p} label="Has any tag" placeholder="Type and press enter" />}
            slotProps={{ chip: { size: "small" } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: half }}>
          <Autocomplete
            multiple
            freeSolo
            size="small"
            disabled={disabled}
            options={meta?.tags || []}
            value={v.excludeTags || []}
            onChange={(_, val) => set({ excludeTags: val.map((x) => String(x).toLowerCase().trim()).filter(Boolean) })}
            renderInput={(p) => <TextField {...p} label="Exclude tags" placeholder="None" />}
            slotProps={{ chip: { size: "small" } }}
          />
        </Grid>
        <Grid size={{ xs: 6, sm: compact ? 6 : 3 }}>
          <TextField select size="small" fullWidth label="Temperature" disabled={disabled} value={v.temperature || ""} onChange={(e) => set({ temperature: e.target.value })}>
            <MenuItem value="">Any</MenuItem>
            <MenuItem value="hot">Hot (70+)</MenuItem>
            <MenuItem value="warm">Warm (40-69)</MenuItem>
            <MenuItem value="cold">Cold (&lt;40)</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 6, sm: compact ? 6 : 3 }}>
          <TextField
            select
            size="small"
            fullWidth
            label="Email consent"
            disabled={disabled}
            value={v.subscribed === undefined ? "" : String(v.subscribed)}
            onChange={(e) => {
              const val = e.target.value;
              const next: any = { ...v };
              if (val === "") delete next.subscribed;
              else next.subscribed = val === "true";
              onChange(clean(next));
            }}
          >
            <MenuItem value="">Any</MenuItem>
            <MenuItem value="true">Subscribed</MenuItem>
            <MenuItem value="false">Unsubscribed</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 6, sm: compact ? 6 : 3 }}>
          <TextField size="small" fullWidth type="number" label="Min score" disabled={disabled} value={v.minScore ?? ""} onChange={(e) => set({ minScore: e.target.value })} slotProps={{ htmlInput: { min: 0, max: 100 } }} />
        </Grid>
        <Grid size={{ xs: 6, sm: compact ? 6 : 3 }}>
          <TextField size="small" fullWidth type="number" label="Max score" disabled={disabled} value={v.maxScore ?? ""} onChange={(e) => set({ maxScore: e.target.value })} slotProps={{ htmlInput: { min: 0, max: 100 } }} />
        </Grid>
        <Grid size={{ xs: 12, sm: half }}>
          <TextField size="small" fullWidth label="Destination contains" disabled={disabled} value={v.destination || ""} onChange={(e) => set({ destination: e.target.value })} />
        </Grid>
        <Grid size={{ xs: 12, sm: half }}>
          <TextField size="small" fullWidth label="Country contains" disabled={disabled} value={v.country || ""} onChange={(e) => set({ country: e.target.value })} />
        </Grid>
        <Grid size={{ xs: 6, sm: compact ? 6 : 4 }}>
          <TextField size="small" fullWidth type="date" label="Created after" disabled={disabled} value={v.createdAfter || ""} onChange={(e) => set({ createdAfter: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        </Grid>
        <Grid size={{ xs: 6, sm: compact ? 6 : 4 }}>
          <TextField size="small" fullWidth type="date" label="Created before" disabled={disabled} value={v.createdBefore || ""} onChange={(e) => set({ createdBefore: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        </Grid>
        <Grid size={{ xs: 12, sm: compact ? 12 : 4 }}>
          <TextField size="small" fullWidth type="number" label="Inactive for (days)" disabled={disabled} value={v.inactiveDays ?? ""} onChange={(e) => set({ inactiveDays: e.target.value })} slotProps={{ htmlInput: { min: 1 } }} />
        </Grid>
      </Grid>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mt: 1.5, flexWrap: "wrap", gap: 1 }}>
        <FormControlLabel control={<Switch size="small" checked={!!v.hasPhone} disabled={disabled} onChange={(e) => set({ hasPhone: e.target.checked })} />} label={<Typography variant="body2">Has phone number</Typography>} />
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          {showCount && (
            <Typography variant="body2" sx={{ color: "#0f172a", fontWeight: 600 }}>
              {count === null ? "Counting…" : `${count.toLocaleString()} matching lead${count === 1 ? "" : "s"}`}
            </Typography>
          )}
          {active > 0 && (
            <Button size="small" onClick={() => onChange({})} disabled={disabled}>
              Clear filters
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  );
}
