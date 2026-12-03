import * as THREE from "three";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { buildWorld } from "./world.js";
import { renderReport, reportMarkdown, reportFileHtml, download, fileSlug } from "./report.js";
import { showTeam } from "./team.js";
import { addChristmas } from "./christmas.js";
import { addGuide } from "./guide.js";
import { addOpenWorld } from "./ow/core.js";
import { addOcclusion } from "./occlusion.js";
import "@fontsource/michroma/400.css"; // the wide display face for the Arctic Express wordmark, bundled so it works offline

const $ = (id) => document.getElementById(id);
// Where the API lives. Empty = same origin (dev, or one service serving both). On Vercel, set
// VITE_API_BASE to the API's URL (e.g. https://arctic-scout-api.onrender.com) before building.
const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");
const api = async (path, opts = {}) => {
  const r = await fetch(API_BASE + path, { headers: { "Content-Type": "application/json" }, ...opts });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status });
  return j;
};
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
$("scene").appendChild(renderer.domElement);
const labels = new CSS2DRenderer();
Object.assign(labels.domElement.style, { position: "absolute", top: "0", pointerEvents: "none" });
$("scene").appendChild(labels.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  labels.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  window.__xmas?.setSize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
resize();
const world = buildWorld(scene);
window.__world = world; // handy for debugging in the console
const ow = addOpenWorld({ scene, world, camera }); // the open-world districts at both stations, see src/ow
const occ = addOcclusion({ scene, world, camera }); // fade props / x-ray the player when something hides them
window.__occ = occ.debug;
window.__ow = ow;
const xmas = addChristmas({ scene, world, renderer, camera }); // decorations + bloom, see christmas.js
window.__xmas = xmas;
const guide = addGuide({ scene, world, camera }); // arrows + beacon + pointer to the next goal, see guide.js
xmas.setSize(innerWidth, innerHeight);

// ---------- state ----------
let config = null;
let journey = null;
let shownProgress = 0;
let ridingSince = 0;
const keys = new Set();
let dialog = null; // { actor, mode: "info" | "question" | "chat" }
let activeQuestion = null;
let pendingQuestion = null;
let disrupted = false;
let soundOn = true;

// ---------- voice: ElevenLabs narration through our server, browser speech as fallback ----------
// One voice at a time. Conductor announcements win: they cut off chatter and replace any
// announcement still waiting, so nothing piles up and plays late. Chatter only plays when
// nothing else is being said, otherwise it's dropped.
const voice = { queue: [], current: null, startedAt: 0, ttsBroken: false };
function playNextLine() {
  if (voice.current || !voice.queue.length) return;
  const line = voice.queue.shift();
  if (line.stale && line.stale()) return playNextLine(); // the train has already moved past what this line is about
  const token = {};
  voice.current = { ...line, token };
  voice.startedAt = performance.now();
  const done = () => {
    if (voice.current?.token !== token) return;
    voice.current = null;
    playNextLine();
  };
  if (!config?.tts || voice.ttsBroken) return browserSpeak(line, done);
  fetch(API_BASE + "/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: line.text, who: line.kind === "announce" ? "conductor" : "chatter" }),
  })
    .then((r) => {
      if (!r.ok) throw new Error(`TTS ${r.status}`);
      return r.blob();
    })
    .then((blob) => {
      if (voice.current?.token !== token) return; // cut off while it was loading
      const audio = new Audio(URL.createObjectURL(blob));
      voice.current.audio = audio;
      audio.onended = audio.onerror = () => {
        URL.revokeObjectURL(audio.src);
        done();
      };
      audio.play().catch(done);
    })
    .catch((e) => {
      console.warn("[voice] ElevenLabs unavailable, using the browser voice:", e.message);
      voice.ttsBroken = true;
      if (voice.current?.token === token) browserSpeak(line, done);
    });
}
function browserSpeak(line, done) {
  if (!("speechSynthesis" in window)) return done();
  const u = new SpeechSynthesisUtterance(line.text);
  u.lang = "en-GB";
  u.rate = 1.05;
  const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith("en"));
  if (v) u.voice = v;
  u.onend = u.onerror = done;
  speechSynthesis.speak(u);
}
// stop whatever is playing right now (its done-callback is ignored because `current` changes)
function cutCurrent() {
  const c = voice.current;
  voice.current = null;
  c?.audio?.pause();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}
function stopVoice() {
  voice.queue.length = 0;
  cutCurrent();
}
function voiceOk() {
  if (!soundOn || document.hidden) return false;
  // never stay stuck on a line whose end event got lost
  if (voice.current && performance.now() - voice.startedAt > 25000) cutCurrent();
  return true;
}
// Ambient line: plays only if the voice is free.
function speak(text) {
  if (!voiceOk() || voice.current || voice.queue.length) return;
  voice.queue.push({ text, kind: "chatter" });
  playNextLine();
}
// Conductor announcement: interrupts chatter, replaces an older announcement that hasn't started.
// `stale` (optional) says when the line is no longer true, e.g. the train already passed the next stop.
function announce(text, stale = null) {
  say(world.conductor, text);
  if (!voiceOk()) return;
  voice.queue = [{ text, kind: "announce", stale }];
  if (voice.current?.kind === "chatter") cutCurrent();
  playNextLine();
}
$("sound").onclick = () => {
  soundOn = !soundOn;
  $("sound").textContent = soundOn ? "🔊" : "🔇";
  if (!soundOn) stopVoice();
};
// a tab in the background never talks over the one you're looking at
document.addEventListener("visibilitychange", () => document.hidden && stopVoice());

