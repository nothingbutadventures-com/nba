const mongoose = require("mongoose");

const DESIGNS = ["adventure", "birthday", "wedding", "anniversary", "thankyou", "graduation", "holiday"];

const ledgerSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["purchase", "redeem", "refund", "adjust", "expire", "cancel", "extend"], required: true },
    amount: { type: Number, default: 0 }, // signed: negative reduces balance
    balanceAfter: { type: Number, default: 0 },
    booking: { type: mongoose.Schema.ObjectId, ref: "Booking" },
    bookingReference: String,
    by: { type: mongoose.Schema.ObjectId, ref: "User" },
    note: String,
    at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const giftCardSchema = new mongoose.Schema(
  {
    code: { type: String, unique: true, sparse: true, uppercase: true, trim: true },
    kind: { type: String, enum: ["value", "tour"], default: "value" },
    amount: { type: Number, required: true, min: [1, "Gift card amount must be at least 1"] },
    balance: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "USD" },

    tour: { type: mongoose.Schema.ObjectId, ref: "Tour" },
    tourName: String, // snapshot
    travelers: { type: Number, min: 1, default: 1 },

    design: { type: String, enum: DESIGNS, default: "adventure" },
    message: { type: String, trim: true, maxlength: 600 },

    sender: {
      user: { type: mongoose.Schema.ObjectId, ref: "User" },
      name: { type: String, trim: true, required: true },
      email: { type: String, trim: true, lowercase: true, required: true },
    },
    recipient: {
      name: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
    },

    deliveryMode: { type: String, enum: ["now", "scheduled", "self"], default: "now" },
    deliveryDate: Date,
    deliveryStatus: { type: String, enum: ["pending", "scheduled", "sent", "failed"], default: "pending" },
    deliveredAt: Date,
    deliveryError: String,
    deliveryCount: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ["pending_payment", "active", "redeemed", "expired", "cancelled"],
      default: "pending_payment",
    },
    activatedAt: Date,
    expiresAt: Date,
    expiryReminderSentAt: Date,

    accessToken: { type: String, select: false }, // lets a guest buyer finish the PayPal capture
    payment: {
      method: { type: String, enum: ["paypal", "complimentary"], default: "paypal" },
      transactionId: { type: String, index: true, sparse: true },
      status: { type: String, enum: ["pending", "paid", "refunded", "failed"], default: "pending" },
      paidAt: Date,
    },

    redeemedBy: [{ type: mongoose.Schema.ObjectId, ref: "User" }],
    firstRedeemedAt: Date,
    ledger: [ledgerSchema],
    expiredBalance: { type: Number, default: 0 },
    adminNotes: String,
    issuedBy: { type: mongoose.Schema.ObjectId, ref: "User" }, // for complimentary cards
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

giftCardSchema.index({ status: 1, createdAt: -1 });
giftCardSchema.index({ "recipient.email": 1 });
giftCardSchema.index({ "sender.email": 1 });
giftCardSchema.index({ "sender.user": 1 });
giftCardSchema.index({ deliveryStatus: 1, deliveryDate: 1 });
giftCardSchema.index({ status: 1, expiresAt: 1 });

giftCardSchema.virtual("isExpired").get(function () {
  return !!this.expiresAt && this.expiresAt.getTime() < Date.now();
});

giftCardSchema.virtual("isPartial").get(function () {
  return this.status === "active" && this.balance > 0 && this.balance < this.amount;
});

const GiftCard = mongoose.model("GiftCard", giftCardSchema);
module.exports = GiftCard;
module.exports.DESIGNS = DESIGNS;
