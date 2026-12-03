// Helsinki around the Central Station, before you board. Layout follows the real place:
// Rautatientori east of the station with the winter ice rink (Jääpuisto) and the National Theatre,
// Elielinaukio to the west with the post office building and buses, Kaivokatu with trams in front,
// then a lit pedestrian street down to a snowy esplanade park with a bandstand.
// +z is south (toward the camera), +x is east.
import { place, HOLIDAY, TRANSPORT } from "./models.js";

export function buildHelsinkiTown(c) {
  const { THREE, H, state } = c;
  const world = c.world;
  const ST = "helsinki";
  const root = H.helsinki.root;
  const { cx, zFront } = H.helsinkiBox;
  const b = c.batcher(root);
  const M = {
    pave: c.mat(0xcfd5dc, { roughness: 1 }),
    road: c.mat(0x4b5260, { roughness: 0.95 }),
    curb: c.mat(0x9aa3ad),
    snow: c.mat(0xf4f7fb, { roughness: 1 }),
    rail: c.mat(0x8b9097, { metalness: 0.7, roughness: 0.35 }),
    dark: c.mat(0x1f2937),
    wood: c.mat(0x8b5a2b),
    red: c.mat(0xb91c1c),
    green: c.mat(0x14532d),
    white: c.mat(0xf8fafc),
    granite: c.mat(0x8d8d88, { roughness: 0.95 }),
    copper: c.mat(0x5fa58c, { roughness: 0.55, metalness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9cc8e8, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.45 }),
    ice: new THREE.MeshStandardMaterial({ color: 0xcfe9ff, roughness: 0.08, metalness: 0.15 }),
    lamp: c.glowMat(0xffe7b0, 1.6),
  };

  // ---------- walkable areas & ground ----------
  const WEST = { x0: -40, x1: 2.2, z0: 2.6, z1: 22 };
  const EAST = { x0: 27.6, x1: 90, z0: 2.6, z1: 22 };
  const SOUTH = { x0: -40, x1: 90, z0: 20, z1: 80 };
  for (const r of [WEST, EAST, SOUTH]) c.walk(ST, r);
  c.clear(ST, { x0: -60, x1: 110, z0: 0, z1: 100 });
  // the town sits on a raised slab (the countryside ground is 2 m lower)
  const slab = new THREE.Mesh(new THREE.BoxGeometry(150, 2.1, 98), M.pave);
  slab.position.set(25, -1.15, 51.2);
  slab.receiveShadow = true;
  root.add(slab);
  // Kaivokatu: road, curbs, tram rails
  b.box(150, 0.04, 9, 25, -0.02, 28.5, M.road);
  for (const z of [23.9, 33.1]) b.box(150, 0.14, 0.3, 25, 0.05, z, M.curb);
  for (const z of [27.3, 29.7]) for (const dz of [-0.72, 0.72]) b.box(150, 0.05, 0.08, 25, 0.03, z + dz, M.rail);
  // zebra crossing in front of the station
  for (let k = 0; k < 9; k++) b.box(0.6, 0.02, 8.6, cx - 4 + k * 1.0, 0.02, 28.5, M.white);
  // snow piles along the curbs
  for (let k = 0; k < 16; k++) {
    const g = new THREE.SphereGeometry(0.6 + Math.random() * 0.5, 8, 6);
    g.scale(1.6, 0.45, 1);
    g.translate(-36 + k * 8 + Math.random() * 3, 0.05, k % 2 ? 23.3 : 33.7);
    b.geo(g, M.snow);
  }
  // railings between the squares and the tracks
  for (const [x0, x1] of [[WEST.x0, WEST.x1], [EAST.x0, EAST.x1]]) {
    b.box(x1 - x0, 0.06, 0.06, (x0 + x1) / 2, 1.0, 2.45, M.dark);
    for (let x = x0; x <= x1; x += 2) b.box(0.06, 1.0, 0.06, x, 0.5, 2.45, M.dark);
  }

  // ---------- buildings ----------
  const facades = {
    cream: c.facadeMaterials("#e9dcc0", "#6b5a3e", 1),
    ochre: c.facadeMaterials("#d9a35b", "#5b3a1e", 2),
    grey: c.facadeMaterials("#a9adb3", "#2d3440", 3),
    brick: c.facadeMaterials("#9c4f3c", "#3a1c14", 4),
    granite: c.facadeMaterials("#8d8d88", "#2a2a28", 5),
  };
  const roofM = c.mat(0x3a3f47);
  function building(x0, x1, z0, z1, h, facade, name, signZ = "front") {
    const w = x1 - x0, d = z1 - z0;
    const m = new THREE.Mesh(c.facadeBox(w, h, d), facade);
    m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    b.box(w + 0.6, 0.5, d + 0.6, (x0 + x1) / 2, h + 0.25, (z0 + z1) / 2, roofM);
    c.block(ST, { x0, x1, z0, z1 });
    c.driveBlock(ST, { x0: x0 - 0.6, x1: x1 + 0.6, z0: z0 - 0.6, z1: z1 + 0.6 });
    c.mapShape(ST, { x0, x1, z0, z1, color: "#4b5563", label: name, labelColor: "#e5e7eb" });
    if (name && signZ) {
      const s = c.textSign(name, Math.min(w - 2, name.length * 0.9 + 2), 1.1, { bg: "#0b1730", fg: "#f8e7b0" });
      if (signZ === "front") s.position.set((x0 + x1) / 2, Math.min(h - 1.5, 6.5), z1 + 0.03);
      else { s.position.set(x0 - 0.03, Math.min(h - 1.5, 6.5), (z0 + z1) / 2); s.rotation.y = -Math.PI / 2; }
      root.add(s);
    }
    return m;
  }
  // west: the post office building, a block of granite and brick
  building(-40, -20, 3, 19, 16, facades.brick, "POSTITALO", "east");
  // south of Kaivokatu
  building(-38, -6, 36.5, 58, 15, facades.cream, "TAVARATALO");
  building(-2, 24, 36.5, 56, 19, facades.ochre, "HOTELLI REVONTULI");
  building(46, 82, 36.5, 56, 13, facades.grey, "ATENEUM");
  // east: the National Theatre
  building(73, 89, 3, 17, 14, facades.granite, "KANSALLISTEATTERI", "west");
  // a far row that closes the map
  for (const [x0, x1, h, f] of [[-40, -12, 17, "ochre"], [-10, 20, 14, "cream"], [22, 52, 18, "brick"], [54, 88, 15, "grey"]]) building(x0, x1, 82, 92, h, facades[f], "");
  for (const [z0, z1, h, f] of [[20, 50, 16, "cream"], [52, 80, 13, "ochre"]]) { building(91, 100, z0, z1, h, facades[f], ""); building(-50, -41, z0, z1, h, facades[f], ""); }

  // Ateneum: columns, steps and a banner
  for (let k = 0; k < 8; k++) b.cyl(0.38, 0.42, 8, 52 + k * 3.4, 4, 56.6, M.white, 14);
  b.box(30, 0.5, 2, 64, 0.25, 57.4, M.granite);
  b.box(30, 1.2, 2.4, 64, 8.6, 57, M.white);
  // theatre steps and lanterns
  b.box(1.6, 0.35, 6, 72.2, 0.17, 10, M.granite);
  for (const z of [6.6, 13.4]) { b.cyl(0.07, 0.07, 3.2, 72.3, 1.6, z, M.dark); b.geo(new THREE.SphereGeometry(0.28, 10, 8).translate(72.3, 3.3, z), M.lamp); }

  // ---------- street furniture: lamps, benches, trees with lights ----------
  const lampPos = [];
  for (let x = -36; x <= 86; x += 10) lampPos.push([x, 23.5], [x + 5, 33.5]);
  for (let x = -34; x <= 84; x += 12) lampPos.push([x, 61.5], [x, 78.5]);
  for (const [x, z] of lampPos) {
    b.cyl(0.06, 0.09, 4.2, x, 2.1, z, M.dark, 8);
    b.box(0.6, 0.06, 0.06, x + 0.25, 4.15, z, M.dark);
    b.geo(new THREE.SphereGeometry(0.2, 10, 8).translate(x + 0.5, 4.0, z), M.lamp);
  }
  // Keskuskatu: the pedestrian street with Christmas lights strung across (like Aleksanterinkatu)
  b.box(16, 0.03, 4, 35, 0.02, 58, c.mat(0xb7bec8));
  const starM = c.glowMat(0xffd88a, 1.8);
  for (let z = 37; z <= 60; z += 3.5) {
    const pts = [];
    for (let k = 0; k <= 10; k++) {
      const x = 25.5 + k * 1.9;
      pts.push(new THREE.Vector3(x, 6.2 - Math.sin((k / 10) * Math.PI) * 0.8, z));
    }
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x334155 })));
    for (const p of pts.slice(1, -1)) {
      const s = new THREE.OctahedronGeometry(0.09, 0);
      s.translate(p.x, p.y - 0.25, p.z);
      b.geo(s, starM);
    }
  }
  // Esplanadi: two rows of lit trees, paths, benches
  b.box(128, 0.03, 4, 25, 0.02, 70, c.mat(0xe7ecf2));
  const treeG = [];
  for (let x = -34; x <= 84; x += 6) for (const z of [64.5, 75.5]) treeG.push([x + (z > 70 ? 3 : 0), z]);
  const trunkM = c.mat(0x4a3424);
  const lightsM = c.glowMat(0xffd27a, 1.8);
  for (const [x, z] of treeG) {
    b.cyl(0.12, 0.18, 3.2, x, 1.6, z, trunkM, 7);
    // bare winter linden, the branches wrapped in warm fairy lights
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const g = new THREE.CylinderGeometry(0.03, 0.06, 2.0, 5);
      g.translate(0, 1, 0);
      g.rotateZ(0.7);
      g.rotateY(a);
      g.translate(x, 2.9, z);
      b.geo(g, trunkM);
      for (let j = 1; j <= 3; j++) {
        const s = new THREE.SphereGeometry(0.06, 5, 4);
        s.translate(x + Math.cos(a) * j * 0.45, 2.9 + j * 0.42, z - Math.sin(a) * j * 0.45);
        b.geo(s, lightsM);
      }
    }
    c.block(ST, { x, z, r: 0.45 });
  }
  for (let x = -30; x <= 80; x += 12) { b.box(1.8, 0.45, 0.5, x, 0.45, 67.2, M.wood); b.box(1.8, 0.5, 0.08, x, 0.85, 66.95, M.wood); }
  c.mapShape(ST, { x0: -40, x1: 90, z0: 62, z1: 79, color: "rgba(147,197,253,.25)", label: "ESPLANADI", labelColor: "#e5e7eb" });
  c.mapShape(ST, { x0: -40, x1: 90, z0: 24, z1: 33, color: "#3f4652", label: "KAIVOKATU", labelColor: "#cbd5e1" });

  // frozen fountain in the park
  b.cyl(2.2, 2.4, 0.6, 62, 0.3, 70, M.granite, 24);
  b.cyl(2.0, 2.0, 0.05, 62, 0.62, 70, M.ice, 24);
  b.cyl(0.25, 0.35, 1.6, 62, 1.4, 70, M.granite, 10);
  c.block(ST, { x: 62, z: 70, r: 2.6 });

  // ---------- Elielinaukio: buses, taxi, shelter ----------
  function bus(x, z, color) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(11, 2.8, 2.5), c.mat(color, { roughness: 0.5 }));
    body.position.y = 1.7;
    const win = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.9, 2.52), M.glass);
    win.position.y = 2.3;
    g.add(body, win);
    for (const wx of [-3.6, 3.6]) for (const wz of [-1.2, 1.2]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14).rotateX(Math.PI / 2), M.dark);
      w.position.set(wx, 0.5, wz);
      g.add(w);
    }
    const sign = c.textSign("RAUTATIENTORI", 2.2, 0.35, { bg: "#111", fg: "#ffb020" });
    sign.position.set(-5.51, 2.85, 0);
    sign.rotation.y = -Math.PI / 2;
    g.add(sign);
    g.position.set(x, 0, z);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.add(g);
    const boxParts = [...g.children];
    place(g, TRANSPORT("Bus"), { fit: { axis: "x", size: 11 }, onLoad: () => boxParts.forEach((o) => o !== sign && (o.visible = false)) });
    c.block(ST, { x0: x - 5.5, x1: x + 5.5, z0: z - 1.25, z1: z + 1.25 });
    c.driveBlock(ST, { x0: x - 6, x1: x + 6, z0: z - 1.8, z1: z + 1.8 });
    return g;
  }
  bus(-11, 6, 0x2563eb);
  bus(-11, 11.5, 0x2563eb);
  b.box(6, 0.1, 2, -11, 2.6, 16.2, M.glass);
  for (const x of [-13.8, -8.2]) b.cyl(0.05, 0.05, 2.6, x, 1.3, 16.9, M.dark);
  c.mapShape(ST, { x0: -18, x1: -4, z0: 4, z1: 14, color: "#2563eb", label: "BUS", labelColor: "#fff" });

  // ---------- Kaivokatu traffic: trams and cars ----------
  // one tram loops east on the north track and back west on the south track, stopping at two stops
  const TRAM_X0 = -38, TRAM_X1 = 88, ZE = 27.3, ZW = 29.7;
  const loopLen = 2 * (TRAM_X1 - TRAM_X0) + 2 * (ZW - ZE);
  const loopAt = (s) => {
    s = ((s % loopLen) + loopLen) % loopLen;
    const L1 = TRAM_X1 - TRAM_X0, L2 = ZW - ZE;
    if (s < L1) return { x: TRAM_X0 + s, z: ZE, rot: Math.PI / 2 };
    s -= L1;
    if (s < L2) return { x: TRAM_X1, z: ZE + s, rot: 0 };
    s -= L2;
    if (s < L1) return { x: TRAM_X1 - s, z: ZW, rot: -Math.PI / 2 };
    s -= L1;
    return { x: TRAM_X0, z: ZW - s, rot: Math.PI };
  };
  const stops = [
    { name: "Rautatieasema", s: 10 - TRAM_X0, shelter: [10, 23.3] },
    { name: "Ateneum", s: 66 - TRAM_X0, shelter: [66, 23.3] },
    { name: "Ateneum", s: TRAM_X1 - TRAM_X0 + (ZW - ZE) + (TRAM_X1 - 66), shelter: [66, 33.8] },
    { name: "Rautatieasema", s: TRAM_X1 - TRAM_X0 + (ZW - ZE) + (TRAM_X1 - 10), shelter: [10, 33.8] },
  ];
  for (const s of stops) {
    const [x, z] = s.shelter;
    b.box(4, 0.08, 1.4, x, 2.5, z, M.glass);
    b.box(4, 2.3, 0.05, x, 1.2, z + (z < 28 ? -0.65 : 0.65), M.glass);
    for (const dx of [-1.9, 1.9]) b.cyl(0.05, 0.05, 2.5, x + dx, 1.25, z + (z < 28 ? -0.6 : 0.6), M.dark);
    const sign = c.textSign(`🚋 ${s.name}`, 1.8, 0.4, { bg: "#14532d", fg: "#fff", font: "bold 60px system-ui" });
    sign.position.set(x + 2.2, 2.9, z);
    root.add(sign);
  }
  const tram = new THREE.Group();
  const tramGreen = c.mat(0x15803d, { roughness: 0.5 }), tramCream = c.mat(0xf2e8cf, { roughness: 0.5 });
  const tb = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.2, 14), tramGreen);
  tb.position.y = 0.95;
  const tt = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.25, 14), tramCream);
  tt.position.y = 2.15;
  const tw = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.9, 13.4), M.glass);
  tw.position.y = 2.1;
  const troof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 13.6), c.mat(0x9ca3af));
  troof.position.y = 2.9;
  const panto = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 1.2), M.dark);
  panto.position.set(0, 3.5, 0);
  panto.rotation.x = 0.5;
  const tsign = c.textSign("9 · PASILA", 1.8, 0.3, { bg: "#111", fg: "#ffb020" });
  tsign.position.set(0, 2.65, 7.01);
  tram.add(tb, tt, tw, troof, panto, tsign);
  tram.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  root.add(tram);
  // overhead wire
  for (const z of [ZE, ZW]) root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(TRAM_X0 - 5, 4.0, z), new THREE.Vector3(TRAM_X1 + 5, 4.0, z)]), new THREE.LineBasicMaterial({ color: 0x334155 })));
  const tramState = { s: 0, wait: 0, stopIdx: -1, served: -1, speed: 0, rider: false, dest: null };
  const nextStop = () => {
    // the stop we just served doesn't count as "next" (that bug made the tram roll through every stop)
    const fwd = stops.map((st, i) => ({ i, d: ((st.s - tramState.s) % loopLen + loopLen) % loopLen })).filter((o) => o.i !== tramState.served).sort((a, b2) => a.d - b2.d);
    return fwd[0];
  };
  for (const [i, st] of stops.entries()) {
    c.activity({
      name: `Tram stop · ${st.name}`, role: "Line 9", station: ST, verb: "Ride the tram from", icon: "🚋", id: i === 0 ? "tram" : undefined,
      desc: "Hop on the green tram along Kaivokatu", x: st.shelter[0], z: st.shelter[1], parent: root,
      use() {
        if (tramState.stopIdx !== i || tramState.wait <= 0.3) {
          const n = nextStop();
          const eta = n ? Math.round((((stops[i].s - tramState.s) % loopLen + loopLen) % loopLen) / 7) : "?";
          c.pop("🚋", "The tram is on its way", `Next tram here in about ${eta} s. Wait by the shelter.`, 2600);
          return;
        }
        // board: ride to the next stop
        tramState.rider = true;
        const dest = stops[(i + 1) % stops.length];
        tramState.dest = (i + 1) % stops.length;
        c.setBusy("ride-tram");
        world.player.visible = false;
        c.sfx("bell");
        c.setPanel(`<b>🚋 Tram 9</b><small>Next stop: ${dest.name} · enjoy Kaivokatu</small>`);
      },
    });
  }
  // cars: a couple of taxis and a delivery van circling Kaivokatu; they stop for you
  const cars = [];
  const carColors = [0xfacc15, 0xf8fafc, 0xdc2626, 0x111827];
  const CAR_LOOP = { x0: -45, x1: 95, zE: 25.2, zW: 31.8 };
  const carLoopLen = 2 * (CAR_LOOP.x1 - CAR_LOOP.x0) + 2 * (CAR_LOOP.zW - CAR_LOOP.zE);
  const carAt = (s) => {
    s = ((s % carLoopLen) + carLoopLen) % carLoopLen;
    const L1 = CAR_LOOP.x1 - CAR_LOOP.x0, L2 = CAR_LOOP.zW - CAR_LOOP.zE;
    if (s < L1) return { x: CAR_LOOP.x0 + s, z: CAR_LOOP.zE, rot: Math.PI / 2 };
    s -= L1;
    if (s < L2) return { x: CAR_LOOP.x1, z: CAR_LOOP.zE + s, rot: 0 };
    s -= L2;
    if (s < L1) return { x: CAR_LOOP.x1 - s, z: CAR_LOOP.zW, rot: -Math.PI / 2 };
    s -= L1;
    return { x: CAR_LOOP.x0, z: CAR_LOOP.zW - s, rot: Math.PI };
  };
  for (let k = 0; k < 4; k++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 4.2), c.mat(carColors[k], { roughness: 0.35, metalness: 0.3 }));
    body.position.y = 0.65;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2.2), M.glass);
    cab.position.set(0, 1.25, -0.2);
    g.add(body, cab);
    for (const wx of [-0.85, 0.85]) for (const wz of [-1.3, 1.3]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.25, 12).rotateZ(Math.PI / 2), M.dark);
      w.position.set(wx, 0.33, wz);
      g.add(w);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.add(g);
    const parts = [...g.children];
    const kind = ["Taxi", "Ambulance", "Taxi", "Taxi"][k];
    place(g, TRANSPORT(kind), { fit: { axis: "z", size: kind === "Ambulance" ? 5.6 : 4.3 }, onLoad: () => parts.forEach((o) => (o.visible = false)) });
    cars.push({ g, s: (k * carLoopLen) / 4, speed: 8 });
  }

  // ---------- Rautatientori: the ice rink (Jääpuisto) ----------
  const RINK = { x: 52, z: 10.5, rx: 10, rz: 5 };
  const inRink = (x, z, m = 0) => ((x - RINK.x) / (RINK.rx - m)) ** 2 + ((z - RINK.z) / (RINK.rz - m)) ** 2 < 1;
  const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 48), M.ice);
  ice.rotation.x = -Math.PI / 2;
  ice.scale.set(RINK.rx, RINK.rz, 1);
  ice.position.set(RINK.x, 0.025, RINK.z);
  ice.receiveShadow = true;
  root.add(ice);
  // boards around the rink, with a gap on the west side
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI) < 0.22 || Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) + Math.PI) < 0.22) continue;
    const x = RINK.x + Math.cos(a) * (RINK.rx + 0.15), z = RINK.z + Math.sin(a) * (RINK.rz + 0.15);
    b.box(1.05, 0.55, 0.1, x, 0.28, z, k % 2 ? M.white : M.red, -a + Math.PI / 2);
    c.block(ST, { x, z, r: 0.42 }); // the boards: you get onto the ice through the gate (west side)
  }
  // string lights over the rink
  for (let k = 0; k < 5; k++) {
    const pts = [];
    for (let j = 0; j <= 16; j++) {
      const x = RINK.x - RINK.rx + (j / 16) * RINK.rx * 2;
      pts.push(new THREE.Vector3(x, 4.2 - Math.sin((j / 16) * Math.PI) * 0.7, RINK.z - RINK.rz + 1 + k * 2));
    }
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x334155 })));
    const cols = [0xff3b3b, 0xffc83d, 0x34d399, 0x60a5fa];
    pts.forEach((p, j) => b.geo(new THREE.SphereGeometry(0.09, 6, 5).translate(p.x, p.y - 0.12, p.z), c.glowMat(cols[(j + k) % 4], 2.2)));
  }
  for (const x of [RINK.x - RINK.rx - 0.4, RINK.x + RINK.rx + 0.4]) b.cyl(0.08, 0.08, 4.4, x, 2.2, RINK.z, M.dark);
  c.mapShape(ST, { x0: RINK.x - RINK.rx, x1: RINK.x + RINK.rx, z0: RINK.z - RINK.rz, z1: RINK.z + RINK.rz, color: "#9bd3ff", round: true, label: "JÄÄPUISTO", labelColor: "#0b1730" });
  // the skate booth
  b.box(2.6, 2.4, 2, 39.6, 1.2, 5.4, c.mat(0x7c2d12));
  b.box(3, 0.15, 2.4, 39.6, 2.5, 5.4, M.white);
  const boothSign = c.textSign("LUISTIMET · SKATES €3", 2.8, 0.42, { bg: "#7c2d12", fg: "#fff", font: "bold 56px system-ui" });
  boothSign.position.set(39.6, 2.85, 6.42);
  root.add(boothSign);
  c.block(ST, { x0: 38.3, x1: 40.9, z0: 4.4, z1: 6.4 });
  const rinkStaff = c.person(0x0ea5e9);
  rinkStaff.position.set(39.6, 0, 6.9);
  root.add(rinkStaff);
  // skating: step on the ice and you glide; E steps off at the gate
  c.skate.inside = (x, z) => inRink(x, z, 0.35);
  const gate = new THREE.Vector3(RINK.x - RINK.rx - 1.2, 0, RINK.z);
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    const p = world.player.position;
    if (!c.busy() && inRink(p.x, p.z, 0.6)) {
      c.setBusy("skate");
      c.skate.vx = c.skate.vz = 0;
      c.setPanel(c.skate.wearing ? `<b>⛸ Skating</b><small>Glide with <kbd>WASD</kbd> · <kbd>E</kbd> to step off</small>` : `<b>🥾 On the ice in boots</b><small>You'll slip! Rent skates at the booth (€3) · <kbd>E</kbd> step off</small>`);
    }
  });
  const rings = [];
  const ringPts = [[-6, -2.5], [-1, -3.4], [4, -2.6], [7.4, 0], [4, 2.7], [-1, 3.3], [-6, 2.4], [-8, 0]];
  for (const [dx, dz] of ringPts) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.07, 8, 24), c.glowMat(0xffd25e, 1.4));
    r.position.set(RINK.x + dx, 0.9, RINK.z + dz);
    r.visible = false;
    root.add(r);
    rings.push(r);
  }
  const trial = { on: false, i: 0, t: 0 };
  c.activity({
    name: "Skate rental", role: "Jääpuisto · ice rink", station: ST, verb: "Rent skates at the", icon: "⛸", id: "rink",
    desc: "Rent skates and race the star ring trial", x: 39.6, z: 7.0, parent: root,
    use() {
      if (!c.skate.wearing) {
        if (!c.spend(3)) return;
        c.skate.wearing = true;
        c.pop("⛸", "Skates on!", "Step onto the ice. The star rings light up: glide through all 8 in order.");
      }
      trial.on = true;
      trial.i = 0;
      trial.t = 0;
      rings.forEach((r, k) => (r.visible = k === 0));
      c.sfx("bell");
    },
  });
  c.onKey((k) => {
    if (c.busy() === "skate" && k === "e") {
      const p = world.player.position;
      p.copy(gate);
      c.setBusy(null);
      c.setPanel(null);
      world.player.rotation.z = 0;
      return true;
    }
    return false;
  });
  c.onUpdate((dt, t, st) => {
    for (const r of rings) r.rotation.y = t * 1.5;
    if (!trial.on || st !== ST) return;
    if (c.busy() === "skate") trial.t += dt;
    const r = rings[trial.i];
    const p = world.player.position;
    if (c.busy() === "skate") c.setPanel(`<b>⭐ Star trial</b><small>Ring ${trial.i + 1}/8 · ${trial.t.toFixed(1)} s${state.best.rink ? ` · best ${state.best.rink}` : ""}</small>`);
    if (r && Math.hypot(p.x - r.position.x, p.z - r.position.z) < 0.95) {
      c.sfx("pop");
      r.visible = false;
      trial.i++;
      if (trial.i < rings.length) rings[trial.i].visible = true;
      else {
        trial.on = false;
        const s = trial.t.toFixed(1);
        const best = parseFloat(state.best.rink || "999");
        if (trial.t < best) { state.best.rink = `${s} s`; c.save(); }
        c.complete("rink", `Star trial: ${s} s`, 6, trial.t < best ? "New personal best!" : `Best: ${state.best.rink}`);
        c.setPanel(`<b>⭐ ${s} s</b><small>Rent again at the booth to retry · <kbd>E</kbd> step off</small>`);
      }
    }
  });

  // ---------- the Christmas market ----------
  const stalls = [
    { id: "glogi", title: "Glögi", price: 4, color: 0x991b1b, info: "Hot spiced berry glögi with raisins and almonds. You keep one in a thermos: it will warm you up in Lapland." },
    { id: "pipari", title: "Piparkakut", price: 2, color: 0x92400e, info: "Crisp gingerbread hearts. Watch out for the seagulls, they're bold in Helsinki." },
    { id: "socks", title: "Villasukat", price: 8, color: 0x1d4ed8, info: "Hand-knitted wool socks. Your toes will thank you at −25 °C (the cold bites less in Lapland)." },
    { id: "tart", title: "Joulutortut", price: 3, color: 0xb45309, info: "Star-shaped Christmas pastries with plum jam. Flaky, and you'll find crumbs on you for an hour." },
    { id: "himmeli", title: "Himmeli", price: 6, color: 0x065f46, info: "A straw himmeli mobile, a Finnish ornament older than the Christmas tree. A souvenir for your desk." },
  ];
  const awnM = [c.mat(0xb91c1c), c.mat(0xf8fafc)];
  stalls.forEach((s, k) => {
    const x = 31 + k * 8, z = 18.2;
    b.box(4, 1.0, 1.2, x, 0.5, z + 0.3, M.wood);
    b.box(4.2, 0.1, 1.6, x, 1.05, z + 0.4, M.wood);
    for (const dx of [-1.9, 1.9]) b.box(0.1, 2.6, 0.1, x + dx, 1.3, z - 0.4, M.wood);
    b.box(4, 2.6, 0.1, x, 1.3, z - 0.6, M.wood);
    for (let j = 0; j < 6; j++) b.box(0.7, 0.1, 2.0, x - 1.75 + j * 0.7, 2.7, z + 0.1, awnM[j % 2], 0);
    b.geo(new THREE.ConeGeometry(0.15, 0.4, 8).translate(x, 3.05, z + 0.1), c.mat(0xfacc15));
    const sign = c.textSign(`${s.title} · €${s.price}`, 2.6, 0.42, { bg: "#14213d", fg: "#ffe08a", font: "bold 60px system-ui" });
    sign.position.set(x, 2.25, z + 1.02);
    root.add(sign);
    for (let g = 0; g < 4; g++) b.box(0.25, 0.22, 0.25, x - 1.2 + g * 0.8, 1.21, z + 0.3, c.mat(s.color));
    const vendor = c.person([0x7c3aed, 0x0f766e, 0xbe123c, 0x1e40af, 0x166534][k]);
    vendor.position.set(x, 0, z - 0.2);
    root.add(vendor);
    c.block(ST, { x0: x - 2.1, x1: x + 2.1, z0: z - 0.7, z1: z + 1.1 });
    c.activity({
      name: s.title, role: `Christmas market · €${s.price}`, station: ST, verb: "Buy", icon: k === 0 ? "🎄" : undefined, id: k === 0 ? "market" : undefined,
      desc: "Buy glögi, wool socks, gingerbread at the Christmas market", x, z: z + 1.6, parent: root,
      use() {
        if (!c.spend(s.price)) return;
        state.items[s.id] = (state.items[s.id] || 0) + 1;
        c.save();
        c.complete("market", "Christmas shopping", 0, "Your first buy at the Christmas market");
        c.pop("🛍️", `Bought ${s.title}`, s.info, 5200);
        if (s.id === "pipari") gullSteal();
      },
    });
  });
  // the big city tree on the square
  const cityTree = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2 - i * 0.6, 3, 12), c.mat(0x0f5132));
    cone.position.y = 2 + i * 1.8;
    cityTree.add(cone);
  }
  const starTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), c.glowMat(0xffd76a, 3));
  starTop.position.y = 11.2;
  cityTree.add(starTop);
  const bulbCols = [0xff3b3b, 0xffc83d, 0x34d399, 0x60a5fa, 0xffffff];
  for (let k = 0; k < 90; k++) {
    const t = k / 90, y = 1 + t * 9.5, r = (1 - t) * 3.0 + 0.2, a = t * Math.PI * 14;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), c.glowMat(bulbCols[k % 5], 2.2));
    s.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    cityTree.add(s);
  }
  cityTree.position.set(84, 0, 19);
  cityTree.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  root.add(cityTree);
  c.block(ST, { x: 84, z: 19, r: 3.2 });
  c.driveBlock(ST, { x: 84, z: 19, r: 3.6 });

  // seagulls (lokki): they scatter when you run at them, and one steals your gingerbread
  const gulls = [];
  const gullM = c.mat(0xf1f5f9), gullWing = c.mat(0x94a3b8);
  for (let k = 0; k < 7; k++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.22, 3, 8), gullM);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), gullM);
    head.position.set(0.2, 0.3, 0);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 6), c.mat(0xfacc15));
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.3, 0.29, 0);
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.35), gullWing);
    wl.position.set(0, 0.25, 0.2);
    const wr = wl.clone();
    wr.position.z = -0.2;
    g.add(body, head, beak, wl, wr);
    const home = new THREE.Vector3(33 + Math.random() * 12, 0, 13.5 + Math.random() * 3);
    g.position.copy(home);
    g.rotation.y = Math.random() * 6;
    root.add(g);
    gulls.push({ g, home, wl, wr, fly: 0, vel: new THREE.Vector3(), steal: false });
  }
  function gullSteal() {
    const gl = gulls.find((q) => !q.fly);
    if (!gl) return;
    gl.steal = true;
    gl.fly = 0.01;
    c.sfx("whoosh");
    setTimeout(() => {
      state.items.pipari = Math.max(0, (state.items.pipari || 1) - 1);
      c.save();
      c.pop("🐦", "A seagull stole your gingerbread!", "Classic Helsinki. Never eat outdoors near a lokki.", 4500);
      c.complete("gull", "Robbed by a lokki", 2, "A true Helsinki experience");
    }, 900);
  }
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    const p = world.player.position;
    for (const q of gulls) {
      const d = Math.hypot(p.x - q.g.position.x, p.z - q.g.position.z);
      if (!q.fly && d < 2.2) { q.fly = 0.01; c.sfx("whoosh"); }
      if (q.fly) {
        q.fly += dt;
        if (q.steal && q.fly < 0.9) {
          // swoop at the player's hands
          q.g.position.lerp(new THREE.Vector3(p.x, 1.3, p.z), Math.min(1, dt * 5));
        } else {
          if (!q.vel.lengthSq()) q.vel.set((Math.random() - 0.5) * 4, 3 + Math.random() * 2, (Math.random() - 0.5) * 4 - 2);
          q.g.position.addScaledVector(q.vel, dt);
        }
        q.wl.rotation.x = Math.sin(t * 22) * 0.8;
        q.wr.rotation.x = -Math.sin(t * 22) * 0.8;
        if (q.fly > 6) { q.fly = 0; q.steal = false; q.vel.set(0, 0, 0); q.g.position.copy(q.home); q.wl.rotation.x = q.wr.rotation.x = 0; }
      } else {
        q.g.position.y = 0;
        if (Math.random() < dt * 0.5) q.g.rotation.y += (Math.random() - 0.5) * 2;
      }
    }
  });

  // ---------- the National Theatre doorman (a small quest) ----------
  const doorman = c.person(0x111827);
  doorman.position.set(71.3, 0.35, 10);
  doorman.rotation.y = -Math.PI / 2;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.12, 14), c.mat(0x7f1d1d));
  cap.position.y = 1.68;
  doorman.add(cap);
  root.add(doorman);
  c.activity({
    name: "Doorman Veikko", role: "Kansallisteatteri", station: ST, verb: "Talk to", icon: "🎭", id: "doorman",
    desc: "The theatre doorman is freezing. Maybe a glögi helps?", x: 70.2, z: 10, parent: root,
    use() {
      const q = state.quests.doorman;
      if (q === "done") return c.pop("🎭", "Veikko", "Kiitos again! Tonttu love quiet corners: behind buses, under market counters, beside old steps, in the park bushes, behind tram shelters.", 6000);
      if ((state.items.glogi || 0) > 0) {
        state.items.glogi--;
        state.quests.doorman = "done";
        c.save();
        c.complete("doorman", "A warm doorman", 12, "Veikko shares a secret: tonttu hide in quiet corners all over town.");
        return;
      }
      state.quests.doorman = "asked";
      c.save();
      c.pop("🎭", "Veikko, the doorman", "Brr! Eight hours at this door. Could you bring me a glögi from the Christmas market? I'll tell you a secret.", 6000);
    },
  });

  // ---------- the department store's Christmas window ----------
  const win = new THREE.Group();
  // an open box seen from inside (BackSide), so the front face doesn't hide the display
  const winBox = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 1.2), c.mat(0x3b1d4b, { emissive: 0x2a1238, emissiveIntensity: 0.5, side: THREE.BackSide }));
  winBox.position.set(0, 1.9, -0.6);
  const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), new THREE.MeshStandardMaterial({ color: 0xbfdbfe, transparent: true, opacity: 0.15, roughness: 0.05 }));
  winGlass.position.set(0, 1.9, 0.02);
  win.add(winBox, winGlass);
  const toyTrain = new THREE.Group();
  const loco = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.25), c.mat(0xdc2626));
  toyTrain.add(loco);
  for (let k = 1; k < 4; k++) { const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.22), c.mat([0x2563eb, 0x16a34a, 0xfacc15][k - 1])); w2.position.x = -k * 0.48; toyTrain.add(w2); }
  toyTrain.position.y = 0.65;
  {
    // swap the box toy train for the Kenney toy locomotive and wagons once they load
    const boxes = [...toyTrain.children];
    const cars = ["train-locomotive", "train-tender", "train-wagon", "train-wagon-logs"];
    let loaded = 0;
    cars.forEach((n, k) => place(toyTrain, HOLIDAY(n), { x: -k * 0.44, y: -0.15, fit: { axis: "x", size: 0.42 }, onLoad: () => { if (++loaded === cars.length) boxes.forEach((o) => (o.visible = false)); } }));
  }
  win.add(toyTrain);
  const miniTree = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 10), c.mat(0x166534));
  miniTree.position.set(0, 1.2, -0.6);
  win.add(miniTree);
  const winLight = new THREE.PointLight(0xffd7a0, 6, 6);
  winLight.position.set(0, 2.8, -0.2);
  win.add(winLight);
  win.position.set(-30, 0, 20.25); // a bay window sticking out of Postitalo's south face (the side the camera sees)
  c.block(ST, { x0: -34, x1: -26, z0: 19, z1: 20.3 });
  root.add(win);
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    const a = t * 1.2;
    toyTrain.position.set(Math.cos(a) * 2.1, 0.62, -0.6 + Math.sin(a) * 0.22);
    toyTrain.rotation.y = -a - Math.PI / 2;
    miniTree.rotation.y = t * 0.5;
  });
  c.activity({
    name: "Christmas window", role: "Postitalo", station: ST, verb: "Look at the", icon: "🪟", id: "window",
    desc: "The moving Christmas window at Postitalo", x: -30, z: 21.2, parent: root,
    use() { c.complete("window", "Window wonder", 2, "A toy train circles a tiny forest, just like every December since 1930."); c.pop("🪟", "The Christmas window", "Kids press their noses to the glass. A toy train circles a tiny forest; the elves inside move when nobody looks.", 5000); },
  });

  // ---------- Esplanadi bandstand busker ----------
  b.cyl(4, 4.2, 0.6, 31, 0.3, 70, M.granite, 20);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.cyl(0.08, 0.08, 3.2, 31 + Math.cos(a) * 3.6, 2.2, 70 + Math.sin(a) * 3.6, M.white, 8); }
  b.geo(new THREE.ConeGeometry(4.6, 1.6, 20).translate(31, 4.6, 70), c.mat(0x14532d));
  const busker = c.person(0x7c2d12);
  busker.position.set(31, 0.6, 70);
  root.add(busker);
  const accordion = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), c.mat(0xb91c1c));
  accordion.position.set(0, 1.0, 0.3);
  busker.add(accordion);
  c.block(ST, { x: 31, z: 70, r: 4.3 });
  let jingleCD = 0;
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    accordion.scale.x = 1 + Math.sin(t * 4) * 0.25;
    jingleCD -= dt;
    const p = world.player.position;
    if (jingleCD <= 0 && Math.hypot(p.x - 31, p.z - 70) < 9) { c.sfx("jingle"); jingleCD = 3.5; }
  });
  c.activity({
    name: "Accordion busker", role: "Esplanadi bandstand", station: ST, verb: "Tip €1 to the", icon: "🪗", id: "busker",
    desc: "Tip the accordion player in the park", x: 31, z: 74.8, parent: root,
    use() {
      if (!c.spend(1)) return;
      c.sfx("jingle");
      c.complete("busker", "Music lover", 0, "He plays a waltz just for you.");
      c.pop("🪗", "Kiitos!", "He plays you a slow Finnish waltz. Snow falls a little softer.", 4000);
    },
  });

  // ---------- the kick sled (potkukelkka) ----------
  const sled = new THREE.Group();
  const runnerM = c.mat(0x9ca3af, { metalness: 0.7, roughness: 0.3 });
  for (const dz of [-0.22, 0.22]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 2.2), runnerM);
    r.position.set(dz, 0.04, -0.4);
    sled.add(r);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.4), c.mat(0xb91c1c));
  seat.position.set(0, 0.55, 0.35);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.04), M.dark);
  handle.position.set(0, 1.0, -0.25);
  for (const dz of [-0.22, 0.22]) {
    const up = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.0, 0.04), M.dark);
    up.position.set(dz, 0.5, -0.25);
    sled.add(up);
  }
  sled.add(seat, handle);
  sled.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const SLED_HOME = new THREE.Vector3(-5, 0, 19.5);
  sled.position.copy(SLED_HOME);
  root.add(sled);
  const rentStand = c.textSign("POTKUKELKKA · KICK SLED €2", 3.4, 0.45, { bg: "#14532d", fg: "#fff", font: "bold 52px system-ui" });
  rentStand.position.set(-5, 1.7, 20.6);
  root.add(rentStand);
  let sledRented = false;
  const sledRide = {
    name: "🛷 Kick sled", kind: "drive", mesh: sled, heading: Math.PI, max: 10, accel: 7, turn: 3.2, drag: 0.6,
    seat: { x: 0, z: -1.1 }, returnHome: false,
    onEnter() { sledRide.heading = sled.rotation.y; },
    update(dt) {
      if (sledRide.t > 6) c.complete("sled", "Potkukelkka pro", 3, "Kick sleds are how Finnish grandmothers do winter.");
    },
  };
  c.activity({
    name: "Kick sled", role: "Potkukelkka · €2", station: ST, verb: "Ride the", icon: "🛷", id: "sled",
    desc: "Rent a Finnish kick sled and zoom around town", mesh: sled,
    use() {
      if (!sledRented) { if (!c.spend(2)) return; sledRented = true; }
      c.enter(sledRide);
    },
  });
  c.onUpdate((dt, t, st) => {
    // pushing the sled: the rider bobs when moving
    if (c.ride === sledRide) world.player.position.y = sledRide.speed > 0.5 ? Math.abs(Math.sin(t * 6)) * 0.05 : 0;
  });

  // ---------- people ----------
  // pedestrians keep to fixed sidewalk routes: nobody crosses Kaivokatu or walks through a building
  const routes = [
    [[-38, 22.3], [-1, 22.3], [-0.4, 23.3], [4.6, 23.3], [5.2, 22.3], [88, 22.3]], // north sidewalk of Kaivokatu
    [[-38, 34.6], [88, 34.6]],                                        // south sidewalk
    [[-36, 70], [-34.2, 71.9], [-29.8, 71.9], [-28.4, 70], [24, 70], [24, 76.5], [38, 76.5], [38, 70], [58, 70], [58.6, 73.2], [65.4, 73.2], [66, 70], [86, 70]], // Esplanadi promenade (around the busker and the obstacles)
    [[36, 36], [36, 63]],                                             // Keskuskatu
    [[-17, 17], [-1, 17]],                                            // west of the station
    [[66, 4], [66, 16.5]],                                            // by the theatre
  ];
  const coatCols = [0x1f2937, 0x7c2d12, 0x1e3a8a, 0x065f46, 0x6b21a8, 0x9f1239, 0x374151, 0xb45309];
  const perRoute = [6, 5, 5, 3, 2, 1];
  let k = 0;
  routes.forEach((r, i) => { for (let n = 0; n < perRoute[i]; n++, k++) c.pathWalker(root, ST, r, coatCols[k % coatCols.length]); });
  c.routes = routes;

  // ---------- station-front solids you could walk through ----------
  for (const x of [H.helsinkiBox.cx - 9, H.helsinkiBox.cx + 9]) c.block(ST, { x, z: H.helsinkiBox.zFront + 5.5, r: 0.35 }); // lamp posts
  for (const x of [5, 7, 22.8, 24.8]) c.block(ST, { x0: x - 0.7, x1: x + 0.7, z0: 14.05, z1: 15.35 });             // lamp-bearer statues
  c.block(ST, { x0: 27.1, x1: 30.5, z0: 9.9, z1: 13.3 });                                                            // clock tower

  // ---------- hidden tonttu ----------
  c.tonttu("h-bus", ST, root, -4.6, 0, 4.2, -1);
  c.tonttu("h-market", ST, root, 66.6, 0, 17.4, 0.5);
  c.tonttu("h-theatre", ST, root, 72.4, 0, 3.7, -1.2);
  c.tonttu("h-park", ST, root, -36.5, 0, 77.6, 0.8);
  c.tonttu("h-tram", ST, root, 67.9, 0, 35.2, 2.5);

  // ---------- tram + cars per frame ----------
  c.onUpdate((dt, t, st) => {
    if (st !== ST) return;
    const p = world.player.position;
    // tram: stop at stops, brake for people on the tracks
    const pos = loopAt(tramState.s);
    const ahead = loopAt(tramState.s + 9);
    const blocked = !tramState.rider && Math.hypot(p.x - ahead.x, p.z - ahead.z) < 3.2;
    if (tramState.wait > 0) tramState.wait -= dt;
    else {
      const n = nextStop();
      const near = n && n.d < 0.4;
      if (near) {
        tramState.s = stops[n.i].s;
        tramState.stopIdx = n.i;
        tramState.served = n.i;
        tramState.wait = 5;
        tramState.speed = 0;
        if (tramState.rider && tramState.dest === n.i) {
          // hop off at the shelter
          tramState.rider = false;
          const [sx, sz] = stops[n.i].shelter;
          p.set(sx - 2.5, 0, sz + (sz < 28 ? -0.2 : 0.2));
          world.player.visible = true;
          c.setBusy(null);
          c.setPanel(null);
          c.sfx("bell");
          c.complete("tram", "Tram rider", 3, `Arrived at ${stops[n.i].name}`);
        }
      } else {
        tramState.stopIdx = -1;
        const target = blocked ? 0 : n && n.d < 12 ? Math.max(2, n.d * 0.8) : 7;
        tramState.speed += Math.sign(target - tramState.speed) * Math.min(Math.abs(target - tramState.speed), dt * 4);
        tramState.s += tramState.speed * dt;
        if (blocked && Math.random() < dt) c.sfx("bell");
      }
    }
    tram.position.set(pos.x, 0, pos.z);
    tram.rotation.y = pos.rot;
    if (tramState.rider) { p.set(pos.x, 0, pos.z); world.player.visible = false; }
    // cars: keep distance from the car in front and from the player
    for (const car of cars) {
      const me = carAt(car.s), front = carAt(car.s + 5);
      const stopForPlayer = Math.hypot(p.x - front.x, p.z - front.z) < 2.6;
      const tooClose = cars.some((o) => o !== car && ((o.s - car.s + carLoopLen) % carLoopLen) < 7);
      const target = stopForPlayer || tooClose ? 0 : 8;
      car.speed += Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), dt * 9);
      car.s += car.speed * dt;
      car.g.position.set(me.x, 0, me.z);
      car.g.rotation.y = me.rot;
      car.g.visible = me.x > -42 && me.x < 92;
    }
  });
  let bumpUntil = 0;
  // standing in the road: cars and the tram stop for you, but walking into a moving one bumps you
  c.onUpdate((dt, t, st) => {
    if (st !== ST || c.busy()) return;
    const p = world.player.position;
    for (const car of cars) {
      const d = Math.hypot(p.x - car.g.position.x, p.z - car.g.position.z);
      if (d < 1.4 && car.speed > 3 && t > bumpUntil) {
        // shove out of the lane, but never into a wall, lamp post or fence
        const away = p.z < car.g.position.z ? -1 : 1;
        for (const dz of [1.2 * away, 0.6 * away, -1.2 * away]) if (H.canStand(p.x, p.z + dz)) { p.z += dz; break; }
        bumpUntil = t + 1.2;
        c.sfx("thud"); c.pop("🚕", "Tööt!", "Cross at the zebra crossing in front of the station.", 2200);
      }
    }
  });

  b.flush(); // merge all the static pieces into a few meshes
  decorateWithModels(c, root, ST, cx, zFront);
}