// ---------- labels & bubbles ----------
// Name tags only show when you're close to someone (or they're talking), so the
// carriage isn't covered in floating labels. Objects (food, sauna) only label the one you'd interact with.
const nameTags = []; // { owner, el, thing }
function nameTag(owner, html, cls = "npc-label", y = 2.1, thing = false) {
  const l = attachLabel(owner.mesh, html, cls, y);
  l.element.classList.add("off");
  nameTags.push({ owner, el: l.element, thing });
  return l;
}
const tmpV = new THREE.Vector3();
function updateLabels(near) {
  const pp = world.player.position;
  const riding = journey && !journey.done;
  for (let i = nameTags.length - 1; i >= 0; i--) if (!nameTags[i].owner.mesh.parent) nameTags.splice(i, 1);
  // people: the one you'd talk to, anyone speaking nearby, and at most the 3 closest within 2.4 m
  const close = new Set(
    nameTags
      .filter((t) => !t.thing)
      .map((t) => {
        t.owner.mesh.getWorldPosition(tmpV);
        return { t, d: Math.hypot(tmpV.x - pp.x, tmpV.z - pp.z) };
      })
      .filter((x) => x.d < 2.4 || (x.t.owner.bubble && x.d < 10))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map((x) => x.t)
  );
  for (const t of nameTags) {
    const show = riding && (near === t.owner || (!t.thing && close.has(t)));
    t.el.classList.toggle("off", !show);
  }
  // speech bubbles far down the train fade out; questions always stay
  for (const a of [...Object.values(world.agents), ...Object.values(world.passengers), world.conductor, ...world.extras]) {
    if (!a.bubble) continue;
    a.mesh.getWorldPosition(tmpV);
    const far = Math.hypot(tmpV.x - pp.x, tmpV.z - pp.z) > 10 && !a.bubble.element.classList.contains("question");
    a.bubble.element.classList.toggle("off", far || !riding);
  }
}
function attachLabel(obj, html, cls = "npc-label", y = 2.1) {
  const div = document.createElement("div");
  div.className = cls;
  div.innerHTML = html;
  const l = new CSS2DObject(div);
  l.position.set(0, y, 0);
  obj.add(l);
  return l;
}
function say(actor, text, kind = "") {
  if (!actor) return;
  if (actor.bubble) actor.mesh.remove(actor.bubble);
  actor.bubble = attachLabel(actor.mesh, escapeHtml(text), `bubble ${kind}`, 2.25);
  clearTimeout(actor.bubbleTimer);
  if (kind !== "question" && kind !== "thought") actor.bubbleTimer = setTimeout(() => { actor.mesh.remove(actor.bubble); actor.bubble = null; }, 4500);
  actor.lastLine = text;
}
world.attachMailboxLabels((m) =>
  m.kind === "mailbox" ? attachLabel(m.mesh, "📬 <b>YOUR REPORT</b>", "npc-label mine", 2.1) : nameTag(m, m.family, "npc-label small", 1.75, true)
);
world.attachThingLabels((t) =>
  t.kind === "extra" || t.kind === "staff"
    ? nameTag(t, `${t.name} <small>${t.role}</small>`)
    : nameTag(t, t.name, "npc-label", t.kind === "food" ? 0.55 : 1.2, true)
);

// ---------- ticket office ----------
async function initOffice() {
  for (let i = 0; ; i++) {
    try {
      config = await api("/api/config");
      break;
    } catch {
      $("office-error").textContent = "Can't reach the station server. Retrying…";
      $("office-error").classList.remove("hidden");
      await wait(Math.min(5000, 1000 * (i + 1)));
    }
  }
  $("office-error").classList.add("hidden");
  document.title = config.productName;
  document.querySelector(".logo").textContent = config.productName.toLowerCase();
  const t = config.tiers;
  // short model name for the chip: "claude-opus-5-5" -> "Opus"
  const modelName = (id) => (id.split("-")[1] || id).replace(/^./, (c) => c.toUpperCase());
  const card = (key, perk, cta) => `
    <div class="ticket ${key}">
      ${key === "plus" ? '<span class="badge">Most popular</span>' : ""}
      <div class="t-head"><span class="cls">${t[key].label}</span><span class="price">${t[key].priceEur ? "€" + t[key].priceEur : "Free"}</span></div>
      <p class="perk">${perk}</p>
      <span class="model">Claude ${modelName(config.models[key])}</span>
      <button data-tier="${key}">${cta}</button>
      ${key !== "eco" ? `<span class="creem-badge" title="CREEM is the merchant of record: card, tax and receipt">🔒 Checkout by <b>CREEM</b> · VAT incl.</span>` : `<span class="creem-badge">Upgrade any time via <b>CREEM</b></span>`}
      ${key !== "eco" && config.judgePass ? `<button class="judge" data-tier="${key}" data-judge="1" title="Skips the CREEM test checkout so judges can ride straight away">Judge pass · skip CREEM checkout</button>` : ""}
    </div>`;
  $("tickets").innerHTML =
    card("eco", `A quick scan of your top ${t.eco.competitors} competitors.`, "Board free") +
    card("comfort", `Deep research on ${t.comfort.competitors} competitors, pricing pages included.`, "Buy ticket") +
    card("plus", "Everything above, plus pricing history, strategy and a CREEM launch.", "Buy ticket");
  renderHistory();
  $("tickets").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tier]");
    if (b) buy(b.dataset.tier, Boolean(b.dataset.judge), b);
  });
}

async function buy(tier, judgePass, btn) {
  const idea = $("idea").value.trim();
  const err = $("office-error");
  err.classList.add("hidden");
  if (!idea) {
    err.textContent = "First tell us what you're building.";
    err.classList.remove("hidden");
    $("idea").focus();
    return;
  }
  btn.disabled = true;
  try {
    const r = await api("/api/journeys", { method: "POST", body: JSON.stringify({ idea, tier, judgePass }) });
    if (r.checkoutUrl) {
      location.href = r.checkoutUrl; // CREEM hosted checkout, comes back with ?journey=<id>
      return;
    }
    board(r.id, tier, idea);
  } catch (e) {
    err.textContent = e.status ? e.message : "No connection to the station. Check your internet and try again.";
    err.classList.remove("hidden");
  } finally {
    btn.disabled = false;
  }
}

