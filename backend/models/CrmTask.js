const mongoose = require("mongoose");

const crmTaskSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.ObjectId, ref: "Lead" },
    title: { type: String, required: [true, "Task title is required"], trim: true, maxlength: 200 },
    description: { type: String, maxlength: 2000 },
    type: {
      type: String,
      enum: ["call", "email", "whatsapp", "meeting", "follow_up", "other"],
      default: "follow_up",
    },
    priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    dueAt: { type: Date, required: true },
    status: { type: String, enum: ["open", "done"], default: "open" },
    completedAt: Date,
    assignedTo: { type: mongoose.Schema.ObjectId, ref: "User" },
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User" },
    origin: { type: String, enum: ["manual", "automation", "system"], default: "manual" },
  },
  { timestamps: true }
);

crmTaskSchema.index({ status: 1, dueAt: 1 });
crmTaskSchema.index({ assignedTo: 1, status: 1 });
crmTaskSchema.index({ lead: 1 });

module.exports = mongoose.model("CrmTask", crmTaskSchema);
