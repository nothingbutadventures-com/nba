"use client";

import React, { useMemo } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import ListSubheader from "@mui/material/ListSubheader";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { CrmMeta } from "../useCrmMeta";
import { SOURCE_LABELS, STAGE_META, Stage } from "@/lib/crm";
import { FieldOption, LEAD_FIELDS, NO_VALUE_OPERATORS, NUMERIC_OPERATORS, OPERATOR_LABELS, TRIGGER_FIELDS, customFieldOptions } from "./workflowLabels";

export interface WfRule {
  field: string;
  operator: string;
  value?: any;
}

interface Props {
  match: "all" | "any";
  rules: WfRule[];
  meta: CrmMeta;
  onChange: (next: { match: "all" | "any"; rules: WfRule[] }) => void;
  /** extra field options, e.g. HTTP results */
  extraFields?: FieldOption[];
}

const OPERATORS_ORDER = ["equals", "not_equals", "contains", "not_contains", "starts_with", "gt", "gte", "lt", "lte", "is_set", "is_not_set", "in", "not_in", "has_tag", "older_than_days", "within_days"];

/** Normalise a field path to the form the backend resolves (lead.* / trigger.* / http.*) */
const normaliseField = (f: string) => (!f || /^(lead|trigger|http)\./.test(f) ? f : `lead.${f}`);

function ValueInput({ rule, meta, onChange }: { rule: WfRule; meta: CrmMeta; onChange: (v: any) => void }) {
  const { field, operator } = rule;
  const common = { size: "small" as const, fullWidth: true, placeholder: "Value" };
  if (NO_VALUE_OPERATORS.includes(operator)) return <Typography variant="caption" sx={{ color: "#94a3b8", px: 1 }}>No value needed</Typography>;
  if (NUMERIC_OPERATORS.includes(operator)) return <TextField {...common} type="number" value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} />;
  if (operator === "has_tag") {
    return (
      <TextField {...common} select value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }}>
        <MenuItem value="" disabled>Choose a tag</MenuItem>
        {meta.tags.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
      </TextField>
    );
  }
  if (["equals", "not_equals"].includes(operator)) {
    if (field === "lead.stage" || field === "trigger.to" || field === "trigger.from") {
      return (
        <TextField {...common} select value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="" disabled>Choose a stage</MenuItem>
          {meta.stages.map((s) => <MenuItem key={s.key} value={s.key}>{STAGE_META[s.key as Stage]?.label || s.key}</MenuItem>)}
        </TextField>
      );
    }
    if (field === "lead.source") {
      return (
        <TextField {...common} select value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="" disabled>Choose a source</MenuItem>
          {meta.sources.map((s) => <MenuItem key={s} value={s}>{SOURCE_LABELS[s] || s}</MenuItem>)}
        </TextField>
      );
    }
    if (field === "lead.temperature") {
      return (
        <TextField {...common} select value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="" disabled>Choose</MenuItem>
          {["hot", "warm", "cold"].map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
        </TextField>
      );
    }
    if (field === "lead.subscribed") {
      return (
        <TextField {...common} select value={String(rule.value ?? "")} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="" disabled>Choose</MenuItem>
          <MenuItem value="true">Yes</MenuItem>
          <MenuItem value="false">No</MenuItem>
        </TextField>
      );
    }
    const cf = field.startsWith("lead.custom.") ? meta.customFields.find((d) => d.key === field.slice(12)) : undefined;
    if (cf && ["select", "multiselect"].includes(cf.type) && cf.options?.length) {
      return (
        <TextField {...common} select value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="" disabled>Choose an option</MenuItem>
          {cf.options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
        </TextField>
      );
    }
    if (cf?.type === "checkbox") {
      return (
        <TextField {...common} select value={String(rule.value ?? "")} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }}>
          <MenuItem value="" disabled>Choose</MenuItem>
          <MenuItem value="true">Checked</MenuItem>
          <MenuItem value="false">Unchecked</MenuItem>
        </TextField>
      );
    }
  }
  const hint = ["in", "not_in"].includes(operator) ? "Comma separated, e.g. query, website" : "Value";
  return <TextField {...common} placeholder={hint} value={rule.value ?? ""} onChange={(e) => onChange(e.target.value)} />;
}

