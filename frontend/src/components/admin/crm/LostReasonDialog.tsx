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

const REASONS = ["Price too high", "Chose a competitor", "Not ready to travel", "No response", "Dates did not work", "Destination not offered", "Other"];

interface Props {
  open: boolean;
  leadName?: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export default function LostReasonDialog({ open, leadName, onClose, onConfirm }: Props) {
  const [preset, setPreset] = useState(REASONS[0]);
  const [detail, setDetail] = useState("");
  useEffect(() => {
    if (open) {
      setPreset(REASONS[0]);
      setDetail("");
    }
  }, [open]);
  const reason = preset === "Other" ? detail.trim() : detail.trim() ? `${preset} — ${detail.trim()}` : preset;
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Mark {leadName || "lead"} as lost</DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <TextField select size="small" label="Reason" value={preset} onChange={(e) => setPreset(e.target.value)} fullWidth>
            {REASONS.map((r) => (
              <MenuItem key={r} value={r}>
                {r}
              </MenuItem>
            ))}
          </TextField>
          <TextField size="small" label="Details (optional)" value={detail} onChange={(e) => setDetail(e.target.value)} multiline minRows={2} fullWidth />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="contained" color="error" disabled={!reason} onClick={() => onConfirm(reason)}>
          Mark as lost
        </Button>
      </DialogActions>
    </Dialog>
  );
}