// CC0 models (Kenney Holiday Kit, Quaternius Public Transport) for detail and variety
function decorateWithModels(c, root, ST, cx, zFront) {
  const P = (n, o) => place(root, HOLIDAY(n), o);
  // the department store window: a real toy train set and nutcrackers
  const winX = -30, winZ = 20.5;
  P("nutcracker", { x: winX - 4.6, z: winZ + 0.3, fit: { axis: "y", size: 1.6 } });
  P("nutcracker", { x: winX + 4.6, z: winZ + 0.3, fit: { axis: "y", size: 1.6 } });
  for (const [k, n] of ["present-a-cube", "present-b-round", "present-a-rectangle"].entries()) P(n, { x: winX - 2.6 + k * 2.6, z: winZ - 0.75, y: 0.4, fit: { axis: "y", size: 0.45 } });
  // market goods
  const stallX = (k) => 31 + k * 8;
  for (let j = 0; j < 4; j++) P(j % 2 ? "gingerbread-woman" : "gingerbread-man", { x: stallX(1) - 1.2 + j * 0.8, z: 18.55, y: 1.12, fit: { axis: "y", size: 0.42 } });
  for (let j = 0; j < 5; j++) place(root, HOLIDAY(j % 2 ? "sock-green" : "sock-red"), { x: stallX(2) - 1.6 + j * 0.8, z: 18.9, y: 1.85, fit: { axis: "y", size: 0.5 }, ground: false });
  for (let j = 0; j < 4; j++) P(j % 2 ? "candy-cane-green" : "candy-cane-red", { x: stallX(3) - 1.2 + j * 0.8, z: 18.55, y: 1.12, fit: { axis: "y", size: 0.4 } });
  for (let k = 0; k < 5; k++) for (const dx of [-1.6, 1.6]) place(root, HOLIDAY("lantern-hanging"), { x: stallX(k) + dx, z: 19.25, y: 2.62, fit: { axis: "y", size: 0.45 }, ground: false });
  // light-figure reindeer and a sleigh of presents on Rautatientori, next to the city tree
  P("reindeer", { x: 78, z: 19.5, ry: -0.6, fit: { axis: "y", size: 1.8 } });
  P("reindeer", { x: 76.2, z: 20.6, ry: -0.9, fit: { axis: "y", size: 1.6 } });
  P("sled-long", { x: 80.5, z: 21.2, ry: 0.4, fit: { axis: "z", size: 2.6 } });
  c.block(ST, { x: 78, z: 20, r: 1.6 });
  // street details: traffic lights at the zebra crossing, signs, bicycles, cones at the tram works
  for (const [x, z, ry] of [[cx - 4.8, 23.4, 0], [cx + 4.8, 33.6, Math.PI]]) place(root, TRANSPORT("TrafficLight"), { x, z, ry, fit: { axis: "y", size: 3.2 } });
  place(root, TRANSPORT("TrafficSign1"), { x: cx + 5.6, z: 23.4, fit: { axis: "y", size: 2.4 } });
  place(root, TRANSPORT("TrafficSign2"), { x: -30, z: 33.7, ry: Math.PI, fit: { axis: "y", size: 2.4 } });
  const bikeCols = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x111827];
  for (let k = 0; k < 5; k++) place(root, TRANSPORT("Bicycle"), { x: 0.5 + k * 0.75, z: 21.6, ry: Math.PI / 2, fit: { axis: "max", size: 1.75 }, tint: { Bike: bikeCols[k] } });
  c.block(ST, { x0: 0, x1: 4, z0: 20.9, z1: 22.3 });
  for (let k = 0; k < 4; k++) place(root, TRANSPORT("TrafficCone"), { x: 84 + k * 1.2, z: 31.6, fit: { axis: "y", size: 0.7 } });
  // Esplanadi: benches, lanterns, snowmen, sleds and snowy spruces between the lit lindens
  for (let x = -30; x <= 80; x += 12) P("bench", { x, z: 66.9, fit: { axis: "x", size: 1.9 } });
  for (let x = -27; x <= 84; x += 12) P("lantern", { x, z: 72.4, fit: { axis: "y", size: 2.4 } });
  P("snowman", { x: 8, z: 73.5, ry: -0.3, fit: { axis: "y", size: 1.6 } });
  P("snowman-hat", { x: 46, z: 66.2, ry: 0.4, fit: { axis: "y", size: 1.8 } });
  P("sled", { x: 9.6, z: 74.5, ry: 0.7, fit: { axis: "z", size: 1.3 } });
  c.block(ST, { x: 8, z: 73.5, r: 0.9 });
  c.block(ST, { x: 46, z: 66.2, r: 0.9 });
  const spruces = ["tree-snow-a", "tree-snow-b", "tree-snow-c", "tree-decorated-snow"];
  // between the lit lindens (rows at z 64.5 and 75.5), never on top of one
  [[-25, 62.4], [-1, 62.4], [17, 62.4], [47, 62.4], [77, 62.4], [-16, 78], [8, 78], [56, 78], [86, 78]].forEach(([x, z], k) => {
    P(spruces[k % spruces.length], { x, z, ry: k, fit: { axis: "y", size: 2.6 + (k % 3) * 0.6 } });
    c.block(ST, { x, z, r: 0.8 });
  });
  P("rocks-large", { x: -32, z: 69.5, fit: { axis: "x", size: 2.6 } });
  c.block(ST, { x: -32, z: 69.5, r: 1.3 });
  // wreaths on the big doors
  place(root, HOLIDAY("wreath-decorated"), { x: 11, z: 56.15, y: 2.6, fit: { axis: "y", size: 1.0 }, ground: false });
  place(root, HOLIDAY("wreath-decorated"), { x: 64, z: 57.7, y: 2.2, fit: { axis: "y", size: 1.0 }, ground: false });
  place(root, HOLIDAY("wreath-decorated"), { x: 72.9, z: 10, y: 3.0, ry: -Math.PI / 2, fit: { axis: "y", size: 1.0 }, ground: false });
}
