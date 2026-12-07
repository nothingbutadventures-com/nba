const crypto = require("crypto");
const GiftCard = require("../models/GiftCard");
const Tour = require("../models/Tour");
const Booking = require("../models/Booking");
const User = require("../models/User");
const catchAsync = require("../utils/catchAsync");
const AppError = require("../utils/AppError");
const svc = require("../services/giftCardService");
const crm = require("../services/crm/leadService");

const { CONFIG, THEMES } = svc;
const ok = (res, data, status = 200, extra = {}) => res.status(status).json({ status: "success", ...extra, data });
const emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v, max = 200) => (v === undefined || v === null ? "" : String(v).replace(/[<>]/g, "").trim().slice(0, max));

/** Public view — never leaks sender/recipient emails or internal ids */
const publicCard = (c) => ({
  code: c.code,
  kind: c.kind,
  amount: c.amount,
  balance: c.balance,
  currency: c.currency,
  status: c.status === "active" && c.expiresAt && c.expiresAt < new Date() ? "expired" : c.status,
  design: c.design,
  message: c.message,
  senderName: c.sender?.name,
  recipientName: c.recipient?.name,
  expiresAt: c.expiresAt,
  tour: c.tour ? { _id: c.tour._id || c.tour, name: c.tourName || c.tour.name, slug: c.tour.slug, tourCode: c.tour.tourCode } : undefined,
  travelers: c.travelers,
});

/* ─────────────────────── PUBLIC ─────────────────────── */
exports.getConfig = (req, res) =>
  ok(res, {
    ...CONFIG,
    designs: Object.entries(THEMES).map(([key, t]) => ({ key, ...t })),
  });

exports.checkout = catchAsync(async (req, res, next) => {
  const b = req.body || {};
  const kind = b.kind === "tour" ? "tour" : "value";

  let amount;
  let tour;
  let travelers = 1;
  if (kind === "value") {
    amount = svc.round2(b.amount);
    if (!Number.isFinite(amount) || amount < CONFIG.min || amount > CONFIG.max) {
      return next(new AppError(`Gift card amount must be between $${CONFIG.min} and $${CONFIG.max}`, 400));
    }
  } else {
    tour = await Tour.findById(b.tourId).select("name price isActive slug tourCode");
    if (!tour || tour.isActive === false) return next(new AppError("That adventure is not available for gifting", 404));
    if (!tour.price?.amount) return next(new AppError("This adventure has no price set yet", 400));
    travelers = Math.max(1, Math.min(CONFIG.maxTravelers, parseInt(b.travelers, 10) || 1));
    amount = svc.round2(tour.price.amount * travelers);
  }

  const user = req.user;
  const sender = {
    user: user?._id,
    name: clean(b.sender?.name || user?.name, 100),
    email: clean(b.sender?.email || user?.email, 200).toLowerCase(),
  };
  if (!sender.name) return next(new AppError("Please tell us your name", 400));
  if (!emailRx.test(sender.email)) return next(new AppError("Please provide a valid email address for the receipt", 400));

  const mode = ["now", "scheduled", "self"].includes(b.deliveryMode) ? b.deliveryMode : "now";
  const recipient = { name: clean(b.recipient?.name, 100), email: clean(b.recipient?.email, 200).toLowerCase() };
  if (mode !== "self") {
    if (!recipient.name) return next(new AppError("Please tell us who the gift is for", 400));
    if (!emailRx.test(recipient.email)) return next(new AppError("Please provide a valid email address for the recipient", 400));
  }

  let deliveryDate;
  if (mode === "scheduled") {
    const d = new Date(`${String(b.deliveryDate).slice(0, 10)}T08:00:00.000Z`);
    if (isNaN(d)) return next(new AppError("Please choose a delivery date", 400));
    if (d.getTime() > Date.now() + 366 * 86400000) return next(new AppError("Delivery can be scheduled up to a year ahead", 400));
    deliveryDate = d;
  }

  const card = await GiftCard.create({
    kind,
    amount,
    balance: amount,
    currency: CONFIG.currency,
    tour: tour?._id,
    tourName: tour?.name,
    travelers,
    design: b.design && THEMES[b.design] ? b.design : "adventure",
    message: clean(b.message, 600),
    sender,
    recipient: mode === "self" ? undefined : recipient,
    deliveryMode: mode,
    deliveryDate,
    accessToken: crypto.randomBytes(24).toString("hex"),
    status: "pending_payment",
    payment: { method: "paypal", status: "pending" },
  });

  const withToken = await GiftCard.findById(card._id).select("+accessToken");
  ok(res, { giftCard: { _id: card._id, amount, currency: card.currency, kind, accessToken: withToken.accessToken, tourName: card.tourName } }, 201);
});

