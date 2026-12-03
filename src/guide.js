// Wayfinding: golden arrows on the ground, a light beacon over the goal and an on-screen pointer
// (name + distance, pinned to the screen edge when the goal is off-camera).
// Helsinki: square → station doors → your gate on track 9 → the train door.
// Rovaniemi: the train door → along the lodge path → your mailbox.
import * as THREE from "three";

const GOLD = new THREE.Color(1.0, 0.78, 0.25);

export function addGuide({ scene, world, camera }) {
  const H = world.handles;
  const { cx, zFront, zBack } = H.helsinkiBox;
  const v3 = (x, z, y = 0) => new THREE.Vector3(x, y, z);

  // ---------- Helsinki Central: make the way in obvious ----------
  {
    const front = H.helsinki.front;
    const frameM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.8, 0.22).multiplyScalar(1.25), toneMapped: false });
    const zf = zFront - 0.33;
    const bars = [[3.5, 0.16, 0, 2.98], [0.16, 3.0, -1.67, 1.5], [0.16, 3.0, 1.67, 1.5]];
    for (const [w, h, x, y] of bars) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), frameM);
      b.position.set(cx + x, y, zf);
      front.add(b);
    }
    // the doorway glows warm, like the lit hall behind it, instead of a black hole
    const warm = document.createElement("canvas");
    warm.width = 8; warm.height = 128;
    const wx = warm.getContext("2d");
    const wg = wx.createLinearGradient(0, 0, 0, 128);
    wg.addColorStop(0, "#5a4320"); wg.addColorStop(0.6, "#d9a85a"); wg.addColorStop(1, "#ffe2a6");
    wx.fillStyle = wg; wx.fillRect(0, 0, 8, 128);
    const wt = new THREE.CanvasTexture(warm);
    wt.colorSpace = THREE.SRGBColorSpace;
    const glowPane = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 2.86), new THREE.MeshBasicMaterial({ map: wt }));
    glowPane.position.set(cx, 1.45, zf - 0.02);
    front.add(glowPane);
    // sign on the canopy
    const c = document.createElement("canvas");
    c.width = 1024; c.height = 96;
    const x = c.getContext("2d");
    x.fillStyle = "#0b1730"; x.fillRect(0, 0, 1024, 96);
    x.fillStyle = "#ffd25e"; x.font = "bold 58px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText("SISÄÄN · ENTRANCE  ▸  RAIDE 9", 512, 52);
    const st = new THREE.CanvasTexture(c);
    st.colorSpace = THREE.SRGBColorSpace;
    st.anisotropy = 4;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.58), new THREE.MeshBasicMaterial({ map: st }));
    sign.position.set(cx, 3.25, zFront + 2.43);
    front.add(sign);
    // a red carpet from the square to the doors
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.02, 5.2), new THREE.MeshStandardMaterial({ color: 0x8f1325, roughness: 1 }));
    carpet.position.set(cx, 0.012, zFront + 2.3);
    carpet.receiveShadow = true;
    H.helsinki.root.add(carpet);
  }

  // ---------- things in the hall you shouldn't walk through ----------
  {
    const st = "helsinki";
    const zMid = (zFront + zBack) / 2 + 1.6;
    for (const bx of [cx - 6.6, cx - 3.8, cx + 4]) H.extraBlockers.push({ x0: bx - 1.1, x1: bx + 1.1, z0: zMid - 0.3, z1: zMid + 0.3, station: st });
    const xMin = cx - 11.5;
    H.extraBlockers.push({ x0: xMin + 1.0, x1: xMin + 3.4, z0: zFront - 2.9, z1: zFront - 1.5, station: st }); // kiosk
    const tmp = new THREE.Vector3();
    H.helsinki.root.traverse((o) => {
      const head = o.isGroup && o.children.find((c) => c.isMesh && c.geometry?.type === "SphereGeometry" && c.geometry.parameters.radius === 0.2 && Math.abs(c.position.y - 1.5) < 0.05);
      if (!head || o.userData.noBlock) return;
      o.getWorldPosition(tmp);
      H.extraBlockers.push({ x: tmp.x, z: tmp.z, r: 0.45, station: st });
    });
  }

  // ---------- arrows on the ground ----------
  const chev = new THREE.Shape();
  chev.moveTo(-0.22, -0.28); chev.lineTo(0, -0.06); chev.lineTo(0.22, -0.28); chev.lineTo(0.22, -0.1);
  chev.lineTo(0, 0.14); chev.lineTo(-0.22, -0.1); chev.closePath();
  const chevG = new THREE.ShapeGeometry(chev).rotateX(-Math.PI / 2); // lies flat, points to −z before rotation below
  chevG.rotateY(Math.PI); // tip toward +z, we rotate each instance to face along the route
  const MAX = 160;
  const arrowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.5, 0.0).multiplyScalar(1.5), transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
  const arrows = new THREE.InstancedMesh(chevG, arrowM, MAX);
  arrows.frustumCulled = false;
  arrows.renderOrder = 2;
  scene.add(arrows);
  // a dark, slightly larger copy underneath so the arrows read on the red carpet, pale floors and snow
  const arrowsBack = new THREE.InstancedMesh(chevG, new THREE.MeshBasicMaterial({ color: 0x0b1730, transparent: true, opacity: 0.6, depthWrite: false }), MAX);
  arrowsBack.frustumCulled = false;
  arrowsBack.renderOrder = 1;
  scene.add(arrowsBack);
  const m4b = new THREE.Matrix4();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  // ---------- beacon over the goal ----------
  const beamTex = (() => {
    const c = document.createElement("canvas");
    c.width = 4; c.height = 128;
    const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.7, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0.9)");
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const beacon = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 9, 24, 1, true),
    new THREE.MeshBasicMaterial({ map: beamTex, color: GOLD, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  beam.position.y = 4.5;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.78, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(1.3), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
  ring.position.y = 0.04;
  beacon.add(beam, ring);
  beacon.visible = false;
  scene.add(beacon);

  // ---------- on-screen pointer ----------
  const el = document.createElement("div");
  el.id = "guide";
  el.className = "hidden";
  el.innerHTML = `<div class="g-arrow">➤</div><div class="g-text"><b></b><span></span></div>`;
  document.getElementById("hud")?.appendChild(el);
  const elArrow = el.querySelector(".g-arrow");
  const elName = el.querySelector("b");
  const elDist = el.querySelector("span");
  const toast = document.createElement("div");
  toast.id = "guide-toast";
  toast.className = "hidden";
  document.getElementById("hud")?.appendChild(toast);
  let toastTimer = 0;
  function showToast(html, ms = 7000) {
    toast.innerHTML = html;
    toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add("hidden"), ms);
  }

  // ---------- which goal right now ----------
  let exitX = null;
  const mailboxPos = () => world.myMailbox().mesh.getWorldPosition(new THREE.Vector3());
  function plan(journey) {
    if (!journey || journey.done) return null;
    const station = H.station();
    const area = world.area();
    const door = world.doorFor(journey.tier); // (doorX, 0, W/2)
    if (journey.phase === "platform" && station === "helsinki") {
      // through the doors, down the gap between the middle and right benches, then to your gate
      const route = [v3(cx, zFront + 3.2), v3(cx, zFront - 1.2), v3(cx + 1.6, zFront - 2.6), v3(cx + 1.6, zBack + 6.2), v3(door.x, zBack + 2.2), v3(door.x, zBack - 0.2), v3(door.x, 0.15)];
      if (area === "square") return { route, goal: v3(cx, zFront - 0.4), name: "Station entrance", sub: "Helsinki Central", beaconY: 0.02 };
      // out exploring town: just the pointer and the beacon, no arrows painted across the streets
      if (area === "town") return { route, goal: v3(cx, zFront - 0.4), name: "Helsinki Central", sub: "Track 9 · when you're ready", beaconY: 0.02, noArrows: true, labelY: 0.4 };
      return { route, goal: v3(door.x, 0.2), name: journey.tier === "eco" ? "Track 9 · Eco door" : "Track 9 · Extra door", sub: "Board the train", beaconY: 0.02 };
    }
    if (journey.phase === "arrived" && station === "rovaniemi") {
      const mb = mailboxPos();
      const p = world.player.position;
      const inside = Math.abs(p.z) <= H.W / 2;
      // both doors are open at the final stop: use whichever is closer (while inside), then remember it
      if (inside || exitX === null) exitX = [world.doorFor("eco").x, world.doorFor("plus").x].sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0];
      const outside = [v3(exitX, 3.2), v3(exitX + Math.sign(mb.x - exitX) * 2, 10), v3(mb.x, 10), v3(mb.x, mb.z + 1.0)];
      if (inside) return { route: [v3(p.x, 0), v3(exitX, 0), ...outside], goal: v3(exitX, H.W / 2 + 0.3), name: "Exit here", sub: "Rovaniemi · −25 °C", beaconY: 0.02 };
      return { route: [v3(exitX, 0), ...outside], goal: v3(mb.x, mb.z + 0.2), name: "Your mailbox", sub: "Your report is inside", beaconY: 0.02 };
    }
    exitX = null;
    return null;
  }

  // ---------- route sampling ----------
  function routeLengths(route) {
    const segs = [];
    let total = 0;
    for (let i = 0; i < route.length - 1; i++) {
      const len = route[i].distanceTo(route[i + 1]);
      segs.push({ a: route[i], b: route[i + 1], len, s0: total });
      total += len;
    }
    return { segs, total };
  }
  // where along the route the player is (arc length of the closest point)
  function progressOn(segs, p) {
    let best = 0, bestD = Infinity;
    const ab = new THREE.Vector3(), ap = new THREE.Vector3(), c = new THREE.Vector3();
    for (const s of segs) {
      ab.subVectors(s.b, s.a);
      const t = THREE.MathUtils.clamp(ap.subVectors(p, s.a).setY(0).dot(ab) / (s.len * s.len || 1), 0, 1);
      c.copy(s.a).addScaledVector(ab, t);
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bestD) { bestD = d; best = s.s0 + t * s.len; }
    }
    return best;
  }
  function pointAt(segs, s) {
    for (const g of segs) {
      if (s <= g.s0 + g.len) {
        const t = (s - g.s0) / (g.len || 1);
        return { p: g.a.clone().lerp(g.b, t), dir: new THREE.Vector3().subVectors(g.b, g.a).setY(0).normalize() };
      }
    }
    const g = segs[segs.length - 1];
    return { p: g.b.clone(), dir: new THREE.Vector3().subVectors(g.b, g.a).setY(0).normalize() };
  }

  let lastKey = "";
  let time = 0;
  const proj = new THREE.Vector3();
  function update(dt, journey) {
    time += dt;
    const pl = plan(journey);
    const key = pl ? `${journey.phase}:${pl.name}` : "";
    if (key !== lastKey) {
      lastKey = key;
      if (pl?.name === "Exit here") showToast(`<b>Rovaniemi!</b> Follow the <span class="g-gold">golden arrows</span> to your mailbox 📬<small>Press <kbd>E</kbd> at the mailbox to open your report. Hold <kbd>Shift</kbd> to hurry.</small>`, 9000);
      if (pl?.name === "Your mailbox") showToast(`📬 Your mailbox is <span class="g-gold">${Math.round(world.player.position.distanceTo(pl.goal))} m</span> along the path. Brrr!`, 4500);
    }
    if (!pl) {
      arrows.count = arrowsBack.count = 0;
      beacon.visible = false;
      el.classList.add("hidden");
      return;
    }
    const groundY = H.station() === "helsinki" ? 0.06 : 0.07;
    // arrows: from just ahead of the player to the goal, flowing toward it
    const { segs, total } = routeLengths(pl.route);
    // far from the route (exploring): no ground arrows, the pointer and beacon still show the way
    const offRoute = pl.noArrows || (() => {
      const pp = world.player.position;
      return !segs.some((sg) => {
        const ab = new THREE.Vector3().subVectors(sg.b, sg.a);
        const t = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(pp, sg.a).setY(0).dot(ab) / (sg.len * sg.len || 1), 0, 1);
        const cpt = sg.a.clone().addScaledVector(ab, t);
        return Math.hypot(cpt.x - pp.x, cpt.z - pp.z) < 8;
      });
    })();
    const from = progressOn(segs, world.player.position) + 0.8;
    const SP = 1.1;
    const flow = (time * 1.6) % SP;
    let n = 0;
    for (let s = Math.ceil(from / SP) * SP + flow - SP; !offRoute && s < total - 0.3 && n < MAX; s += SP) {
      if (s < from) continue;
      const { p, dir } = pointAt(segs, s);
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      const fade = Math.min(1, (s - from) / 1.5); // fade in right in front of the player
      const sc = 0.8 + 0.55 * fade;
      m4b.compose(p.clone().setY(groundY - 0.004), q, one.clone().multiplyScalar(sc * 1.35));
      arrowsBack.setMatrixAt(n, m4b);
      m4.compose(p.setY(groundY), q, one.clone().multiplyScalar(sc));
      arrows.setMatrixAt(n++, m4);
    }
    for (let k = n; k < MAX; k++) { arrows.setMatrixAt(k, zero); arrowsBack.setMatrixAt(k, zero); }
    arrows.count = arrowsBack.count = n;
    arrows.instanceMatrix.needsUpdate = arrowsBack.instanceMatrix.needsUpdate = true;
    arrowM.opacity = 0.85 + Math.sin(time * 4) * 0.12;

    // beacon
    beacon.visible = true;
    beacon.position.set(pl.goal.x, pl.beaconY, pl.goal.z);
    // fade the beam as you reach it, so it never hides your character
    const near = THREE.MathUtils.clamp((Math.hypot(pl.goal.x - world.player.position.x, pl.goal.z - world.player.position.z) - 1.5) / 4, 0.15, 1);
    beam.material.opacity = (0.32 + Math.sin(time * 3) * 0.1) * near;
    ring.scale.setScalar(1 + ((time * 0.8) % 1) * 0.6);
    ring.material.opacity = 0.9 * (1 - ((time * 0.8) % 1));

    // pointer on screen
    const dist = Math.hypot(pl.goal.x - world.player.position.x, pl.goal.z - world.player.position.z);
    proj.set(pl.goal.x, pl.labelY ?? 2.2, pl.goal.z).project(camera);
    const behind = proj.z > 1;
    let sx = (proj.x * 0.5 + 0.5) * innerWidth;
    let sy = (-proj.y * 0.5 + 0.5) * innerHeight;
    if (behind) { sx = innerWidth - sx; sy = innerHeight - 40; }
    const m = 70;
    const off = behind || sx < m || sx > innerWidth - m || sy < m || sy > innerHeight - m;
    // keep the whole pill on screen, clear of the journey card (top right) and the feed (bottom left)
    const pw = el.offsetWidth || 180;
    const card = document.getElementById("journey-card")?.getBoundingClientRect();
    let cxs = Math.min(innerWidth - pw - 12, Math.max(m, sx));
    let cys = Math.min(innerHeight - 110, Math.max(m + 40, sy));
    if (card && cxs + pw > card.left - 8 && cys < card.bottom + 30) cys = card.bottom + 40;
    el.style.transform = `translate(${cxs}px, ${cys}px)`;
    const ang = Math.atan2(sy - innerHeight / 2, sx - innerWidth / 2);
    elArrow.style.transform = off ? `rotate(${ang}rad)` : "rotate(90deg)";
    el.classList.toggle("edge", off);
    elName.textContent = pl.name;
    elDist.textContent = dist < 1.8 ? (pl.name === "Your mailbox" ? "Press E to open" : "Here!") : `${pl.sub} · ${Math.round(dist)} m`;
    // close by and in view: the arrows and the beacon say enough, keep the pointer out of the way
    el.classList.toggle("hidden", !off && dist < 7);
  }
  return { update };
}
