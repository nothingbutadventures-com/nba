"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Skeleton from "@mui/material/Skeleton";
import Avatar from "@mui/material/Avatar";
import LinearProgress from "@mui/material/LinearProgress";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import AttachMoneyRoundedIcon from "@mui/icons-material/AttachMoneyRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import AssignmentLateRoundedIcon from "@mui/icons-material/AssignmentLateRounded";
import PhoneInTalkRoundedIcon from "@mui/icons-material/PhoneInTalkRounded";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import CampaignRoundedIcon from "@mui/icons-material/CampaignRounded";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";
import NoteAltRoundedIcon from "@mui/icons-material/NoteAltRounded";
import CallRoundedIcon from "@mui/icons-material/CallRounded";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import { crm, STAGE_META, SOURCE_LABELS, fmtMoney, fmtNumber, timeAgo, initials, Stage, Lead } from "@/lib/crm";
import { PageShell, PageHeader, StatCard, SectionCard, ScoreBadge, StageChip, EmptyState, useToast } from "@/components/admin/crm/common";
import TimeSeriesChart from "@/components/admin/crm/TimeSeriesChart";
import LeadFormDialog from "@/components/admin/crm/LeadFormDialog";
import ImportLeadsDialog from "@/components/admin/crm/ImportLeadsDialog";
import { crmGetAbortable, isAbort } from "@/lib/crmAbort";

const ACTIVITY_ICON: Record<string, React.ReactNode> = {
  note: <NoteAltRoundedIcon />,
  call: <CallRoundedIcon />,
  email: <EmailRoundedIcon />,
  campaign: <CampaignRoundedIcon />,
  automation: <BoltRoundedIcon />,
  stage_change: <SwapHorizRoundedIcon />,
};

