"use client";

import React, { useCallback, useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import LinearProgress from "@mui/material/LinearProgress";
import Alert from "@mui/material/Alert";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import Pagination from "@mui/material/Pagination";
import Chip from "@mui/material/Chip";
import Link from "next/link";
import { crm, fmtNumber, fmtDate, timeAgo } from "@/lib/crm";
import { StatCard, SectionCard, EmptyState, TableSkeleton, useToast } from "./common";
import HtmlPreview from "./HtmlPreview";

export default function CampaignReport({ campaign, engagement, onChange }: { campaign: any; engagement: any; onChange: () => void }) {
  const toast = useToast();
  const s = campaign.stats || {};
  const sending = campaign.status === "sending";
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<any[]>([]);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!sending) return;
    const t = setInterval(onChange, 3000);
    return () => clearInterval(t);
  }, [sending, onChange]);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const r = await crm.get(`/campaigns/${campaign._id}/recipients`, { filter: filter === "all" ? undefined : filter, page, limit: 25 });
      setRows(r.data.recipients);
      setPages(r.pages || 1);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [campaign._id, filter, page, toast]);

  useEffect(() => {
    loadRows();
  }, [loadRows, campaign.status]);

  const done = (s.sent || 0) + (s.failed || 0);
  const pct = s.recipients ? Math.round((done / s.recipients) * 100) : 0;

  return (
    <Box>
      {sending && (
        <Alert severity="info" sx={{ mb: 2 }} icon={false}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }}>
            Sending… {fmtNumber(done)} of {fmtNumber(s.recipients)} ({pct}%)
          </Typography>
          <LinearProgress variant="determinate" value={pct} sx={{ height: 6, borderRadius: 3 }} />
        </Alert>
      )}
      {campaign.status === "failed" && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {campaign.lastError || "This campaign failed to send."}
        </Alert>
      )}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, md: 2.4 }}>
          <StatCard label="Recipients" value={fmtNumber(s.recipients)} />
        </Grid>
        <Grid size={{ xs: 6, md: 2.4 }}>
          <StatCard label="Delivered" value={fmtNumber(s.sent)} hint={s.failed ? `${fmtNumber(s.failed)} failed` : undefined} />
        </Grid>
        <Grid size={{ xs: 6, md: 2.4 }}>
          <StatCard label="Open rate" value={`${campaign.rates?.open ?? 0}%`} hint={`${fmtNumber(s.opened)} opened`} />
        </Grid>
        <Grid size={{ xs: 6, md: 2.4 }}>
          <StatCard label="Click rate" value={`${campaign.rates?.click ?? 0}%`} hint={`${fmtNumber(s.clicked)} clicked`} />
        </Grid>
        <Grid size={{ xs: 12, md: 2.4 }}>
          <StatCard label="Unsubscribed" value={fmtNumber(s.unsubscribed)} hint={`${campaign.rates?.unsubscribe ?? 0}%`} />
        </Grid>
      </Grid>
      {engagement && (engagement.opens || engagement.clicks) ? (
        <Typography variant="caption" sx={{ color: "#64748b", display: "block", mb: 2 }}>
          {fmtNumber(engagement.opens)} total opens and {fmtNumber(engagement.clicks)} total clicks. Opens are measured with a tracking pixel and may be under-counted by clients that block images.
        </Typography>
      ) : null}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <SectionCard
            title="Recipients"
            padded={false}
            action={
              <Typography variant="caption" sx={{ color: "#94a3b8" }}>
                {campaign.sentAt ? `Sent ${fmtDate(campaign.sentAt, true)}` : ""}
              </Typography>
            }
          >
            <Tabs value={filter} onChange={(_, v) => (setFilter(v), setPage(1))} sx={{ minHeight: 40, borderBottom: "1px solid #f1f5f9", "& .MuiTab-root": { minHeight: 40, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}>
              <Tab value="all" label="All" />
              <Tab value="opened" label="Opened" />
              <Tab value="clicked" label="Clicked" />
              <Tab value="failed" label="Failed" />
            </Tabs>
            {loading ? (
              <TableSkeleton rows={5} cols={4} />
            ) : rows.length === 0 ? (
              <EmptyState title="No recipients to show" />
            ) : (
              <TableContainer sx={{ border: 0, borderRadius: 0 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Lead</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Opened</TableCell>
                      <TableCell>Clicked</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r._id}>
                        <TableCell>
                          <Link href={`/admin/crm/leads/${r.lead?._id}`} style={{ textDecoration: "none", color: "#0f172a", fontWeight: 600 }}>
                            {r.lead?.name || r.email}
                          </Link>
                          <Typography variant="caption" sx={{ display: "block", color: "#64748b" }}>
                            {r.email}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip size="small" label={r.unsubscribedAt ? "unsubscribed" : r.status} sx={{ height: 20, bgcolor: r.status === "failed" ? "#fee2e2" : r.status === "sent" ? "#d1fae5" : "#f1f5f9", color: r.status === "failed" ? "#b91c1c" : r.status === "sent" ? "#047857" : "#475569" }} />
                          {r.error && (
                            <Typography variant="caption" sx={{ display: "block", color: "#b91c1c" }}>
                              {r.error}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>{r.openedAt ? `${timeAgo(r.openedAt)} (${r.openCount}x)` : "—"}</TableCell>
                        <TableCell>{r.clickedAt ? `${timeAgo(r.clickedAt)} (${r.clickCount}x)` : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            {pages > 1 && (
              <Box sx={{ p: 1.5, display: "flex", justifyContent: "center" }}>
                <Pagination size="small" count={pages} page={page} onChange={(_, p) => setPage(p)} />
              </Box>
            )}
          </SectionCard>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <SectionCard title="Email as sent">
            <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
              {campaign.subject}
            </Typography>
            <HtmlPreview html={campaign.html || ""} preheader={campaign.preheader} height={520} />
          </SectionCard>
        </Grid>
      </Grid>
    </Box>
  );
}
