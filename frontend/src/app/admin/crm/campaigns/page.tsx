"use client";

import React, { useCallback, useEffect, useState } from "react";
import { tabVisible } from "@/lib/crmAbort";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import DraftsRoundedIcon from "@mui/icons-material/DraftsRounded";
import AdsClickRoundedIcon from "@mui/icons-material/AdsClickRounded";
import CampaignRoundedIcon from "@mui/icons-material/CampaignRounded";
import { crm, fmtDate, fmtNumber } from "@/lib/crm";
import { PageShell, PageHeader, StatCard, EmptyState, TableSkeleton, ConfirmDialog, useToast } from "@/components/admin/crm/common";
import CampaignStatus, { audienceLabel } from "@/components/admin/crm/CampaignStatus";

const FILTERS = ["all", "draft", "scheduled", "sending", "sent", "failed"];

export default function CampaignsPage() {
  const router = useRouter();
  const toast = useToast();
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [totals, setTotals] = useState({ sent: 0, opened: 0, clicked: 0, campaigns: 0 });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [deleting, setDeleting] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await crm.get("/campaigns");
      setCampaigns(r.data.campaigns);
      setTotals(r.data.totals);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  // refresh while something is sending
  useEffect(() => {
    if (!campaigns.some((c) => c.status === "sending")) return;
    const t = setInterval(() => {
      if (tabVisible()) load(); // pause polling while the tab is in the background
    }, 5000);
    return () => clearInterval(t);
  }, [campaigns, load]);

  const duplicate = async (c: any) => {
    try {
      const r = await crm.post(`/campaigns/${c._id}/duplicate`);
      toast("Campaign duplicated");
      router.push(`/admin/crm/campaigns/${r.data.campaign._id}`);
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await crm.del(`/campaigns/${deleting._id}`);
      toast("Campaign deleted");
      setDeleting(null);
      load();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const visible = campaigns.filter((c) => filter === "all" || c.status === filter);
  const openRate = totals.sent ? Math.round((totals.opened / totals.sent) * 1000) / 10 : 0;
  const clickRate = totals.sent ? Math.round((totals.clicked / totals.sent) * 1000) / 10 : 0;

  return (
    <PageShell>
      <PageHeader
        title="Campaigns"
        subtitle="Email your leads and track opens, clicks and unsubscribes."
        actions={
          <Button variant="contained" size="small" startIcon={<AddRoundedIcon />} onClick={() => router.push("/admin/crm/campaigns/new")}>
            New campaign
          </Button>
        }
      />
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Campaigns" value={fmtNumber(totals.campaigns)} icon={<CampaignRoundedIcon />} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Emails sent" value={fmtNumber(totals.sent)} icon={<SendRoundedIcon />} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Avg open rate" value={`${openRate}%`} icon={<DraftsRoundedIcon />} hint={`${fmtNumber(totals.opened)} opens`} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Avg click rate" value={`${clickRate}%`} icon={<AdsClickRoundedIcon />} hint={`${fmtNumber(totals.clicked)} clicks`} />
        </Grid>
      </Grid>

      <Box sx={{ bgcolor: "#fff", border: "1px solid #e2e8f0", borderRadius: "6px", overflow: "hidden" }}>
        <Tabs value={filter} onChange={(_, v) => setFilter(v)} variant="scrollable" scrollButtons="auto" sx={{ minHeight: 42, borderBottom: "1px solid #f1f5f9", "& .MuiTab-root": { minHeight: 42, textTransform: "capitalize", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}>
          {FILTERS.map((f) => (
            <Tab key={f} value={f} label={f} />
          ))}
        </Tabs>
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No campaigns here"
            body="Create a campaign to send a newsletter, promotion or announcement to a segment of your leads."
            action={
              <Button variant="contained" size="small" onClick={() => router.push("/admin/crm/campaigns/new")}>
                Create campaign
              </Button>
            }
          />
        ) : (
          <TableContainer sx={{ border: 0, borderRadius: 0 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Campaign</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Audience</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell align="right">Recipients</TableCell>
                  <TableCell align="right">Open</TableCell>
                  <TableCell align="right">Click</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.map((c) => (
                  <TableRow key={c._id} hover sx={{ cursor: "pointer" }} onClick={() => router.push(`/admin/crm/campaigns/${c._id}`)}>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {c.name}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "#64748b" }} noWrap>
                        {c.subject}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <CampaignStatus status={c.status} />
                    </TableCell>
                    <TableCell>{audienceLabel(c.audience)}</TableCell>
                    <TableCell>{c.status === "scheduled" ? fmtDate(c.scheduledAt, true) : c.sentAt ? fmtDate(c.sentAt, true) : fmtDate(c.createdAt)}</TableCell>
                    <TableCell align="right">{c.stats?.recipients ? `${fmtNumber(c.stats.sent)} / ${fmtNumber(c.stats.recipients)}` : "—"}</TableCell>
                    <TableCell align="right">{c.stats?.sent ? `${c.rates.open}%` : "—"}</TableCell>
                    <TableCell align="right">{c.stats?.sent ? `${c.rates.click}%` : "—"}</TableCell>
                    <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                      <Tooltip title="Duplicate">
                        <IconButton size="small" onClick={() => duplicate(c)}>
                          <ContentCopyRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={c.status === "sending" ? "Sending…" : "Delete"}>
                        <span>
                          <IconButton size="small" disabled={c.status === "sending"} onClick={() => setDeleting(c)}>
                            <DeleteOutlineRoundedIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Box>
      <ConfirmDialog open={!!deleting} title="Delete campaign?" body={`"${deleting?.name}" and its delivery report will be removed.`} confirmLabel="Delete" danger loading={busy} onConfirm={remove} onClose={() => setDeleting(null)} />
    </PageShell>
  );
}