exports.capture = catchAsync(async (req, res, next) => {
  const { orderId, token } = req.body;
  if (!orderId) return next(new AppError("Missing PayPal order id", 400));
  const card = await GiftCard.findById(req.params.id).select("+accessToken");
  if (!card) return next(new AppError("Gift card order not found", 404));

  const tokenOk =
    (token && card.accessToken && token.length === card.accessToken.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(card.accessToken))) ||
    (req.user && card.sender.user && String(card.sender.user) === String(req.user._id));
  if (!tokenOk) return next(new AppError("You are not allowed to complete this order", 403));

  if (card.status === "active" || card.status === "redeemed") {
    return ok(res, { giftCard: publicCard(card), alreadyActive: true });
  }
  if (card.status !== "pending_payment") return next(new AppError("This order can no longer be completed", 400));

  let captured;
  try {
    captured = await svc.capturePayPalOrder(orderId);
  } catch (err) {
    console.error("[GiftCards] PayPal capture error", err.details || err.message);
    return next(new AppError("We couldn't confirm your payment. You have not been charged for a gift card — please try again.", 400));
  }
  if (await GiftCard.exists({ "payment.transactionId": captured.id })) {
    return next(new AppError("This payment has already been used", 400));
  }
  if (Math.abs(captured.amount - card.amount) > 0.009 || captured.currency !== card.currency) {
    console.error(`[GiftCards] Amount mismatch for ${card._id}: expected ${card.amount} ${card.currency}, got ${captured.amount} ${captured.currency}`);
    return next(new AppError("Payment amount did not match the gift card. Please contact support with your PayPal receipt.", 400));
  }

  card.code = await svc.generateCode();
  card.status = "active";
  card.activatedAt = new Date();
  card.expiresAt = svc.addMonths(new Date(), CONFIG.validityMonths);
  card.payment = { method: "paypal", transactionId: captured.id, status: "paid", paidAt: new Date() };
  card.ledger.push({ type: "purchase", amount: card.amount, balanceAfter: card.amount, note: "Purchased online" });

  const sendNow = card.deliveryMode === "self" || card.deliveryMode === "now" || (card.deliveryDate && card.deliveryDate <= new Date());
  card.deliveryStatus = sendNow ? "pending" : "scheduled";
  await card.save();

  // fire-and-forget side effects
  (async () => {
    try {
      if (sendNow) await svc.deliverGiftCard(card);
      await svc.sendGiftCardReceipt(card);
      const sender = await crm.captureLeadSafe(
        { name: card.sender.name, email: card.sender.email, user: card.sender.user, source: "gift_card", dealValue: card.amount, tags: ["gift-buyer"] },
        { activitySubject: `Purchased a ${svc.money(card.amount)} gift card` }
      );
      if (sender?.lead) {
        require("../services/crm/automationEngine").fireTrigger("gift_card_purchased", sender.lead, { amount: card.amount, giftCard: card._id });
      }
      if (card.recipient?.email && card.deliveryMode !== "self") {
        await crm.captureLeadSafe(
          { name: card.recipient.name, email: card.recipient.email, source: "gift_recipient", tags: ["gift-recipient"], subscribed: false, notes: `Received a ${svc.money(card.amount)} gift card from ${card.sender.name}` },
          { silent: true, activitySubject: `Was sent a gift card by ${card.sender.name}` }
        );
      }
    } catch (err) {
      console.error("[GiftCards] post-purchase tasks failed:", err.message);
    }
  })();

  ok(res, { giftCard: { ...publicCard(card), deliveryMode: card.deliveryMode, deliveryDate: card.deliveryDate, recipientEmail: card.recipient?.email, senderEmail: card.sender.email } });
});

