// Start and end of the journey, modelled on freely licensed photos (credits in README):
//  - Helsinki Central railway station (Eliel Saarinen, 1919): pink granite, the great copper-trimmed
//    arch with its gridded window and clock, four lantern-carrier statues, the copper canopy
//    "RAUTATIEASEMA · JÄRNVÄGSSTATION", the clock tower, and the barrel-vaulted main hall.
//  - Kaamos Lodge, Aavasaksa (the NS27 finals venue): rounded, earth-covered cabin pods with big
//    arched glass fronts among tall pines, snowed in for December.
// Everything is built from simple shapes so it loads instantly in the browser.
import * as THREE from "three";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
const box = (w, h, d, m) => {
  const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  g.castShadow = g.receiveShadow = true;
  return g;
};
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const GROUND_DEPTH = 2.2; // platform top (y = 0) down to the world's ground (GROUND_Y in world.js)

function textPlane(text, w, h, { color = "#0f172a", bg = null, font = "bold 64px system-ui", px = 1024 } = {}) {
  const ph = Math.round((px * h) / w);
  const tex = canvasTex(px, ph, (x) => {
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, px, ph); }
    x.fillStyle = color;
    x.font = font;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(text, px / 2, ph / 2 + 2);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: !bg }));
}
// arch outline: rectangle of width w and straight height hs, topped by a semicircle
function archShape(w, hs, y0 = 0) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, y0);
  s.lineTo(w / 2, y0);
  s.lineTo(w / 2, y0 + hs);
  s.absarc(0, y0 + hs, w / 2, 0, Math.PI, false);
  s.lineTo(-w / 2, y0);
  return s;
}
const gridGlass = (cols, rows, tint = "#1e293b", line = "#c8a96a") =>
  canvasTex(512, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#3b5170");
    g.addColorStop(1, tint);
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.strokeStyle = line;
    x.lineWidth = 6;
    for (let i = 1; i < cols; i++) { x.beginPath(); x.moveTo((i * w) / cols, 0); x.lineTo((i * w) / cols, h); x.stroke(); }
    for (let j = 1; j < rows; j++) { x.beginPath(); x.moveTo(0, (j * h) / rows); x.lineTo(w, (j * h) / rows); x.stroke(); }
  });
function clockFace(r) {
  const tex = canvasTex(256, 256, (x) => {
    x.fillStyle = "#f8fafc";
    x.beginPath(); x.arc(128, 128, 124, 0, Math.PI * 2); x.fill();
    x.strokeStyle = "#111827"; x.lineWidth = 8;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; x.beginPath(); x.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); x.lineTo(128 + Math.sin(a) * 116, 128 - Math.cos(a) * 116); x.stroke(); }
    // hands set to 18:04
    x.lineWidth = 10; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 - 60, 128 + 6); x.stroke();
    x.lineWidth = 6; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + 14, 128 - 96); x.stroke();
  });
  return new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ map: tex }));
}

