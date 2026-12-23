// @ts-nocheck — code repris presque tel quel de decors/lib/decor.js (aides de construction des décors),
// sans le moteur de page : la scène, la caméra et le damier sont ceux de l'extension.
//
// Différences avec decors/lib/decor.js :
// - three.js est celui de l'extension (même version r170), pas la copie decors/lib/three.js ;
// - HW / HD (demi-largeur et demi-profondeur du damier) ne sont plus fixes (10 × 8 cases) mais
//   ceux du lieu affiché, fixés par build() avant chaque construction ; RS = facteur d'agrandissement
//   des décors aux rayons fixes (1 pour le damier d'origine, plus pour un lieu plus grand) ;
// - les matériaux ne passent pas par le rendu de tons de l'extension (toneMapped = false) :
//   les couleurs restent celles des pages de démonstration.
import * as THREE from 'three';
export { THREE };

export const CELL = 1.6, TAU = Math.PI * 2;
/** Damier des pages de démonstration (10 × 8 cases) : référence de RS. */
const HW0 = 8, HD0 = 6.4;
// Liaisons vivantes : les scènes importent ces valeurs, mises à jour par build().
export let HW = HW0, HD = HD0, RS = 1;

let seed = 7;
export const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; // aléa déterministe (décor stable)
export const hsl = (h, s, l) => new THREE.Color().setHSL((h % 360 + 360) % 360 / 360, s, l);
export const mix = (a, b, t) => a.clone().lerp(b, t);
// Palette = fonction ln() de l'extension (voir textures.ts, palette())
export function ln(h, dk, custom) { const s = custom ? .4 : .16; return { h, dk, bg: hsl(h, s, dk ? .075 : .915), floor: hsl(h, s, dk ? .1 : .875), grid: hsl(h, s + .1, dk ? .3 : .68), frame: hsl(h, .55, dk ? .55 : .5), acc: new THREE.Color(dk ? '#8c9eff' : '#3d5afe') } }