async function resumeFromCheckout(id) {
  $("office").classList.add("hidden");
  $("validating").classList.remove("hidden");
  for (let i = 0; i < 60; i++) {
    try {
      const j = await api(`/api/journeys/${id}`);
      if (j.status !== "awaiting_payment") {
        $("validating").classList.add("hidden");
        history.replaceState(null, "", "/");
        board(id, j.tier, j.idea);
        return;
      }
    } catch {}
    await wait(1500);
  }
  $("validating").querySelector("p").textContent = "We couldn't confirm the payment yet. Is the CREEM webhook forwarding running?";
}

// ---------- boarding ----------
function board(id, tier, idea) {
  // Story: you start on the platform at Helsinki, walk aboard, ride north, step out into the
  // snow at Rovaniemi and pick up your report from your mailbox by the road.
  journey = { id, tier, idea, eventCount: 0, done: false, failures: 0, approached: new Set(), personas: [], announced: {}, phase: "platform" };
  shownProgress = 0;
  $("office").classList.add("hidden");
  $("report").classList.add("hidden");
  $("hud").classList.remove("hidden");
  $("skip-walk").classList.add("hidden");
  $("feed").innerHTML = "";
  $("feed").classList.remove("open");
  $("ticket-chip").className = `tier-${tier}`;
  $("ticket-chip").innerHTML = `<b>${config.tiers[tier].label}</b><span title="${escapeHtml(idea)}">${escapeHtml(idea)}</span>`;
  showHelp(true);
  clearTimeout(helpTimer);
  helpTimer = setTimeout(() => showHelp(false), 12000);
  world.resetGear();
  ow.onBoard();
  world.setupAgents(tier, config.agents, (a) => nameTag(a, `${a.name} <small>${a.role}</small>`));
  world.setStation("helsinki");
  world.setDoors(true);
  world.setSpeed(0);
  world.placeOnPlatform(tier);
  world.conductor.label ||= nameTag(world.conductor, `Conductor`);
  feed("Conductor", "You're at Helsinki Central. InterCity 23 to Rovaniemi leaves from track 9, right behind the station hall. Walk in and board through the glowing yellow door. Hold Shift to hurry.", "question");
  announce("InterCity 23 to Rovaniemi is boarding on track nine. It's minus twenty-five in Lapland, so grab a jacket and boots in the restaurant car.");
  poll();
  scheduleEasterEggs();
}

// The conductor comes through and checks your ticket: the moment CREEM shows up on the train.
function ticketCheckLine(pay) {
  if (!pay || pay.via === "free") return { text: "Lippu, kiitos! Eco ticket, free ride. Upgrades are sold through CREEM, just ask.", ok: true };
  if (pay.via === "judge pass") return { text: `Lippu, kiitos! Judge pass, ${pay.tier}. The €${pay.listPrice} CREEM checkout was skipped for you.`, ok: true };
  return { text: `Lippu, kiitos! ${pay.tier}, €${pay.amount} paid via CREEM${pay.orderId ? `, order ${pay.orderId}` : ""}. Validated ✓`, ok: true };
}
function maybeCheckTicket(now) {
  if (!journey || journey.phase !== "riding" || journey.ticketChecked || dialog) return;
  const near = world.conductor.mesh.position.distanceTo(world.player.position) < 2.4;
  if (!near && now - ridingSince < 28000) return;
  journey.ticketChecked = true;
  const { text } = ticketCheckLine(journey.payment);
  say(world.conductor, text);
  feed("Konduktööri", text, "found");
  speak("Ticket, please!");
  const pay = journey.payment;
  const toast = document.createElement("div");
  toast.className = "creem-toast";
  toast.innerHTML = `<span class="ck">✓</span><div><b>${pay?.via === "free" ? "Free ride" : pay?.via === "judge pass" ? "Judge pass" : `€${pay?.amount ?? ""} paid`}</b><small>${escapeHtml(pay?.tier || "")} · ticket checked · CREEM${pay?.mode === "test" ? " test mode" : ""}</small></div>`;
  $("hud").appendChild(toast);
  setTimeout(() => toast.remove(), 5500);
}

function departIfBoarded() {
  if (journey?.phase !== "platform" || !world.isAboard()) return; // fully inside, not standing in the doorway
  journey.phase = "riding";
  ridingSince = performance.now();
  world.setDoors(false);
  world.setStation("riding"); // the train pulls out: Helsinki Central and the platform are left behind
  if (!disrupted) world.setSpeed(1);
  const mins = Math.round(config.ride.expected[journey.tier] / 60) || 1;
  say(world.conductor, `Doors closing. Welcome aboard InterCity 23. Next stop Rovaniemi, in about ${mins} minute${mins === 1 ? "" : "s"}. Your agents are already at work.`);
  if (pendingQuestion) setTimeout(() => !dialog && pendingQuestion && askQuestion(pendingQuestion), 2500);
}

function arriveAtStation() {
  journey.phase = "arrived";
  world.setSpeed(0);
  world.setStation("rovaniemi");
  world.setDoors(true);
  if (dialog) closeDialog();
  // spoken: you've arrived in Lapland and here's what to do next
  announce(
    "Rovaniemi, final stop. Welcome to Lapland! Step out through the yellow door and follow the path to Kaamos Lodge. Your report is waiting in the glowing mailbox along the way." +
      (world.gear.size < 2 ? " It's minus twenty-five out there, so grab a jacket and boots from the restaurant car first." : " Enjoy the snow!")
  );
  // easter egg: Santa tumbles off his sleigh onto the platform right outside your window
  ow.onArrive();
  world.santaFall((santa, line) => {
    santa.label ||= nameTag(santa, "Santa Claus");
    say(santa, line);
    feed("Santa Claus", line);
  });
  feed("Conductor", "Rovaniemi! Step out through the yellow door and follow the path to Kaamos Lodge (→). Your report is in your mailbox along the way (press E or O).", "done");
  if (world.gear.size < 2) feed("Conductor", "It's −25 °C and you're missing winter gear. You'll be slow and shivering out there.", "warn");
  setTimeout(() => journey?.phase === "arrived" && $("skip-walk").classList.remove("hidden"), 30000);
}

