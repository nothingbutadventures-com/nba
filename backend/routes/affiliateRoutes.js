const express = require("express");
const router = express.Router();
const { protect, restrictTo, requirePermission } = require("../middleware/auth");
const {
  applyForAffiliate,
  getMyAffiliateProfile,
  getMyReferrals,
  getMyPayouts,
  trackReferralClick,
  getAllAffiliates,
  getAffiliateStats,
  getAffiliateById,
  approveAffiliate,
  rejectAffiliate,
  suspendAffiliate,
  updateCommissionRate,
  processAffiliatePayout,
} = require("../controllers/affiliateController");

// ─── Public ────────────────────────────────────────────────────────────────────
// Track referral click (no auth needed)
router.get("/track/:code", trackReferralClick);

// ─── Authenticated User ────────────────────────────────────────────────────────
router.post("/apply", protect, applyForAffiliate);
router.get("/me", protect, getMyAffiliateProfile);
router.get("/me/referrals", protect, getMyReferrals);
router.get("/me/payouts", protect, getMyPayouts);

// ─── Admin Only ────────────────────────────────────────────────────────────────
router.get("/stats", protect, requirePermission("affiliates"), getAffiliateStats);
router.get("/", protect, requirePermission("affiliates"), getAllAffiliates);
router.get("/:id", protect, requirePermission("affiliates"), getAffiliateById);
router.patch("/:id/approve", protect, requirePermission("affiliates"), approveAffiliate);
router.patch("/:id/reject", protect, requirePermission("affiliates"), rejectAffiliate);
router.patch("/:id/suspend", protect, requirePermission("affiliates"), suspendAffiliate);
router.patch("/:id/commission", protect, requirePermission("affiliates"), updateCommissionRate);
router.post("/:id/payout", protect, requirePermission("affiliates"), processAffiliatePayout);

module.exports = router;
