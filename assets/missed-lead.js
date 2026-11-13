// Missed lead revenue calculator: what unanswered leads cost, per month and per
// year. Formula: monthly leads x unanswered share x close rate x average deal.
// The close rate is the one you already achieve on leads you DO follow up, so
// the result is the value at stake — the page says so plainly.
(function (root) {
  "use strict";
  function num(v, d) { var n = parseFloat(v); return isFinite(n) && n >= 0 ? n : (d || 0); }
  function round2(x) { return Math.round(x * 100) / 100; }

  function calcMissedLead(input) {
    var leads = num(input.monthlyLeads);
    var unanswered = Math.min(100, num(input.unansweredPct)) / 100;
    var closeRate = Math.min(100, num(input.closeRatePct)) / 100;
    var deal = num(input.avgDeal);
    var missedLeads = leads * unanswered;
    var lostDeals = missedLeads * closeRate;
    var lostMonthly = lostDeals * deal;
    return {
      missedLeads: round2(missedLeads),
      lostDeals: round2(lostDeals),
      lostMonthly: round2(lostMonthly),
      lostYearly: round2(lostMonthly * 12),
      costPerMissedLead: round2(closeRate * deal),
      recoverHalfMonthly: round2(lostMonthly * 0.5)
    };
  }

  // WhatsApp follow-up message generator: three messages — a first check-in, a
  // nudge, and a polite close — filled in from the business's own details.
  // Every field has a fallback, so no placeholder is ever left empty.
  function genMessages(o) {
    o = o || {};
    var business = String(o.business || "us").trim() || "us";
    var lead = String(o.leadName || "").trim();
    var service = String(o.service || "our service").trim() || "our service";
    var greeting = lead ? "Hi " + lead + "," : "Hi there,";
    var first = greeting + " thanks for your interest in " + service + " — this is " + business + ". Just checking in: did you get a chance to look at the details I sent? Happy to answer any question, no pressure at all.";
    var second = greeting + " quick nudge from " + business + " — I wanted to make sure my last message didn't get buried. If " + service + " is still on your mind, I can send a short summary or book a 10-minute call, whatever's easier.";
    var last = greeting + " I'll close the loop on my side so I'm not chasing you — but if " + service + " becomes relevant later, just reply here and I'll pick it up right away. Thanks for considering " + business + ".";
    return { first: first, second: second, last: last };
  }

  var api = { calcMissedLead: calcMissedLead, genMessages: genMessages };
  root.MissedLead = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
