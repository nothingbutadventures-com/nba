"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import TextField from "@mui/material/TextField";
import Skeleton from "@mui/material/Skeleton";
import LinearProgress from "@mui/material/LinearProgress";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import PrintRoundedIcon from "@mui/icons-material/PrintRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import AttachMoneyRoundedIcon from "@mui/icons-material/AttachMoneyRounded";
import PercentRoundedIcon from "@mui/icons-material/PercentRounded";
import SpeedRoundedIcon from "@mui/icons-material/SpeedRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import FilterAltRoundedIcon from "@mui/icons-material/FilterAltRounded";
import TimelineRoundedIcon from "@mui/icons-material/TimelineRounded";
import { STAGE_META, SOURCE_LABELS, fmtMoney, fmtNumber, fmtDate, Stage } from "@/lib/crm";
import { crmGetAbortable, isAbort } from "@/lib/crmAbort";
import { PageShell, PageHeader, StatCard, SectionCard, EmptyState, useToast } from "@/components/admin/crm/common";
import TimeSeriesChart from "@/components/admin/crm/TimeSeriesChart";

/* ───────── helpers ───────── */
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return ymd(d);
};

type Preset = "7d" | "30d" | "90d" | "month" | "last_month" | "custom";
const rangeFor = (p: Preset, custom: { from: string; to: string }) => {
  const now = new Date();
  switch (p) {
    case "7d": return { from: daysAgo(6), to: ymd(now) };
    case "30d": return { from: daysAgo(29), to: ymd(now) };
    case "90d": return { from: daysAgo(89), to: ymd(now) };
    case "month": return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) };
    case "last_month": return { from: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
    default: return custom;
  }
};

const csvCell = (v: unknown) => {
  let s = v === undefined || v === null ? "" : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // spreadsheet formula-injection guard
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const downloadCsv = (filename: string, header: string[], rows: (string | number | undefined)[][]) => {
  const blob = new Blob([[header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
};

const sourceName = (s: string) => SOURCE_LABELS[s] || s;
const pct = (n: number) => `${n}%`;

/* ───────── small building blocks (memoised so range changes only repaint what changed) ───────── */
const Bar = ({ value, max, color = "#0f172a" }: { value: number; max: number; color?: string }) => (
  <Box sx={{ height: 6, bgcolor: "#f1f5f9", borderRadius: "3px", overflow: "hidden", minWidth: 60 }}>
    <Box sx={{ height: "100%", width: `${Math.max(2, (value / Math.max(1, max)) * 100)}%`, bgcolor: color, borderRadius: "3px" }} />
  </Box>
);

const ExportButton = ({ onClick }: { onClick: () => void }) => (
  <Tooltip title="Export CSV">
    <Button size="small" onClick={onClick} startIcon={<DownloadRoundedIcon sx={{ fontSize: 16 }} />} className="no-print" sx={{ color: "#64748b" }}>
      CSV
    </Button>
  </Tooltip>
);

const BarList = React.memo(function BarList({ items, color }: { items: { label: string; value: number; hint?: string }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length || items.every((i) => !i.value)) return <EmptyState title="No data in this period" />;
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
      {items.map((i) => (
        <Box key={i.label}>
          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.4 }}>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>{i.label}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {fmtNumber(i.value)}
              {i.hint && <Typography component="span" variant="caption" sx={{ ml: 0.75 }}>{i.hint}</Typography>}
            </Typography>
          </Box>
          <Bar value={i.value} max={max} color={color} />
        </Box>
      ))}
    </Box>
  );
});

const Funnel = React.memo(function Funnel({ funnel }: { funnel: any[] }) {
  const top = Math.max(1, funnel[0]?.leads || 1);
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {funnel.map((f, i) => {
        const m = STAGE_META[f.stage as Stage];
        return (
          <Box key={f.stage}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.4 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{m?.label || f.stage}</Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                {i > 0 && (
                  <Typography variant="caption" sx={{ color: f.fromPrev >= 50 ? "#047857" : f.fromPrev >= 25 ? "#b45309" : "#b91c1c", fontWeight: 600 }}>
                    {pct(f.fromPrev)} of previous
                  </Typography>
                )}
                <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 34, textAlign: "right" }}>{fmtNumber(f.leads)}</Typography>
              </Box>
            </Box>
            <Box sx={{ height: 22, bgcolor: "#f8fafc", borderRadius: "4px", overflow: "hidden", border: "1px solid #f1f5f9" }}>
              <Box sx={{ height: "100%", width: `${Math.max(1.5, (f.leads / top) * 100)}%`, bgcolor: m?.color || "#0f172a", opacity: 0.85 }} />
            </Box>
          </Box>
        );
      })}
      <Typography variant="caption" sx={{ color: "#94a3b8", mt: 0.5 }}>
        Counts leads that reached each stage during the period. Overall: {pct(funnel[funnel.length - 1]?.fromTop ?? 0)} of new leads became customers.
      </Typography>
    </Box>
  );
});

