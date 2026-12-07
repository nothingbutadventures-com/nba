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
import { crm, Lead, SOURCE_LABELS, STAGES, STAGE_META, Stage } from "@/lib/crm";
import { useToast } from "@/components/admin/crm/common";
import TagsInput from "./TagsInput";
import CustomFieldInput, { cleanCustom } from "./CustomFieldInput";
import Typography from "@mui/material/Typography";
import { useCrmMeta } from "./useCrmMeta";

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (lead: Lead) => void;
  defaultStage?: Stage;
}

const blank = { name: "", email: "", phone: "", country: "", destinationInterest: "", budget: "", travelers: "", travelDates: "", dealValue: "", source: "manual", stage: "new" as Stage, owner: "", notes: "" };

export default function LeadFormDialog({ open, onClose, onCreated, defaultStage }: Props) {
  const toast = useToast();
  const { meta } = useCrmMeta();
  const [f, setF] = useState({ ...blank });
  const [tags, setTags] = useState<string[]>([]);
  const [custom, setCustom] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setF({ ...blank, stage: defaultStage || "new" });
      setTags([]);
      setCustom({});
    }
  }, [open, defaultStage]);

  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async () => {
    if (!f.name.trim()) return toast("Name is required", "error");
    if (!f.email.trim() && !f.phone.trim()) return toast("Add an email or a phone number", "error");
    const missing = meta.customFields.find((d) => d.required && (custom[d.key] === undefined || custom[d.key] === "" || custom[d.key] === false || (Array.isArray(custom[d.key]) && !custom[d.key].length)));
    if (missing) return toast(`${missing.label} is required`, "error");
    setSaving(true);
    try {
      const body: any = { ...f, tags };
      const cf = cleanCustom(custom);
      if (Object.keys(cf).length) body.custom = cf;
      ["budget", "travelers", "dealValue"].forEach((k) => {
        body[k] = body[k] === "" ? undefined : Number(body[k]);
      });
      if (!body.owner) delete body.owner;
      Object.keys(body).forEach((k) => body[k] === "" && delete body[k]);
      const res = await crm.post("/leads", body);
      toast("Lead added");
      onCreated(res.data.lead);
      onClose();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Add lead</DialogTitle>
      <DialogContent>
        <Grid container spacing={1.75} sx={{ pt: 1 }}>
          <Grid size={{ xs: 12 }}>
            <TextField size="small" label="Full name" value={f.name} onChange={set("name")} fullWidth required autoFocus />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField size="small" label="Email" type="email" value={f.email} onChange={set("email")} fullWidth />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField size="small" label="Phone" value={f.phone} onChange={set("phone")} fullWidth />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField size="small" label="Destination interest" value={f.destinationInterest} onChange={set("destinationInterest")} fullWidth />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField size="small" label="Country" value={f.country} onChange={set("country")} fullWidth />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField size="small" label="Budget ($)" type="number" value={f.budget} onChange={set("budget")} fullWidth />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField size="small" label="Travellers" type="number" value={f.travelers} onChange={set("travelers")} fullWidth />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField size="small" label="Travel dates" value={f.travelDates} onChange={set("travelDates")} fullWidth placeholder="e.g. Mar 2027" />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField size="small" label="Deal value ($)" type="number" value={f.dealValue} onChange={set("dealValue")} fullWidth />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField select size="small" label="Source" value={f.source} onChange={set("source")} fullWidth>
              {Object.entries(SOURCE_LABELS).map(([k, l]) => (
                <MenuItem key={k} value={k}>
                  {l}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 6, sm: 4 }}>
            <TextField select size="small" label="Stage" value={f.stage} onChange={set("stage")} fullWidth>
              {STAGES.filter((s) => s !== "lost").map((s) => (
                <MenuItem key={s} value={s}>
                  {STAGE_META[s].label}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 6, sm: 4 }}>
            <TextField select size="small" label="Owner" value={f.owner} onChange={set("owner")} fullWidth>
              <MenuItem value="">Me</MenuItem>
              {meta.team.map((m) => (
                <MenuItem key={m._id} value={m._id}>
                  {m.name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TagsInput value={tags} onChange={setTags} options={meta.tags} />
          </Grid>
          {meta.customFields.length > 0 && (
            <>
              <Grid size={{ xs: 12 }}>
                <Typography variant="caption" sx={{ color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", fontSize: "0.68rem" }}>
                  Custom fields
                </Typography>
              </Grid>
              {meta.customFields.map((d) => (
                <Grid key={d.key} size={{ xs: 12, sm: d.type === "textarea" || d.type === "multiselect" ? 12 : 6 }}>
                  <CustomFieldInput def={d} value={custom[d.key]} onChange={(v) => setCustom((p) => ({ ...p, [d.key]: v }))} />
                </Grid>
              ))}
            </>
          )}
          <Grid size={{ xs: 12 }}>
            <TextField size="small" label="Notes" value={f.notes} onChange={set("notes")} multiline minRows={2} fullWidth />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={saving}>
          {saving ? "Saving…" : "Add lead"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
