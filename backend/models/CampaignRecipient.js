const mongoose = require("mongoose");

const campaignRecipientSchema = new mongoose.Schema(
  {
    campaign: { type: mongoose.Schema.ObjectId, ref: "Campaign", required: true, index: true },
    lead: { type: mongoose.Schema.ObjectId, ref: "Lead", required: true },
    email: { type: String, required: true },
    status: { type: String, enum: ["queued", "sent", "failed"], default: "queued" },
    sentAt: Date,
    openedAt: Date,
    openCount: { type: Number, default: 0 },
    clickedAt: Date,
    clickCount: { type: Number, default: 0 },
    unsubscribedAt: Date,
    error: String,
  },
  { timestamps: true }
);

campaignRecipientSchema.index({ campaign: 1, status: 1 });
campaignRecipientSchema.index({ campaign: 1, lead: 1 }, { unique: true });

module.exports = mongoose.model("CampaignRecipient", campaignRecipientSchema);
