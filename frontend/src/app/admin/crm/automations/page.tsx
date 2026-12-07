"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Switch from "@mui/material/Switch";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import { crm, fmtNumber, timeAgo } from "@/lib/crm";
import { PageShell, PageHeader, EmptyState, ConfirmDialog, useToast } from "@/components/admin/crm/common";
import { NODE_CATALOG, TRIGGER_OPTIONS, triggerLabel, WfAutomation } from "@/components/admin/crm/workflow/catalog";

interface Recipe {
  key: string;
  name: string;
  description: string;
  trigger?: { type?: string };
  stepCount: number;
}

const TriggerIcon = ({ size = 18 }: { size?: number }) => <Box sx={{ "& svg": { fontSize: size } }}>{NODE_CATALOG.trigger.icon}</Box>;

function Stat({ label, value, color }: { label: string; value: React.ReactNode; color?: string }) {
  return (
    <Box>
      <Typography sx={{ fontSize: "1rem", fontWeight: 700, color: color || "#0f172a", lineHeight: 1.2 }}>{value}</Typography>
      <Typography sx={{ fontSize: "0.68rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.04em", fontWeight: 600 }}>{label}</Typography>
    </Box>
  );
}

export default function WorkflowsPage() {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState<WfAutomation[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "active" | "paused">("all");
  const [deleting, setDeleting] = useState<WfAutomation | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await crm.get("/automations");
      setItems(r.data.automations);
      setRecipes(r.data.recipes);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (a: WfAutomation) => {
    setBusy(a._id);
    // optimistic — roll back with the server's reason if the workflow isn't valid
    setItems((l) => l.map((x) => (x._id === a._id ? { ...x, isActive: !x.isActive } : x)));
    try {
      const r = await crm.patch(`/automations/${a._id}/toggle`);
      setItems((l) => l.map((x) => (x._id === a._id ? { ...x, ...r.data.automation } : x)));
      toast(r.data.automation.isActive ? `“${a.name}” is live` : `“${a.name}” paused`);
    } catch (e: any) {
      setItems((l) => l.map((x) => (x._id === a._id ? { ...x, isActive: a.isActive } : x)));
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const duplicate = async (a: WfAutomation) => {
    setBusy(a._id);
    try {
      const r = await crm.post(`/automations/${a._id}/duplicate`);
      toast("Workflow duplicated");
      router.push(`/admin/crm/automations/${r.data.automation._id}`);
    } catch (e: any) {
      toast(e.message, "error");
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(deleting._id);
    try {
      await crm.del(`/automations/${deleting._id}`);
      setItems((l) => l.filter((x) => x._id !== deleting._id));
      toast("Workflow deleted");
      setDeleting(null);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const startFromRecipe = async (key: string) => {
    setBusy(key);
    try {
      const r = await crm.post("/automations/from-recipe", { key });
      router.push(`/admin/crm/automations/${r.data.automation._id}`);
    } catch (e: any) {
      toast(e.message, "error");
      setBusy(null);
    }
  };

  const copy = (text: string, what: string) => {
    navigator.clipboard?.writeText(text).then(() => toast(`${what} copied`), () => toast("Couldn't copy", "error"));
  };

  const shown = useMemo(() => items.filter((a) => (filter === "all" ? true : filter === "active" ? a.isActive : !a.isActive)), [items, filter]);
  const activeCount = items.filter((a) => a.isActive).length;
  const totals = items.reduce((s, a) => ({ enrolled: s.enrolled + (a.stats?.enrolled || 0), completed: s.completed + (a.stats?.completed || 0), failed: s.failed + (a.stats?.failed || 0) }), { enrolled: 0, completed: 0, failed: 0 });

  return (
    <PageShell>
      <PageHeader
        title="Workflows"
        subtitle={loading ? "Loading…" : `${items.length} workflow${items.length === 1 ? "" : "s"} · ${activeCount} live · ${fmtNumber(totals.enrolled)} leads processed`}
        actions={
          <Button component={Link} href="/admin/crm/automations/new" variant="contained" startIcon={<AddRoundedIcon />}>
            New workflow
          </Button>
        }
      />

      {/* ───── your workflows ───── */}
      {!loading && items.length > 0 && (
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.5, flexWrap: "wrap", gap: 1 }}>
          <ToggleButtonGroup size="small" exclusive value={filter} onChange={(_, v) => v && setFilter(v)} sx={{ "& .MuiToggleButton-root": { textTransform: "none", fontWeight: 600, px: 1.75, py: 0.4, fontSize: "0.8rem" } }}>
            <ToggleButton value="all">All ({items.length})</ToggleButton>
            <ToggleButton value="active">Live ({activeCount})</ToggleButton>
            <ToggleButton value="paused">Paused ({items.length - activeCount})</ToggleButton>
          </ToggleButtonGroup>
          {totals.failed > 0 && <Chip size="small" label={`${totals.failed} failed run${totals.failed > 1 ? "s" : ""} across workflows`} sx={{ bgcolor: "#fef2f2", color: "#b91c1c" }} />}
        </Box>
      )}

      {loading ? (
        <Grid container spacing={2}>
          {[0, 1, 2].map((i) => (
            <Grid key={i} size={{ xs: 12, md: 6, xl: 4 }}>
              <Card sx={{ p: 2, height: 168 }}>
                <Box sx={{ height: 18, width: "60%", bgcolor: "#f1f5f9", borderRadius: 1, mb: 1.5 }} />
                <Box sx={{ height: 12, width: "90%", bgcolor: "#f1f5f9", borderRadius: 1, mb: 1 }} />
                <Box sx={{ height: 12, width: "70%", bgcolor: "#f1f5f9", borderRadius: 1 }} />
              </Card>
            </Grid>
          ))}
        </Grid>
      ) : items.length === 0 ? (
        <Card sx={{ mb: 3 }}>
          <EmptyState
            title="Automate your marketing"
            body="Build visual workflows that welcome new leads, recover abandoned checkouts, alert your team and call your other tools — start from a ready-made template below or from a blank canvas."
            action={
              <Button component={Link} href="/admin/crm/automations/new" variant="contained" startIcon={<AddRoundedIcon />}>
                Create a workflow
              </Button>
            }
          />
        </Card>
      ) : shown.length === 0 ? (
        <Card sx={{ mb: 3 }}>
          <EmptyState title={`No ${filter} workflows`} body="Switch the filter above to see the rest." />
        </Card>
      ) : (
        <Grid container spacing={2} sx={{ mb: 4 }}>
          {shown.map((a) => (
            <Grid key={a._id} size={{ xs: 12, md: 6, xl: 4 }}>
              <Card sx={{ p: 0, height: "100%", display: "flex", flexDirection: "column", transition: "border-color .15s", "&:hover": { borderColor: "#cbd5e1" } }}>
                <Box component={Link} href={`/admin/crm/automations/${a._id}`} sx={{ p: 2, pb: 1.5, textDecoration: "none", color: "inherit", display: "block", flex: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25 }}>
                    <Box sx={{ width: 34, height: 34, borderRadius: "8px", bgcolor: a.isActive ? "#ecfdf5" : "#f1f5f9", color: a.isActive ? "#047857" : "#64748b", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <AccountTreeRoundedIcon sx={{ fontSize: 19 }} />
                    </Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography noWrap sx={{ fontWeight: 700, color: "#0f172a", fontSize: "0.9rem" }}>
                        {a.name}
                      </Typography>
                      <Typography sx={{ color: "#64748b", fontSize: "0.78rem", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: 33 }}>
                        {a.description || "No description"}
                      </Typography>
                    </Box>
                  </Box>
                  <Box sx={{ display: "flex", gap: 0.75, mt: 1.5, flexWrap: "wrap" }}>
                    <Chip size="small" icon={<Box sx={{ display: "flex", color: "inherit !important", "& svg": { fontSize: 14 } }}>{NODE_CATALOG.trigger.icon}</Box>} label={triggerLabel(a.trigger?.type)} sx={{ bgcolor: "#f1f5f9", color: "#334155" }} />
                    <Chip size="small" label={`${Math.max(0, (a.nodeCount || 1) - 1)} step${(a.nodeCount || 1) - 1 === 1 ? "" : "s"}`} sx={{ bgcolor: "#f8fafc", color: "#64748b", border: "1px solid #e2e8f0" }} />
                    {!!a.activeRuns && <Chip size="small" label={`${a.activeRuns} in progress`} sx={{ bgcolor: "#eff6ff", color: "#1d4ed8" }} />}
                  </Box>
                  <Box sx={{ display: "flex", gap: 3, mt: 2 }}>
                    <Stat label="Entered" value={fmtNumber(a.stats?.enrolled)} />
                    <Stat label="Completed" value={fmtNumber(a.stats?.completed)} color="#047857" />
                    <Stat label="Failed" value={fmtNumber(a.stats?.failed)} color={a.stats?.failed ? "#b91c1c" : undefined} />
                  </Box>
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, px: 1.5, py: 0.75, borderTop: "1px solid #f1f5f9", bgcolor: "#fcfcfd" }}>
                  <Tooltip title={a.isActive ? "Pause workflow" : "Activate workflow"}>
                    <span>
                      <Switch size="small" checked={a.isActive} disabled={busy === a._id} onChange={() => toggle(a)} slotProps={{ input: { "aria-label": `${a.isActive ? "Pause" : "Activate"} ${a.name}` } }} />
                    </span>
                  </Tooltip>
                  <Typography variant="caption" sx={{ color: a.isActive ? "#047857" : "#94a3b8", fontWeight: 600, mr: "auto" }}>
                    {a.isActive ? "Live" : "Paused"}
                    {a.updatedAt ? <Box component="span" sx={{ color: "#94a3b8", fontWeight: 400 }}> · edited {timeAgo(a.updatedAt)}</Box> : null}
                  </Typography>
                  {a.webhookUrl && (
                    <Tooltip title="Copy webhook URL">
                      <IconButton size="small" aria-label="Copy webhook URL" onClick={() => copy(a.webhookUrl!, "Webhook URL")}>
                        <LinkRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Duplicate">
                    <IconButton size="small" aria-label="Duplicate workflow" disabled={busy === a._id} onClick={() => duplicate(a)}>
                      <ContentCopyRoundedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete">
                    <IconButton size="small" aria-label="Delete workflow" onClick={() => setDeleting(a)} sx={{ "&:hover": { color: "#b91c1c" } }}>
                      <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* ───── recipe gallery ───── */}
      {!loading && recipes.length > 0 && (
        <>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
            <AutoAwesomeRoundedIcon sx={{ fontSize: 18, color: "#b45309" }} />
            <Typography variant="subtitle2">Start from a template</Typography>
          </Box>
          <Typography variant="body2" sx={{ color: "#64748b", mb: 1.75 }}>
            Ready-made workflows with branching, waits and emails already wired up. Open one, tweak it, then activate.
          </Typography>
          <Grid container spacing={2}>
            {recipes.map((r) => {
              const t = TRIGGER_OPTIONS.find((o) => o.value === r.trigger?.type);
              return (
                <Grid key={r.key} size={{ xs: 12, sm: 6, lg: 4 }}>
                  <Card sx={{ p: 2, height: "100%", display: "flex", flexDirection: "column", gap: 1 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Box sx={{ width: 28, height: 28, borderRadius: "7px", bgcolor: "#f1f5f9", color: "#0f172a", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <TriggerIcon size={16} />
                      </Box>
                      <Typography sx={{ fontWeight: 700, fontSize: "0.85rem", lineHeight: 1.25 }}>{r.name}</Typography>
                    </Box>
                    <Typography sx={{ color: "#64748b", fontSize: "0.78rem", lineHeight: 1.45, flex: 1 }}>{r.description}</Typography>
                    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mt: 0.5 }}>
                      <Typography variant="caption" sx={{ color: "#94a3b8" }}>
                        {t?.label || triggerLabel(r.trigger?.type)} · {r.stepCount} steps
                      </Typography>
                      <Button size="small" variant="outlined" disabled={busy === r.key} onClick={() => startFromRecipe(r.key)}>
                        {busy === r.key ? "Creating…" : "Use template"}
                      </Button>
                    </Box>
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        </>
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Delete this workflow?"
        body={deleting ? `“${deleting.name}” will be removed and any leads currently moving through it will be stopped. This can't be undone.` : undefined}
        confirmLabel="Delete workflow"
        danger
        loading={!!deleting && busy === deleting._id}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </PageShell>
  );
}