async function poll() {
  if (!journey || journey.done) return;
  try {
    const j = await api(`/api/journeys/${journey.id}?since=${journey.eventCount}`);
    if (journey.failures >= 2) endDisruption();
    journey.failures = 0;
    journey.eventCount = j.eventCount;
    journey.progress = j.progress;
    for (const ev of j.events) onEvent(ev);
    if (j.personas?.length && !Object.keys(world.passengers).length)
      world.setupPassengers(j.personas, (a) => nameTag(a, `${a.name} <small>Passenger</small>`));
    journey.personas = j.personas || journey.personas;
    journey.payment = j.payment || journey.payment;
    showKeenableThoughts();
    if (j.question && (!activeQuestion || activeQuestion.id !== j.question.id)) {
      if (dialog || anyoneWalking() || journey.phase !== "riding") pendingQuestion = j.question;
      else askQuestion(j.question);
    }
    if (j.status === "done") {
      journey.report = j.report;
      journey.landingReady = j.landingReady;
      journey.sources = j.sources;
      journey.researchDone = true;
    }
    if (j.status === "error") journey.researchDone = true;
  } catch (e) {
    if (e.status === 404) {
      startDisruption("The server lost our booking (it probably restarted). Please board again.");
      journey.researchDone = true;
      return;
    }
    if (++journey.failures === 2) startDisruption();
  }
  setTimeout(poll, journey.failures ? Math.min(5000, 900 * journey.failures) : 900);
}

// towns along the line (share of the trip), so a disruption is always somewhere just ahead of the train
const LINE_TOWNS = [["Riihimäki", 0.07], ["Hämeenlinna", 0.12], ["Tampere", 0.2], ["Seinäjoki", 0.4], ["Kokkola", 0.55], ["Oulu", 0.756], ["Kemi", 0.88], ["Rovaniemi", 1]];
function onEvent(ev) {
  const actor = ev.agent === "conductor" ? world.conductor : world.agents[ev.agent];
  const name = actor?.name || ev.agent;
  if (ev.kind === "disruption") {
    const town = (LINE_TOWNS.find(([, t]) => t > shownProgress + 0.01) || LINE_TOWNS[LINE_TOWNS.length - 1])[0];
    ev = { ...ev, text: ev.text.replace("on the line ahead", `near ${town}`) };
  }
  feed(name, ev.text, ev.kind);
  if (ev.kind === "disruption") {
    flashDisruption(ev.text);
    return;
  }
  if (ev.kind !== "question") say(actor, ev.text);
  if (actor?.laptop) actor.laptop.material.emissiveIntensity = 2.5;
}
function feed(name, text, kind = "") {
  const div = document.createElement("div");
  div.className = `feed-item ${kind}`;
  div.innerHTML = `<b>${escapeHtml(name)}</b> ${escapeHtml(text)}`;
  const f = $("feed");
  const atBottom = f.scrollTop + f.clientHeight >= f.scrollHeight - 8;
  f.appendChild(div);
  while (f.children.length > 60) f.firstChild.remove();
  if (atBottom || !f.classList.contains("open")) f.scrollTop = f.scrollHeight;
}
function toggleLog(open = !$("feed").classList.contains("open")) {
  $("feed").classList.toggle("open", open);
  $("feed").scrollTop = $("feed").scrollHeight;
}
let helpTimer = 0;
function showHelp(on) {
  $("help").classList.toggle("faded", !on);
}

// ---------- train disruption (network / API trouble) ----------
const trainSpeed = (v) => journey?.phase === "riding" && world.setSpeed(v);
function startDisruption(msg) {
  if (disrupted) return;
  disrupted = true;
  trainSpeed(0);
  $("disruption-text").textContent = msg || "We lost the connection. The train has stopped. Reconnecting…";
  $("disruption").classList.remove("hidden");
  announce("Dear passengers, we have a traffic disruption. We'll continue as soon as the line is clear.");
}
function endDisruption() {
  if (!disrupted) return;
  disrupted = false;
  trainSpeed(1);
  $("disruption").classList.add("hidden");
  announce("The line is clear. We narrowly escaped that one! Continuing north.");
}
function flashDisruption(text) {
  if (disrupted) return;
  trainSpeed(0.15);
  $("disruption-text").textContent = text;
  $("disruption").classList.remove("hidden");
  setTimeout(() => { if (!disrupted) { trainSpeed(1); $("disruption").classList.add("hidden"); } }, 6000);
}
addEventListener("offline", () => journey && !journey.done && startDisruption("You're offline. The train has stopped until the connection is back."));
addEventListener("online", () => endDisruption());

// ---------- agents' clarifying questions (Extra Plus) ----------
function anyoneWalking() {
  return [...Object.values(world.agents), ...Object.values(world.passengers)].some((a) => a.target);
}
function askQuestion(q) {
  activeQuestion = q;
  pendingQuestion = null;
  const a = world.agents[q.agent];
  if (!a) return;
  a.walkTo(world.player.position.clone().add(new THREE.Vector3(1.0, 0, 0)), () => {
    say(a, q.text, "question");
    openDialog(a, q.text, "question");
  });
}

