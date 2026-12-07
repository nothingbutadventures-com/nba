const mongoose = require("mongoose");

const TYPES = [
  "note",
  "call",
  "email",
  "whatsapp",
  "sms",
  "meeting",
  "stage_change",
  "task",
  "campaign",
  "automation",
  "system",
];

const leadActivitySchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.ObjectId, ref: "Lead", required: true, index: true },
    type: { type: String, enum: TYPES, default: "note" },
    direction: { type: String, enum: ["inbound", "outbound", "internal"], default: "internal" },
    subject: { type: String, trim: true, maxlength: 250 },
    body: { type: String, maxlength: 8000 },
    outcome: { type: String, trim: true },
    meta: mongoose.Schema.Types.Mixed,
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

leadActivitySchema.index({ lead: 1, createdAt: -1 });
leadActivitySchema.index({ createdAt: -1 });

module.exports = mongoose.model("LeadActivity", leadActivitySchema);
module.exports.TYPES = TYPES;
