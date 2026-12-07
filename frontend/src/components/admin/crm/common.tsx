"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogActions from "@mui/material/DialogActions";
import Card from "@mui/material/Card";
import Skeleton from "@mui/material/Skeleton";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAdminAccess } from "@/lib/adminAccess";
import { STAGE_META, Stage, TEMPERATURE_META, temperatureOf } from "@/lib/crm";

/* ── Page chrome ── */
export function PageShell({ children, maxWidth }: { children: React.ReactNode; maxWidth?: number }) {
  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, bgcolor: "#f8fafc", minHeight: "100%" }}>
      <Box sx={{ maxWidth: maxWidth || "100%", mx: "auto" }}>{children}</Box>
    </Box>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <Box sx={{ display: "flex", alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", flexDirection: { xs: "column", sm: "row" }, gap: 1.5, mb: 2.5 }}>
      <Box>
        <Typography variant="h4" sx={{ fontSize: "1.15rem", fontWeight: 700, color: "#0f172a", lineHeight: 1.2 }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" sx={{ color: "#64748b", mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>{actions}</Box>}
    </Box>
  );
}

const CRM_TABS = [
  { label: "Overview", href: "/admin/crm", module: null },
  { label: "Leads", href: "/admin/crm/leads", module: "crm_leads" },
  { label: "Pipeline", href: "/admin/crm/pipeline", module: "crm_leads" },
  { label: "Call center", href: "/admin/crm/calls", module: "crm_leads" },
  { label: "Tasks", href: "/admin/crm/tasks", module: "crm_leads" },
  { label: "Campaigns", href: "/admin/crm/campaigns", module: "crm_campaigns" },
  { label: "Workflows", href: "/admin/crm/automations", module: "crm_workflows" },
  { label: "Forms", href: "/admin/crm/forms", module: "crm_workflows" },
  { label: "Reports", href: "/admin/crm/reports", module: "crm_reports" },
  { label: "Templates", href: "/admin/crm/templates", module: "crm_campaigns" },
  { label: "Settings", href: "/admin/crm/settings", module: "crm_settings" },
];

/** Sub-navigation shown at the top of every CRM page */
export function CrmTabs() {
  const pathname = usePathname() || "";
  const { can } = useAdminAccess();
  const tabs = CRM_TABS.filter((t) => !t.module || can(t.module, "view"));
  const active = tabs.filter((t) => (t.href === "/admin/crm" ? pathname === t.href : pathname.startsWith(t.href))).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <Box sx={{ bgcolor: "#fff", borderBottom: "1px solid #e2e8f0", px: { xs: 1, sm: 2 } }}>
      <Tabs
        value={active?.href || false}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ minHeight: 44, "& .MuiTab-root": { minHeight: 44, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem", color: "#64748b" }, "& .Mui-selected": { color: "#0f172a !important" }, "& .MuiTabs-indicator": { bgcolor: "#0f172a", height: 2 } }}
      >
        {tabs.map((t) => (
          <Tab key={t.href} value={t.href} label={t.label} component={Link} href={t.href} />
        ))}
      </Tabs>
    </Box>
  );
}

/* ── Small display atoms ── */
export function StageChip({ stage, size = "small" }: { stage: Stage; size?: "small" | "medium" }) {
  const m = STAGE_META[stage] || STAGE_META.new;
  return <Chip size={size} label={m.label} sx={{ bgcolor: m.bg, color: m.color, fontWeight: 600, height: size === "small" ? 22 : 26 }} />;
}

export function ScoreBadge({ score }: { score: number }) {
  const t = TEMPERATURE_META[temperatureOf(score)];
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
      <Box sx={{ width: 30, height: 22, borderRadius: "4px", bgcolor: t.bg, color: t.color, fontSize: "0.75rem", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{score}</Box>
      <Typography variant="caption" sx={{ color: t.color, fontWeight: 600 }}>
        {t.label}
      </Typography>
    </Box>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  trend,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  trend?: number | null;
}) {
  return (
    <Card sx={{ p: 2, height: "100%" }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="caption" sx={{ color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", fontSize: "0.68rem" }}>
          {label}
        </Typography>
        {icon && <Box sx={{ width: 28, height: 28, borderRadius: "6px", bgcolor: "#f1f5f9", color: "#475569", display: "flex", alignItems: "center", justifyContent: "center", "& svg": { fontSize: 16 } }}>{icon}</Box>}
      </Box>
      <Typography sx={{ fontSize: "1.5rem", fontWeight: 700, color: "#0f172a", lineHeight: 1.1 }}>{value}</Typography>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.75, minHeight: 18 }}>
        {trend !== undefined && trend !== null && (
          <Typography variant="caption" sx={{ fontWeight: 700, color: trend >= 0 ? "#047857" : "#b91c1c" }}>
            {trend >= 0 ? "▲" : "▼"} {Math.abs(trend)}%
          </Typography>
        )}
        {hint && (
          <Typography variant="caption" sx={{ color: "#94a3b8" }}>
            {hint}
          </Typography>
        )}
      </Box>
    </Card>
  );
}

export function SectionCard({
  title,
  action,
  children,
  padded = true,
  sx,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  padded?: boolean;
  sx?: any;
}) {
  return (
    <Card sx={{ height: "100%", display: "flex", flexDirection: "column", ...sx }}>
      {(title || action) && (
        <Box sx={{ px: 2, py: 1.25, borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 48 }}>
          <Typography variant="subtitle2" sx={{ color: "#0f172a" }}>
            {title}
          </Typography>
          {action}
        </Box>
      )}
      <Box sx={{ p: padded ? 2 : 0, flex: 1, minHeight: 0 }}>{children}</Box>
    </Card>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <Box sx={{ textAlign: "center", py: 6, px: 2 }}>
      <Typography sx={{ fontWeight: 600, color: "#0f172a", fontSize: "0.95rem" }}>{title}</Typography>
      {body && (
        <Typography variant="body2" sx={{ color: "#64748b", mt: 0.5, maxWidth: 420, mx: "auto" }}>
          {body}
        </Typography>
      )}
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </Box>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <Box sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1.25 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Box key={i} sx={{ display: "flex", gap: 2 }}>
          {Array.from({ length: cols }).map((__, j) => (
            <Skeleton key={j} variant="text" sx={{ flex: j === 0 ? 2 : 1 }} height={24} />
          ))}
        </Box>
      ))}
    </Box>
  );
}

/* ── Feedback: toast + confirm ── */
type ToastFn = (message: string, severity?: "success" | "error" | "info" | "warning") => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" | "warning" }>({ open: false, message: "", severity: "success" });
  const toast = useCallback<ToastFn>((message, severity = "success") => setState({ open: true, message, severity }), []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <Snackbar open={state.open} autoHideDuration={4000} onClose={() => setState((s) => ({ ...s, open: false }))} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={state.severity} variant="filled" onClose={() => setState((s) => ({ ...s, open: false }))} sx={{ fontSize: "0.8125rem", alignItems: "center" }}>
          {state.message}
        </Alert>
      </Snackbar>
    </ToastCtx.Provider>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Confirm",
  danger,
  loading,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body?: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>{title}</DialogTitle>
      {body && (
        <DialogContent>
          <DialogContentText sx={{ fontSize: "0.875rem", color: "#64748b" }}>{body}</DialogContentText>
        </DialogContent>
      )}
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button variant="contained" color={danger ? "error" : "primary"} onClick={onConfirm} disabled={loading}>
          {loading ? "Working…" : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** Wraps every CRM page: toast context + sub-nav */
export function CrmFrame({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <CrmTabs />
      {children}
    </ToastProvider>
  );
}
