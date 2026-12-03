// The research that runs while the player rides the train.
// Ticket class sets the depth: Eco = quick scan, Extra Comfort = deep research, Extra Plus = deep research + strategy.
import * as keenable from "./keenable.js";
import * as llm from "./llm.js";
import * as passengers from "./passengers.js";
import { landingPage } from "./landing.js";

export const TIERS = {
  eco: { label: "Eco", priceEur: 0, competitors: 5, fetch: 0, questions: 0 },
  comfort: { label: "Extra Comfort", priceEur: 5, competitors: 8, fetch: 6, questions: 0 },
  plus: { label: "Extra Plus", priceEur: 10, competitors: 10, fetch: 10, questions: 2 },
};

// Each agent sits in a seat on the train. The client maps names to NPCs.
export const AGENTS = {
  aino: { name: "Aino", role: "Search agent" },
  matti: { name: "Matti", role: "Pricing scout" },
  liisa: { name: "Liisa", role: "Review reader" },
  juha: { name: "Juha", role: "News watcher" },
  sanna: { name: "Sanna", role: "Strategist" },
};

function queriesFor(idea, tier) {
  const q = [
    { agent: "aino", query: `${idea} competitors` },
    { agent: "aino", query: `${idea} alternatives` },
  ];
  if (tier === "eco") return q;
  q.push(
    { agent: "matti", query: `${idea} pricing plans` },
    { agent: "liisa", query: `${idea} reviews complaints` },
    { agent: "aino", query: `best ${idea} tools 2026` }
  );
  if (tier === "comfort") return q;
  const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  q.push(
    { agent: "juha", query: `${idea} startup raises funding`, publishedAfter: yearAgo },
    { agent: "juha", query: `${idea} market size growth` },
    { agent: "liisa", query: `${idea} reddit what users want` }
  );
  return q;
}

