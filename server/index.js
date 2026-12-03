import "dotenv/config";
import express from "express";
import crypto from "node:crypto";
import * as research from "./research.js";
import * as creem from "./creem.js";
import * as llm from "./llm.js";
import * as keenable from "./keenable.js";
import * as passengers from "./passengers.js";
import * as tts from "./tts.js";
import { landingPage, withBuyLinks } from "./landing.js";
import fs from "node:fs";
import pathLib from "node:path";

const app = express();
const jobs = new Map();
const judgePassOn = () => process.env.JUDGE_PASS !== "false";

// CORS: the game can be hosted elsewhere (e.g. Vercel) and call this API across origins.
// ALLOWED_ORIGINS = comma-separated list (e.g. https://arctic-scout.vercel.app); unset = allow any.
const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && (!allowed.length || allowed.includes(origin))) {
    res.set({ "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", Vary: "Origin" });
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Webhook needs the raw body for the signature, so register it before express.json()
app.post("/api/webhooks/creem", express.raw({ type: "*/*" }), (req, res) => {
  const raw = req.body.toString("utf8");
  if (!creem.verifyWebhook(raw, req.get("creem-signature"))) return res.status(401).send("bad signature");
  let evt;
  try {
    evt = JSON.parse(raw);
  } catch {
    return res.status(400).send("bad json");
  }
  const type = evt.eventType || evt.type;
  const obj = evt.object || evt.data || {};
  const requestId = obj.request_id || obj.checkout?.request_id || obj.metadata?.journey_id;
  console.log(`[creem] ${type} request_id=${requestId}`);
  if (type === "checkout.completed" && requestId && jobs.has(requestId)) markPaid(jobs.get(requestId), "webhook", obj);
  res.sendStatus(200);
});

app.use(express.json({ limit: "1mb" })); // reports are posted back for landing pages / CREEM launch

function start(job) {
  if (job.status !== "awaiting_payment" && job.status !== "created") return;
  job.status = "boarding";
  job.startedAt = Date.now();
  research.run(job).catch((e) => {
    job.status = "error";
    job.events.push({ at: Date.now(), agent: "sanna", text: `Something broke: ${e.message}`, kind: "warn" });
  });
}

// The ride's ticket, as the game shows it (conductor check, receipt in the report).
function ticketFor(job, via, checkout = null) {
  const tier = research.TIERS[job.tier];
  const test = /test-api/.test(process.env.CREEM_API_BASE || "test-api");
  const order = checkout?.order;
  return {
    provider: "CREEM",
    via, // "checkout" | "webhook" | "judge pass" | "free"
    tier: tier.label,
    // what CREEM actually charged (cents → €), falling back to our list price
    amount: via === "free" || via === "judge pass" ? 0 : typeof order === "object" && order?.amount_paid != null ? order.amount_paid / 100 : tier.priceEur,
    listPrice: tier.priceEur,
    currency: "EUR",
    mode: test ? "test" : "live",
    checkoutId: job.checkoutId || null,
    orderId: (typeof order === "string" ? order : order?.id) || null,
    at: Date.now(),
  };
}
function markPaid(job, via, checkout = null) {
  if (job.paid) return;
  job.paid = { via, at: Date.now() };
  job.payment = ticketFor(job, via, checkout);
  const msg = via === "judge pass" ? "Judge pass accepted: CREEM test checkout skipped. Welcome aboard!" : `Payment confirmed by CREEM (€${job.payment.amount}). Welcome aboard!`;
  job.events.push({ at: Date.now(), agent: "conductor", text: msg, kind: "info" });
  start(job);
}

function view(job, since = 0) {
  return {
    id: job.id,
    idea: job.idea,
    tier: job.tier,
    status: job.status,
    progress: job.progress,
    paid: job.paid,
    question: job.question,
    personas: (job.personas || []).map(({ id, name, who, opener, interest, wouldPay, history, keenable, mood, thinking, source }) => ({ id, name, who, opener, interest, wouldPay, talked: history.length > 0, keenable, mood, thinking, source })),
    events: job.events.slice(since),
    eventCount: job.events.length,
    report: job.status === "done" ? job.report : null,
    landingReady: Boolean(job.landing),
    payment: job.payment || null,
    sources: job.status === "done" ? job.sources : null,
  };
}

app.get("/api/config", (_req, res) =>
  res.json({
    tiers: research.TIERS,
    agents: research.AGENTS,
    models: llm.MODEL,
    creem: creem.enabled() && Boolean(creem.TIER_PRODUCT().plus),
    llm: llm.enabled(),
    tts: tts.enabled(),
    keenableKeyed: Boolean(process.env.KEENABLE_API_KEY),
    judgePass: judgePassOn(),
    productName: process.env.PRODUCT_NAME || "Arctic Scout",
    // The ride follows the real research time. These are typical durations per class (seconds);
    // the train never arrives before the report is ready, and never sooner than minRide.
    ride: {
      min: Number(process.env.MIN_RIDE_SECONDS || 30),
      expected: {
        eco: Number(process.env.RIDE_SECONDS_ECO || 60),
        comfort: Number(process.env.RIDE_SECONDS_COMFORT || 120),
        plus: Number(process.env.RIDE_SECONDS_PLUS || 240),
      },
    },
  })
);

app.post("/api/journeys", async (req, res) => {
  const idea = String(req.body.idea || "").trim().slice(0, 200);
  const tier = req.body.tier;
  if (!idea) return res.status(400).json({ error: "Tell us your product idea" });
  if (!research.TIERS[tier]) return res.status(400).json({ error: "Unknown ticket class" });
  const job = {
    id: crypto.randomUUID(),
    idea,
    tier,
    status: "created",
    progress: 0,
    events: [],
    answers: {},
    question: null,
    createdAt: Date.now(),
  };
  jobs.set(job.id, job);

  if (tier === "eco") {
    job.payment = ticketFor(job, "free");
    start(job);
    return res.json({ id: job.id });
  }
  if (req.body.judgePass && judgePassOn()) {
    markPaid(job, "judge pass");
    return res.json({ id: job.id });
  }
  const productId = creem.TIER_PRODUCT()[tier];
  if (!creem.enabled() || !productId) {
    jobs.delete(job.id);
    return res.status(400).json({ error: "Payments are not set up yet (run npm run creem:setup)" });
  }
  try {
    job.status = "awaiting_payment";
    const appUrl = process.env.APP_URL || "http://localhost:5173";
    const co = await creem.createCheckout({
      productId,
      requestId: job.id,
      successUrl: `${appUrl}/?journey=${job.id}`,
      metadata: { journey_id: job.id, tier },
    });
    job.checkoutId = co.id;
    res.json({ id: job.id, checkoutUrl: co.checkout_url });
  } catch (e) {
    jobs.delete(job.id);
    res.status(502).json({ error: e.message });
  }
});

app.get("/api/journeys/:id", async (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: "No such journey" });
  // Back from CREEM before the webhook landed: ask CREEM directly.
  if (job.status === "awaiting_payment" && job.checkoutId && Date.now() - (job.lastCheck || 0) > 3000) {
    job.lastCheck = Date.now();
    try {
      const co = await creem.getCheckout(job.checkoutId);
      if (co.status === "completed") markPaid(job, "checkout", co);
    } catch (e) {
      console.warn("[creem] checkout lookup failed:", e.message);
    }
  }
  res.json(view(job, Number(req.query.since || 0)));
});

