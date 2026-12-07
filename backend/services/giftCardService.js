const crypto = require("crypto");
const GiftCard = require("../models/GiftCard");
const mailer = require("./crm/mailer");

const { escapeHtml: esc } = mailer;

const CONFIG = {
  currency: "USD",
  presets: [100, 250, 500, 1000, 2500],
  min: 25,
  max: 10000,
  maxTravelers: 10,
  validityMonths: parseInt(process.env.GIFT_CARD_VALIDITY_MONTHS, 10) || 24,
};

const THEMES = {
  adventure: { from: "#254B02", to: "#1A1A1A", ink: "#f4ecd9", label: "Adventure" },
  birthday: { from: "#FF8F5F", to: "#b4442d", ink: "#ffffff", label: "Birthday" },
  wedding: { from: "#f4ecd9", to: "#d9c9a3", ink: "#1A1A1A", label: "Wedding" },
  anniversary: { from: "#7a2e3a", to: "#3b1219", ink: "#f4ecd9", label: "Anniversary" },
  thankyou: { from: "#2f5d62", to: "#17343a", ink: "#ffffff", label: "Thank you" },
  graduation: { from: "#242239", to: "#0f0e1a", ink: "#f4ecd9", label: "Graduation" },
  holiday: { from: "#0f4c3a", to: "#7a1f1f", ink: "#ffffff", label: "Holiday" },
};

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
const randomChunk = (n) => Array.from(crypto.randomBytes(n), (b) => ALPHABET[b % ALPHABET.length]).join("");

const generateCode = async () => {
  for (let i = 0; i < 10; i++) {
    const code = `NBA-${randomChunk(4)}-${randomChunk(4)}-${randomChunk(4)}`;
    if (!(await GiftCard.exists({ code }))) return code;
  }
  throw new Error("Could not generate a unique gift card code");
};

const normaliseCode = (raw = "") => {
  const c = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length === 15 && c.startsWith("NBA")) return `NBA-${c.slice(3, 7)}-${c.slice(7, 11)}-${c.slice(11, 15)}`;
  return String(raw).trim().toUpperCase();
};

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const money = (n, cur = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
const fmtDate = (d) => new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
const addMonths = (d, m) => {
  const x = new Date(d);
  x.setMonth(x.getMonth() + m);
  return x;
};

/* ─────────────── PayPal ─────────────── */
const paypalBase = () => (process.env.PAYPAL_MODE === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");

const paypalToken = async () => {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_SECRET}`).toString("base64");
  const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${auth}` },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error("Failed to authenticate with PayPal");
  return (await res.json()).access_token;
};

const capturePayPalOrder = async (orderId) => {
  const token = await paypalToken();
  const res = await fetch(`${paypalBase()}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok || data.status !== "COMPLETED") {
    const err = new Error("Payment capture failed");
    err.details = data;
    throw err;
  }
  const capture = data.purchase_units?.[0]?.payments?.captures?.[0];
  return { id: capture.id, amount: parseFloat(capture.amount.value), currency: capture.amount.currency_code };
};

const refundPayPalCapture = async (captureId, amount, currency) => {
  const token = await paypalToken();
  const res = await fetch(`${paypalBase()}/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ amount: { value: amount.toFixed(2), currency_code: currency } }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "PayPal refund failed");
  return data;
};