// ---------- passengers: simulated buyers walk up and talk ----------
// the latest copy of a passenger's persona (the server fills in Keenable findings after boarding)
const personaOf = (actor) => journey?.personas?.find((p) => p.id === actor.key) || actor.persona;
const thoughtText = (p) => `💭 ${p.mood} with Keenable…`;
// passengers who "think with Keenable" show what they're doing while the web search runs
function showKeenableThoughts() {
  for (const a of Object.values(world.passengers)) {
    const p = personaOf(a);
    const thinking = p?.keenable && (p.thinking || a.pondering);
    const showing = a.bubble?.element.classList.contains("thought");
    if (thinking && !showing && !(dialog?.actor === a)) say(a, thoughtText(p), "thought");
    if (!thinking && showing) { a.mesh.remove(a.bubble); a.bubble = null; }
  }
}
const sourceLine = (p) => (p?.source ? `<div class="keenable-src">🔎 Looked up with Keenable · <a href="${escapeHtml(p.source.url)}" target="_blank" rel="noopener">${escapeHtml(p.source.host)}</a></div>` : "");
function maybeSendPassenger() {
  if (!journey || journey.phase !== "riding" || dialog || disrupted || anyoneWalking() || pendingQuestion) return;
  // a Keenable thinker only comes over once the search has found something to ask about
  const next = Object.values(world.passengers).find((a) => !journey.approached.has(a.key) && !personaOf(a)?.thinking);
  if (!next) return;
  journey.approached.add(next.key);
  const p = personaOf(next);
  const go = () => {
    next.pondering = false;
    showKeenableThoughts();
    next.walkTo(world.player.position.clone().add(new THREE.Vector3(-1.0, 0, 0)), () => {
      const q = personaOf(next).opener;
      say(next, q, "question");
      openDialog(next, q, "chat");
      $("dialog-text").innerHTML += sourceLine(personaOf(next));
    });
  };
  if (p?.keenable) {
    // a few seconds of visible thinking before they get up
    next.pondering = true;
    showKeenableThoughts();
    setTimeout(go, 4500);
  } else go();
}
setInterval(() => {
  if (journey?.phase === "riding" && performance.now() - ridingSince > 9000) maybeSendPassenger();
}, 11000);

async function sendChat(text) {
  const a = dialog?.actor;
  if (!a || !text) return;
  $("dialog-input").value = "";
  $("dialog-text").innerHTML += `<br><b>You:</b> ${escapeHtml(text)}`;
  $("dialog-send").disabled = true;
  const p0 = personaOf(a);
  const thinkingEl = document.createElement("div");
  if (p0?.keenable) {
    thinkingEl.className = "keenable-thinking";
    thinkingEl.textContent = `${a.name} is ${p0.mood.toLowerCase()} with Keenable…`;
    $("dialog-text").appendChild(thinkingEl);
    say(a, thoughtText(p0), "thought");
  }
  try {
    const r = await api(`/api/journeys/${journey.id}/chat`, { method: "POST", body: JSON.stringify({ personaId: a.key, message: text }) });
    thinkingEl.remove();
    $("dialog-text").innerHTML += `<br><b>${escapeHtml(a.name)}:</b> ${escapeHtml(r.reply)}${r.source ? sourceLine({ source: r.source }) : ""}`;
    $("dialog-text").scrollTop = 1e6;
    $("dialog-meter").innerHTML = `Would buy: <b>${r.interest}%</b>${r.wouldPay ? `, would pay up to <b>€${escapeHtml(r.wouldPay)}</b>/mo` : ""}`;
    $("dialog-meter").classList.remove("hidden");
    say(a, r.reply);
    const p = journey.personas.find((x) => x.id === a.key);
    if (p) Object.assign(p, { interest: r.interest, wouldPay: r.wouldPay, talked: true });
  } catch (e) {
    thinkingEl.remove();
    $("dialog-text").innerHTML += `<br><i>(${escapeHtml(e.status ? e.message : "The message didn't get through")})</i>`;
  } finally {
    $("dialog-send").disabled = false;
    $("dialog-input").focus();
  }
}

// ---------- dialog ----------
function openDialog(actor, text, mode = "info") {
  dialog = { actor, mode };
  $("dialog-name").textContent = actor.name;
  $("dialog-role").textContent = actor.kind === "passenger" ? personaOf(actor).who : actor.role || "";
  $("dialog-text").innerHTML = escapeHtml(text);
  $("dialog-meter").classList.add("hidden");
  $("dialog-answer").classList.toggle("hidden", mode === "info");
  $("dialog-skip").classList.toggle("hidden", mode !== "question");
  $("dialog-send").textContent = mode === "chat" ? "Reply" : "Answer";
  $("dialog-close").classList.toggle("hidden", mode === "question");
  $("dialog").classList.remove("hidden");
  if (mode !== "info") setTimeout(() => $("dialog-input").focus(), 50);
}
function closeDialog() {
  const d = dialog;
  $("dialog").classList.add("hidden");
  dialog = null;
  if (d?.mode === "chat" && d.actor.returnToSeat) {
    if (d.actor.bubble) { d.actor.mesh.remove(d.actor.bubble); d.actor.bubble = null; }
    say(d.actor, "Have a good trip!");
    d.actor.returnToSeat();
  }
  if (pendingQuestion) setTimeout(() => !dialog && askQuestion(pendingQuestion), 1500);
}
async function answer(text) {
  const q = activeQuestion;
  const a = world.agents[q?.agent];
  closeDialog();
  $("dialog-input").value = "";
  if (!q) return;
  try {
    await api(`/api/journeys/${journey.id}/answer`, { method: "POST", body: JSON.stringify({ questionId: q.id, answer: text }) });
  } catch {}
  if (a) {
    if (a.bubble) { a.mesh.remove(a.bubble); a.bubble = null; }
    say(a, text ? "Thanks, that helps." : "Okay, I'll assume.");
    a.returnToSeat();
  }
}
const submit = () => (dialog?.mode === "chat" ? sendChat($("dialog-input").value.trim()) : answer($("dialog-input").value.trim()));
$("dialog-send").onclick = submit;
$("dialog-skip").onclick = () => answer("");
$("dialog-input").addEventListener("keydown", (e) => {
  e.stopPropagation();
  if (e.key === "Enter") submit();
  if (e.key === "Escape" && dialog?.mode === "chat") closeDialog();
});
$("dialog-close").onclick = closeDialog;

