"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Alert from "@mui/material/Alert";
import Skeleton from "@mui/material/Skeleton";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import ScheduleSendRoundedIcon from "@mui/icons-material/ScheduleSendRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import ViewQuiltRoundedIcon from "@mui/icons-material/ViewQuiltRounded";
import { crm, fmtDate } from "@/lib/crm";
import { PageShell, PageHeader, SectionCard, ConfirmDialog, useToast } from "@/components/admin/crm/common";
import CampaignBodyEditor, { MergeTagChips, useInsertAtCursor } from "@/components/admin/crm/CampaignBodyEditor";
import CampaignStatus from "@/components/admin/crm/CampaignStatus";
import CampaignReport from "@/components/admin/crm/CampaignReport";
import AudienceFilters, { AudienceFilterValue, useCrmMeta } from "@/components/admin/crm/AudienceFilters";

const DEFAULT_HTML = `<h2 style="margin:0 0 12px;color:#1A1A1A">Hi {{firstName}},</h2>
<p>Write your message here. Tell your story, share an offer, or announce a new adventure.</p>
<p><a href="{{toursUrl}}" style="display:inline-block;background:#1A1A1A;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none">Explore adventures</a></p>`;

type Form = {
  name: string;
  subject: string;
  preheader: string;
  fromName: string;
  html: string;
  audience: { type: "all" | "segment" | "filters"; segment?: string; filters: AudienceFilterValue };
};

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const fromCampaign = (c: any): Form => ({
  name: c.name || "",
  subject: c.subject || "",
  preheader: c.preheader || "",
  fromName: c.fromName || "",
  html: c.html || "",
  audience: {
    type: c.audience?.type || "all",
    segment: c.audience?.segment?._id || c.audience?.segment || undefined,
    filters: c.audience?.filters || {},
  },
});

