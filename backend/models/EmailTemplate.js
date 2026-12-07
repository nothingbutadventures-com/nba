const mongoose = require("mongoose");

const emailTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Template name is required"], trim: true, maxlength: 100 },
    category: {
      type: String,
      enum: ["welcome", "follow_up", "promotion", "newsletter", "reminder", "gift_card", "other"],
      default: "other",
    },
    subject: { type: String, required: [true, "Subject is required"], trim: true },
    html: { type: String, required: [true, "Template body is required"] },
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("EmailTemplate", emailTemplateSchema);
