"use client";

import React, { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Autocomplete from "@mui/material/Autocomplete";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import Alert from "@mui/material/Alert";
import Chip from "@mui/material/Chip";
import Menu from "@mui/material/Menu";
import Tooltip from "@mui/material/Tooltip";
import Divider from "@mui/material/Divider";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ArrowDropDownRoundedIcon from "@mui/icons-material/ArrowDropDownRounded";
import { crm, STAGE_META, SOURCE_LABELS, Stage } from "@/lib/crm";
import { useCrmMeta, CrmMeta } from "../useCrmMeta";
import HtmlPreview from "../HtmlPreview";
import { useToast } from "../common";
import { NODE_CATALOG, NodeConfigPanelProps, TRIGGER_OPTIONS } from "./catalog";
import WorkflowMergeTagField from "./WorkflowMergeTagField";
import WorkflowRuleBuilder from "./WorkflowRuleBuilder";
import { HTTP_PRESETS, STANDARD_SET_FIELDS, SWITCH_FIELDS, TASK_TYPES, TRIGGER_HELP, TRIGGER_VARIABLES, withSampleVariables } from "./workflowLabels";

type Cfg = Record<string, any>;
type SetFn = (patch: Cfg) => void;

const labelSx = { fontWeight: 600, color: "#475569", display: "block", mb: 0.5 } as const;

function Field({ label, help, children }: { label?: string; help?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Box>
      {label && <Typography variant="caption" sx={labelSx}>{label}</Typography>}
      {children}
      {help && <Typography variant="caption" sx={{ color: "#94a3b8", display: "block", mt: 0.5, lineHeight: 1.4 }}>{help}</Typography>}
    </Box>
  );
}

const Stack = ({ children }: { children: React.ReactNode }) => <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>{children}</Box>;

function StageSelect({ value, onChange, label, allowAny }: { value?: string; onChange: (v: string) => void; label?: string; allowAny?: boolean }) {
  const { meta } = useCrmMeta();
  return (
    <Field label={label}>
      <TextField select size="small" fullWidth value={value || ""} onChange={(e) => onChange(e.target.value)} slotProps={{ select: { displayEmpty: true } }} aria-label={label || "Stage"}>
        {allowAny ? <MenuItem value="">Any stage</MenuItem> : <MenuItem value="" disabled>Choose a stage</MenuItem>}
        {(meta.stages.length ? meta.stages.map((s) => s.key) : ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"]).map((s) => (
          <MenuItem key={s} value={s}>{STAGE_META[s as Stage]?.label || s}</MenuItem>
        ))}
      </TextField>
    </Field>
  );
}

function TagField({ value, onChange, label = "Tag", help }: { value?: string; onChange: (v: string) => void; label?: string; help?: React.ReactNode }) {
  const { meta } = useCrmMeta();
  return (
    <Field label={label} help={help}>
      <Autocomplete
        freeSolo
        size="small"
        options={meta.tags}
        inputValue={value || ""}
        onInputChange={(_e, v) => onChange(v.toLowerCase().trimStart())}
        renderInput={(p) => <TextField {...p} placeholder="e.g. vip" slotProps={{ ...p.slotProps, htmlInput: { ...(p.slotProps?.htmlInput as object), "aria-label": label } }} />}
      />
    </Field>
  );
}

const ctxFor = (c: Cfg) => c.triggerType;

