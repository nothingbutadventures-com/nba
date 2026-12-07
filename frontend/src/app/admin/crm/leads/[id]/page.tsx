"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Card from "@mui/material/Card";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Skeleton from "@mui/material/Skeleton";
import Divider from "@mui/material/Divider";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CallRoundedIcon from "@mui/icons-material/CallRounded";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import NoteAltRoundedIcon from "@mui/icons-material/NoteAltRounded";
import AddTaskRoundedIcon from "@mui/icons-material/AddTaskRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import CampaignRoundedIcon from "@mui/icons-material/CampaignRounded";
import SmsRoundedIcon from "@mui/icons-material/SmsRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import SettingsSuggestRoundedIcon from "@mui/icons-material/SettingsSuggestRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { crm, Lead, STAGES, STAGE_META, SOURCE_LABELS, Stage, fmtMoney, fmtDate, timeAgo, initials } from "@/lib/crm";
import { PageShell, StageChip, ScoreBadge, EmptyState, ConfirmDialog, useToast } from "@/components/admin/crm/common";
import LogCallDialog from "@/components/admin/crm/LogCallDialog";
import TaskDialog from "@/components/admin/crm/TaskDialog";
import EmailComposerDialog from "@/components/admin/crm/EmailComposerDialog";
import LostReasonDialog from "@/components/admin/crm/LostReasonDialog";
import TagsInput from "@/components/admin/crm/TagsInput";
import { useCrmMeta } from "@/components/admin/crm/useCrmMeta";
import CustomFieldInput, { formatCustomValue } from "@/components/admin/crm/CustomFieldInput";

const ACTIVITY_META: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
  note: { icon: <NoteAltRoundedIcon />, label: "Note", color: "#64748b" },
  call: { icon: <CallRoundedIcon />, label: "Call", color: "#047857" },
  email: { icon: <EmailRoundedIcon />, label: "Email", color: "#0369a1" },
  whatsapp: { icon: <WhatsAppIcon />, label: "WhatsApp", color: "#15803d" },
  sms: { icon: <SmsRoundedIcon />, label: "SMS", color: "#0369a1" },
  meeting: { icon: <EventRoundedIcon />, label: "Meeting", color: "#6d28d9" },
  stage_change: { icon: <SwapHorizRoundedIcon />, label: "Stage", color: "#b45309" },
  task: { icon: <TaskAltRoundedIcon />, label: "Task", color: "#475569" },
  campaign: { icon: <CampaignRoundedIcon />, label: "Campaign", color: "#be185d" },
  automation: { icon: <BoltRoundedIcon />, label: "Automation", color: "#ca8a04" },
  system: { icon: <SettingsSuggestRoundedIcon />, label: "System", color: "#94a3b8" },
};

const FILTER_GROUPS: { key: string; label: string; types: string[] }[] = [
  { key: "all", label: "All", types: [] },
  { key: "comms", label: "Conversations", types: ["call", "email", "whatsapp", "sms", "meeting", "note"] },
  { key: "marketing", label: "Marketing", types: ["campaign", "automation"] },
  { key: "pipeline", label: "Pipeline", types: ["stage_change", "task"] },
  { key: "system", label: "System", types: ["system"] },
];

