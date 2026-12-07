/** One-click automation recipes + starter email templates */


const p = (html) => html;

/* ── graph builders ── */
const N = (id, type, config, x, y, label) => ({ id, type, position: { x, y }, data: { ...(label ? { label } : {}), config } });
const E = (source, target, sourceHandle) => ({ id: `${source}-${sourceHandle || "out"}-${target}`, source, target, ...(sourceHandle ? { sourceHandle } : {}) });
const btn = (href, label, bg = "#1A1A1A") => `<p><a href="${href}" style="display:inline-block;background:${bg};color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none">${label}</a></p>`;
const mail = (subject, html, label) => ({ subject, html, ...(label ? {} : {}) });

const RECIPES = [
  {
    key: "welcome_series",
    name: "Welcome series for new leads",
    description: "Greets every new lead, books an intro call, then follows up only if they're still untouched after 2 days.",
    trigger: { type: "lead_created", config: { triggerType: "lead_created" } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "lead_created" }, 300, 0, "New lead"),
        N("e1", "send_email", mail("Welcome to Nothing But Adventures, {{firstName}}", `<h2 style="margin:0 0 12px;color:#1A1A1A">Hi {{firstName}}, let's plan something unforgettable</h2><p>Thanks for your interest in {{destination}}. Our trip specialists craft small-group adventures led by local guides — and we're here to help you find the one that fits.</p>${btn("{{toursUrl}}", "Browse adventures")}`), 300, 130, "Welcome email"),
        N("k1", "create_task", { title: "Intro call: {{name}}", taskType: "call", dueInDays: 1, priority: "high" }, 300, 260, "Book intro call"),
        N("w1", "wait", { amount: 2, unit: "days" }, 300, 390, "Wait 2 days"),
        N("c1", "condition", { match: "all", rules: [{ field: "lead.stage", operator: "equals", value: "new" }] }, 300, 520, "Still untouched?"),
        N("e2", "send_email", mail("Still dreaming of {{destination}}?", `<p>Hi {{firstName}},</p><p>Just checking in — if you'd like a hand choosing dates or comparing trips, simply reply to this email and we'll put together a personalised itinerary.</p><p><a href="{{toursUrl}}" style="color:#254B02;font-weight:600">See this month's departures →</a></p>`), 120, 670, "Nudge email"),
        N("x", "end", {}, 480, 670, "Already engaged"),
      ],
      edges: [E("t", "e1"), E("e1", "k1"), E("k1", "w1"), E("w1", "c1"), E("c1", "e2", "true"), E("c1", "x", "false")],
    },
  },
  {
    key: "abandoned_checkout_recovery",
    name: "Abandoned checkout recovery",
    description: "Reminds people who left checkout, and only calls them if they still haven't booked after 3 days.",
    trigger: { type: "abandoned_checkout", config: { triggerType: "abandoned_checkout" } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "abandoned_checkout" }, 300, 0, "Abandoned checkout"),
        N("g1", "add_tag", { tag: "abandoned-checkout" }, 300, 130),
        N("s1", "adjust_score", { delta: 10 }, 300, 240, "Boost score"),
        N("w1", "wait", { amount: 1, unit: "days" }, 300, 350),
        N("c1", "condition", { match: "all", rules: [{ field: "lead.stage", operator: "equals", value: "won" }] }, 300, 470, "Already booked?"),
        N("x1", "end", {}, 540, 610, "Done"),
        N("e1", "send_email", mail("Your adventure is waiting, {{firstName}}", `<p>Hi {{firstName}},</p><p>You were so close to securing your spot. Spaces on small-group departures fill quickly — pick up right where you left off.</p>${btn("{{toursUrl}}", "Complete my booking", "#254B02")}`), 120, 610, "Reminder email"),
        N("w2", "wait", { amount: 2, unit: "days" }, 120, 740),
        N("c2", "condition", { match: "all", rules: [{ field: "lead.stage", operator: "equals", value: "won" }] }, 120, 860, "Booked yet?"),
        N("k1", "create_task", { title: "Call {{name}} about unfinished booking", taskType: "call", dueInDays: 0, priority: "high" }, 0, 1000, "Call them"),
        N("x2", "end", {}, 260, 1000, "Done"),
      ],
      edges: [E("t", "g1"), E("g1", "s1"), E("s1", "w1"), E("w1", "c1"), E("c1", "x1", "true"), E("c1", "e1", "false"), E("e1", "w2"), E("w2", "c2"), E("c2", "k1", "false"), E("c2", "x2", "true")],
    },
  },
  {
    key: "post_booking_nurture",
    name: "Post-booking thank you & gift card upsell",
    description: "Tags new customers, thanks them, and introduces gift cards after a week.",
    trigger: { type: "booking_confirmed", config: { triggerType: "booking_confirmed" } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "booking_confirmed" }, 300, 0, "Booking confirmed"),
        N("g1", "add_tag", { tag: "customer" }, 300, 130),
        N("e1", "send_email", mail("You're going! Here's what happens next", `<h2 style="margin:0 0 12px;color:#1A1A1A">Welcome aboard, {{firstName}}</h2><p>Your booking is confirmed. Our team will be in touch with everything you need before departure.</p>`), 300, 240, "Thank-you email"),
        N("w1", "wait", { amount: 7, unit: "days" }, 300, 370),
        N("e2", "send_email", mail("Share the adventure with someone you love", `<p>Hi {{firstName}},</p><p>Know someone who'd love a trip like yours? Our gift cards make it easy — choose an amount or gift a specific adventure, delivered instantly or on the perfect day.</p>${btn("{{giftCardsUrl}}", "Send a gift card")}`), 300, 490, "Gift card upsell"),
      ],
      edges: [E("t", "g1"), E("g1", "e1"), E("e1", "w1"), E("w1", "e2")],
    },
  },
  {
    key: "hot_lead_alert",
    name: "Qualified lead: assign, alert, follow up",
    description: "When a lead is moved to Qualified, assign an owner, alert the team and queue a proposal task.",
    trigger: { type: "stage_changed", config: { triggerType: "stage_changed", stage: "qualified" } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "stage_changed", stage: "qualified" }, 300, 0, "Moved to Qualified"),
        N("a1", "assign_owner", { userId: "round_robin" }, 300, 130),
        N("n1", "notify_team", { subject: "New qualified lead", message: "A lead has just been qualified — jump in while they're warm." }, 300, 240),
        N("k1", "create_task", { title: "Send proposal to {{name}}", taskType: "email", dueInDays: 1, priority: "high" }, 300, 350),
      ],
      edges: [E("t", "a1"), E("a1", "n1"), E("n1", "k1")],
    },
  },
  {
    key: "score_hot_lead",
    name: "Hot lead by score",
    description: "The moment a lead's score reaches 70, tag them hot, alert the team and queue a priority call.",
    trigger: { type: "score_reached", config: { triggerType: "score_reached", score: 70 } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "score_reached", score: 70 }, 300, 0, "Score reaches 70"),
        N("g1", "add_tag", { tag: "hot" }, 300, 130),
        N("n1", "notify_team", { subject: "Hot lead", message: "A lead just crossed the hot-lead score threshold." }, 300, 240),
        N("k1", "create_task", { title: "Priority call: {{name}}", taskType: "call", dueInDays: 0, priority: "high" }, 300, 350),
      ],
      edges: [E("t", "g1"), E("g1", "n1"), E("n1", "k1")],
    },
  },
  {
    key: "form_ab_test",
    name: "Form follow-up with A/B test",
    description: "Sends half of new form leads one email and half another so you can see which converts better.",
    trigger: { type: "form_submitted", config: { triggerType: "form_submitted" } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "form_submitted" }, 300, 0, "Form submitted"),
        N("sp", "split", { branches: [50, 50] }, 300, 130, "A/B split"),
        N("a", "send_email", mail("Your trip enquiry — here's our top pick", `<p>Hi {{firstName}},</p><p>Thanks for reaching out about {{destination}}. Here's the adventure our travellers love most.</p>${btn("{{toursUrl}}", "See the trip")}`), 120, 290, "Variant A"),
        N("b", "send_email", mail("Quick question about {{destination}}", `<p>Hi {{firstName}},</p><p>What matters most to you on this trip — comfort, activity or culture? Reply and we'll tailor three options.</p>`), 480, 290, "Variant B"),
        N("ta", "add_tag", { tag: "variant-a" }, 120, 420),
        N("tb", "add_tag", { tag: "variant-b" }, 480, 420),
      ],
      edges: [E("t", "sp"), E("sp", "a", "branch_0"), E("sp", "b", "branch_1"), E("a", "ta"), E("b", "tb")],
    },
  },
  {
    key: "re_engagement",
    name: "Win-back inactive leads",
    description: "Re-engages leads quiet for 21 days, then asks the team to call if they still haven't progressed.",
    trigger: { type: "lead_inactive", config: { triggerType: "lead_inactive", days: 21 } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "lead_inactive", days: 21 }, 300, 0, "Inactive 21 days"),
        N("e1", "send_email", mail("We saved you a spot in the sun, {{firstName}}", `<p>Hi {{firstName}},</p><p>It's been a while! New departures just opened up and our guides have been busy crafting fresh itineraries.</p><p><a href="{{toursUrl}}" style="color:#254B02;font-weight:600">Explore what's new →</a></p>`), 300, 130),
        N("w1", "wait", { amount: 5, unit: "days" }, 300, 260),
        N("c1", "condition", { match: "any", rules: [{ field: "lead.stage", operator: "equals", value: "new" }, { field: "lead.stage", operator: "equals", value: "contacted" }] }, 300, 380, "Still early stage?"),
        N("k1", "create_task", { title: "Personal check-in with {{name}}", taskType: "call", dueInDays: 0, priority: "medium" }, 160, 520),
        N("x", "end", {}, 460, 520),
      ],
      edges: [E("t", "e1"), E("e1", "w1"), E("w1", "c1"), E("c1", "k1", "true"), E("c1", "x", "false")],
    },
  },
  {
    key: "gift_card_followup",
    name: "Gift card buyer follow-up",
    description: "Tags gift card buyers and invites them to plan their own trip a few days later.",
    trigger: { type: "gift_card_purchased", config: { triggerType: "gift_card_purchased" } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "gift_card_purchased" }, 300, 0, "Gift card purchased"),
        N("g1", "add_tag", { tag: "gift-buyer" }, 300, 130),
        N("w1", "wait", { amount: 3, unit: "days" }, 300, 240),
        N("e1", "send_email", mail("Thank you for gifting an adventure", `<p>Hi {{firstName}},</p><p>Your gift is going to make someone's year. When you're ready for an adventure of your own, we'd love to help.</p><p><a href="{{toursUrl}}" style="color:#254B02;font-weight:600">Find your trip →</a></p>`), 300, 360),
      ],
      edges: [E("t", "g1"), E("g1", "w1"), E("w1", "e1")],
    },
  },
  {
    key: "webhook_intake",
    name: "Inbound webhook intake",
    description: "Receive leads from any outside tool (Meta lead ads, Zapier, Typeform…) via a webhook URL, then welcome and tag them.",
    trigger: { type: "webhook", config: { triggerType: "webhook" } },
    graph: {
      nodes: [
        N("t", "trigger", { triggerType: "webhook" }, 300, 0, "Webhook received"),
        N("g1", "add_tag", { tag: "webhook-lead" }, 300, 130),
        N("e1", "send_email", mail("Thanks for your interest, {{firstName}}", `<p>Hi {{firstName}},</p><p>Thanks for getting in touch — one of our trip specialists will be in contact shortly.</p>${btn("{{toursUrl}}", "Browse adventures")}`), 300, 240),
        N("k1", "create_task", { title: "Call new webhook lead: {{name}}", taskType: "call", dueInDays: 0, priority: "high" }, 300, 370),
      ],
      edges: [E("t", "g1"), E("g1", "e1"), E("e1", "k1")],
    },
  },
];