exports.check = catchAsync(async (req, res, next) => {
  const code = svc.normaliseCode(req.params.code);
  const card = await GiftCard.findOne({ code }).populate("tour", "name slug tourCode");
  if (!card || card.status === "pending_payment") return next(new AppError("We couldn't find a gift card with that code", 404));
  ok(res, { giftCard: publicCard(card) });
});

exports.mine = catchAsync(async (req, res) => {
  const email = req.user.email.toLowerCase();
  const [sent, received] = await Promise.all([
    GiftCard.find({ $or: [{ "sender.user": req.user._id }, { "sender.email": email }], status: { $ne: "pending_payment" } }).sort("-createdAt").populate("tour", "name slug tourCode"),
    GiftCard.find({ "recipient.email": email, status: { $ne: "pending_payment" }, deliveryStatus: "sent" }).sort("-createdAt").populate("tour", "name slug tourCode"),
  ]);
  ok(res, {
    sent: sent.map((c) => ({ ...publicCard(c), _id: c._id, recipientEmail: c.recipient?.email, deliveryStatus: c.deliveryStatus, deliveryDate: c.deliveryDate, deliveryMode: c.deliveryMode, createdAt: c.createdAt })),
    received: received.map((c) => ({ ...publicCard(c), _id: c._id, createdAt: c.createdAt })),
  });
});

exports.resendMine = catchAsync(async (req, res, next) => {
  const card = await GiftCard.findOne({ _id: req.params.id, "sender.user": req.user._id });
  if (!card || card.status !== "active") return next(new AppError("Gift card not found", 404));
  if (card.deliveryCount >= 5) return next(new AppError("This gift card has been re-sent too many times. Please contact support.", 429));
  const r = await svc.deliverGiftCard(card);
  if (!r.ok) return next(new AppError("Email could not be sent. Please try again later.", 502));
  ok(res, { sent: true });
});