// ---------- input ----------
addEventListener("keydown", (e) => {
  if (document.activeElement?.tagName === "INPUT") return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (ow.onKey(k, journey)) { e.preventDefault(); return; }
  if (journey && !journey.done && k === "tab") {
    e.preventDefault();
    return toggleLog();
  }
  if (journey && !journey.done && k === "h") {
    clearTimeout(helpTimer);
    return showHelp($("help").classList.contains("faded"));
  }
  if (!["e", "o", "u"].includes(k) || !journey || journey.done) return;
  if (dialog && dialog.mode !== "question") return closeDialog();
  if (dialog) return;
  const near = world.nearestInteractable();
  if (!near) return;
  if (near.kind === "passenger") {
    const p = personaOf(near);
    if (p?.thinking) return openDialog(near, `${thoughtText(p).slice(3)} Give me a second, I'm looking something up.`, "info");
    openDialog(near, p.opener, "chat");
    $("dialog-text").innerHTML += sourceLine(p);
    return;
  }
  if (near.kind === "activity") return near.use?.();
  if (near.kind === "mailbox") return openMailbox();
  if (near.kind === "gear") {
    const isNew = world.wear(near.id);
    feed("You", isNew ? `Bought: ${near.name}. ${world.gear.size === 2 ? "Ready for −25 °C!" : "One more piece to go."}` : `You're already wearing the ${near.name.toLowerCase()}.`, isNew ? "found" : "");
    return openDialog(near, isNew ? near.info : `You're already wearing it. ${world.gear.size === 2 ? "Fully dressed for Lapland." : ""}`, "info");
  }
  if (near.kind === "loyly") {
    world.loyly();
  }
  let line = near.info || near.lastLine || near.idle || "Hei!";
  if (near.kind === "conductor" && journey.tier !== "plus")
    line = "Tickets, please! Psst: in Extra Plus the agents ask you questions, check how competitor prices changed, and build your landing page. Upgrade after this ride.";
  if (near === world.pertti) speak("Unbelievable!");
  openDialog(near, line, "info");
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

// ---------- easter eggs ----------
function scheduleEasterEggs() {
  const tick = () => {
    if (!journey || journey.done) return;
    if (!dialog) {
      const r = Math.random();
      if (r < 0.5) {
        say(world.pertti, "Unbelievable!");
        // only audible when you're actually near him
        if (world.pertti.mesh.position.distanceTo(world.player.position) < 8) speak("Unbelievable!");
      }
      else if (r < 0.8) say(world.sleeper, "Zzz… zzz… is this Oulu?");
      else say(world.pertti, "Who opened the window? It's minus twenty-five!");
    }
    setTimeout(tick, 25000 + Math.random() * 25000);
  };
  setTimeout(tick, 18000);
  // Tiina calls out from the café counter now and then
  const SERVER_LINES = [
    "Coffee? Fresh pot, €4.20. Yes Pertti, still €4.20.",
    "Karelian pies just came out of the oven!",
    "Mulled wine with almonds and raisins, perfect before −25 °C.",
    "Today's special: reindeer stew with lingonberries.",
    "Salmon soup today! Creamy, with dill and rye bread.",
  ];
  const serverTick = () => {
    if (!journey || journey.done) return;
    if (!dialog) say(world.server, SERVER_LINES[Math.floor(Math.random() * SERVER_LINES.length)]);
    setTimeout(serverTick, 22000 + Math.random() * 20000);
  };
  setTimeout(serverTick, 12000);
}

// ---------- ride / arrival ----------
function rideProgress(now, dt) {
  if (!journey) return 0;
  if (journey.phase === "platform") return 0;
  if (journey.phase === "arrived") return 1;
  if (disrupted) {
    journey.pausedMs = (journey.pausedMs || 0) + dt * 1000; // real time stopped, not a guess per frame
    return shownProgress;
  }
  // The ride lasts as long as the real research (a few minutes on Extra Plus).
  // Pace by the class's typical duration, never run far ahead of the agents,
  // hold at 96% ("approaching Rovaniemi") until the report exists, then pull in.
  const elapsed = (now - ridingSince - (journey.pausedMs || 0)) / 1000;
  const expected = config.ride.expected[journey.tier] || 120;
  const timeP = elapsed / expected;
  const minDone = elapsed >= config.ride.min;
  let target;
  if (journey.researchDone) target = minDone ? 1 : Math.max(timeP, elapsed / config.ride.min);
  else target = Math.min(0.96, timeP, 0.35 + (journey.progress || 0) * 0.65);
  // ease toward the target at the same pace on any screen, and never leap: at most 6% of the trip per second,
  // so the voice announcing a stop always matches where the train is
  const step = (Math.max(shownProgress, Math.min(1, target)) - shownProgress) * (1 - Math.exp(-dt * 1.8));
  shownProgress += Math.min(step, 0.06 * dt);
  if (journey.researchDone && minDone && shownProgress > 0.995) shownProgress = 1;
  return shownProgress;
}

function openMailbox() {
  journey.done = true;
  journey.at = Date.now();
  $("hud").classList.add("hidden");
  updateLabels(null);
  $("frost").style.opacity = 0;
  if (dialog) closeDialog();
  speak("Welcome to Lapland!");
  saveToHistory(journey);
  showReport(journey);
}

// Render a report (this ride's, or one from the history) and wire its buttons.
function showReport(rep) {
  $("office").classList.add("hidden");
  $("report").classList.remove("hidden");
  $("report-body").innerHTML = renderReport(rep, config);
  $("report").scrollTop = 0;
  $("dl-html").onclick = () => download(`${fileSlug(rep.idea)}-report.html`, reportFileHtml(rep, config), "text/html");
  $("dl-md").onclick = () => download(`${fileSlug(rep.idea)}-report.md`, reportMarkdown(rep, config), "text/markdown");
  const launch = $("launch-pricing");
  if (launch)
    launch.onclick = async () => {
      launch.disabled = true;
      launch.textContent = "Creating products in CREEM…";
      try {
        const r = await api(`/api/journeys/${rep.id}/launch-pricing`, { method: "POST", body: JSON.stringify({ idea: rep.idea, tier: rep.tier, report: rep.report }) });
        $("launch-result").innerHTML = r.created
          .map((c) => `✔ ${escapeHtml(c.name)} · €${c.price_eur} ${c.billing} · <a href="${escapeHtml(c.url || c.checkoutUrl)}" target="_blank" rel="noopener">payment page</a>`)
          .join("<br>") + `<br><small>Your landing page's Buy buttons go to these CREEM pages.</small>`;
        launch.textContent = "Launched in CREEM";
      } catch (e) {
        $("launch-result").textContent = e.status === 404 ? "This ride is no longer on the server. Launch from a fresh Extra Plus ride." : e.message;
        launch.disabled = false;
        launch.textContent = "Try again";
      }
    };
  const landing = $("make-landing");
  if (landing)
    landing.onclick = async () => {
      landing.disabled = true;
      landing.textContent = "Designing your landing page…";
      const win = window.open("", "_blank");
      try {
        const r = await api(`/api/journeys/${rep.id}/landing`, { method: "POST", body: JSON.stringify({ idea: rep.idea, tier: rep.tier, report: rep.report }) });
        const url = URL.createObjectURL(new Blob([r.html], { type: "text/html" }));
        if (win) win.location = url;
        $("landing-result").innerHTML = `<a href="${url}" target="_blank" rel="noopener">Open landing page</a> · <a href="${url}" download="landing.html">Download HTML</a>`;
        landing.textContent = "Landing page ready";
      } catch (e) {
        win?.close();
        $("landing-result").textContent = e.status === 404 ? "This ride is no longer on the server." : e.message;
        landing.disabled = false;
        landing.textContent = "Try again";
      }
    };
  const up = $("upgrade");
  if (up) up.onclick = resetToOffice;
}

// ---------- history: past ideas and reports, kept in this browser ----------
const HISTORY_KEY = "arcticscout.history.v1";
function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}
function saveToHistory(j) {
  if (!j.report) return;
  const entry = { id: j.id, idea: j.idea, tier: j.tier, at: j.at, report: j.report, sources: j.sources, personas: j.personas, landingReady: j.landingReady, payment: j.payment };
  const list = [entry, ...loadHistory().filter((h) => h.id !== j.id)].slice(0, 20);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 5))); } catch {} // storage full: keep the newest few
  }
  renderHistory();
}
function renderHistory() {
  const list = loadHistory();
  const box = $("history");
  if (!box) return;
  if (!list.length) return (box.innerHTML = "");
  box.innerHTML = `<details${list.length <= 3 ? " open" : ""}><summary>Your past rides (${list.length})</summary>${list
    .map(
      (h, i) => `<div class="hist-row"><span><b>${escapeHtml(h.idea)}</b><small>${escapeHtml(config?.tiers?.[h.tier]?.label || h.tier)} · ${new Date(h.at).toLocaleDateString()}</small></span>
      <button class="ghost" data-open="${i}">Open</button><button class="ghost" data-dl="${i}" title="Download">⬇</button></div>`
    )
    .join("")}<p><button class="ghost" id="hist-clear">Clear history</button></p></details>`;
  box.onclick = (e) => {
    const o = e.target.closest("[data-open]"), d = e.target.closest("[data-dl]");
    if (o) showReport(list[+o.dataset.open]);
    if (d) download(`${fileSlug(list[+d.dataset.dl].idea)}-report.html`, reportFileHtml(list[+d.dataset.dl], config), "text/html");
    if (e.target.id === "hist-clear" && confirm("Delete all saved reports from this browser?")) {
      localStorage.removeItem(HISTORY_KEY);
      renderHistory();
    }
  };
}

