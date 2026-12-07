"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import Chip from "@mui/material/Chip";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import Collapse from "@mui/material/Collapse";
import Grid from "@mui/material/Grid";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { crm, fmtNumber, SOURCE_LABELS, timeAgo } from "@/lib/crm";
import { PageShell, SectionCard, EmptyState, StatCard, ConfirmDialog, StageChip, useToast } from "@/components/admin/crm/common";
import TagsInput from "@/components/admin/crm/TagsInput";
import { useCrmMeta } from "@/components/admin/crm/useCrmMeta";
import PublicLeadForm, { PublicFormField } from "@/components/forms/PublicLeadForm";
import { AdminForm, FIELD_TYPE_LABEL, MAP_TO_OPTIONS, conversion, embedSnippet } from "@/components/forms/formShared";

type FType = PublicFormField["type"];

const PALETTE: { type: FType; label: string; mapTo: string }[] = [
  { type: "text", label: "Short text", mapTo: "notes" },
  { type: "email", label: "Email", mapTo: "email" },
  { type: "phone", label: "Phone", mapTo: "phone" },
  { type: "textarea", label: "Long text", mapTo: "notes" },
  { type: "number", label: "Number", mapTo: "notes" },
  { type: "date", label: "Date", mapTo: "travelDates" },
  { type: "select", label: "Dropdown", mapTo: "notes" },
  { type: "multiselect", label: "Multi-select", mapTo: "notes" },
  { type: "checkbox", label: "Checkbox", mapTo: "notes" },
];

const slugKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^[^a-z]+/, "").slice(0, 30);
const uniqueKey = (base: string, taken: Set<string>) => {
  const b = slugKey(base) || "field";
  let k = b;
  let i = 2;
  while (taken.has(k)) k = `${b.slice(0, 27)}_${i++}`;
  return k;
};
const move = <T,>(arr: T[], from: number, to: number) => {
  if (to < 0 || to >= arr.length || from === to) return arr;
  const c = [...arr];
  const [x] = c.splice(from, 1);
  c.splice(to, 0, x);
  return c;
};
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

interface Draft {
  name: string;
  description: string;
  status: "active" | "paused";
  slug: string;
  fields: PublicFormField[];
  settings: AdminForm["settings"];
}

const toDraft = (f: AdminForm): Draft => ({
  name: f.name,
  description: f.description || "",
  status: f.status,
  slug: f.slug,
  fields: (f.fields || []).map((x) => ({ key: x.key, label: x.label, type: x.type, required: !!x.required, placeholder: x.placeholder || "", options: x.options || [], mapTo: x.mapTo || "notes" })),
  settings: {
    title: "", subtitle: "", submitLabel: "Send enquiry", successMessage: "", redirectUrl: "", source: "website", tags: [], requireConsent: true, consentText: "", notifyEmails: [], accent: "#254B02",
    ...(f.settings || {}),
    owner: (f.settings?.owner as any) ? String(f.settings.owner) : "",
  },
});

