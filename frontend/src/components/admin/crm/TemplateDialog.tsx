"use client";

import React, { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Grid from "@mui/material/Grid";
import { crm } from "@/lib/crm";
import { useToast } from "./common";
import CampaignBodyEditor from "./CampaignBodyEditor";
import { useCrmMeta } from "./AudienceFilters";

export const TEMPLATE_CATEGORIES = ["welcome", "follow_up", "promotion", "newsletter", "reminder", "gift_card", "other"];
export const categoryLabel = (c: string) => c.replace("_", " ").replace(/^\w/, (m) => m.toUpperCase());

export default function TemplateDialog({ open, template, onClose, onSaved }: { open: boolean; template?: any; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const meta = useCrmMeta();
  const [form, setForm] = useState({ name: "", category: "other", subject: "", html: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm({ name: template?.name || "", category: template?.category || "other", subject: template?.subject || "", html: template?.html || "<p>Hi {{firstName}},</p>\n<p>Write your message here.</p>" });
  }, [open, template]);

  const save = async () => {
    if (!form.name.trim() || !form.subject.trim() || !form.html.trim()) return toast("Name, subject and body are required", "error");
    setSaving(true);
    try {
      if (template?._id) await crm.patch(`/templates/${template._id}`, form);
      else await crm.post("/templates", form);
      toast(template?._id ? "Template updated" : "Template created");
      onSaved();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ fontSize: "1rem", fontWeight: 700 }}>{template?._id ? "Edit template" : "New template"}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={1.5} sx={{ mb: 2 }}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField size="small" fullWidth label="Template name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Grid>
          <Grid size={{ xs: 12, sm: 3 }}>
            <TextField select size="small" fullWidth label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {TEMPLATE_CATEGORIES.map((c) => (
                <MenuItem key={c} value={c}>
                  {categoryLabel(c)}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 5 }}>
            <TextField size="small" fullWidth label="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </Grid>
        </Grid>
        <CampaignBodyEditor value={form.html} onChange={(html) => setForm({ ...form, html })} mergeTags={meta?.mergeTags} rows={14} />
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button variant="outlined" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save template"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