/* ───────────────────────── trigger ───────────────────────── */
function WebhookBox({ url }: { url?: string }) {
  const toast = useToast();
  const copy = (text: string, what: string) => {
    navigator.clipboard?.writeText(text).then(() => toast(`${what} copied`), () => toast("Couldn't copy", "error"));
  };
  const body = `{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "phone": "+15551234567",
  "destination": "Patagonia",
  "country": "United States",
  "city": "Austin",
  "budget": 4000,
  "travelers": 2,
  "travelDates": "March 2027",
  "notes": "Wants a hiking trip",
  "tags": ["meta-ads"],
  "custom": { "tier": "gold" },
  "source": "ads"
}`;
  const curl = `curl -X POST '${url || "<your webhook url>"}' \\\n  -H 'Content-Type: application/json' \\\n  -d '${body.replace(/\n\s*/g, " ")}'`;
  if (!url) return <Alert severity="info" sx={{ fontSize: "0.78rem" }}>Save the workflow to generate your unique webhook URL.</Alert>;
  return (
    <Stack>
      <Field label="Webhook URL" help="Send a POST with JSON to this address. A lead is created (or merged by email) and this workflow starts. The workflow must be active.">
        <Box sx={{ display: "flex", gap: 0.5, alignItems: "stretch" }}>
          <TextField size="small" fullWidth value={url} slotProps={{ input: { readOnly: true, sx: { fontFamily: "ui-monospace, Menlo, monospace", fontSize: "0.72rem" } }, htmlInput: { "aria-label": "Webhook URL" } }} onFocus={(e) => e.target.select()} />
          <Tooltip title="Copy URL"><IconButton aria-label="Copy webhook URL" onClick={() => copy(url, "URL")} sx={{ border: "1px solid #e2e8f0", borderRadius: "6px" }}><ContentCopyRoundedIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>
        </Box>
      </Field>
      <Alert severity="warning" sx={{ fontSize: "0.76rem", py: 0.25 }}>Keep this URL secret. Anyone who has it can create leads in your CRM.</Alert>
      <Field label="Example request">
        <Box component="pre" sx={{ m: 0, p: 1.25, bgcolor: "#0f172a", color: "#e2e8f0", borderRadius: "6px", fontSize: "0.68rem", overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{curl}</Box>
        <Box sx={{ display: "flex", gap: 1, mt: 0.75 }}>
          <Button size="small" variant="outlined" onClick={() => copy(curl, "cURL command")}>Copy cURL</Button>
          <Button size="small" variant="outlined" onClick={() => copy(body, "JSON body")}>Copy JSON</Button>
        </Box>
      </Field>
      <Field label="Accepted fields" help="Either email or phone is required. Unknown fields are ignored.">
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
          {["name", "email", "phone", "destination", "country", "city", "budget", "travelers", "travelDates", "notes", "tags[]", "custom{}", "source"].map((f) => <Chip key={f} size="small" label={f} sx={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: "0.68rem", height: 20 }} />)}
        </Box>
      </Field>
    </Stack>
  );
}

function TriggerConfig({ cfg, set, onChange, automation }: { cfg: Cfg; set: SetFn; onChange: NodeConfigPanelProps["onChange"]; automation: NodeConfigPanelProps["automation"] }) {
  const { meta } = useCrmMeta();
  const [forms, setForms] = useState<{ _id: string; name: string }[]>([]);
  const [campaigns, setCampaigns] = useState<{ _id: string; name: string }[]>([]);
  const type = cfg.triggerType;
  useEffect(() => {
    let alive = true;
    if (type === "form_submitted") crm.get("/forms").then((r) => alive && setForms(r.data.forms || [])).catch(() => {});
    if (type === "email_opened" || type === "email_clicked") crm.get("/campaigns").then((r) => alive && setCampaigns(r.data.campaigns || [])).catch(() => {});
    return () => { alive = false; };
  }, [type]);

  const vars = TRIGGER_VARIABLES[type] || [];
  return (
    <Stack>
      <Field label="Start this workflow when…">
        <TextField select size="small" fullWidth value={type || ""} onChange={(e) => onChange({ config: { triggerType: e.target.value } })} aria-label="Trigger type">
          {TRIGGER_OPTIONS.map((o) => (
            <MenuItem key={o.value} value={o.value} sx={{ display: "block", whiteSpace: "normal" }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{o.label}</Typography>
              <Typography variant="caption" sx={{ color: "#64748b" }}>{o.description}</Typography>
            </MenuItem>
          ))}
        </TextField>
      </Field>
      <Typography variant="caption" sx={{ color: "#64748b", mt: -1 }}>{TRIGGER_HELP[type]}</Typography>

      {type === "stage_changed" && (
        <>
          <StageSelect label="Moved to stage" value={cfg.stage} onChange={(v) => set({ stage: v || undefined })} allowAny />
          <StageSelect label="Moved from stage (optional)" value={cfg.fromStage} onChange={(v) => set({ fromStage: v || undefined })} allowAny />
        </>
      )}
      {type === "tag_added" && <TagField label="Tag (optional)" value={cfg.tag} onChange={(v) => set({ tag: v || undefined })} help="Leave blank to run for every tag." />}
      {type === "form_submitted" && (
        <Field label="Form">
          <TextField select size="small" fullWidth value={cfg.formId || ""} onChange={(e) => set({ formId: e.target.value || undefined })} slotProps={{ select: { displayEmpty: true } }} aria-label="Form">
            <MenuItem value="">Any form</MenuItem>
            {forms.map((f) => <MenuItem key={f._id} value={f._id}>{f.name}</MenuItem>)}
          </TextField>
        </Field>
      )}
      {(type === "email_opened" || type === "email_clicked") && (
        <Field label="Campaign">
          <TextField select size="small" fullWidth value={cfg.campaignId || ""} onChange={(e) => set({ campaignId: e.target.value || undefined })} slotProps={{ select: { displayEmpty: true } }} aria-label="Campaign">
            <MenuItem value="">Any campaign</MenuItem>
            {campaigns.map((c) => <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>)}
          </TextField>
        </Field>
      )}
      {type === "score_reached" && (
        <Field label="Score threshold" help="Fires once when the score climbs from below this number to this number or above.">
          <TextField size="small" type="number" fullWidth value={cfg.score ?? ""} onChange={(e) => set({ score: e.target.value === "" ? undefined : Math.max(1, Math.min(100, Number(e.target.value))) })} slotProps={{ htmlInput: { min: 1, max: 100, "aria-label": "Score threshold" } }} />
        </Field>
      )}
      {type === "lead_inactive" && (
        <Field label="Days without activity" help="Checked hourly. Won and lost leads are skipped.">
          <TextField size="small" type="number" fullWidth value={cfg.days ?? ""} onChange={(e) => set({ days: e.target.value === "" ? undefined : Math.max(1, Number(e.target.value)) })} slotProps={{ htmlInput: { min: 1, "aria-label": "Days inactive" } }} />
        </Field>
      )}
      {type === "schedule" && (
        <>
          <Field label="Run every">
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
              <TextField size="small" type="number" value={cfg.every?.amount ?? ""} onChange={(e) => set({ every: { unit: "days", ...(cfg.every || {}), amount: e.target.value === "" ? undefined : Math.max(1, Number(e.target.value)) } })} slotProps={{ htmlInput: { min: 1, "aria-label": "Interval amount" } }} />
              <TextField select size="small" value={cfg.every?.unit || "days"} onChange={(e) => set({ every: { ...(cfg.every || {}), unit: e.target.value } })} aria-label="Interval unit">
                <MenuItem value="minutes">minutes</MenuItem>
                <MenuItem value="hours">hours</MenuItem>
                <MenuItem value="days">days</MenuItem>
              </TextField>
            </Box>
          </Field>
          <Alert severity="info" sx={{ fontSize: "0.76rem", py: 0.25 }}>Each run enrols every lead matching the workflow&apos;s entry filters. Turn on &quot;Allow re-entry&quot; in workflow settings if the same lead should go through repeatedly.</Alert>
        </>
      )}
      {type === "webhook" && (
        <>
          <WebhookBox url={automation?.webhookUrl} />
          <Divider />
          <TagField label="Default tag for new leads (optional)" value={(cfg.tags || [])[0]} onChange={(v) => set({ tags: v ? [v] : [] })} />
          <Field label="Lead source">
            <TextField select size="small" fullWidth value={cfg.source || "other"} onChange={(e) => set({ source: e.target.value })} aria-label="Lead source">
              {meta.sources.filter((s) => ["social", "ads", "referral", "website", "other"].includes(s)).map((s) => <MenuItem key={s} value={s}>{SOURCE_LABELS[s] || s}</MenuItem>)}
            </TextField>
          </Field>
        </>
      )}

      {vars.length > 0 && (
        <Field label="Variables this trigger provides" help="Use them in any later node.">
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
            {vars.map((v) => <Chip key={v.value} size="small" title={v.label} label={`{{${v.value}}}`} sx={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: "0.68rem", height: 20 }} />)}
          </Box>
        </Field>
      )}
    </Stack>
  );
}

/* ───────────────────────── email ───────────────────────── */
const SNIPPETS: { label: string; html: string }[] = [
  { label: "Heading", html: '<h2 style="margin:0 0 12px;color:#1A1A1A">Heading</h2>\n' },
  { label: "Paragraph", html: "<p>Write your message here.</p>\n" },
  { label: "Button", html: '<p><a href="{{toursUrl}}" style="display:inline-block;background:#1A1A1A;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none">Button text</a></p>\n' },
  { label: "Divider", html: '<hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0"/>\n' },
];

function EmailConfig({ cfg, set, triggerType }: { cfg: Cfg; set: SetFn; triggerType?: string }) {
  const { meta } = useCrmMeta();
  const [templates, setTemplates] = useState<{ _id: string; name: string; subject: string; html: string; category: string }[]>([]);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  useEffect(() => {
    let alive = true;
    crm.get("/templates").then((r) => alive && setTemplates(r.data.templates || [])).catch(() => {});
    return () => { alive = false; };
  }, []);
  const preview = useMemo(() => withSampleVariables(cfg.html || ""), [cfg.html]);
  return (
    <Stack>
      <WorkflowMergeTagField label="Subject" required value={cfg.subject || ""} onChange={(v) => set({ subject: v })} customFields={meta.customFields} triggerType={triggerType} placeholder="e.g. Welcome, {{lead.firstName}}" />
      <WorkflowMergeTagField label="Preheader (inbox preview text)" value={cfg.preheader || ""} onChange={(v) => set({ preheader: v })} customFields={meta.customFields} triggerType={triggerType} />
      <Box>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.5 }}>
          <Typography variant="caption" sx={{ ...labelSx, mb: 0 }}>Email body (HTML) *</Typography>
          <Button size="small" endIcon={<ArrowDropDownRoundedIcon />} onClick={(e) => setAnchor(e.currentTarget)} sx={{ fontSize: "0.7rem", py: 0, minHeight: 22, color: "#475569" }}>Load template</Button>
          <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { maxHeight: 320, minWidth: 220 } } }}>
            {templates.length === 0 && <MenuItem disabled dense>No templates yet</MenuItem>}
            {templates.map((t) => (
              <MenuItem key={t._id} dense onClick={() => { set({ subject: t.subject, html: t.html }); setAnchor(null); }} sx={{ display: "block" }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{t.name}</Typography>
                <Typography variant="caption" sx={{ color: "#94a3b8" }}>{t.category.replace(/_/g, " ")}</Typography>
              </MenuItem>
            ))}
          </Menu>
        </Box>
        <Box sx={{ display: "flex", gap: 0.5, mb: 0.75, flexWrap: "wrap" }}>
          {SNIPPETS.map((s) => <Chip key={s.label} size="small" variant="outlined" label={`+ ${s.label}`} onClick={() => { set({ html: (cfg.html || "") + (cfg.html && !String(cfg.html).endsWith("\n") ? "\n" : "") + s.html }); setTab("edit"); }} sx={{ fontSize: "0.7rem", height: 22 }} />)}
          <Box sx={{ flex: 1 }} />
          <Button size="small" onClick={() => setTab(tab === "edit" ? "preview" : "edit")} sx={{ fontSize: "0.7rem", py: 0, minHeight: 22 }}>{tab === "edit" ? "Preview" : "Edit"}</Button>
        </Box>
        {tab === "edit" ? (
          <WorkflowMergeTagField value={cfg.html || ""} onChange={(v) => set({ html: v })} customFields={meta.customFields} triggerType={triggerType} multiline minRows={9} maxRows={18} monospace email placeholder="<p>Hi {{lead.firstName}},</p>" />
        ) : (
          <HtmlPreview html={preview} height={340} preheader={cfg.preheader} />
        )}
        <Typography variant="caption" sx={{ color: "#94a3b8", display: "block", mt: 0.5 }}>The branded header and an unsubscribe footer are added automatically. Leads who unsubscribed are skipped.</Typography>
      </Box>
      <ContinueOnError cfg={cfg} set={set} />
    </Stack>
  );
}

