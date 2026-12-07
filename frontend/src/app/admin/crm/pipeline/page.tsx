"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import LinearProgress from "@mui/material/LinearProgress";
import { crmGetAbortable, isAbort } from "@/lib/crmAbort";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Avatar from "@mui/material/Avatar";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import AlarmRoundedIcon from "@mui/icons-material/AlarmRounded";
import { crm, Lead, STAGES, STAGE_META, SOURCE_LABELS, Stage, fmtMoney, timeAgo, initials } from "@/lib/crm";
import { PageShell, PageHeader, ScoreBadge, useToast } from "@/components/admin/crm/common";
import LeadFormDialog from "@/components/admin/crm/LeadFormDialog";
import LostReasonDialog from "@/components/admin/crm/LostReasonDialog";
import { useCrmMeta } from "@/components/admin/crm/useCrmMeta";

interface Column {
  stage: Stage;
  count: number;
  value: number;
  probability: number;
  leads: Lead[];
}

const KanbanCard = React.memo(function KanbanCard({ lead: l, dragging, onDragStart, onDragEnd, onOpen }: { lead: Lead; dragging: boolean; onDragStart: (id: string) => void; onDragEnd: () => void; onOpen: (id: string) => void }) {
  const due = l.nextFollowUpAt && new Date(l.nextFollowUpAt) <= new Date();
  return (
    <Box
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", l._id);
        onDragStart(l._id);
      }}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(l._id)}
      sx={{ bgcolor: "#fff", border: "1px solid #e2e8f0", borderRadius: "6px", p: 1.25, cursor: "grab", opacity: dragging ? 0.4 : 1, "&:hover": { borderColor: "#94a3b8", boxShadow: "0 1px 3px rgba(15,23,42,.08)" }, "&:active": { cursor: "grabbing" } }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, mb: 0.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }} noWrap>
          {l.name}
        </Typography>
        <ScoreBadge score={l.score} />
      </Box>
      <Typography variant="caption" noWrap sx={{ display: "block" }}>
        {l.destinationInterest || SOURCE_LABELS[l.source] || l.source}
      </Typography>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mt: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
          {l.owner ? (
            <Tooltip title={l.owner.name}>
              <Avatar sx={{ width: 20, height: 20, fontSize: "0.6rem", bgcolor: "#0f172a" }}>{initials(l.owner.name)}</Avatar>
            </Tooltip>
          ) : (
            <Avatar sx={{ width: 20, height: 20, fontSize: "0.6rem", bgcolor: "#e2e8f0", color: "#64748b" }}>?</Avatar>
          )}
          {l.dealValue ? (
            <Typography variant="caption" sx={{ fontWeight: 700, color: "#0f172a" }}>
              {fmtMoney(l.dealValue)}
            </Typography>
          ) : null}
        </Box>
        {l.nextFollowUpAt ? (
          <Tooltip title={`Follow-up ${timeAgo(l.nextFollowUpAt)}`}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.3, color: due ? "#b91c1c" : "#64748b" }}>
              <AlarmRoundedIcon sx={{ fontSize: 13 }} />
              <Typography variant="caption" sx={{ color: "inherit", fontWeight: due ? 700 : 400 }}>
                {timeAgo(l.nextFollowUpAt)}
              </Typography>
            </Box>
          </Tooltip>
        ) : (
          <Typography variant="caption" sx={{ color: "#94a3b8" }}>
            {timeAgo(l.lastActivityAt || l.createdAt)}
          </Typography>
        )}
      </Box>
    </Box>
  );
});

