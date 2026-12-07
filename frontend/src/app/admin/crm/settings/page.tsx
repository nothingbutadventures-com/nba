"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Autocomplete from "@mui/material/Autocomplete";
import Collapse from "@mui/material/Collapse";
import Alert from "@mui/material/Alert";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import Grid from "@mui/material/Grid";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import { api } from "@/lib/api";
import { crm, STAGES, STAGE_META, SOURCE_LABELS } from "@/lib/crm";
import { PageShell, PageHeader, SectionCard, EmptyState, ConfirmDialog, useToast } from "@/components/admin/crm/common";
import { invalidateCrmMeta, CustomFieldDef } from "@/components/admin/crm/useCrmMeta";

/* ───────────── types ───────────── */
interface ScoringRule { id: string; name?: string; active: boolean; field: string; operator: string; value?: any; points: number }
interface AssignRule { id: string; name?: string; active: boolean; match: { sources: string[]; tags: string[]; destination?: string; country?: string; minScore?: number }; assignTo: string }
interface Settings {
  customFields: CustomFieldDef[];
  scoring: { useDefaultModel: boolean; rules: ScoringRule[] };
  assignment: { enabled: boolean; pool: string[]; rules: AssignRule[] };
  stageRules: Record<string, { requiredFields: string[] }>;
}
interface Member { _id: string; name: string; email: string }

const uid = () => Math.random().toString(36).slice(2, 10);
const slugKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^[^a-z]+/, "").slice(0, 30);
const move = <T,>(arr: T[], i: number, d: number) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const c = [...arr];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
};

const TYPE_LABEL: Record<string, string> = { text: "Short text", textarea: "Long text", number: "Number", currency: "Currency", date: "Date", select: "Dropdown", multiselect: "Multi-select", checkbox: "Checkbox", url: "URL", email: "Email", phone: "Phone" };
const OP_LABEL: Record<string, string> = {
  equals: "is", not_equals: "is not", contains: "contains", not_contains: "does not contain", starts_with: "starts with", gt: "is greater than", gte: "is at least", lt: "is less than", lte: "is at most",
  is_set: "is filled in", is_not_set: "is empty", in: "is one of (comma list)", not_in: "is none of (comma list)", has_tag: "has tag", older_than_days: "is older than (days)", within_days: "is within last (days)",
};
const NO_VALUE_OPS = ["is_set", "is_not_set"];

const SCORE_FIELDS: { value: string; label: string; kind: "text" | "number" | "stage" | "source" | "bool" | "tags" }[] = [
  { value: "stage", label: "Stage", kind: "stage" },
  { value: "source", label: "Source", kind: "source" },
  { value: "destinationInterest", label: "Destination interest", kind: "text" },
  { value: "country", label: "Country", kind: "text" },
  { value: "city", label: "City", kind: "text" },
  { value: "budget", label: "Budget", kind: "number" },
  { value: "travelers", label: "Travellers", kind: "number" },
  { value: "dealValue", label: "Deal value", kind: "number" },
  { value: "bookingsCount", label: "Bookings count", kind: "number" },
  { value: "lifetimeValue", label: "Lifetime value", kind: "number" },
  { value: "tags", label: "Tags", kind: "tags" },
  { value: "subscribed", label: "Subscribed to email", kind: "bool" },
  { value: "engagement.emailsOpened", label: "Emails opened", kind: "number" },
  { value: "engagement.emailsClicked", label: "Emails clicked", kind: "number" },
  { value: "callAttempts", label: "Call attempts", kind: "number" },
];

const GATE_FIELDS = [
  { value: "dealValue", label: "Deal value" }, { value: "budget", label: "Budget" }, { value: "phone", label: "Phone" }, { value: "email", label: "Email" },
  { value: "destinationInterest", label: "Destination" }, { value: "travelers", label: "Travellers" }, { value: "travelDates", label: "Travel dates" }, { value: "owner", label: "Owner" }, { value: "notes", label: "Notes" },
];

/* ───────────── small shared bits ───────────── */
function SaveBar({ dirty, saving, onSave, onReset, hint }: { dirty: boolean; saving: boolean; onSave: () => void; onReset: () => void; hint?: string }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, mt: 2, flexWrap: "wrap" }}>
      <Typography variant="caption" sx={{ color: dirty ? "#b45309" : "#94a3b8", fontWeight: 600 }}>
        {dirty ? "You have unsaved changes" : hint || "All changes saved"}
      </Typography>
      <Box sx={{ display: "flex", gap: 1 }}>
        <Button variant="outlined" size="small" disabled={!dirty || saving} onClick={onReset}>Discard</Button>
        <Button variant="contained" size="small" startIcon={<SaveRoundedIcon sx={{ fontSize: 16 }} />} disabled={!dirty || saving} onClick={onSave}>{saving ? "Saving…" : "Save changes"}</Button>
      </Box>
    </Box>
  );
}

