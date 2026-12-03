// Open world: the districts around Helsinki Central (before you board) and around the station in
// Rovaniemi (after you arrive). This file is the engine: walkable areas, activities you press E on,
// vehicles, skating, the M map with the activity journal, coins, saved progress, sound effects.
// The places themselves are built in helsinki.js and lapland.js.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildHelsinkiTown } from "./helsinki.js";
import { buildLapland } from "./lapland.js";

const SAVE_KEY = "arcticscout.openworld.v1";
const loadSave = () => {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || null; } catch { return null; }
};

export function addOpenWorld({ scene, world, camera }) {
  const H = world.handles;
  const state = Object.assign(
    { coins: 25, tonttu: {}, done: {}, best: {}, items: {}, quests: {}, fish: 0 },
    loadSave() || {}
  );
  const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* private mode */ } };

  // ---------- registries ----------
  const activities = []; // { id, name, station, icon, x, z, desc }
  const mapShapes = { helsinki: [], rovaniemi: [] }; // { x0, x1, z0, z1, color, label }
  const updaters = [];
  const tonttus = [];
  let busyWith = null; // "ride" | "skate" | "fish" | "game" | "sit" | "map" | "prompt"
  const pressed = new Set();
  const keyHandlers = []; // (k) => true if consumed

  // ---------- small helpers ----------
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
  const glowMat = (hex, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false });
  function batcher(parent) {
    const byMat = new Map();
    const push = (m, g) => { if (!byMat.has(m)) byMat.set(m, []); byMat.get(m).push(g); };
    return {
      box(w, h, d, x, y, z, m, ry = 0) {
        const g = new THREE.BoxGeometry(w, h, d);
        if (ry) g.rotateY(ry);
        g.translate(x, y, z);
        push(m, g);
      },
      cyl(rt, rb, h, x, y, z, m, seg = 10) {
        push(m, new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z));
      },
      geo(g, m) { push(m, g); },
      flush(shadows = true) {
        for (const [m, list] of byMat) {
          // some shapes come indexed, some not (extrusions, polyhedra): merge them all as non-indexed
          const merged = mergeGeometries(list.map((g) => {
            const n = g.index ? g.toNonIndexed() : g;
            for (const k of Object.keys(n.attributes)) if (!["position", "normal", "uv"].includes(k)) n.deleteAttribute(k);
            if (!n.attributes.uv) n.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
            return n;
          }), false);
          if (!merged) continue;
          const mesh = new THREE.Mesh(merged, m);
          mesh.castShadow = shadows;
          mesh.receiveShadow = true;
          parent.add(mesh);
        }
        byMat.clear();
      },
    };
  }
  // a facade texture: wall colour with a 4×4 grid of windows, some lit; tiles once per 4 bays × 4 floors
  function facadeMaterials(wall, frame, seed = 1) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const x = c.getContext("2d");
    const e = document.createElement("canvas");
    e.width = e.height = 512;
    const ex = e.getContext("2d");
    x.fillStyle = wall; x.fillRect(0, 0, 512, 512);
    ex.fillStyle = "#000"; ex.fillRect(0, 0, 512, 512);
    let r = seed * 9301;
    const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const wx = i * 128 + 34, wy = j * 128 + 30, ww = 60, wh = 74;
        x.fillStyle = frame; x.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        const lit = rnd() < 0.55;
        x.fillStyle = lit ? "#f6d58e" : "#26324a"; x.fillRect(wx, wy, ww, wh);
        x.fillStyle = frame; x.fillRect(wx + ww / 2 - 2, wy, 4, wh); x.fillRect(wx, wy + wh / 2 - 2, ww, 4);
        if (lit) { ex.fillStyle = "#c79a4a"; ex.fillRect(wx, wy, ww, wh); }
      }
    x.fillStyle = wall; x.fillRect(0, 0, 8, 8); // a plain corner texel for roofs and sides without windows
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    const et = new THREE.CanvasTexture(e);
    et.colorSpace = THREE.SRGBColorSpace;
    et.wrapS = et.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: et, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.9 });
  }
  // box whose side faces repeat the facade texture per 3.5 m bay and 3.2 m floor; top/bottom plain
  function facadeBox(w, h, d) {
    const g = new THREE.BoxGeometry(w, h, d);
    const n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      if (ny > 0.5) uv.setXY(i, 0.005, 0.995);
      else uv.setXY(i, (uv.getX(i) * (nx > 0.5 ? d : w)) / 14, (uv.getY(i) * h) / 12.8);
    }
    return g;
  }
  function textSign(text, w, h, { bg = "#0b1730", fg = "#ffd25e", font = "bold 64px system-ui, sans-serif" } = {}) {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = Math.max(32, Math.round((1024 * h) / w));
    const x = c.getContext("2d");
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
    x.fillStyle = fg; x.font = font; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(text, 512, c.height / 2 + 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: !bg }));
  }
  const skin = [0xf2c9a0, 0xe0ac7e, 0xc68b59, 0x8d5524, 0xf5d0b5];
  function person(color, { legs = true } = {}) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.6, 4, 10), mat(color));
    body.position.y = 0.85;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), mat(skin[Math.floor(Math.random() * skin.length)]));
    head.position.y = 1.5;
    g.add(body, head);
    if (legs) {
      const legM = mat(0x1f2937);
      const lg = new THREE.CapsuleGeometry(0.08, 0.35, 3, 6);
      const legL = new THREE.Mesh(lg, legM);
      legL.position.set(0, 0.3, -0.1);
      const legR = legL.clone();
      legR.position.z = 0.1;
      g.add(legL, legR);
      g.userData = { legL, legR };
    }
    return g;
  }
  function tonttuMesh() {
    const g = new THREE.Group();
    const grey = mat(0x6b7280), red = mat(0xdc2626), white = mat(0xf8fafc);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.3, 12), grey);
    body.position.y = 0.15;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), mat(0xf2c9a0));
    head.position.y = 0.38;
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 12), white);
    beard.rotation.x = Math.PI;
    beard.position.set(0, 0.3, 0.05);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.36, 12), red);
    hat.position.y = 0.6;
    hat.rotation.z = 0.2;
    g.add(body, head, beard, hat);
    return g;
  }
  function walkAnim(g, t, on) {
    const { legL, legR } = g.userData || {};
    if (!legL) return;
    legL.rotation.z = on ? Math.sin(t * 9) * 0.5 : 0;
    legR.rotation.z = on ? -Math.sin(t * 9) * 0.5 : 0;
  }

  // ---------- sound: tiny synth, no files ----------
  let actx = null;
  function sfx(kind) {
    if (document.getElementById("sound")?.textContent?.includes("🔇")) return;
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime;
      const tone = (f, start, dur, type = "sine", vol = 0.08, f2 = null) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, t + start);
        if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + start + dur);
        g.gain.setValueAtTime(0.0001, t + start);
        g.gain.exponentialRampToValueAtTime(vol, t + start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
        o.connect(g).connect(actx.destination);
        o.start(t + start);
        o.stop(t + start + dur + 0.02);
      };
      const S = {
        coin: () => { tone(988, 0, 0.08, "square", 0.05); tone(1319, 0.08, 0.25, "square", 0.05); },
        found: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.25, "triangle", 0.07)),
        pop: () => tone(300, 0, 0.12, "sine", 0.1, 900),
        thud: () => tone(140, 0, 0.18, "sine", 0.12, 60),
        bell: () => { tone(1568, 0, 0.6, "sine", 0.05); tone(2093, 0.02, 0.5, "sine", 0.03); },
        splash: () => tone(500, 0, 0.3, "sawtooth", 0.03, 120),
        fail: () => tone(330, 0, 0.3, "triangle", 0.06, 200),
        whoosh: () => tone(200, 0, 0.35, "sawtooth", 0.02, 800),
        jingle: () => [784, 988, 1175, 988, 1319, 1175, 988, 784].forEach((f, i) => tone(f, i * 0.16, 0.3, "triangle", 0.035)),
        bark: () => { tone(420, 0, 0.09, "sawtooth", 0.05, 300); tone(460, 0.14, 0.09, "sawtooth", 0.05, 320); },
      };
      S[kind]?.();
    } catch { /* audio not available */ }
  }

  // ---------- HUD: coins/tonttu bar, achievement pops, prompt, map ----------
  const hud = document.getElementById("hud");
  const bar = document.createElement("div");
  bar.id = "ow-bar";
  bar.className = "glass hidden";
  hud?.appendChild(bar);
  const pops = document.createElement("div");
  pops.id = "ow-pops";
  hud?.appendChild(pops);
  const panel = document.createElement("div"); // minigame panel (timer, score)
  panel.id = "ow-panel";
  panel.className = "glass hidden";
  hud?.appendChild(panel);
  function pop(icon, title, text = "", ms = 4200) {
    const d = document.createElement("div");
    d.className = "ow-pop glass";
    d.innerHTML = `<span class="ow-pop-i">${icon}</span><div><b>${title}</b>${text ? `<small>${text}</small>` : ""}</div>`;
    pops.appendChild(d);
    setTimeout(() => d.classList.add("out"), ms);
    setTimeout(() => d.remove(), ms + 500);
  }
  function setPanel(html) {
    panel.classList.toggle("hidden", !html);
    if (html) panel.innerHTML = html;
  }
  const tonttuTotal = () => tonttus.length;
  const tonttuFound = () => tonttus.filter((t) => state.tonttu[t.id]).length;
  function refreshBar() {
    const st = H.station();
    const here = activities.filter((a) => a.station === st);
    const doneHere = here.filter((a) => state.done[a.id]).length;
    bar.innerHTML = `<span title="Coins">💶 <b>€${state.coins}</b></span><span title="Hidden tonttu elves">🧝 <b>${tonttuFound()}/${tonttuTotal()}</b></span><span title="Activities done here">⭐ <b>${doneHere}/${here.length}</b></span><span class="ow-key"><kbd>M</kbd> map</span>`;
  }
  function addCoins(n, why) {
    state.coins = Math.max(0, state.coins + n);
    save();
    refreshBar();
    if (n > 0) { sfx("coin"); if (why) pop("💶", `+€${n}`, why, 2600); }
  }
  function spend(n) {
    if (state.coins < n) { sfx("fail"); pop("💸", "Not enough coins", `You need €${n}. Earn coins from activities and tonttu.`); return false; }
    addCoins(-n);
    return true;
  }
  function complete(id, title, coins = 0, text = "") {
    const first = !state.done[id];
    state.done[id] = (state.done[id] || 0) + 1;
    save();
    if (first) {
      sfx("found");
      pop("⭐", title, text || "New activity done!");
      if (coins) addCoins(coins, title);
    }
    refreshBar();
    return first;
  }

  // text prompt (post office wishes)
  const promptEl = document.createElement("div");
  promptEl.id = "ow-prompt";
  promptEl.className = "glass hidden";
  promptEl.innerHTML = `<b></b><p></p><input maxlength="120" /><div><button class="ok">Send</button><button class="ghost cancel">Cancel</button></div>`;
  hud?.appendChild(promptEl);
  function askText(title, text, placeholder, cb) {
    busyWith = "prompt";
    promptEl.querySelector("b").textContent = title;
    promptEl.querySelector("p").textContent = text;
    const inp = promptEl.querySelector("input");
    inp.value = "";
    inp.placeholder = placeholder;
    promptEl.classList.remove("hidden");
    setTimeout(() => inp.focus(), 30);
    const close = (val) => {
      promptEl.classList.add("hidden");
      busyWith = null;
      inp.blur();
      cb(val);
    };
    promptEl.querySelector(".ok").onclick = () => close(inp.value.trim());
    promptEl.querySelector(".cancel").onclick = () => close(null);
    inp.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Enter") close(inp.value.trim());
      if (e.key === "Escape") close(null);
    };
  }

  // ---------- map overlay (M) ----------
  const mapEl = document.createElement("div");
  mapEl.id = "ow-map";
  mapEl.className = "hidden";
  mapEl.innerHTML = `<div class="ow-map-card glass"><div class="ow-map-head"><b></b><span>Press <kbd>M</kbd> or <kbd>Esc</kbd> to close</span></div><div class="ow-map-body"><canvas width="760" height="520"></canvas><div class="ow-journal"></div></div></div>`;
  document.body.appendChild(mapEl);
  const mapCanvas = mapEl.querySelector("canvas");
  function drawMap() {
    const st = H.station();
    const shapes = mapShapes[st] || [];
    const walk = H.extraWalk[st] || [];
    const all = [...walk, ...shapes];
    if (!all.length) return;
    const x0 = Math.min(...all.map((r) => r.x0)) - 4, x1 = Math.max(...all.map((r) => r.x1)) + 4;
    const z0 = Math.min(...all.map((r) => r.z0)) - 4, z1 = Math.max(...all.map((r) => r.z1)) + 4;
    const W = mapCanvas.width, Hh = mapCanvas.height;
    const s = Math.min(W / (x1 - x0), Hh / (z1 - z0));
    const ox = (W - (x1 - x0) * s) / 2, oz = (Hh - (z1 - z0) * s) / 2;
    const P = (x, z) => [ox + (x - x0) * s, oz + (z - z0) * s];
    const g = mapCanvas.getContext("2d");
    g.fillStyle = st === "rovaniemi" ? "#0c1a33" : "#1b2433";
    g.fillRect(0, 0, W, Hh);
    for (const r of walk) { const [a, b] = P(r.x0, r.z0); g.fillStyle = st === "rovaniemi" ? "#dfe9f5" : "#9aa5b4"; g.fillRect(a, b, (r.x1 - r.x0) * s, (r.z1 - r.z0) * s); }
    for (const r of shapes) {
      const [a, b] = P(r.x0, r.z0);
      g.fillStyle = r.color;
      if (r.round) { g.beginPath(); g.ellipse(a + ((r.x1 - r.x0) * s) / 2, b + ((r.z1 - r.z0) * s) / 2, ((r.x1 - r.x0) * s) / 2, ((r.z1 - r.z0) * s) / 2, 0, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(a, b, (r.x1 - r.x0) * s, (r.z1 - r.z0) * s);
      if (r.label) {
        g.fillStyle = r.labelColor || "#0b1220";
        g.font = "bold 11px system-ui";
        g.textAlign = "center";
        g.fillText(r.label, a + ((r.x1 - r.x0) * s) / 2, b + ((r.z1 - r.z0) * s) / 2 + 4);
      }
    }
    g.textAlign = "center";
    for (const a of activities.filter((a) => a.station === st)) {
      const [px, pz] = P(a.x, a.z);
      g.fillStyle = state.done[a.id] ? "rgba(94,242,181,.9)" : "rgba(255,210,94,.95)";
      g.beginPath(); g.arc(px, pz, 12, 0, Math.PI * 2); g.fill();
      g.font = "14px system-ui";
      g.fillText(a.icon, px, pz + 5);
    }
    for (const t of tonttus.filter((t) => t.station === st && state.tonttu[t.id])) {
      const [px, pz] = P(t.x, t.z);
      g.font = "12px system-ui";
      g.fillText("🧝", px, pz + 4);
    }
    const p = world.player.position;
    const [px, pz] = P(p.x, p.z);
    g.save(); g.translate(px, pz); g.rotate(-world.player.rotation.y + Math.PI);
    g.fillStyle = "#ff7a1a"; g.strokeStyle = "#fff"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.fill(); g.stroke();
    g.restore();
    mapEl.querySelector(".ow-map-head b").textContent = st === "rovaniemi" ? "Rovaniemi · Napapiiri" : "Helsinki · Rautatientori & Kaivokatu";
    const list = activities.filter((a) => a.station === st).map((a) =>
      `<li class="${state.done[a.id] ? "done" : ""}"><span>${a.icon}</span><div><b>${a.name}</b><small>${a.desc}${state.best[a.id] ? ` · best ${state.best[a.id]}` : ""}</small></div></li>`).join("");
    const items = Object.keys(state.items).filter((k) => state.items[k]).map((k) => ITEM_NAMES[k] || k).join(", ") || "nothing yet";
    mapEl.querySelector(".ow-journal").innerHTML =
      `<div class="ow-stats">💶 €${state.coins} · 🧝 ${tonttuFound()}/${tonttuTotal()} tonttu</div><ul>${list}</ul><div class="ow-items"><b>Bag:</b> ${items}</div>`;
  }
  const ITEM_NAMES = { glogi: "☕ glögi", socks: "🧦 wool socks", himmeli: "✨ himmeli", pipari: "🍪 gingerbread", mitten: "🧤 Santa's mitten", elfhat: "🧝 elf hat", tart: "⭐ joulutorttu" };
  function toggleMap(open = mapEl.classList.contains("hidden")) {
    if (open && busyWith && busyWith !== "map") return;
    mapEl.classList.toggle("hidden", !open);
    busyWith = open ? "map" : busyWith === "map" ? null : busyWith;
    if (open) drawMap();
  }

  // ---------- minimap (top-left; click to expand to the whole district) ----------
  const mini = document.createElement("div");
  mini.id = "ow-mini";
  mini.className = "glass hidden";
  mini.title = "Click to expand";
  mini.innerHTML = `<canvas width="300" height="300"></canvas><span class="ow-mini-tip">click to expand · M journal</span>`;
  (document.getElementById("hud") || document.body).appendChild(mini);
  const miniCanvas = mini.querySelector("canvas");
  let miniBig = false;
  let miniT = 0;
  mini.addEventListener("click", () => {
    miniBig = !miniBig;
    mini.classList.toggle("big", miniBig);
    mini.title = miniBig ? "Click to shrink" : "Click to expand";
    mini.querySelector(".ow-mini-tip").textContent = miniBig ? "click to shrink" : "click to expand · M journal";
    [miniCanvas.width, miniCanvas.height] = miniBig ? [880, 600] : [300, 300];
    drawMini();
  });
  function drawMini() {
    const st = H.station();
    const shapes = mapShapes[st] || [];
    const walk = H.extraWalk[st] || [];
    const W = miniCanvas.width, Hh = miniCanvas.height;
    const p = world.player.position;
    let P, s;
    if (miniBig) {
      // the whole district, like the M map
      const all = [...walk, ...shapes];
      if (!all.length) return;
      const x0 = Math.min(...all.map((r) => r.x0)) - 4, x1 = Math.max(...all.map((r) => r.x1)) + 4;
      const z0 = Math.min(...all.map((r) => r.z0)) - 4, z1 = Math.max(...all.map((r) => r.z1)) + 4;
      s = Math.min(W / (x1 - x0), Hh / (z1 - z0));
      const ox = (W - (x1 - x0) * s) / 2, oz = (Hh - (z1 - z0) * s) / 2;
      P = (x, z) => [ox + (x - x0) * s, oz + (z - z0) * s];
    } else {
      // a close-up that follows you (about 60 m across)
      s = W / 60;
      P = (x, z) => [W / 2 + (x - p.x) * s, Hh / 2 + (z - p.z) * s];
    }
    const g = miniCanvas.getContext("2d");
    g.fillStyle = st === "rovaniemi" ? "#0c1a33" : "#1b2433";
    g.fillRect(0, 0, W, Hh);
    for (const r of walk) { const [a, b] = P(r.x0, r.z0); g.fillStyle = st === "rovaniemi" ? "#dfe9f5" : "#9aa5b4"; g.fillRect(a, b, (r.x1 - r.x0) * s, (r.z1 - r.z0) * s); }
    g.textAlign = "center";
    for (const r of shapes) {
      const [a, b] = P(r.x0, r.z0);
      const w = (r.x1 - r.x0) * s, h = (r.z1 - r.z0) * s;
      if (a > W || b > Hh || a + w < 0 || b + h < 0) continue;
      g.fillStyle = r.color;
      if (r.round) { g.beginPath(); g.ellipse(a + w / 2, b + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(a, b, w, h);
      if (r.label && w > 46) {
        g.fillStyle = r.labelColor || "#0b1220";
        g.font = `bold ${miniBig ? 12 : 15}px system-ui`;
        g.fillText(r.label, a + w / 2, b + h / 2 + 5);
      }
    }
    const dot = miniBig ? 11 : 13;
    for (const a of activities.filter((a) => a.station === st)) {
      const [ax, az] = P(a.x, a.z);
      if (ax < -dot || az < -dot || ax > W + dot || az > Hh + dot) continue;
      g.fillStyle = state.done[a.id] ? "rgba(94,242,181,.9)" : "rgba(255,210,94,.95)";
      g.beginPath(); g.arc(ax, az, dot, 0, Math.PI * 2); g.fill();
      g.font = `${dot + 2}px system-ui`;
      g.fillText(a.icon, ax, az + dot / 2.4);
    }
    for (const t of tonttus.filter((t) => t.station === st && state.tonttu[t.id])) {
      const [tx, tz] = P(t.x, t.z);
      g.font = "14px system-ui";
      g.fillText("🧝", tx, tz + 5);
    }
    const [px, pz] = P(p.x, p.z);
    g.save(); g.translate(px, pz); g.rotate(-world.player.rotation.y + Math.PI);
    const k = miniBig ? 1 : 1.5;
    g.fillStyle = "#ff7a1a"; g.strokeStyle = "#fff"; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(0, -11 * k); g.lineTo(8 * k, 9 * k); g.lineTo(0, 4 * k); g.lineTo(-8 * k, 9 * k); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  // ---------- walkability for vehicles: open-world rects only (never into the train or station hall) ----------
  const driveBlockers = { helsinki: [], rovaniemi: [] };
  function canDrive(x, z) {
    const st = H.station();
    if (!H.extraWalk[st]?.some((r) => x > r.x0 + 0.4 && x < r.x1 - 0.4 && z > r.z0 + 0.4 && z < r.z1 - 0.4)) return false;
    if (driveBlockers[st].some((r) => (r.r ? Math.hypot(x - r.x, z - r.z) < r.r : x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1))) return false;
    return H.canStand(x, z);
  }

  // ---------- vehicles ----------
  // drive: moves toward the direction you hold (camera-relative, like walking) with momentum.
  // rail: follows a path by itself (tram, reindeer sleigh); you just enjoy the ride.
  let ride = null;
  const tmpDir = new THREE.Vector3();
  function enter(v) {
    if (busyWith) return;
    ride = v;
    busyWith = "ride";
    v.speed = 0;
    v.vy = 0;
    v.air = 0;
    v.t = 0;
    v.onEnter?.();
    world.player.visible = v.showPlayer !== false;
    sfx(v.sound || "whoosh");
    setPanel(v.panel?.() || `<b>${v.name}</b><small>${v.kind === "rail" ? "Sit back and enjoy the ride · <kbd>E</kbd> to hop off" : "<kbd>WASD</kbd> steer · <kbd>Shift</kbd> boost · <kbd>E</kbd> get off"}</small>`);
  }
  function exitRide(reason) {
    if (!ride) return;
    const v = ride;
    ride = null;
    busyWith = null;
    world.player.visible = true;
    world.player.position.y = 0;
    // step off to the side, somewhere you can stand
    const p = world.player.position;
    for (const [dx, dz] of [[0, 1.4], [1.4, 0], [-1.4, 0], [0, -1.4], [1.4, 1.4], [-1.4, -1.4], [0, 2.4], [2.4, 0]]) {
      if (H.canStand(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; break; }
    }
    v.onExit?.(reason);
    if (v.home && v.returnHome !== false) { v.mesh.position.copy(v.home.pos); v.mesh.rotation.y = v.home.rot; }
    setPanel(null);
  }
  function updateRide(dt) {
    const v = ride;
    const p = world.player.position;
    v.t += dt;
    if (v.kind === "rail") {
      v.s = Math.min(v.length, (v.s || 0) + v.speedFn(v.s / v.length, dt) * dt);
      const q = v.pointAt(v.s);
      v.mesh.position.set(q.x, v.mesh.position.y, q.z);
      v.mesh.rotation.y = Math.atan2(q.dx, q.dz) + (v.yaw || 0);
      p.set(q.x + (v.seat?.x || 0), 0, q.z + (v.seat?.z || 0));
      world.player.rotation.y = Math.atan2(q.dx, q.dz);
      v.update?.(dt, v.s / v.length);
      if (v.s >= v.length) exitRide("arrived");
      return;
    }
    // drive
    const ix = (pressed.has("d") || pressed.has("arrowright") ? 1 : 0) - (pressed.has("a") || pressed.has("arrowleft") ? 1 : 0);
    const iz = (pressed.has("s") || pressed.has("arrowdown") ? 1 : 0) - (pressed.has("w") || pressed.has("arrowup") ? 1 : 0);
    const want = ix || iz;
    const boost = pressed.has("shift") ? 1.35 : 1;
    if (want) {
      const target = Math.atan2(ix, iz);
      let d = target - v.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      v.heading += THREE.MathUtils.clamp(d, -v.turn * dt, v.turn * dt);
      // facing the way you want: speed up; facing away: brake first
      const align = Math.cos(d);
      v.speed += (align > 0 ? v.accel * align * boost : -v.accel * 1.5) * dt;
    }
    v.speed -= v.speed * v.drag * dt;
    v.speed = THREE.MathUtils.clamp(v.speed, 0, v.max * boost);
    tmpDir.set(Math.sin(v.heading), 0, Math.cos(v.heading));
    const nx = v.mesh.position.x + tmpDir.x * v.speed * dt, nz = v.mesh.position.z + tmpDir.z * v.speed * dt;
    if (canDrive(nx, nz)) { v.mesh.position.x = nx; v.mesh.position.z = nz; }
    else if (canDrive(nx, v.mesh.position.z)) { v.mesh.position.x = nx; v.speed *= 0.7; }
    else if (canDrive(v.mesh.position.x, nz)) { v.mesh.position.z = nz; v.speed *= 0.7; }
    else { if (v.speed > 4) { sfx("thud"); shake = 0.25; } v.speed *= -0.25; v.speed = Math.max(0, v.speed); }
    // jumps: ramps launch you if you're fast enough
    if (v.ramps && !v.air) for (const r of v.ramps) {
      if (Math.abs(v.mesh.position.x - r.x) < r.w / 2 && Math.abs(v.mesh.position.z - r.z) < r.d / 2 && v.speed > 7) {
        v.vy = v.speed * 0.55;
        v.air = 0.001;
        sfx("whoosh");
      }
    }
    if (v.air) {
      v.air += dt;
      v.vy -= 18 * dt;
      v.mesh.position.y += v.vy * dt;
      if (v.mesh.position.y <= (v.baseY || 0)) {
        if (v.air > 0.6) { v.onAir?.(v.air); }
        v.mesh.position.y = v.baseY || 0;
        v.vy = 0;
        v.air = 0;
        sfx("thud");
        shake = 0.2;
      }
    }
    v.mesh.rotation.y = v.heading;
    v.mesh.rotation.x = v.air ? -0.18 : 0;
    const sx = v.seat?.x || 0, sz = v.seat?.z || 0, ch = Math.cos(v.heading), sh = Math.sin(v.heading);
    p.set(v.mesh.position.x + sx * ch + sz * sh, v.mesh.position.y, v.mesh.position.z - sx * sh + sz * ch);
    world.player.rotation.y = v.heading;
    v.update?.(dt);
  }
  // path helper for rail rides: polyline with arc-length lookup
  function railPath(points) {
    const pts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(pts, points.closed);
    const length = curve.getLength();
    return {
      length,
      pointAt(s) {
        const u = THREE.MathUtils.clamp(s / length, 0, 1);
        const p = curve.getPointAt(u);
        const t = curve.getTangentAt(u);
        return { x: p.x, z: p.z, dx: t.x, dz: t.z };
      },
    };
  }

  // ---------- skating: momentum walking on the ice ----------
  const skate = { on: false, vx: 0, vz: 0, rect: null, wearing: false };
  function updateSkate(dt) {
    const p = world.player.position;
    const ix = (pressed.has("d") || pressed.has("arrowright") ? 1 : 0) - (pressed.has("a") || pressed.has("arrowleft") ? 1 : 0);
    const iz = (pressed.has("s") || pressed.has("arrowdown") ? 1 : 0) - (pressed.has("w") || pressed.has("arrowup") ? 1 : 0);
    const len = Math.hypot(ix, iz) || 1;
    const acc = skate.wearing ? 7 : 2.2; // without skates you mostly slip
    skate.vx += (ix / len) * acc * dt;
    skate.vz += (iz / len) * acc * dt;
    const drag = skate.wearing ? 0.55 : 1.6;
    skate.vx -= skate.vx * drag * dt;
    skate.vz -= skate.vz * drag * dt;
    const sp = Math.hypot(skate.vx, skate.vz);
    const max = skate.wearing ? 7.5 : 3;
    if (sp > max) { skate.vx *= max / sp; skate.vz *= max / sp; }
    const nx = p.x + skate.vx * dt, nz = p.z + skate.vz * dt;
    if (skate.inside(nx, nz)) { p.x = nx; p.z = nz; }
    else {
      // bounce off the boards
      if (!skate.inside(nx, p.z)) skate.vx *= -0.4;
      if (!skate.inside(p.x, nz)) skate.vz *= -0.4;
      if (sp > 3) sfx("thud");
    }
    if (sp > 0.3) world.player.rotation.y = Math.atan2(skate.vx, skate.vz);
    // a little lean and a glide pose
    world.player.rotation.z = THREE.MathUtils.clamp(-skate.vx * 0.03, -0.2, 0.2);
    walkAnim(world.player, performance.now() / 1000 * (sp > 0.5 ? 0.6 : 0), sp > 0.5);
    // without skates: random slip
    if (!skate.wearing && sp > 1.6 && Math.random() < dt * 0.8) {
      sfx("thud");
      shake = 0.3;
      skate.vx *= 0.1; skate.vz *= 0.1;
      pop("🙃", "Whoops!", "Ice is slippery. Rent skates at the booth.", 2200);
    }
  }

  // ---------- camera polish ----------
  let shake = 0;
  let camOverride = null; // (camera, dt) => void, for the aurora lookout
  function afterCamera(cam, dt) {
    if (ride && ride.kind === "drive") {
      // pull back a little at speed so you can see where you're going
      const k = Math.min(1, ride.speed / ride.max);
      cam.position.y += k * 3;
      cam.position.z += k * 3;
      cam.lookAt(world.player.position.x, 0.5, world.player.position.z - 2.5 - k * 2);
    }
    if (ride && ride.kind === "rail" && ride.camLift) {
      cam.position.y += ride.camLift;
      cam.position.z += ride.camLift;
      cam.lookAt(world.player.position.x, 0.6, world.player.position.z - 3);
    }
    if (camOverride) camOverride(cam, dt);
    if (shake > 0) {
      cam.position.x += (Math.random() - 0.5) * shake;
      cam.position.y += (Math.random() - 0.5) * shake;
      shake = Math.max(0, shake - dt * 1.5);
    }
  }

  // ---------- activities and collectibles ----------
  function activity(o) {
    // o: { id, name, role, station, icon, desc, x, z, y, verb, use(), enabled?, mesh? }
    const anchor = o.mesh || new THREE.Object3D();
    if (!o.mesh) { anchor.position.set(o.x, o.y ?? 0, o.z); (o.parent || scene).add(anchor); }
    const thing = { name: o.name, role: o.role || "", kind: "activity", verb: o.verb || "Use", station: o.station, mesh: anchor, use: o.use, enabled: o.enabled };
    world.things.push(thing);
    if (o.id) activities.push({ id: o.id, name: o.name, station: o.station, icon: o.icon || "★", x: o.x ?? anchor.position.x, z: o.z ?? anchor.position.z, desc: o.desc || "" });
    return thing;
  }
  function tonttu(id, station, parent, x, y, z, rot = 0) {
    const m = tonttuMesh();
    m.position.set(x, y, z);
    m.rotation.y = rot;
    parent.add(m);
    const sparkle = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), glowMat(0xffe08a, 2.5));
    sparkle.position.set(x, y + 0.95, z);
    parent.add(sparkle);
    const t = { id, station, x, z, y, mesh: m, sparkle };
    tonttus.push(t);
    if (state.tonttu[id]) { m.visible = false; sparkle.visible = false; }
    return t;
  }
  function updateTonttu(dt, time) {
    const st = H.station();
    const p = world.player.position;
    for (const t of tonttus) {
      if (t.station !== st || state.tonttu[t.id]) continue;
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      t.sparkle.visible = d < 9; // you only notice the glint when you're close
      t.sparkle.rotation.y = time * 3;
      t.sparkle.position.y = t.y + 0.95 + Math.sin(time * 4) * 0.08;
      if (d < 1.3 && !busyWith) {
        state.tonttu[t.id] = true;
        save();
        t.mesh.visible = t.sparkle.visible = false;
        sfx("found");
        const n = tonttuFound(), all = tonttuTotal();
        pop("🧝", `Tonttu found! ${n}/${all}`, n === all ? "You found every elf. Santa owes you one." : "Tonttu hide in quiet corners. Listen for their bells.");
        addCoins(3);
        if (n === all) complete("all-tonttu", "Elf whisperer", 20, "All tonttu found");
      }
    }
  }

  // ---------- NPC walkers and cars (shared) ----------
  const walkers = [];
  function walker(parent, station, areas, color) {
    const m = person(color);
    m.userData.noBlock = true; // a moving pedestrian, not an obstacle
    const a = areas[Math.floor(Math.random() * areas.length)];
    m.position.set(a.x0 + Math.random() * (a.x1 - a.x0), 0, a.z0 + Math.random() * (a.z1 - a.z0));
    parent.add(m);
    // stay inside the area it spawned in, so nobody wanders across a road or through a wall
    const w = { m, station, areas: [a], target: null, speed: 0.9 + Math.random() * 0.6, wait: Math.random() * 3 };
    walkers.push(w);
    return w;
  }
  // a pedestrian on a fixed route (polyline of [x, z]); walks to the end, pauses, walks back
  function pathWalker(parent, station, path, color) {
    const m = person(color);
    m.userData.noBlock = true;
    parent.add(m);
    const cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const w = { m, station, path, cum, len: cum[cum.length - 1], s: Math.random() * cum[cum.length - 1], dir: Math.random() < 0.5 ? 1 : -1, speed: 0.9 + Math.random() * 0.5, wait: Math.random() * 2 };
    placeOnPath(w);
    walkers.push(w);
    return w;
  }
  function placeOnPath(w) {
    let i = 1;
    while (i < w.cum.length - 1 && w.cum[i] < w.s) i++;
    const a = w.path[i - 1], b = w.path[i], seg = w.cum[i] - w.cum[i - 1] || 1;
    const t = Math.min(1, Math.max(0, (w.s - w.cum[i - 1]) / seg));
    w.m.position.set(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t);
    const dx = (b[0] - a[0]) * w.dir, dz = (b[1] - a[1]) * w.dir;
    if (dx || dz) w.m.rotation.y = Math.atan2(dx, dz);
  }
  function updateWalkers(dt, time) {
    const st = H.station();
    const p = world.player.position;
    for (const w of walkers) {
      if (w.station !== st) continue;
      if (w.wait > 0) { w.wait -= dt; walkAnim(w.m, time, false); continue; }
      if (w.path) {
        // pause politely when the player is right there instead of shoving them
        if (Math.hypot(p.x - w.m.position.x, p.z - w.m.position.z) < 1.0) { walkAnim(w.m, time, false); continue; }
        w.s += w.dir * w.speed * dt;
        if (w.s >= w.len || w.s <= 0) { w.s = Math.min(w.len, Math.max(0, w.s)); w.dir *= -1; w.wait = 1.5 + Math.random() * 3; }
        placeOnPath(w);
        walkAnim(w.m, time * w.speed, true);
        continue;
      }
      if (!w.target) {
        const a = w.areas[Math.floor(Math.random() * w.areas.length)];
        w.target = new THREE.Vector3(a.x0 + Math.random() * (a.x1 - a.x0), 0, a.z0 + Math.random() * (a.z1 - a.z0));
      }
      const dx = w.target.x - w.m.position.x, dz = w.target.z - w.m.position.z;
      const d = Math.hypot(dx, dz);
      // give way to the player
      const pd = Math.hypot(p.x - w.m.position.x, p.z - w.m.position.z);
      if (pd < 0.9) { w.m.position.x -= ((p.x - w.m.position.x) / pd) * dt * 1.2; w.m.position.z -= ((p.z - w.m.position.z) / pd) * dt * 1.2; }
      if (d < 0.3) { w.target = null; w.wait = 1 + Math.random() * 4; continue; }
      w.m.position.x += (dx / d) * w.speed * dt;
      w.m.position.z += (dz / d) * w.speed * dt;
      w.m.rotation.y = Math.atan2(dx, dz);
      walkAnim(w.m, time * w.speed, true);
    }
  }

  // ---------- warmth (glögi, socks, campfire) ----------
  let warmUntil = 0;
  let nearFire = () => false;
  H.setWarmth(() => {
    if (nearFire()) return 0;
    let k = 1;
    if (state.items.socks) k *= 0.7;
    if (performance.now() < warmUntil) k *= 0.35;
    return k;
  });

  // ---------- build the districts ----------
  const ctx = {
    THREE, scene, world, H, state, save, mat, glowMat, batcher, facadeMaterials, facadeBox, textSign, person, tonttuMesh, walkAnim,
    sfx, pop, setPanel, addCoins, spend, complete, askText, activity, tonttu, walker, pathWalker, enter, exitRide, railPath, canDrive,
    walk: (station, r) => H.extraWalk[station].push(r),
    clear: (station, r) => H.clearRects[station].push(r),
    block: (station, b) => H.extraBlockers.push({ ...b, station }),
    driveBlock: (station, b) => driveBlockers[station].push(b),
    mapShape: (station, s) => mapShapes[station].push(s),
    onUpdate: (fn) => updaters.push(fn),
    onKey: (fn) => keyHandlers.push(fn),
    busy: () => busyWith,
    setBusy: (b) => (busyWith = b),
    get ride() { return ride; },
    skate,
    setCamOverride: (fn) => (camOverride = fn),
    setNearFire: (fn) => (nearFire = fn),
    warm: (ms) => (warmUntil = performance.now() + ms),
    pressed,
    refreshBar,
  };
  buildHelsinkiTown(ctx);
  buildLapland(ctx);

  // ---------- input ----------
  addEventListener("keydown", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    pressed.add(e.key.toLowerCase());
  });
  addEventListener("keyup", (e) => pressed.delete(e.key.toLowerCase()));
  addEventListener("blur", () => pressed.clear());

  let active = false; // in a station with an open world, journey running
  function onKey(k, journey) {
    if (!active) return false;
    if (k === "m") { toggleMap(); return true; }
    if (k === "escape" && busyWith === "map") { toggleMap(false); return true; }
    if (busyWith === "map") return true;
    if (busyWith === "prompt") return true;
    for (const h of keyHandlers) if (h(k)) return true;
    if (ride && k === "e") { exitRide("player"); return true; }
    return Boolean(busyWith) && ["e", "o", "u"].includes(k);
  }

  // ---------- per frame ----------
  let time = 0;
  let lastStation = "";
  function update(dt, journey) {
    time += dt;
    const st = H.station();
    const nowActive = Boolean(journey && !journey.done && (st === "helsinki" || st === "rovaniemi") && journey.phase !== "riding");
    // minimap: only while walking around a station district, redrawn ~8 times a second
    mini.classList.toggle("hidden", !nowActive || busyWith === "map");
    if (nowActive && (miniT += dt) > 0.12) { miniT = 0; drawMini(); }
    if (nowActive !== active || st !== lastStation) {
      if (!nowActive || st !== lastStation) {
        exitRide("left");
        if (busyWith && busyWith !== "map") busyWith = null;
        camOverride = null;
        setPanel(null);
        toggleMap(false);
      }
      active = nowActive;
      lastStation = st;
      bar.classList.toggle("hidden", !active);
      if (active) refreshBar();
    }
    if (!active) return;
    if (ride) updateRide(dt);
    else if (busyWith === "skate") updateSkate(dt);
    for (const fn of updaters) fn(dt, time, st);
    updateWalkers(dt, time);
    updateTonttu(dt, time);
    if (busyWith === "map" && Math.floor(time * 4) !== Math.floor((time - dt) * 4)) drawMap();
  }

  return {
    update,
    afterCamera,
    onKey,
    busy: () => Boolean(busyWith),
    onBoard() { exitRide("board"); skate.wearing = false; world.player.rotation.z = 0; },
    onArrive() {
      if (state.items.glogi) {
        warmUntil = performance.now() + 180000;
        pop("☕", "Thermos of glögi", "You sip the glögi from Helsinki. Warm for the next 3 minutes.");
      }
    },
    hint() {
      const st = H.station();
      return st === "rovaniemi"
        ? "Lapland is yours to explore · press M for the map · your report waits in the glowing mailbox"
        : "Explore Helsinki · press M for the map · track 9 is inside the station";
    },
    state,
    debug: { skate, get busyWith() { return busyWith; }, pressed },
  };
}
