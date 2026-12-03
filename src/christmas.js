// Christmas edition: decorations for the train, Helsinki Central and Rovaniemi, plus a graphics pass
// (bloom, environment lighting, soft snowflakes, stars, Santa's sleigh across the aurora).
// Everything lives in this file; world.js only exposes a few handles and main.js calls
// addChristmas(), xmas.update() and xmas.render().
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const RED = 0xc8102e;
const GOLD = 0xe8b923;
const PINE = 0x14532d;
const BULB_COLORS = [0xff2d2d, 0xffc83d, 0x2dff6e, 0x3d9bff, 0xff6ad5, 0xfff1d0];
const WARM = 0xffb54a;

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
const glow = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const shadow = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };

export function addChristmas({ scene, world, renderer, camera }) {
  const H = world.handles;
  const { carX, L, W } = H;
  const t0 = performance.now();

  // ---------- twinkling bulbs: one registry, InstancedMesh per string ----------
  const bulbSets = []; // { mesh, base: Color[], phase: number[], steady }
  const bulbG = new THREE.SphereGeometry(1, 8, 6);
  const tmpM = new THREE.Matrix4();
  const tmpC = new THREE.Color();
  function addBulbs(parent, points, { size = 0.045, colors = BULB_COLORS, steady = false } = {}) {
    if (!points.length) return null;
    const mesh = new THREE.InstancedMesh(bulbG, new THREE.MeshBasicMaterial({ toneMapped: false }), points.length);
    const base = [];
    const phase = [];
    points.forEach((p, i) => {
      mesh.setMatrixAt(i, tmpM.makeScale(size, size * 1.25, size).setPosition(p));
      const c = new THREE.Color(colors[i % colors.length]);
      base.push(c);
      phase.push(Math.random() * Math.PI * 2);
      mesh.setColorAt(i, c);
    });
    mesh.computeBoundingSphere();
    parent.add(mesh);
    const set = { mesh, base, phase, steady };
    bulbSets.push(set);
    return set;
  }

  // a sagging line between anchors, sampled into points
  function sagPath(anchors, step, sag) {
    const pts = [];
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i], b = anchors[i + 1];
      const n = Math.max(2, Math.round(a.distanceTo(b) / step));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const t = k / n;
        const p = a.clone().lerp(b, t);
        p.y -= sag * 4 * t * (1 - t);
        pts.push(p);
      }
    }
    return pts;
  }
  const wireM = new THREE.LineBasicMaterial({ color: 0x14241a });
  function lightString(parent, anchors, { step = 0.32, sag = 0.12, ...o } = {}) {
    const pts = sagPath(anchors, 0.08, sag);
    parent.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    return addBulbs(parent, sagPath(anchors, step, sag), o);
  }
  const garlandM = std(PINE, { roughness: 1 });
  const garlandTipM = std(0x1f7a3f, { roughness: 1 });
  function garland(parent, anchors, sag = 0.18, r = 0.07) {
    const pts = sagPath(anchors, 0.25, sag);
    const curve = new THREE.CatmullRomCurve3(pts);
    const n = pts.length * 3;
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, n, r, 6), garlandM);
    parent.add(tube);
    // fluffy needle tufts so it reads as spruce, not a hose
    const tufts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(r * 1.3, 0), garlandTipM, n);
    for (let k = 0; k < n; k++) {
      const p = curve.getPointAt(k / n);
      tmpM.makeRotationFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, 0)).setPosition(p.x, p.y + (Math.random() - 0.5) * r, p.z);
      tufts.setMatrixAt(k, tmpM);
    }
    tufts.computeBoundingSphere();
    parent.add(tufts);
    addBulbs(parent, sagPath(anchors, 0.45, sag).map((p) => p.clone().add(new THREE.Vector3(0, -r * 0.6, 0))), { size: 0.04 });
    // red bows where the garland is pinned up
    for (const a of anchors) parent.add(bow(a.clone().add(new THREE.Vector3(0, 0.02, 0)), 0.6));
  }

  // ---------- decorations ----------
  const bowM = std(RED, { roughness: 0.45 });
  function bow(pos, s = 1) {
    const g = new THREE.Group();
    const loop = new THREE.TorusGeometry(0.06 * s, 0.022 * s, 6, 12);
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(loop, bowM);
      l.position.x = sx * 0.06 * s;
      l.scale.set(1, 0.7, 0.5);
      g.add(l);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03 * s, 0.13 * s, 0.01 * s), bowM);
      tail.position.set(sx * 0.03 * s, -0.08 * s, 0);
      tail.rotation.z = sx * 0.35;
      g.add(tail);
    }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.025 * s, 8, 6), bowM));
    g.position.copy(pos);
    return g;
  }

  function wreath(r = 0.45) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.28, 10, 28), std(PINE, { roughness: 1 })));
    const tufts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(r * 0.16, 0), garlandTipM, 40);
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const rr = r + (Math.random() - 0.5) * r * 0.35;
      tufts.setMatrixAt(k, tmpM.makeTranslation(Math.cos(a) * rr, Math.sin(a) * rr, (Math.random() - 0.3) * r * 0.25));
    }
    g.add(tufts);
    const berryM = std(0xd00000, { roughness: 0.3 });
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(r * 0.06, 8, 6), berryM);
      b.position.set(Math.cos(a) * r, Math.sin(a) * r, r * 0.2);
      g.add(b);
    }
    addBulbs(g, Array.from({ length: 16 }, (_, k) => {
      const a = (k / 16) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05, r * 0.25);
    }), { size: r * 0.05, colors: [WARM] });
    g.add(bow(new THREE.Vector3(0, -r, r * 0.3), r * 3));
    return shadow(g);
  }

  const baubleMs = [RED, GOLD, 0x1d4ed8, 0xf8fafc, 0x7c3aed].map((c) => std(c, { metalness: 0.85, roughness: 0.18 }));
  function xmasTree(h = 2.2, { presents = true, bulbs = 70 } = {}) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.04, h * 0.05, h * 0.16, 8), std(0x5b3a1e));
    trunk.position.y = h * 0.08;
    g.add(trunk);
    const tiers = 4;
    const needles = std(0x0f5132, { roughness: 0.95 });
    for (let i = 0; i < tiers; i++) {
      const r = h * (0.36 - i * 0.075);
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h * 0.36, 14), needles);
      c.position.y = h * (0.3 + i * 0.17);
      g.add(c);
    }
    // a spiral of fairy lights and baubles hung on the outside of the cones
    const radiusAt = (y) => {
      const yy = y / h;
      const i = Math.min(tiers - 1, Math.max(0, Math.floor((yy - 0.12) / 0.17)));
      const cy = 0.3 + i * 0.17; // tier centre
      const local = (yy - (cy - 0.18)) / 0.36; // 0 at tier bottom, 1 at tip
      return h * (0.36 - i * 0.075) * (1 - local) + 0.01;
    };
    const lights = [];
    for (let k = 0; k < bulbs; k++) {
      const t = k / bulbs;
      const y = h * (0.15 + t * 0.78);
      const a = t * Math.PI * 2 * 6.5;
      const r = radiusAt(y) * 0.98;
      lights.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    addBulbs(g, lights, { size: h * 0.016 });
    for (let k = 0; k < Math.round(bulbs * 0.45); k++) {
      const y = h * (0.18 + Math.random() * 0.68);
      const a = Math.random() * Math.PI * 2;
      const r = radiusAt(y) * 0.92;
      const b = new THREE.Mesh(new THREE.SphereGeometry(h * 0.026, 12, 10), baubleMs[k % baubleMs.length]);
      b.position.set(Math.cos(a) * r, y - h * 0.02, Math.sin(a) * r);
      g.add(b);
    }
    // gold star on top
    const s = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? h * 0.035 : h * 0.085;
      const a = Math.PI / 2 + (k / 10) * Math.PI * 2;
      k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const star = new THREE.Mesh(
      new THREE.ExtrudeGeometry(s, { depth: h * 0.02, bevelEnabled: false }).center(),
      new THREE.MeshBasicMaterial({ color: glow(0xffd76a, 3.2), toneMapped: false })
    );
    star.position.y = h * 0.98;
    g.add(star);
    g.userData.star = star;
    stars3d.push(star);
    if (presents) {
      const pcol = [[RED, GOLD], [0x1d4ed8, 0xf8fafc], [0x15803d, RED], [GOLD, RED], [0xf8fafc, 0x15803d]];
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.4;
        const s2 = h * (0.07 + Math.random() * 0.05);
        const p = present(s2, ...pcol[k]);
        p.position.set(Math.cos(a) * h * 0.3, 0, Math.sin(a) * h * 0.3);
        p.rotation.y = Math.random() * 3;
        g.add(p);
      }
    }
    return shadow(g);
  }
  const stars3d = [];

  function present(s, wrap, ribbon) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), std(wrap, { roughness: 0.5 }));
    b.position.y = s * 0.4;
    const rm = std(ribbon, { roughness: 0.35, metalness: 0.3 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.82, s * 0.16), rm);
    r1.position.y = s * 0.4;
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.16, s * 0.82, s * 1.02), rm);
    r2.position.y = s * 0.4;
    g.add(b, r1, r2);
    const bw = bow(new THREE.Vector3(0, s * 0.84, 0), s * 4);
    bw.children.forEach((c) => (c.material = rm));
    g.add(bw);
    return g;
  }

  // Finnish electric candle bridge (kynttilänjalka) for the window sills
  function candleBridge() {
    const g = new THREE.Group();
    const wood = std(0x8b5a2b, { roughness: 0.6 });
    const heights = [0.06, 0.1, 0.14, 0.18, 0.14, 0.1, 0.06];
    const flames = [];
    heights.forEach((hh, i) => {
      const x = (i - 3) * 0.075;
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.075, hh, 0.06), wood);
      step.position.set(x, hh / 2, 0);
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.07, 8), std(0xfaf7ef));
      candle.position.set(x, hh + 0.035, 0);
      g.add(step, candle);
      flames.push(new THREE.Vector3(x, hh + 0.085, 0));
    });
    addBulbs(g, flames, { size: 0.014, colors: [WARM], steady: true });
    return g;
  }

  // straw himmeli, the Finnish geometric Christmas mobile
  function himmeli(s = 0.6) {
    const g = new THREE.Group();
    const strawM = new THREE.LineBasicMaterial({ color: 0xe9c46a });
    const o = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(s, 0)), strawM);
    o.scale.y = 1.4;
    g.add(o);
    for (const dy of [-1, 1]) {
      const m = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(s * 0.35, 0)), strawM);
      m.position.y = dy * s * 1.4;
      m.scale.y = 1.4;
      g.add(m);
    }
    const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, s * 1.9, 0), new THREE.Vector3(0, s * 6, 0)]), strawM);
    g.add(string);
    return g;
  }

  // ---------- people: Santa hats, Joulupukki, snowman, reindeer ----------
  const hatRed = std(0xd0102a, { roughness: 0.85 });
  const fur = std(0xf8fafc, { roughness: 1 });
  function santaHat() {
    const g = new THREE.Group();
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 18), fur);
    brim.rotation.x = Math.PI / 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 14), hatRed);
    cone.position.set(0.04, 0.2, 0);
    cone.rotation.z = -0.35;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), fur);
    pom.position.set(0.12, 0.37, 0);
    g.add(brim, cone, pom);
    g.position.y = 1.64;
    g.userData.xmasHat = true;
    return shadow(g);
  }
  const hasHeadwear = (mesh) => mesh.children.some((c) => c.userData.xmasHat || (c.isMesh && c.position.y > 1.6) || (c.isGroup && c.position.y > 1.6));
  // capsule people built anywhere (station crowd, lodge guests): a 0.2 m head sphere at 1.5 m
  const isPerson = (o) => o.isGroup && o.children.some((c) => c.isMesh && c.geometry?.type === "SphereGeometry" && c.geometry.parameters.radius === 0.2 && Math.abs(c.position.y - 1.5) < 0.05);
  function hatCrowd() {
    scene.traverse((o) => {
      if (isPerson(o) && !o.userData.xmasChecked) {
        o.userData.xmasChecked = true;
        if (!hasHeadwear(o)) o.add(santaHat());
      }
    });
  }
  function hatEveryone() {
    const people = [world.player, world.pertti?.mesh, world.sleeper?.mesh, world.server?.mesh,
      ...Object.values(world.agents).map((a) => a.mesh), ...Object.values(world.passengers).map((a) => a.mesh), ...world.extras.map((a) => a.mesh)];
    for (const m of people) if (m && !m.userData.xmasChecked) {
      m.userData.xmasChecked = true;
      if (!hasHeadwear(m)) m.add(santaHat());
    }
  }

  function joulupukki() {
    const g = new THREE.Group();
    const suit = std(0xb91c1c, { roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.55, 4, 12), suit);
    body.position.y = 0.95;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), suit);
    belly.position.set(0, 0.85, 0.08);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.05, 6, 20), std(0x111111));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.85;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.04), std(GOLD, { metalness: 0.9, roughness: 0.2 }));
    buckle.position.set(0, 0.85, 0.38);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.06, 6, 20), fur);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.52;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), std(0xf2c9a0));
    head.position.y = 1.62;
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 14), fur);
    beard.position.set(0, 1.4, 0.1);
    beard.rotation.x = Math.PI;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), std(0xe8908a));
    nose.position.set(0, 1.62, 0.21);
    const legs = [-0.13, 0.13].map((x) => {
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.32, 3, 8), suit);
      l.position.set(x, 0.3, 0);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.3), std(0x111111));
      boot.position.set(x, 0.07, 0.05);
      return [l, boot];
    }).flat();
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), std(0x8b6b3d, { roughness: 1 }));
    sack.scale.set(1, 1.2, 0.9);
    sack.position.set(-0.55, 0.45, -0.1);
    const hat = santaHat();
    hat.scale.setScalar(1.2);
    hat.position.y = 1.78;
    g.add(body, belly, belt, buckle, trim, head, beard, nose, ...legs, sack, hat);
    return shadow(g);
  }

  function snowman() {
    const g = new THREE.Group();
    const snowM = std(0xf8fbff, { roughness: 0.9 });
    [[0.55, 0.5], [0.4, 1.25], [0.28, 1.8]].forEach(([r, y]) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), snowM);
      b.position.y = y;
      g.add(b);
    });
    const coal = std(0x111111);
    for (const x of [-0.09, 0.09]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), coal);
      e.position.set(x, 1.88, 0.24);
      g.add(e);
    }
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), coal);
      b.position.set(0, 1.15 + k * 0.15, 0.39 - Math.abs(k - 1) * 0.02);
      g.add(b);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.25, 10), std(0xf97316));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.8, 0.37);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), std(RED, { roughness: 1 }));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.55;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.05), scarf.material);
    tail.position.set(0.15, 1.38, 0.27);
    const stick = std(0x5b3a1e);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 5), stick);
      arm.position.set(s * 0.65, 1.4, 0);
      arm.rotation.z = s * 1.0;
      g.add(arm);
    }
    const hat = santaHat();
    hat.position.y = 2.02;
    g.add(nose, scarf, tail, hat);
    return shadow(g);
  }

  function reindeer(rudolph = false) {
    const g = new THREE.Group();
    const fur = std(0x7a4a26, { roughness: 1 });
    const light = std(0xd9c3a5, { roughness: 1 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.75, 4, 10), fur);
    body.rotation.z = Math.PI / 2;
    body.position.y = 1.0;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.55, 8), fur);
    neck.position.set(0.55, 1.35, 0);
    neck.rotation.z = -0.6;
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 4, 8), fur);
    head.position.set(0.78, 1.62, 0);
    head.rotation.z = Math.PI / 2 + 0.3;
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), light);
    muzzle.position.set(0.93, 1.56, 0);
    g.add(body, neck, head, muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(rudolph ? 0.06 : 0.04, 10, 8),
      rudolph ? new THREE.MeshBasicMaterial({ color: glow(0xff1a1a, 4), toneMapped: false }) : std(0x111111));
    nose.position.set(1.01, 1.57, 0);
    g.add(nose);
    const antlerM = std(0xc9b28a);
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.42, 5), antlerM);
      a.position.set(0.7, 1.9, s * 0.1);
      a.rotation.set(s * 0.4, 0, 0.3);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.2, 5), antlerM);
      b.position.set(0.78, 1.98, s * 0.2);
      b.rotation.set(s * 0.9, 0, -0.5);
      const c = b.clone();
      c.position.set(0.62, 2.03, s * 0.17);
      c.rotation.set(s * 0.7, 0, 0.9);
      g.add(a, b, c);
    }
    const legs = [];
    for (const [x, z] of [[0.35, 0.15], [0.35, -0.15], [-0.35, 0.15], [-0.35, -0.15]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.8, 6), fur);
      l.geometry.translate(0, -0.4, 0);
      l.position.set(x, 0.9, z);
      g.add(l);
      legs.push(l);
    }
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), light);
    tail.position.set(-0.68, 1.12, 0);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), std(RED));
    collar.position.set(0.5, 1.28, 0);
    collar.rotation.set(0, Math.PI / 2, 0.9);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), std(GOLD, { metalness: 0.9, roughness: 0.2 }));
    bell.position.set(0.58, 1.13, 0);
    g.add(tail, collar, bell);
    g.userData.legs = legs;
    return shadow(g);
  }

  function sleigh() {
    const g = new THREE.Group();
    const red = std(0xa3121f, { roughness: 0.35, metalness: 0.2 });
    const gold = std(GOLD, { metalness: 0.9, roughness: 0.25 });
    const s = new THREE.Shape();
    s.moveTo(-0.9, 0.25); s.lineTo(0.7, 0.25); s.quadraticCurveTo(1.05, 0.3, 1.0, 0.75);
    s.lineTo(0.55, 0.75); s.lineTo(0.45, 0.95); s.lineTo(-0.55, 0.95); s.quadraticCurveTo(-1.0, 1.4, -1.05, 0.9); s.lineTo(-0.9, 0.25);
    const shell = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).translate(0, 0, -0.45), red);
    g.add(shell);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.8), std(0x14532d, { roughness: 1 }));
    seat.position.set(-0.3, 0.8, 0);
    g.add(seat);
    for (const z of [-0.42, 0.42]) {
      const runner = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 16, Math.PI), gold);
      runner.position.set(1.0, 0.22, z);
      runner.rotation.z = -Math.PI / 2;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.04, 0.05), gold);
      rail.position.set(0, 0.0, z);
      g.add(runner, rail);
      for (const x of [-0.6, 0.5]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.04), gold);
        post.position.set(x, 0.12, z);
        g.add(post);
      }
    }
    const presents = [[RED, GOLD], [0x1d4ed8, 0xf8fafc], [0x15803d, RED]];
    presents.forEach(([a, b], k) => {
      const p = present(0.3 + k * 0.05, a, b);
      p.position.set(-0.75 + k * 0.18, 0.95, (k - 1) * 0.25);
      p.rotation.y = k;
      g.add(p);
    });
    return shadow(g);
  }

  // ---------- place it all ----------
  // train: spruce garland along the top of the window wall, fairy lights along the low cut-away wall,
  // candle bridges on the window sills
  for (const i of [-1, 0, 1, 2]) {
    const car = H.cars[i];
    const anchors = [];
    for (let x = -L / 2 + 0.3; x <= L / 2 - 0.29; x += 2.6) anchors.push(new THREE.Vector3(x, 2.62, -W / 2 + 0.12));
    anchors.push(new THREE.Vector3(L / 2 - 0.3, 2.62, -W / 2 + 0.12));
    garland(car, anchors, 0.22, 0.085);
    // near wall: skip the boarding door gap in the passenger cars
    const segs = i === 0 || i === 1 ? [[-L / 2 + 0.2, H.DOOR_LOCAL - 0.8], [H.DOOR_LOCAL + 0.8, L / 2 - 0.2]] : [[-L / 2 + 0.2, L / 2 - 0.2]];
    for (const [a, b] of segs) {
      const pts = [];
      for (let x = a; x < b; x += 1.6) pts.push(new THREE.Vector3(x, 0.76, W / 2 + 0.08));
      pts.push(new THREE.Vector3(b, 0.76, W / 2 + 0.08));
      lightString(car, pts, { sag: 0.07, step: 0.3 });
    }
    if (i !== -1)
      for (let x = -L / 2 + 3; x < L / 2 - 1; x += 4) {
        const cb = candleBridge();
        cb.position.set(x, 0.97, -W / 2 + 0.13);
        car.add(cb);
      }
  }
  // restaurant: a little tree on the café counter and a wreath on the kitchen wall
  {
    const rest = H.cars[2];
    const t = xmasTree(0.9, { presents: false, bulbs: 30 });
    t.position.set(4.75, 1.08, -1.35);
    rest.add(t);
    const w = wreath(0.32);
    w.position.set(L / 2 - 0.12, 1.85, 0);
    w.rotation.y = -Math.PI / 2;
    rest.add(w);
  }
  // sauna: a wreath on the changing-room wall, a candle bridge on the bench
  {
    const sauna = H.cars[-1];
    const w = wreath(0.28);
    w.position.set(L / 2 - 0.12, 1.9, 0);
    w.rotation.y = -Math.PI / 2;
    sauna.add(w);
  }

  // Helsinki Central: tree in the hall, himmelis under the vault, lights on the canopy,
  // a wreath on the big arch window and two trees on the square
  {
    const { root, front } = H.helsinki;
    const { cx, zFront, zBack } = H.helsinkiBox;
    const hallTree = xmasTree(4.2, { bulbs: 140 });
    hallTree.position.set(cx - 8.3, 0, zBack + 5.2); // left of the hall, clear of the walk to the gates
    root.add(hallTree);
    H.extraBlockers.push({ x: cx - 8.3, z: zBack + 5.2, r: 1.5, station: "helsinki" });
    world.things.push({ name: "Joulukuusi", role: "Christmas tree", kind: "thing", station: "helsinki", mesh: hallTree,
      info: "Hyvää joulua! Finnish families bring the tree in on 23 or 24 December and light the candles on Christmas Eve, right after the 'Christmas peace' is declared in Turku at noon." });
    for (const [dx, y] of [[-6, 6.8], [0, 7.6], [6, 6.8]]) {
      const hm = himmeli(0.45);
      hm.position.set(cx + dx, y, (zFront + zBack) / 2 + 1.5);
      root.add(hm);
    }
    const canopy = [];
    for (let x = cx - 6.4; x <= cx + 6.41; x += 1.6) canopy.push(new THREE.Vector3(x, 2.95, zFront + 2.45));
    lightString(front, canopy, { sag: 0.22, step: 0.22, size: 0.06 });
    const w = wreath(0.9);
    w.position.set(cx, 5.6, zFront + 0.25);
    front.add(w);
    for (const s of [-1, 1]) {
      const t = xmasTree(4.8, { bulbs: 150 });
      t.position.set(cx + s * 12.6, 0, zFront + 2.6);
      root.add(t);
      H.extraBlockers.push({ x: cx + s * 12.6, z: zFront + 2.6, r: 1.7, station: "helsinki" });
    }
  }

  // Rovaniemi: Joulupukki with his sleigh and reindeer, a big tree, a snowman, lights on the mailboxes
  {
    const { root, things, blockers } = H.lodge;
    const X0 = H.LODGE_X0;
    const santa = joulupukki();
    // parked between two cabin pods, behind the mailbox row (not behind your own mailbox)
    santa.position.set(X0 + 22.6, 0, 5.4);
    santa.rotation.y = -0.25;
    root.add(santa);
    const sl = sleigh();
    sl.position.set(X0 + 22.2, 0, 3.5);
    sl.rotation.y = Math.PI;
    sl.scale.setScalar(1.1);
    root.add(sl);
    for (let k = 0; k < 2; k++) {
      const r = reindeer(k === 1);
      r.position.set(X0 + 19.8 - k * 1.9, 0, 3.5);
      r.rotation.y = Math.PI;
      root.add(r);
    }
    blockers.push({ x: X0 + 21, z: 4.2, r: 2.4 });
    world.things.push({ name: "Joulupukki", role: "Santa Claus · Korvatunturi", kind: "thing", station: "rovaniemi", mesh: santa,
      info: "Ho ho hoo! Hyvää joulua! Rovaniemi is my official hometown, right on the Arctic Circle. I read every wish list. Yours says 'a validated business idea', so I left your report in the mailbox." });
    const tree = xmasTree(5.5, { bulbs: 170 });
    tree.position.set(X0 + 34, 0, 5.4);
    root.add(tree);
    blockers.push({ x: X0 + 34, z: 5.4, r: 2.0 });
    const sm = snowman();
    sm.position.set(X0 + 5.5, 0, 4.6);
    sm.rotation.y = 0.2;
    root.add(sm);
    blockers.push({ x: X0 + 5.5, z: 4.6, r: 0.8 });
    world.things.push({ name: "Lumiukko", role: "Snowman", kind: "thing", station: "rovaniemi", mesh: sm,
      info: "A lumiukko in a Santa hat. At −25 °C he'll last until April." });
    // fairy lights strung along the path, between the torch posts
    for (const side of [-1, 1]) {
      const pts = [];
      for (let x = X0 + 1; x <= X0 + 40; x += 3) pts.push(new THREE.Vector3(x, 1.15, 10 + side * 1.7));
      lightString(root, pts, { sag: 0.35, step: 0.35, size: 0.055 });
    }
  }

  // ---------- sky: stars and Santa's sleigh flying over the aurora ----------
  const starN = 1400;
  const starPos = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.08 + Math.random() * 1.2;
    const r = 220;
    starPos.set([30 + Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r * 0.6 + 8, -40 + Math.sin(a) * Math.cos(e) * r], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starM = new THREE.PointsMaterial({ map: softDot(), size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, color: glow(0xdfe9ff, 1.6), toneMapped: false });
  const starField = new THREE.Points(starGeo, starM);
  starField.renderOrder = -1;
  scene.add(starField);

  const flying = new THREE.Group();
  const flySleigh = sleigh();
  const flySanta = joulupukki();
  flySanta.scale.setScalar(0.8);
  flySanta.position.set(-0.3, 0.55, 0);
  flySanta.rotation.y = Math.PI / 2;
  flySleigh.add(flySanta);
  flying.add(flySleigh);
  const team = [];
  for (let k = 0; k < 4; k++) {
    const r = reindeer(k === 3);
    r.position.set(2.2 + k * 1.6, 0.1 + Math.sin(k) * 0.1, (k % 2 ? 0.45 : -0.45));
    flying.add(r);
    team.push(r);
  }
  const reinPts = team.map((r) => r.position.clone().add(new THREE.Vector3(0.5, 1.1, 0)));
  flying.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(1.0, 0.7, 0), ...reinPts]), new THREE.LineBasicMaterial({ color: GOLD })));
  // a sparkle trail behind the sleigh
  const trailN = 160;
  const trailPos = new Float32Array(trailN * 3).fill(-999); // parked far away until the sleigh flies
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
  const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({ map: softDot(), size: 0.6, transparent: true, depthWrite: false, color: glow(0xffe29a, 3), toneMapped: false, fog: false }));
  scene.add(trail);
  flying.scale.setScalar(2.2);
  flying.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.fog = false; });
  scene.add(flying);
  let trailHead = 0;

  // ---------- graphics: soft snow, environment light, sharper shadows, bloom ----------
  // soft round particles instead of square ones (falling snow, sauna steam)
  scene.traverse((o) => {
    const m = o.isPoints && o.material;
    if (!m || m.map) return;
    m.map = softDot();
    m.size *= m === H.snowMaterial ? 1.7 : 2.2;
    m.depthWrite = false;
    m.needsUpdate = true;
  });
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  scene.traverse((o) => {
    if (o.isDirectionalLight && o.castShadow) {
      o.shadow.bias = -0.0004;
      o.shadow.normalBias = 0.03;
      o.shadow.radius = 3;
    }
  });

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.35, 1.45);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let fx = new URLSearchParams(location.search).get("fx") !== "off";
  addEventListener("keydown", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    if (e.key.toLowerCase() === "g") fx = !fx; // G toggles the graphics effects for slower laptops
  });

  decorateUI();
  hatCrowd();

  // glare controls (tweak live: __xmas.GLARE.bloom = 0.2)
  const GLARE = { bloom: 0.22, bloomNight: 0.28, cabin: 0.7, strip: 0.9, bulbs: 1.5, bulbsNight: 1.1 };
  // street lamps and lodge windows: lower their self-glow a notch so bloom doesn't blow them out
  for (const root of [H.helsinki.root, H.lodge.root])
    root.traverse((o) => {
      // the lamp-bearers' globes sit half a metre from a strong point light: tame both
      if (o.isPointLight && o.intensity >= 6) o.intensity = 2.5;
      const m = o.material;
      if (!m?.emissive || m.emissive.getHex() === 0 || m.userData.xmasDimmed) return;
      m.userData.xmasDimmed = true;
      if (m.emissive.getHex() === 0xfff4d6) { m.emissiveIntensity = 0.35; m.color.set(0xf3e7cf); }
      else if (m.emissiveIntensity > 0.8) m.emissiveIntensity *= 0.6;
    });

  // ---------- per frame ----------
  let hatTimer = 0;
  function update(dt, progress) {
    const time = (performance.now() - t0) / 1000;
    const night = THREE.MathUtils.smoothstep(progress, 0.55, 0.95);
    // a white Christmas: always a little snow in the air, more as we head north
    if (H.snowMaterial) H.snowMaterial.opacity = Math.max(H.snowMaterial.opacity, 0.5);
    scene.environmentIntensity = 0.32 - night * 0.22;
    bloom.strength = GLARE.bloom + night * GLARE.bloomNight;
    // the cabin lamps and the window light strip were tuned for a scene without bloom: soften them
    for (const l of H.cabinLights) l.intensity *= GLARE.cabin;
    H.lightStripM.emissiveIntensity = 0.35 + night * GLARE.strip;
    // twinkle: slow breathing on most bulbs, a few sparkle
    const lightK = GLARE.bulbs + night * GLARE.bulbsNight;
    for (const s of bulbSets) {
      for (let i = 0; i < s.base.length; i++) {
        const k = s.steady ? 1 + Math.sin(time * 9 + s.phase[i]) * 0.06 : 0.55 + 0.45 * Math.sin(time * 1.8 + s.phase[i]) + (Math.sin(time * 7 + s.phase[i] * 13) > 0.97 ? 0.8 : 0);
        s.mesh.setColorAt(i, tmpC.copy(s.base[i]).multiplyScalar(k * lightK));
      }
      s.mesh.instanceColor.needsUpdate = true;
    }
    for (const st of stars3d) st.rotation.y = time * 0.8;
    starM.opacity = night;
    // Santa's sleigh crosses the sky in the polar night
    const lap = 34;
    const u = (time % lap) / lap;
    flying.visible = trail.visible = night > 0.35;
    flying.position.set(-90 + u * 240, 26 + Math.sin(u * Math.PI * 2) * 3, -62);
    flying.rotation.z = Math.cos(u * Math.PI * 2) * 0.08;
    team.forEach((r, k) => {
      r.position.y = 0.1 + Math.sin(time * 6 + k) * 0.18;
      r.userData.legs.forEach((l, j) => (l.rotation.z = Math.sin(time * 10 + k + j * 1.7) * 0.6));
    });
    if (flying.visible) {
      const p = flying.position;
      for (let k = 0; k < 2; k++) {
        trailPos.set([p.x - 2 + (Math.random() - 0.5) * 2, p.y + 1 + (Math.random() - 0.5) * 1.5, p.z + (Math.random() - 0.5) * 2], trailHead * 3);
        trailHead = (trailHead + 1) % trailN;
      }
      for (let k = 0; k < trailN; k++) trailPos[k * 3 + 1] -= dt * 0.6;
      trailGeo.attributes.position.needsUpdate = true;
    }
    hatTimer -= dt;
    if (hatTimer <= 0) {
      hatTimer = 0.5;
      hatEveryone();
      document.body.classList.toggle("riding", !document.getElementById("hud")?.classList.contains("hidden"));
    }
  }

  return {
    update,
    bloom,
    GLARE,
    render: () => (fx ? composer.render() : renderer.render(scene, camera)),
    setSize(w, h) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    },
  };
}

