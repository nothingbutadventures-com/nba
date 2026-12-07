/**
 * CRM mailer: generic transactional/marketing sender + merge-tag rendering
 * + signed tracking/unsubscribe links.
 */
const nodemailer = require("nodemailer");
const crypto = require("crypto");

const SITE_NAME = process.env.SITE_NAME || "Nothing But Adventures";

const secret = () => process.env.JWT_SECRET || "crm-dev-secret";
const clientUrl = () => (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");
const apiPublicUrl = () =>
  (process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 3001}`).replace(/\/$/, "") + "/api/v1";

let transporter;
const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.GMAIL_EMAIL, pass: process.env.GMAIL_APP_PASSWORD },
    });
  }
  return transporter;
};

const sign = (value) =>
  crypto.createHmac("sha256", secret()).update(String(value)).digest("hex").slice(0, 32);

const verifySig = (value, sig) => {
  if (!sig) return false;
  const expected = sign(value);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(sig)));
  } catch {
    return false;
  }
};

const escapeHtml = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const unsubscribeUrl = (leadId) => `${apiPublicUrl()}/crm/public/unsubscribe/${leadId}?sig=${sign("unsub:" + leadId)}`;

const trackedLink = (recipientId, url) => {
  const encoded = Buffer.from(url).toString("base64url");
  return `${apiPublicUrl()}/crm/public/track/click/${recipientId}?u=${encoded}&sig=${sign(recipientId + ":" + encoded)}`;
};

const trackingPixel = (recipientId) =>
  `<img src="${apiPublicUrl()}/crm/public/track/open/${recipientId}.gif" width="1" height="1" alt="" style="display:none" />`;

/** Replace {{merge}} tags using lead data (supports lead.*, custom.*, trigger.*). Values are HTML-escaped. */
const render = (template = "", lead = {}, extra = {}) => {
  const expr = require("./expr");
  const ctx = { lead: expr.leadContext(lead), unsubscribeUrl: lead._id ? unsubscribeUrl(lead._id) : "#", ...extra };
  if (!ctx.lead.name) ctx.lead.name = "there";
  if (!ctx.lead.firstName) ctx.lead.firstName = "there";
  return expr.renderTemplate(template, ctx, { html: true });
};

/** Wrap raw body in a branded shell */
const wrap = (body, { preheader = "", footer = "" } = {}) => `
<div style="background:#f4f4f4;padding:24px 12px;font-family:'Segoe UI',Arial,sans-serif;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
    <div style="background:#1A1A1A;padding:20px 28px;">
      <span style="color:#ffffff;font-size:18px;font-weight:600;letter-spacing:.2px;">${escapeHtml(SITE_NAME)}</span>
    </div>
    <div style="padding:28px;color:#3F3F42;font-size:15px;line-height:1.65;">${body}</div>
    <div style="background:#fafafa;padding:16px 28px;border-top:1px solid #eee;color:#9ca3af;font-size:12px;text-align:center;">
      ${footer}
    </div>
  </div>
</div>`;

const sendEmail = async ({ to, subject, html, fromName }) => {
  if (!process.env.GMAIL_EMAIL || !process.env.GMAIL_APP_PASSWORD) {
    return { ok: false, error: "Email is not configured (GMAIL_EMAIL / GMAIL_APP_PASSWORD missing)" };
  }
  try {
    await getTransporter().sendMail({
      from: `"${fromName || SITE_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to,
      subject,
      html,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
};

module.exports = {
  SITE_NAME,
  clientUrl,
  apiPublicUrl,
  sign,
  verifySig,
  escapeHtml,
  unsubscribeUrl,
  trackedLink,
  trackingPixel,
  render,
  wrap,
  sendEmail,
};
