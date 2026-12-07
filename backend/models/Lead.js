const mongoose = require("mongoose");

const STAGES = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"];
const SOURCES = [
  "website",
  "query",
  "newsletter",
  "abandoned_checkout",
  "booking",
  "user_signup",
  "gift_card",
  "gift_recipient",
  "referral",
  "affiliate",
  "social",
  "ads",
  "phone",
  "whatsapp",
  "import",
  "manual",
  "other",
];

const SOURCE_WEIGHT = {
  booking: 20,
  query: 15,
  abandoned_checkout: 15,
  referral: 12,
  affiliate: 10,
  gift_card: 10,
  user_signup: 8,
  website: 6,
  newsletter: 5,
  phone: 8,
  whatsapp: 8,
  manual: 5,
  ads: 5,
  social: 4,
  gift_recipient: 4,
  import: 2,
  other: 2,
};

const STAGE_WEIGHT = {
  new: 0,
  contacted: 5,
  qualified: 15,
  proposal: 25,
  negotiation: 30,
  won: 40,
  lost: -30,
};

const STAGE_PROBABILITY = {
  new: 10,
  contacted: 20,
  qualified: 40,
  proposal: 60,
  negotiation: 80,
  won: 100,
  lost: 0,
};

const words = (str) => String(str || "").toLowerCase().split(/[\s\-_.,@/]+/).filter(Boolean);

const buildSearchTokens = (l) => {
  const t = new Set();
  words(l.name).forEach((w) => t.add(w));
  if (l.email) {
    t.add(l.email);
    words(l.email).forEach((w) => t.add(w));
  }
  const digits = String(l.phone || "").replace(/\D/g, "");
  if (digits) {
    t.add(digits);
    if (digits.length > 7) t.add(digits.slice(-8));
  }
  words(l.destinationInterest).forEach((w) => t.add(w));
  words(l.country).forEach((w) => t.add(w));
  words(l.city).forEach((w) => t.add(w));
  (l.tags || []).forEach((tag) => {
    t.add(tag);
    words(tag).forEach((w) => t.add(w));
  });
  return [...t].filter((x) => x.length > 0).slice(0, 60);
};

const leadSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Lead name is required"], trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    country: { type: String, trim: true },
    city: { type: String, trim: true },

    source: { type: String, enum: SOURCES, default: "manual" },
    sourceDetail: { type: String, trim: true },
    stage: { type: String, enum: STAGES, default: "new" },
    stageChangedAt: { type: Date, default: Date.now },

    // Qualification
    destinationInterest: { type: String, trim: true },
    tourInterest: { type: mongoose.Schema.ObjectId, ref: "Tour" },
    budget: { type: Number, min: 0 },
    travelers: { type: Number, min: 0 },
    travelDates: { type: String, trim: true },
    dealValue: { type: Number, default: 0, min: 0 },
    notes: { type: String, maxlength: 4000 },

    // Ownership + organisation
    owner: { type: mongoose.Schema.ObjectId, ref: "User" },
    tags: [{ type: String, trim: true, lowercase: true }],

    // Scoring
    score: { type: Number, default: 0, min: 0, max: 100 },
    scoreAdjust: { type: Number, default: 0 },

    // Engagement
    engagement: {
      emailsSent: { type: Number, default: 0 },
      emailsOpened: { type: Number, default: 0 },
      emailsClicked: { type: Number, default: 0 },
      lastOpenedAt: Date,
      lastClickedAt: Date,
    },
    lastActivityAt: { type: Date, default: Date.now },
    lastContactedAt: Date,
    nextFollowUpAt: Date,
    callAttempts: { type: Number, default: 0 },
    lastCallOutcome: String,

    // Consent
    subscribed: { type: Boolean, default: true },
    unsubscribedAt: Date,
    doNotCall: { type: Boolean, default: false },

    // Customer link
    user: { type: mongoose.Schema.ObjectId, ref: "User" },
    bookingsCount: { type: Number, default: 0 },
    lifetimeValue: { type: Number, default: 0 },

    // Attribution
    utm: {
      source: String,
      medium: String,
      campaign: String,
      content: String,
      term: String,
    },
    referrer: String,
    landingPage: String,

    wonAt: Date,
    lostAt: Date,
    lostReason: { type: String, trim: true },
    isArchived: { type: Boolean, default: false },

    // Zoho-style custom fields (definitions live in CrmSettings) + merge history
    custom: { type: mongoose.Schema.Types.Mixed, default: {} },
    alternateEmails: [{ type: String, lowercase: true, trim: true }],
    // lowercase word tokens (name/email/phone/destination/tags) enabling fast indexed prefix search
    searchTokens: { type: [String], select: false },
    createdBy: { type: mongoose.Schema.ObjectId, ref: "User" },
  },
  // versionKey off: workflows, campaigns and humans update the same lead concurrently; array-version
  // conflicts would surface as random 500s. Last write wins is the right behaviour for CRM records.
  { timestamps: true, versionKey: false, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

leadSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: "string" } } }
);
leadSchema.index({ stage: 1, createdAt: -1 });
leadSchema.index({ source: 1 });
leadSchema.index({ owner: 1 });
leadSchema.index({ tags: 1 });
leadSchema.index({ score: -1 });
leadSchema.index({ nextFollowUpAt: 1 });
leadSchema.index({ lastActivityAt: 1 });
leadSchema.index({ searchTokens: 1 });
leadSchema.index({ isArchived: 1, createdAt: -1 });
leadSchema.index({ stage: 1, score: -1 });
leadSchema.index({ phone: 1 }, { sparse: true });