const TEMPLATES = [
  {
    name: "Welcome email",
    category: "welcome",
    subject: "Welcome to Nothing But Adventures, {{firstName}}",
    html: RECIPES[0].graph.nodes[1].data.config.html,
  },
  {
    name: "Friendly follow-up",
    category: "follow_up",
    subject: "Following up on your trip enquiry",
    html: p(`<p>Hi {{firstName}},</p><p>Thanks for getting in touch about {{destination}}. I'd love to help you find the right adventure — do you have a few minutes this week for a quick chat?</p><p>Warm regards,<br/>The Nothing But Adventures team</p>`),
  },
  {
    name: "Seasonal promotion",
    category: "promotion",
    subject: "Early-bird savings on our most-loved adventures",
    html: p(`<h2 style="margin:0 0 12px;color:#1A1A1A">Early-bird offers, just for you</h2><p>Hi {{firstName}}, our newest departures are open and early-bird spots are limited.</p><p><a href="{{toursUrl}}" style="display:inline-block;background:#254B02;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none">See the offers</a></p>`),
  },
  {
    name: "Gift card promotion",
    category: "gift_card",
    subject: "Give the gift of adventure",
    html: p(`<h2 style="margin:0 0 12px;color:#1A1A1A">The gift they'll never forget</h2><p>Hi {{firstName}}, our digital gift cards are delivered instantly — or on the perfect day — and can be redeemed against any adventure.</p><p><a href="{{giftCardsUrl}}" style="display:inline-block;background:#1A1A1A;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none">Send a gift card</a></p>`),
  },
  {
    name: "Newsletter shell",
    category: "newsletter",
    subject: "This month on Nothing But Adventures",
    html: p(`<h2 style="margin:0 0 12px;color:#1A1A1A">What's new this month</h2><p>Hi {{firstName}},</p><p>Write your story here — highlight a destination, a guide spotlight, or a traveller story.</p><p><a href="{{siteUrl}}" style="color:#254B02;font-weight:600">Read more on our site →</a></p>`),
  },
];

module.exports = { RECIPES, TEMPLATES };
