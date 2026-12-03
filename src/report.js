// The arrival report: headline numbers, charts and short bullets in collapsible sections.
// Never long prose: anything the model wrote as a paragraph is cut into short bullets.
// The same data also exports as a standalone HTML file (charts included) or Markdown.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "#");
const clip = (s, n) => {
  s = String(s ?? "").trim();
  return s.length > n ? s.slice(0, n - 1).replace(/[\s,;:.-]+\S*$/, "") + "…" : s;
};
// a paragraph becomes at most `max` short sentences
const bullets = (text, max = 3, n = 140) =>
  String(text ?? "")
    .split(/(?<=[.!?])\s+(?=[A-ZÅÄÖ0-9"“])/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, max)
    .map((x) => clip(x, n));
const ul = (xs, n = 140) => (xs?.length ? `<ul class="rp-list">${xs.map((x) => `<li>${esc(clip(x, n))}</li>`).join("")}</ul>` : "");
const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

// "€12/month", "$99 per year", "Free", "Mains from €24" → { v: euros, unit: "mo" | "once" } (null if no price).
// Subscriptions are compared per month (yearly ÷ 12); everything else (a meal, a ticket) is a one-off price.
const FX = { "€": 1, EUR: 1, $: 0.92, USD: 0.92, "£": 1.17, GBP: 1.17 };
export function parsePrice(pricing) {
  const s = String(pricing ?? "");
  if (!s || /not found|unknown|n\/a/i.test(s)) return null;
  const m = s.match(/(€|EUR|\$|USD|£|GBP)\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s?(€|EUR|\$|USD|£|GBP)/i);
  if (!m) return /\bfree\b/i.test(s) ? { v: 0, unit: "mo" } : null;
  const cur = (m[1] || m[4]).toUpperCase();
  let v = parseFloat((m[2] || m[3]).replace(",", ".")) * (FX[cur] ?? 1);
  const near = s.slice(m.index, m.index + m[0].length + 18);
  let unit = "once";
  if (/month|\/mo\b|mth|kk/i.test(near)) unit = "mo";
  else if (/year|yr|annual|vuosi|\/y\b/i.test(near)) (unit = "mo"), (v /= 12);
  return { v: Math.round(v * 100) / 100, unit };
}
export const monthlyEur = (p) => parsePrice(p)?.v ?? null;
const eur = (v) => (v === 0 ? "Free" : `€${v >= 100 ? Math.round(v) : v % 1 ? v.toFixed(2) : v}`);
const per = (unit) => (unit === "mo" ? "/mo" : "");
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};

// Horizontal bar chart: one series, one hue, an optional highlighted row. Thin bars with a
// rounded end, the value labelled at the bar end, and a hover tooltip on every row.
function barChart(rows, { unit = "", max = null, highlightLabel = "" } = {}) {
  if (!rows.length) return "";
  const top = max ?? Math.max(...rows.map((r) => r.value), 1);
  const rowH = 30, labelW = 150, w = 560, barW = w - labelW - 80, h = rows.length * rowH + 8;
  return `<svg class="rp-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(rows.map((r) => `${r.label} ${r.display}`).join(", "))}">
    ${[0.25, 0.5, 0.75, 1].map((f) => `<line x1="${labelW + f * barW}" x2="${labelW + f * barW}" y1="0" y2="${h - 4}" class="grid"/>`).join("")}
    ${rows
      .map((r, i) => {
        const y = i * rowH + 6, bw = Math.max(3, (r.value / top) * barW);
        return `<g class="row${r.hi ? " hi" : ""}"><title>${esc(r.tip || `${r.label}: ${r.display}`)}</title>
          <rect x="0" y="${y - 3}" width="${w}" height="${rowH - 2}" class="hit"/>
          <text x="${labelW - 10}" y="${y + 15}" class="lbl" text-anchor="end">${esc(clip(r.label, 20))}</text>
          <rect x="${labelW}" y="${y + 4}" width="${bw}" height="14" rx="4" class="bar"/>
          <text x="${labelW + bw + 8}" y="${y + 15}" class="val">${esc(r.display)}${r.value ? unit : ""}</text></g>`;
      })
      .join("")}
  </svg>${highlightLabel ? `<div class="rp-legend"><span class="sw"></span>Competitors <span class="sw hi"></span>${esc(highlightLabel)}</div>` : ""}`;
}

// the ride's ticket, as a receipt strip: who took the money (CREEM), what, and the order
function receipt(pay) {
  if (!pay) return "";
  const what =
    pay.via === "free" ? "Free Eco ride" : pay.via === "judge pass" ? `Judge pass · CREEM checkout (€${pay.listPrice}) skipped` : `€${pay.amount} paid`;
  return `<div class="rp-receipt"><span class="tk">🎟</span><span><b>${esc(pay.tier)}</b> · ${esc(what)}</span>
    <span class="by">via <b>CREEM</b>${pay.mode === "test" ? " · test mode" : ""}${pay.orderId ? ` · order <code>${esc(pay.orderId)}</code>` : pay.checkoutId ? ` · checkout <code>${esc(pay.checkoutId)}</code>` : ""}</span></div>`;
}

const section = (title, body, { open = false, count = null } = {}) =>
  body ? `<details class="rp-sec"${open ? " open" : ""}><summary>${esc(title)}${count != null ? ` <span class="rp-count">${count}</span>` : ""}</summary><div class="rp-body">${body}</div></details>` : "";

export function renderReport(journey, config, { forFile = false } = {}) {
  const r = journey.report || { summary: "The research didn't finish. Try another ride.", competitors: [] };
  const tier = config.tiers[journey.tier];
  const comps = r.competitors || [];
  // compare like with like: the unit most competitors use (monthly subscription or one-off price)
  const parsed = comps.map((c) => ({ c, p: parsePrice(c.pricing) })).filter((x) => x.p);
  const unit = parsed.length && parsed.filter((x) => x.p.unit === "mo").length * 2 >= parsed.length ? "mo" : "once";
  const priced = parsed.filter((x) => x.p.unit === unit).map((x) => ({ c: x.c, v: x.p.v }));
  const prices = priced.map((x) => x.v);
  const ps = journey.personas || [];
  const talked = ps.filter((p) => p.talked && p.interest != null);
  const avgIntent = talked.length ? Math.round(talked.reduce((a, p) => a + p.interest, 0) / talked.length) : null;
  const recTiers = r.pricingRecommendation?.tiers || [];
  const yourEntry = recTiers
    .map((t) => ({ t, v: Number(t.price_eur), unit: t.billing === "monthly" ? "mo" : "once" }))
    .filter((x) => x.v > 0 && x.unit === unit)
    .sort((a, b) => a.v - b.v)[0];
  const model = r.model ? (r.model.split("-")[1] || r.model).replace(/^./, (c) => c.toUpperCase()) : null;
  const when = new Date(journey.at || Date.now()).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const verdict = bullets(r.summary, 1, 120)[0] || "";

  // ===== at a glance: verdict, 4 numbers, pricing, chart, gaps, buyers =====
  let html = `<div class="rp">
  <div class="rp-head"><div class="rp-idea">${esc(journey.idea)}</div>
    <div class="rp-chips"><span>${esc(tier.label)}</span>${model ? `<span>Claude ${esc(model)}</span>` : ""}<span>${r.sourcesCount ?? 0} sources · Keenable</span><span>${esc(when)}</span></div></div>
  ${verdict ? `<p class="rp-verdict">${esc(verdict)}</p>` : ""}
  <div class="rp-kpis">
    <div class="kpi"><b>${comps.length}</b><span>competitors</span></div>
    <div class="kpi"><b>${prices.length ? `${eur(Math.min(...prices))}–${eur(Math.max(...prices))}` : "—"}</b><span>${prices.length ? `their prices${per(unit)}` : "no public prices"}</span></div>
    <div class="kpi hi"><b>${yourEntry ? eur(yourEntry.v) : "—"}</b><span>${yourEntry ? `your entry price${per(unit)}` : "pricing in Extra Plus"}</span></div>
    <div class="kpi"><b>${avgIntent != null ? `${avgIntent}%` : "—"}</b><span>${avgIntent != null ? "would buy" : "no pitches yet"}</span></div>
  </div>`;

  if (recTiers.length)
    html += `<div class="rp-block"><h3>Your pricing</h3><div class="price-tiers">${recTiers
      .slice(0, 3)
      .map((t) => `<div class="pt"><div class="n">${esc(clip(t.name, 22))}</div><div class="p">€${esc(t.price_eur)}<small>${t.billing === "monthly" ? "/mo" : " once"}</small></div><div class="inc">${esc(clip(t.includes, 48))}</div></div>`)
      .join("")}</div>${
      forFile
        ? ""
        : `<div class="creem-launch"><span><b>Launch with CREEM</b> <small>real products + checkout links</small></span><button id="launch-pricing">Launch in CREEM</button><div id="launch-result"></div></div>`
    }</div>`;

  if (priced.length) {
    const rows = priced.map(({ c, v }) => ({ label: c.name, value: v, display: eur(v), tip: `${c.name}: ${c.pricing}` }));
    if (yourEntry) rows.push({ label: "You", value: yourEntry.v, display: eur(yourEntry.v), hi: true, tip: `Your ${yourEntry.t.name}: €${yourEntry.t.price_eur}` });
    rows.sort((x, y) => x.value - y.value);
    html += `<div class="rp-block"><h3>You vs. competitors</h3>${barChart(rows.slice(0, 8), { unit: per(unit), highlightLabel: yourEntry ? "You" : "" })}</div>`;
  } else if (comps.length) {
    html += `<div class="rp-block"><h3>Competitors</h3><div class="rp-tags">${comps
      .slice(0, 8)
      .map((c) => `<a href="${safeUrl(c.url)}" target="_blank" rel="noopener">${esc(clip(c.name, 24))}</a>`)
      .join("")}</div></div>`;
  }

  if (r.gaps?.length)
    html += `<div class="rp-block"><h3>Gaps you can own</h3><ol class="rp-cards">${r.gaps.slice(0, 3).map((g) => `<li>${esc(clip(g, 70))}</li>`).join("")}</ol></div>`;

  if (talked.length) {
    const rows = talked.map((p) => ({ label: p.name.split(" ")[0], value: p.interest ?? 0, display: `${p.interest ?? 0}%`, tip: `${p.name}, ${p.who}${p.wouldPay ? ` · up to €${p.wouldPay}/mo` : ""}` }));
    html += `<div class="rp-block"><h3>Would they buy?</h3>${barChart(rows, { max: 100 })}</div>`;
  }

  // ===== full details: one closed drawer =====
  let more = "";
  if (comps.length)
    more += `<h4>Competitors</h4><div class="rp-table">${comps
      .map((c) => {
        const pp = parsePrice(c.pricing);
        return `<div class="rp-row"><div class="rp-name"><a href="${safeUrl(c.url)}" target="_blank" rel="noopener">${esc(clip(c.name, 28))}</a><small>${esc(host(c.url))}</small></div>
        <div class="rp-what" title="${esc(c.oneLiner)}">${esc(clip(c.oneLiner, 60))}</div>
        <div class="rp-price" title="${esc(c.pricing || "")}">${pp ? eur(pp.v) + (pp.v ? per(pp.unit) : "") : "—"}</div>
        ${c.strengths || c.weaknesses ? `<div class="rp-sw">${c.strengths ? `<span class="good" title="${esc(c.strengths)}">✓ ${esc(clip(c.strengths, 40))}</span>` : ""}${c.weaknesses ? `<span class="bad" title="${esc(c.weaknesses)}">✗ ${esc(clip(c.weaknesses, 40))}</span>` : ""}</div>` : ""}</div>`;
      })
      .join("")}</div>`;
  if (r.positioning) more += `<h4>Positioning</h4>${ul(bullets(r.positioning, 3), 100)}`;
  if (r.pricingRecommendation?.rationale) more += `<h4>Why this pricing</h4>${ul(bullets(r.pricingRecommendation.rationale, 2), 100)}`;
  const hist = (r.pricingHistory || []).filter((h) => h.change && !/not found/i.test(h.change));
  if (hist.length) more += `<h4>Price changes, 12 months</h4><ul class="rp-timeline">${hist.slice(0, 4).map((h) => `<li><b>${esc(h.competitor)}</b> ${esc(clip(h.change, 70))}</li>`).join("")}</ul>`;
  if (r.marketNotes?.length) more += `<h4>Market notes</h4>${ul(r.marketNotes.slice(0, 3), 90)}`;
  if (r.nextSteps?.length) more += `<h4>Next steps</h4><ul class="rp-check">${r.nextSteps.slice(0, 4).map((x) => `<li><label><input type="checkbox"> ${esc(clip(x, 80))}</label></li>`).join("")}</ul>`;
  if (ps.length && !talked.length) more += `<h4>Passengers</h4><p class="rp-note">You didn't pitch anyone this ride. Answer their questions next time.</p>`;
  if (journey.sources?.length)
    more += `<h4>Sources (${journey.sources.length})</h4><ol class="rp-sources">${journey.sources
      .slice(0, 40)
      .map((x) => `<li><a href="${safeUrl(x.url)}" target="_blank" rel="noopener">${esc(clip(x.title || x.url, 70))}</a></li>`)
      .join("")}</ol>`;
  if (more) html += `<details class="rp-sec rp-more"><summary>Full details</summary><div class="rp-body">${more}</div></details>`;

  if (!forFile) {
    if (journey.tier === "plus")
      html += `<div class="rp-launch"><b>${journey.landingReady ? "Landing page built on the ride" : "Landing page"}</b><button id="make-landing">${journey.landingReady ? "Open it" : "Build it"}</button><div id="landing-result"></div></div>`;
    else html += `<div class="upsell"><b>Pricing advice, strategy and a CREEM launch</b> <button id="upgrade">Extra Plus, €10</button></div>`;
  }
  return html + `${receipt(journey.payment)}</div>`;
}

// ---------- downloads ----------
export function reportMarkdown(journey, config) {
  const r = journey.report || {};
  const t = config.tiers[journey.tier];
  const L = [`# ${journey.idea}`, "", `*${config.productName} · ${t.label} · ${r.sourcesCount ?? 0} sources via Keenable · ${new Date(journey.at || Date.now()).toISOString().slice(0, 10)}*`, "", "## In short", ...bullets(r.summary, 3, 200).map((b) => `- ${b}`), ""];
  if (r.competitors?.length) {
    L.push("## Competitors", "", "| Competitor | What | Price | Strong | Weak |", "|---|---|---|---|---|");
    for (const c of r.competitors) {
      const pp = parsePrice(c.pricing);
      const v = pp?.v ?? null;
      const cell = (x) => String(x ?? "").replace(/\|/g, "/").replace(/\n/g, " ");
      L.push(`| [${cell(c.name)}](${c.url}) | ${cell(clip(c.oneLiner, 80))} | ${v != null ? eur(v) + (v ? per(pp.unit) : "") : cell(c.pricing) || "—"} | ${cell(clip(c.strengths, 60))} | ${cell(clip(c.weaknesses, 60))} |`);
    }
    L.push("");
  }
  if (r.gaps?.length) L.push("## Gaps you can own", ...r.gaps.map((g, i) => `${i + 1}. ${g}`), "");
  if (r.positioning) L.push("## Positioning", ...bullets(r.positioning, 4, 200).map((b) => `- ${b}`), "");
  if (r.pricingRecommendation?.tiers?.length)
    L.push("## Recommended pricing", ...r.pricingRecommendation.tiers.map((x) => `- **${x.name}**: €${x.price_eur}${x.billing === "monthly" ? "/mo" : " one-off"} · ${x.includes}`), "");
  const hist = (r.pricingHistory || []).filter((h) => h.change && !/not found/i.test(h.change));
  if (hist.length) L.push("## Pricing changes, last 12 months", ...hist.map((h) => `- **${h.competitor}**: ${h.change}${h.source ? ` ([source](${h.source}))` : ""}`), "");
  if (r.marketNotes?.length) L.push("## Market notes", ...r.marketNotes.map((m) => `- ${m}`), "");
  const ps = journey.personas || [];
  if (ps.length)
    L.push("## Passenger panel", ...ps.map((p) => `- **${p.name}** (${p.who}): ${p.talked ? `${p.interest}% likely to buy${p.wouldPay ? `, up to €${p.wouldPay}/mo` : ""}` : `asked "${p.opener}"`}`), "");
  if (r.nextSteps?.length) L.push("## Next steps this week", ...r.nextSteps.map((s) => `- [ ] ${s}`), "");
  if (journey.sources?.length) L.push("## Sources", ...journey.sources.slice(0, 60).map((s) => `- [${s.title || s.url}](${s.url})`), "");
  return L.join("\n");
}

const FILE_CSS = `:root{--bar:#0f8f6a;--hi:#e11d48;--ink:#0f172a;--muted:#64748b;--line:#e2e8f0}
body{font:15px/1.5 system-ui,sans-serif;color:var(--ink);max-width:900px;margin:32px auto;padding:0 20px}
a{color:#0f766e}.rp-idea{font-size:28px;font-weight:800}.rp-chips span{display:inline-block;margin:6px 6px 0 0;padding:2px 10px;border:1px solid var(--line);border-radius:99px;font-size:12px;color:var(--muted)}
.rp-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.kpi{border:1px solid var(--line);border-radius:12px;padding:12px}.kpi b{display:block;font-size:22px}.kpi span{font-size:12px;color:var(--muted)}
.rp-tldr h4{margin:0}details{border-top:1px solid var(--line);padding:6px 0}summary{font-weight:700;font-size:17px;cursor:pointer;padding:6px 0}.rp-count{color:var(--muted);font-weight:400;font-size:13px}
.rp-chart{width:100%;max-width:620px}.rp-chart .grid{stroke:var(--line)}.rp-chart .bar{fill:var(--bar)}.rp-chart .hi .bar{fill:var(--hi)}.rp-chart .lbl,.rp-chart .val{font-size:12px;fill:var(--ink)}.rp-chart .hit{fill:transparent}
.rp-legend{font-size:12px;color:var(--muted)}.sw{display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--bar);margin:0 4px 0 10px}.sw.hi{background:var(--hi)}
.rp-row{display:grid;grid-template-columns:180px 1fr 90px;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)}.rp-name small{display:block;color:var(--muted)}.rp-sw{grid-column:1/-1;font-size:13px}.rp-sw span{margin-right:14px}.good{color:#047857}.bad{color:#b91c1c}
.price-tiers{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}.rp-block h3,.rp-more h4{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:16px 0 6px}.rp-verdict{font-size:17px}.rp-cards li{margin:4px 0}.rp-receipt{font-size:13px;color:var(--muted);margin-top:12px}.pt{border:1px solid var(--line);border-radius:12px;padding:12px}.pt .p{font-size:22px;font-weight:800}.rp-note{font-size:13px;color:var(--muted)}
@media print{details{break-inside:avoid}}`;

export function reportFileHtml(journey, config) {
  const body = renderReport(journey, config, { forFile: true }).replace(/<details class="(rp-sec[^"]*)">/g, '<details class="$1" open>'); // the file shows everything
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(journey.idea)} · ${esc(config.productName)} report</title><style>${FILE_CSS}</style></head><body>${body}<p class="rp-note">Made with ${esc(config.productName)} · research by Keenable · written by Claude</p></body></html>`;
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const fileSlug = (idea) =>
  String(idea || "report").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "report";