export default function PipelinePage() {
  const router = useRouter();
  const toast = useToast();
  const { meta } = useCrmMeta();
  const [columns, setColumns] = useState<Column[]>([]);
  const [loading, setLoading] = useState(true);
  const [owner, setOwner] = useState("");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<Stage | null>(null);
  const [addStage, setAddStage] = useState<Stage | null>(null);
  const [lostPending, setLostPending] = useState<{ lead: Lead; from: Stage } | null>(null);
  const dragMoved = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const abortRef = useRef<AbortController | null>(null);
  const load = useCallback(
    async (silent = false) => {
      abortRef.current?.abort();
      const ctl = new AbortController();
      abortRef.current = ctl;
      if (!silent) setLoading(true);
      try {
        const res = await crmGetAbortable("/leads/board", { owner: owner || undefined, source: source || undefined, search: debounced || undefined }, ctl.signal);
        setColumns(res.data.columns);
        setLoading(false);
      } catch (e: any) {
        if (isAbort(e)) return;
        toast(e.message, "error");
        setLoading(false);
      }
    },
    [owner, source, debounced, toast],
  );

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  const startDrag = useCallback((id: string) => {
    dragMoved.current = false;
    setDragId(id);
  }, []);
  const endDrag = useCallback(() => {
    dragMoved.current = true;
    setDragId(null);
    setOverStage(null);
    setTimeout(() => (dragMoved.current = false), 50);
  }, []);
  const openCard = useCallback(
    (id: string) => {
      if (!dragMoved.current) router.push(`/admin/crm/leads/${id}`);
    },
    [router],
  );

  const findLead = (id: string) => {
    for (const c of columns) {
      const l = c.leads.find((x) => x._id === id);
      if (l) return { lead: l, from: c.stage };
    }
    return null;
  };

  const moveLocal = (lead: Lead, from: Stage, to: Stage) =>
    setColumns((cols) =>
      cols.map((c) => {
        if (c.stage === from) return { ...c, count: c.count - 1, value: c.value - (lead.dealValue || 0), leads: c.leads.filter((l) => l._id !== lead._id) };
        if (c.stage === to) return { ...c, count: c.count + 1, value: c.value + (lead.dealValue || 0), leads: [{ ...lead, stage: to }, ...c.leads] };
        return c;
      }),
    );

  const commitMove = async (lead: Lead, from: Stage, to: Stage, reason?: string) => {
    moveLocal(lead, from, to);
    try {
      await crm.patch(`/leads/${lead._id}/stage`, { stage: to, reason });
      toast(`${lead.name} moved to ${STAGE_META[to].label}`);
      load(true);
    } catch (e: any) {
      moveLocal({ ...lead, stage: to }, to, from); // rollback
      toast(e.message, "error");
    }
  };

  const onDrop = (to: Stage) => {
    const id = dragId;
    setDragId(null);
    setOverStage(null);
    if (!id) return;
    const found = findLead(id);
    if (!found || found.from === to) return;
    if (to === "lost") setLostPending({ lead: found.lead, from: found.from });
    else commitMove(found.lead, found.from, to);
  };

  return (
    <PageShell>
      <PageHeader
        title="Pipeline"
        subtitle="Drag leads between stages to update them."
        actions={
          <>
            <TextField
              size="small"
              placeholder="Search leads"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              sx={{ width: 190 }}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" sx={{ color: "#94a3b8" }} /></InputAdornment> } }}
            />
            <TextField select size="small" value={owner} onChange={(e) => setOwner(e.target.value)} sx={{ minWidth: 140 }} slotProps={{ select: { displayEmpty: true } }}>
              <MenuItem value="">All owners</MenuItem>
              <MenuItem value="unassigned">Unassigned</MenuItem>
              {meta.team.map((m) => (
                <MenuItem key={m._id} value={m._id}>
                  {m.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField select size="small" value={source} onChange={(e) => setSource(e.target.value)} sx={{ minWidth: 150 }} slotProps={{ select: { displayEmpty: true } }}>
              <MenuItem value="">All sources</MenuItem>
              {Object.entries(SOURCE_LABELS).map(([k, l]) => (
                <MenuItem key={k} value={k}>
                  {l}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="contained" size="small" startIcon={<AddRoundedIcon />} onClick={() => setAddStage("new")}>
              Add lead
            </Button>
          </>
        }
      />

      {loading && columns.length > 0 && <LinearProgress sx={{ height: 2, mb: 1 }} />}
      <Box sx={{ display: "flex", gap: 1.5, overflowX: "auto", pb: 2, alignItems: "flex-start", minHeight: "calc(100vh - 260px)" }}>
        {loading && columns.length === 0
          ? STAGES.map((s) => <Skeleton key={s} variant="rounded" width={290} height={420} sx={{ flexShrink: 0 }} />)
          : columns.map((col) => {
              const m = STAGE_META[col.stage];
              const isOver = overStage === col.stage && dragId;
              return (
                <Box
                  key={col.stage}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (overStage !== col.stage) setOverStage(col.stage);
                  }}
                  onDragLeave={(e) => {
                    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOverStage(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    onDrop(col.stage);
                  }}
                  sx={{ width: 290, flexShrink: 0, bgcolor: isOver ? "#eef2f7" : "#f1f5f9", borderRadius: "8px", border: "1px solid", borderColor: isOver ? "#94a3b8" : "#e2e8f0", transition: "background .12s", display: "flex", flexDirection: "column", maxHeight: "calc(100vh - 230px)" }}
                >
                  <Box sx={{ p: 1.5, pb: 1 }}>
                    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: m.color }} />
                        <Typography variant="subtitle2">{m.label}</Typography>
                        <Typography variant="caption" sx={{ bgcolor: "#fff", px: 0.9, borderRadius: "10px", fontWeight: 700 }}>
                          {col.count}
                        </Typography>
                      </Box>
                      <Tooltip title={`Add lead to ${m.label}`}>
                        <IconButton size="small" onClick={() => setAddStage(col.stage)} sx={{ p: 0.25 }}>
                          <AddRoundedIcon sx={{ fontSize: 17 }} />
                        </IconButton>
                      </Tooltip>
                    </Box>
                    <Typography variant="caption">
                      {fmtMoney(col.value)} · {col.probability}% likely
                    </Typography>
                  </Box>
                  <Box sx={{ px: 1, pb: 1, overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 1 }}>
                    {col.leads.map((l) => (
                      <KanbanCard key={l._id} lead={l} dragging={dragId === l._id} onDragStart={startDrag} onDragEnd={endDrag} onOpen={openCard} />
                    ))}
                    {col.leads.length === 0 && (
                      <Box sx={{ border: "1px dashed #cbd5e1", borderRadius: "6px", py: 3, textAlign: "center" }}>
                        <Typography variant="caption">Drop leads here</Typography>
                      </Box>
                    )}
                    {col.count > col.leads.length && (
                      <Button size="small" onClick={() => router.push(`/admin/crm/leads?stage=${col.stage}`)}>
                        View all {col.count}
                      </Button>
                    )}
                  </Box>
                </Box>
              );
            })}
      </Box>

      <LeadFormDialog open={!!addStage} defaultStage={addStage || undefined} onClose={() => setAddStage(null)} onCreated={() => load(true)} />
      <LostReasonDialog
        open={!!lostPending}
        leadName={lostPending?.lead.name}
        onClose={() => setLostPending(null)}
        onConfirm={(reason) => {
          if (lostPending) commitMove(lostPending.lead, lostPending.from, "lost", reason);
          setLostPending(null);
        }}
      />
    </PageShell>
  );
}