// --- Aides de construction (les objets vont dans le groupe « monde » W) ---
let W;
export const add = (...o) => (o.forEach(x => W.add(x)), o[0]);
export const mat = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c, flatShading: true }, o));
export const basic = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));
export function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m.isMaterial ? m : mat(m)); o.position.set(x, y, z); return add(o) }
export function inst(g, m, its) {
  const o = new THREE.InstancedMesh(g, m.isMaterial ? m : mat(m), its.length), d = new THREE.Object3D();
  its.forEach(([x, y, z, s = 1, r = 0, c], i) => { d.position.set(x, y, z); d.rotation.set(0, r, 0); Array.isArray(s) ? d.scale.set(...s) : d.scale.setScalar(s); d.updateMatrix(); o.setMatrixAt(i, d.matrix); if (c) o.setColorAt(i, c) }); return add(o)
}
// Tache douce (ombres factices ou flaques de lumière), partagée par tous les décors : jamais libérée.
const cv2 = document.createElement('canvas'); cv2.width = cv2.height = 64;
{ const x = cv2.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) }
export const BLOB = new THREE.CanvasTexture(cv2);
export function blobs(l, c, a, addi, y = .004) { const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); return inst(g, basic(c, { map: BLOB, transparent: true, opacity: a, depthWrite: false, blending: addi ? THREE.AdditiveBlending : THREE.NormalBlending }), l.map(([x, z, r]) => [x, y, z, r])) }
export function sky(top, hor, low, R = 200) {
  const g = new THREE.SphereGeometry(R, 32, 16), p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const e = p.getY(i) / R, k = e < 0 ? mix(hor, low, Math.min(1, -e * 5)) : mix(hor, top, Math.pow(e, .55)); c.push(k.r, k.g, k.b) }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const o = mesh(g, basic(0xffffff, { vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); o.renderOrder = -1; return o
}
export function lights(skyC, groundC, hi, dirC, di, pos) { add(new THREE.HemisphereLight(skyC, groundC, hi)); const d = new THREE.DirectionalLight(dirC, di); d.position.set(...pos); return add(d) }

export const SPH = [[0, -1], [.71, -.71], [1, 0], [.71, .71], [0, 1]]; // profil de sphère low-poly
const DS = { side: THREE.DoubleSide };
export function revolve(pr, seg, m, x = 0, y = 0, z = 0, s = 1, o = {}) {
  const pos = [], col = [], idx = [], n = pr.length;
  for (let i = 0; i <= seg; i++) { const t = (o.rot || 0) + i / seg * TAU, c = Math.cos(t), sn = Math.sin(t); for (let j = 0; j < n; j++) { pos.push(pr[j][0] * c, pr[j][1], pr[j][0] * sn); if (o.cols) { const k = o.cols[j]; col.push(k.r, k.g, k.b) } } }
  for (let i = 0; i < seg; i++)for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = (i + 1) * n + j; idx.push(a, b, b + 1, a, b + 1, a + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (o.cols) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const mt = m.isMaterial ? m : o.cols ? basic(0xffffff, { vertexColors: true, fog: false }) : mat(m, DS);
  const r = new THREE.Mesh(g, mt); r.position.set(x, y, z); r.scale.set(s, o.sy || s, s); return add(r)
}
export const disc = (x, y, z, r, m, seg = 24) => revolve([[0, 0], [r, 0]], seg, m, x, y, z);
export const box = (x, y, z, w, h, d, m) => mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), m, x, y, z);
export const plane = (x, y, z, w, d, m) => mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m, x, y, z);
export function mirror(o) { const c = o.clone(); c.scale.y = -o.scale.y; c.position.y = -o.position.y; if (!c.isInstancedMesh) { c.material = c.material.clone(); c.material.side = THREE.DoubleSide } return add(c) }
export function walls(pts, stops, o = {}) {
  const pos = [], col = [], idx = [], n = stops.length;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], f = pos.length / 3, sh = o.shade ? o.shade[i] : 1;
    [a, b].forEach(q => stops.forEach(([y, c]) => { pos.push(q[0], y, q[1]); col.push(c.r * sh, c.g * sh, c.b * sh) }));
    for (let j = 0; j < n - 1; j++) { const a0 = f + j, b0 = f + n + j; idx.push(a0, b0, b0 + 1, a0, b0 + 1, a0 + 1) }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return add(new THREE.Mesh(g, basic(0xffffff, { vertexColors: true, fog: false })))
}
export function stars(list, size = 2) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(s => [s[0], s[1], s[2]]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap(s => [s[3].r, s[3].g, s[3].b]), 3));
  return add(new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })))
}
export function body(pos, r, c, haloC, haloR, haloA = .7) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: c, fog: false })); s.position.set(...pos); s.scale.setScalar(r);
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: BLOB, color: haloC, transparent: true, opacity: haloA, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); h.position.set(...pos); h.scale.setScalar(haloR); add(h, s); return s
}
export function soup(tr, m) {
  const pos = [], col = []; tr.forEach(([a, b, c, k]) => [a, b, c].forEach(v => { pos.push(...v); col.push(k.r, k.g, k.b) }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return add(new THREE.Mesh(g, m || mat(0xffffff, { vertexColors: true, side: THREE.DoubleSide })))
}
export function lines(pts, c, a = 1) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); return add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: c, transparent: a < 1, opacity: a, depthWrite: false }))) }
export function skyFn(fn, R = 200) {
  const g = new THREE.SphereGeometry(R, 32, 16), p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const k = fn(p.getY(i) / R); c.push(k.r, k.g, k.b) }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const o = mesh(g, basic(0xffffff, { vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); o.renderOrder = -1; return o
}

// --- Construction ---

/**
 * Construit un décor pour un damier de demi-largeur hw et demi-profondeur hd, centré sur l'origine.
 * scene(p) reçoit la palette ln() et renvoie ses réglages : { bg, fog: [couleur, près, loin], grid, gridA }.
 */
export function build(scene, h, dk, custom, hw, hd) {
  HW = hw; HD = hd; RS = Math.max(1, Math.hypot(hw, hd) / Math.hypot(HW0, HD0)); seed = 7;
  W = new THREE.Group();
  let cfg;
  try { cfg = scene(ln(h, dk, custom)) || {}; } finally { var group = W; W = undefined; }
  group.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.toneMapped = false; }); });
  return { group, cfg };
}

/** Libère géométries et matériaux d'un décor (la texture partagée BLOB est gardée). */
export function dispose(group) {
  group.traverse((x) => { x.geometry && x.geometry.dispose(); const m = x.material; if (m) (Array.isArray(m) ? m : [m]).forEach((y) => y.dispose()); });
}
