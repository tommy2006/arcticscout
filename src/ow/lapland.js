// Rovaniemi after you arrive, in the polar night: Joulupukin Pajakylä (Santa Claus Village) on the
// Arctic Circle, south of the Kaamos Lodge path.
//   North row:   Santa Claus Office (tower + clock), the village gate, Santa's Main Post Office
//   The square:  the Arctic Circle line under its arch, the city signpost, a campfire, a lit spruce
//   West:        reindeer farm + sleigh ride, a Sámi kota (roast a makkara), lasso (suopunki) practice,
//                a lean-to (laavu) for the aurora
//   Elf street:  gingerbread shop, elf workshop (wrapping game), ice bar, smoke sauna + avanto (ice hole)
//   East:        husky kennel + race, snowmobile shed + snow kickers
//   The river:   frozen Ounasjoki with ice fishing; across it glass igloos (shooting stars) and an ice
//                sculpture garden
//   Everywhere:  an Arctic Passport with 8 stamps, 8 hidden tonttu, Santa's lost mitten
// +z is south (toward the camera), +x is east. Tall things stand north of where you walk, and the
// buildings fade out when you walk behind them so they never hide you.

import { place, HOLIDAY } from "./models.js";

export function buildLapland(c) {
  const { THREE, H, state } = c;
  const world = c.world;
  const ST = "rovaniemi";
  const root = H.lodge.root;
  const b = c.batcher(root);
  const preChildren = new Set(root.children);
  const V3 = THREE.Vector3;
  const M = {
    snow: c.mat(0xeef4fb, { roughness: 1 }),
    snow2: c.mat(0xdbe6f2, { roughness: 1 }),
    path: c.mat(0xc9d5e4, { roughness: 1 }),
    ice: new THREE.MeshStandardMaterial({ color: 0x9cc6e8, roughness: 0.15, metalness: 0.1 }),
    log: c.mat(0x7a4a26, { roughness: 0.9 }),
    logDark: c.mat(0x4a2c14, { roughness: 0.9 }),
    logLine: c.mat(0x3a2210, { roughness: 0.9 }),
    red: c.mat(0xa3121f),
    falu: c.mat(0x8b1e1e, { roughness: 0.9 }),
    roof: c.mat(0x2b2f36),
    dark: c.mat(0x1f2937),
    white: c.mat(0xf8fafc),
    yellow: c.mat(0xfacc15),
    pine: c.mat(0x1f3d2b),
    spruce: c.mat(0x24452f),
    birch: c.mat(0xe8e4dc),
    trunk: c.mat(0x6b4226),
    lamp: c.glowMat(0xffc46b, 1.8),
    win: c.glowMat(0xffd28a, 1.15),
    blueLine: c.glowMat(0x3da9ff, 2.6),
    fire: c.glowMat(0xff7a1a, 3),
    iceGlow: c.glowMat(0x7cc8ff, 1.4),
    iceArt: new THREE.MeshStandardMaterial({ color: 0xa8dcff, emissive: 0x2a6fb0, emissiveIntensity: 0.9, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.85 }),
  };
  const fairy = [c.glowMat(0xfff1c2, 2.2), c.glowMat(0xff4d4d, 2.2), c.glowMat(0x4dff88, 2), c.glowMat(0x4db8ff, 2.2)];

  // ---------- area & ground ----------
  const LAP = { x0: -30, x1: 125, z0: 16, z1: 96 };
  c.walk(ST, LAP);
  c.clear(ST, { x0: -70, x1: 160, z0: 14, z1: 130 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(175, 2.1, 100), M.snow);
  slab.position.set(47.5, -1.15, 65.5);
  slab.receiveShadow = true;
  root.add(slab);
  const zones = []; // keep trees out of these
  const zone = (x0, x1, z0, z1) => zones.push({ x0, x1, z0, z1 });
  const blockBoth = (r, pad = 0.6) => {
    c.block(ST, r);
    c.driveBlock(ST, r.r ? { ...r, r: r.r + pad } : { x0: r.x0 - pad, x1: r.x1 + pad, z0: r.z0 - pad, z1: r.z1 + pad });
  };
  const thing = (name, role, mesh, info) => world.things.push({ name, role, kind: "thing", station: ST, mesh, info });
  // merge a creature's static parts into one mesh per material (legs stay separate to animate)
  function mergeParts(g, keep = []) {
    const mb = c.batcher(g);
    for (const o of [...g.children]) {
      if (!o.isMesh || keep.includes(o)) continue;
      o.updateMatrix();
      mb.geo(o.geometry.clone().applyMatrix4(o.matrix), o.material);
      g.remove(o);
    }
    mb.flush(false);
    return g;
  }
  const anchorAt = (x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); root.add(o); return o; };
  const sphereGeo = (r, x, y, z, seg = 8) => new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)).translate(x, y, z);
  const lantern = (x, z, h = 2.4) => { b.cyl(0.06, 0.08, h, x, h / 2, z, M.dark, 6); b.box(0.32, 0.4, 0.32, x, h + 0.1, z, M.lamp); b.box(0.42, 0.06, 0.42, x, h + 0.33, z, M.snow); };
  const iceLantern = (x, z) => { b.cyl(0.16, 0.2, 0.32, x, 0.16, z, M.iceGlow, 8); b.geo(sphereGeo(0.07, x, 0.36, z, 6), M.lamp); };
  const pathStrip = (x0, x1, z0, z1) => { b.box(x1 - x0, 0.03, z1 - z0, (x0 + x1) / 2, 0.02, (z0 + z1) / 2, M.path); zone(x0 - 1, x1 + 1, z0 - 1, z1 + 1); };
  // a string of fairy lights hanging between two points
  function lightString(a, bb, n = 18, sag = 0.4) {
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      b.geo(sphereGeo(0.06, a[0] + (bb[0] - a[0]) * u, a[1] + (bb[1] - a[1]) * u - Math.sin(u * Math.PI) * sag, a[2] + (bb[2] - a[2]) * u, 6), fairy[i % fairy.length]);
    }
  }

  // ---------- buildings that fade when you walk behind them ----------
  const faders = [];
  // src/occlusion.js now fades whatever stands between the camera and the player, so this is off
  const FADE = false;
  function fader(group, r) {
    if (!FADE) return;
    const mats = [];
    group.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); mats.push({ m: o.material, base: o.material.opacity, tr: o.material.transparent }); } });
    faders.push({ r, mats, k: 1, on: false });
  }
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    const p = world.player.position;
    for (const f of faders) {
      const behind = world.player.visible && p.x > f.r.x0 - 2.5 && p.x < f.r.x1 + 2.5 && p.z < f.r.z1 - 0.2 && p.z > f.r.z0 - 9;
      const target = behind ? 0.22 : 1;
      if (Math.abs(f.k - target) < 0.001) continue;
      f.k += (target - f.k) * Math.min(1, dt * 6);
      if (Math.abs(f.k - target) < 0.01) f.k = target;
      const fading = f.k < 0.999;
      for (const e of f.mats) {
        if (fading !== f.on) { e.m.transparent = fading || e.tr; e.m.depthWrite = !fading; e.m.needsUpdate = true; }
        e.m.opacity = e.base * f.k;
      }
      f.on = fading;
    }
  });

  // a log house with a snowy gable roof (ridge along x), warm windows and a door on the south face
  function logHouse({ x0, x1, z0, z1, wallH = 3.4, roofH = 2.2, wall = M.log, line = M.logLine, roof = M.roof, windows = [], door = null, trim = null, lights = true, sign = null }) {
    const g = new THREE.Group();
    root.add(g);
    const hb = c.batcher(g);
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    hb.box(w, wallH, d, cx, wallH / 2, cz, wall);
    // log courses on the front and the sides
    for (let y = 0.25; y < wallH; y += 0.34) {
      hb.geo(new THREE.CylinderGeometry(0.1, 0.1, w + 0.3, 6).rotateZ(Math.PI / 2).translate(cx, y, z1 + 0.02), line);
      for (const sx of [x0, x1]) hb.geo(new THREE.CylinderGeometry(0.1, 0.1, d + 0.3, 6).rotateX(Math.PI / 2).translate(sx + (sx === x0 ? -0.02 : 0.02), y, cz), line);
    }
    // gable (a solid prism under the roof)
    const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, roofH)]);
    hb.geo(new THREE.ExtrudeGeometry(tri, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(cx, wallH, cz), wall);
    // roof slabs with a thick snow layer
    const ov = 0.6, a = Math.atan2(roofH, d / 2), run = d / 2 + ov, s = run / Math.cos(a);
    for (const sgn of [1, -1]) {
      const zc = cz + (sgn * run) / 2, yc = wallH + roofH - (run / 2) * Math.tan(a);
      hb.geo(new THREE.BoxGeometry(w + 0.9, 0.16, s).rotateX(sgn * a).translate(cx, yc + 0.08, zc), roof);
      hb.geo(new THREE.BoxGeometry(w + 0.8, 0.26, s * 0.96).rotateX(sgn * a).translate(cx, yc + 0.28, zc), M.snow);
    }
    // icicles along the front eave
    for (let x = x0 - 0.3; x <= x1 + 0.3; x += 0.55) hb.geo(new THREE.ConeGeometry(0.05, 0.25 + ((x * 7.3) % 1) * 0.3, 5).rotateX(Math.PI).translate(x, wallH + roofH - (run) * Math.tan(a) - 0.1, z1 + ov - 0.05), M.iceGlow);
    // windows: glowing panes in dark frames, snow on the sills
    for (const [wx, wy, ww = 1.2, wh = 1.2] of windows) {
      hb.box(ww + 0.22, wh + 0.22, 0.08, wx, wy, z1 + 0.06, M.dark);
      hb.box(ww, wh, 0.06, wx, wy, z1 + 0.11, M.win);
      hb.box(0.06, wh, 0.04, wx, wy, z1 + 0.15, M.dark);
      hb.box(ww, 0.06, 0.04, wx, wy, z1 + 0.15, M.dark);
      hb.box(ww + 0.35, 0.1, 0.3, wx, wy - wh / 2 - 0.12, z1 + 0.18, M.snow);
    }
    if (door) {
      const [dx, dw = 1.4, dh = 2.3] = door;
      hb.box(dw + 0.3, dh + 0.2, 0.1, dx, (dh + 0.2) / 2, z1 + 0.06, trim || M.dark);
      hb.box(dw, dh, 0.1, dx, dh / 2, z1 + 0.1, M.logDark);
      hb.box(dw * 0.5, 0.45, 0.04, dx, dh * 0.72, z1 + 0.17, M.win);
      if (!sign) hb.box(0.3, 0.3, 0.3, dx, dh + 0.45, z1 + 0.25, M.lamp);
      hb.box(dw + 1.6, 0.12, 1.4, dx, 0.06, z1 + 0.8, M.logDark); // a step
    }
    if (trim) {
      hb.box(w + 0.1, 0.16, 0.08, cx, wallH - 0.05, z1 + 0.14, trim);
      hb.box(w + 0.1, 0.16, 0.08, cx, 0.12, z1 + 0.14, trim);
    }
    if (lights) lightString([x0 - 0.3, wallH + 0.1, z1 + 0.7], [x1 + 0.3, wallH + 0.1, z1 + 0.7], Math.round(w * 1.6), 0.18);
    // the name board hangs just under the eave, where the roof can't hide it from the camera
    if (sign) {
      const [text, sw, sh, opts, sx = cx] = sign;
      const eave = wallH - ov * Math.tan(a);
      const m = c.textSign(text, sw, sh, opts);
      m.position.set(sx, eave - 0.4 - sh / 2, z1 + 0.24);
      g.add(m);
      hb.box(sw + 0.16, sh + 0.16, 0.06, sx, eave - 0.4 - sh / 2, z1 + 0.19, M.logDark);
    }
    hb.flush(false);
    blockBoth({ x0, x1, z0, z1 });
    zone(x0 - 2, x1 + 2, z0 - 2, z1 + 3);
    return { g, hb };
  }

  // ---------- frozen river (Ounasjoki) ----------
  const river = new THREE.Mesh(new THREE.BoxGeometry(175, 0.06, 13), M.ice);
  river.position.set(47.5, 0.01, 72.5);
  river.receiveShadow = true;
  root.add(river);
  for (let k = 0; k < 40; k++) {
    const g = new THREE.SphereGeometry(0.7 + Math.random() * 0.6, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(2.0, 0.28, 0.9);
    g.translate(-32 + k * 4.4 + Math.random() * 1.5, 0, k % 2 ? 65.6 : 79.4);
    b.geo(g, M.snow);
  }
  // wind-swept streaks on the ice
  for (let k = 0; k < 26; k++) b.box(3 + Math.random() * 6, 0.005, 0.25 + Math.random() * 0.4, -28 + Math.random() * 150, 0.045, 67.5 + Math.random() * 10, M.snow2, (Math.random() - 0.5) * 0.3);
  zone(-40, 140, 63, 81);
  c.mapShape(ST, { x0: -30, x1: 125, z0: 66, z1: 79, color: "#7fb3e0", label: "OUNASJOKI (frozen)", labelColor: "#0b1730" });

  // ---------- Napapiiri square & the Arctic Circle line ----------
  b.box(50, 0.03, 26, 63, 0.015, 35, c.mat(0xd5dfeb, { roughness: 1 }));
  zone(36, 92, 18, 49);
  c.mapShape(ST, { x0: 38, x1: 88, z0: 22, z1: 48, color: "#c7d6e8", label: "", labelColor: "#0b1730" });
  const LINE_Z = 34;
  b.box(54, 0.04, 0.35, 63, 0.04, LINE_Z, M.blueLine);
  for (let x = 37; x <= 89; x += 4) {
    if (Math.abs(x - 63) < 4) continue;
    b.cyl(0.06, 0.08, 1.3, x, 0.65, LINE_Z + 0.5, M.dark, 8);
    b.box(0.3, 0.38, 0.3, x, 1.45, LINE_Z + 0.5, M.lamp);
  }
  // the arch over the line, with lights along the beam
  for (const dx of [-3.2, 3.2]) { b.box(0.45, 4.6, 0.45, 63 + dx, 2.3, LINE_Z, M.log); b.box(0.6, 0.3, 0.6, 63 + dx, 4.75, LINE_Z, M.snow); }
  b.box(7.4, 0.5, 0.5, 63, 4.6, LINE_Z, M.log);
  b.box(7.5, 0.18, 0.6, 63, 4.94, LINE_Z, M.snow);
  lightString([59.6, 4.3, LINE_Z + 0.3], [66.4, 4.3, LINE_Z + 0.3], 16, 0.25);
  const archSign = c.textSign("NAPAPIIRI · ARCTIC CIRCLE 66°33′07″", 6.6, 0.62, { bg: "#0b1730", fg: "#9fd8ff", font: "bold 50px system-ui" });
  archSign.position.set(63, 4.0, LINE_Z + 0.27);
  root.add(archSign);
  blockBoth({ x: 59.8, z: LINE_Z, r: 0.35 }, 0.5);
  blockBoth({ x: 66.2, z: LINE_Z, r: 0.35 }, 0.5);
  c.mapShape(ST, { x0: 37, x1: 89, z0: LINE_Z - 0.6, z1: LINE_Z + 0.6, color: "#3da9ff" });
  let lastSide = null;
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    const p = world.player.position;
    if (p.x < 36 || p.x > 90) { lastSide = null; return; }
    const side = p.z < LINE_Z ? "north" : "south";
    if (lastSide && side !== lastSide) {
      c.sfx("found");
      const first = c.complete("circle", "You crossed the Arctic Circle!", 5, "Official certificate: 66°33′ N, " + new Date().toLocaleDateString());
      if (!first) c.pop("🧭", side === "north" ? "North of the Arctic Circle" : "South of the Arctic Circle", "Hop back and forth as often as you like.", 1800);
      flash();
    }
    lastSide = side;
  });
  // a camera flash, like the webcam over the real line
  const flashEl = document.createElement("div");
  flashEl.id = "ow-flash";
  document.getElementById("hud")?.appendChild(flashEl);
  function flash() {
    flashEl.classList.remove("go");
    void flashEl.offsetWidth;
    flashEl.classList.add("go");
  }

  // the signpost with distances to the world's cities
  {
    const SX = 56.5, SZ = 37.5;
    b.cyl(0.12, 0.14, 4.4, SX, 2.2, SZ, M.logDark, 8);
    b.geo(new THREE.ConeGeometry(0.22, 0.4, 8).translate(SX, 4.6, SZ), M.snow);
    const signs = [["HELSINKI 710 km", 1], ["HANOI 7 429 km", -1], ["TP. HỒ CHÍ MINH 8 497 km", -1], ["TOKYO 7 355 km", 1], ["NEW YORK 6 322 km", -1], ["LONDON 2 204 km", 1], ["NORTH POLE 2 608 km", 1], ["KORVATUNTURI 226 km", -1]];
    const cols = ["#fde68a", "#fecaca", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#ddd6fe", "#ffffff", "#fed7aa"];
    signs.forEach(([txt, side], i) => {
      const s = c.textSign(txt, 1.9, 0.3, { bg: "#7c2d12", fg: cols[i], font: "bold 72px system-ui" });
      s.material.side = THREE.DoubleSide;
      s.position.set(SX + side * 1.0, 3.95 - i * 0.42, SZ + 0.1);
      s.rotation.y = side * (0.25 + (i % 3) * 0.12);
      root.add(s);
    });
    blockBoth({ x: SX, z: SZ, r: 0.35 }, 0.4);
    thing("City signpost", "Kilometrit maailmalle", anchorAt(SX, 0, SZ + 0.6),
      "From the Arctic Circle: Helsinki 710 km · Hanoi 7 429 km · Hồ Chí Minh City 8 497 km · Tokyo 7 355 km · New York 6 322 km · London 2 204 km · the North Pole 2 608 km · Korvatunturi, Santa's secret home fell, 226 km.");
  }

  // a lit spruce on the square
  {
    const TX = 86, TZ = 42.5;
    b.cyl(0.18, 0.25, 1.2, TX, 0.6, TZ, M.trunk, 8);
    for (let i = 0; i < 4; i++) {
      b.geo(new THREE.ConeGeometry(2.1 - i * 0.45, 2.0, 10).translate(TX, 1.6 + i * 1.25, TZ), M.spruce);
      b.geo(new THREE.ConeGeometry(1.5 - i * 0.35, 0.7, 10).translate(TX, 2.4 + i * 1.25, TZ), M.snow);
    }
    for (let k = 0; k < 70; k++) {
      const u = k / 70, h = 1.0 + u * 5.2, r = (1 - u) * 2.0 + 0.15, a = k * 2.4;
      b.geo(sphereGeo(0.08, TX + Math.cos(a) * r, h, TZ + Math.sin(a) * r, 6), fairy[k % 4]);
    }
    b.geo(new THREE.OctahedronGeometry(0.35).translate(TX, 6.6, TZ), c.glowMat(0xffd25e, 3));
    blockBoth({ x: TX, z: TZ, r: 1.6 });
  }

  // ---------- north row: the village gate, Santa Claus Office, Santa's Main Post Office ----------
  {
    for (const gx of [57.2, 64.8]) {
      b.box(0.5, 5, 0.5, gx, 2.5, 20.5, M.logDark);
      b.geo(new THREE.ConeGeometry(0.42, 0.8, 4).rotateY(Math.PI / 4).translate(gx, 5.4, 20.5), M.red);
      blockBoth({ x: gx, z: 20.5, r: 0.4 }, 0.4);
    }
    b.box(8.2, 0.55, 0.55, 61, 4.5, 20.5, M.logDark);
    b.box(8.3, 0.18, 0.65, 61, 4.85, 20.5, M.snow);
    lightString([57.3, 4.15, 20.85], [64.7, 4.15, 20.85], 18, 0.3);
    const gs = c.textSign("JOULUPUKIN PAJAKYLÄ · SANTA CLAUS VILLAGE", 7.2, 0.5, { bg: "#7f1d1d", fg: "#fff3c4", font: "bold 42px system-ui" });
    gs.position.set(61, 3.85, 20.82);
    root.add(gs);
    pathStrip(58, 64, 16.5, 22);
  }
  // Santa Claus Office: a dark log hall with a clock tower
  const SCO = { x0: 40, x1: 55, z0: 23.5, z1: 30.5 };
  {
    const { g, hb } = logHouse({ ...SCO, wallH: 4.2, roofH: 2.6, wall: M.logDark, line: c.mat(0x2b170a), trim: M.red,
      windows: [[41.8, 1.7], [44.0, 1.7], [51.0, 1.7], [53.2, 1.7]], door: [47.5, 1.8, 2.4],
      sign: ["SANTA CLAUS OFFICE · JOULUPUKIN KAMMARI", 6.2, 0.55, { bg: "#0b1730", fg: "#ffd25e", font: "bold 44px system-ui" }] });
    // the tower
    const TX = 47.5, TZ = 26;
    hb.box(3, 4.5, 3, TX, 5.9, TZ, M.logDark);
    hb.geo(new THREE.ConeGeometry(2.4, 3.6, 4).rotateY(Math.PI / 4).translate(TX, 9.9, TZ), M.roof);
    hb.geo(new THREE.ConeGeometry(1.9, 2.4, 4).rotateY(Math.PI / 4).translate(TX, 9.55, TZ), M.snow);
    hb.geo(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 20).rotateX(Math.PI / 2).translate(TX, 6.9, TZ + 1.55), c.glowMat(0xfff1c2, 1.3));
    hb.box(0.06, 0.55, 0.04, TX, 7.1, TZ + 1.62, M.dark);
    hb.box(0.4, 0.06, 0.04, TX + 0.17, 6.9, TZ + 1.62, M.dark);
    hb.geo(new THREE.OctahedronGeometry(0.4).translate(TX, 12.0, TZ), c.glowMat(0xffd25e, 3));
    hb.flush(false);
    fader(g, SCO);
    c.mapShape(ST, { ...SCO, color: "#3f2a14", label: "SANTA OFFICE", labelColor: "#ffd25e" });
    thing("Santa Claus Office", "Joulupukin kammari", anchorAt(47.5, 0, SCO.z1 + 1.1),
      "A sign on the door: “Back soon! Gone to welcome the Arctic Express guests at Kaamos Lodge. Ho ho! — J.” Santa is by the lodge path tonight. Tip: pick up stamps for your Arctic Passport all over the village.");
  }
  // Santa's Main Post Office (red, with a pyramid roof)
  const PO = { x0: 66, x1: 84, z0: 21.5, z1: 29.5 };
  {
    const g = new THREE.Group();
    root.add(g);
    const pb = c.batcher(g);
    pb.box(PO.x1 - PO.x0, 4.2, PO.z1 - PO.z0, (PO.x0 + PO.x1) / 2, 2.1, (PO.z0 + PO.z1) / 2, M.red);
    const roofG = new THREE.CylinderGeometry(0.01, 6.2, 3, 4, 1);
    roofG.rotateY(Math.PI / 4);
    roofG.scale(1.65, 1, 0.75);
    roofG.translate((PO.x0 + PO.x1) / 2, 5.7, (PO.z0 + PO.z1) / 2);
    pb.geo(roofG, M.roof);
    const snowG = new THREE.CylinderGeometry(0.01, 5.2, 2.4, 4, 1);
    snowG.rotateY(Math.PI / 4);
    snowG.scale(1.65, 1, 0.75);
    snowG.translate((PO.x0 + PO.x1) / 2, 6.25, (PO.z0 + PO.z1) / 2);
    pb.geo(snowG, M.snow);
    for (let k = 0; k < 5; k++) {
      if (k === 3) continue;
      pb.box(1.6, 1.6, 0.06, PO.x0 + 2 + k * 3.5, 2.4, PO.z1 + 0.02, M.dark);
      pb.box(1.4, 1.4, 0.05, PO.x0 + 2 + k * 3.5, 2.4, PO.z1 + 0.06, M.win);
    }
    pb.box(1.6, 2.4, 0.1, 78, 1.2, PO.z1 + 0.05, M.logDark);
    pb.box(1.0, 0.4, 0.04, 78, 1.8, PO.z1 + 0.12, M.win);
    pb.box(18.2, 0.16, 0.1, 75, 4.1, PO.z1 + 0.08, M.white);
    pb.flush(false);
    lightString([PO.x0, 4.25, PO.z1 + 0.25], [PO.x1, 4.25, PO.z1 + 0.25], 30, 0.2);
    const poSign = c.textSign("JOULUPUKIN PÄÄPOSTI · SANTA'S MAIN POST OFFICE", 12, 0.7, { bg: "#7f1d1d", fg: "#fff3c4", font: "bold 38px system-ui" });
    poSign.position.set(75, 3.55, PO.z1 + 0.07);
    g.add(poSign);
    fader(g, PO);
    const poLight = new THREE.PointLight(0xffc77a, 14, 14);
    poLight.position.set(75, 3.4, PO.z1 + 2);
    root.add(poLight);
    blockBoth(PO, 0.8);
    zone(PO.x0 - 1, PO.x1 + 1, PO.z0 - 1, PO.z1 + 3);
    c.mapShape(ST, { ...PO, color: "#a3121f", label: "POST OFFICE", labelColor: "#fff" });
    // a red postbox
    b.box(0.6, 1.1, 0.5, 70, 0.55, PO.z1 + 0.6, c.mat(0xdc2626));
    b.box(0.7, 0.12, 0.6, 70, 1.16, PO.z1 + 0.6, M.snow);
    blockBoth({ x: 70, z: PO.z1 + 0.6, r: 0.45 }, 0.3);
  }
  c.activity({
    name: "Santa's post office", role: "Write your Christmas wish", station: ST, verb: "Post a wish at", icon: "✉️", id: "post",
    desc: "Write a wish and post it with Santa's own stamp", x: 78, z: PO.z1 + 1.0, parent: root,
    use() {
      c.askText("✉️ Dear Joulupukki…", "Write your wish. The elves stamp it with Santa's special Arctic Circle postmark.", "I wish for…", (wish) => {
        if (!wish) return;
        state.wish = wish;
        c.save();
        c.sfx("bell");
        c.complete("post", "Wish posted", 3, `“${wish.slice(0, 60)}${wish.length > 60 ? "…" : ""}”, stamped at the Arctic Circle`);
      });
    },
  });

  // ---------- campfires (warm you) ----------
  const fires = [];
  function campfire(x, z, { benches = true, ring = true, light = true } = {}) {
    if (ring) b.cyl(1.1, 1.2, 0.25, x, 0.12, z, c.mat(0x57534e), 14);
    for (let k = 0; k < 5; k++) {
      const g = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6);
      g.rotateZ(Math.PI / 2);
      g.rotateY((k / 5) * Math.PI);
      g.translate(x, 0.32, z);
      b.geo(g, M.logDark);
    }
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 8), M.fire);
    flame.position.set(x, 0.85, z);
    root.add(flame);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.8, 8), c.glowMat(0xffe08a, 3));
    inner.position.set(x, 0.75, z);
    root.add(inner);
    let pl = null;
    if (light) {
      pl = new THREE.PointLight(0xff8a3d, 10, 11);
      pl.position.set(x, 1.4, z);
      root.add(pl);
    }
    if (benches) for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      b.box(1.8, 0.35, 0.45, x + Math.cos(a) * 2.4, 0.3, z + Math.sin(a) * 2.4, M.log, -a + Math.PI / 2);
      b.box(1.7, 0.08, 0.5, x + Math.cos(a) * 2.4, 0.5, z + Math.sin(a) * 2.4, c.mat(0xd6d3d1), -a + Math.PI / 2); // reindeer skins
    }
    c.block(ST, { x, z, r: 1.3 });
    c.driveBlock(ST, { x, z, r: 3 });
    fires.push({ x, z, flame, inner, light: pl });
  }
  campfire(47, 41);
  c.setNearFire(() => {
    const p = world.player.position;
    return fires.some((f) => Math.hypot(p.x - f.x, p.z - f.z) < 4.2) || sauna.inside;
  });
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    for (const f of fires) {
      f.flame.scale.set(1 + Math.sin(t * 9 + f.x) * 0.1, 1 + Math.sin(t * 13 + f.z) * 0.18, 1);
      f.inner.scale.y = 1 + Math.sin(t * 17 + f.x) * 0.2;
      if (f.light) f.light.intensity = 9 + Math.sin(t * 17 + f.x) * 2;
    }
  });

  // ---------- smoke from chimneys and the kota ----------
  const smokes = [];
  function smoke(x, y, z, n = 7) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial({ color: 0x9aa7b8, transparent: true, opacity: 0.3, depthWrite: false }));
      root.add(m);
      smokes.push({ m, x, y, z, u: i / n });
    }
  }
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    for (const s of smokes) {
      s.u = (s.u + dt * 0.14) % 1;
      s.m.position.set(s.x + Math.sin(s.u * 5 + s.x) * 0.4 + s.u * 1.5, s.y + s.u * 5, s.z - s.u * 0.6);
      s.m.scale.setScalar(0.6 + s.u * 2.2);
      s.m.material.opacity = 0.32 * (1 - s.u) * Math.min(1, s.u * 6);
    }
  });

  // ---------- Sámi details ----------
  const SAMI = [0x1d4ed8, 0xdc2626, 0xfacc15, 0x16a34a];
  function sami(p, coat = 0x1d4ed8) {
    // gákti trims: coloured bands at the hem, the belt and the shoulders, and a four winds hat
    const band = (r, y, col, h = 0.07) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), c.mat(col)); m.position.y = y; p.add(m); };
    band(0.255, 0.52, 0xdc2626, 0.09); band(0.257, 0.6, 0xfacc15, 0.05); band(0.252, 0.9, 0xdc2626, 0.06); band(0.24, 1.18, 0xfacc15, 0.05);
    const hat = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.16, 12), c.mat(coat));
    hat.add(cap);
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.06, 12), c.mat(0xdc2626));
    capBand.position.y = -0.05;
    hat.add(capBand);
    for (let k = 0; k < 4; k++) {
      const horn = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.26), c.mat(k % 2 ? 0x1d4ed8 : 0xdc2626));
      horn.position.set(Math.cos((k * Math.PI) / 2) * 0.14, 0.13, Math.sin((k * Math.PI) / 2) * 0.14);
      horn.rotation.y = (-k * Math.PI) / 2;
      horn.rotation.x = 0.3;
      hat.add(horn);
    }
    hat.position.y = 1.7;
    p.add(hat);
    return p;
  }

  // ---------- reindeer farm and the sleigh ride ----------
  const PAD = { x0: -26, x1: 18, z0: 22, z1: 48 };
  const postG = [];
  const fenceAt = (x, z) => postG.push([x, z]);
  for (let x = PAD.x0; x <= PAD.x1; x += 2.2) { fenceAt(x, PAD.z0); fenceAt(x, PAD.z1); }
  for (let z = PAD.z0; z <= PAD.z1; z += 2.2) { fenceAt(PAD.x0, z); if (Math.abs(z - 35) > 1.5) fenceAt(PAD.x1, z); }
  for (const [x, z] of postG) { b.cyl(0.07, 0.09, 1.2, x, 0.6, z, M.log, 6); b.geo(new THREE.ConeGeometry(0.11, 0.12, 6).translate(x, 1.26, z), M.snow); }
  for (const y of [0.45, 0.95]) {
    b.box(PAD.x1 - PAD.x0, 0.07, 0.07, (PAD.x0 + PAD.x1) / 2, y, PAD.z0, M.log);
    b.box(PAD.x1 - PAD.x0, 0.07, 0.07, (PAD.x0 + PAD.x1) / 2, y, PAD.z1, M.log);
    b.box(0.07, 0.07, PAD.z1 - PAD.z0, PAD.x0, y, (PAD.z0 + PAD.z1) / 2, M.log);
    b.box(0.07, 0.07, 35 - 1.5 - PAD.z0, PAD.x1, y, (PAD.z0 + 33.5) / 2, M.log);
    b.box(0.07, 0.07, PAD.z1 - 36.5, PAD.x1, y, (36.5 + PAD.z1) / 2, M.log);
  }
  // hay feeders and a lichen (jäkälä) trough for the herd
  for (const [x, z] of [[-14, 30], [4, 40]]) {
    b.box(2.2, 0.5, 0.8, x, 0.6, z, M.log);
    b.box(2.0, 0.25, 0.6, x, 0.9, z, c.mat(0xc8b26a));
    for (const dx of [-1, 1]) b.box(0.12, 0.6, 0.12, x + dx, 0.3, z, M.logDark);
    blockBoth({ x, z, r: 1.1 }, 0.3);
  }
  for (const r of [
    { x0: PAD.x0 - 0.3, x1: PAD.x1 + 0.3, z0: PAD.z0 - 0.3, z1: PAD.z0 + 0.3 }, { x0: PAD.x0 - 0.3, x1: PAD.x1 + 0.3, z0: PAD.z1 - 0.3, z1: PAD.z1 + 0.3 },
    { x0: PAD.x0 - 0.3, x1: PAD.x0 + 0.3, z0: PAD.z0, z1: PAD.z1 }, { x0: PAD.x1 - 0.3, x1: PAD.x1 + 0.3, z0: PAD.z0, z1: PAD.z1 },
  ]) { c.block(ST, r); c.driveBlock(ST, r); }
  zone(PAD.x0 - 3, PAD.x1 + 6, PAD.z0 - 4, PAD.z1 + 3);
  c.mapShape(ST, { ...PAD, color: "#b9a27e", label: "REINDEER FARM", labelColor: "#1f1305" });
  const farmSign = c.textSign("POROTILA · REINDEER FARM", 4.2, 0.5, { bg: "#3f2a14", fg: "#fde68a", font: "bold 60px system-ui" });
  farmSign.position.set(19.5, 1.9, 33.2);
  farmSign.rotation.y = Math.PI / 2;
  root.add(farmSign);
  b.box(0.12, 2.2, 0.12, 19.45, 1.1, 31.2, M.logDark);
  b.box(0.12, 2.2, 0.12, 19.45, 1.1, 35.2, M.logDark);
  const RD = { fur: c.mat(0x6b4226), light: c.mat(0xd9c3a5), antler: c.mat(0xc9b28a) };
  function reindeerMesh(rudolph = false, collar = false) {
    const g = new THREE.Group();
    const { fur, light } = RD;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.75, 4, 10), fur);
    body.rotation.z = Math.PI / 2;
    body.position.y = 1.0;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.55, 8), fur);
    neck.position.set(0.55, 1.35, 0);
    neck.rotation.z = -0.6;
    const mane = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.35, 8), light);
    mane.position.set(0.5, 1.28, 0);
    mane.rotation.z = -0.6;
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 4, 8), fur);
    head.position.set(0.78, 1.62, 0);
    head.rotation.z = Math.PI / 2 + 0.3;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(rudolph ? 0.07 : 0.05, 8, 6), rudolph ? c.glowMat(0xff2020, 3.5) : c.mat(0x111111));
    nose.position.set(1.0, 1.57, 0);
    g.add(body, neck, mane, head, nose);
    const antler = RD.antler;
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.45, 5), antler);
      a.position.set(0.7, 1.92, s * 0.12);
      a.rotation.set(s * 0.45, 0, 0.3);
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.22, 5), antler);
      br.position.set(0.8, 2.0, s * 0.22);
      br.rotation.set(s * 0.9, 0, -0.5);
      const br2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.18, 5), antler);
      br2.position.set(0.6, 2.12, s * 0.2);
      br2.rotation.set(s * 0.3, 0, 0.9);
      g.add(a, br, br2);
    }
    if (collar) {
      // a Sámi harness collar: woven bands in blue, red and yellow, and a brass bell
      SAMI.slice(0, 3).forEach((col, i) => {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), c.mat(col));
        band.position.set(0.42 + i * 0.07, 1.24 + i * 0.05, 0);
        band.rotation.set(0, Math.PI / 2, 0.95);
        g.add(band);
      });
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), c.mat(0xd4a017, { metalness: 0.8, roughness: 0.3 }));
      bell.position.set(0.5, 1.05, 0);
      g.add(bell);
    }
    const legs = [];
    for (const [x, z] of [[0.35, 0.15], [0.35, -0.15], [-0.35, 0.15], [-0.35, -0.15]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.8, 6), fur);
      l.geometry.translate(0, -0.4, 0);
      l.position.set(x, 0.85, z);
      g.add(l);
      legs.push(l);
    }
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), light);
    tail.position.set(-0.7, 1.1, 0);
    g.add(tail);
    g.userData.legs = legs;
    return mergeParts(g, legs);
  }
  const herd = [];
  for (let k = 0; k < 9; k++) {
    const r = reindeerMesh(k === 0, k % 3 === 1);
    r.position.set(PAD.x0 + 3 + Math.random() * (PAD.x1 - PAD.x0 - 6), 0, PAD.z0 + 3 + Math.random() * (PAD.z1 - PAD.z0 - 6));
    r.rotation.y = Math.random() * 6;
    if (k % 4 === 2) r.scale.setScalar(0.7); // a calf
    root.add(r);
    herd.push({ r, target: null, wait: Math.random() * 4 });
  }
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    for (const h of herd) {
      if (h.wait > 0) { h.wait -= dt; h.r.userData.legs.forEach((l) => (l.rotation.z = 0)); continue; }
      if (!h.target) h.target = new V3(PAD.x0 + 3 + Math.random() * (PAD.x1 - PAD.x0 - 6), 0, PAD.z0 + 3 + Math.random() * (PAD.z1 - PAD.z0 - 6));
      const dx = h.target.x - h.r.position.x, dz = h.target.z - h.r.position.z, d = Math.hypot(dx, dz);
      if (d < 0.3) { h.target = null; h.wait = 2 + Math.random() * 6; continue; }
      h.r.position.x += (dx / d) * 0.9 * dt;
      h.r.position.z += (dz / d) * 0.9 * dt;
      h.r.rotation.y = Math.atan2(-dz, dx);
      h.r.userData.legs.forEach((l, j) => (l.rotation.z = Math.sin(t * 7 + j * 1.6) * 0.45));
    }
  });
  // sleigh ride: a reindeer pulls you around the farm, onto the frozen river and back
  const sleigh = new THREE.Group();
  const sShell = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 2), c.mat(0x7f1d1d, { roughness: 0.4 }));
  sShell.position.set(0, 0.55, -0.5);
  const sBack = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.15), c.mat(0x7f1d1d));
  sBack.position.set(0, 0.95, -1.45);
  const fleece = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 1.2), c.mat(0xe7e5e4));
  fleece.position.set(0, 0.9, -0.7);
  const sTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 2.04), c.mat(0xd4a017, { metalness: 0.7, roughness: 0.3 }));
  sTrim.position.set(0, 0.86, -0.5);
  sleigh.add(sShell, sBack, fleece, sTrim);
  for (const dx of [-0.5, 0.5]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.6), c.mat(0xc9a227, { metalness: 0.8, roughness: 0.3 })); r.position.set(dx, 0.08, -0.3); sleigh.add(r); }
  const puller = reindeerMesh(false, true);
  puller.rotation.y = -Math.PI / 2;
  puller.position.set(0, 0, 1.9);
  sleigh.add(puller);
  // harness straps in Sámi colours from the collar to the sleigh
  for (const [dx, col] of [[-0.18, 0xdc2626], [0.18, 0x1d4ed8]]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.9), c.mat(col));
    strap.position.set(dx, 0.95, 1.05);
    strap.rotation.x = -0.12;
    sleigh.add(strap);
  }
  const lanternS = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), M.lamp);
  lanternS.position.set(0.55, 1.25, 0.45);
  sleigh.add(lanternS);
  sleigh.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const SLEIGH_HOME = { pos: new V3(22.5, 0, 30), rot: 0 };
  sleigh.position.copy(SLEIGH_HOME.pos);
  root.add(sleigh);
  const herder = sami(c.person(0x1e3a8a));
  herder.position.set(24.5, 0, 28.5);
  herder.rotation.y = -0.6;
  root.add(herder);
  c.block(ST, { x: 24.5, z: 28.5, r: 0.4 });
  const sleighPath = c.railPath([[22.5, 30], [22.5, 42], [20, 54], [8, 60], [-6, 63], [-20, 67.5], [-27, 60], [-29, 46], [-29, 28], [-26, 19], [-6, 18], [12, 18.5], [21, 21], [22.5, 29]]);
  const sleighRide = {
    name: "🦌 Reindeer sleigh ride", kind: "rail", mesh: sleigh, home: SLEIGH_HOME, ...sleighPath, seat: { x: 0, z: 0 }, camLift: 2,
    speedFn: (u) => (u < 0.05 || u > 0.95 ? 2.5 : 5),
    onEnter() { c.sfx("jingle"); c.pop("🦌", "Sleigh ride", "Wrapped in reindeer fleece. Listen to the bells, look up at the aurora.", 4500); },
    update(dt) { puller.userData.legs.forEach((l, j) => (l.rotation.z = Math.sin(performance.now() / 120 + j * 1.6) * 0.5)); },
    onExit(reason) { if (reason === "arrived") c.complete("reindeer", "Reindeer sleigh ride", 4, "A 400 m sleigh ride is a classic Lapland experience. Yours went out onto the frozen river."); },
  };
  c.activity({
    name: "Reindeer sleigh", role: "Poroajelu · free", station: ST, verb: "Take a ride in the", icon: "🦌", id: "reindeer",
    desc: "A reindeer sleigh ride around the farm and out onto the river", x: 24, z: 30.5, parent: root,
    use() { sleighRide.s = 0; c.enter(sleighRide); },
  });
  pathStrip(24, 37.5, 31, 33.2);

  // ---------- Sámi kota: roast a makkara over the fire ----------
  const KO = { x: 31, z: 41, r: 2.8 };
  {
    const gap = 0.42;
    const cone = new THREE.ConeGeometry(KO.r, 4.6, 12, 1, true, gap, Math.PI * 2 - gap * 2);
    b.geo(cone.translate(KO.x, 2.3, KO.z), new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 1, side: THREE.DoubleSide }));
    // poles sticking out of the top, a snow cap, and the coloured band around the hem
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      b.geo(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 5).rotateZ(0.35).rotateY(-a).translate(KO.x + Math.cos(a) * 0.3, 4.75, KO.z + Math.sin(a) * 0.3), M.logDark);
    }
    b.geo(new THREE.ConeGeometry(1.9, 1.3, 12, 1, true, gap, Math.PI * 2 - gap * 2).translate(KO.x, 3.55, KO.z), new THREE.MeshStandardMaterial({ color: 0xeef4fb, roughness: 1, side: THREE.DoubleSide }));
    SAMI.forEach((col, i) => b.geo(new THREE.CylinderGeometry(KO.r * (0.93 - i * 0.03) + 0.02, KO.r * (0.95 - i * 0.03) + 0.02, 0.12, 12, 1, true, gap, Math.PI * 2 - gap * 2).translate(KO.x, 0.45 + i * 0.13, KO.z), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide })));
    // door flap pulled aside, reindeer skins on the benches inside
    b.box(0.9, 2.0, 0.08, KO.x + 1.25, 1.0, KO.z + 2.55, c.mat(0x7c2d12), -0.4);
    b.box(3.2, 0.3, 0.8, KO.x, 0.15, KO.z - 1.4, M.log);
    b.box(3.0, 0.08, 0.7, KO.x, 0.34, KO.z - 1.4, c.mat(0xd6d3d1));
    campfire(KO.x, KO.z, { benches: false, ring: true, light: true });
    smoke(KO.x, 5.2, KO.z);
    c.block(ST, { x: KO.x, z: KO.z, r: KO.r + 0.1 });
    c.driveBlock(ST, { x: KO.x, z: KO.z, r: KO.r + 0.8 });
    zone(KO.x - 5, KO.x + 5, KO.z - 5, KO.z + 5);
    c.mapShape(ST, { x0: KO.x - KO.r, x1: KO.x + KO.r, z0: KO.z - KO.r, z1: KO.z + KO.r, round: true, color: "#5b4636", label: "KOTA", labelColor: "#fde68a" });
    const ks = c.textSign("KOTA · MAKKARA €2", 2.4, 0.4, { bg: "#3f2a14", fg: "#fde68a", font: "bold 80px system-ui" });
    ks.position.set(KO.x - 2.1, 1.5, KO.z + 2.9);
    root.add(ks);
    b.box(0.1, 1.3, 0.1, KO.x - 2.1, 0.65, KO.z + 2.85, M.logDark);
  }
  // a sausage on a stick, held over the kota fire
  const stick = new THREE.Group();
  const stickM = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 1.8, 5), M.logDark);
  stickM.rotation.x = Math.PI / 2 - 0.35;
  const sausageMat = c.mat(0xf4a0a0, { roughness: 0.5 });
  const sausage = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.28, 4, 8), sausageMat);
  sausage.rotation.x = Math.PI / 2 - 0.35;
  sausage.position.set(0, -0.3, -0.85);
  stick.add(stickM, sausage);
  stick.position.set(KO.x, 1.1, KO.z + 2.0);
  stick.visible = false;
  root.add(stick);
  const RAW = new THREE.Color(0xf4a0a0), GOLD = new THREE.Color(0xa4532a), BURNT = new THREE.Color(0x1c1410);
  const roast = { on: false, k: 0, rate: 0.14 };
  const roastWord = (k) => (k < 0.25 ? "pale pink… cold inside" : k < 0.5 ? "warming up, starting to sizzle" : k < 0.62 ? "sizzling! almost…" : k < 0.82 ? "golden brown, crackling skin" : k < 0.95 ? "getting dark…" : "smoking!");
  c.activity({
    name: "Kota campfire", role: "Paista makkaraa · €2", station: ST, verb: "Roast a makkara at the", icon: "🌭", id: "makkara",
    desc: "Roast a sausage over the kota fire. Pull it out (E) when it's golden brown: no meter, trust your eyes", x: KO.x, z: KO.z + 3.3, parent: root,
    use() {
      if (!c.spend(2)) return;
      roast.on = true;
      roast.k = 0;
      roast.rate = 0.11 + Math.random() * 0.07;
      sausageMat.color.copy(RAW);
      stick.visible = true;
      c.setBusy("roast");
      c.sfx("pop");
    },
  });
  c.onKey((k) => {
    if (!roast.on) return false;
    if (k !== "e" && k !== "escape") return true;
    roast.on = false;
    c.setBusy(null);
    setTimeout(() => { stick.visible = false; }, 1600);
    const r = roast.k;
    if (k === "escape") { c.setPanel(null); return true; }
    if (r >= 0.62 && r <= 0.82) {
      c.sfx("found");
      c.warm(150000);
      state.items.makkara = (state.items.makkara || 0) + 1;
      c.save();
      const first = c.complete("makkara", "Perfect makkara!", 5, "Golden brown with mustard (sinappi). Warm for the next few minutes.");
      if (!first) c.pop("🌭", "Another perfect makkara", "Golden brown. The kota regulars nod in approval.", 2800);
    } else if (r < 0.62) { c.sfx("fail"); c.pop("🌭", "Too early!", "Still pink and cold inside. Leave it over the fire longer.", 3200); }
    else { c.sfx("fail"); c.pop("🔥", "Charcoal makkara", "Burnt black! Pull it out while it's golden brown.", 3200); }
    c.setPanel(null);
    return true;
  });
  c.onUpdate((dt, t, st) => {
    if (!roast.on || st !== ST) return;
    roast.k += roast.rate * dt;
    const k = roast.k;
    if (k < 0.7) sausageMat.color.lerpColors(RAW, GOLD, k / 0.7);
    else sausageMat.color.lerpColors(GOLD, BURNT, Math.min(1, (k - 0.7) / 0.45));
    sausage.rotation.z = t * 2;
    stick.position.y = 1.1 + Math.sin(t * 2) * 0.03;
    c.setPanel(`<b>🌭 Roasting a makkara</b><small>It looks ${roastWord(k)} · <kbd>E</kbd> pull it out · <kbd>Esc</kbd> give up</small>`);
    if (k > 1.35) { roast.on = false; c.setBusy(null); stick.visible = false; c.setPanel(null); c.sfx("fail"); c.pop("🔥", "It fell into the fire!", "Pull it out when it's golden brown.", 3000); }
  });

  // ---------- lasso (suopunki) practice at an antler stand ----------
  const LS = { x: -4, z: 55.5, tx: -4, tz: 50.5 };
  {
    // the antler stand: a stump with a reindeer antler set on top
    b.cyl(0.3, 0.38, 0.9, LS.tx, 0.45, LS.tz, M.log, 10);
    const ant = c.mat(0xd8c3a0);
    for (const s of [-1, 1]) {
      b.geo(new THREE.CylinderGeometry(0.04, 0.06, 1.0, 6).rotateX(s * 0.5).translate(LS.tx, 1.3, LS.tz + s * 0.25), ant);
      b.geo(new THREE.CylinderGeometry(0.03, 0.04, 0.45, 6).rotateX(s * 1.2).rotateY(0.6).translate(LS.tx + 0.12, 1.55, LS.tz + s * 0.5), ant);
      b.geo(new THREE.CylinderGeometry(0.025, 0.035, 0.4, 6).rotateX(-s * 0.3).translate(LS.tx - 0.05, 1.85, LS.tz + s * 0.45), ant);
    }
    blockBoth({ x: LS.tx, z: LS.tz, r: 0.5 }, 0.4);
    // the throwing mark and a coiled rope on a post
    b.box(2.4, 0.03, 0.15, LS.x, 0.03, LS.z - 0.4, c.glowMat(0xfacc15, 1.3));
    b.box(0.12, 1.4, 0.12, LS.x + 1.8, 0.7, LS.z, M.logDark);
    b.geo(new THREE.TorusGeometry(0.25, 0.04, 6, 16).translate(LS.x + 1.8, 1.0, LS.z + 0.08), c.mat(0xd6b98c));
    const ls = c.textSign("SUOPUNKI · LASSO", 2, 0.36, { bg: "#1e3a8a", fg: "#fde68a", font: "bold 80px system-ui" });
    ls.position.set(LS.x + 1.8, 1.65, LS.z + 0.1);
    root.add(ls);
    zone(LS.x - 4, LS.x + 4, LS.tz - 3, LS.z + 3);
    c.mapShape(ST, { x0: LS.x - 1.5, x1: LS.x + 1.5, z0: LS.tz - 1, z1: LS.z + 0.5, color: "#1e3a8a", label: "LASSO", labelColor: "#fde68a" });
  }
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 20), c.mat(0xd6b98c));
  loop.visible = false;
  root.add(loop);
  const lasso = { on: false, phase: "", t: 0, aim: 0, power: 0, throws: 0, hits: 0, fly: null };
  const meter = (v, zone, label) => `<div style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:11px;color:#cfe0ff"><span style="width:44px;text-align:right">${label}</span><div style="position:relative;flex:1;height:12px;background:#1e293b;border-radius:6px;overflow:hidden">${zone ? `<div style="position:absolute;left:${zone[0] * 100}%;width:${(zone[1] - zone[0]) * 100}%;top:0;bottom:0;background:#15803d"></div>` : ""}<div style="position:absolute;left:calc(${v * 100}% - 3px);width:6px;top:0;bottom:0;background:#ffd25e;border-radius:3px"></div></div></div>`;
  // where the loop lands for a given aim (−1…1) and power (0…1)
  const landing = (aim, power) => { const a = aim * 0.42, d = 2 + power * 6.5; return [LS.x + Math.sin(a) * d, LS.z - 0.4 - Math.cos(a) * d]; };
  // the zones that land on the antlers
  const AIM_ZONE = [0.5 - 0.06, 0.5 + 0.06], POW_ZONE = [(5 - 0.4 - 2 - 0.5) / 6.5, (5 - 0.4 - 2 + 0.5) / 6.5];
  function lassoPanel() {
    const aimV = (lasso.aim + 1) / 2;
    c.setPanel(`<b>🪢 Suopunki · throw ${Math.min(5, lasso.throws + 1)}/5 · ${lasso.hits} caught</b>${meter(aimV, AIM_ZONE, "aim")}${meter(lasso.phase === "power" ? lasso.power : 0, POW_ZONE, "power")}<small>${lasso.phase === "aim" ? "<kbd>E</kbd> lock the aim when it's in the green" : lasso.phase === "power" ? "<kbd>E</kbd> throw when the power is in the green" : "…"} · <kbd>Esc</kbd> stop</small>`);
  }
  c.activity({
    name: "Lasso practice", role: "Suopunki · reindeer herder's lasso", station: ST, verb: "Pick up the", icon: "🪢", id: "lasso",
    desc: "5 throws: lock the aim, then the power, and loop the antlers (2 catches to pass)", x: LS.x, z: LS.z + 0.4, parent: root,
    use() {
      Object.assign(lasso, { on: true, phase: "aim", t: 0, throws: 0, hits: 0, fly: null });
      world.player.position.set(LS.x, 0, LS.z);
      world.player.rotation.y = Math.PI;
      c.setBusy("lasso");
      c.pop("🪢", "Suopunki", "Herders catch reindeer with a lasso. Loop the antlers on the stump!", 3500);
    },
  });
  c.onKey((k) => {
    if (!lasso.on) return false;
    if (k === "escape") { lasso.on = false; loop.visible = false; c.setBusy(null); c.setPanel(null); return true; }
    if (k !== "e") return true;
    if (lasso.phase === "aim") { lasso.phase = "power"; lasso.t = 0; c.sfx("pop"); }
    else if (lasso.phase === "power") {
      lasso.phase = "fly";
      const [lx, lz] = landing(lasso.aim, lasso.power);
      const hit = Math.hypot(lx - LS.tx, lz - LS.tz) < 0.62;
      lasso.fly = { t: 0, from: new V3(LS.x + 0.3, 1.5, LS.z - 0.3), to: new V3(hit ? LS.tx : lx, hit ? 1.7 : 0.05, hit ? LS.tz : lz), hit };
      loop.visible = true;
      c.sfx("whoosh");
    }
    return true;
  });
  c.onUpdate((dt, t, st) => {
    if (!lasso.on || st !== ST) return;
    lasso.t += dt;
    if (lasso.phase === "aim") lasso.aim = Math.sin(lasso.t * 2.6);
    if (lasso.phase === "power") lasso.power = 1 - Math.abs(((lasso.t * 0.9) % 2) - 1);
    if (lasso.phase === "fly") {
      const f = lasso.fly;
      f.t += dt / 0.75;
      const u = Math.min(1, f.t);
      loop.position.lerpVectors(f.from, f.to, u);
      loop.position.y += Math.sin(u * Math.PI) * 2.2;
      loop.rotation.set(Math.PI / 2 - u * 0.3, 0, t * 8);
      if (u >= 1) {
        if (f.hit) { lasso.hits++; c.sfx("found"); c.pop("🦌", "Caught!", `Right over the antlers. ${lasso.hits} caught.`, 1600); loop.position.y = 1.2; loop.rotation.set(Math.PI / 2, 0, 0); }
        else { c.sfx("thud"); c.pop("🪢", "Missed", "The loop lands in the snow.", 1300); loop.rotation.set(Math.PI / 2, 0, 0); }
        lasso.throws++;
        lasso.phase = "wait";
        lasso.t = 0;
      }
    }
    if (lasso.phase === "wait" && lasso.t > 1.1) {
      loop.visible = false;
      if (lasso.throws >= 5) {
        lasso.on = false;
        c.setBusy(null);
        c.setPanel(null);
        const better = lasso.hits > (state.best.lassoN || 0);
        if (better) { state.best.lassoN = lasso.hits; state.best.lasso = `${lasso.hits}/5`; c.save(); }
        if (lasso.hits >= 2) c.complete("lasso", `Lasso: ${lasso.hits}/5 caught`, 6, better ? "New record! A herder would hire you." : `Record: ${state.best.lasso}`);
        else c.pop("🪢", `${lasso.hits}/5 caught`, "Catch at least 2 to pass. Try again!", 3500);
        return;
      }
      lasso.phase = "aim";
      lasso.t = Math.random() * 3;
    }
    if (lasso.on) lassoPanel();
  });

  // ---------- husky kennel & the checkpoint race ----------
  const KEN = { x0: 96, x1: 123, z0: 18, z1: 32 };
  zone(KEN.x0 - 2, KEN.x1 + 2, KEN.z0 - 2, KEN.z1 + 6);
  c.mapShape(ST, { ...KEN, color: "#64748b", label: "HUSKY KENNEL", labelColor: "#fff" });
  const dogs = [];
  const HM = new Map(), HW = c.mat(0xf1f5f9), HE = c.glowMat(0x7dd3fc, 1.2);
  function huskyMesh(coat = 0x6b7280) {
    const g = new THREE.Group();
    if (!HM.has(coat)) HM.set(coat, c.mat(coat));
    const grey = HM.get(coat), white = HW;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.5, 4, 8), grey);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.45;
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.4, 4, 8), white);
    belly.rotation.z = Math.PI / 2;
    belly.position.set(0, 0.38, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), grey);
    head.position.set(0.45, 0.65, 0);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 8), white);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(0.62, 0.62, 0);
    g.add(body, belly, head, snout);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 6), grey); ear.position.set(0.42, 0.82, s * 0.08); g.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), HE); eye.position.set(0.58, 0.7, s * 0.07); g.add(eye);
    }
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 6, 10, Math.PI * 1.3), white);
    tail.position.set(-0.38, 0.62, 0);
    g.add(tail);
    const legs = [];
    for (const [x, z] of [[0.25, 0.1], [0.25, -0.1], [-0.25, 0.1], [-0.25, -0.1]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.35, 5), grey);
      l.geometry.translate(0, -0.17, 0);
      l.position.set(x, 0.35, z);
      g.add(l);
      legs.push(l);
    }
    g.userData.legs = legs;
    return mergeParts(g, legs);
  }
  const coats = [0x6b7280, 0x3f3f46, 0x9ca3af, 0x78350f, 0x52525b];
  for (let k = 0; k < 8; k++) {
    const x = KEN.x0 + 2 + k * 3.2, z = KEN.z0 + 3;
    b.box(1.4, 1.0, 1.2, x, 0.5, z - 1.2, M.log);
    b.box(0.5, 0.5, 0.05, x, 0.4, z - 0.58, M.dark);
    const rg = new THREE.CylinderGeometry(0.01, 1.0, 0.6, 4, 1);
    rg.rotateY(Math.PI / 4);
    rg.translate(x, 1.3, z - 1.2);
    b.geo(rg, M.roof);
    b.geo(new THREE.CylinderGeometry(0.01, 0.85, 0.42, 4, 1).rotateY(Math.PI / 4).translate(x, 1.42, z - 1.2), M.snow);
    const d = huskyMesh(coats[k % coats.length]);
    d.position.set(x, 0, z + 0.3);
    d.rotation.y = -Math.PI / 2 + (Math.random() - 0.5);
    root.add(d);
    dogs.push(d);
  }
  const kenSign = c.textSign("HUSKYTARHA · HUSKY KENNEL", 4.5, 0.5, { bg: "#0b1730", fg: "#bfdbfe", font: "bold 60px system-ui" });
  kenSign.position.set(97, 1.9, 34.2);
  root.add(kenSign);
  for (const dx of [-2, 2]) b.box(0.12, 2.2, 0.12, 97 + dx, 1.1, 34.15, M.logDark);
  c.block(ST, { x0: KEN.x0, x1: KEN.x1, z0: KEN.z0, z1: KEN.z0 + 4.5 });
  c.driveBlock(ST, { x0: KEN.x0, x1: KEN.x1, z0: KEN.z0, z1: KEN.z0 + 5 });
  let barkCD = 0;
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    dogs.forEach((d, k) => { d.position.y = Math.max(0, Math.sin(t * 6 + k * 2)) * 0.12; });
    barkCD -= dt;
    const p = world.player.position;
    if (barkCD <= 0 && Math.hypot(p.x - 110, p.z - 24) < 12) { c.sfx("bark"); barkCD = 2 + Math.random() * 3; }
  });
  pathStrip(88.5, 100, 36, 38.5);
  // the sled and its team
  const hsled = new THREE.Group();
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 1.6), c.mat(0x854d0e));
  basket.position.set(0, 0.45, 0);
  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), M.dark);
  handlebar.position.set(0, 1.15, -0.85);
  hsled.add(basket, handlebar);
  for (const dx of [-0.32, 0.32]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.3), c.mat(0x9ca3af, { metalness: 0.7 }));
    r.position.set(dx, 0.08, -0.2);
    const up = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), M.dark);
    up.position.set(dx, 0.7, -0.85);
    hsled.add(r, up);
  }
  const gangline = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 3.6), c.mat(0xdc2626));
  gangline.position.set(0, 0.45, 2.4);
  hsled.add(gangline);
  const team = [];
  for (let k = 0; k < 6; k++) {
    const d = huskyMesh(coats[k % coats.length]);
    d.rotation.y = -Math.PI / 2;
    d.position.set(k % 2 ? 0.35 : -0.35, 0, 2.0 + Math.floor(k / 2) * 1.1);
    hsled.add(d);
    team.push(d);
  }
  hsled.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const HSLED_HOME = { pos: new V3(100, 0, 38), rot: 0 };
  hsled.position.copy(HSLED_HOME.pos);
  root.add(hsled);
  const musher = c.person(0x0f766e);
  musher.position.set(97.5, 0, 36.5);
  root.add(musher);
  c.block(ST, { x: 97.5, z: 36.5, r: 0.4 });
  // checkpoints: flag gates through the forest, over the river and past the glass igloos
  const gates = [[100, 46], [114, 58], [112, 74], [90, 88], [62, 81], [10, 86], [-12, 72], [14, 62], [50, 64], [70, 64]];
  const gateObjs = gates.map(([x, z], i) => {
    const g = new THREE.Group();
    for (const dx of [-1.8, 1.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), M.dark);
      pole.position.set(dx, 1.1, 0);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.5, 0.7), c.glowMat(i === gates.length - 1 ? 0xffd25e : 0x38bdf8, 1.5));
      flag.position.set(dx, 1.9, 0.35);
      g.add(pole, flag);
    }
    const beam = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), c.glowMat(i === gates.length - 1 ? 0xffd25e : 0x38bdf8, 2.5));
    beam.position.y = 2.7;
    g.add(beam);
    g.position.set(x, 0, z);
    g.visible = false;
    root.add(g);
    return g;
  });
  const race = { on: false, i: 0, t: 0 };
  const huskyRide = {
    name: "🐺 Husky sled", kind: "drive", mesh: hsled, home: HSLED_HOME, heading: 0, max: 13, accel: 6, turn: 2.3, drag: 0.35,
    seat: { x: 0, z: -1.25 }, sound: "bark",
    onEnter() {
      huskyRide.heading = 0;
      race.on = true;
      race.i = 0;
      race.t = 0;
      gateObjs.forEach((g, k) => (g.visible = k === 0));
      c.pop("🐺", "Hike! Hike!", "Steer the team through the 10 flag gates (glowing diamond = next). The yellow one is the finish.", 4500);
    },
    update(dt) {
      race.t += dt;
      team.forEach((d, j) => d.userData.legs.forEach((l, m) => (l.rotation.z = huskyRide.speed > 0.5 ? Math.sin(performance.now() / 70 + j + m * 1.6) * 0.7 : 0)));
      const g = gateObjs[race.i];
      if (g) g.children[g.children.length - 1].rotation.y += dt * 3;
      if (race.on && g && Math.hypot(hsled.position.x - g.position.x, hsled.position.z - g.position.z) < 2.6) {
        c.sfx("pop");
        g.visible = false;
        race.i++;
        if (race.i < gateObjs.length) gateObjs[race.i].visible = true;
        else {
          race.on = false;
          const s = race.t.toFixed(1);
          const better = race.t < parseFloat(state.best.husky || "9999");
          if (better) { state.best.husky = `${s} s`; c.save(); }
          c.complete("husky", `Husky race: ${s} s`, 8, better ? "New best time!" : `Best: ${state.best.husky}`);
          c.setPanel(`<b>🐺 Finish! ${s} s</b><small>${better ? "New best time!" : `Best ${state.best.husky}`} · <kbd>E</kbd> get off</small>`);
        }
      }
      if (race.on) {
        // a compass arrow to the next gate, relative to the camera (north is up)
        const gx = g.position.x - hsled.position.x, gz = g.position.z - hsled.position.z;
        const deg = Math.round((Math.atan2(gx, -gz) * 180) / Math.PI);
        c.setPanel(`<b>🐺 Husky race <span style="display:inline-block;transform:rotate(${deg}deg)">⬆</span></b><small>Gate ${race.i + 1}/${gateObjs.length} · ${Math.round(Math.hypot(gx, gz))} m · ${race.t.toFixed(1)} s${state.best.husky ? ` · best ${state.best.husky}` : ""} · <kbd>E</kbd> stop</small>`);
      }
    },
    onExit() { race.on = false; gateObjs.forEach((g) => (g.visible = false)); },
  };
  c.activity({
    name: "Husky sled", role: "Koiravaljakko · race", station: ST, verb: "Mush the", icon: "🐺", id: "husky",
    desc: "Steer a husky team through 10 flag gates", mesh: hsled,
    use() { c.enter(huskyRide); },
  });

  // ---------- snowmobiles and snow kickers ----------
  const shed = { x0: 84, x1: 95, z0: 44, z1: 50 };
  {
    const { g } = logHouse({ ...shed, wallH: 3.4, roofH: 1.4, windows: [[86, 1.4, 1.0, 0.8]], lights: false,
      sign: ["MOOTTORIKELKAT · SNOWMOBILES", 5, 0.45, { bg: "#0b1730", fg: "#fde68a", font: "bold 54px system-ui" }, 90.2] });
    const doorG = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.9, 0.08), M.win);
    doorG.position.set(90.5, 0.95, shed.z1 + 0.13);
    g.add(doorG);
    fader(g, shed);
    c.mapShape(ST, { ...shed, color: "#78350f", label: "SNOWMOBILES", labelColor: "#fff" });
  }
  function snowmobile(color) {
    const sm = new THREE.Group();
    const body = c.mat(color, { roughness: 0.4, metalness: 0.2 });
    const smBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 2.2), body);
    smBody.position.set(0, 0.55, 0.1);
    const smNose = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.6), body);
    smNose.position.set(0, 0.5, 1.25);
    smNose.rotation.x = 0.4;
    const smShield = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.05), new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.5 }));
    smShield.position.set(0, 0.95, 0.75);
    smShield.rotation.x = -0.4;
    const smSeat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.15, 1.0), M.dark);
    smSeat.position.set(0, 0.85, -0.4);
    const smTrack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 1.6), M.dark);
    smTrack.position.set(0, 0.2, -0.35);
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), c.glowMat(0xfff7d6, 3));
    headlight.position.set(0, 0.62, 1.55);
    sm.add(smBody, smNose, smShield, smSeat, smTrack, headlight);
    for (const dx of [-0.45, 0.45]) { const ski = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1.0), M.dark); ski.position.set(dx, 0.05, 1.3); sm.add(ski); }
    sm.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return sm;
  }
  const sm = snowmobile(0xf97316);
  const SM_HOME = { pos: new V3(89.5, 0, 53), rot: 0 };
  sm.position.copy(SM_HOME.pos);
  root.add(sm);
  // two parked ones for show
  for (const [x, col] of [[86.8, 0x2563eb], [92.2, 0xfacc15]]) {
    const p = snowmobile(col);
    p.position.set(x, 0, 52.6);
    root.add(p);
    blockBoth({ x, z: 52.8, r: 0.9 }, 0.3);
  }
  // kickers (wedge ramps)
  const ramps = [];
  for (const [x, z, ry] of [[106, 64, 0.6], [6, 67.5, 0], [118, 44, 0], [28, 73, 0.3]]) {
    const shape = new THREE.Shape([new THREE.Vector2(-1.6, 0), new THREE.Vector2(1.6, 0), new THREE.Vector2(1.6, 1.0)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelEnabled: false });
    g.translate(0, 0, -1.5);
    g.rotateY(-Math.PI / 2 + ry);
    g.translate(x, 0, z);
    b.geo(g, M.snow2);
    ramps.push({ x, z, w: 3.4, d: 3.4 });
    const flagM = c.glowMat(0xf97316, 1.6);
    for (const dx of [-1.8, 1.8]) b.box(0.08, 1.2, 0.08, x + dx, 0.6, z, flagM);
  }
  const smRide = {
    name: "🏂 Snowmobile", kind: "drive", mesh: sm, home: SM_HOME, heading: 0, max: 17, accel: 10, turn: 2.6, drag: 0.45,
    seat: { x: 0, z: -0.45 }, ramps,
    onEnter() { smRide.heading = 0; c.pop("🏂", "Snowmobile", "Hit the orange-flagged snow kickers at full speed (hold Shift) to fly.", 4000); },
    onAir(t) { if (t > 0.8) c.complete("snowmobile", `Big air! ${t.toFixed(1)} s`, 5, "Snowmobile jump"); else c.pop("🏂", `Air ${t.toFixed(1)} s`, "Faster for a bigger jump!", 1600); },
  };
  c.activity({
    name: "Snowmobile", role: "Moottorikelkka", station: ST, verb: "Ride the", icon: "🏂", id: "snowmobile",
    desc: "Ride a snowmobile and jump the snow kickers", mesh: sm,
    use() { c.enter(smRide); },
  });

  // ---------- elf street: gingerbread shop, elf workshop, ice bar, smoke sauna ----------
  const ST_Z0 = 57.5, ST_Z1 = 62.5;
  pathStrip(24, 90, ST_Z0, ST_Z1);
  pathStrip(53.5, 56.5, 48, ST_Z0);
  pathStrip(41.5, 43.5, 48, ST_Z0);
  for (let x = 27; x <= 87; x += 6) lantern(x, ST_Z1 + 0.6, 2.2);
  c.mapShape(ST, { x0: 24, x1: 90, z0: ST_Z0, z1: ST_Z1, color: "#a9b8cc", label: "ELF STREET · TONTTUKUJA", labelColor: "#0b1730" });
  // gingerbread shop: brown walls with white icing, candy canes and gumdrops
  const GS = { x0: 44, x1: 53, z0: 50.5, z1: 56.5 };
  {
    const ginger = c.mat(0xa0582a, { roughness: 0.8 });
    const icing = c.mat(0xfffaf0, { roughness: 0.6 });
    const { g, hb } = logHouse({ ...GS, wallH: 3.8, roofH: 2.0, wall: ginger, line: c.mat(0x8a4a22), roof: c.mat(0x6b3a1a), trim: icing,
      windows: [[45.9, 1.55, 1.3, 1.1], [51.1, 1.55, 1.3, 1.1]], door: [48.5, 1.4, 2.1],
      sign: ["PIPARKAKKUPUOTI · GINGERBREAD", 4.6, 0.5, { bg: "#5a2d0c", fg: "#ffe4c4", font: "bold 54px system-ui" }] });
    // icing zig-zag under the eaves and gumdrops on the roof snow
    for (let x = GS.x0; x < GS.x1; x += 0.4) hb.geo(new THREE.ConeGeometry(0.12, 0.25, 4).rotateX(Math.PI).translate(x + 0.2, 3.55, GS.z1 + 0.16), icing);
    const gum = [c.glowMat(0xff5d8f, 1.1), c.glowMat(0x7cf29a, 1.1), c.glowMat(0xffd25e, 1.1)];
    for (let k = 0; k < 9; k++) hb.geo(sphereGeo(0.15, GS.x0 + 0.6 + k * 1.0, 5.0, 53.5, 8), gum[k % 3]);
    // candy-cane posts at the door
    for (const dx of [-1.4, 1.4]) for (let i = 0; i < 6; i++) hb.cyl(0.1, 0.1, 0.3, 48.5 + dx, 0.15 + i * 0.3, GS.z1 + 0.9, i % 2 ? M.red : M.white, 8);
    hb.flush(false);
    fader(g, GS);
    c.mapShape(ST, { ...GS, color: "#a0582a", label: "GINGERBREAD", labelColor: "#fff" });
  }
  c.activity({
    name: "Gingerbread shop", role: "Piparkakut · €3", station: ST, verb: "Buy warm gingerbread at the", icon: "🍪",
    desc: "Fresh piparkakut", x: 48.5, z: GS.z1 + 1.0, parent: root,
    use() {
      if (!c.spend(3)) return;
      state.items.pipari = 1;
      c.save();
      c.warm(120000);
      c.sfx("bell");
      c.pop("🍪", "Piparkakut!", "Warm gingerbread hearts with icing. You feel warm for 2 minutes.", 3500);
    },
  });
  // the elf workshop: Falu-red, a big round window, chimney with smoke
  const EW = { x0: 57, x1: 69, z0: 50.5, z1: 56.5 };
  {
    const { g, hb } = logHouse({ ...EW, wallH: 4.2, roofH: 2.4, wall: M.falu, line: c.mat(0x6e1515), trim: M.white,
      windows: [[59, 1.75], [67, 1.75]], door: [63, 1.6, 2.4],
      sign: ["TONTTUPAJA · ELF WORKSHOP", 5, 0.55, { bg: "#14532d", fg: "#fef3c7", font: "bold 60px system-ui" }] });
    hb.geo(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 20).rotateX(Math.PI / 2).translate(63, 5.0, EW.z1 - 0.5), M.dark);
    hb.geo(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 20).rotateX(Math.PI / 2).translate(63, 5.0, EW.z1 - 0.44), M.win);
    hb.box(0.7, 2.2, 0.7, 66.5, 6.3, 53, c.mat(0x57534e));
    hb.box(0.9, 0.25, 0.9, 66.5, 7.45, 53, M.snow);
    // a stack of wrapped gifts by the door
    const gift = [c.mat(0xdc2626), c.mat(0x16a34a), c.mat(0x2563eb), c.mat(0xfacc15)];
    [[60.4, 0.3, 0.6], [60.9, 0.25, 0.5], [60.6, 0.75, 0.4], [65.6, 0.3, 0.6], [65.2, 0.2, 0.4]].forEach(([x, y, s], i) => {
      hb.box(s, s, s, x, y, EW.z1 + 0.6, gift[i % 4], i * 0.4);
      hb.box(s + 0.02, 0.06, s * 0.25, x, y, EW.z1 + 0.6, M.yellow, i * 0.4);
    });
    hb.flush(false);
    smoke(66.5, 7.6, 53);
    fader(g, EW);
    c.mapShape(ST, { ...EW, color: "#8b1e1e", label: "ELF WORKSHOP", labelColor: "#fff" });
    const elf = new THREE.PointLight(0xffc77a, 10, 12);
    elf.position.set(63, 3.2, EW.z1 + 2.2);
    root.add(elf);
  }
  // wrapping game: type each gift's ribbon pattern (arrows / WASD) before time runs out
  const DIRS = { w: "⬆", arrowup: "⬆", s: "⬇", arrowdown: "⬇", a: "⬅", arrowleft: "⬅", d: "➡", arrowright: "➡" };
  const ARROWS = ["⬆", "⬇", "⬅", "➡"];
  const wrap = { on: false, gift: 0, seq: [], i: 0, t: 0, mistakes: 0 };
  const newGift = () => { wrap.seq = Array.from({ length: 4 + Math.floor(wrap.gift / 2) }, () => ARROWS[Math.floor(Math.random() * 4)]); wrap.i = 0; };
  function wrapPanel() {
    const seq = wrap.seq.map((a, j) => `<span style="display:inline-block;width:26px;height:26px;line-height:26px;margin:2px;border-radius:6px;background:${j < wrap.i ? "#15803d" : j === wrap.i ? "#ffd25e" : "#1e293b"};color:${j === wrap.i ? "#0b1220" : "#fff"}">${a}</span>`).join("");
    c.setPanel(`<b>🎁 Gift ${wrap.gift + 1}/5 · ${Math.max(0, wrap.t).toFixed(1)} s</b><div style="font-size:16px;margin-top:6px">${seq}</div><small>Fold, tape, ribbon: press <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows in order · <kbd>Esc</kbd> stop</small>`);
  }
  c.activity({
    name: "Elf workshop", role: "Tonttupaja · help wrap gifts", station: ST, verb: "Help out at the", icon: "🎁", id: "wrap",
    desc: "Wrap 5 gifts in 25 s by typing each ribbon pattern (W/A/S/D)", x: 63, z: EW.z1 + 1.0, parent: root,
    use() {
      Object.assign(wrap, { on: true, gift: 0, t: 25, mistakes: 0 });
      newGift();
      c.setBusy("wrap");
      c.sfx("jingle");
      c.pop("🧝", "Head elf", "Christmas Eve is close! Follow the ribbon pattern on each gift. Quick!", 3000);
    },
  });
  c.onKey((k) => {
    if (!wrap.on) return false;
    if (k === "escape") { wrap.on = false; c.setBusy(null); c.setPanel(null); return true; }
    const a = DIRS[k];
    if (!a) return true;
    if (a === wrap.seq[wrap.i]) {
      wrap.i++;
      c.sfx("pop");
      if (wrap.i >= wrap.seq.length) {
        wrap.gift++;
        c.sfx("bell");
        if (wrap.gift >= 5) {
          wrap.on = false;
          c.setBusy(null);
          c.setPanel(null);
          const used = (25 - wrap.t).toFixed(1);
          const better = parseFloat(used) < parseFloat(state.best.wrap || "9999");
          if (better) { state.best.wrap = `${used} s`; c.save(); }
          c.complete("wrap", `5 gifts wrapped in ${used} s`, 7, better ? "New record! The head elf offers you a job." : `Best: ${state.best.wrap}`);
          return true;
        }
        newGift();
      }
    } else { wrap.i = 0; wrap.mistakes++; c.sfx("fail"); }
    wrapPanel();
    return true;
  });
  c.onUpdate((dt, t, st) => {
    if (!wrap.on || st !== ST) return;
    wrap.t -= dt;
    if (wrap.t <= 0) {
      wrap.on = false;
      c.setBusy(null);
      c.setPanel(null);
      c.sfx("fail");
      c.pop("🎁", `Time's up! ${wrap.gift}/5 wrapped`, "The elves wrap 5 in 25 s. Try again!", 3500);
      return;
    }
    wrapPanel();
  });
  // ice bar: snow blocks, a glowing blue arch, ice sculptures outside
  const IB = { x0: 72, x1: 79.5, z0: 50.5, z1: 56.5 };
  {
    const g = new THREE.Group();
    root.add(g);
    const ib = c.batcher(g);
    const snowBlock = c.mat(0xf1f6fb, { roughness: 0.9 });
    ib.box(IB.x1 - IB.x0, 3.2, IB.z1 - IB.z0, (IB.x0 + IB.x1) / 2, 1.6, (IB.z0 + IB.z1) / 2, snowBlock);
    for (let y = 0.5; y < 3.2; y += 0.5) ib.box(IB.x1 - IB.x0 + 0.04, 0.03, 0.04, (IB.x0 + IB.x1) / 2, y, IB.z1 + 0.01, M.snow2);
    for (let y = 0; y < 3.2; y += 0.5) for (let x = IB.x0 + ((y / 0.5) % 2) * 0.5; x < IB.x1; x += 1) ib.box(0.03, 0.5, 0.04, x, y + 0.25, IB.z1 + 0.01, M.snow2);
    ib.geo(new THREE.CylinderGeometry(1.2, 1.2, 0.3, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(75.75, 2.0, IB.z1 + 0.05), M.iceGlow);
    ib.box(2.4, 2.0, 0.3, 75.75, 1.0, IB.z1 + 0.05, M.iceGlow);
    ib.box(1.9, 1.85, 0.32, 75.75, 0.92, IB.z1 + 0.07, c.glowMat(0x1d4ed8, 1.4));
    // a crenellated top like a snow castle
    for (let x = IB.x0 + 0.4; x < IB.x1; x += 1.0) ib.box(0.55, 0.45, IB.z1 - IB.z0, x, 3.4, (IB.z0 + IB.z1) / 2, snowBlock);
    // ice blocks outside with candles in them
    for (const dx of [-2.2, 2.2]) { ib.box(0.7, 0.9, 0.7, 75.75 + dx, 0.45, IB.z1 + 0.9, M.iceArt); ib.box(0.18, 0.25, 0.18, 75.75 + dx, 0.95, IB.z1 + 0.9, M.lamp); }
    ib.flush(false);
    const s = c.textSign("JÄÄBAARI · ICE BAR", 4.2, 0.5, { bg: "#0b1730", fg: "#7cc8ff", font: "bold 64px system-ui" });
    s.position.set(75.75, 3.0, IB.z1 + 0.2);
    g.add(s);
    fader(g, IB);
    blockBoth(IB);
    blockBoth({ x: 73.55, z: IB.z1 + 0.9, r: 0.5 }, 0.3);
    blockBoth({ x: 77.95, z: IB.z1 + 0.9, r: 0.5 }, 0.3);
    zone(IB.x0 - 2, IB.x1 + 2, IB.z0 - 2, IB.z1 + 3);
    c.mapShape(ST, { ...IB, color: "#7cc8ff", label: "ICE BAR", labelColor: "#0b1730" });
  }
  c.activity({
    name: "Ice bar", role: "Jääbaari · €4", station: ST, verb: "Order a hot berry drink at the", icon: "🧊",
    desc: "Hot blueberry juice in a glass of ice", x: 75.75, z: IB.z1 + 1.0, parent: root,
    use() {
      if (!c.spend(4)) return;
      c.warm(180000);
      c.sfx("bell");
      c.pop("🧊", "Kuuma mustikkamehu", "Hot blueberry juice, served in a glass carved from Ounasjoki ice. Warm for 3 minutes.", 4000);
    },
  });

  // the smoke sauna by the river, and the avanto (ice hole) at the end of its pier
  const SA = { x0: 81, x1: 86.5, z0: 57.5, z1: 62 };
  const AV = { x: 83.75, z: 69.5 };
  {
    const { g, hb } = logHouse({ ...SA, wallH: 2.8, roofH: 1.4, wall: c.mat(0x5a3a20), door: [82.6, 1.0, 1.9], lights: false });
    hb.box(0.5, 1.8, 0.5, 85.6, 4.2, 59, c.mat(0x44403c));
    hb.flush(false);
    smoke(85.6, 5.2, 59, 6);
    const s = c.textSign("SAVUSAUNA", 2.0, 0.42, { bg: "#3f2a14", fg: "#fed7aa", font: "bold 90px system-ui" });
    s.position.set(84.95, 1.55, SA.z1 + 0.2);
    g.add(s);
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.05), M.win);
    sw.position.set(84.95, 0.95, SA.z1 + 0.1);
    g.add(sw);
    fader(g, SA);
    c.mapShape(ST, { ...SA, color: "#5a3a20", label: "SAUNA", labelColor: "#fed7aa" });
    // the pier: boards out over the ice, rails, ladder into the hole
    for (let z = SA.z1 + 1.6; z < AV.z - 1.0; z += 0.45) b.box(1.6, 0.08, 0.38, AV.x, 0.12, z, M.log);
    for (const dx of [-0.85, 0.85]) for (let z = SA.z1 + 2; z < AV.z - 1.0; z += 2) b.box(0.08, 0.9, 0.08, AV.x + dx, 0.45, z, M.logDark);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), c.mat(0x0b2a4a, { roughness: 0.05 }));
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(AV.x, 0.05, AV.z);
    root.add(hole);
    b.geo(new THREE.TorusGeometry(0.9, 0.12, 6, 24).rotateX(Math.PI / 2).translate(AV.x, 0.06, AV.z), M.snow2);
    for (const dx of [-0.3, 0.3]) b.geo(new THREE.TorusGeometry(0.3, 0.035, 6, 10, Math.PI).rotateY(Math.PI / 2).translate(AV.x + dx, 0.15, AV.z - 0.8), c.mat(0xa1a1aa, { metalness: 0.8 }));
    iceLantern(AV.x - 1.4, AV.z);
    iceLantern(AV.x + 1.4, AV.z);
  }
  const sauna = { inside: false, heat: 0, cd: 0, run: 0 };
  function saunaPanel() {
    const h = Math.min(100, sauna.heat);
    c.setPanel(`<b>🧖 Löyly · ${Math.round(60 + h * 0.4)} °C</b>${meter(h / 100, [0.8, 1], "heat")}<small>${h >= 80 ? "Hot enough! <kbd>Esc</kbd> run to the avanto!" : "<kbd>E</kbd> throw water on the stones"} · <kbd>Esc</kbd> step out</small>`);
  }
  function leaveSauna() {
    sauna.inside = false;
    world.player.visible = true;
    world.player.position.set(82.6, 0, SA.z1 + 1.3);
    c.setBusy(null);
    if (sauna.heat >= 80) {
      sauna.run = 25;
      c.warm(26000);
      c.pop("🧖", "Steaming hot!", "Quick, down the pier to the avanto (ice hole) and jump in (E)!", 3500);
    } else { c.setPanel(null); c.pop("🧖", "Not hot enough yet", "Throw more löyly next time (80 % heat).", 2500); }
  }
  c.activity({
    name: "Smoke sauna", role: "Savusauna · then the avanto", station: ST, verb: "Go into the", icon: "🧖", id: "avanto",
    desc: "Heat up with löyly (E), then run down the pier and dip in the ice hole within 25 s", x: 82.6, z: SA.z1 + 1.0, parent: root,
    use() {
      sauna.inside = true;
      sauna.heat = 10;
      sauna.run = 0;
      world.player.visible = false;
      c.setBusy("sauna");
      c.sfx("thud");
      saunaPanel();
    },
  });
  c.activity({
    name: "Avanto (ice hole)", role: "Talviuinti · winter swimming", station: ST, verb: "Jump into the", icon: undefined,
    x: AV.x, z: AV.z - 1.25, parent: root,
    use() {
      const brave = sauna.run > 0;
      sauna.run = 0;
      c.setBusy("dip");
      c.setPanel(null);
      c.sfx("splash");
      const p = world.player.position;
      p.set(AV.x, 0, AV.z);
      const t0 = performance.now();
      const tick = () => {
        const u = (performance.now() - t0) / 2200;
        p.y = -1.3 * Math.sin(Math.min(1, u) * Math.PI);
        if (u < 1) return requestAnimationFrame(tick);
        p.y = 0;
        p.set(AV.x, 0, AV.z - 1.3);
        c.setBusy(null);
        if (brave) {
          c.warm(240000);
          c.complete("avanto", "Avanto! You are brave", 8, "Sauna, then the ice hole: the Finnish way. Your whole body tingles warm for 4 minutes.");
        } else { c.sfx("fail"); c.pop("🥶", "BRRRR!", "Without the sauna first that was just… cold. Heat up in the savusauna, then dip.", 4000); }
      };
      tick();
    },
  });
  c.onKey((k) => {
    if (!sauna.inside) return false;
    if (k === "escape") { leaveSauna(); return true; }
    if (k === "e" && performance.now() > sauna.cd) {
      sauna.heat = Math.min(110, sauna.heat + 14);
      sauna.cd = performance.now() + 400;
      c.sfx("splash");
      if (sauna.heat >= 80 && !state.quests.saunaHot) { state.quests.saunaHot = 1; c.save(); c.pop("🔥", "Löyly!", "The steam bites your ears. That's the good stuff.", 2500); }
    }
    return true;
  });
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    if (sauna.inside) {
      sauna.heat = Math.max(0, sauna.heat - dt * 1.5);
      if (sauna.heat >= 105) { c.pop("🥵", "Too hot!", "Out you go!", 1800); leaveSauna(); return; }
      saunaPanel();
    } else if (sauna.run > 0 && c.busy() !== "dip") {
      sauna.run -= dt;
      const d = Math.round(Math.hypot(world.player.position.x - AV.x, world.player.position.z - AV.z));
      if (sauna.run <= 0) { c.setPanel(null); c.sfx("fail"); c.pop("🧖", "You cooled down", "Too slow to the avanto. Heat up again!", 3000); }
      else c.setPanel(`<b>🏃 To the avanto! ${sauna.run.toFixed(0)} s</b><small>${d} m down the pier · <kbd>E</kbd> at the ice hole to jump in</small>`);
    }
  });

  // ---------- ice fishing ----------
  const HUT = { x: 50, z: 71 };
  b.box(2.4, 2, 2, HUT.x, 1, HUT.z, c.mat(0x1e3a8a));
  b.box(2.8, 0.2, 2.4, HUT.x, 2.1, HUT.z, M.roof);
  b.box(2.9, 0.18, 2.5, HUT.x, 2.28, HUT.z, M.snow);
  b.box(0.6, 0.4, 0.05, HUT.x + 0.5, 1.3, HUT.z + 1.02, M.win);
  c.block(ST, { x: HUT.x, z: HUT.z, r: 1.5 });
  c.driveBlock(ST, { x: HUT.x, z: HUT.z, r: 2 });
  const holes = [[44.5, 74.5], [55.5, 74.5]];
  const bobbers = [];
  for (const [x, z] of holes) {
    const h = new THREE.Mesh(new THREE.CircleGeometry(0.35, 18), c.mat(0x0c2340, { roughness: 0.2 }));
    h.rotation.x = -Math.PI / 2;
    h.position.set(x, 0.05, z);
    root.add(h);
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), c.mat(0xdc2626));
    bob.position.set(x, 0.08, z);
    root.add(bob);
    bobbers.push(bob);
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.4, 8), M.logDark);
    stool.position.set(x, 0.2, z + 0.9);
    root.add(stool);
    iceLantern(x + 1.0, z - 0.6);
  }
  const fish = { on: false, phase: "", t: 0, bite: 0, hole: 0 };
  const FISH = [["Ahven", "perch", 0.2, 0.6], ["Hauki", "pike", 1.2, 4.5], ["Siika", "whitefish", 0.4, 1.4], ["Made", "burbot", 0.5, 2.2], ["Taimen", "trout", 0.6, 3.0]];
  holes.forEach(([x, z], i) => c.activity({
    name: "Ice fishing hole", role: "Pilkkiminen", station: ST, verb: "Fish at the", icon: i === 0 ? "🎣" : undefined, id: i === 0 ? "fishing" : undefined,
    desc: "Wait for the bobber to dip, then strike (E) at once", x, z: z + 1.0, parent: root,
    use() {
      fish.on = true;
      fish.hole = i;
      fish.phase = "wait";
      fish.t = 0;
      fish.bite = 2 + Math.random() * 5;
      c.setBusy("fish");
      c.setPanel(`<b>🎣 Ice fishing</b><small>Watch the red bobber… strike with <kbd>E</kbd> the moment it dips. <kbd>Esc</kbd> to stop.</small>`);
    },
  }));
  c.onKey((k) => {
    if (!fish.on) return false;
    if (k === "escape") { fish.on = false; c.setBusy(null); c.setPanel(null); return true; }
    if (k !== "e") return true;
    if (fish.phase === "wait") {
      c.sfx("fail");
      c.setPanel(`<b>🎣 Too early!</b><small>The fish got spooked. Wait for the dip… (<kbd>Esc</kbd> to stop)</small>`);
      fish.t = 0;
      fish.bite = 2 + Math.random() * 5;
    } else if (fish.phase === "bite") {
      const [fi, en, w0, w1] = FISH[Math.floor(Math.random() * FISH.length)];
      const kg = (w0 + Math.random() * (w1 - w0)).toFixed(2);
      state.fish = (state.fish || 0) + 1;
      c.save();
      c.sfx("splash");
      c.complete("fishing", "First catch!", 4, "Ice fishing (pilkkiminen) is a Finnish winter staple.");
      c.addCoins(1);
      c.pop("🐟", `${fi} (${en}), ${kg} kg`, `Fish caught: ${state.fish}. Press E to cast again.`, 3500);
      fish.on = false;
      c.setBusy(null);
      c.setPanel(null);
    }
    return true;
  });
  c.onUpdate((dt, t, st) => {
    for (const bb of bobbers) bb.position.y = 0.08 + Math.sin(t * 2 + bb.position.x) * 0.01;
    if (!fish.on || st !== ST) return;
    fish.t += dt;
    const bob = bobbers[fish.hole];
    if (fish.phase === "wait" && fish.t > fish.bite) {
      fish.phase = "bite";
      fish.t = 0;
      c.sfx("pop");
      c.setPanel(`<b>🎣 NOW! Press E!</b><small>Something's biting!</small>`);
    }
    if (fish.phase === "bite") {
      bob.position.y = 0.0 - Math.abs(Math.sin(t * 30)) * 0.05;
      if (fish.t > 0.85) {
        fish.phase = "wait";
        fish.t = 0;
        fish.bite = 2 + Math.random() * 5;
        c.sfx("fail");
        c.setPanel(`<b>🎣 Missed it</b><small>Too slow. Keep watching the bobber… (<kbd>Esc</kbd> to stop)</small>`);
      }
    }
  });
  const fisher = c.person(0x9a3412);
  fisher.position.set(53, 0, 68.6);
  root.add(fisher);
  c.block(ST, { x: 53, z: 68.6, r: 0.4 });

  // ---------- snowball range ----------
  const FORT = { x0: 28, x1: 40, z: 50.6 };
  b.box(FORT.x1 - FORT.x0 + 2, 1.1, 1.2, (FORT.x0 + FORT.x1) / 2, 0.55, FORT.z, M.snow2);
  for (let k = 0; k < 7; k++) b.box(0.8, 0.5, 1.2, FORT.x0 - 0.5 + k * 2.1, 1.35, FORT.z, M.snow2);
  c.block(ST, { x0: FORT.x0 - 1, x1: FORT.x1 + 1, z0: FORT.z - 0.6, z1: FORT.z + 0.6 });
  c.driveBlock(ST, { x0: FORT.x0 - 1.5, x1: FORT.x1 + 1.5, z0: FORT.z - 1, z1: FORT.z + 1 });
  const THROW_Z = 55.5;
  b.box(FORT.x1 - FORT.x0 + 2, 0.03, 0.15, (FORT.x0 + FORT.x1) / 2, 0.03, THROW_Z, c.glowMat(0x38bdf8, 1.4));
  // a pile of ready snowballs
  for (let k = 0; k < 9; k++) b.geo(sphereGeo(0.13, 41.3 + (k % 3) * 0.25, 0.13 + Math.floor(k / 6) * 0.2, THROW_Z + 0.6 + (Math.floor(k / 3) % 2) * 0.22, 8), M.white);
  const slots = [];
  for (let k = 0; k < 5; k++) {
    const x = FORT.x0 + 1 + k * 2.5;
    const tg = c.tonttuMesh();
    tg.scale.setScalar(2.2);
    tg.position.set(x, 0.3, FORT.z - 0.2);
    tg.visible = false;
    root.add(tg);
    slots.push({ x, tg, up: 0 });
  }
  const balls = [];
  const ballG = new THREE.SphereGeometry(0.13, 8, 6);
  const game = { on: false, t: 0, score: 0, next: 0 };
  const onLine = () => { const p = world.player.position; return Math.abs(p.z - THROW_Z) < 1.6 && p.x > FORT.x0 - 1.5 && p.x < FORT.x1 + 1.5; };
  c.activity({
    name: "Snowball range", role: "Lumipallosota", station: ST, verb: "Start the", icon: "❄️", id: "snowball",
    desc: "30 s: walk along the blue line, hit the pop-up elves with E", x: 34, z: THROW_Z + 0.8, parent: root,
    enabled: () => !game.on,
    use() { game.on = true; game.t = 30; game.score = 0; game.next = 0.5; c.sfx("bell"); },
  });
  c.onKey((k) => {
    if (!game.on || k !== "e" || !onLine()) return false;
    const p = world.player.position;
    const ball = new THREE.Mesh(ballG, M.white);
    ball.position.set(p.x, 1.4, p.z - 0.3);
    root.add(ball);
    balls.push({ m: ball, vz: -16, vy: 2.5 });
    c.sfx("whoosh");
    return true;
  });
  c.onUpdate((dt, t, st) => {
    for (let i = balls.length - 1; i >= 0; i--) {
      const bl = balls[i];
      bl.m.position.z += bl.vz * dt;
      bl.vy -= 9 * dt;
      bl.m.position.y += bl.vy * dt;
      if (bl.m.position.z <= FORT.z + 0.3 || bl.m.position.y < 0) {
        const hit = slots.find((s) => s.up > 0 && Math.abs(s.x - bl.m.position.x) < 0.9);
        if (hit && bl.m.position.z <= FORT.z + 0.4) { hit.up = 0; hit.tg.visible = false; game.score++; c.sfx("pop"); }
        root.remove(bl.m);
        balls.splice(i, 1);
      }
    }
    if (!game.on || st !== ST) return;
    game.t -= dt;
    game.next -= dt;
    if (game.next <= 0) {
      const s = slots[Math.floor(Math.random() * slots.length)];
      s.up = 1.3;
      s.tg.visible = true;
      game.next = 0.55 + Math.random() * 0.6;
    }
    for (const s of slots) if (s.up > 0) { s.up -= dt; s.tg.position.y = 0.3 + Math.min(1, (1.3 - s.up) * 6) * 0.6; if (s.up <= 0) s.tg.visible = false; }
    c.setPanel(`<b>❄️ Snowballs · ${game.score} hits</b><small>${Math.max(0, game.t).toFixed(0)} s left · ${onLine() ? "<kbd>E</kbd> throw · move with <kbd>A</kbd>/<kbd>D</kbd>" : "stand on the blue line!"}</small>`);
    if (game.t <= 0) {
      game.on = false;
      slots.forEach((s) => { s.up = 0; s.tg.visible = false; });
      const better = game.score > (state.best.snowballN || 0);
      if (better) { state.best.snowballN = game.score; state.best.snowball = `${game.score} hits`; c.save(); }
      c.complete("snowball", `${game.score} elves hit!`, Math.min(10, game.score), better ? "New record!" : `Record: ${state.best.snowball}`);
      setTimeout(() => !game.on && c.setPanel(null), 3000);
    }
  });
  zone(FORT.x0 - 3, FORT.x1 + 3, FORT.z - 3, THROW_Z + 3);
  c.mapShape(ST, { x0: FORT.x0 - 1, x1: FORT.x1 + 1, z0: FORT.z - 0.6, z1: FORT.z + 0.6, color: "#e2e8f0", label: "", labelColor: "#0b1730" });

  // ---------- aurora lookout: a lean-to (laavu) by a campfire ----------
  const LV = { x: -19, z: 60 };
  {
    // open-fronted shelter: sloping roof from the high front (south) to the ground at the back, two side walls, a bench
    const hi = 2.5, lo = 0.35, dep = 3.0, wid = 4.2;
    const a = Math.atan2(hi - lo, dep);
    const len = Math.hypot(hi - lo, dep);
    b.geo(new THREE.BoxGeometry(wid, 0.14, len + 0.4).rotateX(a).translate(LV.x, (hi + lo) / 2, LV.z), M.log);
    b.geo(new THREE.BoxGeometry(wid + 0.1, 0.22, len + 0.3).rotateX(a).translate(LV.x, (hi + lo) / 2 + 0.17, LV.z), M.snow);
    const side = new THREE.Shape([new THREE.Vector2(-dep / 2, 0), new THREE.Vector2(dep / 2, 0), new THREE.Vector2(dep / 2, hi), new THREE.Vector2(-dep / 2, lo)]);
    for (const sx of [-wid / 2, wid / 2 - 0.12]) b.geo(new THREE.ExtrudeGeometry(side, { depth: 0.12, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(LV.x + sx + 0.12, 0, LV.z), M.logDark);
    b.box(wid - 0.4, 0.4, 1.0, LV.x, 0.2, LV.z - 0.6, M.log);
    b.box(wid - 0.6, 0.08, 0.9, LV.x, 0.44, LV.z - 0.6, c.mat(0xd6d3d1));
    c.block(ST, { x0: LV.x - wid / 2 - 0.1, x1: LV.x + wid / 2 + 0.1, z0: LV.z - dep / 2, z1: LV.z - 0.2 });
    c.driveBlock(ST, { x0: LV.x - wid / 2 - 0.6, x1: LV.x + wid / 2 + 0.6, z0: LV.z - dep / 2 - 0.6, z1: LV.z + dep / 2 });
    campfire(LV.x, LV.z + 2.9, { benches: false });
    for (const dx of [-2.4, 2.4]) iceLantern(LV.x + dx, LV.z + 2.4);
    const s = c.textSign("REVONTULET · AURORA LAAVU", 3.4, 0.4, { bg: "#14532d", fg: "#a7f3d0", font: "bold 70px system-ui" });
    s.position.set(LV.x, 2.75, LV.z + dep / 2 + 0.1);
    root.add(s);
  }
  zone(LV.x - 6, LV.x + 6, LV.z - 5, LV.z + 7);
  c.mapShape(ST, { x0: LV.x - 3, x1: LV.x + 3, z0: LV.z - 3, z1: LV.z + 3, color: "#14532d", label: "LAAVU", labelColor: "#fff" });
  let sitting = false;
  let auroraDone = false;
  c.activity({
    name: "Lean-to (laavu)", role: "Watch the aurora", station: ST, verb: "Sit in the", icon: "🌌", id: "aurora",
    desc: "Sit by the fire and look up at the northern lights", x: LV.x, z: LV.z + 0.6, parent: root,
    use() {
      sitting = true;
      c.setBusy("sit");
      world.player.position.set(LV.x, 0, LV.z + 0.3);
      world.player.rotation.y = 0;
      const t0 = performance.now();
      c.setPanel(`<b>🌌 Revontulet</b><small>The fire crackles. Look up… · <kbd>E</kbd> to stand up</small>`);
      c.setCamOverride((cam) => {
        const k = Math.min(1, (performance.now() - t0) / 2500);
        const p = world.player.position;
        const from = cam.position.clone();
        const to = new V3(p.x, 1.4, p.z + 3);
        cam.position.lerpVectors(from, to, k);
        cam.lookAt(p.x + 10, 1.4 + k * 26, p.z - 60);
        if (k >= 1 && performance.now() - t0 > 6000 && !auroraDone) (auroraDone = true), c.complete("aurora", "Under the northern lights", 4, "Revontulet: 'fox fires', from a fox sweeping snow into the sky with its tail.");
      });
    },
  });
  c.onKey((k) => {
    if (!sitting || (k !== "e" && k !== "escape")) return sitting;
    sitting = false;
    c.setBusy(null);
    c.setCamOverride(null);
    c.setPanel(null);
    return true;
  });

  // ---------- across the river: glass igloos and the ice sculpture garden ----------
  const IGLOOS = [22, 31, 40, 49, 58].map((x) => ({ x, z: 89.5 }));
  const glassM = new THREE.MeshStandardMaterial({ color: 0xbfe3ff, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  const igRoof = c.mat(0xe2e8f0);
  for (const ig of IGLOOS) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glassM);
    dome.position.set(ig.x, 0, ig.z);
    dome.renderOrder = 2;
    root.add(dome);
    // the solid back half (the real ones have a covered back), frame ribs, the bed and the warm floor
    b.geo(new THREE.SphereGeometry(2.36, 20, 10, Math.PI * 0.5, Math.PI, 0, Math.PI / 2).translate(ig.x, 0, ig.z), igRoof);
    for (let k = 0; k < 4; k++) b.geo(new THREE.TorusGeometry(2.32, 0.04, 4, 24, Math.PI).rotateY((k / 4) * Math.PI).translate(ig.x, 0, ig.z), M.dark);
    b.geo(new THREE.TorusGeometry(2.32, 0.05, 4, 32).rotateX(Math.PI / 2).translate(ig.x, 0.9, ig.z), M.dark);
    b.geo(new THREE.CylinderGeometry(2.25, 2.25, 0.06, 24).translate(ig.x, 0.04, ig.z), c.glowMat(0x8a5a2a, 0.6));
    b.box(1.6, 0.45, 2.0, ig.x - 0.3, 0.25, ig.z - 0.4, M.white);
    b.box(1.6, 0.12, 0.6, ig.x - 0.3, 0.52, ig.z - 1.1, c.mat(0xb91c1c));
    b.box(0.3, 0.5, 0.3, ig.x + 1.2, 0.25, ig.z - 0.2, M.logDark);
    b.box(0.2, 0.25, 0.2, ig.x + 1.2, 0.62, ig.z - 0.2, M.lamp);
    b.geo(new THREE.TorusGeometry(2.4, 0.35, 6, 28).rotateX(Math.PI / 2).translate(ig.x, 0.05, ig.z), M.snow);
    // a snow tunnel entrance facing the river
    b.box(1.2, 1.7, 1.4, ig.x, 0.85, ig.z - 2.5, M.snow2);
    b.box(0.8, 1.4, 0.06, ig.x, 0.7, ig.z - 3.22, c.glowMat(0xffc46b, 0.9));
    c.block(ST, { x: ig.x, z: ig.z, r: 2.5 });
    c.block(ST, { x0: ig.x - 0.6, x1: ig.x + 0.6, z0: ig.z - 3.2, z1: ig.z - 1.8 });
    c.driveBlock(ST, { x: ig.x, z: ig.z - 0.5, r: 3.2 });
  }
  zone(16, 64, 83, 96);
  c.mapShape(ST, { x0: 19, x1: 61, z0: 87, z1: 92, color: "#bfe3ff", label: "GLASS IGLOOS", labelColor: "#0b1730" });
  const igSign = c.textSign("LASI-IGLUT · GLASS IGLOOS", 4.4, 0.5, { bg: "#0b1730", fg: "#bfe3ff", font: "bold 60px system-ui" });
  igSign.position.set(35.5, 1.9, 84.4);
  root.add(igSign);
  for (const dx of [-2, 2]) b.box(0.12, 2.2, 0.12, 35.5 + dx, 1.1, 84.35, M.logDark);
  // a lantern trail across the ice from elf street to the igloos
  for (let z = 64.5; z <= 83; z += 3) { iceLantern(38.4, z); iceLantern(42.6, z); }
  // glass igloo night: count shooting stars and make wishes
  const star = new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, blending: THREE.AdditiveBlending, depthWrite: false }));
  star.visible = false;
  root.add(star);
  const night = { on: false, t: 0, wishes: 0, next: 0, st: null, misses: 0 };
  const MID = IGLOOS[2];
  c.activity({
    name: "Glass igloo night", role: "Lasi-iglu · €6", station: ST, verb: "Spend the night in a", icon: "🌠", id: "igloo",
    desc: "Lie under the glass dome and press E when a shooting star crosses the aurora (3 wishes)", x: MID.x, z: MID.z - 3.6, parent: root,
    use() {
      if (!c.spend(6)) return;
      Object.assign(night, { on: true, t: 0, wishes: 0, next: 3, st: null, misses: 0 });
      world.player.visible = false;
      c.setBusy("igloo");
      c.sfx("bell");
      const t0 = performance.now();
      c.setCamOverride((cam) => {
        const k = Math.min(1, (performance.now() - t0) / 2000);
        const to = new V3(MID.x, 1.0, MID.z + 0.6);
        cam.position.lerp(to, k);
        cam.lookAt(MID.x, 1.0 + k * 30, MID.z - 50);
      });
    },
  });
  const endNight = (msg) => {
    night.on = false;
    star.visible = false;
    world.player.visible = true;
    world.player.position.set(MID.x, 0, MID.z - 3.6);
    c.setBusy(null);
    c.setCamOverride(null);
    c.setPanel(null);
    if (msg) c.pop("🌠", ...msg);
  };
  c.onKey((k) => {
    if (!night.on) return false;
    if (k === "escape") { endNight(null); return true; }
    if (k !== "e" || night.wishes >= 3) return true;
    if (night.st && night.st.t > 0.05) {
      night.wishes++;
      night.st = null;
      star.visible = false;
      c.sfx("found");
      c.pop("✨", `Wish ${night.wishes}/3`, ["“May the report be glowing.”", "“May the judges love it.”", "“May the aurora come back tomorrow.”"][night.wishes - 1], 2200);
      if (night.wishes >= 3) {
        setTimeout(() => night.on && endNight(null), 1500);
        c.complete("igloo", "Three wishes under the aurora", 8, "A night in a glass igloo. You wake to a sky full of green light.");
      }
    } else { night.misses++; c.sfx("fail"); }
    return true;
  });
  c.onUpdate((dt, t, st) => {
    if (!night.on || st !== ST) return;
    night.t += dt;
    night.next -= dt;
    if (!night.st && night.next <= 0) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      night.st = { t: 0, x: MID.x - dir * (14 + Math.random() * 10), y: 30 + Math.random() * 12, dir };
      star.visible = true;
    }
    if (night.st) {
      const s = night.st;
      s.t += dt;
      star.position.set(s.x + s.dir * s.t * 34, s.y - s.t * 9, MID.z - 45);
      star.rotation.z = s.dir * -0.26;
      star.material.opacity = Math.sin(Math.min(1, s.t / 1.1) * Math.PI);
      if (s.t > 1.1) { night.st = null; star.visible = false; night.next = 2 + Math.random() * 4; }
    }
    c.setPanel(`<b>🌠 Glass igloo · ${night.wishes}/3 wishes</b><small>Watch the sky… <kbd>E</kbd> the moment a shooting star flies · <kbd>Esc</kbd> get up</small>`);
  });
  // ice sculpture garden
  const GARDEN = { x0: 66, x1: 84, z0: 84, z1: 93 };
  {
    const ice = M.iceArt;
    const plinth = (x, z) => { b.box(1.4, 0.5, 1.4, x, 0.25, z, M.snow2); b.box(1.2, 0.05, 1.2, x, 0.52, z, M.iceGlow); blockBoth({ x, z, r: 1.0 }, 0.3); };
    // reindeer
    let x = 69, z = 87;
    plinth(x, z);
    b.box(1.2, 0.5, 0.45, x, 1.25, z, ice);
    for (const [dx, dz] of [[-0.45, -0.15], [-0.45, 0.15], [0.45, -0.15], [0.45, 0.15]]) b.box(0.12, 0.6, 0.12, x + dx, 0.75, z + dz, ice);
    b.box(0.25, 0.55, 0.25, x + 0.6, 1.65, z, ice, 0);
    b.box(0.4, 0.2, 0.22, x + 0.78, 1.9, z, ice);
    for (const s of [-1, 1]) { b.geo(new THREE.CylinderGeometry(0.03, 0.04, 0.6, 5).rotateX(s * 0.5).translate(x + 0.65, 2.25, z + s * 0.15), ice); b.geo(new THREE.CylinderGeometry(0.025, 0.03, 0.3, 5).rotateZ(0.8).translate(x + 0.75, 2.4, z + s * 0.25), ice); }
    // bear
    x = 74; z = 90;
    plinth(x, z);
    b.geo(sphereGeo(0.6, x, 1.15, z, 10).scale(1, 1, 1), ice);
    b.geo(sphereGeo(0.38, x, 1.95, z + 0.05, 10), ice);
    for (const s of [-1, 1]) b.geo(sphereGeo(0.12, x + s * 0.25, 2.28, z, 6), ice);
    b.geo(sphereGeo(0.14, x, 1.88, z + 0.38, 6), ice);
    // owl
    x = 79; z = 87;
    plinth(x, z);
    b.geo(new THREE.CapsuleGeometry(0.4, 0.5, 4, 10).translate(x, 1.2, z), ice);
    for (const s of [-1, 1]) { b.geo(new THREE.ConeGeometry(0.1, 0.3, 5).translate(x + s * 0.22, 1.95, z), ice); b.geo(sphereGeo(0.12, x + s * 0.16, 1.55, z + 0.33, 6), M.iceGlow); }
    // a giant snowflake on a pole and a heart
    x = 82; z = 91;
    plinth(x, z);
    for (let k = 0; k < 3; k++) b.geo(new THREE.BoxGeometry(1.6, 0.1, 0.1).rotateZ((k * Math.PI) / 3).translate(x, 1.9, z), ice);
    b.cyl(0.06, 0.06, 1.2, x, 1.1, z, ice, 6);
    x = 70; z = 91.5;
    plinth(x, z);
    for (const s of [-1, 1]) b.geo(sphereGeo(0.32, x + s * 0.27, 1.5, z, 10), ice);
    b.geo(new THREE.ConeGeometry(0.58, 0.8, 10).rotateX(Math.PI).translate(x, 1.0, z), ice);
    for (const [lx, lz] of [[67, 85], [77, 85], [84, 88], [72, 93], [80, 93]]) iceLantern(lx, lz);
    zone(GARDEN.x0 - 1, GARDEN.x1 + 1, GARDEN.z0 - 1, GARDEN.z1 + 2);
    c.mapShape(ST, { ...GARDEN, color: "#9fd8ff", label: "ICE SCULPTURES", labelColor: "#0b1730" });
    const gs = c.textSign("JÄÄVEISTOKSET · ICE SCULPTURES", 4.8, 0.45, { bg: "#0b1730", fg: "#9fd8ff", font: "bold 58px system-ui" });
    gs.position.set(75, 1.7, 83.4);
    root.add(gs);
    for (const dx of [-2.2, 2.2]) b.box(0.12, 2.0, 0.12, 75 + dx, 1.0, 83.35, M.logDark);
    thing("Ice sculpture garden", "Jääveistokset", anchorAt(75, 0, 84.2), "Sculptors carve these from blocks of river ice every December: a reindeer, a bear, an owl, a heart and a snowflake. At −25 °C they keep their sharp edges until April.");
  }

  // ---------- Arctic Passport: 8 stamps around the village ----------
  state.stamps ||= {};
  const STAMPS = [
    ["arch", "Arctic Circle", 60.2, 36.3, 0x3da9ff], ["office", "Santa Claus Office", 53.2, 31.6, 0xffd25e], ["post", "Main Post Office", 82.4, 31.0, 0xff4d4d],
    ["kota", "Kota", 34.6, 44.2, 0xfb923c], ["farm", "Reindeer farm", 20.6, 26.4, 0xd9a066], ["kennel", "Husky kennel", 93.6, 34.6, 0x93c5fd],
    ["icebar", "Ice bar", 71, 58.6, 0x7cc8ff], ["igloo", "Glass igloos", 45.2, 85.2, 0xc4b5fd],
  ];
  const stampCount = () => STAMPS.filter((s) => state.stamps[s[0]]).length;
  for (const [id, name, x, z, col] of STAMPS) {
    b.box(0.14, 1.0, 0.14, x, 0.5, z, M.logDark);
    b.box(0.6, 0.08, 0.45, x, 1.04, z, M.log);
    b.box(0.22, 0.18, 0.22, x, 1.17, z, c.glowMat(col, 1.6));
    b.geo(new THREE.ConeGeometry(0.42, 0.3, 4).rotateY(Math.PI / 4).translate(x, 1.62, z), M.red);
    b.box(0.05, 0.35, 0.05, x - 0.25, 1.38, z, M.logDark);
    b.box(0.05, 0.35, 0.05, x + 0.25, 1.38, z, M.logDark);
    c.block(ST, { x, z, r: 0.25 });
    c.activity({
      name: `Passport stamp · ${name}`, role: "Arctic Passport", station: ST, verb: "Stamp your passport:", parent: root, x, z: z + 0.3,
      use() {
        if (state.stamps[id]) return c.pop("📘", `Already stamped: ${name}`, `${stampCount()}/8 stamps. Find the other stamp posts (red roofs).`, 2600);
        state.stamps[id] = 1;
        c.save();
        c.sfx("thud");
        setTimeout(() => c.sfx("pop"), 120);
        const n = stampCount();
        if (n === 1) c.pop("📘", "Arctic Passport", "Your free Arctic Passport! Collect all 8 stamps around the village (look for the red-roofed posts).", 4500);
        if (n >= 8) c.complete("passport", "Arctic Passport complete!", 12, "All 8 stamps. You've seen every corner of Santa's village.");
        else c.pop("📘", `Stamp ${n}/8 · ${name}`, STAMPS.filter((s) => !state.stamps[s[0]]).map((s) => s[1]).slice(0, 3).join(" · ") + " still to go", 2800);
        c.refreshBar();
      },
    });
  }
  c.activity({ id: "passport", name: "Arctic Passport", station: ST, icon: "📘", desc: "Collect 8 stamps: the red-roofed posts all over the village", x: 53.2, z: 31.6, mesh: new THREE.Object3D(), enabled: () => false });

  // ---------- Santa's lost mitten (quest) ----------
  const mitten = new THREE.Group();
  const mm = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.2, 4, 8), c.mat(0xdc2626));
  mm.position.y = 0.2;
  mm.rotation.z = Math.PI / 2;
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.1, 3, 6), c.mat(0xdc2626));
  thumb.position.set(0.05, 0.3, 0.16);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.05, 6, 12), M.white);
  cuff.position.set(-0.26, 0.2, 0);
  cuff.rotation.y = Math.PI / 2;
  const mGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), c.glowMat(0xffd25e, 2.5));
  mGlow.position.y = 1.1;
  mitten.add(mm, thumb, cuff, mGlow);
  mitten.position.set(98, 0.05, 77.6);
  mitten.visible = false;
  root.add(mitten);
  // turn the Joulupukki at the lodge (from christmas.js) into the quest giver
  let santaHooked = false;
  function hookSanta() {
    const s = world.things.find((t) => t.name === "Joulupukki");
    if (!s) return;
    santaHooked = true;
    s.kind = "activity";
    s.verb = "Talk to";
    s.use = () => {
      const q = state.quests.mitten;
      if (q === "done") return c.pop("🎅", "Joulupukki", "Ho ho! My hands are toasty. Enjoy the elf hat, it suits you.", 4000);
      if (q === "found") {
        state.quests.mitten = "done";
        state.items.mitten = 0;
        state.items.elfhat = 1;
        c.save();
        giveElfHat();
        c.complete("mitten", "Santa's mitten returned!", 15, "Joulupukki gives you a real elf hat.");
        return;
      }
      state.quests.mitten = "asked";
      c.save();
      mitten.visible = true;
      c.pop("🎅", "Joulupukki", "Ho ho… oh no. I dropped my left mitten when Rudolph took that sharp turn over the river. Could you find it? Look on the ice, far to the east.", 7000);
    };
    c.activity({ id: "mitten", name: "Santa's mitten", station: ST, icon: "🧤", desc: "Help Joulupukki (by the lodge path) find his lost mitten", x: s.mesh.position.x, z: s.mesh.position.z, mesh: new THREE.Object3D(), enabled: () => false });
  }
  function giveElfHat() {
    const pl = world.player;
    const old = pl.children.find((o) => o.userData?.xmasHat);
    if (old) old.visible = false;
    if (pl.userData.elfHat) return;
    const hat = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.55, 14), c.mat(0x16a34a));
    cone.position.set(0, 0.27, 0);
    cone.rotation.z = -0.25;
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 16), c.mat(0xdc2626));
    brim.rotation.x = Math.PI / 2;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), c.mat(0xfacc15, { metalness: 0.8, roughness: 0.2 }));
    bell.position.set(0.15, 0.52, 0);
    hat.add(cone, brim, bell);
    hat.position.y = 1.64;
    pl.add(hat);
    pl.userData.elfHat = hat;
  }
  if (state.items.elfhat) setTimeout(giveElfHat, 1500);
  c.onUpdate((dt, t, st) => {
    if (!santaHooked) hookSanta();
    if (st !== ST) return;
    mitten.visible = state.quests.mitten === "asked";
    mGlow.rotation.y = t * 3;
    const p = world.player.position;
    if (mitten.visible && !c.busy() && Math.hypot(p.x - mitten.position.x, p.z - mitten.position.z) < 1.4) {
      state.quests.mitten = "found";
      state.items.mitten = 1;
      c.save();
      mitten.visible = false;
      c.sfx("found");
      c.pop("🧤", "Found Santa's mitten!", "Bring it back to Joulupukki by the lodge.", 5000);
    }
  });

  // ---------- main lit paths ----------
  pathStrip(86, 89, 36, 38.5);
  for (const [x, z] of [[24, 22], [36.5, 30], [89, 39.5], [100, 34], [12, 54], [-6, 58.5], [20, 60], [92, 58], [57, 19], [65, 19]]) lantern(x, z);

  // ---------- forest: pines, spruces and birches everywhere that isn't a place ----------
  zone(-32, 125, 14, 22); // keep the lodge path and platform edge clear
  zone(KO.x - 5, KO.x + 5, KO.z - 6, KO.z + 6);
  zone(16, 30, 22, 62); // sleigh lane
  zone(-10, 20, 52, 66);
  zone(82, 100, 50, 66); // snowmobile yard + sauna
  const trees = { pine: [], spruce: [], birch: [] };
  const all = [];
  let guard = 0;
  while (all.length < 230 && guard++ < 8000) {
    const x = LAP.x0 - 6 + Math.random() * (LAP.x1 - LAP.x0 + 12);
    const z = LAP.z0 + 6 + Math.random() * (LAP.z1 - LAP.z0);
    const inside = x > LAP.x0 && x < LAP.x1 && z < LAP.z1;
    if (inside && zones.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) continue;
    if (inside && gates.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 5)) continue;
    if (inside && ramps.some((r) => Math.hypot(r.x - x, r.z - z) < 7)) continue;
    if (inside && sleighPath && [...Array(40)].some((_, i) => { const q = sleighPath.pointAt((i / 40) * sleighPath.length); return Math.hypot(q.x - x, q.z - z) < 3; })) continue;
    if (all.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.6)) continue;
    const r = Math.random();
    const kind = r < 0.5 ? "pine" : r < 0.8 ? "spruce" : "birch";
    const t = [x, z, 0.8 + Math.random() * 0.9];
    all.push(t);
    trees[kind].push(t);
  }
  // a denser wall of forest around the edges closes the map naturally
  for (let x = LAP.x0 - 4; x <= LAP.x1 + 4; x += 3.2) for (const z of [LAP.z1 + 2 + Math.random() * 2, LAP.z1 + 6 + Math.random() * 3]) trees[Math.random() < 0.5 ? "pine" : "spruce"].push([x, z, 1 + Math.random() * 0.8]);
  for (let z = LAP.z0 + 2; z <= LAP.z1 + 8; z += 3.2) for (const x of [LAP.x0 - 2.5, LAP.x1 + 2.5]) trees[Math.random() < 0.5 ? "pine" : "spruce"].push([x, z, 1 + Math.random() * 0.8]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3();
  const inst = (geo, m, list, place) => {
    const im = new THREE.InstancedMesh(geo, m, list.length);
    list.forEach((t, i) => { const [p, s] = place(t); im.setMatrixAt(i, m4.compose(p, q, s)); });
    im.castShadow = false;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    root.add(im);
  };
  // pines: a trunk with two crowns and a snow cap
  inst(new THREE.CylinderGeometry(0.14, 0.2, 1.6, 6), M.trunk, trees.pine, ([x, z, s]) => [new V3(x, 0.8 * s, z), sc.set(s, s, s).clone()]);
  inst(new THREE.ConeGeometry(1.1, 2.6, 7), M.pine, trees.pine, ([x, z, s]) => [new V3(x, 2.4 * s, z), sc.set(s, s, s).clone()]);
  inst(new THREE.ConeGeometry(1.1, 2.6, 7), M.pine, trees.pine, ([x, z, s]) => [new V3(x, 3.6 * s, z), sc.set(s * 0.75, s * 0.75, s * 0.75).clone()]);
  inst(new THREE.ConeGeometry(0.7, 1.0, 7), M.snow, trees.pine, ([x, z, s]) => [new V3(x, 4.5 * s, z), sc.set(s * 0.6, s * 0.6, s * 0.6).clone()]);
  // Lapland spruces: tall and narrow (built for heavy snow), four tiers with snow on each
  for (let i = 0; i < 4; i++) {
    inst(new THREE.ConeGeometry(0.75 - i * 0.14, 1.7, 8), M.spruce, trees.spruce, ([x, z, s]) => [new V3(x, (0.9 + i * 1.15) * s, z), sc.set(s, s, s).clone()]);
    inst(new THREE.ConeGeometry(0.6 - i * 0.12, 0.55, 8), M.snow, trees.spruce, ([x, z, s]) => [new V3(x, (1.5 + i * 1.15) * s, z), sc.set(s, s, s).clone()]);
  }
  // birches: white trunks, frosty bare crowns
  inst(new THREE.CylinderGeometry(0.09, 0.13, 4, 6), M.birch, trees.birch, ([x, z, s]) => [new V3(x, 2 * s, z), sc.set(s, s, s).clone()]);
  inst(new THREE.SphereGeometry(0.8, 9, 7), c.mat(0xe3eaf2, { roughness: 1 }), trees.birch, ([x, z, s]) => [new V3(x, 4.2 * s, z), sc.set(s, s * 1.5, s).clone()]);
  inst(new THREE.SphereGeometry(0.55, 8, 6), c.mat(0x9a8a7a, { roughness: 1 }), trees.birch, ([x, z, s]) => [new V3(x + 0.35 * s, 3.4 * s, z + 0.2 * s), sc.set(s, s * 1.2, s).clone()]);
  for (const [x, z, s] of all) { c.block(ST, { x, z, r: 0.5 * s }); c.driveBlock(ST, { x, z, r: 0.7 * s }); }
  // snow-covered bushes and drifts
  const bushes = [];
  for (let k = 0; k < 60; k++) {
    const x = LAP.x0 + Math.random() * (LAP.x1 - LAP.x0), z = LAP.z0 + 4 + Math.random() * (LAP.z1 - LAP.z0 - 4);
    if (zones.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) continue;
    bushes.push([x, z, 0.4 + Math.random() * 0.5]);
  }
  inst(new THREE.SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.snow, bushes, ([x, z, s]) => [new V3(x, 0, z), sc.set(s * 1.4, s, s * 1.2).clone()]);

  // ---------- visitors ----------
  const areas = [{ x0: 52, x1: 86, z0: 31.5, z1: 47 }, { x0: 38, x1: 52, z0: 31.5, z1: 37 }, { x0: 26, x1: 88, z0: 58.2, z1: 62 }, { x0: 21, x1: 28, z0: 24, z1: 40 }, { x0: 90, x1: 104, z0: 35, z1: 42 }, { x0: 20, x1: 62, z0: 81.5, z1: 85.5 }];
  const parkas = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x7c3aed, 0x0f766e, 0xbe185d];
  for (let k = 0; k < 14; k++) c.walker(root, ST, areas, parkas[k % parkas.length]);
  // a couple of elves in green at the workshop, and a Sámi family on the square
  for (const [x, z] of [[60.2, 58.6], [66.4, 58.4]]) {
    const e = c.person(0x15803d);
    e.scale.setScalar(0.72);
    e.position.set(x, 0, z);
    e.rotation.y = Math.PI / 2;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 10), c.mat(0xdc2626));
    hat.position.y = 1.85;
    hat.rotation.z = 0.3;
    e.add(hat);
    root.add(e);
    c.block(ST, { x, z, r: 0.3 });
  }
  const sf = sami(c.person(0x1d4ed8));
  sf.position.set(60, 0, 44);
  sf.rotation.y = 2.4;
  root.add(sf);
  c.block(ST, { x: 60, z: 44, r: 0.35 });
  thing("Sámi herder", "Poromies · reindeer herder", sf, "Buorre beaivi! I'm Sámi, from up north in Inari. My family has herded reindeer for generations. Try the suopunki (lasso) west of the farm, and have a makkara in the kota.");

  // ---------- hidden tonttu ----------
  c.tonttu("r-farm", ST, root, -27.6, 0, 49.6, 0.6);
  c.tonttu("r-hut", ST, root, 50, 0, 69.2, 0);
  c.tonttu("r-laavu", ST, root, -22.4, 0, 57.6, 0.4);
  c.tonttu("r-post", ST, root, 85, 0, 21.0, -0.8);
  c.tonttu("r-kennel", ST, root, 124, 0, 20.5, -1.4);
  c.tonttu("r-kota", ST, root, 28.6, 0, 37.4, 0.8);
  c.tonttu("r-igloo", ST, root, 61.6, 0, 92.6, -0.5);
  c.tonttu("r-ice", ST, root, 83.8, 0, 93.2, 0.3);

  // ---------- Kenney Holiday Kit props (CC0), loaded in the background ----------
  const prop = (name, x, z, size, { ry = 0, axis = "y", r = 0, y = 0 } = {}) => {
    place(root, HOLIDAY(name), { x, y, z, ry, fit: { axis, size }, onLoad: (m) => m.traverse((o) => { if (o.isMesh) o.castShadow = false; }) });
    if (r) blockBoth({ x, z, r }, 0.3);
  };
  // decorated trees flanking the village gate
  prop("tree-decorated-snow", 55.2, 19.2, 3.6, { r: 0.9 });
  prop("tree-decorated-snow", 66.8, 19.0, 3.6, { r: 0.9 });
  // benches around the square, presents under the lit spruce
  prop("bench", 52, 44.5, 1.8, { axis: "x", r: 0.6 });
  prop("bench", 70, 44.5, 1.8, { axis: "x", r: 0.6 });
  prop("bench", 40.5, 38, 1.8, { axis: "x", ry: Math.PI / 2, r: 0.6 });
  prop("present-a-cube", 84.4, 44.2, 0.55);
  prop("present-b-round", 87.6, 44.0, 0.5);
  prop("present-a-rectangle", 85.8, 44.6, 0.45, { ry: 0.5 });
  // gingerbread people at the gingerbread shop, candy canes along its path
  prop("gingerbread-man", 45.6, 57.8, 1.5, { r: 0.4 });
  prop("gingerbread-woman", 51.4, 57.8, 1.5, { r: 0.4 });
  for (const z of [49.5, 52, 54.5]) { prop("candy-cane-red", 53.2, z, 1.0); prop("candy-cane-green", 56.8, z, 1.0); }
  // nutcracker guards at the elf workshop, presents by the door
  prop("nutcracker", 58.6, 57.6, 1.9, { r: 0.4 });
  prop("nutcracker", 67.4, 57.6, 1.9, { r: 0.4 });
  prop("present-b-round", 61.8, 57.4, 0.45);
  prop("present-a-cube", 64.4, 57.5, 0.5, { ry: 0.4 });
  // wreaths on the doors
  prop("wreath-decorated", 47.5, 30.75, 0.6, { axis: "x", y: 1.4 });
  prop("wreath-decorated", 78, 29.68, 0.7, { axis: "x", y: 2.55 });
  // snowmen and sleds by the igloos and the laavu, snow piles along the river bank
  prop("snowman-hat", 64.5, 86.5, 1.7, { r: 0.5 });
  prop("snowman", -14.5, 63.5, 1.5, { r: 0.5 });
  prop("sled", 26.5, 84.5, 1.4, { axis: "z", ry: 0.4 });
  prop("sled-long", 104, 40, 2.4, { axis: "z", ry: -0.3, r: 0.8 });
  for (const [x, z] of [[-24, 64.5], [12, 64.8], [70, 64.6], [100, 64.8], [8, 80.5], [96, 81]]) prop("snow-pile", x, z, 2.2, { axis: "x" });
  prop("rocks-large", 116, 80.5, 2.2, { axis: "x", r: 1 });
  prop("lantern", 44.2, 31.6, 1.1);
  prop("lantern", 80.4, 31.0, 1.1);

  for (const o of root.children) if (!preChildren.has(o)) o.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  b.flush(false); // merge all the static pieces into a few meshes (no shadows: it's the polar night)
}
