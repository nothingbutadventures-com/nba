"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Switch from "@mui/material/Switch";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Card from "@mui/material/Card";
import Grid from "@mui/material/Grid";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import CodeRoundedIcon from "@mui/icons-material/CodeRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import FileCopyOutlinedIcon from "@mui/icons-material/FileCopyOutlined";
import { crm, fmtNumber, timeAgo } from "@/lib/crm";
import { PageShell, PageHeader, EmptyState, TableSkeleton, ConfirmDialog, StatCard, useToast } from "@/components/admin/crm/common";
import { AdminForm, FORM_TEMPLATES, FormTemplate, conversion, embedSnippet } from "@/components/forms/formShared";

export default function FormsPage() {
  const toast = useToast();
  const router = useRouter();
  const [forms, setForms] = useState<AdminForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [embed, setEmbed] = useState<AdminForm | null>(null);
  const [deleting, setDeleting] = useState<AdminForm | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await crm.get("/forms");
      setForms(r.data.forms);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const copy = (text: string, msg = "Link copied") => {
    navigator.clipboard?.writeText(text);
    toast(msg);
  };

  const toggle = async (f: AdminForm) => {
    const status = f.status === "active" ? "paused" : "active";
    setForms((p) => p.map((x) => (x._id === f._id ? { ...x, status } : x)));
    try {
      await crm.patch(`/forms/${f._id}`, { status });
      toast(status === "active" ? "Form is live" : "Form paused — visitors will see an “unavailable” message");
    } catch (e: any) {
      setForms((p) => p.map((x) => (x._id === f._id ? { ...x, status: f.status } : x)));
      toast(e.message, "error");
    }
  };

  const duplicate = async (f: AdminForm) => {
    setBusy(f._id);
    try {
      const r = await crm.post("/forms", { name: `${f.name} (copy)`, description: f.description, fields: f.fields, settings: f.settings, status: "paused" });
      toast("Form duplicated (paused until you publish it)");
      router.push(`/admin/crm/forms/${r.data.form._id}`);
    } catch (e: any) {
      toast(e.message, "error");
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(deleting._id);
    try {
      await crm.del(`/forms/${deleting._id}`);
      setForms((p) => p.filter((x) => x._id !== deleting._id));
      toast("Form deleted");
      setDeleting(null);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const fromTemplate = async (t: FormTemplate) => {
    setBusy(t.id);
    try {
      const r = await crm.post("/forms", t.body);
      router.push(`/admin/crm/forms/${r.data.form._id}`);
    } catch (e: any) {
      toast(e.message, "error");
      setBusy(null);
    }
  };

  const totals = forms.reduce((a, f) => ({ views: a.views + (f.stats?.views || 0), subs: a.subs + (f.stats?.submissions || 0), leads: a.leads + (f.leads || 0) }), { views: 0, subs: 0, leads: 0 });

  return (
    <PageShell>
      <PageHeader title="Web forms" subtitle="Capture leads from any page — every submission lands in your CRM with source, tags and tracking" actions={<Button component={Link} href="/admin/crm/forms/new" variant="contained" size="small" startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />}>New form</Button>} />

      {forms.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          <Grid size={{ xs: 6, md: 3 }}><StatCard label="Forms" value={forms.length} hint={`${forms.filter((f) => f.status === "active").length} live`} /></Grid>
          <Grid size={{ xs: 6, md: 3 }}><StatCard label="Views" value={fmtNumber(totals.views)} /></Grid>
          <Grid size={{ xs: 6, md: 3 }}><StatCard label="Submissions" value={fmtNumber(totals.subs)} hint={totals.views ? `${Math.round((totals.subs / totals.views) * 1000) / 10}% conversion` : undefined} /></Grid>
          <Grid size={{ xs: 6, md: 3 }}><StatCard label="Leads generated" value={fmtNumber(totals.leads)} /></Grid>
        </Grid>
      )}

      <Card sx={{ mb: 2 }}>
        {loading ? (
          <TableSkeleton rows={4} cols={5} />
        ) : forms.length === 0 ? (
          <EmptyState title="No forms yet" body="Start from a template below or build your own — you'll get a hosted page and an embed code in seconds." />
        ) : (
          <TableContainer sx={{ border: "none", borderRadius: 0 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Form</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Views</TableCell>
                  <TableCell align="right">Submissions</TableCell>
                  <TableCell align="right">Conversion</TableCell>
                  <TableCell align="right">Leads / won</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {forms.map((f) => (
                  <TableRow key={f._id} hover>
                    <TableCell>
                      <Typography component={Link} href={`/admin/crm/forms/${f._id}`} sx={{ fontWeight: 600, color: "#0f172a", textDecoration: "none", fontSize: "0.85rem", "&:hover": { textDecoration: "underline" } }}>{f.name}</Typography>
                      <Typography variant="caption" sx={{ display: "block", color: "#94a3b8" }}>/f/{f.slug} · {f.fields.length} fields{f.updatedAt ? ` · edited ${timeAgo(f.updatedAt)}` : ""}</Typography>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                        <Switch size="small" checked={f.status === "active"} onChange={() => toggle(f)} slotProps={{ input: { "aria-label": `${f.status === "active" ? "Pause" : "Publish"} ${f.name}` } }} />
                        <Chip size="small" label={f.status === "active" ? "Live" : "Paused"} sx={f.status === "active" ? { bgcolor: "#d1fae5", color: "#047857" } : { bgcolor: "#f1f5f9", color: "#64748b" }} />
                      </Box>
                    </TableCell>
                    <TableCell align="right">{fmtNumber(f.stats?.views)}</TableCell>
                    <TableCell align="right">{fmtNumber(f.stats?.submissions)}</TableCell>
                    <TableCell align="right">{conversion(f)}%</TableCell>
                    <TableCell align="right">{fmtNumber(f.leads)} / {fmtNumber(f.won)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <Tooltip title="Copy public link"><IconButton size="small" onClick={() => copy(f.url || "")}><ContentCopyRoundedIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Embed code"><IconButton size="small" onClick={() => setEmbed(f)}><CodeRoundedIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Open form"><IconButton size="small" component="a" href={f.url} target="_blank" rel="noopener noreferrer"><OpenInNewRoundedIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Edit"><IconButton size="small" component={Link} href={`/admin/crm/forms/${f._id}`}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Duplicate"><span><IconButton size="small" disabled={busy === f._id} onClick={() => duplicate(f)}><FileCopyOutlinedIcon fontSize="small" /></IconButton></span></Tooltip>
                      <Tooltip title="Delete"><IconButton size="small" onClick={() => setDeleting(f)} sx={{ "&:hover": { color: "#ef4444" } }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton></Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <Typography variant="subtitle2" sx={{ mb: 1, color: "#0f172a" }}>Quick-start templates</Typography>
      <Grid container spacing={2}>
        {FORM_TEMPLATES.map((t) => (
          <Grid key={t.id} size={{ xs: 12, sm: 6, lg: 3 }}>
            <Card sx={{ p: 2, height: "100%", display: "flex", flexDirection: "column", gap: 1 }}>
              <Typography sx={{ fontWeight: 700, fontSize: "0.9rem", color: "#0f172a" }}>{t.title}</Typography>
              <Typography variant="body2" sx={{ color: "#64748b", flex: 1 }}>{t.blurb} · {t.body.fields.length} fields</Typography>
              <Button size="small" variant="outlined" disabled={!!busy} onClick={() => fromTemplate(t)}>{busy === t.id ? "Creating…" : "Use template"}</Button>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Dialog open={!!embed} onClose={() => setEmbed(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Share “{embed?.name}”</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {embed && (
            <>
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: "#475569" }}>DIRECT LINK</Typography>
                <Box sx={{ display: "flex", gap: 1, mt: 0.5 }}>
                  <Box sx={{ flex: 1, p: 1, bgcolor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px", fontSize: "0.8rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{embed.url}</Box>
                  <Button size="small" variant="outlined" onClick={() => copy(embed.url || "")}>Copy</Button>
                </Box>
                <Typography variant="caption" sx={{ color: "#64748b" }}>Use in emails, social bios, QR codes and ads.</Typography>
              </Box>
              <Box>
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: "#475569" }}>EMBED ON YOUR WEBSITE</Typography>
                  <Button size="small" onClick={() => copy(embedSnippet(embed.url || ""), "Embed code copied")}>Copy code</Button>
                </Box>
                <Box component="pre" sx={{ m: 0, mt: 0.5, p: 1.5, bgcolor: "#0f172a", color: "#e2e8f0", borderRadius: "6px", fontSize: "0.75rem", whiteSpace: "pre-wrap", wordBreak: "break-all", fontFamily: "ui-monospace, Menlo, monospace" }}>{embedSnippet(embed.url || "")}</Box>
                <Typography variant="caption" sx={{ color: "#64748b" }}>Paste this into any page's HTML where you want the form to appear. No scripts needed. Add <code>?utm_source=…&amp;utm_campaign=…</code> to the URL to track campaigns.</Typography>
              </Box>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}><Button variant="outlined" onClick={() => setEmbed(null)}>Close</Button></DialogActions>
      </Dialog>

      <ConfirmDialog open={!!deleting} danger title={`Delete “${deleting?.name}”?`} confirmLabel="Delete form" loading={busy === deleting?._id}
        body="The public link and any embeds will stop working. Leads already captured are kept." onClose={() => setDeleting(null)} onConfirm={remove} />
    </PageShell>
  );
}