function ContinueOnError({ cfg, set }: { cfg: Cfg; set: SetFn }) {
  return (
    <FormControlLabel
      control={<Switch size="small" checked={!!cfg.continueOnError} onChange={(e) => set({ continueOnError: e.target.checked })} />}
      label={<Typography variant="body2">Continue if this step fails</Typography>}
      sx={{ ml: 0 }}
    />
  );
}

/* ───────────────────────── http ───────────────────────── */
function HttpConfig({ cfg, set, nodeId, triggerType }: { cfg: Cfg; set: SetFn; nodeId: string; triggerType?: string }) {
  const { meta } = useCrmMeta();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const method = cfg.method || "POST";
  const hasBody = !["GET", "HEAD"].includes(method);
  return (
    <Stack>
      <Box sx={{ display: "flex", justifyContent: "flex-end", mb: -1 }}>
        <Button size="small" endIcon={<ArrowDropDownRoundedIcon />} onClick={(e) => setAnchor(e.currentTarget)} sx={{ fontSize: "0.72rem" }}>Quick start</Button>
        <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
          {HTTP_PRESETS.map((p) => <MenuItem key={p.key} dense onClick={() => { set(p.config); setAnchor(null); }}>{p.label}</MenuItem>)}
        </Menu>
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: "92px 1fr", gap: 1, alignItems: "end" }}>
        <Field label="Method">
          <TextField select size="small" fullWidth value={method} onChange={(e) => set({ method: e.target.value })} aria-label="HTTP method">
            {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
          </TextField>
        </Field>
        <WorkflowMergeTagField label="URL" required value={cfg.url || ""} onChange={(v) => set({ url: v })} customFields={meta.customFields} triggerType={triggerType} placeholder="https://…" monospace />
      </Box>
      <WorkflowMergeTagField label="Headers (JSON or 'Key: value' per line)" value={cfg.headers || ""} onChange={(v) => set({ headers: v })} customFields={meta.customFields} triggerType={triggerType} multiline minRows={2} maxRows={6} monospace placeholder={'Authorization: Bearer …'} />
      {hasBody && <WorkflowMergeTagField label="Body (JSON)" value={cfg.body || ""} onChange={(v) => set({ body: v })} customFields={meta.customFields} triggerType={triggerType} multiline minRows={4} maxRows={12} monospace placeholder={'{"name":"{{lead.name}}"}'} helperText="Sent as application/json unless you set a Content-Type header." />}
      <ContinueOnError cfg={cfg} set={set} />
      <Alert severity="info" sx={{ fontSize: "0.74rem", py: 0.25, "& .MuiAlert-message": { overflow: "hidden" } }}>
        Requests to private or internal addresses (localhost, 10.x, 192.168.x …) are blocked, redirects aren&apos;t followed and calls time out after 10 seconds. A response of 400 or above fails the step unless you continue on error.
        <Box sx={{ mt: 0.75 }}>Later nodes can use the response:</Box>
        <Box component="code" sx={{ display: "block", fontSize: "0.68rem", wordBreak: "break-all" }}>{`{{http.${nodeId}.status}}`}</Box>
        <Box component="code" sx={{ display: "block", fontSize: "0.68rem", wordBreak: "break-all" }}>{`{{http.${nodeId}.body.<path>}}`}</Box>
      </Alert>
    </Stack>
  );
}

