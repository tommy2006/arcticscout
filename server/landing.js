// "Launch it": a single-file landing page built from the arrival report.
import * as llm from "./llm.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export async function landingPage(job) {
  const r = job.report;
  if (llm.enabled()) {
    const html = await llm.askText(
      "comfort",
      "You are a top landing-page designer and copywriter. Output only one complete HTML document with inline CSS, no external scripts, no images (use CSS shapes/gradients). Mobile friendly.",
      `Make a launch landing page for this product idea: "${job.idea}".\nUse this market research to sharpen the positioning and to price it (do not name competitors negatively):\n${JSON.stringify({ summary: r.summary, gaps: r.gaps, positioning: r.positioning, pricing: r.pricingRecommendation }).slice(0, 6000)}\n\nSections: hero with a clear promise, 3 benefits tied to the gaps, how it works in 3 steps, pricing table, FAQ (3), email waitlist form (action="#"). Give the product a short memorable name.`
    );
    const start = html.indexOf("<!");
    return start >= 0 ? html.slice(start, html.lastIndexOf("</html>") + 7) : html;
  }
  const tiers = r.pricingRecommendation?.tiers || [{ name: "Early access", price_eur: 0, includes: "Join the waitlist" }];
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(job.idea)}</title>
<style>body{font-family:system-ui;margin:0;color:#0f172a}header{padding:80px 24px;background:linear-gradient(135deg,#0b1428,#2f9e44);color:#fff;text-align:center}h1{font-size:44px;margin:0 0 12px}section{max-width:900px;margin:40px auto;padding:0 24px}.tiers{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px}.t{border:2px solid #e2e8f0;border-radius:14px;padding:18px}form{display:flex;gap:8px;justify-content:center;margin-top:24px}input{padding:12px;border-radius:10px;border:0;min-width:240px}button{padding:12px 18px;border-radius:10px;border:0;background:#ffb020;font-weight:700}</style></head>
<body><header><h1>${esc(job.idea)}</h1><p>${esc(r.positioning || r.summary)}</p><form><input placeholder="you@email.com"><button>Join the waitlist</button></form></header>
<section><h2>Why now</h2><ul>${(r.gaps || r.marketNotes || []).map((g) => `<li>${esc(g)}</li>`).join("")}</ul></section>
<section><h2>Pricing</h2><div class="tiers">${tiers.map((t) => `<div class="t"><b>${esc(t.name)}</b><h3>€${esc(t.price_eur)}</h3><p>${esc(t.includes)}</p></div>`).join("")}</div></section></body></html>`;
}
