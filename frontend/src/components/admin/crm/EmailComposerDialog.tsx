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
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { crm, Lead } from "@/lib/crm";
import { useToast } from "@/components/admin/crm/common";

interface Props {
  open: boolean;
  lead: Pick<Lead, "_id" | "name" | "email"> | null;
  mergeTags?: string[];
  onClose: () => void;
  onSent: () => void;
}

export default function EmailComposerDialog({ open, lead, mergeTags = [], onClose, onSent }: Props) {
  const toast = useToast();
  const [templates, setTemplates] = useState<any[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTemplateId("");
    setSubject("");
    setBody("");
    crm.get("/templates").then((r) => setTemplates(r.data.templates || [])).catch(() => {});
  }, [open]);

  const pickTemplate = (id: string) => {
    setTemplateId(id);
    const t = templates.find((x) => x._id === id);
    if (t) {
      setSubject(t.subject);
      setBody(t.html);
    }
  };

  const insertTag = (tag: string) => setBody((b) => `${b}{{${tag}}}`);

  const send = async () => {
    if (!lead) return;
    if (!subject.trim() || !body.trim()) return toast("Subject and message are required", "error");
    setSending(true);
    try {
      // plain text typed by the rep -> basic HTML; template HTML passes through untouched
      const looksHtml = /<\/?[a-z][\s\S]*>/i.test(body);
      const html = looksHtml ? body : body.split(/\n{2,}/).map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br/>")}</p>`).join("");
      await crm.post(`/leads/${lead._id}/email`, { subject, html });
      toast(`Email sent to ${lead.email}`);
      onSent();
      onClose();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem", pb: 0.5 }}>Send email</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: "#64748b", mb: 2 }}>
          To: {lead?.name} &lt;{lead?.email}&gt;
        </Typography>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <TextField select size="small" label="Start from a template" value={templateId} onChange={(e) => pickTemplate(e.target.value)} fullWidth>
            <MenuItem value="">Blank message</MenuItem>
            {templates.map((t) => (
              <MenuItem key={t._id} value={t._id}>
                {t.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField size="small" label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} fullWidth />
          <TextField size="small" label="Message" value={body} onChange={(e) => setBody(e.target.value)} multiline minRows={10} maxRows={18} fullWidth helperText="Plain text or HTML. Insert merge tags below; they are personalised per lead." slotProps={{ htmlInput: { style: { fontFamily: "ui-monospace, monospace", fontSize: "0.8rem" } } }} />
          <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", alignItems: "center" }}>
            <Typography variant="caption" sx={{ mr: 0.5 }}>
              Merge tags:
            </Typography>
            {mergeTags.filter((t) => t !== "unsubscribeUrl").map((t) => (
              <Chip key={t} size="small" label={`{{${t}}}`} onClick={() => insertTag(t)} sx={{ fontFamily: "monospace", bgcolor: "#f1f5f9" }} />
            ))}
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={sending}>
          Cancel
        </Button>
        <Button variant="contained" onClick={send} disabled={sending}>
          {sending ? "Sending…" : "Send email"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