function resetToOffice() {
  journey = null;
  updateLabels(null);
  stopVoice();
  $("report").classList.add("hidden");
  $("hud").classList.add("hidden");
  $("office").classList.remove("hidden");
  renderHistory();
}
$("meet-team").onclick = (e) => {
  e.preventDefault();
  $("office").classList.add("hidden");
  showTeam({ onAgain: () => $("office").classList.remove("hidden") });
};
// the very end of the journey: the team's tickets for the real IC 23 north
$("ride-again").onclick = () => {
  $("report").classList.add("hidden");
  showTeam({ onAgain: resetToOffice, onBack: () => $("report").classList.remove("hidden") });
};
$("skip-walk").onclick = () => journey?.phase === "arrived" && openMailbox();

// ---------- minimap ----------
// positions along the rail polyline (fractions of its length), matching the cities on the map
const STOPS = [["Helsinki", 0], ["Tampere", 0.2], ["Oulu", 0.756], ["Rovaniemi", 1]];
const railPts = $("rail").getAttribute("points").split(" ").map((p) => p.split(",").map(Number));
const segLens = railPts.slice(1).map((p, i) => Math.hypot(p[0] - railPts[i][0], p[1] - railPts[i][1]));
const railLen = segLens.reduce((a, b) => a + b, 0);
function railPoint(t) {
  let d = t * railLen;
  for (let i = 0; i < segLens.length; i++) {
    if (d <= segLens[i] || i === segLens.length - 1) {
      const f = Math.min(1, d / segLens[i]);
      const [x0, y0] = railPts[i], [x1, y1] = railPts[i + 1];
      return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, i };
    }
    d -= segLens[i];
  }
}
// One dot per stop (filled once passed) and a single label for the stop you're heading to,
// kept inside the map: it flips to the left of the dot in the map's right half.
$("stops").innerHTML =
  STOPS.map(([n, t], k) => { const p = railPoint(t); return `<circle data-stop="${k}" cx="${p.x}" cy="${p.y}" r="3"/>`; }).join("") +
  `<line id="arctic-circle" x1="38.8" x2="90.3" y1="80.7" y2="80.7"/><text id="stop-label"></text>`;