function CopyBlock({ label, text }: { label: string; text: string }) {
  const toast = useToast();
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.5 }}>
        <Typography variant="caption" sx={{ fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", fontSize: "0.66rem" }}>{label}</Typography>
        <Button size="small" startIcon={<ContentCopyRoundedIcon sx={{ fontSize: 14 }} />} onClick={() => { navigator.clipboard?.writeText(text); toast("Copied to clipboard"); }} sx={{ minWidth: 0, fontSize: "0.72rem" }}>Copy</Button>
      </Box>
      <Box component="pre" sx={{ m: 0, p: 1.5, bgcolor: "#0f172a", color: "#e2e8f0", borderRadius: "6px", fontSize: "0.75rem", lineHeight: 1.6, overflowX: "auto", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{text}</Box>
    </Box>
  );
}

function OptionsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <Autocomplete multiple freeSolo size="small" options={[]} value={value} onChange={(_, v) => onChange(Array.from(new Set(v.map((x) => String(x).trim()).filter(Boolean))))}
      renderValue={(vals, getItemProps) => vals.map((t, i) => { const { key, ...rest } = getItemProps({ index: i }); return <Chip key={key} size="small" label={t} {...rest} sx={{ bgcolor: "#f1f5f9", fontWeight: 500 }} />; })}
      renderInput={(params) => <TextField {...params} label="Options" placeholder={value.length ? "" : "Type an option and press Enter"} helperText="Press Enter after each option" />} />
  );
}

