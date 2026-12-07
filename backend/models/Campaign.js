const mongoose = require("mongoose");

const campaignSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Campaign name is required"], trim: true, maxlength: 150 },
    subject: { type: String, required: [true, "Subject is required"], trim: true, maxlength: 250 },
    preheader: { type: String, trim: true, maxlength: 250 },
    fromName: { type: String, trim: true },
    html: { type: String, required: [true, "Email body is required"] },
    status: {
      type: String,
      enum: ["draft", "scheduled", "sending", "sent", "failed", "cancelled"],
      default: "draft",
    },
    audience: {
      type: { type: String, enum: ["all", "segment", "filters"], default: "all" },
      segment: { type: mongoose.Schema.ObjectId, ref: "Segment" },
      filters: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    scheduledAt: Date,
    startedAt: Date,
    sentAt: Date,
    stats: {
      recipients: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      opened: { type: Number, default: 0 },
      clicked: { type: Number, default: 0 },
      unsubscribed: { type: Number, default: 0 },
    },
    lastError: String,
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

campaignSchema.index({ status: 1, scheduledAt: 1 });
campaignSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Campaign", campaignSchema);