/** Apply a gift card against a booking's outstanding payment (authenticated) */
exports.apply = catchAsync(async (req, res, next) => {
  const { bookingId } = req.body;
  const code = svc.normaliseCode(req.body.code);
  if (!code || !bookingId) return next(new AppError("Please provide a gift card code", 400));

  const [card, booking] = await Promise.all([GiftCard.findOne({ code }), Booking.findById(bookingId).populate("tour", "name")]);
  if (!card) return next(new AppError("We couldn't find a gift card with that code", 404));
  if (!booking) return next(new AppError("Booking not found", 404));
  if (booking.user.toString() !== String(req.user._id) && req.user.role !== "admin") return next(new AppError("You can only apply gift cards to your own bookings", 403));
  if (booking.status === "cancelled") return next(new AppError("This booking has been cancelled", 400));

  const problem = svc.cardUsability(card);
  if (problem) return next(new AppError(problem, 400));
  if (card.tour && String(card.tour) !== String(booking.tour._id || booking.tour)) {
    return next(new AppError(`This gift card can only be used for ${card.tourName || "its specific adventure"}`, 400));
  }
  if (card.currency !== booking.price.currency) return next(new AppError("This gift card's currency doesn't match the booking", 400));
  if (booking.payment.transactions.some((t) => t.gateway === "gift_card" && t.gatewayResponse?.giftCardId === String(card._id) && t.status === "completed")) {
    return next(new AppError("This gift card has already been applied to this booking", 400));
  }

  const paidSoFar = booking.payment.transactions.reduce((s, t) => (t.status === "completed" ? s + t.amount : s), 0);
  const outstanding = svc.round2(booking.price.totalPrice - paidSoFar);
  if (outstanding <= 0) return next(new AppError("This booking is already fully paid", 400));

  const requested = req.body.amount !== undefined ? svc.round2(req.body.amount) : outstanding;
  const dueNow = Math.min(outstanding, requested > 0 ? requested : outstanding);
  const toApply = svc.round2(Math.min(card.balance, dueNow));
  if (toApply <= 0) return next(new AppError("Nothing to apply", 400));

  const updated = await svc.debitCard(card, toApply, { booking: booking._id, bookingReference: booking.bookingReference, by: req.user._id, note: `Applied to ${booking.bookingReference}` });
  if (!updated) return next(new AppError("This gift card's balance just changed. Please try again.", 409));

  booking.payment.transactions.push({
    transactionId: `GC-${card.code.slice(-9)}-${Date.now().toString(36).toUpperCase()}`,
    amount: toApply,
    currency: booking.price.currency,
    status: "completed",
    paymentDate: new Date(),
    gateway: "gift_card",
    gatewayResponse: { giftCardId: String(card._id), codeSuffix: card.code.slice(-4) },
  });
  if (!booking.payment.method || booking.payment.method === "paypal") {
    // keep original method unless nothing else has been paid
    if (paidSoFar === 0) booking.payment.method = "gift_card";
  }

  const remainingDue = svc.round2(dueNow - toApply);
  const totalPaid = svc.round2(paidSoFar + toApply);
  const fullyCovered = remainingDue <= 0;
  let confirmed = false;
  if (fullyCovered) {
    booking.payment.status = totalPaid >= booking.price.totalPrice ? "paid" : "partially_paid";
    if (booking.status === "pending") booking.status = "confirmed";
    confirmed = true;
  }
  await booking.save({ validateBeforeSave: false });

  if (!card.redeemedBy.some((u) => String(u) === String(req.user._id))) {
    await GiftCard.updateOne({ _id: card._id }, { $addToSet: { redeemedBy: req.user._id } });
  }
  if (!card.firstRedeemedAt) svc.sendGiftCardRedeemedNotice(updated, booking.tour?.name).catch(() => {});

  if (confirmed) {
    booking.sendConfirmationEmail();
    try {
      const u = await User.findById(booking.user);
      if (u) crm.recordBookingForUser(u, booking, booking.tour);
      await require("../models/AbandonedCheckout").updateMany({ user: booking.user, tour: booking.tour._id || booking.tour, startDate: booking.startDate, status: "pending" }, { status: "completed" });
    } catch (err) {
      console.error("[GiftCards] post-redeem sync failed:", err.message);
    }
  }

  ok(res, {
    applied: toApply,
    remainingDue,
    fullyCovered,
    card: { code: updated.code, balance: updated.balance, status: updated.status },
    booking: { _id: booking._id, status: booking.status, paymentStatus: booking.payment.status },
  });
});

/* ─────────────────────── ADMIN ─────────────────────── */
const rx = (s) => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

exports.adminList = catchAsync(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, parseInt(req.query.limit, 10) || 20);
  const q = {};
  q.status = req.query.status && req.query.status !== "all" ? req.query.status : { $ne: "pending_payment" };
  if (req.query.kind) q.kind = req.query.kind;
  if (req.query.delivery) q.deliveryStatus = req.query.delivery;
  if (req.query.partial === "true") Object.assign(q, { status: "active", $expr: { $lt: ["$balance", "$amount"] } });
  if (req.query.expiringSoon === "true") Object.assign(q, { status: "active", expiresAt: { $lte: new Date(Date.now() + 30 * 86400000) } });
  if (req.query.search) {
    const r = rx(req.query.search);
    q.$or = [{ code: r }, { "sender.name": r }, { "sender.email": r }, { "recipient.name": r }, { "recipient.email": r }];
  }
  const sortMap = { newest: "-createdAt", oldest: "createdAt", amount: "-amount", balance: "-balance", expiry: "expiresAt" };
  const [cards, total] = await Promise.all([
    GiftCard.find(q).sort(sortMap[req.query.sort] || "-createdAt").skip((page - 1) * limit).limit(limit).populate("tour", "name slug"),
    GiftCard.countDocuments(q),
  ]);
  ok(res, { giftCards: cards }, 200, { total, page, pages: Math.ceil(total / limit) });
});