const Th = ({ children, align }: { children?: React.ReactNode; align?: "right" | "left" }) => <TableCell align={align}>{children}</TableCell>;

/* ───────── page ───────── */
export default function ReportsPage() {
  const toast = useToast();
  const [preset, setPreset] = useState<Preset>("30d");
  const [custom, setCustom] = useState({ from: daysAgo(29), to: ymd(new Date()) });
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  const range = useMemo(() => rangeFor(preset, custom), [preset, custom]);

  const load = useCallback(async () => {
    if (!range.from || !range.to || range.from > range.to) return;
    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;
    setLoading(true);
    try {
      const r = await crmGetAbortable("/reports", range, ctl.signal);
      setData(r.data);
      setLoading(false);
    } catch (e: any) {
      if (isAbort(e)) return;
      toast(e.message, "error");
      setLoading(false);
    }
  }, [range, toast]);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  const s = data?.summary;
  const rt = data?.responseTime;
  const sourcesMax = useMemo(() => Math.max(1, ...(data?.sources || []).map((x: any) => x.leads)), [data]);
  const ownersMax = useMemo(() => Math.max(1, ...(data?.owners || []).map((x: any) => x.leads)), [data]);
  const series = useMemo(() => data?.series || [], [data]);
  const seriesDefs = useMemo(() => [{ key: "leads", label: "New leads", color: "#0f172a" }, { key: "won", label: "Won", color: "#10b981" }], []);
  const callTotal = (data?.calls || []).reduce((a: number, c: any) => a + c.count, 0);

  return (
    <PageShell>
      <style>{`@media print { aside, header, nav, .no-print { display: none !important; } body { background: #fff !important; } }`}</style>
      <PageHeader
        title="Reports"
        subtitle={data ? `${fmtDate(data.range.from)} – ${fmtDate(data.range.to)} · ${data.range.days} days` : "Marketing performance across leads, campaigns and workflows"}
        actions={
          <Box className="no-print" sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
            <ToggleButtonGroup size="small" exclusive value={preset} onChange={(_, v) => v && setPreset(v)} sx={{ "& .MuiToggleButton-root": { px: 1.25, py: 0.4, fontSize: "0.75rem", textTransform: "none", fontWeight: 600 } }}>
              <ToggleButton value="7d">7 days</ToggleButton>
              <ToggleButton value="30d">30 days</ToggleButton>
              <ToggleButton value="90d">90 days</ToggleButton>
              <ToggleButton value="month">This month</ToggleButton>
              <ToggleButton value="last_month">Last month</ToggleButton>
              <ToggleButton value="custom">Custom</ToggleButton>
            </ToggleButtonGroup>
            <Button size="small" variant="outlined" startIcon={<PrintRoundedIcon />} onClick={() => window.print()}>
              Print
            </Button>
          </Box>
        }
      />

      {preset === "custom" && (
        <Box className="no-print" sx={{ display: "flex", gap: 1.5, mb: 2, alignItems: "center", flexWrap: "wrap" }}>
          <TextField size="small" type="date" label="From" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: custom.to } }} />
          <TextField size="small" type="date" label="To" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: custom.from, max: ymd(new Date()) } }} />
          {custom.from > custom.to && <Typography variant="caption" sx={{ color: "#b91c1c" }}>The start date must be before the end date.</Typography>}
        </Box>
      )}

      {loading && data && <LinearProgress className="no-print" sx={{ height: 2, mb: 1.5 }} />}

      {/* KPI strip */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {!s
          ? Array.from({ length: 8 }).map((_, i) => (
              <Grid key={i} size={{ xs: 6, md: 3 }}>
                <Skeleton variant="rounded" height={96} />
              </Grid>
            ))
          : (
            <>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label="New leads" value={fmtNumber(s.leads)} icon={<PeopleAltRoundedIcon />} hint="created in period" /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label="Customers won" value={fmtNumber(s.won)} icon={<EmojiEventsRoundedIcon />} hint={`${fmtNumber(s.lost)} lost`} /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label="Revenue won" value={fmtMoney(s.revenue)} icon={<AttachMoneyRoundedIcon />} hint={`avg deal ${fmtMoney(s.avgDealValue)}`} /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label="Open pipeline" value={fmtMoney(s.openPipeline)} icon={<TimelineRoundedIcon />} hint="from these leads" /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label="Lead → customer" value={`${s.conversion}%`} icon={<FilterAltRoundedIcon />} hint="overall conversion" /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label="Win rate" value={`${s.winRate}%`} icon={<PercentRoundedIcon />} hint="won ÷ (won + lost)" /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label="Speed to lead" value={rt?.avgHours === null || rt?.avgHours === undefined ? "—" : rt.avgHours < 1 ? `${Math.round(rt.avgHours * 60)}m` : `${rt.avgHours}h`} icon={<SpeedRoundedIcon />} hint="avg time to first contact" /></Grid>
              <Grid size={{ xs: 6, md: 3 }}><StatCard label="Contacted ≤ 24h" value={`${rt?.within24h ?? 0}%`} icon={<ReceiptLongRoundedIcon />} hint={`${rt?.within1h ?? 0}% within the hour`} /></Grid>
            </>
          )}
      </Grid>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <SectionCard
            title="Lead flow"
            action={
              <Box sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
                <ExportButton onClick={() => downloadCsv("lead-flow.csv", ["Date", "New leads", "Won"], series.map((p: any) => [p.date, p.leads, p.won]))} />
              </Box>
            }
          >
            {!data ? <Skeleton variant="rounded" height={220} /> : series.length ? <TimeSeriesChart data={series} series={seriesDefs} /> : <EmptyState title="No leads in this period" />}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <SectionCard title="Conversion funnel">{!data ? <Skeleton variant="rounded" height={220} /> : <Funnel funnel={data.funnel} />}</SectionCard>
        </Grid>
      </Grid>

      {/* Source performance */}
      <Box sx={{ mb: 2 }}>
        <SectionCard
          title="Lead source performance"
          padded={false}
          action={data && <ExportButton onClick={() => downloadCsv("lead-sources.csv", ["Source", "Leads", "Qualified", "Won", "Revenue", "Conversion %", "Avg score"], data.sources.map((x: any) => [sourceName(x.source), x.leads, x.qualified, x.won, x.revenue, x.conversion, x.avgScore]))} />}
        >
          {!data ? <Box sx={{ p: 2 }}><Skeleton variant="rounded" height={160} /></Box> : data.sources.length === 0 ? <EmptyState title="No leads in this period" body="Try a wider date range." /> : (
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <Th>Source</Th><Th>Leads</Th><Th align="right">Qualified</Th><Th align="right">Won</Th><Th align="right">Revenue</Th><Th align="right">Conversion</Th><Th align="right">Avg score</Th>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.sources.map((x: any) => (
                    <TableRow key={x.source}>
                      <TableCell sx={{ fontWeight: 600 }}>{sourceName(x.source)}</TableCell>
                      <TableCell sx={{ minWidth: 180 }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
                          <Box sx={{ flex: 1 }}><Bar value={x.leads} max={sourcesMax} /></Box>
                          <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 28, textAlign: "right" }}>{fmtNumber(x.leads)}</Typography>
                        </Box>
                      </TableCell>
                      <TableCell align="right">{fmtNumber(x.qualified)}</TableCell>
                      <TableCell align="right">{fmtNumber(x.won)}</TableCell>
                      <TableCell align="right">{x.revenue ? fmtMoney(x.revenue) : "—"}</TableCell>
                      <TableCell align="right"><Chip size="small" label={pct(x.conversion)} sx={{ bgcolor: x.conversion >= 10 ? "#d1fae5" : x.conversion > 0 ? "#fef3c7" : "#f1f5f9", color: x.conversion >= 10 ? "#047857" : x.conversion > 0 ? "#b45309" : "#64748b" }} /></TableCell>
                      <TableCell align="right">{x.avgScore}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </SectionCard>
      </Box>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <SectionCard
            title="Team leaderboard"
            padded={false}
            action={data && <ExportButton onClick={() => downloadCsv("team.csv", ["Owner", "Leads", "Contacted", "Contact rate %", "Open", "Won", "Revenue"], data.owners.map((o: any) => [o.owner, o.leads, o.contacted, o.contactRate, o.open, o.won, o.revenue]))} />}
          >
            {!data ? <Box sx={{ p: 2 }}><Skeleton variant="rounded" height={140} /></Box> : data.owners.length === 0 ? <EmptyState title="No assigned leads in this period" body="Assign owners to leads, or turn on auto-assignment in Settings." /> : (
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead><TableRow><Th>Owner</Th><Th>Leads</Th><Th align="right">Contacted</Th><Th align="right">Open</Th><Th align="right">Won</Th><Th align="right">Revenue</Th></TableRow></TableHead>
                  <TableBody>
                    {data.owners.map((o: any, i: number) => (
                      <TableRow key={o.owner + i}>
                        <TableCell sx={{ fontWeight: 600 }}>{o.owner}</TableCell>
                        <TableCell sx={{ minWidth: 150 }}>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
                            <Box sx={{ flex: 1 }}><Bar value={o.leads} max={ownersMax} color="#2563eb" /></Box>
                            <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 24, textAlign: "right" }}>{o.leads}</Typography>
                          </Box>
                        </TableCell>
                        <TableCell align="right">{o.contacted} <Typography component="span" variant="caption">({pct(o.contactRate)})</Typography></TableCell>
                        <TableCell align="right">{o.open}</TableCell>
                        <TableCell align="right">{o.won}</TableCell>
                        <TableCell align="right">{o.revenue ? fmtMoney(o.revenue) : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <SectionCard title="Speed to lead">
            {!data ? <Skeleton variant="rounded" height={140} /> : !rt?.contacted ? (
              <EmptyState title="No first contacts yet" body="Log a call, email or WhatsApp on new leads to measure how fast your team responds." />
            ) : (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.75 }}>
                <Box>
                  <Typography sx={{ fontSize: "1.9rem", fontWeight: 700, lineHeight: 1 }}>{rt.avgHours < 1 ? `${Math.round(rt.avgHours * 60)} min` : `${rt.avgHours} hrs`}</Typography>
                  <Typography variant="caption">average time from enquiry to first outbound contact · {fmtNumber(rt.contacted)} leads contacted</Typography>
                </Box>
                <Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.4 }}><Typography variant="body2">Within 1 hour</Typography><Typography variant="body2" sx={{ fontWeight: 700 }}>{rt.within1h}%</Typography></Box>
                  <Bar value={rt.within1h} max={100} color="#10b981" />
                </Box>
                <Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.4 }}><Typography variant="body2">Within 24 hours</Typography><Typography variant="body2" sx={{ fontWeight: 700 }}>{rt.within24h}%</Typography></Box>
                  <Bar value={rt.within24h} max={100} color="#2563eb" />
                </Box>
                <Typography variant="caption" sx={{ color: "#64748b" }}>Leads contacted within the first hour convert far better — aim for 80%+.</Typography>
              </Box>
            )}
          </SectionCard>
        </Grid>
      </Grid>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <SectionCard title="Open lead age" action={data && <ExportButton onClick={() => downloadCsv("lead-aging.csv", ["Age", "Open leads"], data.aging.map((a: any) => [a.bucket, a.count]))} />}>
            {!data ? <Skeleton variant="rounded" height={150} /> : <BarList items={data.aging.map((a: any) => ({ label: a.bucket, value: a.count }))} color="#b45309" />}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <SectionCard title="Score distribution" action={data && <ExportButton onClick={() => downloadCsv("score-distribution.csv", ["Score", "Leads"], data.scoreDistribution.map((a: any) => [a.bucket, a.count]))} />}>
            {!data ? <Skeleton variant="rounded" height={150} /> : <BarList items={data.scoreDistribution.map((a: any) => ({ label: a.bucket, value: a.count }))} color="#6d28d9" />}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <SectionCard title="Why leads are lost" action={data && <ExportButton onClick={() => downloadCsv("lost-reasons.csv", ["Reason", "Leads"], data.lostReasons.map((a: any) => [a.reason, a.count]))} />}>
            {!data ? <Skeleton variant="rounded" height={150} /> : <BarList items={data.lostReasons.map((a: any) => ({ label: a.reason, value: a.count }))} color="#b91c1c" />}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6, lg: 3 }}>
          <SectionCard title="Call outcomes" action={data && <ExportButton onClick={() => downloadCsv("call-outcomes.csv", ["Outcome", "Calls"], data.calls.map((a: any) => [a.outcome, a.count]))} />}>
            {!data ? <Skeleton variant="rounded" height={150} /> : <BarList items={data.calls.map((a: any) => ({ label: String(a.outcome).replace(/_/g, " "), value: a.count, hint: callTotal ? `${Math.round((a.count / callTotal) * 100)}%` : undefined })).sort((a: any, b: any) => b.value - a.value)} color="#047857" />}
          </SectionCard>
        </Grid>
      </Grid>

      {/* Marketing channel tables */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <SectionCard
            title="Email campaigns sent"
            padded={false}
            action={data && <ExportButton onClick={() => downloadCsv("campaigns.csv", ["Campaign", "Sent", "Open rate %", "Click rate %", "Unsubscribes", "Sent at"], data.campaigns.map((c: any) => [c.name, c.sent, c.openRate, c.clickRate, c.unsubscribes, c.sentAt]))} />}
          >
            {!data ? <Box sx={{ p: 2 }}><Skeleton variant="rounded" height={120} /></Box> : data.campaigns.length === 0 ? <EmptyState title="No campaigns sent in this period" /> : (
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead><TableRow><Th>Campaign</Th><Th align="right">Sent</Th><Th align="right">Opens</Th><Th align="right">Clicks</Th><Th align="right">Unsubs</Th></TableRow></TableHead>
                  <TableBody>
                    {data.campaigns.map((c: any, i: number) => (
                      <TableRow key={c.name + i}>
                        <TableCell><Typography variant="body2" sx={{ fontWeight: 600 }}>{c.name}</Typography><Typography variant="caption">{fmtDate(c.sentAt)}</Typography></TableCell>
                        <TableCell align="right">{fmtNumber(c.sent)}</TableCell>
                        <TableCell align="right">{pct(c.openRate)}</TableCell>
                        <TableCell align="right">{pct(c.clickRate)}</TableCell>
                        <TableCell align="right">{c.unsubscribes}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <SectionCard
            title="Workflows"
            padded={false}
            action={data && <ExportButton onClick={() => downloadCsv("workflows.csv", ["Workflow", "Active", "Trigger", "Enrolled", "Completed", "Failed"], data.automations.map((a: any) => [a.name, a.active ? "yes" : "no", a.trigger, a.enrolled, a.completed, a.failed]))} />}
          >
            {!data ? <Box sx={{ p: 2 }}><Skeleton variant="rounded" height={120} /></Box> : data.automations.length === 0 ? <EmptyState title="No workflows yet" body="Build one from the Workflows tab." /> : (
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead><TableRow><Th>Workflow</Th><Th align="right">Enrolled</Th><Th align="right">Completed</Th><Th align="right">Failed</Th></TableRow></TableHead>
                  <TableBody>
                    {data.automations.map((a: any, i: number) => (
                      <TableRow key={a.name + i}>
                        <TableCell>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: a.active ? "#10b981" : "#cbd5e1" }} />
                            <Box><Typography variant="body2" sx={{ fontWeight: 600 }}>{a.name}</Typography><Typography variant="caption" sx={{ textTransform: "capitalize" }}>{String(a.trigger || "").replace(/_/g, " ")}{a.active ? "" : " · paused"}</Typography></Box>
                          </Box>
                        </TableCell>
                        <TableCell align="right">{fmtNumber(a.enrolled)}</TableCell>
                        <TableCell align="right">{fmtNumber(a.completed)}</TableCell>
                        <TableCell align="right" sx={{ color: a.failed ? "#b91c1c" : undefined, fontWeight: a.failed ? 700 : 400 }}>{fmtNumber(a.failed)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12 }}>
          <SectionCard
            title="Web forms"
            padded={false}
            action={data && <ExportButton onClick={() => downloadCsv("forms.csv", ["Form", "Status", "Views", "Submissions", "Conversion %"], data.forms.map((f: any) => [f.name, f.status, f.views, f.submissions, f.conversion]))} />}
          >
            {!data ? <Box sx={{ p: 2 }}><Skeleton variant="rounded" height={100} /></Box> : data.forms.length === 0 ? <EmptyState title="No forms yet" body="Create a web form from the Forms tab to start capturing leads." /> : (
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead><TableRow><Th>Form</Th><Th align="right">Views</Th><Th align="right">Submissions</Th><Th align="right">Conversion</Th></TableRow></TableHead>
                  <TableBody>
                    {data.forms.map((f: any, i: number) => (
                      <TableRow key={f.name + i}>
                        <TableCell><Typography variant="body2" sx={{ fontWeight: 600 }}>{f.name}</Typography><Typography variant="caption" sx={{ textTransform: "capitalize" }}>{f.status}</Typography></TableCell>
                        <TableCell align="right">{fmtNumber(f.views)}</TableCell>
                        <TableCell align="right">{fmtNumber(f.submissions)}</TableCell>
                        <TableCell align="right"><Chip size="small" label={pct(f.conversion)} sx={{ bgcolor: f.conversion >= 20 ? "#d1fae5" : "#f1f5f9", color: f.conversion >= 20 ? "#047857" : "#475569" }} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </SectionCard>
        </Grid>
      </Grid>
      <Typography variant="caption" sx={{ display: "block", textAlign: "center", color: "#94a3b8", mt: 3 }}>
        Form views, workflow stats and campaign figures are all-time totals for the items sent or created in the selected period.
      </Typography>
    </PageShell>
  );
}