// soft round sprite for snowflakes, stars and sparkles
let dotTex = null;
function softDot() {
  if (dotTex) return dotTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.85)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c);
  dotTex.colorSpace = THREE.SRGBColorSpace;
  return dotTex;
}

// fairy lights above the ticket panel and CSS snowfall over the menus
function decorateUI() {
  for (const el of document.querySelectorAll(".xmas-lights")) {
    if (el.childElementCount) continue;
    const n = 26;
    const cols = ["#ff3b3b", "#ffc83d", "#34d399", "#60a5fa", "#f472b6", "#fff1d0"];
    const sag = (t) => 6 + 18 * Math.sin(Math.PI * ((t * 3) % 1)); // three swoops
    let d = "";
    for (let k = 0; k <= 120; k++) d += `${k ? "L" : "M"}${(k / 120) * 100} ${sag(k / 120)} `;
    el.innerHTML = `<svg viewBox="0 0 100 34" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="#1f2937" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const i = document.createElement("i");
      i.style.cssText = `left:${t * 100}%;top:${sag(t) + 2}px;--c:${cols[k % cols.length]};--d:${(-Math.random() * 2.4).toFixed(2)}s`;
      el.appendChild(i);
    }
  }
  const sf = document.getElementById("snowfall");
  if (sf && !sf.childElementCount)
    for (let k = 0; k < 70; k++) {
      const f = document.createElement("span");
      const s = 2 + Math.random() * 5;
      f.style.cssText = `left:${Math.random() * 100}%;--s:${s}px;--o:${0.35 + Math.random() * 0.5};--t:${8 + Math.random() * 10}s;--d:${-Math.random() * 18}s;--x:${(Math.random() - 0.5) * 120}px`;
      sf.appendChild(f);
    }
}
