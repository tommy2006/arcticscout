// Easter egg: as the train pulls into Rovaniemi, Joulupukki (Santa Claus) flies past and
// tumbles off his sleigh into the snow next to the platform. Pure fun, no gameplay.
import * as THREE from "three";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });

export const SANTA_LINES = [
  "Ho ho… oof. Who put a hackathon on my runway?",
  "Rudolph! We talked about the GPS update!",
  "Nobody saw that. That was a planned landing.",
  "I'm fine, I'm fine. The snow here is very soft, I tested it personally.",
  "Don't tell the elves about this. Especially not Tonttu-Timo.",
  "Is it December already? I still have 2 billion deliveries to plan.",
  "Kiitos, kiitos. Has anyone seen my left mitten?",
];

function makeSanta() {
  const g = new THREE.Group();
  const red = mat(0xc1121f);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.55, 4, 12), red);
  body.position.y = 0.85;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 16), mat(0x111111));
  belt.position.y = 0.78;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.04), mat(0xfacc15, { metalness: 0.6 }));
  buckle.position.set(0, 0.78, 0.36);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), mat(0xf2c9a0));
  head.position.y = 1.5;
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 14), mat(0xf8fafc));
  beard.position.set(0, 1.33, 0.1);
  beard.rotation.x = Math.PI;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 14), red);
  hat.position.set(0, 1.8, -0.04);
  hat.rotation.x = -0.35;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat(0xf8fafc));
  pom.position.set(0, 1.98, -0.14);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 18), mat(0xf8fafc));
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 1.62;
  g.add(body, belt, buckle, head, beard, hat, pom, trim);
  for (const dx of [-0.12, 0.12]) {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.26), mat(0x111111));
    boot.position.set(dx, 0.08, 0.04);
    g.add(boot);
  }
  return g;
}

function makeReindeer(nose = false) {
  const g = new THREE.Group();
  const brown = mat(0x7c5434);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.6, 4, 10), brown);
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.8;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.4, 8), brown);
  neck.position.set(0.45, 1.05, 0);
  neck.rotation.z = -0.6;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.16), brown);
  head.position.set(0.62, 1.22, 0);
  g.add(body, neck, head);
  for (const s of [-1, 1]) {
    const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 5), mat(0xe7d7b5));
    antler.position.set(0.55, 1.42, s * 0.07);
    antler.rotation.x = s * 0.5;
    g.add(antler);
  }
  if (nose) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0xff2020, { emissive: 0xff0000, emissiveIntensity: 2 }));
    n.position.set(0.79, 1.22, 0);
    g.add(n);
  }
  g.userData.legs = [];
  for (const [lx, lz] of [[-0.3, -0.1], [-0.3, 0.1], [0.3, -0.1], [0.3, 0.1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6), brown);
    leg.position.set(lx, 0.4, lz);
    g.add(leg);
    g.userData.legs.push(leg);
  }
  return g;
}

export function buildSanta(scene) {
  // the sleigh team: two reindeer pulling a red sleigh with gold runners
  const team = new THREE.Group();
  const sleigh = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 0.8), mat(0xb91c1c, { metalness: 0.2 }));
  shell.position.y = 0.55;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.6, 0.8), mat(0xb91c1c));
  back.position.set(-0.65, 0.95, 0);
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), mat(0x8b5a2b));
  sack.position.set(-0.35, 1.0, 0);
  sleigh.add(shell, back, sack);
  for (const s of [-1, 1]) {
    const runner = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.035, 6, 24, Math.PI * 0.6), mat(0xfacc15, { metalness: 0.7, roughness: 0.3 }));
    runner.rotation.z = Math.PI * 1.2;
    runner.position.set(0.1, 0.95, s * 0.38);
    sleigh.add(runner);
  }
  team.add(sleigh);
  const deer = [makeReindeer(true), makeReindeer(false)];
  deer[0].position.x = 3.2;
  deer[1].position.x = 1.9;
  team.add(...deer);
  team.visible = false;
  scene.add(team);

  const santa = makeSanta();
  santa.visible = false;
  scene.add(santa);
  // snow puff when he lands
  const puffN = 60;
  const puffG = new THREE.BufferGeometry();
  const puffPos = new Float32Array(puffN * 3);
  const puffVel = new Float32Array(puffN * 3);
  puffG.setAttribute("position", new THREE.BufferAttribute(puffPos, 3));
  const puffM = new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0 });
  scene.add(new THREE.Points(puffG, puffM));

  const actor = { name: "Joulupukki", role: "Santa Claus, Rovaniemi", kind: "extra", mesh: santa, baseY: 0, idle: SANTA_LINES[0] };
  let state = "idle"; // idle → flying → falling → down → up
  let t = 0;
  let vel = new THREE.Vector3();
  let land = new THREE.Vector3();
  let onLand = null;

  function start(landX, landZ, cb) {
    land.set(landX, 0, landZ);
    onLand = cb;
    team.visible = true;
    team.position.set(landX - 26, 8.5, landZ);
    santa.visible = true;
    santa.rotation.set(0, Math.PI / 2, 0);
    state = "flying";
    t = 0;
  }

  function update(dt, time) {
    if (state === "idle") return;
    t += dt;
    // reindeer gallop in the air
    for (const d of deer) d.userData.legs.forEach((l, k) => (l.rotation.z = Math.sin(time * 12 + k) * 0.6));
    if (team.visible) {
      team.position.x += 11 * dt;
      team.position.y = 8.5 + Math.sin(time * 3) * 0.25;
      if (team.position.x > land.x + 60) team.visible = false;
    }
    if (state === "flying") {
      santa.position.set(team.position.x - 0.2, team.position.y + 0.6, team.position.z);
      // the sleigh hits a gust right above the platform: Santa goes over the side
      if (team.position.x > land.x - 4) {
        state = "falling";
        vel.set(3.2, 2.5, 0);
      }
    } else if (state === "falling") {
      vel.y -= 14 * dt;
      santa.position.addScaledVector(vel, dt);
      santa.rotation.z -= 6 * dt; // tumbling
      if (santa.position.y <= 0.05) {
        santa.position.y = 0;
        santa.rotation.set(-Math.PI / 2, Math.PI / 2, 0); // face down in the snow
        state = "down";
        t = 0;
        for (let i = 0; i < puffN; i++) {
          puffPos.set([santa.position.x, 0.2, santa.position.z], i * 3);
          puffVel.set([(Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4], i * 3);
        }
        puffM.opacity = 0.9;
      }
    } else if (state === "down" && t > 1.6) {
      santa.rotation.set(0, Math.PI / 4, 0);
      state = "up";
      actor.idle = SANTA_LINES[1 + Math.floor(Math.random() * (SANTA_LINES.length - 1))];
      onLand && onLand(actor, SANTA_LINES[Math.floor(Math.random() * SANTA_LINES.length)]);
    }
    if (puffM.opacity > 0) {
      for (let i = 0; i < puffN; i++) {
        puffVel[i * 3 + 1] -= 6 * dt;
        for (let k = 0; k < 3; k++) puffPos[i * 3 + k] += puffVel[i * 3 + k] * dt;
        if (puffPos[i * 3 + 1] < 0) puffPos[i * 3 + 1] = 0;
      }
      puffG.attributes.position.needsUpdate = true;
      puffM.opacity = Math.max(0, puffM.opacity - dt * 0.6);
    }
  }

  function reset() {
    state = "idle";
    team.visible = false;
    santa.visible = false;
  }

  return { actor, start, update, reset, isUp: () => state === "up" };
}