app.post("/api/journeys/:id/answer", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: "No such journey" });
  job.answers[req.body.questionId] = String(req.body.answer || "").slice(0, 300) || "(skipped)";
  res.json({ ok: true });
});

// Extra Plus perk: turn the recommended pricing into real CREEM products + a live checkout link.
// The ride as the server knows it, or rebuilt from the report the game sends along (the server may have
// restarted or redeployed since the ride, or the report comes from the browser's history).
function jobOrPosted(req) {
  const job = jobs.get(req.params.id);
  if (job?.report) return job;
  const b = req.body || {};
  if (!b.report || typeof b.idea !== "string") return job || null;
  const rebuilt = { id: req.params.id, idea: b.idea.slice(0, 200), tier: b.tier === "plus" ? "plus" : b.tier, report: b.report, events: [] };
  jobs.set(rebuilt.id, rebuilt);
  return rebuilt;
}

// Turn the recommended pricing into real CREEM products (once per ride). Each gets a permanent public
// payment page (product_url) for the landing page's buy buttons, plus a one-off checkout link.
async function ensureLaunched(job) {
  if (job.launched) return job.launched;
  const tiers = job.report?.pricingRecommendation?.tiers;
  if (!tiers?.length || !creem.enabled()) return null;
  job.launching ||= (async () => {
    const created = [];
    for (const t of tiers.slice(0, 3)) {
      const price = Math.max(100, Math.round(Number(t.price_eur || 0) * 100));
      const monthly = /month/i.test(t.billing || "");
      const p = await creem.createProduct({
        name: `${job.idea.slice(0, 40)} · ${t.name}`,
        description: t.includes || t.name,
        price,
        currency: "EUR",
        billing_type: monthly ? "recurring" : "onetime",
        ...(monthly ? { billing_period: "every-month" } : {}),
      });
      const co = await creem.createCheckout({ productId: p.id, requestId: `${job.id}-${p.id}` });
      created.push({ name: t.name, price_eur: price / 100, billing: monthly ? "monthly" : "once", productId: p.id, url: p.product_url || co.checkout_url, checkoutUrl: co.checkout_url });
    }
    job.launched = created;
    return created;
  })().finally(() => (job.launching = null));
  return job.launching;
}

