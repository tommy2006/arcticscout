import * as THREE from "three";

// Train layout along +x: car -1 = sauna + ice bath, 0 = Eco, 1 = Extra / Extra Plus, 2 = restaurant.
const L = 16; // carriage length
const W = 3.6; // carriage width
const GAP = 0.7;
const carX = (i) => i * (L + GAP);
const DOOR_LOCAL = L / 2 - 1.5; // door position within a passenger car (near wall)
const DOOR_W = 1.3;
const PLAT_Z0 = W / 2 + 0.25; // platform starts right outside the near wall
const PLAT_Z1 = W / 2 + 15;
// Heights: carriage floor top is y = 0. Rails sit below the bogies on a gravel embankment.
const GROUND_Y = -2.2;
const RAIL_TOP = -1.47;
const GAUGE = 1.524; // Finnish broad gauge
const SIDING_Z = -8.5; // the second track, visible through the windows
const CARS = { "-1": ["Sauna · Avanto", "#7c4a1e"], 0: ["Eco", "#2f9e44"], 1: ["Extra · Extra Plus", "#c9a227"], 2: ["Ravintolavaunu", "#b45309"] };

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const box = (w, h, d, m) => { const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); g.castShadow = g.receiveShadow = true; return g; };
const lerpColor = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));

export function buildWorld(scene) {
  // ---------- light & sky ----------
  scene.fog = new THREE.Fog(0xbfd8ea, 30, 140);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(10, 20, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 20, bottom: -20 });
  scene.add(sun);
  const cabinLights = [];

  // ---------- carriages ----------
  const train = new THREE.Group();
  scene.add(train);
  const cars = {};
  const wallM = mat(0xf1f5f9);
  const woodM = mat(0xc08a4e);
  const greenM = mat(0x2f9e44);
  const floorM = { "-1": mat(0x8b5a2b), 0: mat(0x5b6472), 1: mat(0x3b3f4a), 2: mat(0x6b4f3a) };
  const seatM = { eco: mat(0x2d6a8f), extra: mat(0x3f3f46), plus: mat(0x7a5c12) };
  const glassM = new THREE.MeshStandardMaterial({ color: 0xa9d4f0, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false });
  const paneG = new THREE.BoxGeometry(1.64, 1.27, 0.02);
  const sillM = mat(0xcbd5e1, { roughness: 0.5 });
  const rackM = mat(0x9ca3af, { metalness: 0.6, roughness: 0.35 });
  const lightStripM = new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffe2b0, emissiveIntensity: 0.4 });
  const underM = mat(0x23262c, { roughness: 0.9 });
  const bogieM = mat(0x18191d, { roughness: 0.7, metalness: 0.3 });
  const wheelM = mat(0x55595f, { metalness: 0.75, roughness: 0.4 });
  const wheelG = new THREE.CylinderGeometry(0.42, 0.42, 0.11, 22).rotateX(Math.PI / 2);
  const axleG = new THREE.CylinderGeometry(0.06, 0.06, GAUGE + 0.1, 8).rotateX(Math.PI / 2);
  const seats = []; // { x, z, car, kind, taken }

  for (const i of [-1, 0, 1, 2]) {
    const g = new THREE.Group();
    g.position.x = carX(i);
    train.add(g);
    cars[i] = g;
    const wm = i === -1 ? woodM : wallM;
    const floor = box(L, 0.2, W, floorM[i]);
    floor.position.y = -0.1;
    g.add(floor);
    // far wall with windows (z = -W/2): lower panel, top band, pillars
    const low = box(L, 0.95, 0.12, wm);
    low.position.set(0, 0.47, -W / 2);
    const stripe = box(L, 0.18, 0.13, greenM);
    stripe.position.set(0, 0.86, -W / 2);
    const top = box(L, 0.45, 0.12, wm);
    top.position.set(0, 2.45, -W / 2);
    g.add(low, stripe, top);
    for (let x = -L / 2; x <= L / 2 + 0.01; x += 2) {
      const pil = box(0.35, 1.2, 0.12, wm);
      pil.position.set(x, 1.6, -W / 2);
      g.add(pil);
    }
    // near wall: low only so the camera can look in; passenger cars have a door gap near the end
    const hasDoor = i === 0 || i === 1;
    const segs = hasDoor ? [[-L / 2, DOOR_LOCAL - DOOR_W / 2], [DOOR_LOCAL + DOOR_W / 2, L / 2]] : [[-L / 2, L / 2]];
    for (const [a, b] of segs) {
      const nlow = box(b - a, 0.7, 0.12, wm);
      nlow.position.set((a + b) / 2, 0.35, W / 2);
      const nstripe = box(b - a, 0.14, 0.13, greenM);
      nstripe.position.set((a + b) / 2, 0.64, W / 2);
      g.add(nlow, nstripe);
    }
    if (hasDoor) {
      const frameM = mat(0xffb020, { emissive: 0xffb020, emissiveIntensity: 0.4 });
      for (const s of [-1, 1]) {
        const post = box(0.1, 2.2, 0.16, frameM);
        post.position.set(DOOR_LOCAL + (s * DOOR_W) / 2, 1.1, W / 2);
        g.add(post);
      }
      const step = box(DOOR_W, 0.08, 0.5, mat(0x9ca3af));
      step.position.set(DOOR_LOCAL, -0.04, W / 2 + 0.2);
      g.add(step);
    }
    // end walls with a door gap in the middle
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const e = box(0.12, 2.7, W / 2 - 0.55, wm);
        e.position.set((sx * L) / 2, 1.35, sz * (W / 4 + 0.27));
        g.add(e);
      }
    const lamp = new THREE.PointLight(i === 1 ? 0xffd9a0 : i === -1 ? 0xffa260 : 0xfff3e0, 0, 14);
    lamp.position.set(0, 2.6, 0);
    g.add(lamp);
    cabinLights.push(lamp);
    // windows: tinted glass between the pillars, a sill and a light strip along the far wall
    for (let x = -L / 2 + 1; x < L / 2; x += 2) {
      const pane = new THREE.Mesh(paneG, glassM);
      pane.position.set(x, 1.59, -W / 2);
      g.add(pane);
    }
    const sill = box(L, 0.04, 0.24, sillM);
    sill.position.set(0, 0.97, -W / 2 + 0.1);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(L - 1.2, 0.05, 0.12), lightStripM);
    strip.position.set(0, 2.5, -W / 2 + 0.14);
    g.add(sill, strip);
    if (i === 0 || i === 1) {
      const rack = box(L - 1.2, 0.03, 0.34, rackM);
      rack.position.set(0, 2.18, -W / 2 + 0.24);
      const carpet = box(L - 0.4, 0.012, 0.72, i === 1 ? mat(0x4a3a2a) : mat(0x3d4654));
      carpet.position.set(0, 0.006, 0);
      g.add(rack, carpet);
    }
    // underframe and two bogies with wheelsets
    const skirt = box(L - 0.5, 0.55, W - 0.25, underM);
    skirt.position.y = -0.475;
    g.add(skirt);
    for (const bx of [-L / 2 + 2.7, L / 2 - 2.7]) {
      const frame = box(2.8, 0.26, 1.95, bogieM);
      frame.position.set(bx, -0.88, 0);
      g.add(frame);
      for (const wx of [-0.95, 0.95]) {
        const axle = new THREE.Mesh(axleG, wheelM);
        axle.position.set(bx + wx, -1.05, 0);
        g.add(axle);
        for (const wz of [-GAUGE / 2, GAUGE / 2]) {
          const wheel = new THREE.Mesh(wheelG, wheelM);
          wheel.position.set(bx + wx, -1.05, wz);
          wheel.castShadow = true;
          g.add(wheel);
        }
      }
    }
    const sign = makeSign(...CARS[i]);
    sign.position.set(0, 2.95, -W / 2);
    g.add(sign);

    if (i === 0) {
      for (let x = -L / 2 + 1.4; x < L / 2 - 0.8; x += 1.3)
        for (const z of [-1.35, -0.82, 0.82, 1.35]) seats.push(addSeat(g, x, z, seatM.eco, 0.5, i, "eco"));
    } else if (i === 1) {
      for (let x = -L / 2 + 1.4; x < 1; x += 1.5)
        for (const z of [-1.3, -0.75, 1.15]) seats.push(addSeat(g, x, z, seatM.extra, 0.55, i, "extra"));
      for (let x = 2; x < L / 2 - 0.8; x += 1.9)
        for (const z of [-1.15, 1.15]) {
          seats.push(addSeat(g, x, z, seatM.plus, 0.85, i, "plus"));
          const table = box(0.5, 0.06, 0.5, mat(0x3a2a12));
          table.position.set(x + 0.7, 0.72, z);
          g.add(table);
        }
    }
  }

  // ---------- gangways: rubber bellows and a floor plate between the carriages ----------
  const bellowsM = mat(0x1c1d21, { roughness: 0.95 });
  const ribM = mat(0x2b2d33);
  for (const i of [-1, 0, 1]) {
    const gx = carX(i) + L / 2 + GAP / 2;
    for (const sz of [-1, 1]) {
      const side = box(GAP + 0.24, 2.3, 0.06, bellowsM);
      side.position.set(gx, 1.15, sz * 0.62);
      train.add(side);
      for (let r = 0; r < 3; r++) {
        const rib = box(0.04, 2.3, 0.1, ribM);
        rib.position.set(gx - GAP / 2 + 0.12 + (r * (GAP - 0.24)) / 2, 1.15, sz * 0.62);
        train.add(rib);
      }
    }
    const roof = box(GAP + 0.24, 0.06, 1.3, bellowsM);
    roof.position.set(gx, 2.3, 0);
    const plate = box(GAP + 0.24, 0.04, 1.24, mat(0x6b7280, { metalness: 0.6, roughness: 0.4 }));
    plate.position.set(gx, -0.02, 0);
    train.add(roof, plate);
  }

  // ---------- restaurant car ----------
  const rest = cars[2];
  const counter = box(5, 1.05, 0.8, mat(0x7c2d12));
  counter.position.set(3.5, 0.52, -1.2);
  const counterTop = box(5.1, 0.06, 0.9, mat(0xe7e5e4));
  counterTop.position.set(3.5, 1.07, -1.2);
  rest.add(counter, counterTop);
  for (const x of [-5.5, -2.5])
    for (const z of [-1.1, 1.1]) {
      const t = box(1.1, 0.06, 0.8, mat(0xf5f5f4));
      t.position.set(x, 0.75, z);
      const leg = box(0.1, 0.75, 0.1, mat(0x52525b));
      leg.position.set(x, 0.37, z);
      rest.add(t, leg);
      addSeat(rest, x - 0.8, z, mat(0x9a3412), 0.5, 2);
      addSeat(rest, x + 0.8, z, mat(0x9a3412), 0.5, 2, "", true);
    }
  const things = buildFoods(rest);

  // winter gear rack by the restaurant car entrance: jacket + boots for −25 °C in Rovaniemi
  const rack = new THREE.Group();
  const bar = box(1.4, 0.06, 0.06, mat(0x52525b));
  bar.position.y = 1.9;
  const legA = box(0.06, 1.9, 0.06, mat(0x52525b));
  legA.position.set(-0.7, 0.95, 0);
  const legB = legA.clone();
  legB.position.x = 0.7;
  rack.add(bar, legA, legB);
  const jacketMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.55, 4, 10), mat(0xdc2626));
  jacketMesh.position.set(-0.3, 1.35, 0);
  const bootsMesh = new THREE.Group();
  for (const dx of [-0.1, 0.1]) { const b = box(0.14, 0.22, 0.3, mat(0x3f2a1d)); b.position.set(0.35 + dx, 0.11, 0); bootsMesh.add(b); }
  rack.add(jacketMesh, bootsMesh);
  rack.position.set(-6.8, 0, 1.3);
  rest.add(rack);
  const gearSign = makeSign("Talvivarusteet · Winter gear", "#1e3a8a");
  gearSign.scale.set(0.6, 0.6, 1);
  gearSign.position.set(-6.8, 2.3, 1.3);
  gearSign.rotation.y = Math.PI;
  rest.add(gearSign);
  things.push(
    { name: "Winter jacket", role: "Talvitakki · €149 (free for travellers)", kind: "gear", id: "jacket", info: "You put on a big red down jacket. Rovaniemi is −25 °C tonight.", mesh: jacketMesh },
    { name: "Winter boots", role: "Talvisaappaat · €119 (free for travellers)", kind: "gear", id: "boots", info: "You put on felt-lined winter boots. Deep snow, no problem.", mesh: bootsMesh }
  );

  // ---------- station platform, station building, mailbox row ----------
  const platM = mat(0x9ca3af);
  const platform = box(carX(2) + L / 2 - (carX(-1) - L / 2) + 40, -GROUND_Y, PLAT_Z1 - PLAT_Z0, platM);
  platform.position.set((carX(-1) - L / 2 + carX(2) + L / 2) / 2 - 8, GROUND_Y / 2, (PLAT_Z0 + PLAT_Z1) / 2);
  platform.receiveShadow = true;
  scene.add(platform);
  const station = new THREE.Group();
  const hallM = mat(0xb8b2a7);
  const hall = box(14, 7, 9, hallM);
  hall.position.set(0, 3.5, 0);
  const roof = box(14.6, 0.6, 9.6, mat(0x334155));
  roof.position.y = 7.2;
  const tower = box(2.6, 14, 2.6, hallM);
  tower.position.set(5, 7, -1);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), mat(0xf8fafc));
  clock.position.set(5, 12, 0.31);
  const doorway = box(3, 4, 0.2, mat(0x1f2937));
  doorway.position.set(-2, 2, 4.55);
  station.add(hall, roof, tower, clock, doorway);
  let stationSign = makeSign("HELSINKI", "#0f172a");
  stationSign.scale.set(1.6, 1.6, 1);
  stationSign.position.set(-2, 5.2, 4.62);
  station.add(stationSign);
  station.position.set(carX(-1) - L / 2 - 10, 0, PLAT_Z0 + 6);
  station.rotation.y = Math.PI / 2;
  scene.add(station);
  // platform sign that names the station
  const platSignPost = box(0.12, 2.4, 0.12, mat(0x1f2937));
  platSignPost.position.set(carX(0) + 3, 1.2, PLAT_Z0 + 3);
  scene.add(platSignPost);
  let platSign = makeSign("Helsinki · Helsingfors", "#2f9e44");
  platSign.position.set(carX(0) + 3, 2.55, PLAT_Z0 + 3);
  scene.add(platSign);

  // Rovaniemi only: a roadside row of family mailboxes, the way it's done in the countryside
  const mailRow = new THREE.Group();
  mailRow.visible = false;
  scene.add(mailRow);
  const families = ["Virtanen", "Korhonen", "Mäkinen", "Nieminen", "Mäkelä", "Hämäläinen", "Laine", "Heikkinen", "Koskinen", "Järvinen", "Lehtonen", "Saarinen", "Salminen", "Lahtinen"];
  const boxColors = [0x15803d, 0xb91c1c, 0x1d4ed8, 0x6b7280, 0xca8a04, 0x0f766e];
  const mailboxes = [];
  const MINE = 9;
  families.forEach((fam, k) => {
    const mb = new THREE.Group();
    const post = box(0.1, 1.1, 0.1, mat(0x5b3a1e));
    post.position.y = 0.55;
    const mine = k === MINE;
    const bodyM = mine ? mat(0xffb020, { emissive: 0xffb020, emissiveIntensity: 0.6 }) : mat(boxColors[k % boxColors.length], { metalness: 0.4, roughness: 0.5 });
    const body = box(0.45, 0.35, 0.6, bodyM);
    body.position.y = 1.25;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.6, 14, 1, false, 0, Math.PI), bodyM);
    lid.rotation.set(0, 0, Math.PI / 2);
    lid.rotation.x = Math.PI / 2;
    lid.position.y = 1.42;
    lid.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    const cap = box(0.47, 0.06, 0.62, mat(0xf8fafc)); // snow on top
    cap.position.y = 1.5;
    mb.add(post, body, cap);
    if (mine) {
      const flag = box(0.04, 0.3, 0.12, mat(0xef4444));
      flag.position.set(0.25, 1.5, 0.1);
      const glow = new THREE.PointLight(0xffb020, 4, 4);
      glow.position.y = 1.8;
      mb.add(flag, glow);
    }
    mb.position.set(carX(1) - 2 + (k - MINE) * 0.9, 0, PLAT_Z1 - 1.5);
    mailRow.add(mb);
    mailboxes.push({ name: mine ? "Your mailbox" : fam, role: mine ? "Your report is inside" : "Postilaatikko", kind: mine ? "mailbox" : "thing", info: `The ${fam} family's mailbox. Not yours. Finns trust each other's mailboxes, so don't open it.`, mesh: mb, family: fam });
  });
  // snow drifts along the road
  const driftM = mat(0xffffff, { roughness: 1 });
  for (let k = 0; k < 40; k++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.6 + Math.random() * 0.8, 10, 6), driftM);
    d.scale.y = 0.25;
    d.position.set(carX(1) - 14 + Math.random() * 26, 0, PLAT_Z0 + 2 + Math.random() * (PLAT_Z1 - PLAT_Z0 - 3));
    mailRow.add(d);
  }

  // ---------- sauna car: benches, kiuas, steam, avanto ice bath ----------
  const sauna = cars[-1];
  const plankM = mat(0xd9a066);
  for (const [y, z, d] of [[0.45, -1.05, 1.0], [0.95, -1.45, 0.6]]) {
    const bench = box(6.5, 0.12, d, plankM);
    bench.position.set(-3.5, y, z);
    const front = box(6.5, y, 0.08, plankM);
    front.position.set(-3.5, y / 2, z + d / 2);
    sauna.add(bench, front);
  }
  const kiuas = new THREE.Group();
  const stove = box(0.7, 0.8, 0.7, mat(0x27272a, { metalness: 0.6, roughness: 0.4 }));
  stove.position.y = 0.4;
  kiuas.add(stove);
  for (let k = 0; k < 14; k++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1 + Math.random() * 0.05), mat(0x57534e));
    s.position.set((Math.random() - 0.5) * 0.55, 0.85 + Math.random() * 0.12, (Math.random() - 0.5) * 0.55);
    kiuas.add(s);
  }
  const ember = new THREE.PointLight(0xff6a00, 2.5, 5);
  ember.position.y = 0.9;
  kiuas.add(ember);
  kiuas.position.set(-0.8, 0, 1.1);
  sauna.add(kiuas);
  const kiulu = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.25, 12), mat(0x8b5a2b));
  kiulu.position.set(-1.6, 0.13, 1.2);
  sauna.add(kiulu);
  // steam
  const steamN = 300;
  const steamG = new THREE.BufferGeometry();
  const steamPos = new Float32Array(steamN * 3);
  const resetSteam = (k) => { steamPos[k * 3] = -0.8 + (Math.random() - 0.5) * 0.5; steamPos[k * 3 + 1] = 1 + Math.random() * 1.6; steamPos[k * 3 + 2] = 1.1 + (Math.random() - 0.5) * 0.5; };
  for (let k = 0; k < steamN; k++) resetSteam(k);
  steamG.setAttribute("position", new THREE.BufferAttribute(steamPos, 3));
  const steamM = new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0.15, depthWrite: false });
  sauna.add(new THREE.Points(steamG, steamM));
  let steamBoost = 0;
  // avanto (ice bath)
  const tub = box(2.4, 0.5, 1.6, mat(0xe2e8f0));
  tub.position.set(4.5, 0.25, 0.6);
  const water = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 1.4), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, roughness: 0.1 }));
  water.position.set(4.5, 0.48, 0.6);
  sauna.add(tub, water);
  for (let k = 0; k < 6; k++) {
    const ice = box(0.25, 0.12, 0.25, new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 }));
    ice.position.set(4.5 + (Math.random() - 0.5) * 1.8, 0.53, 0.6 + (Math.random() - 0.5) * 1.1);
    ice.rotation.y = Math.random();
    sauna.add(ice);
  }
  const towels = [0xef4444, 0x3b82f6, 0xfacc15].map((c, k) => { const t = box(0.05, 0.7, 0.4, mat(c)); t.position.set(6.6, 1.3, -1.6 + 0.02 + k * 0.001); t.position.x = 6.2 + k * 0.5; return t; });
  sauna.add(...towels);
  things.push(
    { name: "Kiuas", role: "Sauna stove", kind: "loyly", info: "Löyly! You threw water on the stones. +10 sisu. Your agents keep researching while you sweat.", mesh: kiuas },
    { name: "Avanto", role: "Ice bath · 4 °C", kind: "thing", info: "The avanto. Real Finns go sauna → ice bath → sauna. Your heart rate just doubled, and so did your startup's runway (not really).", mesh: water },
    { name: "Kiulu", role: "Sauna bucket", kind: "thing", info: "The kiulu and kauha (bucket and ladle). Never throw löyly without asking the others first. Sauna etiquette.", mesh: kiulu }
  );

  // ---------- characters ----------
  const player = makePerson(0xff7a1a, true);
  scene.add(player);
  const agents = {};
  const passengers = {};
  const walkers = [];
  const conductor = makeActor("Konduktööri", "Conductor", 0x1e3a8a, scene, true);
  conductor.kind = "conductor";
  conductor.idle = "Lippu, kiitos! (Ticket, please!)";
  conductor.mesh.position.set(carX(1) - 6, 0, 0);
  let conductorDir = 1;

  // background passengers: a sleeper and grumpy Pertti (easter eggs)
  const extras = [];
  const sleeper = makeActor("Seppo", "Night-train sleeper", 0x64748b, scene);
  seatAt(sleeper, takeSeat(0, -1.35, 3));
  sleeper.mesh.rotation.z = 0.35;
  sleeper.kind = "extra";
  sleeper.idle = "Zzz… mmh… is this Oulu already? …zzz";
  const pertti = makeActor("Pertti", "Grumpy regular", 0x7f1d1d, scene);
  seatAt(pertti, takeSeat(1, 1.15, 0));
  pertti.kind = "extra";
  pertti.idle = "Perkele! The coffee in the restaurant car was €4.20. In MY day it was a markka.";
  extras.push(sleeper, pertti);

  function takeSeat(car, z, n) {
    const s = seats.filter((q) => q.car === car && q.z === z)[n] || seats.find((q) => q.car === car && !q.taken);
    s.taken = true;
    return s;
  }
  function seatAt(a, s) {
    a.seat = new THREE.Vector3(carX(s.car) + s.x, 0, s.z);
    a.mesh.position.copy(a.seat);
    a.mesh.rotation.y = s.z < 0 ? 0 : Math.PI;
    a.sitting = true;
  }
  function makeWalker(a) {
    a.walkTo = (v, cb) => { a.sitting = false; a.target = new THREE.Vector3(v.x, 0, THREE.MathUtils.clamp(v.z, -0.4, 0.4)); a.onArrive = cb; };
    a.returnToSeat = () =>
      a.walkTo(new THREE.Vector3(a.seat.x, 0, 0), () => {
        a.target = a.seat.clone();
        a.onArrive = () => { a.sitting = true; a.mesh.rotation.y = a.seat.z < 0 ? 0 : Math.PI; };
      });
    walkers.push(a);
  }

  function seatPlayer(tier) {
    const car = tier === "eco" ? 0 : 1;
    player.position.set(carX(car) + (tier === "plus" ? 3 : -3), 0, 0);
  }

  function clearActors(dict) {
    for (const a of Object.values(dict)) { scene.remove(a.mesh); const k = walkers.indexOf(a); if (k >= 0) walkers.splice(k, 1); }
    for (const k of Object.keys(dict)) delete dict[k];
  }

  function setupAgents(tier, cfg, labelFn) {
    clearActors(agents);
    clearActors(passengers);
    seats.forEach((s) => (s.taken = s.taken && (s === sleeperSeat || s === perttiSeat)));
    const car = tier === "eco" ? 0 : 1;
    const pool = seats.filter((s) => s.car === car && !s.taken && (tier !== "plus" || s.kind === "plus" || s.kind === "extra"));
    const colors = [0xe11d48, 0x7c3aed, 0x0891b2, 0x16a34a, 0xdb2777];
    Object.entries(cfg).forEach(([key, info], i) => {
      const s = pool[(i * 3 + 1) % pool.length];
      s.taken = true;
      const a = makeActor(info.name, info.role, colors[i % colors.length], scene);
      Object.assign(a, { key, kind: "agent", idle: `I'm ${info.name}, your ${info.role.toLowerCase()}. Working on it!` });
      seatAt(a, s);
      a.laptop = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.02), new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0x38bdf8, emissiveIntensity: 0.6 }));
      a.laptop.position.set(0, 0.95, 0.28);
      a.laptop.rotation.x = -0.4;
      a.mesh.add(a.laptop);
      makeWalker(a);
      labelFn(a);
      agents[key] = a;
    });
    world.tier = tier;
  }

  // Simulated buyers sit among the passengers in your carriage.
  function setupPassengers(personas, labelFn) {
    clearActors(passengers);
    const car = world.tier === "eco" ? 0 : 1;
    const pool = seats.filter((s) => s.car === car && !s.taken);
    const colors = [0x0ea5e9, 0xf97316, 0x84cc16];
    personas.forEach((p, i) => {
      const s = pool[(i * 4 + 6) % pool.length];
      s.taken = true;
      const a = makeActor(p.name, "Passenger", colors[i % colors.length], scene);
      Object.assign(a, { key: p.id, kind: "passenger", persona: p, idle: p.opener });
      seatAt(a, s);
      makeWalker(a);
      labelFn(a);
      passengers[p.id] = a;
    });
  }
  const sleeperSeat = seats.find((s) => s.taken && s.car === 0);
  const perttiSeat = seats.find((s) => s.taken && s.car === 1);

  // ---------- scenery ----------
  // Grass: neutral noise tinted by the material colour, scrolled with the train's speed.
  const grassTex = noiseTexture(1400, 2.2, 6);
  grassTex.repeat.set(600 / 6, 300 / 6);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 300), mat(0x4d7c3a, { roughness: 1, map: grassTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(20, GROUND_Y, 0);
  ground.receiveShadow = true;
  scene.add(ground);

  // Track: gravel embankment, wooden sleepers, steel rails. The world moves, the train stays,
  // so each track group slides back and wraps every 4.8 m (8 sleepers, 2 gravel tiles).
  const SLEEPER_GAP = 0.6;
  const TRACK_LEN = 280;
  const WRAP = 4.8;
  const ballastM = mat(0x8a857c, { map: noiseTexture(2600, 3, 2.4), roughness: 1 });
  const sleeperM = mat(0x5a4636, { roughness: 0.95 });
  const railM = mat(0x7d828a, { metalness: 0.85, roughness: 0.35 });
  const railHeadM = mat(0xc9ced6, { metalness: 0.9, roughness: 0.2 });
  const tracks = [];
  for (const tz of [0, SIDING_Z]) {
    const g = new THREE.Group();
    g.position.z = tz;
    const shape = new THREE.Shape([
      new THREE.Vector2(-2.8, GROUND_Y), new THREE.Vector2(2.8, GROUND_Y),
      new THREE.Vector2(1.7, RAIL_TOP - 0.27), new THREE.Vector2(-1.7, RAIL_TOP - 0.27),
    ]);
    const bedG = new THREE.ExtrudeGeometry(shape, { depth: TRACK_LEN, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-TRACK_LEN / 2 + 20, 0, 0);
    const bed = new THREE.Mesh(bedG, ballastM);
    bed.receiveShadow = true;
    g.add(bed);
    const n = Math.floor(TRACK_LEN / SLEEPER_GAP);
    const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.16, 2.6), sleeperM, n);
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < n; k++) sleepers.setMatrixAt(k, m4.makeTranslation(-TRACK_LEN / 2 + 20 + k * SLEEPER_GAP, RAIL_TOP - 0.2, 0));
    sleepers.receiveShadow = true;
    g.add(sleepers);
    for (const rz of [-GAUGE / 2, GAUGE / 2]) {
      const web = box(TRACK_LEN, 0.12, 0.07, railM);
      web.position.set(20, RAIL_TOP - 0.075, rz);
      const head = box(TRACK_LEN, 0.03, 0.075, railHeadM);
      head.position.set(20, RAIL_TOP - 0.015, rz);
      g.add(web, head);
    }
    scene.add(g);
    tracks.push(g);
  }
  let trackDist = 0;

  // Catenary: masts between the two tracks with arms reaching over both, and the contact wires.
  const mastM = mat(0x8b9097, { metalness: 0.5, roughness: 0.5 });
  const masts = [];
  const MAST_Z = SIDING_Z / 2;
  const WIRE_Y = 4.1;
  for (let k = 0; k < 9; k++) {
    const m = new THREE.Group();
    const pole = box(0.22, WIRE_Y + 0.7 - GROUND_Y, 0.22, mastM);
    pole.position.y = (WIRE_Y + 0.7 + GROUND_Y) / 2;
    const arm = box(0.07, 0.07, Math.abs(SIDING_Z) + 1.2, mastM);
    arm.position.y = WIRE_Y + 0.45;
    m.add(pole, arm);
    for (const dz of [-MAST_Z, SIDING_Z - MAST_Z]) {
      const hanger = box(0.03, 0.45, 0.03, mastM);
      hanger.position.set(0, WIRE_Y + 0.22, dz);
      m.add(hanger);
    }
    m.position.set(-110 + k * 30, 0, MAST_Z);
    scene.add(m);
    masts.push(m);
  }
  const wireM = new THREE.LineBasicMaterial({ color: 0x2b2f36, transparent: true, opacity: 0.7 });
  for (const wz of [0, SIDING_Z])
    for (const dy of [0, 0.45])
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-120, WIRE_Y + dy, wz), new THREE.Vector3(160, WIRE_Y + dy, wz)]), wireM));

  const trees = [];
  const trunkG = new THREE.CylinderGeometry(0.12, 0.16, 1, 6);
  const crownG = new THREE.ConeGeometry(1, 2.6, 7);
  const capG = new THREE.ConeGeometry(0.55, 1.0, 7);
  const trunkM = mat(0x5b3a1e);
  const crownM = mat(0x1f5130);
  const capM = mat(0xffffff);
  const birchM = mat(0xe7e5e4);
  const birchCrownM = mat(0x8aa83c);
  for (let i = 0; i < 280; i++) {
    const side = i % 2 ? 1 : -1;
    const t = new THREE.Group();
    const birch = Math.random() < 0.25;
    const trunk = new THREE.Mesh(trunkG, birch ? birchM : trunkM);
    trunk.position.y = 0.5;
    const crown = new THREE.Mesh(birch ? new THREE.SphereGeometry(0.9, 7, 6) : crownG, birch ? birchCrownM : crownM);
    crown.position.y = birch ? 1.9 : 2.1;
    crown.castShadow = true;
    const cap = new THREE.Mesh(capG, capM);
    cap.position.y = 3.0;
    t.add(trunk, crown, cap);
    t.scale.setScalar(0.7 + Math.random() * 1.1);
    t.position.set(-100 + Math.random() * 220, GROUND_Y, side > 0 ? PLAT_Z1 + 4 + Math.random() * 35 : SIDING_Z - 4 - Math.random() * 40);
    t.userData = { cap, birch };
    scene.add(t);
    trees.push(t);
  }
  const snowN = 1800;
  const snowG = new THREE.BufferGeometry();
  const snowPos = new Float32Array(snowN * 3);
  for (let i = 0; i < snowN; i++) {
    snowPos[i * 3] = -60 + Math.random() * 140;
    snowPos[i * 3 + 1] = GROUND_Y + Math.random() * 22;
    snowPos[i * 3 + 2] = -40 + Math.random() * 80;
  }
  snowG.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snowM = new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0 });
  scene.add(new THREE.Points(snowG, snowM));
  const auroras = [];
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.PlaneGeometry(180, 18, 60, 1);
    const m = new THREE.MeshBasicMaterial({ color: i === 1 ? 0x7cffcb : 0x34d399, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const a = new THREE.Mesh(geo, m);
    a.position.set(20, 28 + i * 5, -90 - i * 15);
    a.rotation.x = 0.25;
    a.userData.base = geo.attributes.position.array.slice();
    scene.add(a);
    auroras.push(a);
  }

  // ---------- interaction ----------
  function nearestInteractable() {
    const cands = [...Object.values(agents), ...Object.values(passengers), conductor, ...extras, ...things, ...(mailRow.visible ? mailboxes : [])];
    let best = null;
    let bestD = 1.7;
    for (const c of cands) {
      const p = c.mesh.getWorldPosition(new THREE.Vector3());
      const d = Math.hypot(p.x - player.position.x, p.z - player.position.z);
      if (d < bestD) { best = c; bestD = d; }
    }
    return best;
  }

  // ---------- walkable areas: inside the train, through open doors, on the platform ----------
  let doorsOpen = true;
  let stationName = "helsinki";
  const gear = new Set();
  const doorXs = [carX(0) + DOOR_LOCAL, carX(1) + DOOR_LOCAL];
  function insideOk(x, z) {
    if (x < carX(-1) - L / 2 + 0.5 || x > carX(2) + L / 2 - 0.5) return false;
    const wide = x > carX(2) - L / 2 || x < carX(-1) + L / 2;
    const inGap = [-1, 0, 1].some((i) => Math.abs(x - (carX(i) + L / 2 + GAP / 2)) < GAP / 2 + 0.2);
    const zLim = inGap ? 0.35 : wide ? 1.4 : 0.42;
    return Math.abs(z) <= zLim;
  }
  function canStand(x, z) {
    if (insideOk(x, z)) return true;
    if (!doorsOpen) return false;
    if (doorXs.some((d) => Math.abs(x - d) < DOOR_W / 2 - 0.15) && z > -0.42 && z < PLAT_Z0 + 0.6) return true;
    return z >= PLAT_Z0 + 0.3 && z <= PLAT_Z1 - 0.4 && x > carX(-1) - L / 2 - 14 && x < carX(2) + L / 2 + 4;
  }
  const isOutside = () => player.position.z > W / 2;
  function setStation(name) {
    stationName = name;
    const label = name === "rovaniemi" ? "ROVANIEMI" : "HELSINKI";
    station.remove(stationSign);
    stationSign = makeSign(label, "#0f172a");
    stationSign.scale.set(1.6, 1.6, 1);
    stationSign.position.set(-2, 5.2, 4.62);
    station.add(stationSign);
    hallM.color.set(name === "rovaniemi" ? 0x8b5a2b : 0xb8b2a7);
    scene.remove(platSign);
    platSign = makeSign(name === "rovaniemi" ? "Rovaniemi · Napapiiri" : "Helsinki · Helsingfors", "#2f9e44");
    platSign.position.set(carX(0) + 3, 2.55, PLAT_Z0 + 3);
    scene.add(platSign);
    platM.color.set(name === "rovaniemi" ? 0xf1f5f9 : 0x9ca3af);
    mailRow.visible = name === "rovaniemi";
  }
  function wear(id) {
    if (gear.has(id)) return false;
    gear.add(id);
    if (id === "jacket") {
      const j = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.55, 4, 10), mat(0xdc2626));
      j.position.y = 0.88;
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 8, 16), mat(0xe5e7eb));
      hood.rotation.x = Math.PI / 2;
      hood.position.y = 1.32;
      player.add(j, hood);
    } else {
      for (const leg of [player.userData.legL, player.userData.legR]) {
        const b = box(0.2, 0.2, 0.26, mat(0x3f2a1d));
        b.position.y = -0.2;
        leg.add(b);
      }
    }
    return true;
  }

  // ---------- per-frame ----------
  let time = 0;
  let speedNow = 1;
  let speedTarget = 1;
  const minX = carX(-1) - L / 2 + 0.5;
  const maxX = carX(2) + L / 2 - 0.5;
  function update(dt, progress, keys, canMove) {
    time += dt;
    speedNow += (speedTarget - speedNow) * Math.min(1, dt * 1.5);
    const snow = THREE.MathUtils.smoothstep(progress, 0.3, 0.75);
    const night = THREE.MathUtils.smoothstep(progress, 0.55, 0.95);
    const sky = lerpColor(lerpColor(0xbfd8ea, 0xdfe7ef, snow), 0x0b1428, night);
    scene.background = sky;
    scene.fog.color.copy(sky);
    ground.material.color = lerpColor(lerpColor(0x4d7c3a, 0x8a9a7b, snow * 1.6), 0xf4f8fb, (snow - 0.35) / 0.65);
    crownM.color = lerpColor(0x1f5130, 0x2c4a3a, snow);
    birchCrownM.color = lerpColor(0x8aa83c, 0xe5e7eb, snow);
    sun.intensity = 1.4 * (1 - night) + 0.08;
    hemi.intensity = 1.1 * (1 - night * 0.75);
    hemi.color = lerpColor(0xffffff, 0x8fa8ff, night);
    for (const l of cabinLights) l.intensity = 2 + night * 18;
    lightStripM.emissiveIntensity = 0.4 + night * 2;
    ballastM.color = lerpColor(0x8a857c, 0xdfe5ea, (snow - 0.4) / 0.6);
    sleeperM.color = lerpColor(0x5a4636, 0x8d8a88, (snow - 0.5) / 0.5);
    snowM.opacity = snow * 0.9;
    for (const a of auroras) {
      a.material.opacity = night * 0.35;
      const arr = a.geometry.attributes.position.array;
      const base = a.userData.base;
      for (let i = 0; i < arr.length; i += 3) arr[i + 1] = base[i + 1] + Math.sin(base[i] * 0.05 + time * 0.6 + a.position.y) * 3;
      a.geometry.attributes.position.needsUpdate = true;
    }

    const speed = 26 * speedNow;
    for (const t of trees) {
      t.position.x -= speed * dt * (Math.abs(t.position.z) < 15 ? 1 : 0.6);
      if (t.position.x < -100) t.position.x += 220;
      t.userData.cap.visible = snow > 0.25 && !t.userData.birch;
      t.userData.cap.scale.setScalar(0.3 + snow);
    }
    trackDist += speed * dt;
    grassTex.offset.x = (trackDist / 6) % 1;
    for (const t of tracks) t.position.x = -(trackDist % WRAP);
    for (const m of masts) { m.position.x -= speed * dt; if (m.position.x < -110) m.position.x += 270; }
    const sp = snowG.attributes.position.array;
    for (let i = 0; i < snowN; i++) {
      sp[i * 3] -= (speed * 0.5 + 0.5) * dt;
      sp[i * 3 + 1] -= 2.2 * dt;
      if (sp[i * 3 + 1] < GROUND_Y) sp[i * 3 + 1] = 20;
      if (sp[i * 3] < -60) sp[i * 3] += 140;
    }
    snowG.attributes.position.needsUpdate = true;
    // steam rises from the kiuas
    steamBoost = Math.max(0, steamBoost - dt * 0.4);
    steamM.opacity = 0.12 + steamBoost * 0.6;
    steamM.size = 0.22 + steamBoost * 0.4;
    for (let k = 0; k < steamN; k++) {
      steamPos[k * 3 + 1] += dt * (0.4 + steamBoost * 1.5);
      steamPos[k * 3] += (Math.random() - 0.5) * dt * (0.4 + steamBoost * 3);
      if (steamPos[k * 3 + 1] > 2.7) resetSteam(k);
    }
    steamG.attributes.position.needsUpdate = true;
    ember.intensity = 2.2 + Math.sin(time * 7) * 0.4 + steamBoost * 2;

    train.position.y = speedNow > 0.1 ? Math.sin(time * 9) * 0.012 * speedNow : 0;
    train.rotation.x = Math.sin(time * 1.7) * 0.003 * speedNow;

    if (canMove) {
      const v = new THREE.Vector3(
        (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0),
        0,
        (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0)
      );
      if (v.lengthSq()) {
        // deep snow + cold outside in Rovaniemi: slower without a jacket and boots
        const mul = world.coldness() > 0 ? 0.4 + 0.3 * gear.size : stationName === "rovaniemi" && isOutside() ? 0.85 : 1;
        v.normalize().multiplyScalar(4.2 * mul * dt);
        const x = player.position.x, z = player.position.z;
        if (!canStand(x, z)) {
          // safety net: if we're ever somewhere invalid, let any move that heads back to the aisle through
          if (Math.abs(z + v.z) < Math.abs(z)) { player.position.x += v.x; player.position.z += v.z; }
        } else if (canStand(x + v.x, z + v.z)) { player.position.x += v.x; player.position.z += v.z; }
        else if (canStand(x + v.x, z)) player.position.x += v.x;
        else if (canStand(x, z + v.z)) player.position.z += v.z;
        player.rotation.y = Math.atan2(v.x, v.z);
        walkAnim(player, time * mul);
      } else idleAnim(player);
    }

    for (const a of Object.values(agents)) if (a.laptop) a.laptop.material.emissiveIntensity += (0.6 - a.laptop.material.emissiveIntensity) * dt * 2;
    for (const a of walkers) {
      stepWalker(a, dt, time);
      a.mesh.position.y = a.sitting ? -0.3 : 0;
    }
    for (const a of extras) a.mesh.position.y = -0.3;
    sleeper.mesh.rotation.z = 0.35 + Math.sin(time * 1.2) * 0.04;
    if (!conductor.target) {
      conductor.mesh.position.x += conductorDir * 1.2 * dt;
      conductor.mesh.position.z = 0;
      conductor.mesh.rotation.y = conductorDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (conductor.mesh.position.x > carX(1) + L / 2 - 1) conductorDir = -1;
      if (conductor.mesh.position.x < carX(0) - L / 2 + 1) conductorDir = 1;
      walkAnim(conductor.mesh, time);
    }
    for (const f of things) if (f.kind === "food") f.mesh.rotation.y += dt * 0.6;
  }

  function stepWalker(a, dt, time) {
    if (!a.target) return;
    const p = a.mesh.position;
    const d = new THREE.Vector3().subVectors(a.target, p);
    d.y = 0;
    if (Math.abs(d.x) > 0.15 && Math.abs(p.z) > 0.2) d.set(0, 0, -p.z); // reach the aisle first
    const len = d.length();
    if (len < 0.08) {
      p.copy(a.target);
      a.target = null;
      const cb = a.onArrive;
      a.onArrive = null;
      idleAnim(a.mesh);
      cb && cb();
      return;
    }
    d.normalize();
    p.addScaledVector(d, Math.min(len, 3 * dt));
    a.mesh.rotation.y = Math.atan2(d.x, d.z);
    walkAnim(a.mesh, time);
  }

  // ---------- camera ----------
  const camTarget = new THREE.Vector3();
  function followCamera(camera, dt, riding) {
    if (!riding) {
      const t = performance.now() / 9000;
      camera.position.set(carX(0.5) + Math.sin(t) * 22, 7, 11);
      camera.lookAt(carX(0.5) + Math.sin(t) * 18, 0.8, 0);
      return;
    }
    camTarget.lerp(new THREE.Vector3(player.position.x, 0.9, player.position.z), 1 - Math.exp(-dt * 5));
    camera.position.lerp(new THREE.Vector3(camTarget.x, 6.2, camTarget.z + 7.2), 1 - Math.exp(-dt * 4));
    camera.lookAt(camTarget);
    // shivering: the camera shakes when you're out in the cold without proper gear
    const c = world.coldness();
    if (c > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.12 * c;
      camera.position.y += (Math.random() - 0.5) * 0.12 * c;
    }
  }

  const world = {
    player, agents, passengers, conductor, pertti, sleeper, things, tier: "eco",
    seatPlayer, setupAgents, setupPassengers, nearestInteractable, update, followCamera,
    attachThingLabels: (fn) => { for (const f of [...things, ...extras]) fn(f); },
    setSpeed: (s) => (speedTarget = s),
    loyly: () => (steamBoost = 1),
    gear, wear, setStation, isOutside,
    // Closing the doors never traps the player in the doorway: step them into the aisle.
    setDoors(open) {
      doorsOpen = open;
      const p = player.position;
      if (!open && !insideOk(p.x, p.z)) p.z = THREE.MathUtils.clamp(p.z, -0.4, 0.4);
    },
    isAboard: () => insideOk(player.position.x, player.position.z),
    // 0 = warm, 1 = freezing. Only outside in Rovaniemi; each piece of gear halves it.
    coldness: () => (stationName === "rovaniemi" && isOutside() ? (2 - gear.size) / 2 : 0),
    placeOnPlatform(tier) {
      const d = tier === "eco" ? doorXs[0] : doorXs[1];
      player.position.set(d - 4, 0, PLAT_Z0 + 3.5);
      player.rotation.y = Math.PI;
    },
    doorFor: (tier) => new THREE.Vector3(tier === "eco" ? doorXs[0] : doorXs[1], 0, W / 2),
    attachMailboxLabels: (fn) => mailboxes.forEach((m) => fn(m)),
    myMailbox: () => mailboxes[MINE],
  };
  return world;
}

