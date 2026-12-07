const mongoose = require("mongoose");

/**
 * A custom admin-panel role. Users get one via User.adminRole.
 * permissions: ["tours:view", "tours:manage", ...] — see config/adminPermissions.js
 */
const roleSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Role name is required"], trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 300 },
    color: { type: String, default: "#2563eb" },
    permissions: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

roleSchema.statics.slugify = (name) =>
  String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

module.exports = mongoose.model("Role", roleSchema);