app.post("/api/journeys/:id/launch-pricing", async (req, res) => {
  const job = jobOrPosted(req);
  if (!job || job.tier !== "plus" || !job.report?.pricingRecommendation?.tiers?.length) return res.status(400).json({ error: "Only for Extra Plus reports" });
  if (!creem.enabled()) return res.status(400).json({ error: "CREEM is not configured" });
  try {
    res.json({ created: await ensureLaunched(job) });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// Talk to a fellow passenger (simulated buyer)
app.post("/api/journeys/:id/chat", async (req, res) => {
  const job = jobs.get(req.params.id);
  const p = job?.personas?.find((x) => x.id === req.body.personaId);
  if (!p) return res.status(404).json({ error: "That passenger got off the train" });
  const message = String(req.body.message || "").trim().slice(0, 400);
  if (!message) return res.status(400).json({ error: "Say something first" });
  try {
    res.json(await passengers.chat(job, p, message));
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// Turn the report into a launch-ready landing page (single HTML file)
app.post("/api/journeys/:id/landing", async (req, res) => {
  const job = jobOrPosted(req);
  if (!job?.report) return res.status(400).json({ error: "This ride's report isn't available. Take a new ride." });
  try {
    job.landing ||= await (job.landingPromise ||= landingPage(job)); // usually already built during the ride
    // the page's buy buttons go to real CREEM payment pages (created now if "Launch in CREEM" wasn't pressed yet)
    let links = null;
    try {
      links = await ensureLaunched(job);
    } catch (e) {
      console.warn("[landing] CREEM launch failed:", e.message);
    }
    res.json({ html: withBuyLinks(job.landing, links), buyLinks: links || [] });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// Narration: text in, ElevenLabs MP3 out. 501 when no key is set, so the browser uses its own voice.
app.post("/api/tts", async (req, res) => {
  if (!tts.enabled()) return res.status(501).json({ error: "ElevenLabs is not configured" });
  const text = String(req.body.text || "").trim().slice(0, 300);
  if (!text) return res.status(400).json({ error: "No text" });
  if (!tts.allow(req.ip)) return res.status(429).json({ error: "Too many voice lines, slow down" });
  try {
    const audio = await tts.speech(text, req.body.who === "chatter" ? "chatter" : "conductor");
    res.set("Content-Type", "audio/mpeg").send(audio);
  } catch (e) {
    console.warn("[tts]", e.message);
    res.status(502).json({ error: e.message });
  }
});

app.get("/api/stats", (_req, res) => res.json({ keenable: keenable.stats, journeys: jobs.size }));

// Production: serve the built game from the same service (npm run build first)
const dist = pathLib.resolve("dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(pathLib.join(dist, "index.html")));
}

const port = Number(process.env.API_PORT || process.env.PORT || 8787);
app.listen(port, () =>
  console.log(
    `${process.env.PRODUCT_NAME || "Arctic Scout"} API on :${port} | Claude: ${llm.enabled() ? "on" : "OFF"} | CREEM: ${creem.enabled() ? "on" : "OFF"} | Keenable: ${process.env.KEENABLE_API_KEY ? "keyed" : "keyless"} | ElevenLabs: ${tts.enabled() ? "on" : "OFF"}`
  )
);