/* ───────────────────────── logic: switch / split ───────────────────────── */
function SwitchConfig({ cfg, set, meta }: { cfg: Cfg; set: SetFn; meta: CrmMeta }) {
  const fields = SWITCH_FIELDS(meta.customFields);
  const cases: { value: string }[] = cfg.cases || [];
  const field = /^(lead|trigger|http)\./.test(cfg.field || "") ? cfg.field : cfg.field ? `lead.${cfg.field}` : "";
  const known = fields.some((f) => f.value === field);
  return (
    <Stack>
      <Field label="Route by" help="Leads follow the case whose value equals the field (case-insensitive); anything else takes “Other”.">
        <TextField select size="small" fullWidth value={field} onChange={(e) => set({ field: e.target.value })} slotProps={{ select: { displayEmpty: true } }} aria-label="Field">
          <MenuItem value="" disabled>Choose a field</MenuItem>
          {!known && field && <MenuItem value={field}>{field}</MenuItem>}
          {fields.map((f) => <MenuItem key={f.value} value={f.value}>{f.label}</MenuItem>)}
        </TextField>
      </Field>
      <Field label="Cases">
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
          {cases.map((c, i) => (
            <Box key={i} sx={{ display: "flex", gap: 0.75, alignItems: "center" }}>
              <Typography variant="caption" sx={{ width: 48, color: "#64748b" }}>Case {i + 1}</Typography>
              <TextField size="small" fullWidth value={c.value} placeholder="Value" onChange={(e) => set({ cases: cases.map((x, idx) => (idx === i ? { value: e.target.value } : x)) })} slotProps={{ htmlInput: { "aria-label": `Case ${i + 1} value` } }} />
              <IconButton size="small" aria-label={`Remove case ${i + 1}`} disabled={cases.length <= 1} onClick={() => set({ cases: cases.filter((_, idx) => idx !== i) })}><CloseRoundedIcon sx={{ fontSize: 16 }} /></IconButton>
            </Box>
          ))}
        </Box>
        <Button size="small" startIcon={<AddRoundedIcon />} disabled={cases.length >= 8} onClick={() => set({ cases: [...cases, { value: "" }] })} sx={{ mt: 1 }}>Add case</Button>
      </Field>
      <Typography variant="caption" sx={{ color: "#94a3b8", mt: -1 }}>Each case gets its own output on the node; connect them to different paths.</Typography>
    </Stack>
  );
}