function updateStops(p) {
  const nextIdx = STOPS.findIndex(([, t]) => t > p + 0.001);
  const labelIdx = nextIdx < 0 ? STOPS.length - 1 : nextIdx;
  document.querySelectorAll("#stops circle").forEach((c, k) => c.classList.toggle("passed", STOPS[k][1] <= p + 0.001));
  const pt = railPoint(STOPS[labelIdx][1]);
  const label = $("stop-label");
  if (label.textContent !== STOPS[labelIdx][0]) {
    label.textContent = STOPS[labelIdx][0];
    // measure it and pick the first spot that stays inside the 140-wide map: right of the dot, left, or centred above
    const w = label.getComputedTextLength();
    const side = pt.x + 6 + w <= 136 ? "right" : pt.x - 6 - w >= 4 ? "left" : "above";
    label.setAttribute("x", side === "right" ? pt.x + 6 : side === "left" ? pt.x - 6 : Math.min(136 - w / 2, Math.max(4 + w / 2, pt.x)));
    label.setAttribute("text-anchor", side === "right" ? "start" : side === "left" ? "end" : "middle");
    label.dataset.side = side;
  }
  label.setAttribute("y", label.dataset.side === "above" ? pt.y - 8 : pt.y + 5);
}
function updateMap(p) {
  const pt = railPoint(p);
  $("train-dot").setAttribute("cx", pt.x);
  $("train-dot").setAttribute("cy", pt.y);
  $("rail-done").setAttribute("points", [...railPts.slice(0, pt.i + 1), [pt.x, pt.y]].map((q) => q.join(",")).join(" "));
  $("pct").textContent = `${Math.round(p * 100)}%`;
  updateStops(p);
  $("progress-fill").style.width = `${(p * 100).toFixed(1)}%`;
  const next = STOPS.find(([, t]) => t > p + 0.001);
  $("eta").textContent = disrupted ? "Stopped" : p >= 1 ? "Arrived" : p > 0.95 && !journey?.researchDone ? "Approaching Rovaniemi" : next ? `→ ${next[0]}` : "Rovaniemi";
  $("eta").classList.toggle("stopped", disrupted);
  // conductor announcements as we pass the stops
  const passed = STOPS.slice(1, 3).filter(([n, t]) => p >= t && !journey.announced[n]);
  passed.forEach(([n]) => (journey.announced[n] = true));
  const last = passed[passed.length - 1];
  if (last && !disrupted) {
    const [n] = last;
    say(world.conductor, `We're passing ${n}. ${n === "Oulu" ? "Snow ahead, Lapland is close." : "Next: the long stretch north."}`); // shown, not spoken
  }
}

// ---------- loop ----------
const clock = new THREE.Clock();
let lastHint = null;
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const now = performance.now();
  const p = journey ? rideProgress(now, dt) : 0;
  // before boarding the start screen shows the polar night with aurora, like the Arctic Express cover
  world.update(dt, journey ? p : 0.93, keys, !dialog && !ow.busy());
  ow.update(dt, journey);
  xmas.update(dt, journey ? p : 0.93);
  guide.update(dt, journey);
  if (journey && !journey.done) {
    updateMap(p);
    const near = world.nearestInteractable();
    $("hint").classList.toggle("hidden", !near || Boolean(dialog));
    if (near && near !== lastHint) {
      lastHint = near;
      const verb = near.verb ||
        (near.kind === "food" || near.kind === "thing" ? "Look at" : near.kind === "loyly" ? "Use the" : near.kind === "gear" ? "Put on the" : near.kind === "mailbox" ? "Open" : "Talk to");
      $("hint").innerHTML = `<kbd>E</kbd> ${verb} <b>${escapeHtml(near.name)}</b>`;
    }
    if (!near) lastHint = null;
    updateLabels(near);
    if (p >= 1 && journey.researchDone && journey.phase === "riding") arriveAtStation();
    departIfBoarded();
    maybeCheckTicket(now);
    const cold = world.coldness();
    $("frost").style.opacity = cold * 0.85;
    if (journey.phase === "platform" && !near && !dialog) {
      $("hint").classList.remove("hidden");
      const where = world.area();
      $("hint").textContent = where === "town" ? ow.hint() : where === "square" ? "Helsinki Central: walk in through the main doors" : where === "hall" ? "Track 9 is through the gates in the back wall. Board at the yellow door" : "Board through the glowing yellow door";
    }
    if (journey.phase === "arrived" && !near && !dialog) {
      $("hint").classList.remove("hidden");
      $("hint").textContent = world.area() === "town" ? ow.hint() : world.isOutside() ? (cold > 0 ? "Brrr, −25 °C. Follow the path to Kaamos Lodge (→), your mailbox glows on the way" : "Follow the path to Kaamos Lodge (→), your mailbox glows on the way") : "Rovaniemi! Step out through the yellow door";
    }
  }
  world.followCamera(camera, dt, Boolean(journey));
  if (journey && !journey.done) ow.afterCamera(camera, dt);
  occ.update(dt, Boolean(journey) && !journey.done);
  xmas.render();
  labels.render(scene, camera);
  requestAnimationFrame(tick);
}

// ---------- boot ----------
tick();
initOffice().then(() => {
  const resumeId = new URLSearchParams(location.search).get("journey");
  if (resumeId) resumeFromCheckout(resumeId);
});
