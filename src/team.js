// Closing screen: the team behind Arctic Scout, each holding a ticket for the real thing:
// InterCity 23 to Lapland, Friday 4 December, 08:20. Seats still "???" — we want to get on that train.
const TEAM = ["Hai Dang", "Noa Hoque", "Hung La", "Son Nguyen"];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// A QR-looking code (decorative, not a real QR): finder squares plus a pattern seeded by the name.
function codeSvg(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  const N = 25, cells = [];
  const finder = (x, y) => x < 7 && y < 7;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const inF = finder(x, y) || finder(N - 1 - x, y) || finder(x, N - 1 - y);
      if (inF) {
        const fx = x < 7 ? x : N - 1 - x, fy = y < 7 ? y : N - 1 - y;
        const ring = Math.max(Math.abs(fx - 3), Math.abs(fy - 3));
        if (ring !== 2) cells.push([x, y]);
      } else if (rnd() > 0.52) cells.push([x, y]);
    }
  return `<svg viewBox="0 0 ${N} ${N}" class="tk-code" aria-hidden="true">${cells.map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1"/>`).join("")}</svg>`;
}

function ticket(name, i) {
  const code = `IC23-${name.split(" ")[0].toUpperCase().slice(0, 4)}-???`;
  return `<article class="tk">
    <header><span class="tk-brand">✦ Arctic Scout</span><span class="tk-date">Fri 4.12.2026</span></header>
    <div class="tk-route">
      <div><small>Helsinki</small><b>08:20</b></div>
      <span class="tk-arrow">→</span>
      <div class="r"><small>Rovaniemi</small><b>??:??</b></div>
    </div>
    <div class="tk-grid">
      <div><small>Train</small><b>IC 23</b></div>
      <div class="c"><small>Coach</small><b>???</b></div>
      <div class="r"><small>Seat</small><b>???</b></div>
    </div>
    <div class="tk-grid two">
      <div><small>Passenger</small><b>${esc(name)}</b></div>
      <div class="r"><small>Add-on</small><b>${["🎤 pitch", "🛠 build", "🧭 explore", "📈 sell"][i % 4]}</b></div>
    </div>
    <div class="tk-bottom">${codeSvg(name)}<div class="tk-status"><b>Seat pending</b><small>Valid only if we make the top 40</small><code>${esc(code)}</code></div></div>
  </article>`;
}

export function showTeam({ onAgain, onBack }) {
  let el = document.getElementById("team");
  if (!el) {
    el = document.createElement("div");
    el.id = "team";
    el.className = "overlay";
    document.body.appendChild(el);
  }
  el.innerHTML = `<div class="panel team-panel">
    <p class="team-kicker">InterCity 23 · Helsinki → Lapland · departs 08:20, Friday 4 December</p>
    <h2 class="team-title">We want to get on the train.</h2>
    <p class="team-sub">Four passengers. Seats still <b>???</b>. Put us in the top 40 and we'll ride north for real.</p>
    <div class="tk-row">${TEAM.map(ticket).join("")}</div>
    <p class="team-foot">Arctic Scout · built at NS27 Arctic Express by Hai Dang, Noa Hoque, Hung La and Son Nguyen · research by Keenable · payments by CREEM · reports by Claude</p>
    <div class="team-actions">${onBack ? `<button class="ghost" id="team-back">Back to report</button>` : ""}<button id="team-again">Ride again</button></div>
  </div>`;
  el.classList.remove("hidden");
  el.querySelector("#team-again").onclick = () => {
    el.classList.add("hidden");
    onAgain?.();
  };
  const back = el.querySelector("#team-back");
  if (back)
    back.onclick = () => {
      el.classList.add("hidden");
      onBack();
    };
}
