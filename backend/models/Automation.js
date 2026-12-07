const mongoose = require("mongoose");

const TRIGGERS = [
  "lead_created",
  "stage_changed",
  "tag_added",
  "form_submitted",
  "webhook",
  "schedule",
  "score_reached",
  "email_opened",
  "email_clicked",
  "booking_confirmed",
  "abandoned_checkout",
  "gift_card_purchased",
  "lead_inactive",
  "manual",
];

const NODE_TYPES = [
  "trigger",
  "send_email",
  "wait",
  "set_field",
  "add_tag",
  "remove_tag",
  "change_stage",
  "create_task",
  "assign_owner",
  "adjust_score",
  "add_note",
  "notify_team",
  "http_request",
  "condition",
  "switch",
  "split",
  "end",
];

/**
 * A workflow is a directed acyclic graph (n8n style):
 *   nodes: [{ id, type, position:{x,y}, data:{ label?, config:{} } }]
 *   edges: [{ id, source, target, sourceHandle? }]   handles: out | true/false | case_N/default | branch_N
 * `trigger` is denormalised from the trigger node so it can be queried.
 */
const automationSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Workflow name is required"], trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 400 },
    isActive: { type: Boolean, default: false },
    trigger: {
      type: { type: String, enum: TRIGGERS },
      config: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    filters: { type: mongoose.Schema.Types.Mixed, default: {} }, // entry filters (segment-shaped)
    graph: {
      nodes: { type: [mongoose.Schema.Types.Mixed], default: [] },
      edges: { type: [mongoose.Schema.Types.Mixed], default: [] },
    },
    allowReEntry: { type: Boolean, default: false },
    lastFiredAt: Date, // schedule triggers
    stats: {
      enrolled: { type: Number, default: 0 },
      completed: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User" },
  },
  { timestamps: true, minimize: false }
);

automationSchema.index({ isActive: 1, "trigger.type": 1 });
automationSchema.index({ "trigger.config.token": 1 }, { sparse: true });

module.exports = mongoose.model("Automation", automationSchema);
module.exports.TRIGGERS = TRIGGERS;
module.exports.NODE_TYPES = NODE_TYPES;
