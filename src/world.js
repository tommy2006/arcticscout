import * as THREE from "three";
import { buildHelsinkiStation, buildKaamosLodge } from "./venues.js";
import { buildSanta } from "./santa.js";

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
const CARS = { "-1": ["Sauna", "#7c4a1e"], 0: ["Eco", "#2f9e44"], 1: ["Extra", "#c9a227"], 2: ["Restaurant", "#b45309"] };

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
  const creamM = mat(0xf4ead8);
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
  const doorPanelM = mat(0xf1f5f9);
  const doorFrameM = mat(0x374151, { metalness: 0.4, roughness: 0.5 });
  const sideDoors = []; // boarding doors: { leaves, cx }
  const endDoors = []; // gangway doors: { leaves, wx, auto, open }
  let sideDoorOpen = 1;

  for (const i of [-1, 0, 1, 2]) {
    const g = new THREE.Group();
    g.position.x = carX(i);
    train.add(g);
    cars[i] = g;
    const wm = i === -1 ? woodM : i === 2 ? creamM : wallM;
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
      // two leaves that slide apart along the outside of the wall
      const leaves = [-1, 1].map((sx) => {
        const leaf = doorLeaf(DOOR_W / 2, 2.05, 0.95, doorPanelM, doorFrameM, glassM, greenM);
        leaf.position.set(DOOR_LOCAL + (sx * DOOR_W) / 4, 0, W / 2 + 0.11);
        g.add(leaf);
        return leaf;
      });
      sideDoors.push({ leaves, cx: DOOR_LOCAL });
    }
    // glass gangway doors at both ends; they open for whoever walks up. The train's two outer ends stay shut.
    for (const sx of [-1, 1]) {
      const outer = (i === -1 && sx < 0) || (i === 2 && sx > 0);
      const leaves = [-1, 1].map((sz) => {
        const leaf = doorLeaf(0.55, 2.1, 0.45, doorFrameM, doorFrameM, glassM);
        leaf.rotation.y = Math.PI / 2;
        leaf.position.set(sx * (L / 2 - 0.1), 0, sz * 0.275);
        g.add(leaf);
        return leaf;
      });
      endDoors.push({ leaves, wx: carX(i) + sx * (L / 2 - 0.1), auto: !outer, open: 0 });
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
        for (const z of [-1.35, -0.82, 0.82, 1.35]) {
          if (z > 0 && Math.abs(x - DOOR_LOCAL) < DOOR_W / 2 + 0.4) continue; // keep the doorway clear
          seats.push(addSeat(g, x, z, seatM.eco, 0.5, i, "eco"));
        }
    } else if (i === 1) {
      for (let x = -L / 2 + 1.4; x < 1; x += 1.5)
        for (const z of [-1.3, -0.75, 1.15]) seats.push(addSeat(g, x, z, seatM.extra, 0.55, i, "extra"));
      for (let x = 2; x < L / 2 - 0.8; x += 1.9)
        for (const z of [-1.15, 1.15]) {
          if (z > 0 && x + 0.95 > DOOR_LOCAL - DOOR_W / 2 - 0.3) continue; // seat + table would stand in the doorway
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

  // ---------- restaurant car: booths, café counter, kitchen ----------
  // Along the car (local x): entrance with books and winter gear (−8…−5.6), six velvet booths
  // (−5.6…1.6), a standing table and the menu (1.6…4.4), the café counter across the car, the kitchen behind it.
  const blockers = []; // furniture the player can't walk through (world coords)
  const block = (car, x0, x1, z0, z1) => blockers.push({ x0: carX(car) + x0, x1: carX(car) + x1, z0, z1 });
  const rest = cars[2];
  const darkWoodM = mat(0x4a2c1a, { roughness: 0.6 });
  const velvetM = mat(0x1f4d3a, { roughness: 0.95 });
  const brassM = mat(0xc8a24a, { metalness: 0.8, roughness: 0.35 });
  const clothM = mat(0xffffff, { map: checkerTexture("#a61b1b", "#fbf7ef"), roughness: 0.9 });
  const curtainM = mat(0x7f1d1d, { roughness: 0.95 });
  const shadeM = new THREE.MeshStandardMaterial({ color: 0xffe6b0, emissive: 0xffc46b, emissiveIntensity: 0.9, side: THREE.DoubleSide });
  const whiteM = mat(0xffffff, { roughness: 0.4 });

  // dark wood wainscot, curtains at every window, a runner down the aisle
  const wain = box(L - 0.3, 0.9, 0.03, darkWoodM);
  wain.position.set(0, 0.47, -W / 2 + 0.075);
  const wainN = box(L - 0.3, 0.6, 0.03, darkWoodM);
  wainN.position.set(0, 0.32, W / 2 - 0.075);
  rest.add(wain, wainN);
  for (let x = -L / 2 + 1; x < L / 2; x += 2) {
    const valance = box(1.75, 0.22, 0.08, curtainM);
    valance.position.set(x, 2.12, -W / 2 + 0.12);
    rest.add(valance);
    for (const sx of [-1, 1]) {
      const c = box(0.28, 1.15, 0.06, curtainM);
      c.position.set(x + sx * 0.72, 1.55, -W / 2 + 0.14);
      rest.add(c);
    }
  }
  const runner = box(12.2, 0.01, 1.0, mat(0xb08a3e));
  runner.position.set(-1.7, 0.006, 0);
  const runnerIn = box(12.0, 0.012, 0.86, mat(0x6b1d1d, { roughness: 1 }));
  runnerIn.position.set(-1.7, 0.008, 0);
  rest.add(runner, runnerIn);

  // booths: velvet benches, checked tablecloth, a glowing lamp, plates, cups and a flower
  const plateG = new THREE.CylinderGeometry(0.11, 0.09, 0.02, 18);
  const cupG = new THREE.CylinderGeometry(0.04, 0.035, 0.07, 12);
  function booth(cx, side, highBack) {
    const g = new THREE.Group();
    g.position.set(cx, 0, side * 1.25);
    rest.add(g);
    const top = box(0.95, 0.05, 0.8, darkWoodM);
    top.position.y = 0.75;
    const cloth = box(1.0, 0.012, 0.86, clothM);
    cloth.position.y = 0.782;
    const leg = box(0.1, 0.72, 0.1, darkWoodM);
    leg.position.y = 0.36;
    g.add(top, cloth, leg);
    for (const sx of [-1, 1]) {
      const seat = box(0.5, 0.45, 0.95, velvetM);
      seat.position.set(sx * 0.82, 0.42, 0);
      const h = highBack ? 0.85 : 0.5;
      const back = box(0.14, h, 0.95, velvetM);
      back.position.set(sx * 1.04, 0.645 + h / 2, 0);
      const cap = box(0.18, 0.05, 0.99, darkWoodM);
      cap.position.set(sx * 1.04, 0.67 + h, 0);
      const plate = new THREE.Mesh(plateG, whiteM);
      plate.position.set(sx * 0.27, 0.798, 0);
      const cup = new THREE.Mesh(cupG, whiteM);
      cup.position.set(sx * 0.3, 0.825, -side * 0.24);
      g.add(seat, back, cap, plate, cup);
    }
    const wz = side * 0.27; // lamp and flower sit on the wall side of the table
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 12), brassM);
    base.position.set(-0.08, 0.805, wz);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), brassM);
    stem.position.set(-0.08, 0.92, wz);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.12, 14, 1, true), shadeM);
    shade.position.set(-0.08, 1.04, wz);
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.1, 10), mat(0x60a5fa, { roughness: 0.2 }));
    vase.position.set(0.12, 0.84, wz);
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat([0xef4444, 0xfacc15, 0xf8fafc][Math.floor(Math.random() * 3)]));
    bloom.position.set(0.12, 0.93, wz);
    g.add(base, stem, shade, vase, bloom);
    block(2, cx - 1.15, cx + 1.15, side < 0 ? -2 : 0.72, side < 0 ? -0.72 : 2);
  }
  for (const cx of [-4.4, -2.0, 0.4]) {
    booth(cx, -1, true);
    booth(cx, 1, false); // lower backs on the near side so the camera can see over them
  }
  const diningLight = new THREE.PointLight(0xffc98a, 0, 8);
  diningLight.position.set(-2, 2.3, 0);
  rest.add(diningLight);
  cabinLights.push(diningLight);

  // entrance: a bookshelf (Moomins, crosswords) opposite the winter-gear rack
  const shelf = new THREE.Group();
  const shelfBody = box(1.3, 1.7, 0.36, darkWoodM);
  shelfBody.position.y = 0.85;
  shelf.add(shelfBody);
  const bookColors = [0x1d4ed8, 0xb91c1c, 0x15803d, 0xca8a04, 0x7c3aed, 0xf8fafc, 0x0f766e];
  for (const y of [0.25, 0.75, 1.25])
    for (let k = 0, x = -0.55; x < 0.5; k++) {
      const w = 0.06 + Math.random() * 0.06;
      const h = 0.26 + Math.random() * 0.12;
      const book = box(w, h, 0.22, mat(bookColors[(k + Math.round(y * 4)) % bookColors.length]));
      book.position.set(x + w / 2, y + h / 2, 0.1);
      shelf.add(book);
      x += w + 0.01;
    }
  shelf.position.set(-7.0, 0, -1.55);
  rest.add(shelf);
  block(2, -7.7, -6.3, -2, -1.3);

  // a standing table with two bar stools, the chalk menu and a big plant before the counter
  const ht = new THREE.Group();
  const htTop = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 24), darkWoodM);
  htTop.position.y = 1.06;
  const htPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.04, 8), brassM);
  htPole.position.y = 0.52;
  const htBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 20), darkWoodM);
  htBase.position.y = 0.015;
  const htCup = new THREE.Mesh(cupG, whiteM);
  htCup.position.set(0.1, 1.115, 0.05);
  ht.add(htTop, htPole, htBase, htCup);
  for (const sx of [-1, 1]) {
    const stoolSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 18), velvetM);
    stoolSeat.position.set(sx * 0.62, 0.76, 0);
    const stoolPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.74, 8), brassM);
    stoolPole.position.set(sx * 0.62, 0.37, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 18), brassM);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx * 0.62, 0.3, 0);
    ht.add(stoolSeat, stoolPole, ring);
  }
  ht.position.set(2.9, 0, -1.2);
  rest.add(ht);
  block(2, 2.1, 3.7, -2, -0.78);
  const menuStand = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.85),
    new THREE.MeshStandardMaterial({ map: chalkTexture(["MENU", "Salmon soup €12.90", "Reindeer stew €18.90", "Karelian pie €2.50", "Mulled wine €3.50"]), side: THREE.DoubleSide })
  );
  board.position.y = 0.75;
  board.rotation.x = -0.12;
  const easel = box(0.04, 1.3, 0.04, darkWoodM);
  easel.position.set(0, 0.62, -0.12);
  easel.rotation.x = 0.2;
  menuStand.add(board, easel);
  menuStand.position.set(2.2, 0, 1.35);
  menuStand.rotation.y = -0.5;
  rest.add(menuStand);
  makePlant(rest, 3.75, 1.35, 1.2);
  block(2, 1.85, 4.2, 1.0, 2);

  // the café counter across the car, foods under glass, a till at the end
  const counterM = mat(0x5a3220, { roughness: 0.6 });
  const stoneM = mat(0xe7e2da, { roughness: 0.35 });
  const counterBody = box(0.8, 1.02, 2.78, counterM);
  counterBody.position.set(5.0, 0.51, -0.39);
  const counterTop = box(0.92, 0.05, 2.86, stoneM);
  counterTop.position.set(5.0, 1.045, -0.39);
  const footRail = box(0.05, 0.05, 2.7, brassM);
  footRail.position.set(4.52, 0.16, -0.39);
  const caseGlass = box(0.72, 0.32, 1.92, glassM);
  caseGlass.position.set(5.0, 1.23, -0.72);
  const caseTop = box(0.04, 0.03, 1.96, darkWoodM); // just a front rail, so the food stays visible from above
  caseTop.position.set(4.64, 1.4, -0.72);
  const till = box(0.26, 0.16, 0.3, mat(0x1f2937, { metalness: 0.4 }));
  till.position.set(5.08, 1.15, 0.65);
  const tillScreen = box(0.02, 0.14, 0.22, new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.6 }));
  tillScreen.position.set(4.94, 1.3, 0.65);
  rest.add(counterBody, counterTop, footRail, caseGlass, caseTop, till, tillScreen);
  for (let k = 0; k < 3; k++) {
    const panel = box(0.02, 0.6, 0.7, darkWoodM);
    panel.position.set(4.59, 0.52, -1.45 + k * 0.92);
    rest.add(panel);
  }

  // kitchen behind the counter: tiled floor, back counter, coffee machine, glowing fridge, chalk menu
  const kFloor = box(2.5, 0.012, W - 0.1, mat(0xffffff, { map: tileTexture("#2a2a2a", "#e8e4dc", 2.5 / 0.4, (W - 0.1) / 0.4) }));
  kFloor.position.set(6.7, 0.007, 0);
  const steelM = mat(0xa1a7b0, { metalness: 0.6, roughness: 0.35 });
  // back counter in two parts so the rear door stays clear
  for (const [z0, z1] of [[-1.7, -0.62], [0.62, 1.7]]) {
    const bc = box(0.5, 0.95, z1 - z0, steelM);
    bc.position.set(7.65, 0.475, (z0 + z1) / 2);
    rest.add(bc);
  }
  const coffee = box(0.34, 0.46, 0.4, mat(0x1f2937, { metalness: 0.6, roughness: 0.3 }));
  coffee.position.set(7.62, 1.18, -1.15);
  const coffeeLight = box(0.02, 0.04, 0.04, new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2 }));
  coffeeLight.position.set(7.44, 1.3, -1.05);
  const micro = box(0.36, 0.25, 0.46, mat(0xe5e7eb));
  micro.position.set(7.62, 1.08, 1.0);
  rest.add(kFloor, coffee, coffeeLight, micro);
  for (let k = 0; k < 4; k++) {
    const c = new THREE.Mesh(cupG, whiteM);
    c.position.set(7.6, 0.99 + k * 0.07, 1.5);
    rest.add(c);
  }
  const fridge = box(0.76, 1.9, 0.5, mat(0xd4d4d8, { metalness: 0.3 }));
  fridge.position.set(5.95, 0.95, -1.5);
  const fridgeGlow = box(0.62, 1.6, 0.02, new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbfe6ff, emissiveIntensity: 0.7 }));
  fridgeGlow.position.set(5.95, 1.0, -1.24);
  rest.add(fridge, fridgeGlow);
  const bottleColors = [0x16a34a, 0xdc2626, 0xf59e0b, 0x2563eb, 0xe5e7eb];
  for (const y of [0.45, 0.95, 1.45])
    for (let k = 0; k < 4; k++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 8), mat(bottleColors[(k + y * 2) % 5 | 0]));
      b.position.set(5.72 + k * 0.15, y + 0.12, -1.3);
      rest.add(b);
    }
  const kitchenMenu = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.72),
    new THREE.MeshStandardMaterial({ map: chalkTexture(["CAFÉ", "Coffee €4.20", "Cinnamon bun €3.20", "Squeaky cheese €5.00", "Long drink €4.90"]) })
  );
  kitchenMenu.position.set(7.2, 1.85, -1.66);
  rest.add(kitchenMenu);
  const kitchenLight = new THREE.PointLight(0xfff1d6, 0, 6);
  kitchenLight.position.set(6.6, 2.3, 0);
  rest.add(kitchenLight);
  cabinLights.push(kitchenLight);
  block(2, 4.55, 8.3, -2, 2); // staff only behind the counter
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
  block(2, -7.55, -6.05, 0.95, 2);
  const gearSign = makeSign("Winter gear", "#1e3a8a");
  gearSign.scale.set(0.38, 0.38, 1);
  gearSign.position.set(-6.8, 2.12, 1.3);
  gearSign.rotation.y = 0;
  rest.add(gearSign);
  things.push(
    { name: "Winter jacket", role: "Free for travellers", kind: "gear", id: "jacket", info: "You put on a big red down jacket. Rovaniemi is −25 °C tonight.", mesh: jacketMesh },
    { name: "Winter boots", role: "Free for travellers", kind: "gear", id: "boots", info: "You put on felt-lined winter boots. Deep snow, no problem.", mesh: bootsMesh },
    { name: "Bookshelf", role: "Books and games", kind: "thing", info: "Moomin books in five languages, a worn travel guide to Lapland and three half-finished crosswords.", mesh: shelf },
    { name: "Menu", role: "Today's specials", kind: "thing", info: "Today: creamy salmon soup €12.90, and reindeer stew with mashed potato and lingonberries €18.90. Ask Tiina at the counter.", mesh: menuStand }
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
  station.visible = false; // replaced by the Helsinki Central model below
  scene.add(station);
  // Helsinki Central railway station at the start, Kaamos Lodge (with the path from the train) at the end
  // the station stands right beside the train: gates in the hall's back wall open onto the Eco and Extra doors
  const GATES = [carX(0) + DOOR_LOCAL, carX(1) + DOOR_LOCAL];
  const hcx = (GATES[0] + GATES[1]) / 2;
  const helsinki = buildHelsinkiStation({ xMin: hcx - 11.5, xMax: hcx + 11.5, zBack: PLAT_Z0 + 0.3, zFront: PLAT_Z1 - 3, gates: GATES, gateLabels: ["TRACK 9 · ECO", "TRACK 9 · EXTRA"] });
  helsinki.root.position.y = 0.012; // sit just above the platform slab (no z-fighting)
  scene.add(helsinki.root);
  const santa = buildSanta(scene); // easter egg at Rovaniemi
  const LODGE_X0 = carX(2) + L / 2 + 2;
  const lodge = buildKaamosLodge({ xStart: LODGE_X0, xEnd: LODGE_X0 + 40, zMin: 3, zMax: 17 });
  lodge.root.position.y = 0.015;
  scene.add(lodge.root);
  // platform sign that names the station
  const platSignPost = box(0.12, 2.4, 0.12, mat(0x1f2937));
  platSignPost.position.set(carX(0) + 3, 1.2, PLAT_Z0 + 3);
  scene.add(platSignPost);
  let platSign = makeSign("Helsinki", "#2f9e44");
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
    mb.position.set(LODGE_X0 + 3 + k * 1.4, 0, 7.7); // along the far side of the path to Kaamos Lodge
    mailRow.add(mb);
    mailboxes.push({ name: mine ? "Your mailbox" : fam, role: mine ? "Your report is inside" : "Mailbox", kind: mine ? "mailbox" : "thing", info: `The ${fam} family's mailbox. Not yours. Finns trust each other's mailboxes, so don't open it.`, mesh: mb, family: fam });
  });
  // snow drifts along the road
  const driftM = mat(0xffffff, { roughness: 1 });
  for (let k = 0; k < 40; k++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.6 + Math.random() * 0.8, 10, 6), driftM);
    d.scale.y = 0.25;
    do d.position.set(carX(1) - 14 + Math.random() * 70, 0, PLAT_Z0 + 2 + Math.random() * (PLAT_Z1 - PLAT_Z0 - 3));
    while (([carX(0), carX(1)].some((c) => Math.abs(d.position.x - (c + DOOR_LOCAL)) < 2) && d.position.z < PLAT_Z0 + 7) || (d.position.x > LODGE_X0 - 2 && Math.abs(d.position.z - 10) < 1.8));
    mailRow.add(d);
  }

  // ---------- sauna car: changing room (Eco end), wash room with the avanto, the sauna ----------
  const sauna = cars[-1];
  const plankM = mat(0xd9a066, { roughness: 0.85 });
  const plankDarkM = mat(0xa86f3e, { roughness: 0.9 });
  const frameM = mat(0x5b3a1e, { roughness: 0.7 });
  // `n` boards running along x, spread across z0…z1 at height y
  function slats(parent, cx, len, z0, z1, y, n, m, t = 0.05) {
    const step = (z1 - z0) / n;
    for (let k = 0; k < n; k++) {
      const sl = box(len, t, step * 0.82, m);
      sl.position.set(cx, y, z0 + step * (k + 0.5));
      parent.add(sl);
    }
  }
  // glass partition with a doorway in the aisle
  function partition(x) {
    for (const [z0, z1] of [[-W / 2 + 0.06, -0.55], [0.55, W / 2 - 0.06]]) {
      const len = z1 - z0;
      const zc = (z0 + z1) / 2;
      const low = box(0.08, 1.0, len, plankDarkM);
      low.position.set(x, 0.5, zc);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.3, len), glassM);
      pane.position.set(x, 1.65, zc);
      const top = box(0.1, 0.08, len, frameM);
      top.position.set(x, 2.32, zc);
      sauna.add(low, pane, top);
      block(-1, x - 0.05, x + 0.05, z0 < 0 ? -2 : z0, z0 < 0 ? z1 : 2);
    }
    for (const sz of [-1, 1]) {
      const post = box(0.1, 2.36, 0.08, frameM);
      post.position.set(x, 1.18, sz * 0.57);
      sauna.add(post);
    }
    const lintel = box(0.1, 0.1, 1.2, frameM);
    lintel.position.set(x, 2.3, 0);
    sauna.add(lintel);
  }
  partition(-2.5);
  partition(2.5);

  // --- the sauna (x −8…−2.5): duckboard floor, panelled walls, two-tier benches, kiuas
  const SX0 = -L / 2 + 0.1, SX1 = -2.55, SLEN = SX1 - SX0, SCX = (SX0 + SX1) / 2;
  slats(sauna, SCX, SLEN, -W / 2 + 0.08, W / 2 - 0.08, 0.016, 14, plankDarkM, 0.03);
  const wallPanel = box(SLEN, 1.32, 0.05, plankM); // a sauna has no view: wood over the windows
  wallPanel.position.set(SCX, 1.6, -W / 2 + 0.1);
  sauna.add(wallPanel);
  for (let x = SX0 + 0.3; x < SX1; x += 0.3) {
    const groove = box(0.015, 1.3, 0.01, plankDarkM);
    groove.position.set(x, 1.6, -W / 2 + 0.13);
    sauna.add(groove);
  }
  slats(sauna, SCX, SLEN - 0.1, -1.05, -0.55, 0.5, 3, plankM); // lower bench
  slats(sauna, SCX, SLEN - 0.1, -1.72, -1.05, 1.0, 4, plankM); // upper bench
  const skirtLow = box(SLEN - 0.1, 0.5, 0.04, plankDarkM);
  skirtLow.position.set(SCX, 0.25, -0.55);
  const skirtHigh = box(SLEN - 0.1, 0.5, 0.04, plankDarkM);
  skirtHigh.position.set(SCX, 0.75, -1.05);
  sauna.add(skirtLow, skirtHigh);
  for (const y of [1.3, 1.5, 1.7]) {
    const rest_ = box(SLEN - 0.1, 0.1, 0.04, plankM);
    rest_.position.set(SCX, y, -W / 2 + 0.15);
    sauna.add(rest_);
  }
  block(-1, SX0 - 0.2, SX1, -2, -0.5);
  // corner bench on the near side, where the saunatonttu sits
  slats(sauna, -6.75, 2.2, 1.0, 1.72, 0.45, 4, plankM);
  const cornerSkirt = box(2.2, 0.45, 0.04, plankDarkM);
  cornerSkirt.position.set(-6.75, 0.225, 1.0);
  sauna.add(cornerSkirt);
  block(-1, -8.2, -5.6, 0.95, 2);
  // kiuas behind a wooden guard rail
  const KX = -4.2, KZ = 1.15;
  const kiuas = new THREE.Group();
  const stove = box(0.7, 0.8, 0.7, mat(0x27272a, { metalness: 0.6, roughness: 0.4 }));
  stove.position.y = 0.4;
  kiuas.add(stove);
  for (let k = 0; k < 16; k++) {
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1 + Math.random() * 0.05), mat(0x57534e));
    st.position.set((Math.random() - 0.5) * 0.55, 0.85 + Math.random() * 0.12, (Math.random() - 0.5) * 0.55);
    kiuas.add(st);
  }
  const ember = new THREE.PointLight(0xff6a00, 2.5, 5);
  ember.position.y = 0.9;
  kiuas.add(ember);
  kiuas.position.set(KX, 0, KZ);
  sauna.add(kiuas);
  for (const [x, z] of [[KX - 0.62, 0.6], [KX + 0.62, 0.6], [KX - 0.62, 1.7], [KX + 0.62, 1.7]]) {
    const post = box(0.06, 0.9, 0.06, plankDarkM);
    post.position.set(x, 0.45, z);
    sauna.add(post);
  }
  const railFront = box(1.3, 0.06, 0.06, plankM);
  railFront.position.set(KX, 0.88, 0.6);
  sauna.add(railFront);
  for (const sx of [-1, 1]) {
    const railSide = box(0.06, 0.06, 1.1, plankM);
    railSide.position.set(KX + sx * 0.62, 0.88, 1.15);
    sauna.add(railSide);
  }
  block(-1, KX - 0.7, KX + 0.7, 0.55, 2);
  const kiulu = new THREE.Group();
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.25, 14), mat(0x8b5a2b));
  bucket.position.y = 0.13;
  const ladle = box(0.03, 0.03, 0.5, plankDarkM);
  ladle.position.set(0.05, 0.3, 0.1);
  ladle.rotation.x = 0.6;
  kiulu.add(bucket, ladle);
  kiulu.position.set(-5.25, 0, 1.35);
  sauna.add(kiulu);
  block(-1, -5.45, -5.05, 1.15, 2);
  // warm lamp and a thermometer on the wall
  const saunaLamp = box(0.5, 0.2, 0.08, new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa14a, emissiveIntensity: 1.2 }));
  saunaLamp.position.set(-3.3, 2.05, -W / 2 + 0.16);
  const thermo = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), new THREE.MeshStandardMaterial({ map: dialTexture() }));
  thermo.position.set(-6.0, 2.0, -W / 2 + 0.16);
  sauna.add(saunaLamp, thermo);
  const saunaLight = new THREE.PointLight(0xff9a4a, 0, 7);
  saunaLight.position.set(-5.2, 2.2, 0);
  sauna.add(saunaLight);
  cabinLights.push(saunaLight);
  // steam rises from the kiuas
  const steamN = 300;
  const steamG = new THREE.BufferGeometry();
  const steamPos = new Float32Array(steamN * 3);
  const resetSteam = (k) => { steamPos[k * 3] = KX + (Math.random() - 0.5) * 0.5; steamPos[k * 3 + 1] = 1 + Math.random() * 1.6; steamPos[k * 3 + 2] = KZ + (Math.random() - 0.5) * 0.5; };
  for (let k = 0; k < steamN; k++) resetSteam(k);
  steamG.setAttribute("position", new THREE.BufferAttribute(steamPos, 3));
  const steamM = new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0.15, depthWrite: false });
  sauna.add(new THREE.Points(steamG, steamM));
  let steamBoost = 0;
  // the saunatonttu, the sauna elf, on the corner bench
  const tonttu = makeTonttu();
  tonttu.position.set(-7.5, 0.475, 1.45);
  tonttu.rotation.y = 0.5;
  sauna.add(tonttu);

  // --- wash room (x −2.5…2.5): tiles, showers, a bucket shower, the avanto
  const tileM = mat(0xffffff, { map: tileTexture("#8aa0b2", "#dbe6ee", 4.9 / 0.3, (W - 0.1) / 0.3), roughness: 0.3 });
  const washFloor = box(4.9, 0.012, W - 0.1, tileM);
  washFloor.position.set(0, 0.008, 0);
  const tileWall = box(4.9, 0.86, 0.03, mat(0xffffff, { map: tileTexture("#8aa0b2", "#e6eef4", 4.9 / 0.3, 3), roughness: 0.3 }));
  tileWall.position.set(0, 0.5, -W / 2 + 0.08);
  sauna.add(washFloor, tileWall);
  const chromeM = mat(0xd1d5db, { metalness: 0.9, roughness: 0.2 });
  for (const x of [-1.8, -0.8]) {
    const pipe = box(0.04, 2.1, 0.04, chromeM);
    pipe.position.set(x, 1.05, -1.64);
    const arm = box(0.04, 0.04, 0.32, chromeM);
    arm.position.set(x, 2.1, -1.5);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.04, 16), chromeM);
    head.position.set(x, 2.06, -1.34);
    const drain = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), mat(0x374151, { metalness: 0.6 }));
    drain.rotation.x = -Math.PI / 2;
    drain.position.set(x, 0.016, -1.3);
    sauna.add(pipe, arm, head, drain);
  }
  // ämpärisuihku: a bucket of ice water you tip over your head
  const ampari = new THREE.Group();
  const bracket = box(0.04, 0.04, 0.5, frameM);
  bracket.position.set(0, 2.25, -0.25);
  const rope = box(0.012, 0.3, 0.012, mat(0xd6c7a1));
  rope.position.set(0, 2.08, -0.02);
  const ampBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.24, 14, 1, true), mat(0xa86f3e, { side: THREE.DoubleSide }));
  ampBucket.position.set(0, 1.85, 0);
  ampBucket.rotation.z = 0.15;
  const pull = box(0.01, 0.55, 0.01, mat(0xd6c7a1));
  pull.position.set(0.12, 1.5, 0);
  ampari.add(bracket, rope, ampBucket, pull);
  ampari.position.set(0.5, 0, -1.3);
  sauna.add(ampari);
  // avanto plunge pool with a ladder
  const AX = 0.9, AZ = 1.12;
  const rimM = mat(0xd6dde4, { roughness: 0.6 });
  for (const z of [0.6, 1.66]) {
    const side = box(2.3, 0.5, 0.1, rimM);
    side.position.set(AX, 0.25, z);
    sauna.add(side);
  }
  for (const sx of [-1, 1]) {
    const end = box(0.1, 0.5, 1.16, rimM);
    end.position.set(AX + sx * 1.1, 0.25, AZ);
    sauna.add(end);
  }
  const water = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 0.96), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, roughness: 0.1 }));
  water.position.set(AX, 0.4, AZ);
  sauna.add(water);
  for (let k = 0; k < 7; k++) {
    const ice = box(0.22, 0.1, 0.22, new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 }));
    ice.position.set(AX + (Math.random() - 0.5) * 1.7, 0.43, AZ + (Math.random() - 0.5) * 0.7);
    ice.rotation.y = Math.random();
    sauna.add(ice);
  }
  for (const x of [AX - 0.75, AX - 0.45]) {
    const rail = box(0.03, 0.75, 0.03, chromeM);
    rail.position.set(x, 0.55, 0.55);
    sauna.add(rail);
  }
  const ladderTop = box(0.33, 0.03, 0.03, chromeM);
  ladderTop.position.set(AX - 0.6, 0.92, 0.55);
  sauna.add(ladderTop);
  block(-1, AX - 1.15, AX + 1.15, 0.52, 2);
  // a low bench with a wash bucket and soap
  slats(sauna, -1.5, 1.6, 1.15, 1.7, 0.42, 3, plankM);
  const washBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.18, 12), mat(0x60a5fa));
  washBucket.position.set(-1.9, 0.54, 1.42);
  const soap = box(0.1, 0.04, 0.06, mat(0xfde68a));
  soap.position.set(-1.3, 0.46, 1.42);
  sauna.add(washBucket, soap);
  block(-1, -2.35, -0.65, 1.1, 2);

  // --- changing room (x 2.5…8): lockers and bench, towel shelf, sofa, drinks fridge, plant, rug
  const rug = box(4.6, 0.01, 1.15, mat(0xc2a878));
  rug.position.set(5.25, 0.006, 0);
  const rugIn = box(4.4, 0.012, 0.98, mat(0x1e5a5a, { roughness: 1 }));
  rugIn.position.set(5.25, 0.008, 0);
  sauna.add(rug, rugIn);
  const lockerBody = box(2.4, 1.92, 0.4, mat(0x22473e));
  lockerBody.position.set(6.4, 0.96, -1.55);
  sauna.add(lockerBody);
  for (let k = 0; k < 6; k++) {
    const door = box(0.37, 1.86, 0.03, mat(k % 2 ? 0x2f5d50 : 0x346a5c));
    door.position.set(5.4 + k * 0.4, 0.96, -1.34);
    const handle = box(0.02, 0.12, 0.03, brassM);
    handle.position.set(5.55 + k * 0.4, 1.05, -1.31);
    const vent = box(0.22, 0.08, 0.01, mat(0x163029));
    vent.position.set(5.4 + k * 0.4, 1.7, -1.32);
    sauna.add(door, handle, vent);
  }
  slats(sauna, 6.4, 2.4, -1.28, -0.95, 0.45, 3, plankM);
  const lockerBenchSkirt = box(2.4, 0.45, 0.04, plankDarkM);
  lockerBenchSkirt.position.set(6.4, 0.225, -0.95);
  sauna.add(lockerBenchSkirt);
  block(-1, 5.15, 7.65, -2, -0.9);
  // open shelf with stacks of folded towels
  const towelShelf = new THREE.Group();
  for (const sx of [-1, 1]) {
    const sidePanel = box(0.04, 1.6, 0.42, plankDarkM);
    sidePanel.position.set(sx * 0.98, 0.8, 0);
    towelShelf.add(sidePanel);
  }
  const towelColors = [0xf8fafc, 0x93c5fd, 0xe7d3b0, 0xfca5a5];
  for (const [k, y] of [0.05, 0.6, 1.15].entries()) {
    const board_ = box(1.96, 0.03, 0.42, plankM);
    board_.position.y = y;
    towelShelf.add(board_);
    for (let t = 0; t < 4; t++) {
      const n = 2 + ((t + k) % 3);
      for (let h = 0; h < n; h++) {
        const towel = box(0.36, 0.07, 0.32, mat(towelColors[(t + h + k) % towelColors.length], { roughness: 1 }));
        towel.position.set(-0.7 + t * 0.47, y + 0.05 + h * 0.075, 0);
        towelShelf.add(towel);
      }
    }
  }
  towelShelf.position.set(3.8, 0, -1.52);
  sauna.add(towelShelf);
  block(-1, 2.75, 4.85, -2, -1.25);
  // sofa with cushions, a side table with lonkero, a drinks fridge, a plant
  const sofaM = mat(0x44546a, { roughness: 1 });
  const sofaBase = box(2.2, 0.42, 0.66, sofaM);
  sofaBase.position.set(4.2, 0.21, 1.4);
  const sofaBack = box(2.2, 0.5, 0.16, sofaM);
  sofaBack.position.set(4.2, 0.66, 1.66);
  sauna.add(sofaBase, sofaBack);
  for (const sx of [-1, 1]) {
    const arm = box(0.16, 0.6, 0.66, sofaM);
    arm.position.set(4.2 + sx * 1.1, 0.3, 1.4);
    sauna.add(arm);
  }
  for (const [x, c] of [[3.6, 0xd4a017], [4.75, 0xb45309]]) {
    const cushion = box(0.42, 0.38, 0.12, mat(c, { roughness: 1 }));
    cushion.position.set(x, 0.62, 1.52);
    cushion.rotation.x = -0.25;
    sauna.add(cushion);
  }
  const sideTable = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 18), plankDarkM);
  sideTable.position.set(5.75, 0.25, 1.35);
  sauna.add(sideTable);
  for (const [dx, c] of [[-0.07, 0xe5e7eb], [0.08, 0xfacc15]]) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), mat(c, { metalness: 0.7, roughness: 0.3 }));
    can.position.set(5.75 + dx, 0.56, 1.35);
    sauna.add(can);
  }
  const drinksFridge = new THREE.Group();
  const dfBody = box(0.6, 0.9, 0.55, mat(0xf1f5f9));
  dfBody.position.y = 0.45;
  const dfGlow = box(0.48, 0.72, 0.02, new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbfe6ff, emissiveIntensity: 0.7 }));
  dfGlow.position.set(0, 0.46, -0.28);
  drinksFridge.add(dfBody, dfGlow);
  for (const y of [0.25, 0.55])
    for (let k = 0; k < 3; k++) {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), mat([0xe5e7eb, 0xfacc15, 0x16a34a][k], { metalness: 0.7 }));
      can.position.set(-0.14 + k * 0.14, y + 0.06, -0.24);
      drinksFridge.add(can);
    }
  drinksFridge.position.set(7.15, 0, 1.45);
  sauna.add(drinksFridge);
  makePlant(sauna, 2.9, 1.45, 1);
  block(-1, 2.7, 7.6, 0.98, 2);

  things.push(
    { name: "Sauna stove", role: "Hot stones", kind: "loyly", info: "You threw water on the hot stones and a cloud of steam rolls over the benches. Your agents keep researching while you sweat.", mesh: kiuas },
    { name: "Ice pool", role: "4 °C", kind: "thing", info: "Real Finns go sauna, ice pool, sauna. Your heart rate just doubled, and so did your startup's runway (not really).", mesh: water },
    { name: "Sauna bucket", role: "Bucket and ladle", kind: "thing", info: "A wooden bucket and ladle. Ask the others before you throw water on the stones. Sauna etiquette.", mesh: kiulu },
    { name: "Bucket shower", role: "Ice water", kind: "thing", info: "Pull the rope and ten litres of ice water land on your head. Finns call this relaxing.", mesh: ampari },
    { name: "Sauna elf", role: "Guardian of the sauna", kind: "thing", info: "Every Finnish sauna has an elf that guards it. Behave and he keeps you safe. Shout in the sauna and the steam will bite (sorry, Pertti).", mesh: tonttu },
    { name: "Drinks fridge", role: "Cold drinks", kind: "thing", info: "Ice-cold long drinks, sauna beer and lingonberry juice. After the sauna a cold drink is basically the law.", mesh: drinksFridge }
  );

  // ---------- characters ----------
  const player = makePerson(0xff7a1a, true);
  scene.add(player);
  const agents = {};
  const passengers = {};
  const walkers = [];
  const conductor = makeActor("Conductor", "Tickets", 0x1e3a8a, scene, true);
  conductor.kind = "conductor";
  conductor.idle = "Tickets, please!";
  conductor.mesh.position.set(carX(1) - 6, 0, 0);
  let conductorDir = 1;

  // background passengers: a sleeper and grumpy Pertti (easter eggs)
  const extras = [];
  const sleeper = makeActor("Seppo", "Night-train sleeper", 0x64748b, scene);
  seatAt(sleeper, takeSeat(0, -1.35, 3));
  // Seppo dozes with his head against the window (leaning sideways along the row went through the seat backs)
  sleeper.mesh.position.x += 0.06; // clear of his own backrest
  sleeper.mesh.rotation.x = -0.3;
  sleeper.kind = "extra";
  sleeper.idle = "Zzz… mmh… is this Oulu already? …zzz";
  const pertti = makeActor("Pertti", "Grumpy regular", 0x7f1d1d, scene);
  seatAt(pertti, takeSeat(1, 1.15, 0));
  pertti.kind = "extra";
  pertti.idle = "Unbelievable. The coffee in the restaurant car is €4.20. In MY day it was half that.";
  extras.push(sleeper, pertti);

  // people in the sauna and the restaurant car (seated on benches, so they get their own height)
  function seatedExtra(name, role, color, car, x, z, rotY, seatTop, idle) {
    const a = makeActor(name, role, color, scene);
    Object.assign(a, { kind: "extra", idle, baseY: seatTop - 0.945 });
    a.mesh.position.set(carX(car) + x, a.baseY, z);
    a.mesh.rotation.y = rotY;
    extras.push(a);
    return a;
  }
  seatedExtra("Kalle", "Sauna regular · 90 °C", 0xe2e8f0, -1, -6.4, -1.38, 0, 1.025, "Ahh. Throw more water on the stones, it's only 85 degrees in here.");
  seatedExtra("Marjatta", "Sauna grandma", 0xfda4af, -1, -3.7, -0.8, 0, 0.525, "Finland has three million saunas for five million people. Now sit down, and no business talk in the sauna.");
  seatedExtra("Aili", "Christmas trip to Lapland", 0x7c3aed, 2, -2.82, -1.25, Math.PI / 2, 0.645, "We take this train every December. Veikko orders the reindeer every single time.");
  seatedExtra("Veikko", "Eating reindeer stew", 0x334155, 2, -1.18, -1.25, -Math.PI / 2, 0.645, "Reindeer stew with mashed potato and lingonberries. Best thing on this train.");
  const jari = seatedExtra("Jari", "Reading the newspaper", 0x0f766e, 2, -3.58, 1.25, -Math.PI / 2, 0.645, "Says here some startup lets AI agents research competitors while you ride a train. Who would pay for that? …How much is it?");
  const paper = box(0.5, 0.34, 0.02, mat(0xe7e5e4));
  paper.position.set(0, 1.12, 0.3);
  paper.rotation.x = -0.35;
  jari.mesh.add(paper);
  // Tiina works the café counter
  const server = makeActor("Tiina", "Server", 0x111827, scene);
  const apron = box(0.34, 0.55, 0.04, mat(0xf8fafc));
  apron.position.set(0, 0.8, 0.23);
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.08, 16), mat(0x7f1d1d));
  capTop.position.y = 1.66;
  const brim = box(0.2, 0.02, 0.14, mat(0x7f1d1d));
  brim.position.set(0, 1.63, 0.2);
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16), steelM);
  tray.position.set(0.2, 1.08, 0.28);
  const trayCup = new THREE.Mesh(cupG, whiteM);
  trayCup.position.set(0.2, 1.13, 0.28);
  server.mesh.add(apron, capTop, brim, tray, trayCup);
  Object.assign(server, { kind: "staff", baseY: 0, idle: "Welcome! Coffee, a cinnamon bun, mulled wine? Everything on the counter is free for judges today. Don't tell Pertti." });
  server.mesh.position.set(carX(2) + 6.0, 0, 0.5);
  server.mesh.rotation.y = -Math.PI / 2;
  extras.push(server);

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

  // ---------- an occasional train passing the other way on the second track ----------
  const passer = new THREE.Group();
  const pWhite = mat(0xeef2f6), pGreen = mat(0x1f9d55), pDark = mat(0x1e293b), pGlass = mat(0x0b1220, { emissive: 0xffd9a0, emissiveIntensity: 0.35 });
  for (let k = 0; k < 6; k++) {
    const car = new THREE.Group();
    const body = box(15.6, 3.1, 3.2, pWhite);
    body.position.y = 1.55;
    const stripe = box(15.7, 0.35, 3.25, pGreen);
    stripe.position.y = 0.75;
    const win = box(14.4, 0.8, 3.26, pGlass);
    win.position.y = 2.0;
    const skirt = box(15.6, 0.5, 3.0, pDark);
    skirt.position.y = -0.2;
    car.add(body, stripe, win, skirt);
    if (k === 0) { const nose = box(1.6, 2.4, 3.0, pGreen); nose.position.set(-8.4, 1.2, 0); car.add(nose); }
    car.position.x = k * 16.2;
    passer.add(car);
  }
  passer.position.set(400, RAIL_TOP + 0.2, SIDING_Z);
  passer.visible = false;
  scene.add(passer);
  let passerNext = 25 + Math.random() * 20; // seconds of riding until the next one

  // ---------- interaction ----------
  function nearestInteractable() {
    const cands = [...Object.values(agents), ...Object.values(passengers), conductor, ...extras, ...things, ...(mailRow.visible ? mailboxes : []), ...(helsinki.root.visible ? helsinki.things : []), ...(lodge.root.visible ? lodge.things : []), ...(santa.isUp() ? [santa.actor] : [])];
    let best = null;
    let bestD = 1.7;
    for (const c of cands) {
      if (c.station && c.station !== stationName) continue;
      if (c.enabled && !c.enabled()) continue;
      const p = c.mesh.getWorldPosition(new THREE.Vector3());
      const d = Math.hypot(p.x - player.position.x, p.z - player.position.z) - (c.kind === "staff" ? 1.0 : 0);
      if (d < bestD) { best = c; bestD = d; }
    }
    return best;
  }

  // ---------- walkable areas: inside the train, through open doors, on the platform ----------
  let doorsOpen = true;
  let stationName = "helsinki";
  const gear = new Set();
  const doorXs = [carX(0) + DOOR_LOCAL, carX(1) + DOOR_LOCAL];
  const extraWalk = { helsinki: [], rovaniemi: [] }; // open-world walkable rects { x0, x1, z0, z1 } per station (src/ow)
  const clearRects = { helsinki: [], rovaniemi: [] }; // hide the scrolling scenery trees here while stopped
  let warmth = () => 1; // multiplier on the cold (glögi, wool socks, a campfire), set by src/ow
  const extraBlockers = []; // obstacles added later: circles { x, z, r, station } or boxes { x0, x1, z0, z1, station }
  function insideOk(x, z) {
    if (x < carX(-1) - L / 2 + 0.5 || x > carX(2) + L / 2 - 0.5) return false;
    const wide = x > carX(2) - L / 2 || x < carX(-1) + L / 2;
    const inGap = [-1, 0, 1].some((i) => Math.abs(x - (carX(i) + L / 2 + GAP / 2)) < GAP / 2 + 0.2);
    const zLim = inGap ? 0.35 : wide ? 1.4 : 0.42;
    if (Math.abs(z) > zLim) return false;
    for (const b of blockers) if (x > b.x0 - 0.22 && x < b.x1 + 0.22 && z > b.z0 - 0.22 && z < b.z1 + 0.22) return false;
    return true;
  }
  function canStand(x, z) {
    if (insideOk(x, z)) return true;
    if (!doorsOpen) return false;
    if (doorXs.some((d) => Math.abs(x - d) < DOOR_W / 2 - 0.15) && z > -0.42 && z < PLAT_Z0 + 0.6) return true;
    // the open platform (not at Helsinki: there you go through the station hall)
    if (stationName !== "helsinki" && z >= PLAT_Z0 + 0.3 && z <= PLAT_Z1 - 0.4 && x > carX(-1) - L / 2 - 14 && x < carX(2) + L / 2 + 4) return true;
    const inRect = (r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
    const freeOf = () => !extraBlockers.some((b) => (b.station ? b.station === stationName : true) &&
      (b.r ? Math.hypot(x - b.x, z - b.z) < b.r : x > b.x0 - 0.22 && x < b.x1 + 0.22 && z > b.z0 - 0.22 && z < b.z1 + 0.22));
    if (stationName === "helsinki" && helsinki.walk.some(inRect)) return freeOf();
    if (stationName === "rovaniemi" && lodge.walk.some(inRect)) return !lodge.blockers.some((b) => Math.hypot(x - b.x, z - b.z) < b.r) && freeOf();
    if (extraWalk[stationName]?.some(inRect)) return freeOf() && (stationName !== "rovaniemi" || !lodge.blockers.some((b) => Math.hypot(x - b.x, z - b.z) < b.r));
    return false;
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
    platSign = makeSign(name === "rovaniemi" ? "Rovaniemi" : "Helsinki", "#2f9e44");
    platSign.position.set(carX(0) + 3, 2.55, PLAT_Z0 + 3);
    scene.add(platSign);
    // at Helsinki the station hall stands here; while riding there is no station at all
    platSign.visible = platSignPost.visible = name === "rovaniemi";
    platform.visible = name !== "riding";
    platM.color.set(name === "rovaniemi" ? 0xf1f5f9 : 0x9ca3af);
    mailRow.visible = name === "rovaniemi";
    helsinki.root.visible = name === "helsinki";
    lodge.root.visible = name === "rovaniemi";
    if (name === "helsinki") santa.reset();
  }
  const gearMeshes = [];
  // a new journey starts in your ordinary clothes again
  function resetGear() {
    for (const m of gearMeshes) m.removeFromParent();
    gearMeshes.length = 0;
    gear.clear();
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
      gearMeshes.push(j, hood);
    } else {
      for (const leg of [player.userData.legL, player.userData.legR]) {
        const b = box(0.2, 0.2, 0.26, mat(0x3f2a1d));
        b.position.y = -0.2;
        leg.add(b);
        gearMeshes.push(b);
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
    if (helsinki.root.visible) helsinki.update(player);
    santa.update(dt, time);
    // keep background scenery trees out of the station square and the lodge grounds while stopped there
    const clearX = stationName === "helsinki" ? [hcx - 30, hcx + 30] : stationName === "rovaniemi" ? [34, 100] : null;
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
    // passing train: only while we're moving; it comes towards us, so it's fast relative to us
    if (passer.visible) {
      passer.position.x -= (speed + 32) * dt;
      if (passer.position.x < -260) passer.visible = false;
    } else if (speedNow > 0.6 && (passerNext -= dt) <= 0) {
      passer.position.x = 170;
      passer.visible = true;
      passerNext = 40 + Math.random() * 35;
    }
    for (const t of trees) {
      t.visible = !(clearX && speedNow < 0.05 && t.position.x > clearX[0] && t.position.x < clearX[1] && t.position.z > 0 && t.position.z < 40) &&
        !(speedNow < 0.05 && clearRects[stationName]?.some((r) => t.position.x > r.x0 && t.position.x < r.x1 && t.position.z > r.z0 && t.position.z < r.z1));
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
        const jog = keys.has("shift") ? 1.7 : 1; // Shift to jog on the long walks
        v.normalize().multiplyScalar(4.2 * mul * jog * dt);
        const x = player.position.x, z = player.position.z;
        const tryMove = (dx, dz) => (canStand(x + dx, z + dz) ? ((player.position.x += dx), (player.position.z += dz), true) : false);
        const inTrain = Math.abs(z) < W / 2;
        // drift toward the aisle centre line (at most as far as one step) while walking along the train
        const toCentre = -Math.sign(z) * Math.min(Math.abs(z), Math.max(Math.abs(v.x), Math.abs(v.z)));
        if (!canStand(x, z)) {
          // safety net: if we're ever somewhere invalid, let any move that heads back to the aisle through
          if (Math.abs(z + v.z) < Math.abs(z)) { player.position.x += v.x; player.position.z += v.z; }
          else if (inTrain && toCentre) player.position.z += toCentre;
        } else if (tryMove(v.x, v.z)) { /* free move */ }
        else if (tryMove(v.x, 0)) { /* slide along a wall */ }
        else if (v.x && inTrain && tryMove(v.x, toCentre)) { /* narrow aisle or gangway: ease into it */ }
        else if (v.z && tryMove(0, v.z)) { /* slide the other way */ }
        else if (v.x && inTrain && toCentre) tryMove(0, toCentre);
        player.rotation.y = Math.atan2(v.x, v.z);
        walkAnim(player, time * mul);
      } else idleAnim(player);
    }

    for (const a of Object.values(agents)) if (a.laptop) a.laptop.material.emissiveIntensity += (0.6 - a.laptop.material.emissiveIntensity) * dt * 2;
    for (const a of walkers) {
      stepWalker(a, dt, time);
      a.mesh.position.y = a.sitting ? -0.3 : 0;
    }
    // boarding doors slide with the station state; gangway doors open for anyone within reach
    sideDoorOpen += ((doorsOpen ? 1 : 0) - sideDoorOpen) * Math.min(1, dt * 5);
    for (const d of sideDoors)
      d.leaves.forEach((leaf, k) => (leaf.position.x = d.cx + (k ? 1 : -1) * (DOOR_W / 4 + sideDoorOpen * (DOOR_W / 2 - 0.04))));
    const movers = [player, conductor.mesh, ...walkers.map((w) => w.mesh)];
    for (const d of endDoors) {
      const near = d.auto && movers.some((m) => Math.abs(m.position.x - d.wx) < 1.7 && Math.abs(m.position.z) < 1.0);
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 7);
      d.leaves.forEach((leaf, k) => (leaf.position.z = (k ? 1 : -1) * (0.275 + d.open * 0.5)));
    }
    for (const a of extras) a.mesh.position.y = a.baseY ?? -0.3;
    // Tiina drifts between the till and the coffee machine
    server.mesh.position.z = 0.25 + Math.sin(time * 0.35) * 0.5;
    walkAnim(server.mesh, time * 0.5);
    sleeper.mesh.rotation.x = -0.3 + Math.sin(time * 1.2) * 0.03; // breathing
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
  const camLook = new THREE.Vector3();
  let snapCam = false;
  function followCamera(camera, dt, riding) {
    if (!riding) {
      const t = performance.now() / 9000;
      camera.position.set(carX(0.5) + Math.sin(t) * 22, 7, 11);
      camera.lookAt(carX(0.5) + Math.sin(t) * 18, 0.8, 0);
      return;
    }
    camTarget.lerp(new THREE.Vector3(player.position.x, 0.9, player.position.z), 1 - Math.exp(-dt * 5));
    // wider shot outside the big buildings so the station facade and the lodge fit on screen
    const where = world.area();
    const [camY, camZ, lookY, lookZ] =
      where === "town" ? [9, 12, 1.5, -2.5] : where === "square" ? [8, 12, 4, -3] : where === "lodge" ? [7, 11, 2.5, -2] : where === "hall" ? [4.6, 8, 3.6, -4] : [6.2, 7.2, 0, 0];
    const k = snapCam ? 1 : 1 - Math.exp(-dt * 3); // cut, don't fly, when the journey starts
    if (snapCam) camTarget.set(player.position.x, 0.9, player.position.z);
    snapCam = false;
    camera.position.lerp(new THREE.Vector3(camTarget.x, camY, camTarget.z + camZ), k);
    camLook.lerp(new THREE.Vector3(camTarget.x, camTarget.y + lookY, camTarget.z + lookZ), k);
    camera.lookAt(camLook);
    // shivering: the camera shakes when you're out in the cold without proper gear
    const c = world.coldness();
    if (c > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.12 * c;
      camera.position.y += (Math.random() - 0.5) * 0.12 * c;
    }
  }

  const world = {
    player, agents, passengers, conductor, pertti, sleeper, server, extras, things, tier: "eco",
    // for the Christmas decorations (src/christmas.js)
    handles: { cars, carX, L, W, DOOR_LOCAL, helsinki, helsinkiBox: { cx: hcx, zFront: PLAT_Z1 - 3, zBack: PLAT_Z0 + 0.3 }, lodge, LODGE_X0, snowMaterial: snowM, extraWalk, clearRects, canStand, setWarmth: (fn) => (warmth = fn), PLAT_Z1, GROUND_Y,
      cabinLights, lightStripM, extraBlockers, PLAT_Z0, station: () => stationName },
    seatPlayer, setupAgents, setupPassengers, nearestInteractable, update, followCamera,
    attachThingLabels: (fn) => { for (const f of [...things, ...extras]) fn(f); },
    setSpeed: (s) => (speedTarget = s),
    loyly: () => (steamBoost = 1),
    gear, wear, resetGear, setStation, isOutside,
    // Closing the doors never traps the player in the doorway: step them into the aisle.
    setDoors(open) {
      doorsOpen = open;
      const p = player.position;
      if (!open && !insideOk(p.x, p.z)) p.z = THREE.MathUtils.clamp(p.z, -0.4, 0.4);
    },
    isAboard: () => insideOk(player.position.x, player.position.z),
    // 0 = warm, 1 = freezing. Only outside in Rovaniemi; each piece of gear halves it.
    coldness: () => (stationName === "rovaniemi" && isOutside() ? ((2 - gear.size) / 2) * warmth() : 0),
    // Santa tumbles off his sleigh onto the platform beside you as the train pulls in
    santaFall(cb) {
      const x = THREE.MathUtils.clamp(player.position.x + 5, carX(-1), carX(2) + L / 2);
      santa.start(x, PLAT_Z0 + 2.2, cb);
    },
    // where the player is, for hints: square, hall, platform, train, lodge
    area() {
      const { x, z } = player.position;
      if (Math.abs(z) <= W / 2) return "train";
      if (stationName === "helsinki" && helsinki.inHall(x, z)) return "hall";
      if (stationName === "helsinki" && z > PLAT_Z1 - 3 && z < PLAT_Z1 + 3.6 && Math.abs(x - hcx) < 15.6) return "square";
      if (stationName === "rovaniemi" && x > LODGE_X0 - 1 && z < 17.2) return "lodge";
      const inR = (r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
      if (extraWalk[stationName]?.some(inR)) return "town";
      if (stationName === "helsinki" && z > PLAT_Z1 - 3) return "square";
      return "platform";
    },
    placeOnPlatform(tier) {
      const d = tier === "eco" ? doorXs[0] : doorXs[1];
      player.position.copy(helsinki.start);
      snapCam = true;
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
  x.textAlign = "center";
  x.textBaseline = "middle";
  let size = 48;
  do x.font = `bold ${size}px system-ui, sans-serif`;
  while (x.measureText(text).width > 470 && --size > 16); // shrink long text to fit the sign
  x.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.68), new THREE.MeshBasicMaterial({ map: tex }));
}

// Finnish food on the restaurant counter, for the judges who aren't from here.
function buildFoods(rest) {
  const defs = [
    { name: "Karelian pie", info: "Rye crust filled with rice porridge, topped with egg butter. €2.50, free for judges.", make: () => { const g = new THREE.Group(); const crust = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8), mat(0x9a6b3a)); crust.scale.set(1.3, 0.3, 0.75); const fill = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 8), mat(0xfde68a)); fill.scale.set(1.2, 0.35, 0.6); fill.position.y = 0.03; g.add(crust, fill); return g; } },
    { name: "Cinnamon bun", info: "With cardamom and pearl sugar. Best with coffee; Finns drink the most coffee per person in the world. €3.20", make: () => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.07, 10, 20), mat(0xb7793f)); m.rotation.x = Math.PI / 2; return m; } },
    { name: "Salty liquorice", info: "The national test of character. Judges from abroad: try one, we dare you. €1.00", make: () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const d = box(0.08, 0.04, 0.08, mat(0x0a0a0a)); d.rotation.y = Math.PI / 4; d.position.set((i % 2) * 0.12 - 0.06, 0, Math.floor(i / 2) * 0.12 - 0.06); g.add(d); } return g; } },
    { name: "Fazer Blue", info: "The milk chocolate in the blue wrapper. Every Finn has an opinion on it. €2.90", make: () => box(0.36, 0.04, 0.16, mat(0x1d3d8f)) },
    { name: "Mulled wine", info: "Hot and spiced, with raisins and almonds. It's December, so it's mandatory. €3.50", make: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.15, 14), mat(0x8b1d2c)); m.position.y = 0.05; return m; } },
    { name: "Rye bread ring", info: "Sour rye bread with a hole, once hung on poles under the ceiling to dry. €4.00", make: () => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.06, 8, 20), mat(0x4a2e1a)); m.rotation.x = Math.PI / 2; return m; } },
    { name: "Squeaky cheese", info: "Baked cheese that squeaks when you bite it, served warm with cloudberry jam from Lapland. €5.00", make: () => { const g = new THREE.Group(); const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 20), mat(0xf5deb3)); const jam = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0xf59e0b)); jam.position.y = 0.05; g.add(ch, jam); return g; } },
    { name: "Long drink", info: "Gin and grapefruit, invented for the 1952 Helsinki Olympics. A Finnish classic. €4.90", make: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 14), mat(0xe5e7eb, { metalness: 0.7, roughness: 0.3 })); m.position.y = 0.07; return m; } },
  ];
  return defs.map((d, i) => {
    const m = d.make();
    m.position.set(4.86 + (i % 2) * 0.28, 1.14, -1.55 + i * 0.24);
    rest.add(m);
    return { name: d.name, info: d.info, kind: "food", role: "Restaurant", mesh: m };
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

// Red-and-white checked tablecloth.
function checkerTexture(a, b) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * 8, j * 8, 8, 8); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

// One square tile with grout, repeated rx × ry times over a face.
function tileTexture(grout, tile, rx, ry) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = grout;
  x.fillRect(0, 0, 64, 64);
  x.fillStyle = tile;
  x.fillRect(2, 2, 60, 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}

// Chalkboard menu.
function chalkTexture(lines) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  const x = c.getContext("2d");
  x.fillStyle = "#4a2c1a";
  x.fillRect(0, 0, 512, 320);
  x.fillStyle = "#1f2a24";
  x.fillRect(14, 14, 484, 292);
  x.fillStyle = "#f5f0e6";
  x.textAlign = "center";
  x.font = "bold 40px Georgia, serif";
  x.fillText(lines[0], 256, 68);
  x.font = "30px Georgia, serif";
  lines.slice(1).forEach((l, i) => x.fillText(l, 256, 124 + i * 46));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Sauna thermometer dial reading about 90 °C.
function dialTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#5b3a1e";
  x.beginPath(); x.arc(64, 64, 64, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#f8f4ea";
  x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.fill();
  x.strokeStyle = "#1f2937";
  x.lineWidth = 3;
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI * 0.75 + (k / 10) * Math.PI * 1.5;
    x.beginPath(); x.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); x.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52); x.stroke();
  }
  const a = Math.PI * 0.75 + 0.75 * Math.PI * 1.5;
  x.strokeStyle = "#dc2626";
  x.lineWidth = 4;
  x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42); x.stroke();
  x.fillStyle = "#1f2937";
  x.font = "bold 20px system-ui";
  x.textAlign = "center";
  x.fillText("90°", 64, 100);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Potted plant with a few leafy clumps.
