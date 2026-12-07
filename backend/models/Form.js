const mongoose = require("mongoose");

const MAP_TO = ["name", "email", "phone", "destinationInterest", "travelers", "budget", "travelDates", "country", "city", "notes"];

const fieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, match: /^[a-z][a-z0-9_]{0,29}$/ },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    type: { type: String, enum: ["text", "email", "phone", "textarea", "number", "date", "select", "multiselect", "checkbox"], default: "text" },
    required: { type: Boolean, default: false },
    placeholder: { type: String, trim: true, maxlength: 80 },
    options: [{ type: String, trim: true }],
    // standard lead field, or "custom:<key>" for a custom field
    mapTo: { type: String, default: "notes" },
  },
  { _id: false }
);

const formSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Form name is required"], trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, match: /^[a-z0-9][a-z0-9-]{1,60}$/ },
    description: { type: String, trim: true, maxlength: 300 },
    status: { type: String, enum: ["active", "paused"], default: "active" },
    fields: [fieldSchema],
    settings: {
      title: { type: String, trim: true, maxlength: 120 },
      subtitle: { type: String, trim: true, maxlength: 300 },
      submitLabel: { type: String, trim: true, default: "Send enquiry", maxlength: 40 },
      successMessage: { type: String, trim: true, default: "Thanks! We'll be in touch very soon.", maxlength: 300 },
      redirectUrl: { type: String, trim: true, maxlength: 300 },
      source: { type: String, default: "website" },
      sourceDetail: { type: String, trim: true, maxlength: 100 },
      tags: [{ type: String, trim: true, lowercase: true }],
      owner: { type: mongoose.Schema.ObjectId, ref: "User" },
      requireConsent: { type: Boolean, default: true },
      consentText: { type: String, trim: true, default: "I agree to receive travel updates and offers by email.", maxlength: 300 },
      notifyEmails: [{ type: String, trim: true, lowercase: true }],
      accent: { type: String, default: "#254B02" },
    },
    stats: { views: { type: Number, default: 0 }, submissions: { type: Number, default: 0 } },
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Form", formSchema);
module.exports.MAP_TO = MAP_TO;
