const express = require("express");
const rateLimit = require("express-rate-limit");
const c = require("../controllers/crmController");
const x = require("../controllers/crmExtrasController");

const router = express.Router();

const captureLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "fail", message: "Too many submissions, please try again later." },
});

const formLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false, message: { status: "fail", message: "Too many submissions, please try again later." } });
const hookLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });

router.post("/capture", captureLimiter, c.publicCapture);
router.get("/forms/:slug", x.publicGetForm);
router.post("/forms/:slug/submit", formLimiter, x.publicSubmitForm);
router.post("/hooks/:token", hookLimiter, x.inboundWebhook);
router.get("/track/open/:id", c.trackOpen);
router.get("/track/click/:id", c.trackClick);
router.get("/unsubscribe/:id", c.unsubscribe);

module.exports = router;
