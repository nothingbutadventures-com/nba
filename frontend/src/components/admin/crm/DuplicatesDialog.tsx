"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Radio from "@mui/material/Radio";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import Skeleton from "@mui/material/Skeleton";
import IconButton from "@mui/material/IconButton";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import MergeTypeRoundedIcon from "@mui/icons-material/MergeTypeRounded";
import { crm, SOURCE_LABELS, fmtDate, timeAgo } from "@/lib/crm";
import type { Stage } from "@/lib/crm";
import { StageChip, ScoreBadge, EmptyState, useToast } from "./common";

interface DupLead {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  stage: Stage;
  score: number;
  source: string;
  createdAt: string;
  lastActivityAt?: string;
  bookingsCount?: number;
  owner?: { _id: string; name: string } | null;
}
interface Group {
  reason: string;
  leads: DupLead[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  onMerged: () => void;
}

const DISMISS_KEY = "crm.dismissedDuplicates";
const keyOf = (g: Group) => g.leads.map((l) => l._id).sort().join("|");
const readDismissed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DISMISS_KEY) || "[]");
  } catch {
    return [];
  }
};

/** The record most worth keeping: highest score, then most recent activity, then most bookings */
const bestOf = (g: Group) =>
  [...g.leads].sort((a, b) => (b.bookingsCount || 0) - (a.bookingsCount || 0) || b.score - a.score || new Date(b.lastActivityAt || b.createdAt).getTime() - new Date(a.lastActivityAt || a.createdAt).getTime())[0]._id;

export default function DuplicatesDialog({ open, onClose, onMerged }: Props) {
  const toast = useToast();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const [keep, setKeep] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await crm.get("/duplicates");
      const dismissed = new Set(readDismissed());
      const gs: Group[] = (res.data.groups as Group[]).filter((g) => !dismissed.has(keyOf(g)));
      setGroups(gs);
      setKeep(Object.fromEntries(gs.map((g) => [keyOf(g), bestOf(g)])));
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const merge = async (g: Group) => {
    const k = keyOf(g);
    const primaryId = keep[k];
    setBusy(k);
    try {
      await crm.post("/leads/merge", { primaryId, duplicateIds: g.leads.filter((l) => l._id !== primaryId).map((l) => l._id) });
      toast(`Merged ${g.leads.length} records into one`);
      setGroups((gs) => gs.filter((x) => keyOf(x) !== k));
      onMerged();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const dismiss = (g: Group) => {
    const k = keyOf(g);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify([...readDismissed(), k].slice(-500)));
    } catch {}
    setGroups((gs) => gs.filter((x) => keyOf(x) !== k));
  };

  const summary = useMemo(() => `${groups.length} potential duplicate group${groups.length === 1 ? "" : "s"}`, [groups.length]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Box>
          Find duplicates
          {!loading && (
            <Typography variant="caption" sx={{ display: "block", fontWeight: 400 }}>
              {summary} · matched by phone number or identical name
            </Typography>
          )}
        </Box>
        <IconButton size="small" onClick={onClose}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ bgcolor: "#f8fafc" }}>
        <Alert severity="info" icon={<MergeTypeRoundedIcon fontSize="small" />} sx={{ mb: 2, fontSize: "0.8rem" }}>
          Merging keeps the selected record&apos;s details, fills any empty fields from the others, combines their tags and email history, moves all activities, tasks and bookings onto it, and stores the other email addresses as alternates. The extra records are then deleted.
        </Alert>

        {loading && [0, 1].map((i) => <Skeleton key={i} variant="rounded" height={150} sx={{ mb: 1.5 }} />)}

        {!loading && groups.length === 0 && <EmptyState title="No duplicates found" body="Every lead has a unique phone number and name. Nice and tidy." />}

        {!loading &&
          groups.map((g) => {
            const k = keyOf(g);
            return (
              <Box key={k} sx={{ bgcolor: "#fff", border: "1px solid #e2e8f0", borderRadius: "6px", mb: 1.75, overflow: "hidden" }}>
                <Box sx={{ px: 1.75, py: 1, display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", gap: 1, flexWrap: "wrap" }}>
                  <Chip size="small" label={g.reason} sx={{ bgcolor: "#fef3c7", color: "#b45309" }} />
                  <Box sx={{ display: "flex", gap: 1 }}>
                    <Button size="small" onClick={() => dismiss(g)} disabled={busy === k}>
                      Not duplicates
                    </Button>
                    <Button size="small" variant="contained" startIcon={<MergeTypeRoundedIcon />} onClick={() => merge(g)} disabled={busy === k}>
                      {busy === k ? "Merging…" : `Merge ${g.leads.length} into one`}
                    </Button>
                  </Box>
                </Box>
                <Box sx={{ overflowX: "auto" }}>
                  <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${g.leads.length}, minmax(210px, 1fr))` }}>
                    {g.leads.map((l) => {
                      const selected = keep[k] === l._id;
                      return (
                        <Box key={l._id} onClick={() => setKeep((p) => ({ ...p, [k]: l._id }))} sx={{ p: 1.5, cursor: "pointer", borderRight: "1px solid #f1f5f9", bgcolor: selected ? "#f0fdf4" : "transparent", "&:last-child": { borderRight: 0 } }}>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.75 }}>
                            <Radio size="small" checked={selected} sx={{ p: 0.25, color: "#94a3b8", "&.Mui-checked": { color: "#047857" } }} />
                            <Typography variant="caption" sx={{ fontWeight: 700, color: selected ? "#047857" : "#94a3b8", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                              {selected ? "Keep this one" : "Merge into kept"}
                            </Typography>
                          </Box>
                          <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                            {l.name}
                          </Typography>
                          <Row label="Email" value={l.email} />
                          <Row label="Phone" value={l.phone} />
                          <Row label="Source" value={SOURCE_LABELS[l.source] || l.source} />
                          <Row label="Owner" value={l.owner?.name} />
                          <Row label="Bookings" value={l.bookingsCount ? String(l.bookingsCount) : undefined} />
                          <Row label="Created" value={fmtDate(l.createdAt)} />
                          <Row label="Last activity" value={timeAgo(l.lastActivityAt || l.createdAt)} />
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}>
                            <StageChip stage={l.stage} />
                            <ScoreBadge score={l.score} />
                          </Box>
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              </Box>
            );
          })}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button variant="outlined" onClick={load} disabled={loading}>
          Rescan
        </Button>
        <Button variant="contained" onClick={onClose}>
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <Box sx={{ display: "flex", gap: 1, mt: 0.4 }}>
      <Typography variant="caption" sx={{ width: 74, flexShrink: 0, color: "#94a3b8" }}>
        {label}
      </Typography>
      <Typography variant="caption" sx={{ color: value ? "#0f172a" : "#cbd5e1", wordBreak: "break-all" }}>
        {value || "—"}
      </Typography>
    </Box>
  );
}
