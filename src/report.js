const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const list = (xs) => (xs?.length ? `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "#");

export function renderReport(journey, config) {
  const r = journey.report || { summary: "The research didn't finish. Try another ride.", competitors: [] };
  const tier = config.tiers[journey.tier];
  let html = `<div class="r-meta">${esc(tier.label)} · “${esc(journey.idea)}” · ${r.sourcesCount ?? 0} web sources via Keenable${r.model ? ` · written by ${esc(r.model)}` : ""}</div>
    <p class="r-summary">${esc(r.summary)}</p>
    <div class="r-grid">${(r.competitors || [])
      .map(
        (c) => `<div class="comp"><a href="${safeUrl(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>
        <div class="one">${esc(c.oneLiner)}</div>
        ${c.pricing ? `<div class="kv"><b>Pricing</b> ${esc(c.pricing)}</div>` : ""}
        ${c.strengths ? `<div class="kv"><b>Strong</b> ${esc(c.strengths)}</div>` : ""}
        ${c.weaknesses ? `<div class="kv"><b>Weak</b> ${esc(c.weaknesses)}</div>` : ""}</div>`
      )
      .join("")}</div>`;
  if (r.marketNotes?.length) html += `<div class="r-section"><h3>Market notes</h3>${list(r.marketNotes)}</div>`;
  const hist = (r.pricingHistory || []).filter((h) => h.change && !/not found/i.test(h.change));
  if (hist.length)
    html += `<div class="r-section"><h3>Pricing history (last 12 months)</h3><ul>${hist
      .map((h) => `<li><b>${esc(h.competitor)}</b>: ${esc(h.change)}${h.source ? ` <a href="${safeUrl(h.source)}" target="_blank" rel="noopener">source</a>` : ""}</li>`)
      .join("")}</ul></div>`;
  if (r.gaps?.length) html += `<div class="r-section"><h3>Gaps you can own</h3>${list(r.gaps)}</div>`;
  if (r.positioning) html += `<div class="r-section"><h3>Positioning</h3><p>${esc(r.positioning)}</p></div>`;
  const pr = r.pricingRecommendation;
  if (pr?.tiers?.length) {
    html += `<div class="r-section"><h3>Recommended pricing</h3><p>${esc(pr.rationale)}</p>
      <div class="price-tiers">${pr.tiers
        .map((t) => `<div class="pt"><div class="n">${esc(t.name)}</div><div class="p">€${esc(t.price_eur)}<small>${t.billing === "monthly" ? "/mo" : ""}</small></div><div>${esc(t.includes)}</div></div>`)
        .join("")}</div>
      <p><button id="launch-pricing">Launch these prices in CREEM</button></p><div id="launch-result"></div></div>`;
  }
  if (r.nextSteps?.length) html += `<div class="r-section"><h3>Next steps this week</h3>${list(r.nextSteps)}</div>`;
  // The passengers you met on the train = a first buyer panel
  const ps = journey.personas || [];
  if (ps.length) {
    const talked = ps.filter((p) => p.talked && p.interest != null);
    const avg = talked.length ? Math.round(talked.reduce((a, p) => a + p.interest, 0) / talked.length) : null;
    html += `<div class="r-section"><h3>Passenger panel · would they buy?</h3>
      <p>${talked.length ? `You pitched ${talked.length} of ${ps.length} passengers. Average buying intent: <b>${avg}%</b>.` : "You didn't talk to any passengers this time. Next ride, answer their questions to test your pitch."}</p>
      <div class="verdicts">${ps
        .map((p) => `<div class="verdict"><b>${esc(p.name)}</b> <small>${esc(p.who)}</small><div class="bar"><i style="width:${p.interest ?? 0}%"></i></div>${
          p.talked ? `${p.interest}% likely to buy${p.wouldPay ? ` · up to €${esc(p.wouldPay)}/mo` : ""}` : `Asked: “${esc(p.opener)}”`
        }</div>`)
        .join("")}</div></div>`;
  }
  if (journey.tier === "plus")
    html += `<div class="r-section"><h3>Launch it</h3><p>Turn this research into a landing page with your positioning and pricing, ready to publish (or rebuild in Framer).</p>
      <p><button id="make-landing">Build my landing page</button></p><div id="landing-result"></div></div>`;
  if (journey.tier !== "plus")
    html += `<div class="upsell"><b>Want the full picture?</b> Extra Plus reads every pricing page, asks you clarifying questions, and builds a pricing plan you can launch in CREEM in one click. <button id="upgrade">Upgrade to Extra Plus · €10</button></div>`;
  if (journey.sources?.length)
    html += `<details class="sources"><summary>${journey.sources.length} sources</summary><ol>${journey.sources
      .slice(0, 80)
      .map((s) => `<li><a href="${safeUrl(s.url)}" target="_blank" rel="noopener">${esc(s.title || s.url)}</a>${s.published_at ? ` · ${esc(s.published_at.slice(0, 10))}` : ""}</li>`)
      .join("")}</ol></details>`;
  return html;
}