/* ───────────── Custom fields tab ───────────── */
function CustomFieldsTab({ value, onChange, types }: { value: CustomFieldDef[]; onChange: (v: CustomFieldDef[]) => void; types: string[] }) {
  const [editing, setEditing] = useState<{ index: number | null; draft: CustomFieldDef; keyTouched: boolean } | null>(null);
  const [deleteIdx, setDeleteIdx] = useState<number | null>(null);

  const open = (index: number | null) =>
    setEditing({ index, keyTouched: index !== null, draft: index !== null ? { ...value[index], options: [...(value[index].options || [])] } : { key: "", label: "", type: "text", options: [], required: false, showInList: false, helpText: "" } });

  const commit = () => {
    if (!editing) return;
    const d = editing.draft;
    const next = [...value];
    if (editing.index === null) next.push(d);
    else next[editing.index] = d;
    onChange(next);
    setEditing(null);
  };

  const d = editing?.draft;
  const needsOptions = d && ["select", "multiselect"].includes(d.type);
  const keyClash = !!d && editing!.index === null && value.some((f) => f.key === d.key);
  const valid = !!d && !!d.label.trim() && /^[a-z][a-z0-9_]{0,29}$/.test(d.key) && !keyClash && (!needsOptions || (d.options || []).length > 0);

  return (
    <SectionCard title="Custom fields" padded={false} action={<Button size="small" variant="contained" startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />} onClick={() => open(null)}>Add field</Button>}>
      <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid #f1f5f9" }}>
        <Typography variant="body2" sx={{ color: "#64748b" }}>
          Capture the details that matter to your marketing — party size, trip type, how they heard about you. Custom fields appear on every lead, can be filled by web forms and imports, used in segments, scoring rules and workflow conditions.
        </Typography>
      </Box>
      {value.length === 0 ? (
        <EmptyState title="No custom fields yet" body="Add a field such as “Trip type” (dropdown) or “Preferred month” (date)." action={<Button variant="contained" size="small" startIcon={<AddRoundedIcon />} onClick={() => open(null)}>Add your first field</Button>} />
      ) : (
        value.map((f, i) => (
          <Box key={f.key} sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1.25, borderBottom: i < value.length - 1 ? "1px solid #f1f5f9" : "none", flexWrap: "wrap" }}>
            <Box sx={{ flex: 1, minWidth: 220 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                <Typography sx={{ fontWeight: 600, fontSize: "0.85rem", color: "#0f172a" }}>{f.label}</Typography>
                <Chip size="small" label={TYPE_LABEL[f.type] || f.type} sx={{ bgcolor: "#f1f5f9", color: "#475569" }} />
                {f.required && <Chip size="small" label="Required" sx={{ bgcolor: "#fef3c7", color: "#b45309" }} />}
                {f.showInList && <Chip size="small" label="In leads list" sx={{ bgcolor: "#e0f2fe", color: "#0369a1" }} />}
              </Box>
              <Typography variant="caption" sx={{ color: "#94a3b8", fontFamily: "ui-monospace, Menlo, monospace" }}>custom.{f.key}</Typography>
              {!!f.options?.length && (
                <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: 0.5 }}>
                  {f.options.map((o) => <Chip key={o} size="small" variant="outlined" label={o} sx={{ height: 20, fontSize: "0.68rem" }} />)}
                </Box>
              )}
            </Box>
            <Box sx={{ display: "flex", alignItems: "center" }}>
              <Tooltip title="Move up"><span><IconButton size="small" disabled={i === 0} onClick={() => onChange(move(value, i, -1))}><ArrowUpwardRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
              <Tooltip title="Move down"><span><IconButton size="small" disabled={i === value.length - 1} onClick={() => onChange(move(value, i, 1))}><ArrowDownwardRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
              <Tooltip title="Edit"><IconButton size="small" onClick={() => open(i)}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Delete"><IconButton size="small" onClick={() => setDeleteIdx(i)} sx={{ "&:hover": { color: "#ef4444" } }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Tooltip>
            </Box>
          </Box>
        ))
      )}

      <Dialog open={!!editing} onClose={() => setEditing(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>{editing?.index === null ? "Add custom field" : "Edit custom field"}</DialogTitle>
        {d && (
          <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
            <TextField size="small" label="Label" value={d.label} autoFocus onChange={(e) => setEditing((p) => p && { ...p, draft: { ...p.draft, label: e.target.value, key: p.keyTouched ? p.draft.key : slugKey(e.target.value) } })} helperText="Shown to your team and on forms" />
            <TextField size="small" label="Field key" value={d.key} disabled={editing!.index !== null} error={!!d.key && (!/^[a-z][a-z0-9_]{0,29}$/.test(d.key) || keyClash)}
              onChange={(e) => setEditing((p) => p && { ...p, keyTouched: true, draft: { ...p.draft, key: e.target.value.toLowerCase() } })}
              helperText={keyClash ? "A field with this key already exists" : editing!.index !== null ? "The key can't be changed after saving" : "Lowercase letters, numbers and underscores — used in workflows and imports (custom.key)"} />
            <TextField size="small" select label="Type" value={d.type} onChange={(e) => setEditing((p) => p && { ...p, draft: { ...p.draft, type: e.target.value as CustomFieldDef["type"] } })}>
              {types.map((t) => <MenuItem key={t} value={t}>{TYPE_LABEL[t] || t}</MenuItem>)}
            </TextField>
            {needsOptions && <OptionsInput value={d.options || []} onChange={(options) => setEditing((p) => p && { ...p, draft: { ...p.draft, options } })} />}
            <TextField size="small" label="Help text (optional)" value={d.helpText || ""} onChange={(e) => setEditing((p) => p && { ...p, draft: { ...p.draft, helpText: e.target.value.slice(0, 160) } })} />
            <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
              <FormControlLabel control={<Switch size="small" checked={!!d.required} onChange={(e) => setEditing((p) => p && { ...p, draft: { ...p.draft, required: e.target.checked } })} />} label={<Typography variant="body2">Required on forms</Typography>} />
              <FormControlLabel control={<Switch size="small" checked={!!d.showInList} onChange={(e) => setEditing((p) => p && { ...p, draft: { ...p.draft, showInList: e.target.checked } })} />} label={<Typography variant="body2">Show as column in leads list</Typography>} />
            </Box>
          </DialogContent>
        )}
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setEditing(null)}>Cancel</Button>
          <Button variant="contained" disabled={!valid} onClick={commit}>{editing?.index === null ? "Add field" : "Update field"}</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog open={deleteIdx !== null} danger title="Remove this custom field?" confirmLabel="Remove field"
        body="The values already stored on leads are kept, but the field is hidden everywhere until you add it back with the same key. Remember to save your changes."
        onClose={() => setDeleteIdx(null)} onConfirm={() => { if (deleteIdx !== null) onChange(value.filter((_, i) => i !== deleteIdx)); setDeleteIdx(null); }} />
    </SectionCard>
  );
}

