"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import LinearProgress from "@mui/material/LinearProgress";
import { crmGetAbortable, isAbort } from "@/lib/crmAbort";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Pagination from "@mui/material/Pagination";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import PhoneInTalkRoundedIcon from "@mui/icons-material/PhoneInTalkRounded";
import EventRepeatRoundedIcon from "@mui/icons-material/EventRepeatRounded";
import FormatListBulletedRoundedIcon from "@mui/icons-material/FormatListBulletedRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import { crm, Lead, STAGES, STAGE_META, timeAgo } from "@/lib/crm";
import { PageShell, PageHeader, StatCard, SectionCard, EmptyState, ScoreBadge, useToast } from "@/components/admin/crm/common";
import CallQueueCard, { outcomeLabel } from "@/components/admin/crm/CallQueueCard";
import LogCallDialog from "@/components/admin/crm/LogCallDialog";
import { useCrmMeta } from "@/components/admin/crm/AudienceFilters";

const MODES = [
  { value: "all", label: "All" },
  { value: "due", label: "Due now" },
  { value: "fresh", label: "Fresh (never called)" },
  { value: "retry", label: "Retry" },
];

const QueueItem = React.memo(function QueueItem({ lead: l, on, onSelect }: { lead: Lead; on: boolean; onSelect: (l: Lead) => void }) {
  const overdue = l.nextFollowUpAt && new Date(l.nextFollowUpAt) <= new Date();
  return (
    <Box
      data-id={l._id}
      onClick={() => onSelect(l)}
      sx={{ px: 2, py: 1.25, borderBottom: "1px solid #f1f5f9", cursor: "pointer", bgcolor: on ? "#f1f5f9" : "transparent", borderLeft: `3px solid ${on ? "#0f172a" : "transparent"}`, "&:hover": { bgcolor: on ? "#f1f5f9" : "#f8fafc" } }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, color: "#0f172a" }} noWrap>
          {l.name}
        </Typography>
        <ScoreBadge score={l.score} />
      </Box>
      <Typography variant="caption" sx={{ color: "#475569", display: "block" }}>
        {l.phone}
        {l.destinationInterest ? ` · ${l.destinationInterest}` : ""}
      </Typography>
      <Box sx={{ display: "flex", gap: 0.75, alignItems: "center", mt: 0.5, flexWrap: "wrap" }}>
        <Chip size="small" label={STAGE_META[l.stage].label} sx={{ height: 18, fontSize: "0.65rem", bgcolor: STAGE_META[l.stage].bg, color: STAGE_META[l.stage].color }} />
        {!!l.callAttempts && (
          <Typography variant="caption" sx={{ color: "#64748b" }}>
            {l.callAttempts}x · {outcomeLabel(l.lastCallOutcome)}
          </Typography>
        )}
        {l.nextFollowUpAt && (
          <Typography variant="caption" sx={{ color: overdue ? "#b91c1c" : "#0369a1", fontWeight: 600 }}>
            Follow-up {timeAgo(l.nextFollowUpAt)}
          </Typography>
        )}
      </Box>
    </Box>
  );
});

