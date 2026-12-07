"use client";

import React from "react";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import HourglassBottomRoundedIcon from "@mui/icons-material/HourglassBottomRounded";
import EditNoteRoundedIcon from "@mui/icons-material/EditNoteRounded";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import SellRoundedIcon from "@mui/icons-material/SellRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import StickyNote2OutlinedIcon from "@mui/icons-material/StickyNote2Outlined";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import WebhookRoundedIcon from "@mui/icons-material/WebhookRounded";
import CallSplitRoundedIcon from "@mui/icons-material/CallSplitRounded";
import AltRouteRoundedIcon from "@mui/icons-material/AltRouteRounded";
import ShuffleRoundedIcon from "@mui/icons-material/ShuffleRounded";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";

/* ───────── graph types (mirror backend Automation.graph) ───────── */
export type WfNodeType =
  | "trigger" | "send_email" | "wait" | "set_field" | "add_tag" | "remove_tag" | "change_stage" | "create_task"
  | "assign_owner" | "adjust_score" | "add_note" | "notify_team" | "http_request" | "condition" | "switch" | "split" | "end";

export interface WfNodeData {
  label?: string;
  config: Record<string, any>;
  [k: string]: unknown;
}
export interface WfNode {
  id: string;
  type: WfNodeType;
  position: { x: number; y: number };
  data: WfNodeData;
}
export interface WfEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
}
export interface WfGraph {
  nodes: WfNode[];
  edges: WfEdge[];
}
export interface WfValidation {
  errors: string[];
  warnings: string[];
}
export interface WfAutomation {
  _id: string;
  name: string;
  description?: string;
  isActive: boolean;
  trigger?: { type?: string; config?: Record<string, any> };
  filters?: Record<string, any>;
  graph: WfGraph;
  allowReEntry?: boolean;
  nodeCount?: number;
  activeRuns?: number;
  webhookUrl?: string;
  lastFiredAt?: string;
  stats?: { enrolled: number; completed: number; failed: number };
  updatedAt?: string;
}
export interface WfTraceStep {
  nodeId: string;
  label: string;
  type: string;
  ok: boolean;
  handle?: string;
  message: string;
  branch?: string;
}
export interface WfRunLog {
  nodeId?: string;
  label?: string;
  type?: string;
  ok?: boolean;
  handle?: string;
  message?: string;
  at?: string;
}
export interface WfRun {
  _id: string;
  status: "active" | "completed" | "failed" | "cancelled";
  nodeId?: string;
  nextRunAt?: string;
  createdAt: string;
  completedAt?: string;
  lead?: { _id: string; name: string; email?: string };
  log: WfRunLog[];
  branches?: { _id: string; status: string; nodeId?: string; log: WfRunLog[] }[];
}

/** Props contract for the node configuration panel (WorkflowNodeConfig default export) */
export interface NodeConfigPanelProps {
  node: WfNode;
  onChange: (patch: { label?: string; config?: Record<string, any> }) => void;
  onDelete?: () => void;
  automation?: Pick<WfAutomation, "_id" | "webhookUrl"> | null;
}

/** Props contract for the executions panel (WorkflowExecutions default export) */
export interface ExecutionsPanelProps {
  automationId: string;
  graph: WfGraph;
  /** called when the user picks a run so the canvas can highlight the path */
  onSelectRun?: (run: WfRun | null) => void;
  refreshKey?: number;
}

/* ───────── node catalog ───────── */
export type WfCategory = "trigger" | "action" | "logic";

export interface WfHandle {
  id: string;
  label: string;
}

export interface WfNodeDef {
  type: WfNodeType;
  label: string;
  category: WfCategory;
  description: string;
  color: string; // accent
  bg: string; // soft background
  icon: React.ReactNode;
  defaults: () => Record<string, any>;
  /** output handles for this node (default: single "out") */
  handles: (config: Record<string, any>) => WfHandle[];
}

const OUT: WfHandle[] = [{ id: "out", label: "" }];
const ic = (I: React.ElementType) => <I sx={{ fontSize: 18 }} />;