leadSchema.virtual("temperature").get(function () {
  if (this.score >= 70) return "hot";
  if (this.score >= 40) return "warm";
  return "cold";
});

leadSchema.virtual("probability").get(function () {
  return STAGE_PROBABILITY[this.stage] ?? 0;
});

leadSchema.methods.computeScore = function () {
  let s = 0;
  if (this.phone) s += 8;
  if (this.destinationInterest || this.tourInterest) s += 8;
  if (this.budget) s += 8;
  if (this.travelDates) s += 6;
  if ((this.travelers || 0) >= 2) s += 4;
  s += SOURCE_WEIGHT[this.source] || 0;
  const e = this.engagement || {};
  s += Math.min(10, (e.emailsOpened || 0) * 2);
  s += Math.min(15, (e.emailsClicked || 0) * 5);
  if (this.lastContactedAt) s += 5;
  s += STAGE_WEIGHT[this.stage] || 0;
  if (this.bookingsCount > 0) s += 15;
  s += this.scoreAdjust || 0;
  try {
    const settings = require("../services/crm/settingsService");
    if (settings.peek().scoring?.useDefaultModel === false) s = this.scoreAdjust || 0;
    s += settings.scoringPoints(this);
  } catch (_) {
    /* settings unavailable — fall back to the default model */
  }
  return Math.max(0, Math.min(100, Math.round(s)));
};

leadSchema.pre("save", function (next) {
  if (this.isModified("stage")) {
    this.stageChangedAt = new Date();
    if (this.stage === "won") {
      if (!this.wonAt) this.wonAt = new Date();
    } else {
      this.wonAt = undefined;
    }
    if (this.stage === "lost") {
      if (!this.lostAt) this.lostAt = new Date();
    } else {
      this.lostAt = undefined;
      this.lostReason = undefined;
    }
  }
  this.$locals.scoreFrom = this.isNew ? 0 : this.score || 0;
  this.score = this.computeScore();
  this.searchTokens = buildSearchTokens(this);
  next();
});

// Fire "score reached" workflows when a lead's score rises
leadSchema.post("save", function (doc) {
  const from = doc.$locals?.scoreFrom ?? 0;
  if (doc.score > from) {
    try {
      require("../services/crm/automationEngine").fireTrigger("score_reached", doc, { score: doc.score, from });
    } catch (_) {}
  }
});

const Lead = mongoose.model("Lead", leadSchema);

module.exports = Lead;
module.exports.STAGES = STAGES;
module.exports.SOURCES = SOURCES;
module.exports.STAGE_PROBABILITY = STAGE_PROBABILITY;
module.exports.buildSearchTokens = buildSearchTokens;