// ---------- helpers ----------
const headrestM = mat(0xeef2f7);
function addSeat(g, x, z, m, width, car, kind = "", flip = false) {
  const s = new THREE.Group();
  const base = box(0.6, 0.45, width, m);
  base.position.y = 0.42;
  const back = box(0.14, 0.75, width, m);
  back.position.set(flip ? 0.3 : -0.3, 0.95, 0);
  s.add(base, back);
  if (kind) {
    const head = box(0.17, 0.2, width * 0.8, headrestM);
    head.position.set(flip ? 0.3 : -0.3, 1.3, 0);
    s.add(head);
  }
  s.position.set(x, 0, z);
  g.add(s);
  return { x, z, car, kind, taken: false };
}

function makePerson(color, isPlayer = false) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.6, 4, 10), mat(color));
  body.position.y = 0.85;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), mat(0xf2c9a0));
  head.position.y = 1.5;
  head.castShadow = true;
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.35, 3, 6), mat(0x1f2937));
  legL.position.set(0, 0.3, -0.1);
  const legR = legL.clone();
  legR.position.z = 0.1;
  g.add(body, head, legL, legR);
  g.userData = { legL, legR };
  if (isPlayer) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.45, 24), new THREE.MeshBasicMaterial({ color: 0xffb020 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    g.add(ring);
  }
  return g;
}