export const NODE_CATALOG: Record<WfNodeType, WfNodeDef> = {
  trigger: { type: "trigger", label: "Trigger", category: "trigger", description: "What starts the workflow", color: "#0f172a", bg: "#f1f5f9", icon: ic(BoltRoundedIcon), defaults: () => ({ triggerType: "lead_created" }), handles: () => OUT },
  send_email: { type: "send_email", label: "Send email", category: "action", description: "Email the lead (merge tags supported)", color: "#2563eb", bg: "#eff6ff", icon: ic(MailOutlineRoundedIcon), defaults: () => ({ subject: "", preheader: "", html: "" }), handles: () => OUT },
  wait: { type: "wait", label: "Wait", category: "action", description: "Pause before the next step", color: "#64748b", bg: "#f1f5f9", icon: ic(HourglassBottomRoundedIcon), defaults: () => ({ amount: 1, unit: "days" }), handles: () => OUT },
  set_field: { type: "set_field", label: "Set field", category: "action", description: "Update a lead or custom field", color: "#0891b2", bg: "#ecfeff", icon: ic(EditNoteRoundedIcon), defaults: () => ({ field: "", value: "" }), handles: () => OUT },
  add_tag: { type: "add_tag", label: "Add tag", category: "action", description: "Tag the lead", color: "#7c3aed", bg: "#f5f3ff", icon: ic(LocalOfferOutlinedIcon), defaults: () => ({ tag: "" }), handles: () => OUT },
  remove_tag: { type: "remove_tag", label: "Remove tag", category: "action", description: "Remove a tag", color: "#7c3aed", bg: "#f5f3ff", icon: ic(SellRoundedIcon), defaults: () => ({ tag: "" }), handles: () => OUT },
  change_stage: { type: "change_stage", label: "Change stage", category: "action", description: "Move the lead in the pipeline", color: "#c2410c", bg: "#fff7ed", icon: ic(SwapHorizRoundedIcon), defaults: () => ({ stage: "contacted" }), handles: () => OUT },
  create_task: { type: "create_task", label: "Create task", category: "action", description: "Give your team a to-do", color: "#047857", bg: "#ecfdf5", icon: ic(TaskAltRoundedIcon), defaults: () => ({ title: "", taskType: "follow_up", priority: "medium", dueInDays: 1 }), handles: () => OUT },
  assign_owner: { type: "assign_owner", label: "Assign owner", category: "action", description: "Assign to a person or round robin", color: "#047857", bg: "#ecfdf5", icon: ic(PersonAddAltRoundedIcon), defaults: () => ({ userId: "round_robin" }), handles: () => OUT },
  adjust_score: { type: "adjust_score", label: "Adjust score", category: "action", description: "Add or subtract lead score", color: "#b45309", bg: "#fffbeb", icon: ic(TrendingUpRoundedIcon), defaults: () => ({ delta: 10 }), handles: () => OUT },
  add_note: { type: "add_note", label: "Add note", category: "action", description: "Log a note on the lead", color: "#64748b", bg: "#f8fafc", icon: ic(StickyNote2OutlinedIcon), defaults: () => ({ text: "" }), handles: () => OUT },
  notify_team: { type: "notify_team", label: "Notify team", category: "action", description: "Email an alert to your team", color: "#dc2626", bg: "#fef2f2", icon: ic(NotificationsActiveOutlinedIcon), defaults: () => ({ subject: "", message: "", to: "" }), handles: () => OUT },
  http_request: { type: "http_request", label: "HTTP request", category: "action", description: "Call any API or webhook (Slack, Zapier, CRM…)", color: "#ea580c", bg: "#fff7ed", icon: ic(WebhookRoundedIcon), defaults: () => ({ method: "POST", url: "", headers: "", body: "" }), handles: () => OUT },
  condition: {
    type: "condition", label: "If / else", category: "logic", description: "Branch on lead data", color: "#9333ea", bg: "#faf5ff", icon: ic(CallSplitRoundedIcon),
    defaults: () => ({ match: "all", rules: [{ field: "lead.stage", operator: "equals", value: "" }] }),
    handles: () => [{ id: "true", label: "Yes" }, { id: "false", label: "No" }],
  },
  switch: {
    type: "switch", label: "Switch", category: "logic", description: "Route by a field's value", color: "#9333ea", bg: "#faf5ff", icon: ic(AltRouteRoundedIcon),
    defaults: () => ({ field: "lead.source", cases: [{ value: "" }, { value: "" }] }),
    handles: (c) => [...(c.cases || []).map((cs: any, i: number) => ({ id: `case_${i}`, label: cs.value || `Case ${i + 1}` })), { id: "default", label: "Other" }],
  },
  split: {
    type: "split", label: "A/B split", category: "logic", description: "Randomly split leads between paths", color: "#9333ea", bg: "#faf5ff", icon: ic(ShuffleRoundedIcon),
    defaults: () => ({ branches: [50, 50] }),
    handles: (c) => (c.branches || [50, 50]).map((b: number, i: number) => ({ id: `branch_${i}`, label: `${String.fromCharCode(65 + i)} · ${b}%` })),
  },
  end: { type: "end", label: "End", category: "logic", description: "Stop the workflow here", color: "#64748b", bg: "#f1f5f9", icon: ic(StopCircleOutlinedIcon), defaults: () => ({}), handles: () => [] },
};