// ======================================================================================
// Helsinki Central railway station
// ======================================================================================
export function buildHelsinkiStation({ xMin, xMax, zBack, zFront, gates = [], gateLabels = [] }) {
  const granite = mat(0xb98f80, { roughness: 0.9 });
  const graniteDark = mat(0x9c7466, { roughness: 0.9 });
  const copper = mat(0x5fa58c, { roughness: 0.55, metalness: 0.3 });
  const cream = mat(0xead9b5, { roughness: 0.95, side: THREE.DoubleSide, emissive: 0x4a3c22, emissiveIntensity: 0.6 });
  const cx = (xMin + xMax) / 2;
  const W = xMax - xMin;

  const root = new THREE.Group();
  const front = new THREE.Group(); // facade pieces that fade out while you're in the hall
  const interior = new THREE.Group();
  root.add(front, interior);
  const things = [];

  // ---------- square in front (Rautatientori side) ----------
  const plazaTex = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = "#8f8f8f"; x.fillRect(0, 0, w, h);
    x.strokeStyle = "#7b7b7b"; x.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(0, i * 32); x.lineTo(w, i * 32); x.stroke(); x.beginPath(); x.moveTo(i * 32 + ((i % 2) * 16), 0); x.lineTo(i * 32 + ((i % 2) * 16), h); x.stroke(); }
  });
  plazaTex.wrapS = plazaTex.wrapT = THREE.RepeatWrapping;
  plazaTex.repeat.set(10, 3);
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(W + 10, GROUND_DEPTH, 7), new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.95 }));
  plaza.position.set(cx, -GROUND_DEPTH / 2, zFront + 3.5);
  plaza.receiveShadow = true;
  root.add(plaza);
  for (const lx of [cx - 9, cx + 9]) {
    const pole = box(0.12, 4, 0.12, mat(0x1f2937));
    pole.position.set(lx, 2, zFront + 5.5);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), mat(0xfff7d6, { emissive: 0xffe3a0, emissiveIntensity: 1.2 }));
    lamp.position.set(lx, 4.1, zFront + 5.5);
    root.add(pole, lamp);
  }

  // ---------- central arch ----------
  const ARCH_W = 12, ARCH_HS = 7;
  const archFace = archShape(ARCH_W, ARCH_HS);
  archFace.holes.push(archShape(7, 4.3, 3.4)); // the great window
  const archGeo = new THREE.ExtrudeGeometry(archFace, { depth: 1.2, bevelEnabled: false, curveSegments: 40 });
  const arch = new THREE.Mesh(archGeo, granite);
  arch.castShadow = arch.receiveShadow = true;
  arch.position.set(cx, 0, zFront - 1.2);
  front.add(arch);
  const win = new THREE.Mesh(new THREE.ShapeGeometry(archShape(7, 4.3, 3.4), 40), new THREE.MeshStandardMaterial({ map: gridGlass(10, 12), emissive: 0x2a2010, roughness: 0.3, side: THREE.DoubleSide }));
  win.position.set(cx, 0, zFront - 0.6);
  front.add(win);
  // the window's texture maps over the shape's bounding box; fix UVs to 0..1
  {
    const g = win.geometry, p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 3.5) / 7, (p.getY(i) - 3.4) / 7.8);
    uv.needsUpdate = true;
  }
  const clk = clockFace(0.55);
  clk.position.set(cx, 5.2, zFront - 0.5);
  front.add(clk);
  // stepped granite rings and the scalloped copper rim
  for (const [r, t, m, dz] of [[6.15, 0.28, copper, 0.05], [5.45, 0.13, graniteDark, 0.08], [4.85, 0.11, graniteDark, 0.08], [4.15, 0.1, graniteDark, 0.08]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 48, Math.PI), m);
    ring.position.set(cx, ARCH_HS, zFront + dz);
    front.add(ring);
  }
  for (const s of [-1, 1]) {
    const side = box(0.56, ARCH_HS, 0.56, copper);
    side.position.set(cx + s * 6.15, ARCH_HS / 2, zFront + 0.05);
    front.add(side);
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), copper);
    knob.position.set(cx + Math.cos(a) * 6.45, ARCH_HS + Math.sin(a) * 6.45, zFront + 0.05);
    front.add(knob);
  }
  // copper canopy with the station name on top
  const canopy = box(13, 0.55, 2.6, copper);
  canopy.position.set(cx, 3.25, zFront + 1.1);
  front.add(canopy);
  const name = textPlane("HELSINKI CENTRAL STATION", 11.5, 0.7, { color: "#f3e7cf", font: "bold 40px Georgia, serif" });
  name.position.set(cx, 4.35, zFront + 1.0); // above the canopy edge so it reads from the camera
  front.add(name);
  const doors = box(7.5, 2.95, 0.2, mat(0x5b3a1e));
  doors.position.set(cx, 1.47, zFront - 0.55);
  front.add(doors);
  const doorway = box(3.2, 2.9, 0.25, mat(0x0b1220)); // the open door you walk through
  doorway.position.set(cx, 1.45, zFront - 0.5);
  front.add(doorway);

  // ---------- wings with vertical fluting and copper caps ----------
  for (const s of [-1, 1]) {
    const ww = (W - ARCH_W) / 2;
    const wx = cx + s * (ARCH_W / 2 + ww / 2);
    const wing = box(ww, 9, 1.6, granite);
    wing.position.set(wx, 4.5, zFront - 0.8);
    front.add(wing);
    for (let f = -ww / 2 + 0.35; f < ww / 2; f += 0.55) {
      const flute = box(0.22, 6.5, 0.15, graniteDark);
      flute.position.set(wx + f, 5.4, zFront + 0.03);
      front.add(flute);
    }
    const capTex = canvasTex(256, 64, (x, w, h) => {
      x.fillStyle = "#5fa58c"; x.fillRect(0, 0, w, h);
      x.fillStyle = "#2f5e4e";
      for (let i = 8; i < w; i += 22) x.fillRect(i, 14, 12, 40);
    });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.4, 1.3, 2.0), [copper, copper, copper, copper, new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.6 }), copper]);
    cap.position.set(wx, 9.6, zFront - 0.8);
    front.add(cap);
    // side walls of the hall (low, so you can see in from the platform side)
    const sideWall = box(0.5, 9, zFront - zBack, granite);
    sideWall.position.set(s < 0 ? xMin + 0.25 : xMax - 0.25, 4.5, (zFront + zBack) / 2);
    root.add(sideWall);
  }
  // the four lantern carriers ("Kivimiehet"), two on each side of the arch
  const globeM = mat(0xf8fafc, { emissive: 0xfff4d6, emissiveIntensity: 1.6, roughness: 0.3 });
  const statueXs = [cx - ARCH_W / 2 - 3.9, cx - ARCH_W / 2 - 1.9, cx + ARCH_W / 2 + 1.9, cx + ARCH_W / 2 + 3.9];
  statueXs.forEach((sx, k) => {
    const st = new THREE.Group();
    const pillar = box(1.3, 6.2, 1.1, granite);
    pillar.position.y = 3.1;
    st.add(pillar);
    for (const fx of [-0.42, -0.14, 0.14, 0.42]) { const f = box(0.12, 5.6, 0.12, graniteDark); f.position.set(fx, 3.2, 0.56); st.add(f); }
    const torso = box(1.35, 1.6, 0.9, granite);
    torso.position.y = 7.0;
    const chest = box(1.0, 0.7, 0.2, graniteDark);
    chest.position.set(0, 7.35, 0.45);
    const head = box(0.55, 0.75, 0.6, granite);
    head.position.set(0, 8.2, 0.05);
    const hair = box(0.75, 0.85, 0.5, graniteDark);
    hair.position.set(0, 8.05, -0.2);
    const armL = box(0.32, 0.32, 1.0, granite);
    armL.position.set(-0.45, 6.6, 0.55);
    const armR = armL.clone();
    armR.position.x = 0.45;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), globeM);
    globe.position.set(0, 6.55, 1.1);
    st.add(torso, chest, head, hair, armL, armR, globe);
    if (k === 1 || k === 2) { const l = new THREE.PointLight(0xffe7b0, 6, 9); l.position.set(0, 6.5, 1.6); st.add(l); }
    st.position.set(sx, 0, zFront + 0.9);
    front.add(st);
  });

  // ---------- clock tower (beside the hall, by the end of the tracks) ----------
  const tower = new THREE.Group();
  const shaft = box(3.2, 20, 3.2, granite);
  shaft.position.y = 10;
  tower.add(shaft);
  for (let f = -1.2; f <= 1.21; f += 0.6) { const fl = box(0.2, 16, 0.15, graniteDark); fl.position.set(f, 9, 1.62); tower.add(fl); }
  const t1 = box(3.7, 1.0, 3.7, copper); t1.position.y = 20.4;
  const t2 = box(3.0, 2.8, 3.0, granite); t2.position.y = 22.3;
  const t3 = box(3.4, 0.6, 3.4, copper); t3.position.y = 24;
  const t4 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.4, 2.2, 4), copper); t4.position.y = 25.4; t4.rotation.y = Math.PI / 4;
  tower.add(t1, t2, t3, t4);
  for (const [px, pz, ry] of [[0, 1.52, 0], [-1.52, 0, -Math.PI / 2], [1.52, 0, Math.PI / 2]]) {
    const c = clockFace(1.05);
    c.position.set(px, 22.3, pz);
    c.rotation.y = ry;
    tower.add(c);
  }
  tower.position.set(xMax + 2.4, 0, zFront - 2.2);
  root.add(tower);

  // ---------- the hall inside ----------
  const floorTex = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = "#b9b4aa"; x.fillRect(0, 0, w, h);
    x.fillStyle = "#a7a198";
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(i * 32, j * 32, 32, 32);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(W / 2, (zFront - zBack) / 2);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.6, zFront - zBack), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.4 }));
  floor.position.set(cx, -0.3, (zFront + zBack) / 2);
  floor.receiveShadow = true;
  interior.add(floor);
  // back wall with ticket windows, a big arched window and the departures board
  // back wall with gates straight onto the train's boarding doors (track 9)
  const GATE_W = 1.6, GATE_H = 2.7;
  const edges = [xMin, ...gates.flatMap((g) => [g - GATE_W / 2, g + GATE_W / 2]), xMax];
  for (let i = 0; i < edges.length; i += 2) {
    const seg = box(edges[i + 1] - edges[i], 10, 0.4, cream);
    seg.position.set((edges[i] + edges[i + 1]) / 2, 5, zBack);
    interior.add(seg);
  }
  gates.forEach((g, i) => {
    const lintel = box(GATE_W, 10 - GATE_H, 0.4, cream);
    lintel.position.set(g, GATE_H + (10 - GATE_H) / 2, zBack);
    const frame = box(GATE_W + 0.3, 0.25, 0.5, mat(0xffb020, { emissive: 0xffb020, emissiveIntensity: 0.5 }));
    frame.position.set(g, GATE_H + 0.1, zBack + 0.05);
    const label = textPlane(gateLabels[i] || "TRACK 9", 2.4, 0.45, { color: "#fff", bg: "#1e3a8a", font: "bold 60px system-ui", px: 512 });
    label.position.set(g, GATE_H + 0.6, zBack + 0.25);
    interior.add(lintel, frame, label);
  });
  const bigWin = new THREE.Mesh(new THREE.ShapeGeometry(archShape(4.5, 3.2, 3.6), 32), new THREE.MeshStandardMaterial({ map: gridGlass(8, 10, "#0f172a", "#e7d3a6"), emissive: 0x111827, side: THREE.DoubleSide }));
  {
    const g = bigWin.geometry, p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 2.25) / 4.5, (p.getY(i) - 3.6) / 5.45);
    uv.needsUpdate = true;
  }
  bigWin.position.set(cx - 5, 0, zBack + 0.22);
  interior.add(bigWin);
  for (let k = 0; k < 4; k++) {
    const niche = new THREE.Mesh(new THREE.ShapeGeometry(archShape(1.6, 1.4, 0.2), 20), mat(0x7c5a3a));
    niche.position.set(cx - 2.2 + k * 2.2, 0, zBack + 0.22);
    const screen = box(1.2, 0.35, 0.05, mat(0x1d4ed8, { emissive: 0x1d4ed8, emissiveIntensity: 0.8 }));
    screen.position.set(cx - 2.2 + k * 2.2, 2.0, zBack + 0.26);
    interior.add(niche, screen);
  }
  const board = textPlane("DEPARTURES    IC 23  ROVANIEMI    TRACK 9", 9, 0.9, { color: "#fde047", bg: "#0b1220", font: "bold 36px ui-monospace, monospace" });
  board.position.set(cx + 4.5, 4.6, zBack + 0.24);
  interior.add(board);
  things.push({ name: "Departures board", role: "Departures", kind: "thing", info: "InterCity 23 to Rovaniemi · track 9 · on time. Your agents are already on board. The train is right behind the gates in the back wall.", mesh: board });
  // barrel vault and chandeliers
  const vaultR = (zFront - zBack) / 2;
  const vault = new THREE.Mesh(new THREE.CylinderGeometry(vaultR, vaultR, W - 0.6, 40, 1, true, 0, Math.PI), cream);
  vault.rotation.z = Math.PI / 2;
  vault.position.set(cx, 10, (zFront + zBack) / 2);
  interior.add(vault);
  for (let r = 0; r < 12; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(vaultR - 0.05, 0.08, 6, 30, Math.PI), mat(0xd9c49a));
    rib.rotation.y = Math.PI / 2;
    rib.position.set(xMin + 1 + r * ((W - 2) / 11), 10, (zFront + zBack) / 2);
    interior.add(rib);
  }
  const bulbM = mat(0xfffbeb, { emissive: 0xffedb5, emissiveIntensity: 2 });
  [-7.5, -2.5, 2.5, 7.5].forEach((dx, k) => {
    const ch = new THREE.Group();
    const rod = box(0.04, 3.5, 0.04, mat(0x3f3f46));
    rod.position.y = 1.75;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 6, 24), mat(0xc8a96a, { metalness: 0.6 }));
    ring.rotation.x = Math.PI / 2;
    ch.add(rod, ring);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.35, 10), bulbM);
      b.position.set(Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7);
      ch.add(b);
    }
    if (k % 2 === 0) { const l = new THREE.PointLight(0xffe9c2, 10, 16); l.position.y = -0.4; ch.add(l); }
    ch.position.set(cx + dx, 5.6, (zFront + zBack) / 2 - 1);
    interior.add(ch);
  });
  // a kiosk, benches and a big platform sign
  const kiosk = box(2.4, 2.4, 1.4, mat(0xf97316));
  kiosk.position.set(xMin + 2.2, 1.2, zFront - 2.2);
  const kioskSign = textPlane("KIOSK · COFFEE", 2.3, 0.4, { color: "#fff", bg: "#9a3412", font: "bold 60px system-ui" });
  kioskSign.position.set(xMin + 2.2, 2.65, zFront - 1.48);
  interior.add(kiosk, kioskSign);
  for (const bx of [cx - 6.6, cx - 3.8, cx + 4]) {
    const bench = box(2.2, 0.45, 0.6, mat(0x6b4f3a));
    bench.position.set(bx, 0.45, (zFront + zBack) / 2 + 1.6);
    interior.add(bench);
  }
  const plat = textPlane("PLATFORMS  ↓  TRACK 9", 5, 0.7, { color: "#fff", bg: "#1e3a8a", font: "bold 56px system-ui" });
  plat.position.set(xMax - 3, 3.4, (zFront + zBack) / 2 + 3.5);
  plat.rotation.y = -Math.PI / 2;
  const plat2 = plat.clone();
  plat2.rotation.y = 0;
  plat2.position.set(cx, 3.6, zFront - 1.0);
  interior.add(plat2);
  // commuters standing around
  const ppl = [0x1e293b, 0x7c2d12, 0x334155, 0x0f766e, 0x9f1239, 0x475569];
  ppl.forEach((c, k) => {
    const p = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.6, 4, 8), mat(c));
    b.position.y = 0.85;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(0xf2c9a0));
    h.position.y = 1.5;
    p.add(b, h);
    p.position.set(cx - 7 + k * 2.6, 0, zBack + 4 + (k % 3) * 1.8);
    p.rotation.y = k;
    interior.add(p);
  });

  const inHall = (x, z) => x > xMin && x < xMax && z > zBack && z < zFront;
  return {
    root,
    front,
    things,
    // walkable: the square, the door, the hall, and a short gate to each train door
    walk: [
      ...gates.map((g) => ({ x0: g - GATE_W / 2 + 0.25, x1: g + GATE_W / 2 - 0.25, z0: zBack - 1.0, z1: zBack + 1.0 })),
      { x0: xMin - 4, x1: xMax + 4, z0: zFront + 0.9, z1: zFront + 6.4 }, // square
      { x0: cx - 1.4, x1: cx + 1.4, z0: zFront - 0.8, z1: zFront + 1.2 }, // through the doors
      { x0: xMin + 0.8, x1: xMax - 0.8, z0: zBack + 0.5, z1: zFront - 0.7 }, // the hall
    ],
    start: new THREE.Vector3(cx, 0, zFront + 3.2),
    inHall,
    // fade the facade when the player is inside so the camera can see in
    update(player) {
      const inside = inHall(player.position.x, player.position.z);
      front.visible = !inside;
    },
  };
}