export default function FormBuilderPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const toast = useToast();
  const { meta } = useCrmMeta();

  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<AdminForm | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState<string>("");
  const [recent, setRecent] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState(0);
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [deleteIdx, setDeleteIdx] = useState<number | null>(null);
  const [slugError, setSlugError] = useState("");
  const creating = useRef(false);
  const savedKeys = useMemo(() => new Set((form?.fields || []).map((f) => f.key)), [form]);

  const hydrate = useCallback((f: AdminForm, rec?: any[]) => {
    const d = toDraft(f);
    setForm(f);
    setDraft(d);
    setSaved(JSON.stringify(d));
    if (rec) setRecent(rec);
  }, []);

  // create-on-new
  useEffect(() => {
    if (id !== "new" || creating.current) return;
    creating.current = true;
    crm
      .post("/forms", { name: "Untitled form" })
      .then((r) => router.replace(`/admin/crm/forms/${r.data.form._id}`))
      .catch((e) => {
        toast(e.message, "error");
        router.replace("/admin/crm/forms");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const load = useCallback(async () => {
    if (id === "new") return;
    try {
      const r = await crm.get(`/forms/${id}`);
      hydrate(r.data.form, r.data.recent || []);
    } catch (e: any) {
      toast(e.message, "error");
      router.replace("/admin/crm/forms");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const dirty = !!draft && JSON.stringify(draft) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const patch = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const setSettings = (p: Partial<Draft["settings"]>) => setDraft((d) => (d ? { ...d, settings: { ...d.settings, ...p } } : d));
  const setField = (i: number, p: Partial<PublicFormField>) => setDraft((d) => (d ? { ...d, fields: d.fields.map((f, j) => (j === i ? { ...f, ...p } : f)) } : d));

  const addField = (type: FType, mapTo: string) => {
    if (!draft) return;
    const label = FIELD_TYPE_LABEL[type] || "Field";
    const taken = new Set(draft.fields.map((f) => f.key));
    const nf: PublicFormField = { key: uniqueKey(label, taken), label, type, required: false, placeholder: "", options: ["select", "multiselect"].includes(type) ? ["Option 1", "Option 2"] : [], mapTo };
    patch({ fields: [...draft.fields, nf] });
    setOpenIdx(draft.fields.length);
  };

  const warnings = useMemo(() => {
    if (!draft) return [] as string[];
    const w: string[] = [];
    const maps = draft.fields.map((f) => f.mapTo);
    if (!maps.includes("email") && !maps.includes("phone")) w.push("No field saves to Email or Phone. Submissions need at least one so the lead can be contacted — add an email or phone field.");
    if (!maps.includes("name")) w.push("No field saves to Name — leads will be named after their email address.");
    const dup = maps.filter((m, i) => m && m !== "notes" && maps.indexOf(m) !== i);
    if (dup.length) w.push(`More than one field saves to the same lead field (${Array.from(new Set(dup)).join(", ")}) — only the last answer is kept.`);
    if (draft.fields.length === 0) w.push("This form has no fields yet.");
    return w;
  }, [draft]);

  const save = async () => {
    if (!draft || !form) return;
    if (!draft.name.trim()) return toast("Give your form a name", "error");
    setSaving(true);
    setSlugError("");
    try {
      const body = {
        name: draft.name.trim(),
        description: draft.description,
        status: draft.status,
        slug: draft.slug,
        fields: draft.fields.map((f) => ({ ...f, options: ["select", "multiselect"].includes(f.type) ? (f.options || []).filter(Boolean) : [] })),
        settings: { ...draft.settings, owner: draft.settings.owner || undefined },
      };
      const r = await crm.patch(`/forms/${form._id}`, body);
      hydrate({ ...form, ...r.data.form }, recent);
      toast("Form saved");
    } catch (e: any) {
      if (/URL is already taken/i.test(e.message)) setSlugError(e.message);
      toast(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const previewConfig = useMemo(() => {
    if (!draft) return undefined;
    return {
      name: draft.name,
      slug: draft.slug,
      fields: draft.fields.map((f) => ({ ...f, options: (f.options || []).filter(Boolean) })),
      settings: { title: draft.settings.title || draft.name, subtitle: draft.settings.subtitle, submitLabel: draft.settings.submitLabel, successMessage: draft.settings.successMessage, redirectUrl: draft.settings.redirectUrl, requireConsent: draft.settings.requireConsent, consentText: draft.settings.consentText, accent: draft.settings.accent },
    };
  }, [draft]);

  const publicUrl = form?.url || (typeof window !== "undefined" && draft ? `${window.location.origin}/f/${draft.slug}` : "");
  const copy = (t: string, m = "Copied") => {
    navigator.clipboard?.writeText(t);
    toast(m);
  };

  if (loading || !draft || !form) {
    return (
      <PageShell>
        <Skeleton variant="rounded" height={48} sx={{ mb: 2 }} />
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 6 }}><Skeleton variant="rounded" height={460} /></Grid>
          <Grid size={{ xs: 12, lg: 6 }}><Skeleton variant="rounded" height={460} /></Grid>
        </Grid>
      </PageShell>
    );
  }

  const customOptions = meta.customFields || [];
  const mapOptions = [...MAP_TO_OPTIONS, ...customOptions.map((c) => ({ value: `custom:${c.key}`, label: `${c.label} (custom field)` }))];

  return (
    <PageShell>
      {/* top bar */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2, flexWrap: "wrap" }}>
        <Tooltip title="Back to forms"><IconButton component={Link} href="/admin/crm/forms" size="small" sx={{ border: "1px solid #e2e8f0", borderRadius: "6px" }}><ArrowBackRoundedIcon fontSize="small" /></IconButton></Tooltip>
        <TextField size="small" value={draft.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Form name" sx={{ minWidth: 240, flex: { xs: 1, sm: "0 1 340px" }, "& input": { fontWeight: 700 } }} slotProps={{ htmlInput: { "aria-label": "Form name", maxLength: 100 } }} />
        <FormControlLabel control={<Switch size="small" checked={draft.status === "active"} onChange={(e) => patch({ status: e.target.checked ? "active" : "paused" })} />} label={<Typography variant="body2">{draft.status === "active" ? "Live" : "Paused"}</Typography>} sx={{ ml: 0 }} />
        <Box sx={{ ml: "auto", display: "flex", alignItems: "center", gap: 1 }}>
          {dirty && <Typography variant="caption" sx={{ color: "#b45309", fontWeight: 600 }}>Unsaved changes</Typography>}
          <Button size="small" variant="outlined" component="a" href={publicUrl} target="_blank" rel="noopener noreferrer" startIcon={<OpenInNewRoundedIcon sx={{ fontSize: 15 }} />}>Open</Button>
          <Button size="small" variant="contained" disabled={!dirty || saving} onClick={save} startIcon={<SaveRoundedIcon sx={{ fontSize: 16 }} />}>{saving ? "Saving…" : "Save"}</Button>
        </Box>
      </Box>

      {warnings.map((w) => <Alert key={w} severity="warning" sx={{ mb: 1, fontSize: "0.8rem" }}>{w}</Alert>)}

      <Grid container spacing={2} sx={{ alignItems: "flex-start" }}>
        {/* LEFT: fields */}
        <Grid size={{ xs: 12, lg: 6 }}>
          <SectionCard title={`Fields (${draft.fields.length})`} padded={false}>
            <Box sx={{ p: 1.5, borderBottom: "1px solid #f1f5f9", display: "flex", gap: 0.75, flexWrap: "wrap" }}>
              {PALETTE.map((p) => (
                <Chip key={p.type} size="small" clickable icon={<AddRoundedIcon sx={{ fontSize: 14 }} />} label={p.label} onClick={() => addField(p.type, p.mapTo)} sx={{ bgcolor: "#f8fafc", border: "1px solid #e2e8f0" }} />
              ))}
            </Box>
            {draft.fields.length === 0 && <EmptyState title="Add your first field" body="Pick a field type above." />}
            {draft.fields.map((f, i) => {
              const open = openIdx === i;
              const locked = savedKeys.has(f.key);
              const missingMap = !f.mapTo;
              return (
                <Box
                  key={f.key + i}
                  draggable
                  onDragStart={() => setDragIdx(i)}
                  onDragOver={(e) => { e.preventDefault(); setOverIdx(i); }}
                  onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
                  onDrop={() => { if (dragIdx !== null) { patch({ fields: move(draft.fields, dragIdx, i) }); setOpenIdx(null); } setDragIdx(null); setOverIdx(null); }}
                  sx={{ borderBottom: i < draft.fields.length - 1 ? "1px solid #f1f5f9" : "none", bgcolor: overIdx === i && dragIdx !== null && dragIdx !== i ? "#f8fafc" : "#fff", opacity: dragIdx === i ? 0.5 : 1, borderTop: overIdx === i && dragIdx !== null && dragIdx > i ? "2px solid #0f172a" : undefined }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, px: 1, py: 0.75 }}>
                    <DragIndicatorRoundedIcon sx={{ fontSize: 18, color: "#cbd5e1", cursor: "grab" }} aria-hidden />
                    <Box sx={{ flex: 1, minWidth: 0, cursor: "pointer", py: 0.5 }} onClick={() => setOpenIdx(open ? null : i)} role="button" tabIndex={0} aria-expanded={open} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenIdx(open ? null : i); } }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                        <Typography noWrap sx={{ fontWeight: 600, fontSize: "0.82rem", color: "#0f172a" }}>{f.label || "Untitled"}{f.required ? " *" : ""}</Typography>
                        <Chip size="small" label={FIELD_TYPE_LABEL[f.type]} sx={{ height: 18, fontSize: "0.65rem", bgcolor: "#f1f5f9" }} />
                      </Box>
                      <Typography variant="caption" sx={{ color: missingMap ? "#b91c1c" : "#94a3b8" }}>
                        saves to {mapOptions.find((m) => m.value === f.mapTo)?.label || f.mapTo || "—"}
                      </Typography>
                    </Box>
                    <IconButton size="small" aria-label="Move up" disabled={i === 0} onClick={() => patch({ fields: move(draft.fields, i, i - 1) })}><ArrowUpwardRoundedIcon sx={{ fontSize: 16 }} /></IconButton>
                    <IconButton size="small" aria-label="Move down" disabled={i === draft.fields.length - 1} onClick={() => patch({ fields: move(draft.fields, i, i + 1) })}><ArrowDownwardRoundedIcon sx={{ fontSize: 16 }} /></IconButton>
                    <IconButton size="small" aria-label="Delete field" onClick={() => setDeleteIdx(i)} sx={{ "&:hover": { color: "#ef4444" } }}><DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} /></IconButton>
                    <IconButton size="small" aria-label={open ? "Collapse" : "Edit field"} onClick={() => setOpenIdx(open ? null : i)}><ExpandMoreRoundedIcon sx={{ fontSize: 18, transform: open ? "rotate(180deg)" : "none", transition: "0.15s" }} /></IconButton>
                  </Box>
                  <Collapse in={open} unmountOnExit>
                    <Box sx={{ px: 2, pb: 2, pt: 0.5, display: "flex", flexDirection: "column", gap: 1.5, bgcolor: "#f8fafc", borderTop: "1px solid #f1f5f9" }}>
                      <Grid container spacing={1.5} sx={{ mt: 0 }}>
                        <Grid size={{ xs: 12, sm: 7 }}>
                          <TextField size="small" fullWidth label="Label" value={f.label} onChange={(e) => setField(i, { label: e.target.value, ...(locked ? {} : { key: uniqueKey(e.target.value, new Set(draft.fields.filter((_, j) => j !== i).map((x) => x.key))) }) })} />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 5 }}>
                          <TextField size="small" fullWidth label="Field key" value={f.key} disabled helperText={locked ? "Locked after first save" : "Auto-generated"} />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 7 }}>
                          <TextField size="small" select fullWidth label="Saves to" value={f.mapTo || "notes"} onChange={(e) => setField(i, { mapTo: e.target.value })} helperText={f.mapTo === "notes" ? "Goes into the lead's notes" : undefined}>
                            {mapOptions.map((m) => <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>)}
                          </TextField>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 5 }}>
                          <TextField size="small" select fullWidth label="Field type" value={f.type} onChange={(e) => setField(i, { type: e.target.value as FType })}>
                            {Object.entries(FIELD_TYPE_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                          </TextField>
                        </Grid>
                        {!["checkbox", "select", "multiselect"].includes(f.type) && (
                          <Grid size={{ xs: 12 }}><TextField size="small" fullWidth label="Placeholder" value={f.placeholder || ""} onChange={(e) => setField(i, { placeholder: e.target.value })} /></Grid>
                        )}
                        {["select", "multiselect"].includes(f.type) && (
                          <Grid size={{ xs: 12 }}>
                            <Autocomplete multiple freeSolo size="small" options={[]} value={f.options || []} onChange={(_, v) => setField(i, { options: Array.from(new Set(v.map((x) => String(x).trim()).filter(Boolean))) })}
                              renderValue={(vals, getItemProps) => vals.map((t, idx) => { const { key, ...rest } = getItemProps({ index: idx }); return <Chip key={key} size="small" label={t} {...rest} />; })}
                              renderInput={(p) => <TextField {...p} label="Choices" placeholder="Type a choice and press Enter" />} />
                          </Grid>
                        )}
                      </Grid>
                      <FormControlLabel control={<Switch size="small" checked={!!f.required} onChange={(e) => setField(i, { required: e.target.checked })} />} label={<Typography variant="body2">Required</Typography>} />
                    </Box>
                  </Collapse>
                </Box>
              );
            })}
          </SectionCard>
        </Grid>

        {/* RIGHT: tabs */}
        <Grid size={{ xs: 12, lg: 6 }}>
          <Box sx={{ bgcolor: "#fff", border: "1px solid #e2e8f0", borderRadius: "6px", position: { lg: "sticky" }, top: { lg: 72 } }}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ minHeight: 42, borderBottom: "1px solid #e2e8f0", "& .MuiTab-root": { minHeight: 42, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a" } }}>
              <Tab label="Preview" /><Tab label="Settings" /><Tab label="Share" /><Tab label={`Submissions${form.stats?.submissions ? ` (${fmtNumber(form.stats.submissions)})` : ""}`} />
            </Tabs>

            {tab === 0 && (
              <Box sx={{ p: { xs: 1.5, sm: 3 }, bgcolor: "#fff", maxHeight: { lg: "calc(100vh - 190px)" }, overflowY: "auto" }}>
                <PublicLeadForm config={previewConfig} preview />
              </Box>
            )}

            {tab === 1 && (
              <Box sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1.75 }}>
                <TextField size="small" label="Internal description" value={draft.description} onChange={(e) => patch({ description: e.target.value })} helperText="Only visible to your team" />
                <Typography variant="subtitle2" sx={{ color: "#0f172a", mt: 0.5 }}>What visitors see</Typography>
                <TextField size="small" label="Headline" value={draft.settings.title || ""} onChange={(e) => setSettings({ title: e.target.value })} placeholder={draft.name} />
                <TextField size="small" label="Sub-headline" multiline minRows={2} value={draft.settings.subtitle || ""} onChange={(e) => setSettings({ subtitle: e.target.value })} />
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 6 }}><TextField size="small" fullWidth label="Submit button label" value={draft.settings.submitLabel || ""} onChange={(e) => setSettings({ submitLabel: e.target.value })} /></Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                      <Box component="input" type="color" aria-label="Accent colour" value={/^#[0-9a-f]{6}$/i.test(draft.settings.accent || "") ? draft.settings.accent : "#254B02"} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSettings({ accent: e.target.value })} sx={{ width: 40, height: 40, p: 0, border: "1px solid #e2e8f0", borderRadius: "6px", bgcolor: "#fff", cursor: "pointer" }} />
                      <TextField size="small" fullWidth label="Accent colour" value={draft.settings.accent || ""} onChange={(e) => setSettings({ accent: e.target.value })} />
                    </Box>
                  </Grid>
                </Grid>
                <TextField size="small" label="Success message" multiline minRows={2} value={draft.settings.successMessage || ""} onChange={(e) => setSettings({ successMessage: e.target.value })} />
                <TextField size="small" label="Redirect after submit (optional)" placeholder="https://…" value={draft.settings.redirectUrl || ""} onChange={(e) => setSettings({ redirectUrl: e.target.value })} helperText="Visitors are sent here 1.5 seconds after the success message" />

                <Typography variant="subtitle2" sx={{ color: "#0f172a", mt: 1 }}>What happens to each lead</Typography>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField size="small" select fullWidth label="Lead source" value={draft.settings.source || "website"} onChange={(e) => setSettings({ source: e.target.value })}>
                      {(meta.sources.length ? meta.sources : Object.keys(SOURCE_LABELS)).map((s) => <MenuItem key={s} value={s}>{SOURCE_LABELS[s] || s}</MenuItem>)}
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField size="small" select fullWidth label="Owner" value={draft.settings.owner || ""} onChange={(e) => setSettings({ owner: e.target.value })} helperText="Empty = your assignment rules decide">
                      <MenuItem value="">Auto-assign</MenuItem>
                      {meta.team.map((m) => <MenuItem key={m._id} value={m._id}>{m.name}</MenuItem>)}
                    </TextField>
                  </Grid>
                </Grid>
                <TagsInput value={draft.settings.tags || []} onChange={(tags) => setSettings({ tags })} options={meta.tags} label="Tags added to every lead" />
                <Autocomplete multiple freeSolo size="small" options={[]} value={draft.settings.notifyEmails || []} onChange={(_, v) => setSettings({ notifyEmails: v.map((x) => String(x).trim().toLowerCase()).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)) })}
                  renderValue={(vals, getItemProps) => vals.map((t, idx) => { const { key, ...rest } = getItemProps({ index: idx }); return <Chip key={key} size="small" label={t} {...rest} sx={{ bgcolor: "#f1f5f9" }} />; })}
                  renderInput={(p) => <TextField {...p} label="Email me on every submission" placeholder="name@company.com, press Enter" helperText="Optional — alert your team the moment a lead comes in" />} />

                <Typography variant="subtitle2" sx={{ color: "#0f172a", mt: 1 }}>Consent</Typography>
                <FormControlLabel control={<Switch size="small" checked={!!draft.settings.requireConsent} onChange={(e) => setSettings({ requireConsent: e.target.checked })} />} label={<Typography variant="body2">Require marketing consent checkbox</Typography>} />
                {draft.settings.requireConsent && <TextField size="small" label="Consent text" multiline minRows={2} value={draft.settings.consentText || ""} onChange={(e) => setSettings({ consentText: e.target.value })} helperText="Leads who don't tick the box are saved but won't receive marketing emails" />}
                {!draft.settings.requireConsent && <Alert severity="info" icon={false} sx={{ fontSize: "0.78rem" }}>Without a consent checkbox every lead is subscribed to marketing email. Make sure this is allowed for your audience.</Alert>}

                <Typography variant="subtitle2" sx={{ color: "#0f172a", mt: 1 }}>Page address</Typography>
                <TextField size="small" label="URL slug" value={draft.slug} onChange={(e) => { setSlugError(""); patch({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 60) }); }} error={!!slugError} helperText={slugError || `${typeof window !== "undefined" ? window.location.origin : ""}/f/${draft.slug}`} />
                {form && draft.slug !== form.slug && <Alert severity="warning" sx={{ fontSize: "0.78rem" }}>Changing the address breaks links and embeds that use the old one.</Alert>}
              </Box>
            )}

            {tab === 2 && (
              <Box sx={{ p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
                {dirty && <Alert severity="info" sx={{ fontSize: "0.78rem" }}>Save your changes so the shared form matches what you see here.</Alert>}
                {draft.status !== "active" && <Alert severity="warning" sx={{ fontSize: "0.78rem" }}>This form is paused — visitors will see an “unavailable” message until you switch it to Live and save.</Alert>}
                <Box>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: "#475569" }}>PUBLIC LINK</Typography>
                  <Box sx={{ display: "flex", gap: 1, mt: 0.5 }}>
                    <Box sx={{ flex: 1, p: 1, bgcolor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px", fontSize: "0.8rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{publicUrl}</Box>
                    <Button size="small" variant="outlined" onClick={() => copy(publicUrl, "Link copied")}>Copy</Button>
                  </Box>
                  <Typography variant="caption" sx={{ color: "#64748b" }}>Share it in emails, social bios, ads or a QR code. Append <code>?utm_source=instagram&amp;utm_campaign=spring</code> to attribute leads.</Typography>
                </Box>
                <Box>
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: "#475569" }}>EMBED ON YOUR WEBSITE</Typography>
                    <Button size="small" onClick={() => copy(embedSnippet(publicUrl), "Embed code copied")}>Copy code</Button>
                  </Box>
                  <Box component="pre" sx={{ m: 0, mt: 0.5, p: 1.5, bgcolor: "#0f172a", color: "#e2e8f0", borderRadius: "6px", fontSize: "0.75rem", whiteSpace: "pre-wrap", wordBreak: "break-all", fontFamily: "ui-monospace, Menlo, monospace" }}>{embedSnippet(publicUrl)}</Box>
                  <Typography variant="caption" sx={{ color: "#64748b" }}>Paste into the HTML of any page — no scripts or plugins required.</Typography>
                </Box>
              </Box>
            )}

            {tab === 3 && (
              <Box sx={{ p: 2 }}>
                <Grid container spacing={1.5} sx={{ mb: 2 }}>
                  <Grid size={{ xs: 4 }}><StatCard label="Views" value={fmtNumber(form.stats?.views)} /></Grid>
                  <Grid size={{ xs: 4 }}><StatCard label="Submissions" value={fmtNumber(form.stats?.submissions)} /></Grid>
                  <Grid size={{ xs: 4 }}><StatCard label="Conversion" value={`${conversion(form)}%`} /></Grid>
                </Grid>
                <Typography variant="subtitle2" sx={{ mb: 1, color: "#0f172a" }}>Recent submissions</Typography>
                {recent.length === 0 ? (
                  <EmptyState title="No submissions yet" body="Share the link or embed the form — new leads will appear here." />
                ) : (
                  recent.map((a) => (
                    <Box key={a._id} sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1, borderBottom: "1px solid #f1f5f9" }}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        {a.lead ? (
                          <Typography component={Link} href={`/admin/crm/leads/${a.lead._id}`} noWrap sx={{ fontWeight: 600, fontSize: "0.82rem", color: "#0f172a", textDecoration: "none", display: "block", "&:hover": { textDecoration: "underline" } }}>{a.lead.name}</Typography>
                        ) : (
                          <Typography sx={{ fontSize: "0.82rem", color: "#94a3b8" }}>Deleted lead</Typography>
                        )}
                        <Typography variant="caption" noWrap sx={{ color: "#94a3b8", display: "block" }}>{a.lead?.email || ""}</Typography>
                      </Box>
                      {a.lead?.stage && <StageChip stage={a.lead.stage} />}
                      <Typography variant="caption" sx={{ color: "#94a3b8", whiteSpace: "nowrap" }}>{timeAgo(a.createdAt)}</Typography>
                    </Box>
                  ))
                )}
              </Box>
            )}
          </Box>
        </Grid>
      </Grid>

      <ConfirmDialog open={deleteIdx !== null} danger title="Remove this field?" confirmLabel="Remove"
        body="Visitors will no longer be asked this question. Answers already saved on leads are kept." onClose={() => setDeleteIdx(null)}
        onConfirm={() => { if (deleteIdx !== null && draft) { patch({ fields: draft.fields.filter((_, i) => i !== deleteIdx) }); setOpenIdx(null); } setDeleteIdx(null); }} />
    </PageShell>
  );
}
