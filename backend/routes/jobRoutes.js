const express = require("express");
const {
  getAllJobs,
  getJob,
  applyForJob,
  adminGetAllJobs,
  createJob,
  updateJob,
  deleteJob,
  toggleJobStatus,
  adminGetAllApplications,
  updateApplication,
  deleteApplication,
} = require("../controllers/jobController");
const { protect, restrictTo, requirePermission } = require("../middleware/auth");

const router = express.Router();

// ─────────────────────────────────────────────
// ADMIN SPECIFIC ROUTES (Must come before wildcard :id)
// ─────────────────────────────────────────────
router.get("/admin/all", protect, requirePermission("careers"), adminGetAllJobs);
router.get("/admin/applications", protect, requirePermission("careers"), adminGetAllApplications);
router.patch("/admin/applications/:id", protect, requirePermission("careers"), updateApplication);
router.delete("/admin/applications/:id", protect, requirePermission("careers"), deleteApplication);
router.post("/admin/create", protect, requirePermission("careers"), createJob);

// Protected Admin CRUD
router.post("/", protect, requirePermission("careers"), createJob);
router.patch("/:id/status", protect, requirePermission("careers"), toggleJobStatus);
router.patch("/:id", protect, requirePermission("careers"), updateJob);
router.delete("/:id", protect, requirePermission("careers"), deleteJob);

// ─────────────────────────────────────────────
// PUBLIC ROUTES
// ─────────────────────────────────────────────
router.get("/", getAllJobs);
router.post("/:jobId/apply", applyForJob);
router.get("/:id", getJob);

module.exports = router;
