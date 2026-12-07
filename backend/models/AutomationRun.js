const mongoose = require("mongoose");

const automationRunSchema = new mongoose.Schema(
  {
    automation: { type: mongoose.Schema.ObjectId, ref: "Automation", required: true },
    lead: { type: mongoose.Schema.ObjectId, ref: "Lead", required: true },
    parent: { type: mongoose.Schema.ObjectId, ref: "AutomationRun" }, // fan-out branches
    status: { type: String, enum: ["active", "completed", "failed", "cancelled"], default: "active" },
    nodeId: String, // node to execute next
    nextRunAt: { type: Date, default: Date.now },
    payload: mongoose.Schema.Types.Mixed, // trigger payload
    context: { type: mongoose.Schema.Types.Mixed, default: {} }, // http results etc.
    log: [
      {
        nodeId: String,
        label: String,
        type: { type: String },
        ok: Boolean,
        handle: String,
        message: String,
        at: { type: Date, default: Date.now },
      },
    ],
    completedAt: Date,
  },
  { timestamps: true, minimize: false }
);

automationRunSchema.index({ status: 1, nextRunAt: 1 });
automationRunSchema.index({ automation: 1, lead: 1, parent: 1, createdAt: -1 });
automationRunSchema.index({ automation: 1, createdAt: -1 });
automationRunSchema.index({ lead: 1, createdAt: -1 });

module.exports = mongoose.model("AutomationRun", automationRunSchema);