export default function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const meta = useCrmMeta();
  const creating = useRef(false);

  const [campaign, setCampaign] = useState<any>(null);
  const [engagement, setEngagement] = useState<any>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [dirty, setDirty] = useState(false);
  const [segments, setSegments] = useState<any[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [tplOpen, setTplOpen] = useState(false);
  const [templates, setTemplates] = useState<any[]>([]);
  const [testOpen, setTestOpen] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [schedOpen, setSchedOpen] = useState(false);
  const [schedAt, setSchedAt] = useState("");
  const [sendOpen, setSendOpen] = useState(false);

  const subjectInsert = useInsertAtCursor(form?.subject || "", (v) => update({ subject: v }));

  // create flow
  useEffect(() => {
    if (id !== "new" || creating.current) return;
    creating.current = true;
    crm
      .post("/campaigns", { name: "Untitled campaign", subject: "A message from Nothing But Adventures", html: DEFAULT_HTML, audience: { type: "all", filters: {} } })
      .then((r) => router.replace(`/admin/crm/campaigns/${r.data.campaign._id}`))
      .catch((e) => {
        setError(e.message);
        toast(e.message, "error");
      });
  }, [id, router, toast]);

  const load = useCallback(async () => {
    if (id === "new") return;
    try {
      const r = await crm.get(`/campaigns/${id}`);
      setCampaign(r.data.campaign);
      setEngagement(r.data.engagement);
      setCount(r.data.audienceCount);
      setForm((cur) => (cur && dirty ? cur : fromCampaign(r.data.campaign)));
    } catch (e: any) {
      setError(e.message);
    }
  }, [id, dirty]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    crm.get("/segments").then((r) => setSegments(r.data.segments)).catch(() => {});
  }, []);

  const editable = campaign && ["draft", "scheduled"].includes(campaign.status);

  function update(patch: Partial<Form>) {
    setForm((f) => (f ? { ...f, ...patch } : f));
    setDirty(true);
  }

  // live audience count
  const audKey = JSON.stringify(form?.audience || {});
  useEffect(() => {
    if (!form || !editable) return;
    const t = setTimeout(() => {
      crm
        .post("/campaigns/audience-count", { audience: JSON.parse(audKey) })
        .then((r) => setCount(r.data.count))
        .catch(() => {});
    }, 450);
    return () => clearTimeout(t);
  }, [audKey, editable]); // eslint-disable-line react-hooks/exhaustive-deps

  const payload = () => ({
    name: form!.name.trim(),
    subject: form!.subject.trim(),
    preheader: form!.preheader,
    fromName: form!.fromName,
    html: form!.html,
    audience: { type: form!.audience.type, segment: form!.audience.type === "segment" ? form!.audience.segment : undefined, filters: form!.audience.type === "filters" ? form!.audience.filters : {} },
  });

  const validate = () => {
    if (!form!.name.trim()) return "Give the campaign a name";
    if (!form!.subject.trim()) return "Add a subject line";
    if (!form!.html.trim()) return "The email body is empty";
    if (form!.audience.type === "segment" && !form!.audience.segment) return "Choose a saved segment";
    return null;
  };

  const save = async (silent = false) => {
    const v = validate();
    if (v) {
      toast(v, "error");
      return false;
    }
    setBusy("save");
    try {
      const r = await crm.patch(`/campaigns/${id}`, payload());
      setCampaign((c: any) => ({ ...c, ...r.data.campaign }));
      setDirty(false);
      if (!silent) toast("Draft saved");
      return true;
    } catch (e: any) {
      toast(e.message, "error");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const sendTest = async () => {
    if (!(await save(true))) return;
    setBusy("test");
    try {
      const r = await crm.post(`/campaigns/${id}/test`, testTo ? { to: testTo } : {});
      toast(`Test sent to ${r.data.sentTo}`);
      setTestOpen(false);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const schedule = async () => {
    if (!schedAt) return toast("Pick a date and time", "error");
    if (!(await save(true))) return;
    setBusy("schedule");
    try {
      await crm.post(`/campaigns/${id}/schedule`, { scheduledAt: new Date(schedAt).toISOString() });
      toast("Campaign scheduled");
      setSchedOpen(false);
      setDirty(false);
      load();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const unschedule = async () => {
    setBusy("unschedule");
    try {
      await crm.post(`/campaigns/${id}/unschedule`);
      toast("Moved back to draft");
      load();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const sendNow = async () => {
    if (!(await save(true))) return;
    setBusy("send");
    try {
      await crm.post(`/campaigns/${id}/send`);
      toast("Campaign is sending");
      setSendOpen(false);
      setDirty(false);
      setCampaign((c: any) => ({ ...c, status: "sending", stats: { ...c.stats, recipients: count || 0, sent: 0, failed: 0 } }));
      setTimeout(load, 1500);
    } catch (e: any) {
      toast(e.message, "error");
      setSendOpen(false);
    } finally {
      setBusy(null);
    }
  };

  const openTemplates = async () => {
    setTplOpen(true);
    if (!templates.length) {
      try {
        const r = await crm.get("/templates");
        setTemplates(r.data.templates);
      } catch (e: any) {
        toast(e.message, "error");
      }
    }
  };

  if (error)
    return (
      <PageShell>
        <Alert severity="error" action={<Button component={Link} href="/admin/crm/campaigns">Back</Button>}>
          {error}
        </Alert>
      </PageShell>
    );

  if (id === "new" || !campaign || !form)
    return (
      <PageShell>
        <Skeleton variant="rounded" height={60} sx={{ mb: 2 }} />
        <Skeleton variant="rounded" height={420} />
      </PageShell>
    );

  const back = (
    <Button component={Link} href="/admin/crm/campaigns" size="small" startIcon={<ArrowBackRoundedIcon />}>
      Campaigns
    </Button>
  );

  if (!editable) {
    return (
      <PageShell>
        <PageHeader
          title={campaign.name}
          subtitle={
            <Box component="span" sx={{ display: "inline-flex", gap: 1, alignItems: "center" }}>
              <CampaignStatus status={campaign.status} />
              <span>{campaign.sentAt ? `Sent ${fmtDate(campaign.sentAt, true)}` : ""}</span>
            </Box>
          }
          actions={
            <>
              {back}
              <Button
                variant="outlined"
                size="small"
                onClick={async () => {
                  try {
                    const r = await crm.post(`/campaigns/${id}/duplicate`);
                    router.push(`/admin/crm/campaigns/${r.data.campaign._id}`);
                  } catch (e: any) {
                    toast(e.message, "error");
                  }
                }}
              >
                Duplicate
              </Button>
            </>
          }
        />
        <CampaignReport campaign={campaign} engagement={engagement} onChange={load} />
      </PageShell>
    );
  }

  const aud = form.audience;

  return (
    <PageShell>
      <PageHeader
        title={form.name || "Untitled campaign"}
        subtitle={
          <Box component="span" sx={{ display: "inline-flex", gap: 1, alignItems: "center" }}>
            <CampaignStatus status={campaign.status} />
            {campaign.status === "scheduled" && <span>Goes out {fmtDate(campaign.scheduledAt, true)}</span>}
            {dirty && <span style={{ color: "#b45309" }}>Unsaved changes</span>}
          </Box>
        }
        actions={
          <>
            {back}
            <Button variant="outlined" size="small" startIcon={<MarkEmailReadRoundedIcon />} onClick={() => setTestOpen(true)}>
              Send test
            </Button>
            <Button variant="outlined" size="small" startIcon={<SaveRoundedIcon />} disabled={busy === "save"} onClick={() => save()}>
              Save draft
            </Button>
            {campaign.status === "scheduled" ? (
              <Button variant="outlined" size="small" color="warning" disabled={busy === "unschedule"} onClick={unschedule}>
                Unschedule
              </Button>
            ) : (
              <Button
                variant="outlined"
                size="small"
                startIcon={<ScheduleSendRoundedIcon />}
                onClick={() => {
                  setSchedAt(toLocalInput(new Date(Date.now() + 3600000)));
                  setSchedOpen(true);
                }}
              >
                Schedule
              </Button>
            )}
            <Button variant="contained" size="small" startIcon={<SendRoundedIcon />} onClick={() => (validate() ? toast(validate()!, "error") : setSendOpen(true))}>
              Send now
            </Button>
          </>
        }
      />

      {campaign.status === "scheduled" && (
        <Alert severity="info" sx={{ mb: 2 }}>
          This campaign is scheduled for {fmtDate(campaign.scheduledAt, true)}. Edits are saved but you need to save before the send time.
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <SectionCard
            title="Content"
            action={
              <Button size="small" startIcon={<ViewQuiltRoundedIcon />} onClick={openTemplates}>
                Load from template
              </Button>
            }
          >
            <Grid container spacing={1.5} sx={{ mb: 2 }}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField size="small" fullWidth label="Campaign name (internal)" value={form.name} onChange={(e) => update({ name: e.target.value })} />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField size="small" fullWidth label="From name" placeholder="Nothing But Adventures" value={form.fromName} onChange={(e) => update({ fromName: e.target.value })} />
              </Grid>
              <Grid size={12}>
                <TextField size="small" fullWidth label="Subject line" value={form.subject} onChange={(e) => update({ subject: e.target.value })} inputRef={subjectInsert.ref} />
                <Box sx={{ mt: 0.75 }}>
                  <MergeTagChips tags={meta?.mergeTags?.filter((t) => ["firstName", "name", "destination"].includes(t))} onPick={subjectInsert.insert} />
                </Box>
              </Grid>
              <Grid size={12}>
                <TextField size="small" fullWidth label="Preheader (inbox preview text)" value={form.preheader} onChange={(e) => update({ preheader: e.target.value })} />
              </Grid>
            </Grid>
            <CampaignBodyEditor value={form.html} onChange={(v) => update({ html: v })} mergeTags={meta?.mergeTags} preheader={form.preheader} />
            <Typography variant="caption" sx={{ color: "#94a3b8", display: "block", mt: 1 }}>
              Links are tracked automatically and an unsubscribe link is added to the footer of every email.
            </Typography>
          </SectionCard>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <SectionCard title="Audience">
            <ToggleButtonGroup
              size="small"
              exclusive
              fullWidth
              value={aud.type}
              onChange={(_, v) => v && update({ audience: { ...aud, type: v } })}
              sx={{ mb: 2, "& .MuiToggleButton-root": { textTransform: "none", fontSize: "0.78rem", py: 0.5 } }}
            >
              <ToggleButton value="all">Everyone</ToggleButton>
              <ToggleButton value="segment">Segment</ToggleButton>
              <ToggleButton value="filters">Filters</ToggleButton>
            </ToggleButtonGroup>

            {aud.type === "all" && (
              <Typography variant="body2" sx={{ color: "#64748b", mb: 2 }}>
                Every lead who is subscribed to marketing email and has an email address.
              </Typography>
            )}
            {aud.type === "segment" && (
              <TextField select size="small" fullWidth label="Saved segment" value={aud.segment || ""} onChange={(e) => update({ audience: { ...aud, segment: e.target.value } })} sx={{ mb: 2 }} helperText={segments.length ? undefined : "No segments saved yet — use Filters, or save a segment from the Leads page."}>
                {segments.map((s) => (
                  <MenuItem key={s._id} value={s._id}>
                    {s.name} ({s.count})
                  </MenuItem>
                ))}
              </TextField>
            )}
            {aud.type === "filters" && <AudienceFilters compact showCount={false} value={aud.filters} onChange={(f) => update({ audience: { ...aud, filters: f } })} />}

            <Box sx={{ mt: 2, p: 1.5, bgcolor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px", textAlign: "center" }}>
              <Typography sx={{ fontSize: "1.6rem", fontWeight: 700, color: "#0f172a", lineHeight: 1.1 }}>{count === null ? "…" : count.toLocaleString()}</Typography>
              <Typography variant="caption" sx={{ color: "#64748b" }}>
                subscribed recipients will receive this
              </Typography>
            </Box>
          </SectionCard>
        </Grid>
      </Grid>

      {/* Template picker */}
      <Dialog open={tplOpen} onClose={() => setTplOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: "1rem", fontWeight: 700 }}>Load a template</DialogTitle>
        <DialogContent sx={{ px: 1 }}>
          {templates.length === 0 ? (
            <Box sx={{ p: 2 }}>
              <Skeleton height={40} />
              <Skeleton height={40} />
            </Box>
          ) : (
            <List dense>
              {templates.map((t) => (
                <ListItemButton
                  key={t._id}
                  onClick={() => {
                    update({ subject: t.subject, html: t.html });
                    setTplOpen(false);
                    toast(`Loaded "${t.name}"`);
                  }}
                >
                  <ListItemText primary={t.name} secondary={`${t.category.replace("_", " ")} · ${t.subject}`} />
                </ListItemButton>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setTplOpen(false)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Test */}
      <Dialog open={testOpen} onClose={() => setTestOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: "1rem", fontWeight: 700 }}>Send a test email</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: "#64748b", mb: 2 }}>
            Merge tags are filled with sample data. Leave blank to send to your own address.
          </Typography>
          <TextField size="small" fullWidth type="email" label="Send to" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setTestOpen(false)}>
            Cancel
          </Button>
          <Button variant="contained" disabled={busy === "test"} onClick={sendTest}>
            {busy === "test" ? "Sending…" : "Send test"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Schedule */}
      <Dialog open={schedOpen} onClose={() => setSchedOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontSize: "1rem", fontWeight: 700 }}>Schedule campaign</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: "#64748b", mb: 2 }}>
            Sends to about {count ?? "…"} recipients at the time below (your local time).
          </Typography>
          <TextField size="small" fullWidth type="datetime-local" label="Send at" value={schedAt} onChange={(e) => setSchedAt(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setSchedOpen(false)}>
            Cancel
          </Button>
          <Button variant="contained" disabled={busy === "schedule"} onClick={schedule}>
            {busy === "schedule" ? "Scheduling…" : "Schedule"}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={sendOpen}
        title="Send this campaign now?"
        body={`"${form.subject}" will be emailed to ${count === null ? "your audience" : `${count.toLocaleString()} subscribed lead${count === 1 ? "" : "s"}`}. This can't be undone.`}
        confirmLabel="Send now"
        loading={busy === "send"}
        onConfirm={sendNow}
        onClose={() => setSendOpen(false)}
      />
    </PageShell>
  );
}
