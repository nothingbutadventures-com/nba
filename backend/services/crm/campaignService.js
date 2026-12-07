const Campaign = require("../../models/Campaign");
const CampaignRecipient = require("../../models/CampaignRecipient");
const Segment = require("../../models/Segment");
const Lead = require("../../models/Lead");
const leadService = require("./leadService");
const mailer = require("./mailer");

const audienceQuery = async (audience = {}) => {
  let filters = {};
  if (audience.type === "segment" && audience.segment) {
    const seg = await Segment.findById(audience.segment);
    filters = seg?.filters || {};
  } else if (audience.type === "filters") {
    filters = audience.filters || {};
  }
  const q = leadService.buildLeadQuery(filters);
  q.subscribed = true;
  q.email = { $exists: true, $ne: "" };
  return q;
};

const countAudience = async (audience) => Lead.countDocuments(await audienceQuery(audience));

const personalise = (campaign, lead, recipientId) => {
  const rawBody = mailer.render(campaign.html, lead);
  // route every http(s) link through the click tracker (skip unsubscribe + mailto)
  const unsub = mailer.unsubscribeUrl(lead._id);
  const tracked = rawBody.replace(/href="(https?:\/\/[^"]+)"/gi, (m, url) =>
    url.startsWith(unsub.split("?")[0]) || url.includes("/crm/public/unsubscribe/") ? m : `href="${mailer.trackedLink(recipientId, url)}"`
  );
  const footer = `You're receiving this because you joined our adventure community.<br/>
    <a href="${unsub}" style="color:#9ca3af">Unsubscribe</a>`;
  return (
    mailer.wrap(tracked, { preheader: campaign.preheader, footer }) + mailer.trackingPixel(recipientId)
  );
};

const sendOne = async (campaign, recipient) => {
  const lead = await Lead.findById(recipient.lead);
  if (!lead || !lead.subscribed || !lead.email) {
    recipient.status = "failed";
    recipient.error = "Lead unsubscribed or missing email";
    await recipient.save();
    return false;
  }
  const html = personalise(campaign, lead, recipient._id);
  const res = await mailer.sendEmail({
    to: lead.email,
    subject: mailer.render(campaign.subject, lead).replace(/&amp;/g, "&").replace(/&#39;/g, "'"),
    html,
    fromName: campaign.fromName,
  });
  if (res.ok) {
    recipient.status = "sent";
    recipient.sentAt = new Date();
    await recipient.save();
    await Lead.updateOne({ _id: lead._id }, { $inc: { "engagement.emailsSent": 1 }, $set: { lastActivityAt: new Date() } });
    await leadService.logActivity(lead._id, {
      type: "campaign",
      direction: "outbound",
      subject: `Campaign: ${campaign.name}`,
      meta: { campaign: campaign._id },
    });
    return true;
  }
  recipient.status = "failed";
  recipient.error = res.error;
  await recipient.save();
  return false;
};

const sendCampaign = async (campaignId) => {
  const campaign = await Campaign.findOneAndUpdate(
    { _id: campaignId, status: { $in: ["draft", "scheduled"] } },
    { $set: { status: "sending", startedAt: new Date(), lastError: null } },
    { new: true }
  );
  if (!campaign) return null;

  try {
    const leads = await Lead.find(await audienceQuery(campaign.audience)).select("_id email");
    if (!leads.length) {
      campaign.status = "failed";
      campaign.lastError = "Audience is empty";
      await campaign.save();
      return campaign;
    }
    await CampaignRecipient.deleteMany({ campaign: campaign._id });
    await CampaignRecipient.insertMany(
      leads.map((l) => ({ campaign: campaign._id, lead: l._id, email: l.email })),
      { ordered: false }
    );
    campaign.stats = { recipients: leads.length, sent: 0, failed: 0, opened: 0, clicked: 0, unsubscribed: 0 };
    await campaign.save();

    const recipients = await CampaignRecipient.find({ campaign: campaign._id, status: "queued" });
    const BATCH = 5;
    let sent = 0;
    let failed = 0;
    for (let i = 0; i < recipients.length; i += BATCH) {
      const slice = recipients.slice(i, i + BATCH);
      const results = await Promise.all(slice.map((r) => sendOne(campaign, r).catch(() => false)));
      results.forEach((ok) => (ok ? sent++ : failed++));
      await Campaign.updateOne({ _id: campaign._id }, { $set: { "stats.sent": sent, "stats.failed": failed } });
    }

    campaign.status = sent === 0 ? "failed" : "sent";
    campaign.sentAt = new Date();
    campaign.stats.sent = sent;
    campaign.stats.failed = failed;
    if (sent === 0) campaign.lastError = "No emails could be delivered — check email credentials";
    await campaign.save();
  } catch (err) {
    campaign.status = "failed";
    campaign.lastError = err.message;
    await campaign.save();
  }
  return campaign;
};

const processScheduledCampaigns = async () => {
  const due = await Campaign.find({ status: "scheduled", scheduledAt: { $lte: new Date() } }).select("_id");
  for (const c of due) {
    sendCampaign(c._id).catch((e) => console.error("[CRM] scheduled campaign failed:", e.message));
  }
};

module.exports = { audienceQuery, countAudience, sendCampaign, processScheduledCampaigns, personalise };