const waLink = (phone?: string) => (phone ? `https://wa.me/${phone.replace(/[^\d]/g, "")}` : undefined);

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { meta } = useCrmMeta();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState("timeline");
  const [filter, setFilter] = useState("all");

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<any>({});
  const [formTags, setFormTags] = useState<string[]>([]);
  const [formCustom, setFormCustom] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);

  const [callOpen, setCallOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [editTask, setEditTask] = useState<any>(null);
  const [actOpen, setActOpen] = useState(false);
  const [act, setAct] = useState({ type: "note", subject: "", body: "", direction: "internal" });
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [automations, setAutomations] = useState<any[]>([]);
  const [enrollId, setEnrollId] = useState("");
  const [lostOpen, setLostOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await crm.get(`/leads/${id}`);
        setData(res.data);
      } catch (e: any) {
        if (/not found/i.test(e.message)) setNotFound(true);
        else toast(e.message, "error");
      } finally {
        setLoading(false);
      }
    },
    [id, toast],
  );

  useEffect(() => {
    load();
  }, [load]);

  const lead: Lead | undefined = data?.lead;

  const startEdit = () => {
    if (!lead) return;
    setForm({
      name: lead.name || "",
      email: lead.email || "",
      phone: lead.phone || "",
      country: lead.country || "",
      city: lead.city || "",
      destinationInterest: lead.destinationInterest || "",
      budget: lead.budget ?? "",
      travelers: lead.travelers ?? "",
      travelDates: lead.travelDates || "",
      dealValue: lead.dealValue ?? "",
      source: lead.source,
      notes: lead.notes || "",
    });
    setFormTags(lead.tags || []);
    setFormCustom({ ...((lead as any).custom || {}) });
    setEditing(true);
  };

  const patch = async (body: any, okMsg = "Saved") => {
    setSaving(true);
    try {
      await crm.patch(`/leads/${id}`, body);
      toast(okMsg);
      await load(true);
      return true;
    } catch (e: any) {
      toast(e.message, "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveProfile = async () => {
    if (!form.name.trim()) return toast("Name is required", "error");
    const body: any = { ...form, tags: formTags };
    const lacking = meta.customFields.find((d) => d.required && (formCustom[d.key] === undefined || formCustom[d.key] === "" || formCustom[d.key] === false || (Array.isArray(formCustom[d.key]) && !formCustom[d.key].length)));
    if (lacking) return toast(`${lacking.label} is required`, "error");
    // send every defined key (blank = clear) so removed values are actually cleared on the server
    body.custom = Object.fromEntries(meta.customFields.map((d) => [d.key, Array.isArray(formCustom[d.key]) && !formCustom[d.key].length ? "" : formCustom[d.key] ?? ""]));
    ["budget", "travelers", "dealValue"].forEach((k) => {
      body[k] = body[k] === "" ? 0 : Number(body[k]);
    });
    if (await patch(body)) setEditing(false);
  };

  const changeStage = async (stage: Stage, reason?: string) => {
    try {
      await crm.patch(`/leads/${id}/stage`, { stage, reason });
      toast(`Moved to ${STAGE_META[stage].label}`);
      load(true);
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const logActivity = async () => {
    if (!act.subject.trim() && !act.body.trim()) return toast("Add a subject or some notes", "error");
    setBusy(true);
    try {
      await crm.post(`/leads/${id}/activities`, act);
      toast("Activity logged");
      setActOpen(false);
      setAct({ type: "note", subject: "", body: "", direction: "internal" });
      load(true);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const openEnroll = () => {
    setEnrollOpen(true);
    setEnrollId("");
    crm.get("/automations").then((r) => setAutomations(r.data.automations)).catch(() => {});
  };

  const enroll = async () => {
    setBusy(true);
    try {
      await crm.post(`/leads/${id}/enroll`, { automationId: enrollId });
      toast("Lead enrolled");
      setEnrollOpen(false);
      load(true);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleTask = async (t: any) => {
    try {
      await crm.patch(`/tasks/${t._id}`, { status: t.status === "done" ? "open" : "done" });
      load(true);
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const deleteTask = async (t: any) => {
    try {
      await crm.del(`/tasks/${t._id}`);
      load(true);
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await crm.del(`/leads/${id}`);
      toast("Lead deleted");
      router.push("/admin/crm/leads");
    } catch (e: any) {
      toast(e.message, "error");
      setBusy(false);
    }
  };

  if (notFound)
    return (
      <PageShell>
        <EmptyState title="Lead not found" body="It may have been deleted." action={<Button component={Link} href="/admin/crm/leads" variant="contained" size="small">Back to leads</Button>} />
      </PageShell>
    );

  if (loading || !lead)
    return (
      <PageShell>
        <Skeleton variant="rounded" height={110} sx={{ mb: 2 }} />
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Skeleton variant="rounded" height={520} />
          </Grid>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Skeleton variant="rounded" height={520} />
          </Grid>
        </Grid>
      </PageShell>
    );

  const openTasks = (data.tasks as any[]).filter((t) => t.status === "open");
  const filterTypes = FILTER_GROUPS.find((g) => g.key === filter)?.types || [];
  const activities = (data.activities as any[]).filter((a) => !filterTypes.length || filterTypes.includes(a.type));
  const eng = lead.engagement || { emailsSent: 0, emailsOpened: 0, emailsClicked: 0 };
  const setF = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f: any) => ({ ...f, [k]: e.target.value }));
  const wa = waLink(lead.phone);

  return (
    <PageShell>
      <Button component={Link} href="/admin/crm/leads" size="small" startIcon={<ArrowBackRoundedIcon />} sx={{ mb: 1.5, color: "#64748b" }}>
        All leads
      </Button>

      {/* Header */}
      <Card sx={{ p: { xs: 2, sm: 2.5 }, mb: 2 }}>
        <Box sx={{ display: "flex", gap: 2, alignItems: { xs: "flex-start", md: "center" }, flexDirection: { xs: "column", md: "row" } }}>
          <Box sx={{ display: "flex", gap: 2, alignItems: "center", flex: 1, minWidth: 0 }}>
            <Avatar sx={{ width: 52, height: 52, bgcolor: "#0f172a", fontWeight: 700 }}>{initials(lead.name)}</Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap" }}>
                <Typography variant="h4" sx={{ fontSize: "1.2rem", fontWeight: 700 }}>
                  {lead.name}
                </Typography>
                <ScoreBadge score={lead.score} />
                {lead.doNotCall && <Chip size="small" label="Do not call" sx={{ bgcolor: "#fee2e2", color: "#b91c1c" }} />}
                {!lead.subscribed && <Chip size="small" label="Unsubscribed" sx={{ bgcolor: "#f1f5f9", color: "#475569" }} />}
              </Box>
              <Typography variant="body2" sx={{ color: "#64748b" }} noWrap>
                {[lead.email, lead.phone, [lead.city, lead.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "No contact details"}
              </Typography>
              <Typography variant="caption">
                {SOURCE_LABELS[lead.source] || lead.source} · created {fmtDate(lead.createdAt)} · last activity {timeAgo(lead.lastActivityAt)}
              </Typography>
            </Box>
          </Box>
          <Box sx={{ display: "flex", gap: 1.25, alignItems: "center", flexWrap: "wrap" }}>
            <TextField
              select
              size="small"
              label="Stage"
              value={lead.stage}
              onChange={(e) => (e.target.value === "lost" ? setLostOpen(true) : changeStage(e.target.value as Stage))}
              sx={{ minWidth: 150 }}
            >
              {STAGES.map((s) => (
                <MenuItem key={s} value={s}>
                  {STAGE_META[s].label}
                </MenuItem>
              ))}
            </TextField>
            <TextField select size="small" label="Owner" value={lead.owner?._id || ""} onChange={(e) => patch({ owner: e.target.value || null }, "Owner updated")} sx={{ minWidth: 150 }}>
              <MenuItem value="">Unassigned</MenuItem>
              {meta.team.map((m) => (
                <MenuItem key={m._id} value={m._id}>
                  {m.name}
                </MenuItem>
              ))}
            </TextField>
          </Box>
        </Box>
        {lead.stage === "lost" && lead.lostReason && (
          <Typography variant="body2" sx={{ mt: 1.5, color: "#b91c1c" }}>
            Lost reason: {lead.lostReason}
          </Typography>
        )}

        <Divider sx={{ my: 2 }} />
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          {lead.phone && (
            <>
              <Button size="small" variant="contained" startIcon={<CallRoundedIcon />} component="a" href={`tel:${lead.phone}`} onClick={() => setTimeout(() => setCallOpen(true), 600)}>
                Call
              </Button>
              <Button size="small" variant="outlined" startIcon={<CallRoundedIcon />} onClick={() => setCallOpen(true)}>
                Log call
              </Button>
              <Button size="small" variant="outlined" startIcon={<WhatsAppIcon />} component="a" href={wa} target="_blank" rel="noopener" onClick={() => crm.post(`/leads/${id}/activities`, { type: "whatsapp", subject: "Opened WhatsApp chat", direction: "outbound" }).then(() => load(true)).catch(() => {})}>
                WhatsApp
              </Button>
            </>
          )}
          {lead.email && (
            <Button size="small" variant="outlined" startIcon={<EmailRoundedIcon />} onClick={() => setEmailOpen(true)}>
              Send email
            </Button>
          )}
          <Button size="small" variant="outlined" startIcon={<NoteAltRoundedIcon />} onClick={() => setActOpen(true)}>
            Log activity
          </Button>
          <Button size="small" variant="outlined" startIcon={<AddTaskRoundedIcon />} onClick={() => { setEditTask(null); setTaskOpen(true); }}>
            Add task
          </Button>
          <Button size="small" variant="outlined" startIcon={<BoltRoundedIcon />} onClick={openEnroll}>
            Enroll in automation
          </Button>
          <Box sx={{ flex: 1 }} />
          <Button size="small" color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={() => setDeleteOpen(true)}>
            Delete
          </Button>
        </Box>
      </Card>

      <Grid container spacing={2}>
        {/* Left column */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Card>
              <Box sx={{ px: 2, py: 1.25, display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #f1f5f9" }}>
                <Typography variant="subtitle2">Profile</Typography>
                {!editing ? (
                  <Button size="small" startIcon={<EditRoundedIcon />} onClick={startEdit}>
                    Edit
                  </Button>
                ) : (
                  <Box sx={{ display: "flex", gap: 0.75 }}>
                    <Button size="small" onClick={() => setEditing(false)} disabled={saving}>
                      Cancel
                    </Button>
                    <Button size="small" variant="contained" onClick={saveProfile} disabled={saving}>
                      Save
                    </Button>
                  </Box>
                )}
              </Box>
              <Box sx={{ p: 2 }}>
                {editing ? (
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                    <TextField size="small" label="Name" value={form.name} onChange={setF("name")} fullWidth />
                    <TextField size="small" label="Email" value={form.email} onChange={setF("email")} fullWidth />
                    <TextField size="small" label="Phone" value={form.phone} onChange={setF("phone")} fullWidth />
                    <Box sx={{ display: "flex", gap: 1.5 }}>
                      <TextField size="small" label="City" value={form.city} onChange={setF("city")} fullWidth />
                      <TextField size="small" label="Country" value={form.country} onChange={setF("country")} fullWidth />
                    </Box>
                    <TextField size="small" label="Destination interest" value={form.destinationInterest} onChange={setF("destinationInterest")} fullWidth />
                    <Box sx={{ display: "flex", gap: 1.5 }}>
                      <TextField size="small" label="Budget ($)" type="number" value={form.budget} onChange={setF("budget")} fullWidth />
                      <TextField size="small" label="Travellers" type="number" value={form.travelers} onChange={setF("travelers")} fullWidth />
                    </Box>
                    <Box sx={{ display: "flex", gap: 1.5 }}>
                      <TextField size="small" label="Travel dates" value={form.travelDates} onChange={setF("travelDates")} fullWidth />
                      <TextField size="small" label="Deal value ($)" type="number" value={form.dealValue} onChange={setF("dealValue")} fullWidth />
                    </Box>
                    <TextField select size="small" label="Source" value={form.source} onChange={setF("source")} fullWidth>
                      {Object.entries(SOURCE_LABELS).map(([k, l]) => (
                        <MenuItem key={k} value={k}>
                          {l}
                        </MenuItem>
                      ))}
                    </TextField>
                    <TagsInput value={formTags} onChange={setFormTags} options={meta.tags} />
                    {meta.customFields.length > 0 && (
                      <>
                        <Divider sx={{ my: 0.5 }} />
                        <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", fontSize: "0.68rem" }}>
                          Custom fields
                        </Typography>
                        {meta.customFields.map((d) => (
                          <CustomFieldInput key={d.key} def={d} value={formCustom[d.key]} onChange={(v) => setFormCustom((p) => ({ ...p, [d.key]: v }))} />
                        ))}
                      </>
                    )}
                    <TextField size="small" label="Notes" value={form.notes} onChange={setF("notes")} multiline minRows={3} fullWidth />
                  </Box>
                ) : (
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
                    <Field label="Interested in" value={lead.tourInterest ? lead.tourInterest.name : lead.destinationInterest} />
                    <Field label="Budget" value={lead.budget ? fmtMoney(lead.budget) : undefined} />
                    <Field label="Travellers" value={lead.travelers || undefined} />
                    <Field label="Travel dates" value={lead.travelDates} />
                    <Field label="Deal value" value={lead.dealValue ? fmtMoney(lead.dealValue) : undefined} />
                    <Field label="Win probability" value={lead.probability !== undefined ? `${lead.probability}%` : undefined} />
                    <Field label="Next follow-up" value={lead.nextFollowUpAt ? `${fmtDate(lead.nextFollowUpAt, true)} (${timeAgo(lead.nextFollowUpAt)})` : undefined} />
                    <Box>
                      <Typography variant="caption" sx={{ display: "block", mb: 0.5 }}>
                        Tags
                      </Typography>
                      {lead.tags.length ? (
                        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                          {lead.tags.map((t) => (
                            <Chip key={t} size="small" label={t} sx={{ bgcolor: "#f1f5f9", fontWeight: 500 }} />
                          ))}
                        </Box>
                      ) : (
                        <Typography variant="body2" sx={{ color: "#94a3b8" }}>
                          None
                        </Typography>
                      )}
                    </Box>
                    {meta.customFields.length > 0 && (
                      <>
                        <Divider />
                        <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", fontSize: "0.68rem" }}>
                          Custom fields
                        </Typography>
                        {meta.customFields.map((d) => {
                          const v = (lead as any).custom?.[d.key];
                          const text = formatCustomValue(d, v);
                          return <Field key={d.key} label={d.label} value={text === "—" ? undefined : text} />;
                        })}
                      </>
                    )}
                    {lead.notes && (
                      <Box>
                        <Typography variant="caption">Notes</Typography>
                        <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                          {lead.notes}
                        </Typography>
                      </Box>
                    )}
                  </Box>
                )}
              </Box>
            </Card>

            <Card sx={{ p: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Consent and contact preferences
              </Typography>
              <FormControlLabel sx={{ display: "flex", m: 0, justifyContent: "space-between" }} labelPlacement="start" control={<Switch size="small" checked={lead.subscribed} onChange={(e) => patch({ subscribed: e.target.checked }, e.target.checked ? "Subscribed to email" : "Unsubscribed from email")} />} label={<Typography variant="body2">Marketing emails</Typography>} />
              <FormControlLabel sx={{ display: "flex", m: 0, justifyContent: "space-between" }} labelPlacement="start" control={<Switch size="small" checked={!!lead.doNotCall} onChange={(e) => patch({ doNotCall: e.target.checked }, e.target.checked ? "Marked do-not-call" : "Calls allowed")} />} label={<Typography variant="body2">Do not call</Typography>} />
            </Card>

            <Card sx={{ p: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1.25 }}>
                Engagement
              </Typography>
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 1, textAlign: "center", mb: 1.5 }}>
                {[
                  ["Sent", eng.emailsSent],
                  ["Opened", eng.emailsOpened],
                  ["Clicked", eng.emailsClicked],
                ].map(([l, v]) => (
                  <Box key={l as string} sx={{ bgcolor: "#f8fafc", borderRadius: "6px", py: 1 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: "1.1rem" }}>{v}</Typography>
                    <Typography variant="caption">{l}</Typography>
                  </Box>
                ))}
              </Box>
              <Field label="Call attempts" value={lead.callAttempts || 0} />
              <Field label="Last call outcome" value={lead.lastCallOutcome?.replace(/_/g, " ")} />
              <Field label="Last contacted" value={lead.lastContactedAt ? timeAgo(lead.lastContactedAt) : undefined} />
              <Field label="Bookings" value={lead.bookingsCount ? `${lead.bookingsCount} · ${fmtMoney(lead.lifetimeValue)} lifetime` : undefined} />
              <Box sx={{ mt: 1.5 }}>
                <Typography variant="caption">Score adjustment</Typography>
                <Box sx={{ display: "flex", gap: 0.75, mt: 0.5 }}>
                  {[-10, -5, 5, 10].map((d) => (
                    <Button key={d} size="small" variant="outlined" sx={{ minWidth: 0, px: 1.25, py: 0.2 }} onClick={() => patch({ scoreAdjust: (lead.scoreAdjust || 0) + d }, `Score ${d > 0 ? "+" : ""}${d}`)}>
                      {d > 0 ? `+${d}` : d}
                    </Button>
                  ))}
                  <Typography variant="caption" sx={{ alignSelf: "center", ml: 0.5 }}>
                    manual: {lead.scoreAdjust || 0}
                  </Typography>
                </Box>
              </Box>
            </Card>
          </Box>
        </Grid>

        {/* Main */}
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ borderBottom: "1px solid #e2e8f0", minHeight: 44, "& .MuiTab-root": { minHeight: 44, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}>
              <Tab value="timeline" label="Timeline" />
              <Tab value="tasks" label={`Tasks${openTasks.length ? ` (${openTasks.length})` : ""}`} />
              {data.bookings?.length > 0 && <Tab value="bookings" label={`Bookings (${data.bookings.length})`} />}
              <Tab value="campaigns" label={`Campaigns${data.campaigns.length ? ` (${data.campaigns.length})` : ""}`} />
              <Tab value="automations" label={`Automations${data.automationRuns.length ? ` (${data.automationRuns.length})` : ""}`} />
            </Tabs>

            {tab === "timeline" && (
              <Box sx={{ p: 2 }}>
                <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", mb: 2 }}>
                  {FILTER_GROUPS.map((g) => (
                    <Chip key={g.key} size="small" label={g.label} clickable onClick={() => setFilter(g.key)} color={filter === g.key ? "primary" : "default"} variant={filter === g.key ? "filled" : "outlined"} />
                  ))}
                </Box>
                {activities.length === 0 ? (
                  <EmptyState title="No activity yet" body="Calls, emails, notes and stage changes will show up here." />
                ) : (
                  <Box>
                    {activities.map((a: any, i: number) => {
                      const m = ACTIVITY_META[a.type] || ACTIVITY_META.system;
                      return (
                        <Box key={a._id} sx={{ display: "flex", gap: 1.5, pb: 2, position: "relative" }}>
                          {i < activities.length - 1 && <Box sx={{ position: "absolute", left: 14, top: 30, bottom: 0, width: "1px", bgcolor: "#e2e8f0" }} />}
                          <Box sx={{ width: 29, height: 29, borderRadius: "50%", flexShrink: 0, bgcolor: "#fff", border: `1.5px solid ${m.color}`, color: m.color, display: "flex", alignItems: "center", justifyContent: "center", "& svg": { fontSize: 15 }, zIndex: 1 }}>{m.icon}</Box>
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {a.subject || m.label}
                              </Typography>
                              <Tooltip title={fmtDate(a.createdAt, true)}>
                                <Typography variant="caption" sx={{ whiteSpace: "nowrap" }}>
                                  {timeAgo(a.createdAt)}
                                </Typography>
                              </Tooltip>
                            </Box>
                            {a.body && (
                              <Typography variant="body2" sx={{ color: "#475569", whiteSpace: "pre-wrap", mt: 0.25, wordBreak: "break-word" }}>
                                {a.body}
                              </Typography>
                            )}
                            <Typography variant="caption" sx={{ color: "#94a3b8" }}>
                              {m.label}
                              {a.direction && a.direction !== "internal" ? ` · ${a.direction}` : ""}
                              {a.createdBy?.name ? ` · ${a.createdBy.name}` : ""}
                            </Typography>
                          </Box>
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Box>
            )}

            {tab === "tasks" && (
              <Box>
                <Box sx={{ p: 1.5, display: "flex", justifyContent: "flex-end", borderBottom: "1px solid #f1f5f9" }}>
                  <Button size="small" startIcon={<AddTaskRoundedIcon />} onClick={() => { setEditTask(null); setTaskOpen(true); }}>
                    New task
                  </Button>
                </Box>
                {data.tasks.length === 0 ? (
                  <EmptyState title="No tasks" body="Create a task to remind the team to follow up." />
                ) : (
                  (data.tasks as any[]).map((t) => {
                    const overdue = t.status === "open" && new Date(t.dueAt) < new Date();
                    return (
                      <Box key={t._id} sx={{ px: 1.5, py: 1, display: "flex", alignItems: "center", gap: 1, borderBottom: "1px solid #f1f5f9", opacity: t.status === "done" ? 0.55 : 1 }}>
                        <Checkbox size="small" checked={t.status === "done"} onChange={() => toggleTask(t)} />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600, textDecoration: t.status === "done" ? "line-through" : "none" }}>
                            {t.title}
                          </Typography>
                          <Typography variant="caption" sx={{ color: overdue ? "#b91c1c" : "#64748b", fontWeight: overdue ? 600 : 400 }}>
                            {t.type.replace("_", " ")} · due {fmtDate(t.dueAt, true)}
                            {t.assignedTo?.name ? ` · ${t.assignedTo.name}` : ""}
                          </Typography>
                        </Box>
                        <Chip size="small" label={t.priority} sx={{ bgcolor: t.priority === "high" ? "#fee2e2" : t.priority === "low" ? "#f1f5f9" : "#fef3c7", color: t.priority === "high" ? "#b91c1c" : t.priority === "low" ? "#475569" : "#b45309" }} />
                        <IconButton size="small" onClick={() => { setEditTask(t); setTaskOpen(true); }}>
                          <EditRoundedIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                        <IconButton size="small" onClick={() => deleteTask(t)}>
                          <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </Box>
                    );
                  })
                )}
              </Box>
            )}

            {tab === "bookings" && (
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Reference</TableCell>
                      <TableCell>Tour</TableCell>
                      <TableCell>Departure</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">Total</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.bookings.map((b: any) => (
                      <TableRow key={b._id}>
                        <TableCell sx={{ fontFamily: "monospace" }}>{b.bookingReference}</TableCell>
                        <TableCell>{b.tour?.name || "—"}</TableCell>
                        <TableCell>{fmtDate(b.startDate)}</TableCell>
                        <TableCell>
                          <Chip size="small" label={`${b.status}${b.payment?.status ? ` · ${String(b.payment.status).replace("_", " ")}` : ""}`} />
                        </TableCell>
                        <TableCell align="right">{fmtMoney(b.price?.totalPrice)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}

            {tab === "campaigns" &&
              (data.campaigns.length === 0 ? (
                <EmptyState title="No campaigns received" body="Email campaigns sent to this lead appear here with open and click status." />
              ) : (
                (data.campaigns as any[]).map((r) => (
                  <Box key={r._id} sx={{ px: 2, py: 1.25, display: "flex", alignItems: "center", gap: 1.5, borderBottom: "1px solid #f1f5f9" }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                        {r.campaign?.name || "Deleted campaign"}
                      </Typography>
                      <Typography variant="caption">{r.sentAt ? `Sent ${fmtDate(r.sentAt, true)}` : r.status}</Typography>
                    </Box>
                    {r.status === "failed" && <Chip size="small" label="Failed" sx={{ bgcolor: "#fee2e2", color: "#b91c1c" }} />}
                    {r.openCount > 0 && <Chip size="small" label={`Opened${r.openCount > 1 ? ` ×${r.openCount}` : ""}`} sx={{ bgcolor: "#e0f2fe", color: "#0369a1" }} />}
                    {r.clickCount > 0 && <Chip size="small" label={`Clicked${r.clickCount > 1 ? ` ×${r.clickCount}` : ""}`} sx={{ bgcolor: "#d1fae5", color: "#047857" }} />}
                    {r.unsubscribedAt && <Chip size="small" label="Unsubscribed" sx={{ bgcolor: "#f1f5f9" }} />}
                  </Box>
                ))
              ))}

            {tab === "automations" &&
              (data.automationRuns.length === 0 ? (
                <EmptyState title="Not in any automation" body="Automations that include this lead will show their progress here." action={<Button size="small" variant="outlined" onClick={openEnroll}>Enroll now</Button>} />
              ) : (
                (data.automationRuns as any[]).map((r) => (
                  <Box key={r._id} sx={{ px: 2, py: 1.5, borderBottom: "1px solid #f1f5f9" }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>
                        {r.automation?.name || "Deleted automation"}
                      </Typography>
                      <Chip size="small" label={r.status} sx={{ bgcolor: r.status === "completed" ? "#d1fae5" : r.status === "active" ? "#e0f2fe" : "#fee2e2", color: r.status === "completed" ? "#047857" : r.status === "active" ? "#0369a1" : "#b91c1c" }} />
                    </Box>
                    {r.status === "active" && (
                      <Typography variant="caption" sx={{ display: "block", mb: 0.5 }}>
                        Next step {timeAgo(r.nextRunAt)}
                      </Typography>
                    )}
                    {r.log.map((l: any, i: number) => (
                      <Typography key={i} variant="caption" sx={{ display: "block", color: l.ok ? "#64748b" : "#b91c1c" }}>
                        {fmtDate(l.at, true)} · {l.message}
                      </Typography>
                    ))}
                  </Box>
                ))
              ))}
          </Card>
        </Grid>
      </Grid>

      {/* Dialogs */}
      <LogCallDialog open={callOpen} lead={lead} onClose={() => setCallOpen(false)} onLogged={() => load(true)} />
      <EmailComposerDialog open={emailOpen} lead={lead} mergeTags={meta.mergeTags} onClose={() => setEmailOpen(false)} onSent={() => load(true)} />
      <TaskDialog open={taskOpen} onClose={() => setTaskOpen(false)} onSaved={() => load(true)} leadId={lead._id} leadName={lead.name} task={editTask} />
      <LostReasonDialog open={lostOpen} leadName={lead.name} onClose={() => setLostOpen(false)} onConfirm={(r) => { setLostOpen(false); changeStage("lost", r); }} />

      <Dialog open={actOpen} onClose={() => setActOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Log activity</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
            <Box sx={{ display: "flex", gap: 1.5 }}>
              <TextField select size="small" label="Type" value={act.type} onChange={(e) => setAct((a) => ({ ...a, type: e.target.value, direction: e.target.value === "note" ? "internal" : a.direction === "internal" ? "outbound" : a.direction }))} fullWidth>
                {["note", "meeting", "whatsapp", "sms", "email", "call"].map((t) => (
                  <MenuItem key={t} value={t}>
                    {ACTIVITY_META[t].label}
                  </MenuItem>
                ))}
              </TextField>
              {act.type !== "note" && (
                <TextField select size="small" label="Direction" value={act.direction} onChange={(e) => setAct((a) => ({ ...a, direction: e.target.value }))} fullWidth>
                  <MenuItem value="outbound">We contacted them</MenuItem>
                  <MenuItem value="inbound">They contacted us</MenuItem>
                </TextField>
              )}
            </Box>
            <TextField size="small" label="Subject" value={act.subject} onChange={(e) => setAct((a) => ({ ...a, subject: e.target.value }))} fullWidth />
            <TextField size="small" label="Details" value={act.body} onChange={(e) => setAct((a) => ({ ...a, body: e.target.value }))} multiline minRows={4} fullWidth />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setActOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={logActivity} disabled={busy}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={enrollOpen} onClose={() => setEnrollOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Enroll in automation</DialogTitle>
        <DialogContent>
          <TextField select fullWidth size="small" label="Automation" value={enrollId} onChange={(e) => setEnrollId(e.target.value)} sx={{ mt: 1 }} helperText={automations.length === 0 ? "No automations yet. Create one from the Automations tab." : undefined}>
            {automations.map((a) => (
              <MenuItem key={a._id} value={a._id}>
                {a.name}
                {a.isActive ? "" : " (paused)"}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setEnrollOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={enroll} disabled={!enrollId || busy}>Enroll</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog open={deleteOpen} danger title="Delete this lead?" body="The lead, its activity history and tasks are permanently removed. Running automations for this lead are cancelled." confirmLabel="Delete lead" loading={busy} onClose={() => setDeleteOpen(false)} onConfirm={doDelete} />
    </PageShell>
  );
}

function Field({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
      <Typography variant="caption" sx={{ flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ textAlign: "right", color: value ? "#0f172a" : "#cbd5e1", textTransform: "capitalize" }}>
        {value || "—"}
      </Typography>
    </Box>
  );
}