function makeActor(name, role, color, scene, cap = false) {
  const mesh = makePerson(color);
  if (cap) {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.12, 14), mat(0x111827));
    hat.position.y = 1.68;
    mesh.add(hat);
  }
  scene.add(mesh);
  return { name, role, mesh };
}

function walkAnim(g, t) {
  const { legL, legR } = g.userData;
  if (!legL) return;
  legL.rotation.z = Math.sin(t * 10) * 0.5;
  legR.rotation.z = -Math.sin(t * 10) * 0.5;
}
function idleAnim(g) {
  const { legL, legR } = g.userData;
  if (legL) legL.rotation.z = legR.rotation.z = 0;
}

function makeSign(text, color) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const x = c.getContext("2d");
  x.fillStyle = color;
  x.fillRect(0, 0, 512, 96);
  x.fillStyle = "white";
  x.font = "bold 48px system-ui, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.68), new THREE.MeshBasicMaterial({ map: tex }));
}

// Finnish food on the restaurant counter, for the judges who aren't from here.
function buildFoods(rest) {
  const defs = [
    { name: "Karjalanpiirakka", info: "Karelian pie: rye crust filled with rice porridge, topped with egg butter. €2.50, free for judges.", make: () => { const g = new THREE.Group(); const crust = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8), mat(0x9a6b3a)); crust.scale.set(1.3, 0.3, 0.75); const fill = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 8), mat(0xfde68a)); fill.scale.set(1.2, 0.35, 0.6); fill.position.y = 0.03; g.add(crust, fill); return g; } },
    { name: "Korvapuusti", info: "Cinnamon 'slapped ear' bun with pearl sugar. Best with coffee; Finns drink the most coffee per person in the world. €3.20", make: () => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.07, 10, 20), mat(0xb7793f)); m.rotation.x = Math.PI / 2; return m; } },
    { name: "Salmiakki", info: "Salty liquorice. The national test of character. Judges from abroad: try one, we dare you. €1.00", make: () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const d = box(0.08, 0.04, 0.08, mat(0x0a0a0a)); d.rotation.y = Math.PI / 4; d.position.set((i % 2) * 0.12 - 0.06, 0, Math.floor(i / 2) * 0.12 - 0.06); g.add(d); } return g; } },
    { name: "Fazer Blue", info: "The milk chocolate in the blue wrapper. Every Finn has an opinion on it. €2.90", make: () => box(0.36, 0.04, 0.16, mat(0x1d3d8f)) },
    { name: "Glögi", info: "Hot spiced December drink with raisins and almonds. It's December, so it's mandatory. €3.50", make: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.15, 14), mat(0x8b1d2c)); m.position.y = 0.05; return m; } },
    { name: "Ruisreikäleipä", info: "Rye bread with a hole, once hung on poles under the ceiling to dry. Very Finnish, very sour. €4.00", make: () => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.06, 8, 20), mat(0x4a2e1a)); m.rotation.x = Math.PI / 2; return m; } },
    { name: "Leipäjuusto & lakka", info: "'Bread cheese' that squeaks when you eat it, warmed and served with cloudberry jam from Lapland. €5.00", make: () => { const g = new THREE.Group(); const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 20), mat(0xf5deb3)); const jam = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0xf59e0b)); jam.position.y = 0.05; g.add(ch, jam); return g; } },
    { name: "Lonkero", info: "The 'long drink': gin and grapefruit, invented for the 1952 Helsinki Olympics. A Finnish classic. €4.90", make: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 14), mat(0xe5e7eb, { metalness: 0.7, roughness: 0.3 })); m.position.y = 0.07; return m; } },
  ];
  return defs.map((d, i) => {
    const m = d.make();
    m.position.set(1.2 + i * 0.6, 1.18, -1.15);
    rest.add(m);
    return { name: d.name, info: d.info, kind: "food", role: "Ravintolavaunu", mesh: m };
  });
}

// Light grey speckle noise; the material colour tints it (gravel, grass, snow). `tile` is metres per repeat.
function noiseTexture(spots, maxR, tile) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#d9d9d9";
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < spots; i++) {
    const v = 150 + Math.random() * 105;
    x.fillStyle = `rgb(${v},${v},${v})`;
    const r = 0.8 + Math.random() * maxR;
    x.beginPath();
    x.ellipse(Math.random() * 256, Math.random() * 256, r, r * (0.6 + Math.random() * 0.5), Math.random() * 3, 0, Math.PI * 2);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / tile, 1 / tile);
  t.anisotropy = 4;
  return t;
}
