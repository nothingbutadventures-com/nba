"use client";

import React, { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { crm, Lead } from "@/lib/crm";
import { useToast } from "@/components/admin/crm/common";

export const CALL_OUTCOMES: { value: string; label: string }[] = [
  { value: "answered", label: "Answered" },
  { value: "interested", label: "Interested" },
  { value: "callback", label: "Asked for callback" },
  { value: "no_answer", label: "No answer" },
  { value: "voicemail", label: "Left voicemail" },
  { value: "busy", label: "Busy" },
  { value: "not_interested", label: "Not interested" },
  { value: "wrong_number", label: "Wrong number" },
];

interface Props {
  open: boolean;
  lead: Pick<Lead, "_id" | "name" | "phone"> | null;
  onClose: () => void;
  onLogged: (lead: Lead) => void;
  defaultOutcome?: string;
}

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function LogCallDialog({ open, lead, onClose, onLogged, defaultOutcome }: Props) {
  const toast = useToast();
  const [outcome, setOutcome] = useState("answered");
  const [notes, setNotes] = useState("");
  const [duration, setDuration] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setOutcome(defaultOutcome || "answered");
      setNotes("");
      setDuration("");
      setFollowUp("");
    }
  }, [open, defaultOutcome]);

  const quickFollowUp = (days: number) => {
    const d = new Date(Date.now() + days * 86400000);
    d.setHours(10, 0, 0, 0);
    setFollowUp(toLocalInput(d));
  };

  const submit = async () => {
    if (!lead) return;
    setSaving(true);
    try {
      const res = await crm.post(`/leads/${lead._id}/call`, {
        outcome,
        notes: notes || undefined,
        duration: duration ? Number(duration) * 60 : undefined,
        nextFollowUpAt: followUp ? new Date(followUp).toISOString() : undefined,
      });
      toast("Call logged");
      onLogged(res.data.lead);
      onClose();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const noFollowUp = outcome === "not_interested" || outcome === "wrong_number";

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem", pb: 0.5 }}>Log call</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: "#64748b", mb: 2 }}>
          {lead?.name} {lead?.phone ? `· ${lead.phone}` : ""}
        </Typography>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <TextField select size="small" label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} fullWidth>
            {CALL_OUTCOMES.map((o) => (
              <MenuItem key={o.value} value={o.value}>
                {o.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField size="small" label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} multiline minRows={3} fullWidth placeholder="What was discussed?" />
          <TextField size="small" label="Duration (minutes)" type="number" value={duration} onChange={(e) => setDuration(e.target.value)} fullWidth slotProps={{ htmlInput: { min: 0 } }} />
          {!noFollowUp && (
            <Box>
              <TextField size="small" label="Next follow-up" type="datetime-local" value={followUp} onChange={(e) => setFollowUp(e.target.value)} fullWidth slotProps={{ inputLabel: { shrink: true } }} />
              <Box sx={{ display: "flex", gap: 0.75, mt: 1, flexWrap: "wrap" }}>
                {[
                  ["Tomorrow", 1],
                  ["In 3 days", 3],
                  ["Next week", 7],
                ].map(([l, d]) => (
                  <Button key={l as string} size="small" variant="outlined" onClick={() => quickFollowUp(d as number)} sx={{ py: 0.25, fontSize: "0.72rem" }}>
                    {l}
                  </Button>
                ))}
                {followUp && (
                  <Button size="small" onClick={() => setFollowUp("")} sx={{ py: 0.25, fontSize: "0.72rem" }}>
                    Clear
                  </Button>
                )}
              </Box>
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={saving || !lead}>
          {saving ? "Saving…" : "Save call"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
