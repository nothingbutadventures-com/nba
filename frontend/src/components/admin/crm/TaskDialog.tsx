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
import { crm, TeamMember } from "@/lib/crm";
import { useToast } from "@/components/admin/crm/common";

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  leadId?: string;
  leadName?: string;
  task?: any;
}

const pad = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export default function TaskDialog({ open, onClose, onSaved, leadId, leadName, task }: Props) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("follow_up");
  const [priority, setPriority] = useState("medium");
  const [dueAt, setDueAt] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    crm.get("/meta").then((r) => setTeam(r.data.team || [])).catch(() => {});
    if (task) {
      setTitle(task.title || "");
      setDescription(task.description || "");
      setType(task.type || "follow_up");
      setPriority(task.priority || "medium");
      setDueAt(task.dueAt ? toLocalInput(new Date(task.dueAt)) : "");
      setAssignedTo(task.assignedTo?._id || task.assignedTo || "");
    } else {
      const d = new Date(Date.now() + 86400000);
      d.setHours(10, 0, 0, 0);
      setTitle(leadName ? `Follow up with ${leadName}` : "");
      setDescription("");
      setType("follow_up");
      setPriority("medium");
      setDueAt(toLocalInput(d));
      setAssignedTo("");
    }
  }, [open, task, leadName]);

  const submit = async () => {
    if (!title.trim() || !dueAt) {
      toast("Title and due date are required", "error");
      return;
    }
    setSaving(true);
    try {
      const body: any = { title, description, type, priority, dueAt: new Date(dueAt).toISOString() };
      if (assignedTo) body.assignedTo = assignedTo;
      if (task) await crm.patch(`/tasks/${task._id}`, body);
      else await crm.post("/tasks", { ...body, lead: leadId });
      toast(task ? "Task updated" : "Task created");
      onSaved();
      onClose();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem", pb: 0.5 }}>{task ? "Edit task" : "New task"}</DialogTitle>
      <DialogContent>
        {leadName && (
          <Typography variant="body2" sx={{ color: "#64748b", mb: 2 }}>
            Lead: {leadName}
          </Typography>
        )}
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: leadName ? 0 : 1 }}>
          <TextField size="small" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} fullWidth autoFocus />
          <TextField size="small" label="Details" value={description} onChange={(e) => setDescription(e.target.value)} multiline minRows={2} fullWidth />
          <Box sx={{ display: "flex", gap: 1.5 }}>
            <TextField select size="small" label="Type" value={type} onChange={(e) => setType(e.target.value)} fullWidth>
              {["call", "email", "whatsapp", "meeting", "follow_up", "other"].map((t) => (
                <MenuItem key={t} value={t}>
                  {t.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase())}
                </MenuItem>
              ))}
            </TextField>
            <TextField select size="small" label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} fullWidth>
              {["low", "medium", "high"].map((t) => (
                <MenuItem key={t} value={t}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </MenuItem>
              ))}
            </TextField>
          </Box>
          <TextField size="small" label="Due" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} fullWidth slotProps={{ inputLabel: { shrink: true } }} />
          <TextField select size="small" label="Assigned to" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} fullWidth helperText="Defaults to you">
            <MenuItem value="">Me</MenuItem>
            {team.map((m) => (
              <MenuItem key={m._id} value={m._id}>
                {m.name}
              </MenuItem>
            ))}
          </TextField>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={saving}>
          {saving ? "Saving…" : task ? "Save" : "Create task"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
