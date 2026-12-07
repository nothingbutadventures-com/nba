const express = require("express");
const rateLimit = require("express-rate-limit");
const c = require("../controllers/giftCardController");
const { protect, restrictTo, requirePermission, staffElevate } = require("../middleware/auth");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const router = express.Router();

const limiter = (max, windowMs = 15 * 60 * 1000) =>
  rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false, message: { status: "fail", message: "Too many attempts, please try again shortly." } });

/** Attach req.user when a valid token is supplied, but allow guests through */
const optionalAuth = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization?.startsWith("Bearer")) token = req.headers.authorization.split(" ")[1];
    else if (req.cookies?.jwt) token = req.cookies.jwt;
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (user && !user.changedPasswordAfter(decoded.iat)) req.user = user;
    }
  } catch (_) {
    /* treat as guest */
  }
  next();
};

// Public
router.get("/config", c.getConfig);
router.get("/check/:code", limiter(30), c.check); // brute-force protection on code lookups
router.post("/checkout", limiter(30, 60 * 60 * 1000), optionalAuth, c.checkout);
router.post("/:id/capture", limiter(30, 60 * 60 * 1000), optionalAuth, c.capture);

// Admin (declared before "/:id" style routes)
router.use("/admin", protect, requirePermission("gift_cards"));
router.get("/admin/stats", c.adminStats);
router.get("/admin/export", c.adminExport);
router.get("/admin/all", c.adminList);
router.post("/admin/issue", c.adminIssue);
router.get("/admin/:id", c.adminGet);
router.patch("/admin/:id", c.adminUpdate);
router.post("/admin/:id/resend", c.adminResend);
router.post("/admin/:id/adjust", c.adminAdjust);
router.post("/admin/:id/extend", c.adminExtend);
router.post("/admin/:id/cancel", c.adminCancel);

// Authenticated users
router.get("/mine", protect, c.mine);
router.post("/apply", limiter(20), protect, c.apply);
router.post("/:id/resend", protect, limiter(10), c.resendMine);

module.exports = router;