export default function CallCenterPage() {
  const toast = useToast();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const meta = useCrmMeta();

  const [mode, setMode] = useState("all");
  const [stage, setStage] = useState("");
  const [temperature, setTemperature] = useState("");
  const [owner, setOwner] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [today, setToday] = useState<{ total: number; byOutcome: { _id: string; count: number }[] }>({ total: 0, byOutcome: [] });
  const [due, setDue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logOutcome, setLogOutcome] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const abortRef = useRef<AbortController | null>(null);
  const load = useCallback(
    async (keepActive = true) => {
      abortRef.current?.abort();
      const ctl = new AbortController();
      abortRef.current = ctl;
      setLoading(true);
      try {
        const r = await crmGetAbortable("/leads/call-queue", { mode: mode === "all" ? undefined : mode, stage, temperature, owner, search: debounced, page, limit: 30 }, ctl.signal);
        setLeads(r.data.leads);
        setToday(r.data.today || { total: 0, byOutcome: [] });
        setDue(r.data.due || 0);
        setTotal(r.total || 0);
        setPages(r.pages || 1);
        setActiveId((cur) => (keepActive && cur && r.data.leads.some((l: Lead) => l._id === cur) ? cur : r.data.leads[0]?._id || null));
        setLoading(false);
      } catch (e: any) {
        if (isAbort(e)) return;
        toast(e.message, "error");
        setLoading(false);
      }
    },
    [mode, stage, temperature, owner, debounced, page, toast],
  );

  useEffect(() => {
    load(false);
    return () => abortRef.current?.abort();
  }, [load]);

  const idx = leads.findIndex((l) => l._id === activeId);
  const active = idx >= 0 ? leads[idx] : null;

  const go = useCallback(
    (delta: number) => {
      if (!leads.length) return;
      const n = Math.min(leads.length - 1, Math.max(0, (idx < 0 ? 0 : idx) + delta));
      setActiveId(leads[n]._id);
      listRef.current?.querySelector(`[data-id="${leads[n]._id}"]`)?.scrollIntoView({ block: "nearest" });
    },
    [leads, idx],
  );

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable)) return;
      if (logOutcome) return;
      if (e.key === "j" || e.key === "J") go(1);
      if (e.key === "k" || e.key === "K") go(-1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [go, logOutcome]);

  const onLogged = async () => {
    setLogOutcome(null);
    toast("Call logged");
    const nextId = leads[idx + 1]?._id || null;
    await load(true);
    if (nextId) setActiveId(nextId);
    if (isMobile) setMobileOpen(false);
  };

  const select = useCallback(
    (l: Lead) => {
      setActiveId(l._id);
      if (isMobile) setMobileOpen(true);
    },
    [isMobile],
  );

  const outcomeChips = [...today.byOutcome].sort((a, b) => b.count - a.count);

  const queueList = (
    <Box ref={listRef} sx={{ position: "relative", maxHeight: { md: "calc(100vh - 360px)" }, minHeight: { md: 360 }, overflowY: "auto" }}>
      {loading && leads.length > 0 && <LinearProgress sx={{ height: 2, position: "sticky", top: 0, zIndex: 1 }} />}
      {loading && !leads.length ? (
        <Box sx={{ p: 3, textAlign: "center", color: "#94a3b8" }}>Loading queue…</Box>
      ) : leads.length === 0 ? (
        <EmptyState title="Queue is clear" body="No leads with a phone number match these filters. Try another mode or clear the filters." />
      ) : (
        leads.map((l) => <QueueItem key={l._id} lead={l} on={l._id === activeId} onSelect={select} />)
      )}
    </Box>
  );

  return (
    <PageShell>
      <PageHeader
        title="Call center"
        subtitle="Work through leads with a phone number — highest priority first."
        actions={
          <Button variant="outlined" size="small" startIcon={<RefreshRoundedIcon />} onClick={() => load(true)}>
            Refresh
          </Button>
        }
      />

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Calls today" value={today.total} icon={<PhoneInTalkRoundedIcon />} hint="logged by the team" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Follow-ups due" value={due} icon={<EventRepeatRoundedIcon />} hint="callbacks to make now" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="In queue" value={total} icon={<FormatListBulletedRoundedIcon />} hint="matching filters" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard
            label="Today's outcomes"
            icon={<CheckCircleOutlineRoundedIcon />}
            value={
              <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", minHeight: 28 }}>
                {outcomeChips.length === 0 ? (
                  <Typography variant="body2" sx={{ color: "#94a3b8", fontWeight: 400 }}>
                    No calls yet
                  </Typography>
                ) : (
                  outcomeChips.slice(0, 4).map((o) => <Chip key={o._id} size="small" label={`${outcomeLabel(o._id)} ${o.count}`} />)
                )}
              </Box>
            }
          />
        </Grid>
      </Grid>

      <Box sx={{ bgcolor: "#fff", border: "1px solid #e2e8f0", borderRadius: "6px", mb: 2 }}>
        <Tabs
          value={mode}
          onChange={(_, v) => {
            setMode(v);
            setPage(1);
          }}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ minHeight: 42, borderBottom: "1px solid #f1f5f9", "& .MuiTab-root": { minHeight: 42, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}
        >
          {MODES.map((m) => (
            <Tab key={m.value} value={m.value} label={m.label} />
          ))}
        </Tabs>
        <Box sx={{ p: 1.5, display: "flex", gap: 1.25, flexWrap: "wrap" }}>
          <TextField size="small" placeholder="Search name, phone, destination" value={search} onChange={(e) => (setSearch(e.target.value), setPage(1))} sx={{ minWidth: 240, flex: 1 }} />
          <TextField select size="small" label="Stage" value={stage} onChange={(e) => (setStage(e.target.value), setPage(1))} sx={{ minWidth: 140 }}>
            <MenuItem value="">Open stages</MenuItem>
            {STAGES.map((s) => (
              <MenuItem key={s} value={s}>
                {STAGE_META[s].label}
              </MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Temperature" value={temperature} onChange={(e) => (setTemperature(e.target.value), setPage(1))} sx={{ minWidth: 130 }}>
            <MenuItem value="">Any</MenuItem>
            <MenuItem value="hot">Hot</MenuItem>
            <MenuItem value="warm">Warm</MenuItem>
            <MenuItem value="cold">Cold</MenuItem>
          </TextField>
          <TextField select size="small" label="Owner" value={owner} onChange={(e) => (setOwner(e.target.value), setPage(1))} sx={{ minWidth: 150 }}>
            <MenuItem value="">Anyone</MenuItem>
            <MenuItem value="unassigned">Unassigned</MenuItem>
            {meta?.team.map((t) => (
              <MenuItem key={t._id} value={t._id}>
                {t.name}
              </MenuItem>
            ))}
          </TextField>
        </Box>
      </Box>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 5, lg: 4 }}>
          <SectionCard
            title={`Queue (${total})`}
            padded={false}
            action={
              <Typography variant="caption" sx={{ color: "#94a3b8" }}>
                J / K to move
              </Typography>
            }
          >
            {queueList}
            {pages > 1 && (
              <Box sx={{ p: 1.5, display: "flex", justifyContent: "center", borderTop: "1px solid #f1f5f9" }}>
                <Pagination size="small" count={pages} page={page} onChange={(_, p) => setPage(p)} />
              </Box>
            )}
          </SectionCard>
        </Grid>
        {!isMobile && (
          <Grid size={{ md: 7, lg: 8 }}>
            <SectionCard
              title="Call card"
              action={
                active && (
                  <Box sx={{ display: "flex", gap: 0.5 }}>
                    <Button size="small" onClick={() => go(-1)} disabled={idx <= 0}>
                      Prev
                    </Button>
                    <Button size="small" variant="outlined" endIcon={<NavigateNextRoundedIcon />} onClick={() => go(1)} disabled={idx >= leads.length - 1}>
                      Next lead
                    </Button>
                  </Box>
                )
              }
            >
              {active ? <CallQueueCard key={active._id} lead={active} onOutcome={setLogOutcome} /> : <EmptyState title="Select a lead" body="Pick someone from the queue to see their call card." />}
            </SectionCard>
          </Grid>
        )}
      </Grid>

      {isMobile && (
        <Dialog fullScreen open={mobileOpen && !!active} onClose={() => setMobileOpen(false)}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, height: 52, borderBottom: "1px solid #e2e8f0" }}>
            <Typography variant="subtitle2">Call card</Typography>
            <IconButton onClick={() => setMobileOpen(false)} size="small">
              <CloseRoundedIcon />
            </IconButton>
          </Box>
          <Box sx={{ p: 2, overflowY: "auto" }}>{active && <CallQueueCard key={active._id} lead={active} onOutcome={setLogOutcome} />}</Box>
        </Dialog>
      )}

      <LogCallDialog
        open={!!logOutcome}
        lead={active}
        onClose={() => setLogOutcome(null)}
        onLogged={onLogged}
        defaultOutcome={logOutcome || undefined}
      />
    </PageShell>
  );
}
