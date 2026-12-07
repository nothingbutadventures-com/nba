const mongoose = require("mongoose");

const FIELD_TYPES = ["text", "textarea", "number", "currency", "date", "select", "multiselect", "checkbox", "url", "email", "phone"];

const customFieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, match: /^[a-z][a-z0-9_]{0,29}$/ },
    label: { type: String, required: true, trim: true, maxlength: 60 },
    type: { type: String, enum: FIELD_TYPES, default: "text" },
    options: [{ type: String, trim: true }],
    required: { type: Boolean, default: false },
    showInList: { type: Boolean, default: false },
    helpText: { type: String, trim: true, maxlength: 160 },
  },
  { _id: false }
);

const scoringRuleSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, trim: true, maxlength: 80 },
    active: { type: Boolean, default: true },
    field: { type: String, required: true },
    operator: { type: String, required: true },
    value: mongoose.Schema.Types.Mixed,
    points: { type: Number, required: true, min: -100, max: 100 },
  },
  { _id: false }
);

const assignmentRuleSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, trim: true, maxlength: 80 },
    active: { type: Boolean, default: true },
    match: {
      sources: [String],
      tags: [String],
      destination: String,
      country: String,
      minScore: Number,
    },
    assignTo: { type: String, required: true }, // userId | "round_robin"
  },
  { _id: false }
);

const crmSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    customFields: [customFieldSchema],
    scoring: {
      useDefaultModel: { type: Boolean, default: true },
      rules: [scoringRuleSchema],
    },
    assignment: {
      enabled: { type: Boolean, default: false },
      pool: [{ type: mongoose.Schema.ObjectId, ref: "User" }],
      rules: [assignmentRuleSchema],
      cursor: { type: Number, default: 0 },
    },
    // Zoho "blueprint"-style gates: fields that must be filled before a lead can enter a stage
    stageRules: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model("CrmSettings", crmSettingsSchema);
module.exports.FIELD_TYPES = FIELD_TYPES;
