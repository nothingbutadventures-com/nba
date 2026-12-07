"use client";

import React, { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Autocomplete from "@mui/material/Autocomplete";
import Alert from "@mui/material/Alert";
import { crm } from "@/lib/crm";

interface LeadOption {
  _id: string;
  name: string;
  email?: string;
}

export default function WorkflowTestDialog({
  open, onClose, onRun, running, triggerHint,
}: {
  open: boolean;
  onClose: () => void;
  onRun: (leadId: string | undefined, trigger: Record<string, any>) => void;
  running: boolean;
  triggerHint?: string;
}) {
  const [lead, setLead] = useState<LeadOption | null>(null);
  const [options, setOptions] = useState<LeadOption[]>([]);
  const [input, setInput] = useState("");
  const [json, setJson] = useState("");
  const [jsonError, setJsonError] = useState("");

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      crm
        .get("/leads", { search: input, limit: 8, sort: "activity" })
        .then((r) => setOptions((r.data.leads || []).map((l: any) => ({ _id: l._id, name: l.name, email: l.email }))))
        .catch(() => setOptions([]));
    }, 250);
    return () => clearTimeout(t);
  }, [input, open]);

  const run = () => {
    let payload: Record<string, any> = {};
    if (json.trim()) {
      try {
        payload = JSON.parse(json);
        if (typeof payload !== "object" || Array.isArray(payload) || !payload) throw new Error("not an object");
      } catch {
        setJsonError("Trigger data must be a valid JSON object, e.g. {\"tag\": \"vip\"}");
        return;
      }
    }
    setJsonError("");
    onRun(lead?._id, payload);
  };

  return (
    <Dialog open={open} onClose={running ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Test run</DialogTitle>
      <DialogContent>
        <Alert severity="info" sx={{ mb: 2, fontSize: "0.8125rem" }}>
          A test run walks the workflow as if it had started for this lead — no emails are sent and nothing is changed. Waits are skipped.
        </Alert>
        <Autocomplete
          options={options}
          value={lead}
          onChange={(_, v) => setLead(v)}
          inputValue={input}
          onInputChange={(_, v) => setInput(v)}
          filterOptions={(x) => x}
          getOptionLabel={(o) => `${o.name}${o.email ? ` · ${o.email}` : ""}`}
          isOptionEqualToValue={(a, b) => a._id === b._id}
          renderInput={(params) => <TextField {...params} size="small" label="Lead to test with" placeholder="Search by name, email or phone — or leave empty for a sample lead" />}
          sx={{ mb: 2 }}
        />
        <TextField
          size="small"
          fullWidth
          multiline
          minRows={3}
          label="Trigger data (optional JSON)"
          placeholder={triggerHint || '{"tag": "vip"}'}
          value={json}
          onChange={(e) => setJson(e.target.value)}
          error={!!jsonError}
          helperText={jsonError || "Available in the workflow as {{trigger.<key>}} — e.g. a form name, tag or score."}
          slotProps={{ htmlInput: { style: { fontFamily: "ui-monospace, Menlo, monospace", fontSize: "0.78rem" } } }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={running}>
          Cancel
        </Button>
        <Button variant="contained" onClick={run} disabled={running}>
          {running ? "Running…" : lead ? "Run test" : "Run with sample lead"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
