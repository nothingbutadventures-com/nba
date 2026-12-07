"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Card from "@mui/material/Card";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Skeleton from "@mui/material/Skeleton";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import CampaignRoundedIcon from "@mui/icons-material/CampaignRounded";
import { crm } from "@/lib/crm";
import { PageShell, PageHeader, EmptyState, ConfirmDialog, useToast } from "@/components/admin/crm/common";
import HtmlPreview from "@/components/admin/crm/HtmlPreview";
import TemplateDialog, { categoryLabel } from "@/components/admin/crm/TemplateDialog";

export default function TemplatesPage() {
  const router = useRouter();
  const toast = useToast();
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<{ open: boolean; template?: any }>({ open: false });
  const [deleting, setDeleting] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await crm.get("/templates");
      setTemplates(r.data.templates);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const duplicate = async (t: any) => {
    try {
      await crm.post("/templates", { name: `${t.name} (copy)`, category: t.category, subject: t.subject, html: t.html });
      toast("Template duplicated");
      load();
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await crm.del(`/templates/${deleting._id}`);
      toast("Template deleted");
      setDeleting(null);
      load();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const useInCampaign = async (t: any) => {
    try {
      const r = await crm.post("/campaigns", { name: t.name, subject: t.subject, html: t.html, audience: { type: "all", filters: {} } });
      router.push(`/admin/crm/campaigns/${r.data.campaign._id}`);
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const groups = templates.reduce<Record<string, any[]>>((acc, t) => ((acc[t.category] = acc[t.category] || []).push(t), acc), {});

  return (
    <PageShell>
      <PageHeader
        title="Email templates"
        subtitle="Reusable emails for campaigns, automations and one-to-one outreach."
        actions={
          <Button variant="contained" size="small" startIcon={<AddRoundedIcon />} onClick={() => setDialog({ open: true })}>
            New template
          </Button>
        }
      />
      {loading ? (
        <Grid container spacing={2}>
          {[1, 2, 3].map((i) => (
            <Grid key={i} size={{ xs: 12, sm: 6, lg: 4 }}>
              <Skeleton variant="rounded" height={300} />
            </Grid>
          ))}
        </Grid>
      ) : templates.length === 0 ? (
        <Card>
          <EmptyState title="No templates yet" body="Create your first reusable email." />
        </Card>
      ) : (
        Object.entries(groups).map(([cat, list]) => (
          <Box key={cat} sx={{ mb: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 1.25 }}>
              {categoryLabel(cat)} <Chip size="small" label={list.length} sx={{ ml: 0.5, height: 18 }} />
            </Typography>
            <Grid container spacing={2}>
              {list.map((t) => (
                <Grid key={t._id} size={{ xs: 12, sm: 6, lg: 4 }}>
                  <Card sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
                    <Box sx={{ position: "relative", height: 190, overflow: "hidden", borderBottom: "1px solid #e2e8f0", pointerEvents: "none" }}>
                      <Box sx={{ width: "200%", height: "200%", transform: "scale(0.5)", transformOrigin: "top left" }}>
                        <HtmlPreview html={t.html} height="100%" />
                      </Box>
                    </Box>
                    <Box sx={{ p: 1.5, flex: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {t.name}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "#64748b" }}>
                        {t.subject}
                      </Typography>
                    </Box>
                    <Box sx={{ px: 1, pb: 1, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <Button size="small" startIcon={<CampaignRoundedIcon />} onClick={() => useInCampaign(t)}>
                        Use in campaign
                      </Button>
                      <Box>
                        <Tooltip title="Edit">
                          <IconButton size="small" onClick={() => setDialog({ open: true, template: t })}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Duplicate">
                          <IconButton size="small" onClick={() => duplicate(t)}>
                            <ContentCopyRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete">
                          <IconButton size="small" onClick={() => setDeleting(t)}>
                            <DeleteOutlineRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </Box>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </Box>
        ))
      )}

      <TemplateDialog
        open={dialog.open}
        template={dialog.template}
        onClose={() => setDialog({ open: false })}
        onSaved={() => {
          setDialog({ open: false });
          load();
        }}
      />
      <ConfirmDialog open={!!deleting} title="Delete template?" body={`"${deleting?.name}" will be removed. Campaigns and automations that already used it are not affected.`} confirmLabel="Delete" danger loading={busy} onConfirm={remove} onClose={() => setDeleting(null)} />
    </PageShell>
  );
}