exports.adminStats = catchAsync(async (req, res) => {
  const paid = { "payment.status": "paid", "payment.method": "paypal" };
  const [sold, liability, redeemed, monthly, byStatus, byDesign, pendingDelivery, failedDelivery, expiringSoon, expiredValue] = await Promise.all([
    GiftCard.aggregate([{ $match: paid }, { $group: { _id: null, count: { $sum: 1 }, value: { $sum: "$amount" } } }]),
    GiftCard.aggregate([{ $match: { status: "active" } }, { $group: { _id: null, count: { $sum: 1 }, value: { $sum: "$balance" } } }]),
    GiftCard.aggregate([{ $unwind: "$ledger" }, { $match: { "ledger.type": "redeem" } }, { $group: { _id: null, value: { $sum: { $abs: "$ledger.amount" } }, count: { $sum: 1 } } }]),
    GiftCard.aggregate([
      { $match: { ...paid, createdAt: { $gte: new Date(Date.now() - 365 * 86400000) } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, count: { $sum: 1 }, value: { $sum: "$amount" } } },
      { $sort: { _id: 1 } },
    ]),
    GiftCard.aggregate([{ $match: { status: { $ne: "pending_payment" } } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    GiftCard.aggregate([{ $match: { status: { $ne: "pending_payment" } } }, { $group: { _id: "$design", count: { $sum: 1 }, value: { $sum: "$amount" } } }, { $sort: { count: -1 } }]),
    GiftCard.countDocuments({ status: "active", deliveryStatus: "scheduled" }),
    GiftCard.countDocuments({ status: "active", deliveryStatus: "failed" }),
    GiftCard.countDocuments({ status: "active", expiresAt: { $lte: new Date(Date.now() + 30 * 86400000), $gt: new Date() } }),
    GiftCard.aggregate([{ $match: { status: "expired" } }, { $group: { _id: null, value: { $sum: { $ifNull: ["$expiredBalance", 0] } } } }]),
  ]);
  ok(res, {
    sold: sold[0] || { count: 0, value: 0 },
    liability: liability[0] || { count: 0, value: 0 },
    redeemed: redeemed[0] || { count: 0, value: 0 },
    monthly,
    byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
    byDesign,
    pendingDelivery,
    failedDelivery,
    expiringSoon,
    expiredValue: expiredValue[0]?.value || 0,
  });
});

exports.adminGet = catchAsync(async (req, res, next) => {
  const card = await GiftCard.findById(req.params.id).populate("tour", "name slug tourCode").populate("ledger.by", "name").populate("redeemedBy", "name email").populate("issuedBy", "name");
  if (!card) return next(new AppError("Gift card not found", 404));
  ok(res, { giftCard: card });
});

exports.adminIssue = catchAsync(async (req, res, next) => {
  const b = req.body;
  let amount = svc.round2(b.amount);
  let tour;
  let travelers = 1;
  const kind = b.kind === "tour" ? "tour" : "value";
  if (kind === "tour") {
    tour = await Tour.findById(b.tourId).select("name price");
    if (!tour) return next(new AppError("Tour not found", 404));
    travelers = Math.max(1, parseInt(b.travelers, 10) || 1);
    if (!amount) amount = svc.round2((tour.price?.amount || 0) * travelers);
  }
  if (!Number.isFinite(amount) || amount < 1 || amount > 50000) return next(new AppError("Enter a valid amount (1 – 50,000)", 400));
  const mode = ["now", "scheduled", "self"].includes(b.deliveryMode) ? b.deliveryMode : "now";
  if (mode !== "self" && !emailRx.test(clean(b.recipient?.email).toLowerCase())) return next(new AppError("Recipient email is required", 400));
  const months = Math.min(120, Math.max(1, parseInt(b.validityMonths, 10) || CONFIG.validityMonths));

  const card = await GiftCard.create({
    code: await svc.generateCode(),
    kind,
    amount,
    balance: amount,
    currency: CONFIG.currency,
    tour: tour?._id,
    tourName: tour?.name,
    travelers,
    design: b.design && THEMES[b.design] ? b.design : "adventure",
    message: clean(b.message, 600),
    sender: { name: clean(b.senderName, 100) || "Nothing but Adventures", email: req.user.email },
    recipient: mode === "self" ? undefined : { name: clean(b.recipient?.name, 100), email: clean(b.recipient?.email, 200).toLowerCase() },
    deliveryMode: mode,
    deliveryDate: mode === "scheduled" ? new Date(`${String(b.deliveryDate).slice(0, 10)}T08:00:00.000Z`) : undefined,
    deliveryStatus: mode === "scheduled" ? "scheduled" : "pending",
    status: "active",
    activatedAt: new Date(),
    expiresAt: svc.addMonths(new Date(), months),
    payment: { method: "complimentary", status: "paid", paidAt: new Date() },
    adminNotes: clean(b.note, 1000),
    issuedBy: req.user._id,
    ledger: [{ type: "purchase", amount, balanceAfter: amount, by: req.user._id, note: b.note ? `Complimentary: ${clean(b.note, 200)}` : "Complimentary card issued by admin" }],
  });
  if (mode !== "scheduled") await svc.deliverGiftCard(card);
  ok(res, { giftCard: card }, 201);
});

exports.adminResend = catchAsync(async (req, res, next) => {
  const card = await GiftCard.findById(req.params.id);
  if (!card || card.status === "pending_payment") return next(new AppError("Gift card not found", 404));
  const to = req.body.to ? clean(req.body.to).toLowerCase() : undefined;
  if (to && !emailRx.test(to)) return next(new AppError("Invalid email address", 400));
  if (to && !req.body.keepRecipient && card.recipient) card.recipient.email = to;
  const r = await svc.deliverGiftCard(card, { to });
  if (!r.ok) return next(new AppError(`Email failed: ${r.error}`, 502));
  ok(res, { giftCard: card });
});

exports.adminUpdate = catchAsync(async (req, res, next) => {
  const card = await GiftCard.findById(req.params.id);
  if (!card) return next(new AppError("Gift card not found", 404));
  if (req.body.adminNotes !== undefined) card.adminNotes = clean(req.body.adminNotes, 1000);
  if (req.body.recipient) {
    card.recipient = { name: clean(req.body.recipient.name, 100), email: clean(req.body.recipient.email, 200).toLowerCase() };
  }
  if (req.body.deliveryDate && card.deliveryStatus !== "sent") {
    card.deliveryDate = new Date(`${String(req.body.deliveryDate).slice(0, 10)}T08:00:00.000Z`);
    card.deliveryMode = "scheduled";
    card.deliveryStatus = "scheduled";
  }
  await card.save();
  ok(res, { giftCard: card });
});

exports.adminAdjust = catchAsync(async (req, res, next) => {
  const delta = svc.round2(req.body.delta);
  const reason = clean(req.body.reason, 300);
  if (!Number.isFinite(delta) || delta === 0) return next(new AppError("Enter a non-zero amount", 400));
  if (!reason) return next(new AppError("A reason is required for balance adjustments", 400));
  const card = await GiftCard.findById(req.params.id);
  if (!card || ["pending_payment", "cancelled"].includes(card.status)) return next(new AppError("This card can't be adjusted", 400));
  const next_ = svc.round2(card.balance + delta);
  if (next_ < 0) return next(new AppError("Balance can't go below zero", 400));
  card.balance = next_;
  if (next_ > card.amount) card.amount = next_;
  if (next_ === 0) card.status = "redeemed";
  else if (card.status === "redeemed") card.status = "active";
  card.ledger.push({ type: "adjust", amount: delta, balanceAfter: next_, by: req.user._id, note: reason });
  await card.save();
  ok(res, { giftCard: card });
});

exports.adminExtend = catchAsync(async (req, res, next) => {
  const days = Math.min(1825, parseInt(req.body.days, 10) || 0);
  if (days < 1) return next(new AppError("Choose how many days to extend by", 400));
  const card = await GiftCard.findById(req.params.id);
  if (!card || ["pending_payment", "cancelled"].includes(card.status)) return next(new AppError("This card can't be extended", 400));
  const base = card.expiresAt && card.expiresAt > new Date() ? card.expiresAt : new Date();
  card.expiresAt = new Date(base.getTime() + days * 86400000);
  card.expiryReminderSentAt = undefined;
  if (card.status === "expired" && card.balance > 0) card.status = "active";
  card.ledger.push({ type: "extend", amount: 0, balanceAfter: card.balance, by: req.user._id, note: `Extended by ${days} days` });
  await card.save();
  ok(res, { giftCard: card });
});

exports.adminCancel = catchAsync(async (req, res, next) => {
  const card = await GiftCard.findById(req.params.id);
  if (!card || ["pending_payment", "cancelled"].includes(card.status)) return next(new AppError("This card can't be cancelled", 400));
  const reason = clean(req.body.reason, 300) || "Cancelled by admin";
  const refundAmount = svc.round2(card.balance);
  let refunded = false;
  if (req.body.refund && card.payment.method === "paypal" && card.payment.transactionId && refundAmount > 0) {
    try {
      await svc.refundPayPalCapture(card.payment.transactionId, refundAmount, card.currency);
      refunded = true;
    } catch (err) {
      return next(new AppError(`PayPal refund failed: ${err.message}. The card was not cancelled.`, 502));
    }
  }
  card.ledger.push({ type: "cancel", amount: -card.balance, balanceAfter: 0, by: req.user._id, note: refunded ? `${reason} — refunded ${svc.money(refundAmount)} via PayPal` : reason });
  card.balance = 0;
  card.status = "cancelled";
  if (refunded && refundAmount >= card.amount) card.payment.status = "refunded";
  await card.save();
  ok(res, { giftCard: card, refunded, refundAmount: refunded ? refundAmount : 0 });
});

exports.adminExport = catchAsync(async (req, res) => {
  const cards = await GiftCard.find({ status: { $ne: "pending_payment" } }).sort("-createdAt").limit(20000);
  const cell = (v) => {
    if (v === undefined || v === null) return "";
    let s = v instanceof Date ? v.toISOString() : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const cols = ["code", "status", "kind", "amount", "balance", "currency", "tourName", "sender", "senderEmail", "recipient", "recipientEmail", "deliveryMode", "deliveryStatus", "deliveryDate", "activatedAt", "expiresAt", "paymentMethod"];
  const rows = cards.map((c) =>
    [c.code, c.status, c.kind, c.amount, c.balance, c.currency, c.tourName, c.sender?.name, c.sender?.email, c.recipient?.name, c.recipient?.email, c.deliveryMode, c.deliveryStatus, c.deliveryDate, c.activatedAt, c.expiresAt, c.payment?.method].map(cell).join(",")
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="gift-cards-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send([cols.join(","), ...rows].join("\n"));
});

/* ─────────────────────── BACKGROUND JOBS ─────────────────────── */
exports.deliverScheduledGiftCards = async () => {
  for (let i = 0; i < 50; i++) {
    const card = await GiftCard.findOneAndUpdate(
      { status: "active", deliveryStatus: "scheduled", deliveryDate: { $lte: new Date() } },
      { $set: { deliveryStatus: "pending" } },
      { new: true }
    );
    if (!card) break;
    await svc.deliverGiftCard(card);
  }
};

exports.expireGiftCards = async () => {
  const now = new Date();
  const expiring = await GiftCard.find({ status: "active", expiresAt: { $lt: now } });
  for (const c of expiring) {
    c.status = "expired";
    c.expiredBalance = c.balance;
    c.ledger.push({ type: "expire", amount: -c.balance, balanceAfter: 0, note: "Expired" });
    c.balance = 0;
    await c.save();
  }
  // 30-day reminders (only if unspent balance remains)
  const soon = await GiftCard.find({ status: "active", balance: { $gt: 0 }, deliveryStatus: "sent", expiresAt: { $gt: now, $lte: new Date(now.getTime() + 30 * 86400000) }, expiryReminderSentAt: { $exists: false } }).limit(100);
  for (const c of soon) {
    await svc.sendGiftCardExpiryReminder(c);
    c.expiryReminderSentAt = new Date();
    await c.save();
  }
  // abandoned checkouts: drop unpaid orders after 48h
  await GiftCard.deleteMany({ status: "pending_payment", createdAt: { $lt: new Date(now.getTime() - 48 * 3600000) } });
};