export default function CrmOverviewPage() {
  const router = useRouter();
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;
    setLoading(true);
    try {
      const res = await crmGetAbortable("/dashboard", { days }, ctl.signal);
      setData(res.data);
      setLoading(false);
    } catch (e: any) {
      if (isAbort(e)) return;
      toast(e.message, "error");
      setLoading(false);
    }
  }, [days, toast]);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await crm.post("/sync");
      toast(`Synced: ${r.data.users} sign-ups, ${r.data.queries} enquiries, ${r.data.customers} customers`);
      load();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSyncing(false);
    }
  };

  const k = data?.kpis;
  const funnelMax = Math.max(1, ...(data?.funnel || []).map((f: any) => f.count));
  const sourceMax = Math.max(1, ...(data?.bySource || []).map((s: any) => s.count));

  return (
    <PageShell>
      <PageHeader
        title="Marketing CRM"
        subtitle="Every lead, call, campaign and automation in one place."
        actions={
          <>
            <ToggleButtonGroup size="small" exclusive value={days} onChange={(_, v) => v && setDays(v)} sx={{ "& .MuiToggleButton-root": { px: 1.5, py: 0.4, fontSize: "0.75rem", textTransform: "none", fontWeight: 600 } }}>
              <ToggleButton value={7}>7d</ToggleButton>
              <ToggleButton value={30}>30d</ToggleButton>
              <ToggleButton value={90}>90d</ToggleButton>
            </ToggleButtonGroup>
            <Button variant="outlined" size="small" startIcon={<SyncRoundedIcon />} onClick={sync} disabled={syncing}>
              {syncing ? "Syncing…" : "Sync customers"}
            </Button>
          </>
        }
      />

      {loading && data && <LinearProgress sx={{ height: 2, mb: 1, mt: -1 }} />}

      {/* Quick actions */}
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2.5 }}>
        <Button variant="contained" size="small" startIcon={<PersonAddAltRoundedIcon />} onClick={() => setAddOpen(true)}>
          Add lead
        </Button>
        <Button variant="outlined" size="small" startIcon={<UploadFileRoundedIcon />} onClick={() => setImportOpen(true)}>
          Import CSV
        </Button>
        <Button component={Link} href="/admin/crm/calls" variant="outlined" size="small" startIcon={<PhoneInTalkRoundedIcon />}>
          Call queue
        </Button>
        <Button component={Link} href="/admin/crm/campaigns/new" variant="outlined" size="small" startIcon={<CampaignRoundedIcon />}>
          New campaign
        </Button>
      </Box>

      {/* KPIs */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {loading && !data
          ? Array.from({ length: 8 }).map((_, i) => (
              <Grid key={i} size={{ xs: 6, md: 3 }}>
                <Skeleton variant="rounded" height={104} />
              </Grid>
            ))
          : k && (
              <>
                <Grid size={{ xs: 6, md: 3 }}>
                  <StatCard label="Total leads" value={fmtNumber(k.totalLeads)} icon={<PeopleAltRoundedIcon />} hint={`${fmtNumber(k.unassigned)} unassigned`} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <StatCard label={`New leads (${days}d)`} value={fmtNumber(k.newLeads)} trend={k.newLeadsChange} icon={<PersonAddAltRoundedIcon />} hint="vs prior period" />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <StatCard label={`Won (${days}d)`} value={fmtNumber(k.won)} trend={k.wonChange} icon={<EmojiEventsRoundedIcon />} hint={`${k.winRate}% win rate`} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <StatCard label="Revenue won" value={fmtMoney(k.wonValue)} icon={<AttachMoneyRoundedIcon />} hint={`${fmtNumber(k.lost)} lost`} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <StatCard label="Open pipeline" value={fmtMoney(k.pipelineValue)} icon={<TrendingUpRoundedIcon />} hint={`${fmtMoney(k.weightedPipeline)} weighted`} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <StatCard label="Tasks due" value={`${k.dueToday}`} icon={<AssignmentLateRoundedIcon />} hint={k.overdueTasks ? `${k.overdueTasks} overdue · ${k.openTasks} open` : `${k.openTasks} open`} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <StatCard label="Calls today" value={fmtNumber(k.callsToday)} icon={<PhoneInTalkRoundedIcon />} hint="logged by the team" />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <StatCard label="Email audience" value={fmtNumber(k.subscribed)} icon={<MarkEmailReadRoundedIcon />} hint="subscribed leads" />
                </Grid>
              </>
            )}
      </Grid>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <SectionCard title={`Lead flow · last ${days} days`}>
            {data ? (
              <TimeSeriesChart
                data={data.series}
                series={[
                  { key: "leads", label: "New leads", color: "#0f172a" },
                  { key: "won", label: "Won", color: "#10b981" },
                ]}
              />
            ) : (
              <Skeleton variant="rounded" height={240} />
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <SectionCard title="Pipeline funnel" action={<Button size="small" component={Link} href="/admin/crm/pipeline">Open board</Button>}>
            {data ? (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
                {data.funnel.map((f: any) => {
                  const m = STAGE_META[f.stage as Stage];
                  return (
                    <Box key={f.stage} component={Link} href={`/admin/crm/leads?stage=${f.stage}`} sx={{ textDecoration: "none", color: "inherit" }}>
                      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.4 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {m.label}
                        </Typography>
                        <Typography variant="caption">
                          {fmtNumber(f.count)}
                          {f.value ? ` · ${fmtMoney(f.value)}` : ""}
                        </Typography>
                      </Box>
                      <LinearProgress variant="determinate" value={(f.count / funnelMax) * 100} sx={{ height: 6, borderRadius: 3, bgcolor: "#f1f5f9", "& .MuiLinearProgress-bar": { bgcolor: m.color, borderRadius: 3 } }} />
                    </Box>
                  );
                })}
              </Box>
            ) : (
              <Skeleton variant="rounded" height={240} />
            )}
          </SectionCard>
        </Grid>
      </Grid>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, md: 6, lg: 4 }}>
          <SectionCard title="Hot leads" action={<Button size="small" component={Link} href="/admin/crm/leads?temperature=hot">View all</Button>} padded={false}>
            {!data ? (
              <Skeleton variant="rounded" height={220} sx={{ m: 2 }} />
            ) : data.hotLeads.length === 0 ? (
              <EmptyState title="No open leads yet" body="Leads appear here ranked by score." />
            ) : (
              data.hotLeads.map((l: Lead) => (
                <Box key={l._id} onClick={() => router.push(`/admin/crm/leads/${l._id}`)} sx={{ px: 2, py: 1.25, display: "flex", alignItems: "center", gap: 1.5, borderBottom: "1px solid #f1f5f9", cursor: "pointer", "&:hover": { bgcolor: "#f8fafc" }, "&:last-child": { borderBottom: 0 } }}>
                  <Avatar sx={{ width: 30, height: 30, fontSize: "0.72rem", bgcolor: "#f1f5f9", color: "#0f172a", fontWeight: 700 }}>{initials(l.name)}</Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                      {l.name}
                    </Typography>
                    <Typography variant="caption" noWrap sx={{ display: "block" }}>
                      {l.destinationInterest || SOURCE_LABELS[l.source] || l.source}
                    </Typography>
                  </Box>
                  <StageChip stage={l.stage} />
                  <ScoreBadge score={l.score} />
                </Box>
              ))
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 4 }}>
          <SectionCard title="Follow-ups due" action={<Button size="small" component={Link} href="/admin/crm/calls?mode=due">Call queue</Button>} padded={false}>
            {!data ? (
              <Skeleton variant="rounded" height={220} sx={{ m: 2 }} />
            ) : data.followUps.length === 0 ? (
              <EmptyState title="You're all caught up" body="No follow-ups are due today." />
            ) : (
              data.followUps.map((l: any) => {
                const overdue = new Date(l.nextFollowUpAt) < new Date(new Date().setHours(0, 0, 0, 0));
                return (
                  <Box key={l._id} onClick={() => router.push(`/admin/crm/leads/${l._id}`)} sx={{ px: 2, py: 1.25, display: "flex", alignItems: "center", gap: 1.5, borderBottom: "1px solid #f1f5f9", cursor: "pointer", "&:hover": { bgcolor: "#f8fafc" }, "&:last-child": { borderBottom: 0 } }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                        {l.name}
                      </Typography>
                      <Typography variant="caption" noWrap sx={{ display: "block" }}>
                        {l.phone || "No phone"}
                      </Typography>
                    </Box>
                    <Chip size="small" label={timeAgo(l.nextFollowUpAt)} sx={{ bgcolor: overdue ? "#fee2e2" : "#fef3c7", color: overdue ? "#b91c1c" : "#b45309" }} />
                  </Box>
                );
              })
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <SectionCard title="Lead sources">
            {!data ? (
              <Skeleton variant="rounded" height={220} />
            ) : data.bySource.length === 0 ? (
              <EmptyState title="No leads in this period" />
            ) : (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
                {data.bySource.slice(0, 8).map((s: any) => (
                  <Box key={s.source}>
                    <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.4 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {SOURCE_LABELS[s.source] || s.source}
                      </Typography>
                      <Typography variant="caption">
                        {s.count} leads · {s.count ? Math.round((s.won / s.count) * 100) : 0}% won
                      </Typography>
                    </Box>
                    <LinearProgress variant="determinate" value={(s.count / sourceMax) * 100} sx={{ height: 6, borderRadius: 3, bgcolor: "#f1f5f9", "& .MuiLinearProgress-bar": { bgcolor: "#0f172a", borderRadius: 3 } }} />
                  </Box>
                ))}
              </Box>
            )}
          </SectionCard>
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <SectionCard title="Recent campaigns" action={<Button size="small" component={Link} href="/admin/crm/campaigns">All campaigns</Button>} padded={false}>
            {!data ? (
              <Skeleton variant="rounded" height={160} sx={{ m: 2 }} />
            ) : data.recentCampaigns.length === 0 ? (
              <EmptyState title="No campaigns yet" body="Send your first email campaign to a segment of leads." action={<Button component={Link} href="/admin/crm/campaigns/new" variant="contained" size="small">Create campaign</Button>} />
            ) : (
              data.recentCampaigns.map((c: any) => {
                const sent = c.stats?.sent || 0;
                return (
                  <Box key={c._id} component={Link} href={`/admin/crm/campaigns/${c._id}`} sx={{ px: 2, py: 1.25, display: "flex", alignItems: "center", gap: 1.5, borderBottom: "1px solid #f1f5f9", textDecoration: "none", color: "inherit", "&:hover": { bgcolor: "#f8fafc" }, "&:last-child": { borderBottom: 0 } }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                        {c.name}
                      </Typography>
                      <Typography variant="caption">{c.status === "sent" ? `Sent ${timeAgo(c.sentAt)}` : c.status === "scheduled" ? `Scheduled ${timeAgo(c.scheduledAt)}` : c.status}</Typography>
                    </Box>
                    {sent > 0 && (
                      <Box sx={{ display: "flex", gap: 2, textAlign: "right" }}>
                        <Box>
                          <Typography sx={{ fontSize: "0.85rem", fontWeight: 700 }}>{fmtNumber(sent)}</Typography>
                          <Typography variant="caption">sent</Typography>
                        </Box>
                        <Box>
                          <Typography sx={{ fontSize: "0.85rem", fontWeight: 700 }}>{Math.round((c.stats.opened / sent) * 100)}%</Typography>
                          <Typography variant="caption">opened</Typography>
                        </Box>
                        <Box>
                          <Typography sx={{ fontSize: "0.85rem", fontWeight: 700 }}>{Math.round((c.stats.clicked / sent) * 100)}%</Typography>
                          <Typography variant="caption">clicked</Typography>
                        </Box>
                      </Box>
                    )}
                  </Box>
                );
              })
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <SectionCard title="Recent activity" padded={false}>
            {!data ? (
              <Skeleton variant="rounded" height={160} sx={{ m: 2 }} />
            ) : data.recentActivities.length === 0 ? (
              <EmptyState title="No activity yet" />
            ) : (
              data.recentActivities.map((a: any) => (
                <Box key={a._id} onClick={() => a.lead && router.push(`/admin/crm/leads/${a.lead._id}`)} sx={{ px: 2, py: 1, display: "flex", gap: 1.5, alignItems: "center", borderBottom: "1px solid #f1f5f9", cursor: a.lead ? "pointer" : "default", "&:hover": { bgcolor: "#f8fafc" }, "&:last-child": { borderBottom: 0 } }}>
                  <Box sx={{ width: 26, height: 26, borderRadius: "6px", bgcolor: "#f1f5f9", color: "#475569", display: "flex", alignItems: "center", justifyContent: "center", "& svg": { fontSize: 15 } }}>{ACTIVITY_ICON[a.type] || <BoltRoundedIcon />}</Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap>
                      <b>{a.lead?.name || "Deleted lead"}</b> · {a.subject || a.type}
                    </Typography>
                    <Typography variant="caption">{a.createdBy?.name ? `${a.createdBy.name} · ` : ""}{timeAgo(a.createdAt)}</Typography>
                  </Box>
                </Box>
              ))
            )}
          </SectionCard>
        </Grid>
        {data?.team?.length > 0 && (
          <Grid size={{ xs: 12 }}>
            <SectionCard title="Team leaderboard" padded={false}>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" } }}>
                {data.team.map((t: any, i: number) => (
                  <Tooltip key={i} title={`${t.won} won · ${fmtMoney(t.value)} revenue`}>
                    <Box sx={{ p: 2, borderRight: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9" }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75 }}>
                        <Avatar sx={{ width: 26, height: 26, fontSize: "0.7rem", bgcolor: "#0f172a" }}>{initials(t.owner)}</Avatar>
                        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                          {t.owner}
                        </Typography>
                      </Box>
                      <Typography sx={{ fontWeight: 700 }}>{t.leads} leads</Typography>
                      <Typography variant="caption">{t.won} won · {fmtMoney(t.value)}</Typography>
                    </Box>
                  </Tooltip>
                ))}
              </Box>
            </SectionCard>
          </Grid>
        )}
      </Grid>

      <LeadFormDialog open={addOpen} onClose={() => setAddOpen(false)} onCreated={(l) => router.push(`/admin/crm/leads/${l._id}`)} />
      <ImportLeadsDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={load} />
    </PageShell>
  );
}