// ======================================================================================
// Kaamos Lodge (finals venue), snowed in, with a path from the station
// ======================================================================================
export function buildKaamosLodge({ xStart, xEnd, zMin, zMax }) {
  const root = new THREE.Group();
  const things = [];
  const snowM = mat(0xf8fafc, { roughness: 1 });
  const shellM = mat(0xe5e7eb, { roughness: 0.7 });
  const woodM = mat(0x8b5a2b);
  const glowM = new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffb347, emissiveIntensity: 1.3, side: THREE.DoubleSide });

  // snowy ground and a packed path
  // starts at the platform edge (zMin − 1) so it never covers the tracks or the train
  const ground = new THREE.Mesh(new THREE.BoxGeometry(xEnd - xStart + 20, GROUND_DEPTH, zMax - zMin + 21), snowM);
  ground.position.set((xStart + xEnd) / 2 + 6, -GROUND_DEPTH / 2, (zMin - 1 + zMax + 20) / 2);
  ground.receiveShadow = true;
  root.add(ground);
  const pathM = mat(0xdfe6ee, { roughness: 1 });
  const path = new THREE.Mesh(new THREE.BoxGeometry(xEnd - xStart, 0.02, 2.6), pathM);
  path.position.set((xStart + xEnd) / 2, 0.01, (zMin + zMax) / 2);
  root.add(path);
  // lanterns along the path
  for (let x = xStart + 4; x < xEnd - 6; x += 6) {
    for (const s of [-1, 1]) {
      const post = box(0.08, 0.9, 0.08, woodM);
      post.position.set(x, 0.45, (zMin + zMax) / 2 + s * 1.7);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), glowM);
      flame.position.set(x, 0.98, (zMin + zMax) / 2 + s * 1.7);
      root.add(post, flame);
    }
  }

  // a cabin pod: rounded "loaf" shell, snow over the top (earth-covered roof), arched glass front
  function pod(w, h, d, x, z, ry, big = false) {
    const g = new THREE.Group();
    const r = Math.min(w, h) * 0.42;
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h - r);
    s.absarc(w / 2 - r, h - r, r, 0, Math.PI / 2, false);
    s.lineTo(-w / 2 + r, h);
    s.absarc(-w / 2 + r, h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(-w / 2, 0);
    const shell = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 16 }), shellM);
    shell.position.z = -d / 2;
    shell.castShadow = shell.receiveShadow = true;
    g.add(shell);
    // snow blanket over the roof and the back (it's built into the hillside)
    const blanket = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), snowM);
    blanket.scale.set(w * 0.62, h * 0.55, d * 0.62);
    blanket.position.set(0, h * 0.62, -d * 0.12);
    g.add(blanket);
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), snowM);
    mound.scale.set(w * 0.75, h * 0.7, d * 0.55);
    mound.position.set(0, 0, -d * 0.45);
    g.add(mound);
    // arched glass front(s), warm inside
    const n = big ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const ww = big ? w / 4.2 : w * 0.55;
      const winM = new THREE.Mesh(new THREE.ShapeGeometry(archShape(ww, h * 0.32, 0.25), 20), glowM);
      winM.position.set(big ? (i - 1) * (w / 3.1) : 0, 0, d / 2 + 0.02);
      g.add(winM);
      const frame = new THREE.Mesh(new THREE.ShapeGeometry(archShape(ww + 0.25, h * 0.32, 0.12), 20), mat(0x1f2937));
      frame.position.set(winM.position.x, 0, d / 2 + 0.01);
      g.add(frame);
    }
    const light = new THREE.PointLight(0xffb347, big ? 14 : 5, big ? 14 : 7);
    light.position.set(0, h * 0.45, d / 2 + 1);
    g.add(light);
    // the yellow stove flue from the photo
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 10), mat(0xeab308));
    flue.position.set(w * 0.25, h + 0.25, 0);
    g.add(flue);
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    root.add(g);
    return g;
  }

  const zc = (zMin + zMax) / 2;
  // the main lodge at the end of the path, facing the arriving guests
  const lodgeX = xEnd + 3;
  const lodge = pod(11, 5.2, 8, lodgeX, zc, -Math.PI / 2, true);
  const sign = textPlane("KAAMOS LODGE", 7, 1.1, { color: "#e5f7ff", font: "bold 110px system-ui" });
  sign.position.set(0, 5.7, 4.1);
  lodge.add(sign);
  const sub = textPlane("NS27 Arctic Express · finals tonight", 7, 0.5, { color: "#a7f3d0", font: "600 54px system-ui" });
  sub.position.set(0, 5.0, 4.12);
  lodge.add(sub);
  const door = box(1.2, 2.2, 0.15, woodM);
  door.position.set(0, 1.1, 4.06);
  lodge.add(door);
  things.push({ name: "Kaamos Lodge", role: "Aavasaksa · NS27 finals venue", kind: "thing", info: "Kaamos Lodge: rounded cabins built into the hill, each with its own sauna. Tonight's pitches happen in here. Got your report from the mailbox? Then you're ready.", mesh: door });
  // cabin pods scattered on both sides of the path
  // all on the far side of the path (facing the camera), so nothing blocks the view
  const pods = [
    [4.2, 3, 4, xStart + 12, zc - 7.5, 0.15], [4.4, 3.1, 4.2, xStart + 19, zc - 12, -0.05],
    [4.2, 3, 4, xStart + 25, zc - 7.8, -0.1], [4.4, 3.1, 4.2, xStart + 31, zc - 12.5, 0.2],
    [4.2, 3, 4, xStart + 37, zc - 7.4, 0.25], [4.2, 3, 4, xEnd - 3, zc - 11, 0.1],
  ];
  for (const p of pods) pod(...p);

  // tall pines (long bare trunks, crowns high up), snow on the branches
  const trunkM = mat(0xa0522d);
  const needleM = mat(0x1f3d2b);
  for (let k = 0; k < 46; k++) {
    let x, z;
    do {
      x = xStart + 6 + Math.random() * (xEnd - xStart + 8);
      z = zc - 18 + Math.random() * 14.5; // behind the path only
    } while (Math.abs(z - zc) < 3.2 || pods.some((p) => Math.hypot(p[3] - x, p[4] - z) < 3.6) || Math.hypot(lodgeX - x, zc - z) < 7);
    const t = new THREE.Group();
    const hgt = 7 + Math.random() * 5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, hgt, 7), trunkM);
    trunk.position.y = hgt / 2;
    t.add(trunk);
    for (let i = 0; i < 3; i++) {
      const cr = new THREE.Mesh(new THREE.ConeGeometry(1.1 - i * 0.25, 1.6, 8), needleM);
      cr.position.y = hgt - 1.6 + i * 0.9;
      const sn = new THREE.Mesh(new THREE.ConeGeometry(0.75 - i * 0.2, 0.5, 8), snowM);
      sn.position.y = hgt - 1.2 + i * 0.9;
      t.add(cr, sn);
    }
    t.position.set(x, 0, z);
    t.castShadow = true;
    root.add(t);
  }

  root.visible = false;
  return {
    root,
    things,
    walk: [{ x0: xStart - 1, x1: xEnd + 0.5, z0: zMin, z1: zMax }],
    blockers: pods.map((p) => ({ x: p[3], z: p[4], r: 2.4 })),
    mailboxAt: (k, n) => new THREE.Vector3(xStart + 3 + k * ((xEnd - xStart - 14) / (n - 1)), 0, zc + 2.2),
  };
}
