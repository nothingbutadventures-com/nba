"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Collapse from "@mui/material/Collapse";
import Alert from "@mui/material/Alert";
import Pagination from "@mui/material/Pagination";
import Skeleton from "@mui/material/Skeleton";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import { crm, fmtDate, timeAgo } from "@/lib/crm";
import { EmptyState } from "../common";
import { ExecutionsPanelProps, NODE_CATALOG, WfNodeType, WfRun, WfRunLog } from "./catalog";

const STATUS: Record<string, { label: string; color: string; bg: string }> = {
  active: { label: "Running", color: "#0369a1", bg: "#e0f2fe" },
  completed: { label: "Completed", color: "#047857", bg: "#d1fae5" },
  failed: { label: "Failed", color: "#b91c1c", bg: "#fee2e2" },
  cancelled: { label: "Cancelled", color: "#64748b", bg: "#f1f5f9" },
};

const FILTERS = [
  { key: "", label: "All" },
  { key: "active", label: "Running" },
  { key: "completed", label: "Completed" },
  { key: "failed", label: "Failed" },
];

const HANDLE_LABEL = (h?: string) => {
  if (!h || h === "out") return "";
  if (h === "true") return "Yes";
  if (h === "false") return "No";
  if (h === "default") return "Other";
  if (h.startsWith("case_")) return `Case ${Number(h.slice(5)) + 1}`;
  if (h.startsWith("branch_")) return `Path ${String.fromCharCode(65 + Number(h.slice(7)))}`;
  return h;
};

const duration = (a?: string, b?: string) => {
  if (!a || !b) return "";
  const s = Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 1000);
  if (s < 60) return `${Math.round(s)}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${(s / 3600).toFixed(1)}h`;
  return `${(s / 86400).toFixed(1)}d`;
};

/** Merge the root run's log with fan-out branch logs, ordered by time */
const mergedLog = (run: WfRun): (WfRunLog & { branch?: boolean })[] => {
  const rows: (WfRunLog & { branch?: boolean })[] = (run.log || []).map((l) => ({ ...l }));
  (run.branches || []).forEach((b) => (b.log || []).forEach((l) => rows.push({ ...l, branch: true })));
  return rows.sort((a, b) => new Date(a.at || 0).getTime() - new Date(b.at || 0).getTime());
};

const failure = (run: WfRun) => {
  const all = mergedLog(run);
  return [...all].reverse().find((l) => l.ok === false);
};