/** Reusable "all / any of these conditions" editor (used by If/else nodes). */
export default function WorkflowRuleBuilder({ match, rules, meta, onChange, extraFields }: Props) {
  const fieldOptions = useMemo<FieldOption[]>(() => [...LEAD_FIELDS, ...customFieldOptions(meta.customFields), ...TRIGGER_FIELDS, ...(extraFields || [])], [meta.customFields, extraFields]);
  const groups = useMemo(() => {
    const m = new Map<string, FieldOption[]>();
    fieldOptions.forEach((f) => m.set(f.group, [...(m.get(f.group) || []), f]));
    return [...m.entries()];
  }, [fieldOptions]);
  const known = new Set(fieldOptions.map((f) => f.value));
  const operators = OPERATORS_ORDER.filter((o) => !meta.operators.length || meta.operators.includes(o));

  const setRule = (i: number, patch: Partial<WfRule>) => {
    const next = rules.map((r, idx) => (idx === i ? { ...r, ...patch } : r));
    onChange({ match, rules: next });
  };

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.25 }}>
        <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600 }}>Take the Yes path when</Typography>
        <ToggleButtonGroup size="small" exclusive value={match} onChange={(_e, v) => v && onChange({ match: v, rules })} aria-label="Match mode">
          <ToggleButton value="all" sx={{ textTransform: "none", py: 0.25, px: 1.25, fontSize: "0.75rem" }}>all</ToggleButton>
          <ToggleButton value="any" sx={{ textTransform: "none", py: 0.25, px: 1.25, fontSize: "0.75rem" }}>any</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="caption" sx={{ color: "#475569", fontWeight: 600 }}>rules match</Typography>
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        {rules.map((r, i) => {
          const field = normaliseField(r.field);
          const unknown = field && !known.has(field);
          return (
            <Box key={i} sx={{ border: "1px solid #e2e8f0", borderRadius: "6px", p: 1, bgcolor: "#f8fafc", position: "relative" }}>
              <IconButton size="small" aria-label="Remove rule" onClick={() => onChange({ match, rules: rules.filter((_, idx) => idx !== i) })} disabled={rules.length === 1} sx={{ position: "absolute", top: 2, right: 2, p: 0.25 }}>
                <CloseRoundedIcon sx={{ fontSize: 15 }} />
              </IconButton>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75, pr: 2.5 }}>
                <TextField select size="small" fullWidth value={field} onChange={(e) => setRule(i, { field: e.target.value, value: "" })} slotProps={{ select: { displayEmpty: true, MenuProps: { slotProps: { paper: { sx: { maxHeight: 340 } } } } } }} aria-label="Field">
                  <MenuItem value="" disabled>Choose a field</MenuItem>
                  {unknown && <MenuItem value={field}>{field}</MenuItem>}
                  {groups.flatMap(([g, items]) => [
                    <ListSubheader key={`h-${g}`} sx={{ lineHeight: "28px", fontSize: "0.68rem", textTransform: "uppercase" }}>{g}</ListSubheader>,
                    ...items.map((f) => <MenuItem key={f.value} value={f.value}>{f.label}</MenuItem>),
                  ])}
                </TextField>
                <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0.75 }}>
                  <TextField select size="small" value={r.operator || ""} onChange={(e) => setRule(i, { operator: e.target.value, ...(NO_VALUE_OPERATORS.includes(e.target.value) ? { value: "" } : {}) })} slotProps={{ select: { displayEmpty: true } }} aria-label="Operator">
                    <MenuItem value="" disabled>Condition</MenuItem>
                    {operators.map((o) => <MenuItem key={o} value={o}>{OPERATOR_LABELS[o] || o}</MenuItem>)}
                  </TextField>
                  <ValueInput rule={{ ...r, field }} meta={meta} onChange={(v) => setRule(i, { value: v })} />
                </Box>
              </Box>
            </Box>
          );
        })}
      </Box>
      <Button size="small" startIcon={<AddRoundedIcon />} onClick={() => onChange({ match, rules: [...rules, { field: "lead.stage", operator: "equals", value: "" }] })} sx={{ mt: 1 }}>
        Add rule
      </Button>
    </Box>
  );
}