function makePlant(parent, x, z, s = 1) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.35, 14), mat(0xb45309));
  pot.position.y = 0.175;
  g.add(pot);
  const leafM = mat(0x2f6b3a, { roughness: 0.9 });
  for (let k = 0; k < 6; k++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16 + Math.random() * 0.08, 8, 6), leafM);
    leaf.position.set((Math.random() - 0.5) * 0.3, 0.5 + Math.random() * 0.45, (Math.random() - 0.5) * 0.3);
    g.add(leaf);
  }
  g.scale.setScalar(s);
  g.position.set(x, 0, z);
  parent.add(g);
  return g;
}

// The saunatonttu: grey coat, white beard, tall red hat.
function makeTonttu() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.2, 12), mat(0x6b7280));
  body.position.y = 0.1;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), mat(0xf2c9a0));
  head.position.y = 0.26;
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 12), mat(0xf8fafc));
  beard.rotation.x = Math.PI;
  beard.position.set(0, 0.2, 0.04);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 12), mat(0xdc2626));
  hat.position.y = 0.42;
  hat.rotation.z = 0.15;
  g.add(body, head, beard, hat);
  return g;
}

// A door leaf spanning `w` along x: solid lower panel, glass above, framed. Optional livery stripe.
function doorLeaf(w, h, lowH, panelM, frameM, glassM, stripeM) {
  const g = new THREE.Group();
  const low = box(w, lowH, 0.04, panelM);
  low.position.y = lowH / 2;
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, h - lowH - 0.1, 0.02), glassM);
  pane.position.y = lowH + (h - lowH) / 2;
  const top = box(w, 0.07, 0.045, frameM);
  top.position.y = h - 0.035;
  const mid = box(w, 0.05, 0.045, frameM);
  mid.position.y = lowH;
  g.add(low, pane, top, mid);
  for (const sx of [-1, 1]) {
    const stile = box(0.05, h, 0.045, frameM);
    stile.position.set(sx * (w / 2 - 0.025), h / 2, 0);
    g.add(stile);
  }
  if (stripeM) {
    const stripe = box(w, 0.14, 0.045, stripeM);
    stripe.position.y = 0.64;
    g.add(stripe);
  }
  return g;
}