function SplitConfig({ cfg, set }: { cfg: Cfg; set: SetFn }) {
  const branches: number[] = cfg.branches || [50, 50];
  const sum = branches.reduce((s, b) => s + (Number(b) || 0), 0);
  const evenly = (n: number) => {
    const base = Math.floor(100 / n);
    const arr = Array(n).fill(base);
    arr[0] += 100 - base * n;
    return arr;
  };
  return (
    <Stack>
      <Field label="Traffic split" help="Each lead is randomly sent down one branch with these odds. Perfect for A/B testing emails.">
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
          {branches.map((b, i) => (
            <Box key={i} sx={{ display: "flex", gap: 0.75, alignItems: "center" }}>
              <Chip size="small" label={`Path ${String.fromCharCode(65 + i)}`} sx={{ width: 64 }} />
              <TextField size="small" type="number" value={b} onChange={(e) => set({ branches: branches.map((x, idx) => (idx === i ? Math.max(0, Math.min(100, Number(e.target.value) || 0)) : x)) })} slotProps={{ input: { endAdornment: <Typography variant="caption">%</Typography> }, htmlInput: { min: 0, max: 100, "aria-label": `Path ${String.fromCharCode(65 + i)} percent` } }} sx={{ width: 110 }} />
              <IconButton size="small" aria-label={`Remove path ${String.fromCharCode(65 + i)}`} disabled={branches.length <= 2} onClick={() => set({ branches: evenly(branches.length - 1) })}><CloseRoundedIcon sx={{ fontSize: 16 }} /></IconButton>
            </Box>
          ))}
        </Box>
        <Box sx={{ display: "flex", gap: 1, mt: 1, alignItems: "center" }}>
          <Button size="small" startIcon={<AddRoundedIcon />} disabled={branches.length >= 6} onClick={() => set({ branches: evenly(branches.length + 1) })}>Add path</Button>
          <Button size="small" onClick={() => set({ branches: evenly(branches.length) })}>Split evenly</Button>
        </Box>
      </Field>
      <Alert severity={sum === 100 ? "success" : "error"} sx={{ fontSize: "0.76rem", py: 0 }}>{sum === 100 ? "Adds up to 100%" : `Paths add up to ${sum}% — they must total exactly 100%`}</Alert>
    </Stack>
  );
}