export const PALETTE_GROUPS: { title: string; types: WfNodeType[] }[] = [
  { title: "Actions", types: ["send_email", "wait", "add_tag", "remove_tag", "set_field", "change_stage", "create_task", "assign_owner", "adjust_score", "add_note", "notify_team"] },
  { title: "Integrations", types: ["http_request"] },
  { title: "Logic", types: ["condition", "switch", "split", "end"] },
];

export const TRIGGER_OPTIONS: { value: string; label: string; description: string }[] = [
  { value: "lead_created", label: "Lead created", description: "A new lead is added from any source" },
  { value: "form_submitted", label: "Form submitted", description: "Someone submits one of your web forms" },
  { value: "webhook", label: "Inbound webhook", description: "An outside tool sends a lead to your unique URL" },
  { value: "stage_changed", label: "Stage changed", description: "A lead moves to a pipeline stage" },
  { value: "tag_added", label: "Tag added", description: "A tag is applied to a lead" },
  { value: "score_reached", label: "Score reached", description: "A lead's score climbs past a threshold" },
  { value: "email_opened", label: "Email opened", description: "A lead opens a campaign email" },
  { value: "email_clicked", label: "Email link clicked", description: "A lead clicks a link in a campaign" },
  { value: "booking_confirmed", label: "Booking confirmed", description: "A customer's booking is paid and confirmed" },
  { value: "abandoned_checkout", label: "Abandoned checkout", description: "Someone leaves checkout without booking" },
  { value: "gift_card_purchased", label: "Gift card purchased", description: "A gift card is bought" },
  { value: "lead_inactive", label: "Lead inactive", description: "No activity for a number of days" },
  { value: "schedule", label: "On a schedule", description: "Runs repeatedly for all leads matching the entry filters" },
  { value: "manual", label: "Manual", description: "Enrol leads yourself from the leads list" },
];

export const triggerLabel = (t?: string) => TRIGGER_OPTIONS.find((o) => o.value === t)?.label || (t || "").replace(/_/g, " ");

/** Short human summary shown under a node's title on the canvas */
export const summarizeNode = (n: Pick<WfNode, "type" | "data">): string => {
  const c = n.data?.config || {};
  switch (n.type) {
    case "trigger": {
      const base = triggerLabel(c.triggerType);
      if (c.triggerType === "stage_changed" && c.stage) return `${base} → ${c.stage}`;
      if (c.triggerType === "tag_added" && c.tag) return `${base}: ${c.tag}`;
      if (c.triggerType === "score_reached" && c.score) return `${base}: ${c.score}+`;
      if (c.triggerType === "lead_inactive" && c.days) return `${base}: ${c.days} days`;
      if (c.triggerType === "schedule" && c.every) return `Every ${c.every.amount} ${c.every.unit}`;
      return base;
    }
    case "send_email": return c.subject || "No subject yet";
    case "wait": return `${c.amount || 1} ${c.unit || "days"}`;
    case "set_field": return c.field ? `${c.field} = ${c.value || "…"}` : "Choose a field";
    case "add_tag": case "remove_tag": return c.tag || "Choose a tag";
    case "change_stage": return `→ ${c.stage}`;
    case "create_task": return c.title || "Untitled task";
    case "assign_owner": return c.userId && c.userId !== "round_robin" ? "Specific person" : "Round robin";
    case "adjust_score": return `${(c.delta || 0) > 0 ? "+" : ""}${c.delta || 0} points`;
    case "add_note": return c.text || "Write a note";
    case "notify_team": return c.message || "Write an alert";
    case "http_request": return `${c.method || "POST"} ${c.url || "…"}`;
    case "condition": return `${(c.rules || []).length} rule${(c.rules || []).length === 1 ? "" : "s"} · ${c.match === "any" ? "any" : "all"}`;
    case "switch": return c.field || "Choose a field";
    case "split": return (c.branches || []).join(" / ") + " %";
    case "end": return "Stops here";
    default: return "";
  }
};

export const newNodeId = (type: string) => `${type}_${Math.random().toString(36).slice(2, 8)}`;
