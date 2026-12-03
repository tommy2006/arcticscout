// Keeps the player visible when a building, tree or prop sits between the camera and them:
//  - smaller props in the way fade out (and fade back when the view is clear)
//  - big pieces (merged facades, whole blocks) stay solid, and the player shows through as an x-ray silhouette
import * as THREE from "three";

export function addOcclusion({ scene, world, camera }) {
  const player = world.player;
  const ray = new THREE.Raycaster();
  const faded = new Map(); // mesh -> { orig, mats, alpha, hit }
  const sphere = new THREE.Sphere();
  const tmp = new THREE.Vector3();
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false });
  let ghostOn = false, ghostAlpha = 0, acc = 0;
  const debug = { hits: [] };

  const isPlayerPart = (o) => { for (let p = o; p; p = p.parent) if (p === player) return true; return false; };

  function ensureGhosts() {
    // shares geometry with the player's meshes, so arms, legs and gear follow the animation for free
    const add = [];
    player.traverse((o) => { if (o.isMesh && !o.userData.ghost && !o.userData.hasGhost) add.push(o); });
    for (const o of add) {
      const g = new THREE.Mesh(o.geometry, ghostMat);
      g.userData.ghost = true;
      g.renderOrder = 999;
      g.raycast = () => {};
      o.userData.hasGhost = true;
      o.add(g);
    }
  }
  function setGhosts(v) {
    player.traverse((o) => { if (o.userData.ghost) o.visible = v; });
  }

  function fadeable(o) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible) return false;
    if (o.userData.ghost || o.userData.noOcclude) return false;
    if (isPlayerPart(o)) return false;
    // world-space size: big merged batches stay solid (the silhouette handles those)
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    return sphere.radius < 14;
  }
  // fade the whole prop (tree = trunk + cones + lights), not just the one piece the ray touched
  const groupCache = new WeakMap();
  const box = new THREE.Box3();
  function propOf(o) {
    if (groupCache.has(o)) return groupCache.get(o);
    let best = o;
    for (let p = o.parent; p && p !== scene && p.parent; p = p.parent) {
      if (p.children.length > 40) break; // a district container, not a prop
      box.setFromObject(p);
      if (box.isEmpty() || box.getBoundingSphere(sphere).radius > 13) break;
      best = p;
    }
    const list = [];
    best.traverse((m) => { if (m !== o && m.isMesh && !m.isInstancedMesh && m.visible) list.push(m); });
    if (o.isMesh) list.push(o);
    groupCache.set(o, list);
    return list;
  }
  function visibleChain(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }

  // cheap broad phase: only meshes whose bounding sphere comes near the camera->player segment get a real ray test
  let meshes = [], listAge = 99;
  const seg = new THREE.Vector3(), rel = new THREE.Vector3();
  function refreshList() {
    meshes = [];
    scene.traverse((o) => { if (o.isMesh && !o.userData.ghost && !isPlayerPart(o)) meshes.push(o); });
  }
  function probe() {
    const hitNow = new Set();
    debug.hits = [];
    let blocked = false;
    if (listAge > 2) { refreshList(); listAge = 0; }
    const cam = camera.position;
    tmp.set(player.position.x, player.position.y + 0.9, player.position.z);
    seg.copy(tmp).sub(cam);
    const segLen = seg.length();
    seg.divideScalar(segLen || 1);
    const near = [];
    for (const o of meshes) {
      if (!o.visible) continue;
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      rel.copy(sphere.center).sub(cam);
      const t = Math.max(0, Math.min(segLen, rel.dot(seg)));
      const dx = rel.x - seg.x * t, dy = rel.y - seg.y * t, dz = rel.z - seg.z * t;
      if (dx * dx + dy * dy + dz * dz < (sphere.radius + 1) * (sphere.radius + 1) && visibleChain(o)) near.push(o);
    }
    if (!near.length) { ghostOn = false; for (const [, f] of faded) f.hit = false; return; }
    for (const h of [0.3, 1.5]) {
      tmp.set(player.position.x, player.position.y + h, player.position.z);
      const dir = tmp.clone().sub(cam);
      const far = dir.length() - 0.45;
      if (far <= 0) continue;
      ray.set(cam, dir.normalize());
      ray.far = far;
      const hits = ray.intersectObjects(near, false);
      for (const it of hits) {
        const o = it.object;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m && (m.transparent && m.opacity < 0.6 && !faded.has(o))) continue; // glass, glows, smoke
        if (m && (m.blending === THREE.AdditiveBlending || m.visible === false)) continue;
        debug.hits.push({ h, type: o.geometry.type, fade: fadeable(o), at: [+it.point.x.toFixed(1), +it.point.y.toFixed(1), +it.point.z.toFixed(1)] });
        if (fadeable(o)) { for (const mm of propOf(o)) if (fadeable(mm)) hitNow.add(mm); }
        else blocked = true;
      }
    }
    for (const o of hitNow) {
      if (!faded.has(o)) {
        const orig = o.material;
        const list = Array.isArray(orig) ? orig : [orig];
        const mats = list.map((m) => { const c = m.clone(); c.transparent = true; c.depthWrite = false; c.userData.baseOpacity = m.opacity ?? 1; return c; });
        o.material = Array.isArray(orig) ? mats : mats[0];
        faded.set(o, { orig, mats, alpha: 1, hit: true });
      }
    }
    for (const [o, f] of faded) f.hit = hitNow.has(o);
    ghostOn = blocked || hitNow.size > 0;
  }

  function update(dt, active) {
    if (!active) {
      // in menus / cut-scenes: put everything back right away
      for (const [o, f] of faded) { o.material = f.orig; f.mats.forEach((m) => m.dispose()); }
      faded.clear();
      if (ghostAlpha) { ghostAlpha = 0; setGhosts(false); }
      return;
    }
    acc += dt;
    if (acc > 0.12) { listAge += acc; acc = 0; ensureGhosts(); probe(); }
    for (const [o, f] of faded) {
      f.alpha += ((f.hit ? 0.22 : 1) - f.alpha) * Math.min(1, dt * 8);
      for (const m of f.mats) m.opacity = m.userData.baseOpacity * f.alpha;
      if (!f.hit && f.alpha > 0.98) { o.material = f.orig; f.mats.forEach((m) => m.dispose()); faded.delete(o); }
    }
    ghostAlpha += ((ghostOn && player.visible ? 1 : 0) - ghostAlpha) * Math.min(1, dt * 8);
    ghostMat.opacity = 0.5 * ghostAlpha;
    setGhosts(ghostAlpha > 0.02);
  }

  return { update, debug };
}