const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function run(job) {
  const t = TIERS[job.tier];
  const say = (agent, text, kind = "info") => job.events.push({ at: Date.now(), agent, text, kind });
  const step = (p) => (job.progress = Math.max(job.progress, p));

  const disruption = (what) =>
    say("conductor", `Traffic disruption! A ${what} on the line ahead. We narrowly escaped it, continuing north.`, "disruption");

  job.status = "running";
  say("aino", `Boarding complete. Researching “${job.idea}” in ${t.label}.`);
  passengers.generate(job).catch(() => {});

  // --- Extra Plus: agents walk over and ask clarifying questions first
  let clarifications = [];
  if (t.questions && llm.enabled()) {
    try {
      const { data } = await llm.askJson(
        "eco",
        "You help a founder research competitors. Reply only with JSON.",
        `Product idea: "${job.idea}". Write ${t.questions} short clarifying questions (max 14 words each) that would most change who the competitors are, e.g. target customer or region. JSON: {"questions":["..."]}`,
        1000
      );
      for (const [i, text] of (data.questions || []).slice(0, t.questions).entries()) {
        job.question = { id: `q${i}`, agent: i === 0 ? "sanna" : "liisa", text };
        say(job.question.agent, text, "question");
        const deadline = Date.now() + 60000; // the player may still be on the platform
        while (!job.answers[job.question.id] && Date.now() < deadline) await sleep(300);
        const a = job.answers[job.question.id];
        clarifications.push({ q: text, a: a || "(no answer, use your judgment)" });
        say(job.question.agent, a ? `Got it: “${a}”.` : "No worries, I'll assume the usual case.");
        job.question = null;
      }
    } catch (e) {
      say("sanna", `Skipping questions (${e.message}).`, "warn");
    }
  }
  step(0.1);

  // --- Keenable searches, one per agent task
  const qs = queriesFor(job.idea, job.tier);
  const results = [];
  let done = 0;
  await Promise.all(
    qs.map(async ({ agent, query, publishedAfter }) => {
      say(agent, `Searching the web: “${query}”`, "search");
      try {
        const rs = await keenable.search(query, { maxResults: 10, publishedAfter });
        rs.forEach((r) => (r.agent = agent));
        results.push(...rs);
        const top = rs.slice(0, 2).map((r) => host(r.url)).join(", ");
        say(agent, `Found ${rs.length} results${top ? ` (e.g. ${top})` : ""}.`, "found");
      } catch (e) {
        say(agent, `Search failed: ${e.message}`, "warn");
        disruption("signal fault on the search line");
      }
      step(0.1 + (0.4 * ++done) / qs.length);
    })
  );
  job.sources = results.map(({ title, url, published_at, acquired_at }) => ({ title, url, published_at, acquired_at }));

  // --- Pick candidate competitors
  let candidates = [];
  const snippetBlock = results
    .slice(0, 60)
    .map((r, i) => `[${i}] ${r.title} | ${r.url}\n${r.snippet}`)
    .join("\n\n");
  if (llm.enabled()) {
    try {
      const { data } = await llm.askJson(
        "eco",
        "You extract competitor products from web search results. Reply only with JSON.",
        `Product idea: "${job.idea}".\n${clarifications.map((c) => `Q: ${c.q}\nA: ${c.a}`).join("\n")}\n\nSearch results:\n${snippetBlock}\n\nList up to ${t.competitors} real competing products (not review sites or listicles). Use the product's own homepage URL if you can infer it. JSON: {"competitors":[{"name":"","url":"","oneLiner":""}]}`,
        3000
      );
      candidates = (data.competitors || []).slice(0, t.competitors);
    } catch (e) {
      say("aino", `Couldn't sort competitors with AI (${e.message}), using raw results.`, "warn");
    }
  }
  if (!candidates.length) {
    // No AI: keep product-looking pages, skip market reports, listicles and news.
    const junk = /\b(report|market size|forecast|best|top \d+|vs\.?|review|reviews|compared|alternatives|list|news|how to|guide|reddit|wikipedia)\b/i;
    const junkHost = /(reddit|wikipedia|medium|youtube|forbes|g2|capterra|techcrunch|marketresearch|researchandmarkets|grandviewresearch|globenewswire|prnewswire|linkedin)\./i;
    const seen = new Set();
    for (const r of results) {
      const h = host(r.url);
      if (seen.has(h) || junk.test(r.title) || junkHost.test(h + ".")) continue;
      seen.add(h);
      const brand = h.split(".").slice(-2, -1)[0] || h;
      candidates.push({ name: brand.charAt(0).toUpperCase() + brand.slice(1), url: `https://${h}`, oneLiner: (r.title + " · " + r.snippet).slice(0, 160) });
      if (candidates.length >= t.competitors) break;
    }
  }
  for (const c of candidates.slice(0, 5)) say("aino", `Competitor spotted: ${c.name}`, "found");
  step(0.6);

  // --- Comfort/Plus: fetch competitor pricing pages
  let pages = [];
  if (t.fetch) {
    const urls = [];
    for (const c of candidates) {
      try {
        const u = new URL(c.url);
        urls.push(`${u.origin}/pricing`);
      } catch {}
    }
    say("matti", `Reading ${Math.min(urls.length, t.fetch)} pricing pages…`, "search");
    try {
      pages = await keenable.fetchPages(urls.slice(0, t.fetch), job.tier === "plus" ? 5000 : 3000);
      say("matti", `Read ${pages.length} pricing pages.`, "found");
    } catch (e) {
      say("matti", `Pricing fetch failed: ${e.message}`, "warn");
      disruption("frozen switch on the pricing track");
    }
  }
  step(0.72);

  // --- Extra Plus: how competitor pricing changed over the past year
  let historyBlock = "";
  if (job.tier === "plus" && candidates.length) {
    const top = candidates.slice(0, 4);
    const pricingUrls = top.map((c) => { try { return `${new URL(c.url).origin}/pricing`; } catch { return null; } }).filter(Boolean);
    const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    try {
      say("matti", "Opening Keenable's Time Machine: what did their pricing pages say a year ago?", "search");
      const old = await keenable.fetchAsOf(pricingUrls, yearAgo, 3000);
      historyBlock = old.map((p) => `### ${p.url} as captured ${p.acquired_at || yearAgo}\n${p.content}`).join("\n\n");
      say("matti", `Got ${old.length} old pricing pages to compare.`, "found");
    } catch (e) {
      say("matti", e.status === 403 ? "Time Machine is locked for us, checking pricing-change news instead." : `Time Machine failed (${e.message}), checking news instead.`, "info");
      const found = await Promise.all(
        top.map((c) => keenable.search(`${c.name} pricing change price increase`, { maxResults: 4, publishedAfter: yearAgo }).catch(() => []))
      );
      historyBlock = found.flat().map((r) => `- ${r.title} (${r.published_at?.slice(0, 10) || "date unknown"}) ${r.url}\n  ${r.snippet.slice(0, 300)}`).join("\n");
      say("matti", `Found ${found.flat().length} articles about pricing changes.`, "found");
    }
  }
  step(0.78);

  // --- Write the report with the class's model
  say("sanna", `Writing your report with ${llm.enabled() ? llm.MODEL[job.tier] : "the offline summarizer"}…`, "think");
  if (!llm.enabled()) {
    job.report = { summary: `Quick scan of ${candidates.length} competitors (no AI key set).`, competitors: candidates };
  } else {
    const pageBlock = pages.map((p) => `### ${p.url}\n${p.content}`).join("\n\n");
    const want = {
      eco: `{"summary":"2 sentences","competitors":[{"name":"","url":"","oneLiner":""}]}`,
      comfort: `{"summary":"3-4 sentences","competitors":[{"name":"","url":"","oneLiner":"","pricing":"from the pricing pages, or 'not found'","strengths":"","weaknesses":""}],"marketNotes":["3-5 bullets"]}`,
      plus: `{"summary":"3-4 sentences","competitors":[{"name":"","url":"","oneLiner":"","pricing":"","strengths":"","weaknesses":""}],"marketNotes":["3-5 bullets"],"pricingHistory":[{"competitor":"","change":"what changed and when, only if the evidence shows it","source":"url"}],"gaps":["3-5 underserved needs, each tied to evidence"],"positioning":"one paragraph: where this idea should stand","pricingRecommendation":{"rationale":"","tiers":[{"name":"","price_eur":0,"billing":"monthly|once","includes":""}]},"nextSteps":["3-5 concrete steps for this week"]}`,
    }[job.tier];
    try {
      const { data, model } = await llm.askJson(
        job.tier,
        "You are a sharp startup analyst. Only state facts found in the provided sources; say 'not found' otherwise. Prices in the currency the source uses. Reply only with JSON.",
        `Product idea: "${job.idea}"\n${clarifications.map((c) => `Q: ${c.q}\nA: ${c.a}`).join("\n")}\n\nCandidate competitors:\n${JSON.stringify(candidates)}\n\nSearch results:\n${snippetBlock}\n\n${pageBlock ? `Pricing pages:\n${pageBlock}\n\n` : ""}${historyBlock ? `Pricing history evidence (older page versions or news):\n${historyBlock}\n\n` : ""}Return JSON exactly in this shape: ${want}`,
        job.tier === "plus" ? 16000 : 8000
      );
      job.report = { ...data, model };
    } catch (e) {
      say("sanna", `Report writer failed (${e.message}); showing the raw list.`, "warn");
      disruption("power cut in the writing carriage");
      job.report = { summary: "Raw competitor list.", competitors: candidates };
    }
  }
  job.report.tier = job.tier;
  job.report.idea = job.idea;
  job.report.sourcesCount = job.sources.length;
  step(1);
  say("sanna", "Report ready. See you in Rovaniemi!", "done");
  // Extra Plus: design the landing page while the train is still moving, so it waits in the mailbox too
  if (job.tier === "plus") {
    say("sanna", "Now designing your launch landing page while we ride…", "think");
    job.landingPromise = landingPage(job)
      .then((html) => {
        job.landing = html;
        say("sanna", "Your landing page is ready. It's in the mailbox with the report.", "done");
        return html;
      })
      .catch((e) => {
        job.landingPromise = null;
        say("sanna", `Landing page didn't come out (${e.message}). You can try again from the report.`, "warn");
      });
  }
  job.status = "done";
}