function RunRow({ run, open, onToggle }: { run: WfRun; open: boolean; onToggle: () => void }) {
  const st = STATUS[run.status] || STATUS.cancelled;
  const log = useMemo(() => (open ? mergedLog(run) : []), [open, run]);
  const failed = run.status === "failed" ? failure(run) : undefined;
  const hasActiveBranch = (run.branches || []).some((b) => b.status === "active");
  const active = run.status === "active" || hasActiveBranch;
  return (
    <Box sx={{ border: "1px solid", borderColor: open ? "#cbd5e1" : "#e2e8f0", borderRadius: "6px", bgcolor: "#fff", overflow: "hidden" }}>
      <Box component="button" type="button" onClick={onToggle} aria-expanded={open} sx={{ all: "unset", boxSizing: "border-box", cursor: "pointer", width: "100%", display: "flex", alignItems: "center", gap: 1, p: 1.25, "&:hover": { bgcolor: "#f8fafc" }, "&:focus-visible": { outline: "2px solid #0f172a", outlineOffset: -2 } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
            {run.lead ? (
              <Typography component={Link} href={`/admin/crm/leads/${run.lead._id}`} onClick={(e: React.MouseEvent) => e.stopPropagation()} variant="body2" sx={{ fontWeight: 600, color: "#0f172a", textDecoration: "none", "&:hover": { textDecoration: "underline" } }} noWrap>
                {run.lead.name}
              </Typography>
            ) : (
              <Typography variant="body2" sx={{ fontWeight: 600, color: "#94a3b8" }}>Deleted lead</Typography>
            )}
            <Chip size="small" label={st.label} sx={{ bgcolor: st.bg, color: st.color, height: 20, fontSize: "0.68rem" }} />
          </Box>
          <Typography variant="caption" sx={{ color: "#64748b", display: "block" }}>
            Started {timeAgo(run.createdAt)}
            {run.status === "active" && run.nextRunAt && new Date(run.nextRunAt).getTime() > Date.now() + 30000 ? ` · waiting until ${fmtDate(run.nextRunAt, true)}` : ""}
            {run.status !== "active" && run.completedAt ? ` · took ${duration(run.createdAt, run.completedAt) || "<1s"}` : ""}
            {active && run.status !== "active" ? " · branch still running" : ""}
          </Typography>
        </Box>
        <ExpandMoreRoundedIcon sx={{ fontSize: 20, color: "#94a3b8", transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </Box>

      {run.status === "failed" && failed && !open && (
        <Box sx={{ px: 1.25, pb: 1 }}>
          <Alert severity="error" sx={{ py: 0, fontSize: "0.74rem" }}><b>{failed.label || "Step"}:</b> {failed.message}</Alert>
        </Box>
      )}

      <Collapse in={open} unmountOnExit>
        <Box sx={{ borderTop: "1px solid #f1f5f9", p: 1.25, bgcolor: "#f8fafc" }}>
          {failed && <Alert severity="error" sx={{ mb: 1.25, py: 0, fontSize: "0.76rem" }}>Failed at <b>{failed.label || failed.type}</b>: {failed.message}</Alert>}
          {log.length === 0 ? (
            <Typography variant="caption" sx={{ color: "#94a3b8" }}>No steps recorded yet.</Typography>
          ) : (
            <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column" }}>
              {log.map((l, i) => {
                const def = l.type ? NODE_CATALOG[l.type as WfNodeType] : undefined;
                const h = HANDLE_LABEL(l.handle);
                return (
                  <Box component="li" key={i} sx={{ display: "flex", gap: 1, position: "relative", pb: i === log.length - 1 ? 0 : 1.25 }}>
                    {i < log.length - 1 && <Box sx={{ position: "absolute", left: 13, top: 28, bottom: 0, width: "1px", bgcolor: "#e2e8f0" }} />}
                    <Box sx={{ width: 26, height: 26, borderRadius: "6px", bgcolor: def?.bg || "#f1f5f9", color: def?.color || "#64748b", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, "& svg": { fontSize: 15 } }}>{def?.icon}</Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: "#0f172a" }}>{l.label || def?.label || l.type}</Typography>
                        {l.ok === false ? <CancelRoundedIcon sx={{ fontSize: 14, color: "#dc2626" }} aria-label="Failed" /> : <CheckCircleRoundedIcon sx={{ fontSize: 14, color: "#10b981" }} aria-label="Succeeded" />}
                        {h && <Chip size="small" label={h} sx={{ height: 17, fontSize: "0.64rem", bgcolor: "#ede9fe", color: "#6d28d9" }} />}
                        {l.branch && <Chip size="small" label="parallel branch" sx={{ height: 17, fontSize: "0.64rem" }} />}
                        <Typography variant="caption" sx={{ color: "#94a3b8", ml: "auto" }}>{l.at ? fmtDate(l.at, true) : ""}</Typography>
                      </Box>
                      <Typography variant="caption" sx={{ color: l.ok === false ? "#b91c1c" : "#475569", display: "block", wordBreak: "break-word" }}>{l.message}</Typography>
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      </Collapse>
    </Box>
  );
}

export default function WorkflowExecutions({ automationId, onSelectRun, refreshKey }: ExecutionsPanelProps) {
  const [runs, setRuns] = useState<WfRun[]>([]);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [counts, setCounts] = useState<{ completed: number; failed: number; active: number } | null>(null);

  const load = useCallback(
    async (signal?: { cancelled: boolean }) => {
      setLoading(true);
      setError("");
      try {
        const r = await crm.get(`/automations/${automationId}/runs`, { status: status || undefined, page, limit: 15 });
        if (signal?.cancelled) return;
        setRuns(r.data.runs || []);
        setPages(r.pages || 1);
        setTotal(r.total || 0);
      } catch (e: any) {
        if (!signal?.cancelled) setError(e.message || "Couldn't load executions");
      } finally {
        if (!signal?.cancelled) setLoading(false);
      }
    },
    [automationId, status, page]
  );

  useEffect(() => {
    const sig = { cancelled: false };
    load(sig);
    return () => {
      sig.cancelled = true;
    };
  }, [load, refreshKey]);

  // summary counts (cheap: page-size 1 queries per status, only when the filter is "All")
  useEffect(() => {
    let alive = true;
    Promise.all(["completed", "failed", "active"].map((s) => crm.get(`/automations/${automationId}/runs`, { status: s, limit: 1 }).then((r) => r.total || 0)))
      .then(([completed, failed, active]) => alive && setCounts({ completed, failed, active }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [automationId, refreshKey]);

  const toggle = (run: WfRun) => {
    const next = openId === run._id ? null : run._id;
    setOpenId(next);
    onSelectRun?.(next ? run : null);
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", flex: 1 }}>
          {FILTERS.map((f) => (
            <Chip key={f.key} size="small" label={f.label} clickable onClick={() => { setStatus(f.key); setPage(1); setOpenId(null); onSelectRun?.(null); }} variant={status === f.key ? "filled" : "outlined"} sx={{ fontWeight: 600, ...(status === f.key ? { bgcolor: "#0f172a", color: "#fff", "&:hover": { bgcolor: "#1e293b" } } : {}) }} />
          ))}
        </Box>
        <IconButton size="small" onClick={() => load()} aria-label="Refresh executions" disabled={loading}><RefreshRoundedIcon fontSize="small" /></IconButton>
      </Box>

      {counts && (
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 1 }}>
          {[
            { k: "Running", v: counts.active, c: "#0369a1" },
            { k: "Completed", v: counts.completed, c: "#047857" },
            { k: "Failed", v: counts.failed, c: counts.failed ? "#b91c1c" : "#64748b" },
          ].map((s) => (
            <Box key={s.k} sx={{ border: "1px solid #e2e8f0", borderRadius: "6px", p: 1, bgcolor: "#fff" }}>
              <Typography sx={{ fontSize: "1.1rem", fontWeight: 700, color: s.c, lineHeight: 1.1 }}>{s.v}</Typography>
              <Typography variant="caption" sx={{ color: "#64748b" }}>{s.k}</Typography>
            </Box>
          ))}
        </Box>
      )}

      {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => load()}>Retry</Button>}>{error}</Alert>}

      {loading && runs.length === 0 ? (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={58} />)}</Box>
      ) : runs.length === 0 ? (
        <EmptyState title={status ? "No executions with this status" : "No executions yet"} body={status ? "Try another filter." : "When leads enter this workflow, every step they take will be recorded here."} />
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, opacity: loading ? 0.6 : 1, transition: "opacity .15s" }}>
          {runs.map((r) => <RunRow key={r._id} run={r} open={openId === r._id} onToggle={() => toggle(r)} />)}
          {pages > 1 && (
            <Box sx={{ display: "flex", justifyContent: "center", pt: 0.5 }}>
              <Pagination size="small" count={pages} page={page} onChange={(_e, p) => { setPage(p); setOpenId(null); onSelectRun?.(null); }} />
            </Box>
          )}
          <Typography variant="caption" sx={{ color: "#94a3b8", textAlign: "center" }}>{total} execution{total === 1 ? "" : "s"}</Typography>
        </Box>
      )}
    </Box>
  );
}
