"use client";

import React, { useMemo, useRef, useState } from "react";
import TextField from "@mui/material/TextField";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListSubheader from "@mui/material/ListSubheader";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import DataObjectRoundedIcon from "@mui/icons-material/DataObjectRounded";
import { CustomFieldDef } from "../useCrmMeta";
import { BASE_VARIABLES, SITE_VARIABLES, TRIGGER_VARIABLES, VariableOption } from "./workflowLabels";

export const buildVariables = (customFields: CustomFieldDef[] = [], triggerType?: string, email = false): VariableOption[] => {
  const out: VariableOption[] = [...BASE_VARIABLES];
  customFields.forEach((d) => out.push({ value: `lead.custom.${d.key}`, label: d.label, group: "Custom fields" }));
  (TRIGGER_VARIABLES[triggerType || ""] || []).forEach((v) => out.push({ ...v, group: "Trigger" }));
  SITE_VARIABLES.forEach((v) => {
    if (!v.emailOnly || email) out.push(v);
  });
  return out;
};

interface Props {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  customFields?: CustomFieldDef[];
  triggerType?: string;
  multiline?: boolean;
  minRows?: number;
  maxRows?: number;
  placeholder?: string;
  helperText?: React.ReactNode;
  email?: boolean;
  monospace?: boolean;
  required?: boolean;
  error?: boolean;
  /** extra variables (e.g. HTTP results) */
  extraVariables?: VariableOption[];
}

/** Text input with an "Insert variable" menu that inserts {{...}} at the caret. */
export default function WorkflowMergeTagField({
  label, value, onChange, customFields, triggerType, multiline, minRows = 3, maxRows, placeholder, helperText, email, monospace, required, error, extraVariables,
}: Props) {
  const ref = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const caret = useRef<{ start: number; end: number } | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const vars = useMemo(() => [...buildVariables(customFields, triggerType, email), ...(extraVariables || [])], [customFields, triggerType, email, extraVariables]);
  const groups = useMemo(() => {
    const m = new Map<string, VariableOption[]>();
    vars.forEach((v) => m.set(v.group, [...(m.get(v.group) || []), v]));
    return [...m.entries()];
  }, [vars]);

  const remember = () => {
    const el = ref.current;
    if (el) caret.current = { start: el.selectionStart ?? value.length, end: el.selectionEnd ?? value.length };
  };

  const insert = (v: string) => {
    const token = `{{${v}}}`;
    const pos = caret.current || { start: value.length, end: value.length };
    const next = value.slice(0, pos.start) + token + value.slice(pos.end);
    onChange(next);
    setAnchor(null);
    const at = pos.start + token.length;
    caret.current = { start: at, end: at };
    requestAnimationFrame(() => {
      const el = ref.current;
      if (el) {
        el.focus();
        el.setSelectionRange(at, at);
      }
    });
  };

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.5, minHeight: 22 }}>
        <Typography variant="caption" sx={{ fontWeight: 600, color: error ? "error.main" : "#475569" }}>
          {label}
          {required ? " *" : ""}
        </Typography>
        <Button size="small" startIcon={<DataObjectRoundedIcon sx={{ fontSize: 14 }} />} onClick={(e) => { remember(); setAnchor(e.currentTarget); }} sx={{ fontSize: "0.7rem", py: 0, minHeight: 22, color: "#475569" }}>
          Insert variable
        </Button>
      </Box>
      <TextField
        fullWidth
        size="small"
        value={value}
        error={error}
        placeholder={placeholder}
        multiline={multiline}
        minRows={multiline ? minRows : undefined}
        maxRows={multiline ? maxRows : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={remember}
        onKeyUp={remember}
        onClick={remember}
        helperText={helperText}
        inputRef={ref}
        slotProps={{
          input: monospace ? { sx: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: "0.76rem", alignItems: "flex-start" } } : undefined,
          htmlInput: { "aria-label": label },
        }}
      />
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { maxHeight: 360, minWidth: 250 } } }}>
        {groups.map(([group, items]) => [
          <ListSubheader key={`h-${group}`} sx={{ lineHeight: "28px", fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            {group}
          </ListSubheader>,
          ...items.map((v) => (
            <MenuItem key={v.value} dense onClick={() => insert(v.value)} sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
              <span>{v.label}</span>
              <Typography variant="caption" sx={{ fontFamily: "ui-monospace, Menlo, monospace", color: "#94a3b8" }}>
                {v.value}
              </Typography>
            </MenuItem>
          )),
        ])}
      </Menu>
    </Box>
  );
}
