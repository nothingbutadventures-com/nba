"use client";

import React from "react";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Autocomplete from "@mui/material/Autocomplete";
import InputAdornment from "@mui/material/InputAdornment";
import type { CustomFieldDef } from "./useCrmMeta";

interface Props {
  def: CustomFieldDef;
  value: any;
  onChange: (value: any) => void;
  size?: "small" | "medium";
  disabled?: boolean;
}

/** Renders the right input for a custom field definition. Values: string | number | boolean | string[] | undefined */
export default function CustomFieldInput({ def, value, onChange, size = "small", disabled }: Props) {
  const label = `${def.label}${def.required ? " *" : ""}`;
  const helper = def.helpText || undefined;

  switch (def.type) {
    case "select":
      return (
        <TextField select size={size} label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} fullWidth helperText={helper} disabled={disabled}>
          <MenuItem value="">
            <em>None</em>
          </MenuItem>
          {(def.options || []).map((o) => (
            <MenuItem key={o} value={o}>
              {o}
            </MenuItem>
          ))}
        </TextField>
      );
    case "multiselect":
      return (
        <Autocomplete
          multiple
          size={size}
          options={def.options || []}
          value={Array.isArray(value) ? value : []}
          onChange={(_, v) => onChange(v)}
          disabled={disabled}
          renderInput={(params) => <TextField {...params} label={label} helperText={helper} />}
        />
      );
    case "checkbox":
      return (
        <FormControlLabel
          control={<Checkbox size="small" checked={!!value} onChange={(e) => onChange(e.target.checked)} disabled={disabled} sx={{ color: "#94a3b8", "&.Mui-checked": { color: "#0f172a" } }} />}
          label={<span style={{ fontSize: "0.8125rem" }}>{label}</span>}
        />
      );
    case "textarea":
      return <TextField size={size} label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} multiline minRows={2} fullWidth helperText={helper} disabled={disabled} />;
    case "date":
      return (
        <TextField
          size={size}
          label={label}
          type="date"
          value={typeof value === "string" ? value.slice(0, 10) : ""}
          onChange={(e) => onChange(e.target.value)}
          fullWidth
          helperText={helper}
          disabled={disabled}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      );
    case "number":
    case "currency":
      return (
        <TextField
          size={size}
          label={label}
          type="number"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? "" : e.target.value)}
          fullWidth
          helperText={helper}
          disabled={disabled}
          slotProps={def.type === "currency" ? { input: { startAdornment: <InputAdornment position="start">$</InputAdornment> } } : undefined}
        />
      );
    case "email":
      return <TextField size={size} label={label} type="email" value={value ?? ""} onChange={(e) => onChange(e.target.value)} fullWidth helperText={helper} disabled={disabled} />;
    case "url":
      return <TextField size={size} label={label} type="url" value={value ?? ""} onChange={(e) => onChange(e.target.value)} fullWidth helperText={helper} disabled={disabled} placeholder="https://" />;
    case "phone":
      return <TextField size={size} label={label} type="tel" value={value ?? ""} onChange={(e) => onChange(e.target.value)} fullWidth helperText={helper} disabled={disabled} />;
    default:
      return <TextField size={size} label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} fullWidth helperText={helper} disabled={disabled} />;
  }
}

/** Format a stored custom value for read-only display */
export const formatCustomValue = (def: CustomFieldDef, value: any): string => {
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
  if (def.type === "checkbox") return value ? "Yes" : "No";
  if (def.type === "currency") return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(value) || 0);
  if (def.type === "number") return new Intl.NumberFormat("en-US").format(Number(value) || 0);
  if (def.type === "date") {
    const d = new Date(value);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  return String(value);
};

/** Drop empty entries so we never send "" for a field the user left blank */
export const cleanCustom = (values: Record<string, any>): Record<string, any> => {
  const out: Record<string, any> = {};
  Object.entries(values).forEach(([k, v]) => {
    if (v === "" || v === undefined || v === null || (Array.isArray(v) && !v.length)) return;
    out[k] = v;
  });
  return out;
};
