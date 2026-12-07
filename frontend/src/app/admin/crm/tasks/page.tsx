"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import LinearProgress from "@mui/material/LinearProgress";
import { crmGetAbortable, isAbort } from "@/lib/crmAbort";
import Link from "next/link";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Badge from "@mui/material/Badge";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Pagination from "@mui/material/Pagination";
import Card from "@mui/material/Card";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import PhoneRoundedIcon from "@mui/icons-material/PhoneRounded";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import { crm, fmtDate, timeAgo } from "@/lib/crm";
import { PageShell, PageHeader, EmptyState, TableSkeleton, ConfirmDialog, useToast, StageChip } from "@/components/admin/crm/common";
import TaskDialog from "@/components/admin/crm/TaskDialog";

const TABS = [
  { key: "overdue", label: "Overdue", query: { due: "overdue" } },
  { key: "today", label: "Today", query: { due: "today", status: "open" } },
  { key: "week", label: "This week", query: { due: "week", status: "open" } },
  { key: "open", label: "All open", query: { status: "open" } },
  { key: "done", label: "Completed", query: { status: "done" } },
];

const PRIORITY: Record<string, { color: string; bg: string }> = {
  high: { color: "#b91c1c", bg: "#fee2e2" },
  medium: { color: "#b45309", bg: "#fef3c7" },
  low: { color: "#475569", bg: "#f1f5f9" },
};

const TYPE_ICON: Record<string, React.ReactNode> = {
  call: <PhoneRoundedIcon sx={{ fontSize: 15 }} />,
  email: <EmailOutlinedIcon sx={{ fontSize: 15 }} />,
  whatsapp: <WhatsAppIcon sx={{ fontSize: 15 }} />,
  meeting: <EventRoundedIcon sx={{ fontSize: 15 }} />,
  follow_up: <TaskAltRoundedIcon sx={{ fontSize: 15 }} />,
  other: <TaskAltRoundedIcon sx={{ fontSize: 15 }} />,
};