/* ─────────────── Emails ─────────────── */
const cardBlock = (card) => {
  const t = THEMES[card.design] || THEMES.adventure;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:20px;overflow:hidden;background:${t.from};background-image:linear-gradient(135deg,${t.from},${t.to});">
    <tr><td style="padding:28px 28px 8px;color:${t.ink};">
      <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;opacity:.8;">Gift card · ${esc(t.label)}</div>
      <div style="font-size:20px;font-weight:600;margin-top:4px;">Nothing but Adventures</div>
    </td></tr>
    <tr><td style="padding:20px 28px;color:${t.ink};">
      <div style="font-size:44px;font-weight:300;line-height:1;">${esc(money(card.amount, card.currency))}</div>
      ${card.kind === "tour" ? `<div style="margin-top:8px;font-size:14px;opacity:.9;">${esc(card.tourName || "Adventure")} · ${card.travelers} traveller${card.travelers > 1 ? "s" : ""}</div>` : `<div style="margin-top:8px;font-size:14px;opacity:.9;">Redeemable on any adventure</div>`}
    </td></tr>
    <tr><td style="padding:0 28px 28px;color:${t.ink};">
      <div style="display:inline-block;background:rgba(255,255,255,.16);border:1px dashed rgba(255,255,255,.5);border-radius:10px;padding:10px 16px;font-family:'Courier New',monospace;font-size:17px;letter-spacing:2px;">${esc(card.code)}</div>
    </td></tr>
  </table>`;
};

const button = (href, label, bg = "#1A1A1A") =>
  `<a href="${href}" style="display:inline-block;background:${bg};color:#ffffff;padding:13px 28px;border-radius:999px;text-decoration:none;font-weight:600;font-size:15px;">${esc(label)}</a>`;

const redeemUrl = (card) => `${mailer.clientUrl()}/gift-cards/redeem?code=${encodeURIComponent(card.code)}`;

const sendGiftCardToRecipient = async (card, { to } = {}) => {
  const target = to || (card.deliveryMode === "self" ? card.sender.email : card.recipient.email);
  if (!target) return { ok: false, error: "No recipient email" };
  const forSelf = card.deliveryMode === "self";
  const greeting = forSelf ? `Hi ${esc(card.sender.name.split(" ")[0])},` : `Hi ${esc((card.recipient.name || "there").split(" ")[0])},`;
  const body = `
    <p style="margin:0 0 6px;font-size:15px;">${greeting}</p>
    <h2 style="margin:0 0 18px;color:#1A1A1A;font-weight:500;font-size:26px;line-height:1.25;">${
      forSelf ? "Your gift card is ready" : `<strong style="font-weight:600">${esc(card.sender.name)}</strong> sent you the gift of adventure`
    }</h2>
    ${card.message && !forSelf ? `<div style="background:#f4ecd9;border-radius:12px;padding:16px 18px;margin:0 0 20px;color:#3F3F42;font-style:italic;">“${esc(card.message)}”<div style="font-style:normal;font-size:13px;margin-top:8px;color:#6b7280;">— ${esc(card.sender.name)}</div></div>` : ""}
    ${cardBlock(card)}
    <p style="margin:22px 0 6px;">Use it towards any ${card.kind === "tour" ? "departure of this adventure" : "small-group adventure"} — just enter the code at checkout. ${card.expiresAt ? `Valid until <strong>${esc(fmtDate(card.expiresAt))}</strong>.` : ""}</p>
    <p style="text-align:center;margin:26px 0 8px;">${button(redeemUrl(card), "Redeem your gift", "#254B02")}</p>
    <p style="text-align:center;font-size:13px;color:#6b7280;margin:6px 0 0;"><a href="${mailer.clientUrl()}/trips" style="color:#254B02;">Browse adventures</a></p>`;
  const html = mailer.wrap(body, {
    preheader: forSelf ? "Your gift card code is inside." : `${card.sender.name} sent you a gift card`,
    footer: `${esc(mailer.SITE_NAME)} · Keep this email safe — anyone with the code can redeem it.`,
  });
  return mailer.sendEmail({
    to: target,
    subject: forSelf ? `Your Nothing but Adventures gift card (${money(card.amount, card.currency)})` : `${card.sender.name} sent you a ${money(card.amount, card.currency)} adventure gift card`,
    html,
  });
};

const sendGiftCardReceipt = async (card) => {
  const forSelf = card.deliveryMode === "self";
  const scheduled = card.deliveryMode === "scheduled" && card.deliveryDate && card.deliveryDate > new Date();
  const body = `
    <p style="margin:0 0 6px;">Hi ${esc(card.sender.name.split(" ")[0])},</p>
    <h2 style="margin:0 0 16px;color:#1A1A1A;font-weight:500;font-size:24px;">Thank you — your gift is confirmed</h2>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin:0 0 18px;">
      <tr><td style="padding:8px 0;color:#6b7280;">Gift card</td><td style="padding:8px 0;text-align:right;font-weight:600;">${esc(money(card.amount, card.currency))}${card.kind === "tour" ? ` · ${esc(card.tourName || "")}` : ""}</td></tr>
      ${forSelf ? "" : `<tr><td style="padding:8px 0;color:#6b7280;">For</td><td style="padding:8px 0;text-align:right;font-weight:600;">${esc(card.recipient.name || "")} (${esc(card.recipient.email || "")})</td></tr>`}
      <tr><td style="padding:8px 0;color:#6b7280;">Delivery</td><td style="padding:8px 0;text-align:right;font-weight:600;">${forSelf ? "Sent to you" : scheduled ? `Scheduled for ${esc(fmtDate(card.deliveryDate))}` : "Delivered instantly"}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280;">Valid until</td><td style="padding:8px 0;text-align:right;font-weight:600;">${card.expiresAt ? esc(fmtDate(card.expiresAt)) : "—"}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280;">Order ref</td><td style="padding:8px 0;text-align:right;font-family:monospace;">${esc(String(card._id).slice(-8).toUpperCase())}</td></tr>
    </table>
    ${forSelf ? `<p>Your card code has been emailed to you separately.</p>` : `<p>We'll let you know as soon as ${esc(card.recipient.name || "they")} redeem${card.recipient.name ? "s" : ""} it.</p>`}
    <p style="text-align:center;margin:24px 0 0;">${button(`${mailer.clientUrl()}/gift-cards/my`, "View my gift cards")}</p>`;
  return mailer.sendEmail({
    to: card.sender.email,
    subject: `Receipt: ${money(card.amount, card.currency)} gift card`,
    html: mailer.wrap(body, { preheader: "Your gift card purchase is confirmed", footer: esc(mailer.SITE_NAME) }),
  });
};

const sendGiftCardRedeemedNotice = async (card, tourName) => {
  if (!card.sender.email || card.deliveryMode === "self") return;
  const body = `
    <p style="margin:0 0 6px;">Hi ${esc(card.sender.name.split(" ")[0])},</p>
    <h2 style="margin:0 0 14px;color:#1A1A1A;font-weight:500;font-size:24px;">Your gift is on its way to becoming a memory</h2>
    <p>${esc(card.recipient.name || "Your recipient")} just used your ${esc(money(card.amount, card.currency))} gift card${tourName ? ` towards <strong>${esc(tourName)}</strong>` : ""}. Thank you for sharing the adventure.</p>`;
  return mailer.sendEmail({
    to: card.sender.email,
    subject: `${card.recipient.name || "Your recipient"} redeemed your gift card`,
    html: mailer.wrap(body, { footer: esc(mailer.SITE_NAME) }),
  });
};

const sendGiftCardExpiryReminder = async (card) => {
  const target = card.deliveryMode === "self" ? card.sender.email : card.recipient.email;
  if (!target) return;
  const body = `
    <p>Hi ${esc((card.recipient.name || card.sender.name || "there").split(" ")[0])},</p>
    <h2 style="margin:0 0 14px;color:#1A1A1A;font-weight:500;font-size:24px;">Your gift card expires soon</h2>
    <p>You still have <strong>${esc(money(card.balance, card.currency))}</strong> on your gift card, valid until <strong>${esc(fmtDate(card.expiresAt))}</strong>. Don't let it go to waste.</p>
    <p style="text-align:center;margin:24px 0 0;">${button(redeemUrl(card), "Plan my adventure", "#254B02")}</p>`;
  return mailer.sendEmail({ to: target, subject: "Your gift card expires soon", html: mailer.wrap(body, { footer: esc(mailer.SITE_NAME) }) });
};

/* ─────────────── Delivery ─────────────── */
const deliverGiftCard = async (card, opts = {}) => {
  const res = await sendGiftCardToRecipient(card, opts);
  if (res.ok) {
    card.deliveryStatus = "sent";
    card.deliveredAt = new Date();
    card.deliveryError = undefined;
    card.deliveryCount = (card.deliveryCount || 0) + 1;
  } else {
    card.deliveryStatus = "failed";
    card.deliveryError = res.error;
  }
  await card.save();
  return res;
};

/* ─────────────── Redemption ─────────────── */
const cardUsability = (card) => {
  if (!card) return "Gift card not found";
  if (card.status === "pending_payment") return "This gift card has not been activated";
  if (card.status === "cancelled") return "This gift card has been cancelled";
  if (card.status === "redeemed" || card.balance <= 0) return "This gift card has no remaining balance";
  if (card.status === "expired" || (card.expiresAt && card.expiresAt < new Date())) return "This gift card has expired";
  return null;
};

/** Atomically debit a card. Returns the updated card or null if the balance changed underneath us. */
const debitCard = async (card, amount, entry) => {
  const amt = round2(amount);
  const updated = await GiftCard.findOneAndUpdate(
    { _id: card._id, status: "active", balance: { $gte: amt } },
    [
      {
        $set: {
          balance: { $round: [{ $subtract: ["$balance", amt] }, 2] },
          status: { $cond: [{ $lte: [{ $round: [{ $subtract: ["$balance", amt] }, 2] }, 0] }, "redeemed", "$status"] },
          firstRedeemedAt: { $ifNull: ["$firstRedeemedAt", new Date()] },
          ledger: {
            $concatArrays: [
              "$ledger",
              [{ ...entry, type: "redeem", amount: -amt, balanceAfter: { $round: [{ $subtract: ["$balance", amt] }, 2] }, at: new Date() }],
            ],
          },
        },
      },
    ],
    { new: true }
  );
  return updated;
};

module.exports = {
  CONFIG,
  THEMES,
  generateCode,
  normaliseCode,
  round2,
  money,
  addMonths,
  capturePayPalOrder,
  refundPayPalCapture,
  sendGiftCardToRecipient,
  sendGiftCardReceipt,
  sendGiftCardRedeemedNotice,
  sendGiftCardExpiryReminder,
  deliverGiftCard,
  cardUsability,
  debitCard,
};