/* ───────────────────────── main ───────────────────────── */
export default function WorkflowNodeConfig({ node, onChange, onDelete, automation }: NodeConfigPanelProps) {
  const { meta } = useCrmMeta();
  const def = NODE_CATALOG[node.type];
  const cfg: Cfg = node.data?.config || {};
  const set: SetFn = (patch) => onChange({ config: { ...cfg, ...patch } });
  const triggerType: string | undefined = node.type === "trigger" ? cfg.triggerType : undefined;
  // other nodes don't know the trigger; offer generic trigger.* variables via the catalogue of every trigger
  const t = triggerType;
  const team = meta.team;

  let body: React.ReactNode = null;
  switch (node.type) {
    case "trigger":
      body = <TriggerConfig cfg={cfg} set={set} onChange={onChange} automation={automation} />;
      break;
    case "send_email":
      body = <EmailConfig cfg={cfg} set={set} triggerType={t} />;
      break;
    case "wait":
      body = (
        <Stack>
          <Field label="Wait for">
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
              <TextField size="small" type="number" value={cfg.amount ?? ""} onChange={(e) => set({ amount: e.target.value === "" ? "" : Math.max(0, Number(e.target.value)) })} slotProps={{ htmlInput: { min: 1, "aria-label": "Wait amount" } }} />
              <TextField select size="small" value={cfg.unit || "days"} onChange={(e) => set({ unit: e.target.value })} aria-label="Wait unit">
                <MenuItem value="minutes">minutes</MenuItem>
                <MenuItem value="hours">hours</MenuItem>
                <MenuItem value="days">days</MenuItem>
              </TextField>
            </Box>
          </Field>
          <Typography variant="caption" sx={{ color: "#94a3b8", mt: -1 }}>The lead pauses here and continues automatically. Use an If/else afterwards to check whether they&apos;ve already converted.</Typography>
        </Stack>
      );
      break;
    case "set_field":
      body = (
        <Stack>
          <Field label="Field to update">
            <TextField select size="small" fullWidth value={cfg.field || ""} onChange={(e) => set({ field: e.target.value })} slotProps={{ select: { displayEmpty: true } }} aria-label="Field">
              <MenuItem value="" disabled>Choose a field</MenuItem>
              {STANDARD_SET_FIELDS.map((f) => <MenuItem key={f.value} value={f.value}>{f.label}</MenuItem>)}
              {meta.customFields.map((d) => <MenuItem key={d.key} value={`custom.${d.key}`}>{d.label} (custom)</MenuItem>)}
            </TextField>
          </Field>
          <WorkflowMergeTagField label="New value" value={cfg.value || ""} onChange={(v) => set({ value: v })} customFields={meta.customFields} triggerType={t} helperText="Numeric fields need a number. Custom select fields must match one of their options." />
        </Stack>
      );
      break;
    case "add_tag":
    case "remove_tag":
      body = <TagField value={cfg.tag} onChange={(v) => set({ tag: v })} help={node.type === "add_tag" ? "Adding a tag can start other workflows that trigger on it." : undefined} />;
      break;
    case "change_stage":
      body = (
        <Stack>
          <StageSelect label="Move lead to" value={cfg.stage} onChange={(v) => set({ stage: v })} />
          <Typography variant="caption" sx={{ color: "#94a3b8", mt: -1 }}>Workflows bypass stage requirements, and can start workflows that trigger on stage changes.</Typography>
        </Stack>
      );
      break;
    case "create_task":
      body = (
        <Stack>
          <WorkflowMergeTagField label="Task title" required value={cfg.title || ""} onChange={(v) => set({ title: v })} customFields={meta.customFields} triggerType={t} placeholder="e.g. Call {{lead.name}}" />
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
            <Field label="Type">
              <TextField select size="small" fullWidth value={cfg.taskType || "follow_up"} onChange={(e) => set({ taskType: e.target.value })} aria-label="Task type">
                {TASK_TYPES.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Field>
            <Field label="Priority">
              <TextField select size="small" fullWidth value={cfg.priority || "medium"} onChange={(e) => set({ priority: e.target.value })} aria-label="Priority">
                {["low", "medium", "high"].map((p) => <MenuItem key={p} value={p} sx={{ textTransform: "capitalize" }}>{p}</MenuItem>)}
              </TextField>
            </Field>
          </Box>
          <Field label="Due in (days)" help="0 means due today.">
            <TextField size="small" type="number" fullWidth value={cfg.dueInDays ?? 1} onChange={(e) => set({ dueInDays: e.target.value === "" ? "" : Math.max(0, Number(e.target.value)) })} slotProps={{ htmlInput: { min: 0, "aria-label": "Due in days" } }} />
          </Field>
          <Field label="Assign to" help="Defaults to the lead's owner.">
            <TextField select size="small" fullWidth value={cfg.assignTo || ""} onChange={(e) => set({ assignTo: e.target.value || undefined })} slotProps={{ select: { displayEmpty: true } }} aria-label="Assign task to">
              <MenuItem value="">Lead owner</MenuItem>
              {team.map((m) => <MenuItem key={m._id} value={m._id}>{m.name}</MenuItem>)}
            </TextField>
          </Field>
        </Stack>
      );
      break;
    case "assign_owner":
      body = (
        <Stack>
          <Field label="Assign lead to">
            <TextField select size="small" fullWidth value={cfg.userId || "round_robin"} onChange={(e) => set({ userId: e.target.value })} aria-label="Owner">
              <MenuItem value="round_robin">Round robin (rotate through the team)</MenuItem>
              {team.map((m) => <MenuItem key={m._id} value={m._id}>{m.name}</MenuItem>)}
            </TextField>
          </Field>
        </Stack>
      );
      break;
    case "adjust_score":
      body = (
        <Field label="Points to add" help="Use a negative number to subtract. The score always stays between 0 and 100.">
          <TextField size="small" type="number" fullWidth value={cfg.delta ?? ""} onChange={(e) => set({ delta: e.target.value === "" ? "" : Math.max(-100, Math.min(100, Number(e.target.value))) })} slotProps={{ htmlInput: { min: -100, max: 100, "aria-label": "Score change" } }} />
        </Field>
      );
      break;
    case "add_note":
      body = <WorkflowMergeTagField label="Note" required value={cfg.text || ""} onChange={(v) => set({ text: v })} customFields={meta.customFields} triggerType={t} multiline minRows={3} maxRows={8} helperText="Shown on the lead's timeline as an internal note." />;
      break;
    case "notify_team":
      body = (
        <Stack>
          <Field label="Send to" help="Comma separated emails. Leave blank to alert every admin.">
            <TextField size="small" fullWidth value={cfg.to || ""} onChange={(e) => set({ to: e.target.value })} placeholder="team@example.com, sales@example.com" slotProps={{ htmlInput: { "aria-label": "Recipients" } }} />
          </Field>
          <WorkflowMergeTagField label="Subject" value={cfg.subject || ""} onChange={(v) => set({ subject: v })} customFields={meta.customFields} triggerType={t} placeholder="CRM alert: {{lead.name}}" />
          <WorkflowMergeTagField label="Message" required value={cfg.message || ""} onChange={(v) => set({ message: v })} customFields={meta.customFields} triggerType={t} multiline minRows={3} maxRows={8} helperText="The email also includes the lead's name, contact details, stage, score and a link to open them in the CRM." />
        </Stack>
      );
      break;
    case "http_request":
      body = <HttpConfig cfg={cfg} set={set} nodeId={node.id} triggerType={t} />;
      break;
    case "condition":
      body = (
        <Stack>
          <WorkflowRuleBuilder match={cfg.match === "any" ? "any" : "all"} rules={cfg.rules || []} meta={meta} onChange={(n) => set(n)} />
          <Typography variant="caption" sx={{ color: "#94a3b8", mt: -1 }}>Connect the <b>Yes</b> and <b>No</b> outputs to different paths. Either can be left empty to end the workflow.</Typography>
        </Stack>
      );
      break;
    case "switch":
      body = <SwitchConfig cfg={cfg} set={set} meta={meta} />;
      break;
    case "split":
      body = <SplitConfig cfg={cfg} set={set} />;
      break;
    case "end":
      body = <Typography variant="body2" sx={{ color: "#64748b" }}>The workflow stops here for this lead. Paths that simply have no next node also end automatically, so this node is optional — it just makes the intent clear on the canvas.</Typography>;
      break;
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }} role="form" aria-label={`${def.label} settings`}>
      <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid #e2e8f0", display: "flex", alignItems: "flex-start", gap: 1.25 }}>
        <Box sx={{ width: 32, height: 32, borderRadius: "8px", bgcolor: def.bg, color: def.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{def.icon}</Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" sx={{ color: "#0f172a", lineHeight: 1.2 }}>{def.label}</Typography>
          <Typography variant="caption" sx={{ color: "#64748b" }}>{def.description}</Typography>
        </Box>
        {onDelete && node.type !== "trigger" && (
          <Tooltip title="Delete node">
            <IconButton size="small" aria-label="Delete node" onClick={onDelete} sx={{ color: "#94a3b8", "&:hover": { color: "#dc2626", bgcolor: "#fef2f2" } }}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
          </Tooltip>
        )}
      </Box>
      <Box sx={{ flex: 1, overflowY: "auto", p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
        <Field label="Node name">
          <TextField size="small" fullWidth value={node.data?.label || ""} placeholder={def.label} onChange={(e) => onChange({ label: e.target.value })} slotProps={{ htmlInput: { maxLength: 60, "aria-label": "Node name" } }} />
        </Field>
        <Divider />
        {body}
        <Box sx={{ pt: 1 }}>
          <Typography variant="caption" sx={{ color: "#cbd5e1" }}>Node id: {node.id}</Typography>
        </Box>
      </Box>
    </Box>
  );
}