/* ───────────── Scoring tab ───────────── */
function RuleValueInput({ rule, fieldDefs, onChange }: { rule: ScoringRule; fieldDefs: CustomFieldDef[]; onChange: (v: any) => void }) {
  if (NO_VALUE_OPS.includes(rule.operator)) return <TextField size="small" disabled value="" placeholder="No value needed" fullWidth />;
  const std = SCORE_FIELDS.find((f) => f.value === rule.field);
  const cf = rule.field.startsWith("custom.") ? fieldDefs.find((d) => d.key === rule.field.slice(7)) : undefined;
  const textual = ["in", "not_in", "contains", "not_contains", "starts_with", "has_tag"].includes(rule.operator);
  if (!textual && std?.kind === "stage") return <TextField size="small" select fullWidth value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} label="Value">{STAGES.map((s) => <MenuItem key={s} value={s}>{STAGE_META[s].label}</MenuItem>)}</TextField>;
  if (!textual && std?.kind === "source") return <TextField size="small" select fullWidth value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} label="Value">{Object.keys(SOURCE_LABELS).map((s) => <MenuItem key={s} value={s}>{SOURCE_LABELS[s]}</MenuItem>)}</TextField>;
  if (!textual && std?.kind === "bool") return <TextField size="small" select fullWidth value={String(rule.value ?? "")} onChange={(e) => onChange(e.target.value === "true")} label="Value"><MenuItem value="true">Yes</MenuItem><MenuItem value="false">No</MenuItem></TextField>;
  if (!textual && cf && ["select", "multiselect"].includes(cf.type) && cf.options?.length) return <TextField size="small" select fullWidth value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} label="Value">{cf.options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}</TextField>;
  const numeric = ["gt", "gte", "lt", "lte", "older_than_days", "within_days"].includes(rule.operator) || std?.kind === "number" || (cf && ["number", "currency"].includes(cf.type));
  return <TextField size="small" fullWidth label="Value" type={numeric ? "number" : "text"} value={rule.value ?? ""} onChange={(e) => onChange(numeric && e.target.value !== "" ? Number(e.target.value) : e.target.value)} />;
}

