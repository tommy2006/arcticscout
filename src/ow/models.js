// Loads the CC0 model packs in public/models (Kenney Holiday Kit, Quaternius Public Transport) and
// places clones. place() returns a Group right away; the model appears inside it once loaded, scaled to
// a target size and set on the ground, so callers never wait on the network.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const cache = new Map();
const box = new THREE.Box3();
const size = new THREE.Vector3();
const center = new THREE.Vector3();

export function loadModel(url) {
  if (!cache.has(url))
    cache.set(
      url,
      loader.loadAsync(url).then((g) => {
        g.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        return g.scene;
      })
    );
  return cache.get(url);
}

// opts: { x, y, z, ry, s (uniform scale), fit: { axis: "x"|"y"|"z"|"max", size }, ground: true, center: true, tint }
export function place(parent, url, opts = {}) {
  const holder = new THREE.Group();
  holder.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
  holder.rotation.y = opts.ry || 0;
  parent.add(holder);
  loadModel(url)
    .then((src) => {
      const m = src.clone(true);
      // the Quaternius OBJs carry no colours, only material names: paint them here
      const tint = { ...(TINTS[url.split("/").pop().replace(".glb", "")] || {}), ...(opts.tint || {}) };
      if (Object.keys(tint).length)
        m.traverse((o) => {
          if (!o.isMesh) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          const out = mats.map((mt) => {
            if (tint[mt?.name] === undefined) return mt;
            const c = mt.clone();
            c.color.set(tint[mt.name]);
            if (/Lights|Red|Green|Yellow/.test(mt.name) && c.emissive) { c.emissive.set(tint[mt.name]); c.emissiveIntensity = 0.6; }
            if (mt.name === "Windows") { c.roughness = 0.15; c.metalness = 0.3; }
            return c;
          });
          o.material = Array.isArray(o.material) ? out : out[0];
        });
      if (opts.rx) m.rotation.x = opts.rx;
      let s = opts.s || 1;
      if (opts.fit) {
        box.setFromObject(m).getSize(size);
        const cur = opts.fit.axis === "max" ? Math.max(size.x, size.y, size.z) : size[opts.fit.axis];
        if (cur > 0) s = opts.fit.size / cur;
      }
      m.scale.multiplyScalar(s);
      m.updateMatrixWorld(true);
      box.setFromObject(m);
      if (opts.ground !== false) m.position.y -= box.min.y;
      if (opts.center !== false) {
        box.getCenter(center);
        m.position.x -= center.x;
        m.position.z -= center.z;
      }
      holder.add(m);
      opts.onLoad?.(m, holder);
    })
    .catch((e) => console.warn("model failed", url, e));
  return holder;
}

const TINTS = {
  Bus: { Bottom: 0x1d6fd8, Bumper: 0x374151, Details: 0x1f2937, Lights: 0xfff3c4, Material: 0x1f2937, Top: 0xf1f5f9, Windows: 0x1e293b },
  Taxi: { "Material.002": 0x111827, "Material.003": 0x1e293b },
  Ambulance: { Bumper: 0x374151, Grey: 0x6b7280, Lights: 0x60a5fa, Material: 0xfacc15, Red: 0xdc2626, White: 0xf8fafc, Windows: 0x1e293b },
  Bicycle: { Bike: 0xdc2626, Handle: 0x111827, "Material.003": 0x374151, Wheel: 0x111827 },
  TrafficLight: { Green: 0x22c55e, Red: 0xef4444, TrafficLight: 0x1f2937, Yellow: 0xfacc15 },
  TrafficSign1: { Border: 0xdc2626, Sign: 0xf8fafc },
  TrafficSign2: { Border: 0x1d4ed8, Pole: 0x6b7280, Sign: 0xf8fafc },
  TrafficCone: { Orange: 0xf97316, White: 0xf8fafc },
};

export const HOLIDAY = (n) => `/models/holiday/${n}.glb`;
export const TRANSPORT = (n) => `/models/transport/${n}.glb`;