export default function TasksPage() {
  const toast = useToast();
  const [tab, setTab] = useState("today");
  const [mine, setMine] = useState("me");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [tasks, setTasks] = useState<any[]>([]);
  const [counts, setCounts] = useState({ overdue: 0, today: 0, open: 0 });
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<{ open: boolean; task?: any }>({ open: false });
  const [deleting, setDeleting] = useState<any>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;
    setLoading(true);
    try {
      const q = TABS.find((t) => t.key === tab)!.query;
      const r = await crmGetAbortable("/tasks", { ...q, assignedTo: mine, type, page, limit: 30 }, ctl.signal);
      setTasks(r.data.tasks);
      setCounts(r.data.counts);
      setPages(r.pages || 1);
      setTotal(r.total || 0);
      setLoading(false);
    } catch (e: any) {
      if (isAbort(e)) return;
      toast(e.message, "error");
      setLoading(false);
    }
  }, [tab, mine, type, page, toast]);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  const toggle = async (t: any) => {
    const status = t.status === "done" ? "open" : "done";
    setTasks((cur) => cur.map((x) => (x._id === t._id ? { ...x, status } : x)));
    try {
      await crm.patch(`/tasks/${t._id}`, { status });
      toast(status === "done" ? "Task completed" : "Task reopened");
      load();
    } catch (e: any) {
      toast(e.message, "error");
      load();
    }
  };

  const snooze = async (t: any, days: number) => {
    const d = new Date(Math.max(Date.now(), new Date(t.dueAt).getTime()) + days * 86400000);
    try {
      await crm.patch(`/tasks/${t._id}`, { dueAt: d.toISOString() });
      toast(`Rescheduled to ${fmtDate(d)}`);
      load();
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await crm.del(`/tasks/${deleting._id}`);
      toast("Task deleted");
      setDeleting(null);
      load();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusyDelete(false);
    }
  };

  const tabCount = (k: string) => (k === "overdue" ? counts.overdue : k === "today" ? counts.today : k === "open" ? counts.open : 0);

  return (
    <PageShell>
      <PageHeader
        title="Tasks"
        subtitle={`${counts.open} open · ${counts.overdue} overdue · ${counts.today} due today`}
        actions={
          <Button variant="contained" size="small" startIcon={<AddRoundedIcon />} onClick={() => setDialog({ open: true })}>
            New task
          </Button>
        }
      />

      <Card>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, borderBottom: "1px solid #f1f5f9", pr: 1.5 }}>
          <Tabs
            value={tab}
            onChange={(_, v) => (setTab(v), setPage(1))}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ minHeight: 44, "& .MuiTab-root": { minHeight: 44, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}
          >
            {TABS.map((t) => (
              <Tab
                key={t.key}
                value={t.key}
                label={
                  tabCount(t.key) > 0 ? (
                    <Badge badgeContent={tabCount(t.key)} color={t.key === "overdue" ? "error" : "default"} sx={{ "& .MuiBadge-badge": { right: -14, top: 8, fontSize: "0.65rem", minWidth: 16, height: 16 } }}>
                      <span style={{ paddingRight: 10 }}>{t.label}</span>
                    </Badge>
                  ) : (
                    t.label
                  )
                }
              />
            ))}
          </Tabs>
          <Box sx={{ display: "flex", gap: 1, py: 0.75 }}>
            <TextField select size="small" value={mine} onChange={(e) => (setMine(e.target.value), setPage(1))} sx={{ minWidth: 120 }}>
              <MenuItem value="me">My tasks</MenuItem>
              <MenuItem value="all">Everyone</MenuItem>
            </TextField>
            <TextField select size="small" value={type} onChange={(e) => (setType(e.target.value), setPage(1))} sx={{ minWidth: 120 }}>
              <MenuItem value="">All types</MenuItem>
              {["call", "email", "whatsapp", "meeting", "follow_up", "other"].map((t) => (
                <MenuItem key={t} value={t}>
                  {t.replace("_", " ")}
                </MenuItem>
              ))}
            </TextField>
          </Box>
        </Box>

        {loading && tasks.length > 0 && <LinearProgress sx={{ height: 2 }} />}
        {loading && tasks.length === 0 ? (
          <TableSkeleton rows={6} cols={4} />
        ) : tasks.length === 0 ? (
          <EmptyState
            title={tab === "done" ? "Nothing completed yet" : "You're all caught up"}
            body="Tasks are created by you, by call outcomes and by automations."
            action={
              <Button variant="outlined" size="small" onClick={() => setDialog({ open: true })}>
                Create a task
              </Button>
            }
          />
        ) : (
          tasks.map((t) => {
            const done = t.status === "done";
            const overdue = !done && new Date(t.dueAt) < new Date(new Date().setHours(0, 0, 0, 0));
            const p = PRIORITY[t.priority] || PRIORITY.medium;
            return (
              <Box key={t._id} sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1.25, borderBottom: "1px solid #f1f5f9", "&:hover": { bgcolor: "#f8fafc" }, opacity: done ? 0.65 : 1 }}>
                <Checkbox size="small" checked={done} onChange={() => toggle(t)} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: "#0f172a", textDecoration: done ? "line-through" : "none" }}>
                    {t.title}
                  </Typography>
                  <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap", mt: 0.25 }}>
                    {t.lead && (
                      <Link href={`/admin/crm/leads/${t.lead._id}`} style={{ textDecoration: "none" }}>
                        <Typography variant="caption" sx={{ color: "#0369a1", fontWeight: 600, "&:hover": { textDecoration: "underline" } }}>
                          {t.lead.name}
                        </Typography>
                      </Link>
                    )}
                    {t.lead?.stage && <StageChip stage={t.lead.stage} />}
                    {t.assignedTo?.name && (
                      <Typography variant="caption" sx={{ color: "#64748b" }}>
                        {t.assignedTo.name}
                      </Typography>
                    )}
                    {t.origin === "automation" && <Chip size="small" label="Automation" variant="outlined" sx={{ height: 18, fontSize: "0.65rem" }} />}
                  </Box>
                </Box>
                <Chip size="small" icon={TYPE_ICON[t.type] as any} label={String(t.type).replace("_", " ")} variant="outlined" sx={{ display: { xs: "none", sm: "inline-flex" }, textTransform: "capitalize" }} />
                <Chip size="small" label={t.priority} sx={{ bgcolor: p.bg, color: p.color, textTransform: "capitalize", display: { xs: "none", sm: "inline-flex" } }} />
                <Box sx={{ minWidth: 92, textAlign: "right" }}>
                  <Typography variant="caption" sx={{ display: "block", fontWeight: 600, color: overdue ? "#b91c1c" : "#334155" }}>
                    {fmtDate(t.dueAt, true)}
                  </Typography>
                  <Typography variant="caption" sx={{ color: overdue ? "#b91c1c" : "#94a3b8" }}>
                    {done ? `Done ${timeAgo(t.completedAt)}` : timeAgo(t.dueAt)}
                  </Typography>
                </Box>
                <Box sx={{ display: "flex" }}>
                  {!done && (
                    <Tooltip title="Snooze 1 day">
                      <IconButton size="small" onClick={() => snooze(t, 1)}>
                        <EventRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Edit">
                    <IconButton size="small" onClick={() => setDialog({ open: true, task: t })}>
                      <EditRoundedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete">
                    <IconButton size="small" onClick={() => setDeleting(t)}>
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
            );
          })
        )}
        {pages > 1 && (
          <Box sx={{ p: 1.5, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Typography variant="caption" sx={{ color: "#64748b" }}>
              {total} tasks
            </Typography>
            <Pagination size="small" count={pages} page={page} onChange={(_, p) => setPage(p)} />
          </Box>
        )}
      </Card>

      <TaskDialog
        open={dialog.open}
        task={dialog.task}
        leadId={dialog.task?.lead?._id}
        leadName={dialog.task?.lead?.name}
        onClose={() => setDialog({ open: false })}
        onSaved={() => {
          setDialog({ open: false });
          load();
        }}
      />
      <ConfirmDialog open={!!deleting} title="Delete this task?" body={deleting?.title} confirmLabel="Delete" danger loading={busyDelete} onConfirm={remove} onClose={() => setDeleting(null)} />
    </PageShell>
  );
}