function ScoringTab({ value, onChange, operators, fieldDefs }: { value: Settings["scoring"]; onChange: (v: Settings["scoring"]) => void; operators: string[]; fieldDefs: CustomFieldDef[] }) {
  const [open, setOpen] = useState(false);
  const fieldOptions = useMemo(() => [...SCORE_FIELDS.map((f) => ({ value: f.value, label: f.label })), ...fieldDefs.map((d) => ({ value: `custom.${d.key}`, label: `${d.label} (custom)` }))], [fieldDefs]);
  const setRule = (i: number, patch: Partial<ScoringRule>) => onChange({ ...value, rules: value.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const ops = operators.length ? operators : Object.keys(OP_LABEL);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <SectionCard title="Scoring model">
        <FormControlLabel control={<Switch checked={value.useDefaultModel} onChange={(e) => onChange({ ...value, useDefaultModel: e.target.checked })} />}
          label={<Box><Typography sx={{ fontWeight: 600, fontSize: "0.85rem" }}>Use the built-in scoring model</Typography><Typography variant="caption" sx={{ color: "#64748b" }}>Turn off to score leads using only your own rules below (plus manual and workflow adjustments).</Typography></Box>} />
        <Button size="small" onClick={() => setOpen((o) => !o)} endIcon={<ExpandMoreRoundedIcon sx={{ transform: open ? "rotate(180deg)" : "none", transition: "0.15s" }} />} sx={{ mt: 1 }}>How the built-in model works</Button>
        <Collapse in={open}>
          <Box sx={{ mt: 1, p: 1.5, bgcolor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px", fontSize: "0.8rem", color: "#475569", lineHeight: 1.7 }}>
            <strong>Profile completeness:</strong> phone +8, destination +8, budget +8, travel dates +6, 2+ travellers +4.<br />
            <strong>Source:</strong> booking +20, enquiry +15, abandoned checkout +15, referral +12, affiliate +10, gift card +10, sign-up +8, website +6, newsletter +5 (others 2–8).<br />
            <strong>Engagement:</strong> each email opened +2 (max 10), each link clicked +5 (max 15), any outbound contact +5.<br />
            <strong>Stage:</strong> contacted +5, qualified +15, proposal +25, negotiation +30, won +40, lost -30.<br />
            <strong>Customers:</strong> any past booking +15. Score is capped between 0 and 100.
          </Box>
        </Collapse>
        <Box sx={{ display: "flex", gap: 1, mt: 2, flexWrap: "wrap" }}>
          <Chip size="small" label="Cold · below 40" sx={{ bgcolor: "#e0f2fe", color: "#0369a1" }} />
          <Chip size="small" label="Warm · 40 – 69" sx={{ bgcolor: "#fef3c7", color: "#b45309" }} />
          <Chip size="small" label="Hot · 70+" sx={{ bgcolor: "#fee2e2", color: "#b91c1c" }} />
        </Box>
      </SectionCard>

      <SectionCard title="Custom scoring rules" padded={false} action={<Button size="small" variant="contained" startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />} onClick={() => onChange({ ...value, rules: [...value.rules, { id: uid(), name: "", active: true, field: "budget", operator: "gte", value: 5000, points: 10 }] })}>Add rule</Button>}>
        <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid #f1f5f9" }}>
          <Typography variant="body2" sx={{ color: "#64748b" }}>Each rule adds (or removes) points when its condition is true. Scores are recalculated whenever a lead is next updated, so existing leads pick up new rules as they change.</Typography>
        </Box>
        {value.rules.length === 0 ? (
          <EmptyState title="No custom rules" body="Example: add 20 points when Budget is at least 5000." />
        ) : (
          value.rules.map((r, i) => (
            <Box key={r.id} sx={{ px: 2, py: 1.5, borderBottom: i < value.rules.length - 1 ? "1px solid #f1f5f9" : "none", opacity: r.active ? 1 : 0.55 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.25 }}>
                <TextField size="small" placeholder="Rule name (optional)" value={r.name || ""} onChange={(e) => setRule(i, { name: e.target.value })} sx={{ flex: 1, maxWidth: 320 }} />
                <FormControlLabel control={<Switch size="small" checked={r.active} onChange={(e) => setRule(i, { active: e.target.checked })} />} label={<Typography variant="caption">Active</Typography>} sx={{ ml: "auto", mr: 0 }} />
                <Tooltip title="Delete rule"><IconButton size="small" onClick={() => onChange({ ...value, rules: value.rules.filter((_, j) => j !== i) })} sx={{ "&:hover": { color: "#ef4444" } }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Tooltip>
              </Box>
              <Grid container spacing={1.25} sx={{ alignItems: "center" }}>
                <Grid size={{ xs: 12, sm: 3 }}><TextField size="small" select fullWidth label="When" value={r.field} onChange={(e) => setRule(i, { field: e.target.value, value: "" })}>{fieldOptions.map((f) => <MenuItem key={f.value} value={f.value}>{f.label}</MenuItem>)}</TextField></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField size="small" select fullWidth label="Condition" value={r.operator} onChange={(e) => setRule(i, { operator: e.target.value })}>{ops.map((o) => <MenuItem key={o} value={o}>{OP_LABEL[o] || o}</MenuItem>)}</TextField></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><RuleValueInput rule={r} fieldDefs={fieldDefs} onChange={(v) => setRule(i, { value: v })} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField size="small" fullWidth type="number" label="Points" value={r.points} onChange={(e) => setRule(i, { points: Math.max(-100, Math.min(100, Number(e.target.value) || 0)) })} slotProps={{ htmlInput: { min: -100, max: 100 } }} helperText="-100 to 100" /></Grid>
              </Grid>
            </Box>
          ))
        )}
      </SectionCard>
    </Box>
  );
}

/* ───────────── Assignment tab ───────────── */
function AssignmentTab({ value, onChange, team }: { value: Settings["assignment"]; onChange: (v: Settings["assignment"]) => void; team: Member[] }) {
  const setRule = (i: number, patch: Partial<AssignRule>) => onChange({ ...value, rules: value.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const setMatch = (i: number, patch: Partial<AssignRule["match"]>) => setRule(i, { match: { ...value.rules[i].match, ...patch } });
  const poolMembers = team.filter((m) => value.pool.includes(m._id));
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <SectionCard title="Automatic lead assignment">
        <FormControlLabel control={<Switch checked={value.enabled} onChange={(e) => onChange({ ...value, enabled: e.target.checked })} />}
          label={<Box><Typography sx={{ fontWeight: 600, fontSize: "0.85rem" }}>Auto-assign new leads</Typography><Typography variant="caption" sx={{ color: "#64748b" }}>Every brand-new lead gets an owner the moment it is created — from forms, enquiries, imports of new contacts and webhooks.</Typography></Box>} />
        <Alert severity="info" icon={false} sx={{ mt: 2, bgcolor: "#f8fafc", border: "1px solid #e2e8f0", color: "#475569", fontSize: "0.8rem" }}>
          How it works: rules are checked top to bottom and the <strong>first matching rule wins</strong>. If no rule matches, the lead goes to the next person in the pool using round robin
          ({poolMembers.length ? poolMembers.map((m) => m.name).join(", ") : "all admins, since no pool is selected"}).
        </Alert>
        <Box sx={{ mt: 2, maxWidth: 520 }}>
          <Autocomplete multiple size="small" options={team} value={poolMembers} getOptionLabel={(m) => m.name} isOptionEqualToValue={(a, b) => a._id === b._id}
            onChange={(_, v) => onChange({ ...value, pool: v.map((m) => m._id) })}
            renderInput={(p) => <TextField {...p} label="Round-robin pool" placeholder={poolMembers.length ? "" : "All admins"} helperText="Leave empty to rotate through every admin" />} />
        </Box>
      </SectionCard>

      <SectionCard title="Assignment rules" padded={false} action={<Button size="small" variant="contained" startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />} onClick={() => onChange({ ...value, rules: [...value.rules, { id: uid(), name: "", active: true, match: { sources: [], tags: [] }, assignTo: "round_robin" }] })}>Add rule</Button>}>
        {value.rules.length === 0 ? (
          <EmptyState title="No rules yet" body="Add a rule to route specific leads — for example Peru enquiries always go to your South America specialist." />
        ) : (
          value.rules.map((r, i) => (
            <Box key={r.id} sx={{ px: 2, py: 1.75, borderBottom: i < value.rules.length - 1 ? "1px solid #f1f5f9" : "none", opacity: r.active ? 1 : 0.55 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.25 }}>
                <Chip size="small" label={i + 1} sx={{ bgcolor: "#0f172a", color: "#fff", width: 22 }} />
                <TextField size="small" placeholder="Rule name" value={r.name || ""} onChange={(e) => setRule(i, { name: e.target.value })} sx={{ flex: 1, maxWidth: 300 }} />
                <Box sx={{ ml: "auto", display: "flex", alignItems: "center" }}>
                  <FormControlLabel control={<Switch size="small" checked={r.active} onChange={(e) => setRule(i, { active: e.target.checked })} />} label={<Typography variant="caption">Active</Typography>} sx={{ mr: 0.5 }} />
                  <IconButton size="small" disabled={i === 0} onClick={() => onChange({ ...value, rules: move(value.rules, i, -1) })}><ArrowUpwardRoundedIcon fontSize="small" /></IconButton>
                  <IconButton size="small" disabled={i === value.rules.length - 1} onClick={() => onChange({ ...value, rules: move(value.rules, i, 1) })}><ArrowDownwardRoundedIcon fontSize="small" /></IconButton>
                  <IconButton size="small" onClick={() => onChange({ ...value, rules: value.rules.filter((_, j) => j !== i) })} sx={{ "&:hover": { color: "#ef4444" } }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
                </Box>
              </Box>
              <Grid container spacing={1.25}>
                <Grid size={{ xs: 12, md: 4 }}>
                  <Autocomplete multiple size="small" options={Object.keys(SOURCE_LABELS)} value={r.match.sources || []} getOptionLabel={(s) => SOURCE_LABELS[s] || s} onChange={(_, v) => setMatch(i, { sources: v })} renderInput={(p) => <TextField {...p} label="Source is any of" placeholder={r.match.sources?.length ? "" : "Any source"} />} />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <Autocomplete multiple freeSolo size="small" options={[]} value={r.match.tags || []} onChange={(_, v) => setMatch(i, { tags: v.map((t) => String(t).trim().toLowerCase()).filter(Boolean) })} renderInput={(p) => <TextField {...p} label="Has any of these tags" placeholder={r.match.tags?.length ? "" : "Any tags"} />} />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}><TextField size="small" fullWidth label="Min. score" type="number" value={r.match.minScore ?? ""} onChange={(e) => setMatch(i, { minScore: e.target.value ? Number(e.target.value) : undefined })} /></Grid>
                <Grid size={{ xs: 12, md: 4 }}><TextField size="small" fullWidth label="Destination contains" value={r.match.destination || ""} onChange={(e) => setMatch(i, { destination: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, md: 4 }}><TextField size="small" fullWidth label="Country contains" value={r.match.country || ""} onChange={(e) => setMatch(i, { country: e.target.value })} /></Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <TextField size="small" select fullWidth label="Assign to" value={r.assignTo} onChange={(e) => setRule(i, { assignTo: e.target.value })}>
                    <MenuItem value="round_robin">Round robin (pool)</MenuItem>
                    {team.map((m) => <MenuItem key={m._id} value={m._id}>{m.name}</MenuItem>)}
                  </TextField>
                </Grid>
              </Grid>
            </Box>
          ))
        )}
      </SectionCard>
    </Box>
  );
}

/* ───────────── Stage requirements tab ───────────── */
function StageRulesTab({ value, onChange, fieldDefs }: { value: Settings["stageRules"]; onChange: (v: Settings["stageRules"]) => void; fieldDefs: CustomFieldDef[] }) {
  const options = useMemo(() => [...GATE_FIELDS, ...fieldDefs.map((d) => ({ value: `custom.${d.key}`, label: `${d.label} (custom)` }))], [fieldDefs]);
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label || v;
  const set = (stage: string, fields: string[]) => {
    const next = { ...value };
    if (fields.length) next[stage] = { requiredFields: fields };
    else delete next[stage];
    onChange(next);
  };
  return (
    <SectionCard title="Stage requirements" padded={false}>
      <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid #f1f5f9" }}>
        <Typography variant="body2" sx={{ color: "#64748b" }}>
          Keep your pipeline clean: choose the fields a lead must have before your team can move it into a stage. Workflows and call logging bypass these checks, and moving a lead to <strong>Lost</strong> always asks for a reason.
        </Typography>
      </Box>
      {STAGES.map((s, i) => (
        <Box key={s} sx={{ display: "flex", alignItems: "flex-start", gap: 2, px: 2, py: 1.5, borderBottom: i < STAGES.length - 1 ? "1px solid #f1f5f9" : "none", flexWrap: "wrap" }}>
          <Box sx={{ width: 130, pt: 0.75 }}>
            <Chip size="small" label={STAGE_META[s].label} sx={{ bgcolor: STAGE_META[s].bg, color: STAGE_META[s].color, fontWeight: 600 }} />
          </Box>
          <Box sx={{ flex: 1, minWidth: 260 }}>
            <Autocomplete multiple size="small" options={options.map((o) => o.value)} value={value[s]?.requiredFields || []} getOptionLabel={labelOf} onChange={(_, v) => set(s, v)}
              renderValue={(vals, getItemProps) => vals.map((t, idx) => { const { key, ...rest } = getItemProps({ index: idx }); return <Chip key={key} size="small" label={labelOf(t)} {...rest} sx={{ bgcolor: "#f1f5f9", fontWeight: 500 }} />; })}
              renderInput={(p) => <TextField {...p} placeholder={value[s]?.requiredFields?.length ? "" : s === "new" ? "No requirements (leads enter here freely)" : "No requirements"} />} />
          </Box>
        </Box>
      ))}
    </SectionCard>
  );
}

/* ───────────── Integrations tab ───────────── */
function IntegrationsTab() {
  const base = api.baseURL;
  const captureBody = `{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "phone": "+44 7700 900123",
  "destination": "Patagonia",
  "message": "Two of us, October",
  "source": "website"
}`;
  const curl = `curl -X POST ${base}/crm/public/capture \\
  -H "Content-Type: application/json" \\
  -d '${captureBody.replace(/\n\s*/g, " ")}'`;
  const fetchSnippet = `await fetch("${base}/crm/public/capture", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name, email, phone, destination, message,
    source: "newsletter", // website | newsletter | query | social | ads
    utm: { source: "instagram", campaign: "spring" },
  }),
});`;
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 6 }}>
        <SectionCard title="Public lead capture API">
          <Typography variant="body2" sx={{ color: "#64748b", mb: 1.5 }}>Post leads from any page or app. Existing contacts (matched by email) are merged, never duplicated. Limited to 15 submissions per hour per IP.</Typography>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            <CopyBlock label="Endpoint" text={`POST ${base}/crm/public/capture`} />
            <CopyBlock label="cURL" text={curl} />
            <CopyBlock label="JavaScript" text={fetchSnippet} />
          </Box>
        </SectionCard>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <SectionCard title="Inbound webhooks">
            <Typography variant="body2" sx={{ color: "#64748b", mb: 1.5 }}>Receive leads from Meta lead ads, Zapier, Typeform and other tools. Create a workflow with an <strong>Inbound webhook</strong> trigger to get its own secret URL, then activate it.</Typography>
            <Button component={Link} href="/admin/crm/automations" size="small" variant="outlined">Open workflows</Button>
          </SectionCard>
          <SectionCard title="Web forms">
            <Typography variant="body2" sx={{ color: "#64748b", mb: 1.5 }}>Build hosted lead forms with custom fields, consent and tracking — share a link or embed them on any site.</Typography>
            <Button component={Link} href="/admin/crm/forms" size="small" variant="outlined">Manage forms</Button>
          </SectionCard>
          <SectionCard title="Email tracking">
            <Typography variant="body2" sx={{ color: "#64748b" }}>Open and click tracking and unsubscribe links point to your API. Set <code>API_PUBLIC_URL</code> in the backend environment to the publicly reachable API address, otherwise recipients on the internet cannot reach those links. Email sending uses the configured Gmail credentials.</Typography>
          </SectionCard>
        </Box>
      </Grid>
    </Grid>
  );
}

/* ───────────── page ───────────── */
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export default function CrmSettingsPage() {
  const toast = useToast();
  const [tab, setTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [team, setTeam] = useState<Member[]>([]);
  const [fieldTypes, setFieldTypes] = useState<string[]>(Object.keys(TYPE_LABEL));
  const [operators, setOperators] = useState<string[]>([]);
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);

  const normalise = (s: any): Settings => ({
    customFields: (s.customFields || []).map((f: any) => ({ key: f.key, label: f.label, type: f.type, options: f.options || [], required: !!f.required, showInList: !!f.showInList, helpText: f.helpText || "" })),
    scoring: { useDefaultModel: s.scoring?.useDefaultModel !== false, rules: (s.scoring?.rules || []).map((r: any) => ({ id: r.id, name: r.name || "", active: r.active !== false, field: r.field, operator: r.operator, value: r.value, points: r.points })) },
    assignment: { enabled: !!s.assignment?.enabled, pool: (s.assignment?.pool || []).map(String), rules: (s.assignment?.rules || []).map((r: any) => ({ id: r.id, name: r.name || "", active: r.active !== false, match: { sources: r.match?.sources || [], tags: r.match?.tags || [], destination: r.match?.destination || "", country: r.match?.country || "", minScore: r.match?.minScore }, assignTo: r.assignTo })) },
    stageRules: s.stageRules || {},
  });

  useEffect(() => {
    let alive = true;
    crm.get("/settings").then((r) => {
      if (!alive) return;
      const s = normalise(r.data.settings);
      setSaved(s);
      setDraft(clone(s));
      setTeam(r.data.team || []);
      if (r.data.fieldTypes?.length) setFieldTypes(r.data.fieldTypes);
      setOperators(r.data.operators || []);
    }).catch((e) => toast(e.message, "error")).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const SECTIONS = ["customFields", "scoring", "assignment", "stageRules"] as const;
  const section = SECTIONS[tab] as (typeof SECTIONS)[number] | undefined;
  const dirty = !!(saved && draft && section && !eq(saved[section], draft[section]));
  const anyDirty = (i: number) => !!(saved && draft && !eq(saved[SECTIONS[i]], draft[SECTIONS[i]]));

  const update = useCallback(<K extends keyof Settings>(k: K, v: Settings[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d)), []);

  const save = async () => {
    if (!draft || !section) return;
    setSaving(true);
    try {
      const body: any = { [section]: draft[section] };
      if (section === "scoring") body.scoring = { ...draft.scoring, rules: draft.scoring.rules.map((r) => ({ ...r, value: NO_VALUE_OPS.includes(r.operator) ? undefined : r.value })) };
      const r = await crm.patch("/settings", body);
      const fresh = normalise(r.data.settings);
      // only replace the saved section so other tabs' unsaved edits survive
      setSaved((s) => (s ? { ...s, [section]: fresh[section] } : fresh));
      setDraft((d) => (d ? { ...d, [section]: clone(fresh[section]) } : fresh));
      invalidateCrmMeta();
      toast("Settings saved");
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const reset = () => saved && section && setDraft((d) => (d ? { ...d, [section]: clone(saved[section]) } : d));

  const tabs = ["Custom fields", "Lead scoring", "Assignment", "Stage requirements", "Integrations & API"];

  return (
    <PageShell maxWidth={1100}>
      <PageHeader title="CRM settings" subtitle="Tune the CRM to the way your marketing team works" />
      <Box sx={{ bgcolor: "#fff", border: "1px solid #e2e8f0", borderRadius: "6px", mb: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ minHeight: 42, "& .MuiTab-root": { minHeight: 42, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}>
          {tabs.map((t, i) => (
            <Tab key={t} label={<Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>{t}{i < 4 && anyDirty(i) && <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "#f59e0b" }} />}</Box>} />
          ))}
        </Tabs>
      </Box>

      {loading || !draft ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={90} />)}</Box>
      ) : (
        <>
          {tab === 0 && <CustomFieldsTab value={draft.customFields} onChange={(v) => update("customFields", v)} types={fieldTypes} />}
          {tab === 1 && <ScoringTab value={draft.scoring} onChange={(v) => update("scoring", v)} operators={operators} fieldDefs={draft.customFields} />}
          {tab === 2 && <AssignmentTab value={draft.assignment} onChange={(v) => update("assignment", v)} team={team} />}
          {tab === 3 && <StageRulesTab value={draft.stageRules} onChange={(v) => update("stageRules", v)} fieldDefs={draft.customFields} />}
          {tab === 4 && <IntegrationsTab />}
          {tab < 4 && <SaveBar dirty={dirty} saving={saving} onSave={save} onReset={reset} />}
        </>
      )}
    </PageShell>
  );
}
