// Parametric building parts in metres. Every function returns { v: Float64Array (3n), i: Int32Array }.

function extrude(profile, h, caps) {
  const n = profile.length, v = new Float64Array(n * 6), I = [];
  profile.forEach(([x, y], k) => { v.set([x, y, 0], k * 3); v.set([x, y, h], (k + n) * 3); });
  for (const [a, b, c] of caps) I.push(c, b, a, a + n, b + n, c + n);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, j + n, i, j + n, i + n); }
  return { v, i: Int32Array.from(I) };
}
const fan = (n) => Array.from({ length: n - 2 }, (_, k) => [0, k + 1, k + 2]);
function permuteAxes(m, order) {
  const v = new Float64Array(m.v.length);
  for (let k = 0; k < v.length; k += 3) for (let c = 0; c < 3; c++) v[k + c] = m.v[k + order[c]];
  return { v, i: m.i };
}

export const squareColumn = (b = 0.4, h = 3) => extrude([[-b / 2, -b / 2], [b / 2, -b / 2], [b / 2, b / 2], [-b / 2, b / 2]], h, fan(4));
export const slab = (lx = 6, ly = 4, e = 0.2) => extrude([[0, 0], [lx, 0], [lx, ly], [0, ly]], e, fan(4));
export function iBeam(d = 0.3, bf = 0.15, tf = 0.012, tw = 0.008, L = 6) {
  const [y0, y1, y2, y3] = [-d / 2, -d / 2 + tf, d / 2 - tf, d / 2], [x0, x1, x2, x3] = [-bf / 2, -tw / 2, tw / 2, bf / 2];
  return permuteAxes(extrude([[x0, y0], [x3, y0], [x3, y1], [x2, y1], [x2, y2], [x3, y2], [x3, y3], [x0, y3], [x0, y2], [x1, y2], [x1, y1], [x0, y1]], L,
    [[0, 1, 2], [0, 2, 11], [10, 3, 4], [10, 4, 9], [8, 5, 6], [8, 6, 7]]), [2, 0, 1]);
}
export function channel(d = 0.2, bf = 0.075, tf = 0.01, tw = 0.006, L = 4) {
  return permuteAxes(extrude([[0, 0], [bf, 0], [bf, tf], [tw, tf], [tw, d - tf], [bf, d - tf], [bf, d], [0, d]], L,
    [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 7], [4, 5, 6], [4, 6, 7]]), [2, 0, 1]);
}
export const cylinder = (r = 0.15, h = 3, n = 16) =>
  extrude(Array.from({ length: n }, (_, k) => [r * Math.cos((2 * Math.PI * k) / n), r * Math.sin((2 * Math.PI * k) / n)]), h, fan(n));
export const angle = (a = 0.05, t = 0.005, L = 3) => extrude([[0, 0], [a, 0], [a, t], [t, t], [t, a], [0, a]], L, [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]]);
export function stair(n = 4, tread = 0.28, riser = 0.175, width = 1) {
  const p = [[0, 0]];
  for (let k = 0; k < n; k++) p.push([k * tread, (k + 1) * riser], [(k + 1) * tread, (k + 1) * riser]);
  p.push([n * tread, 0]);
  return extrude(p, width, Array.from({ length: p.length - 2 }, (_, i) => [p.length - 1, i, i + 1]));
}
export const flatPlate = (lx = 1.2, ly = 0.8) => ({
  v: Float64Array.from([0, 0, 0, lx, 0, 0, lx, ly, 0, 0, ly, 0, lx * 0.3, ly * 0.6, 0]), i: Int32Array.from([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]) });

// 300 x 300 x 12 mm plate with a 22 mm square hole; the hole centre is (70 + dx, 50 + dy) mm from the plate centre.
export function plateWithHole(dx = 0, dy = 0, b = 0.3, e = 0.012, a = 0.022) {
  const cx = 0.07 + dx, cy = 0.05 + dy, sq = (x, y, h) => [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]];
  const p = [...sq(0, 0, b / 2), ...sq(cx, cy, a / 2)], v = new Float64Array(48), I = [];
  p.forEach(([x, y], k) => { v.set([x, y, 0], k * 3); v.set([x, y, e], (k + 8) * 3); });
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; for (const [q, r, s] of [[k, j, 4 + j], [k, 4 + j, 4 + k]]) I.push(s, r, q, q + 8, r + 8, s + 8); }
  for (const loop of [[0, 1, 2, 3], [4, 7, 6, 5]]) for (let k = 0; k < 4; k++) { const i = loop[k], j = loop[(k + 1) % 4]; I.push(i, j, j + 8, i, j + 8, i + 8); }
  return { v, i: Int32Array.from(I) };
}

// Mirror image (x -> -x), with triangles reversed so that they keep facing outwards.
export function mirror(m) {
  const v = Float64Array.from(m.v), I = Int32Array.from(m.i);
  for (let k = 0; k < v.length; k += 3) v[k] = -v[k];
  for (let k = 0; k < I.length; k += 3) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]];
  return { v, i: I };
}
// A plain extrusion equals its own mirror image after a half turn. Adding a gusset on one side makes the part chiral.
export function withGusset(m, [dx, dy, dz]) {
  const g = extrude([[0, 0], [0.06, 0], [0.06, 0.04], [0, 0.04]], 0.01, fan(4)), n = m.v.length / 3;
  for (let k = 0; k < g.v.length; k += 3) { g.v[k] += dx; g.v[k + 1] += dy; g.v[k + 2] += dz; }
  return { v: Float64Array.from([...m.v, ...g.v]), i: Int32Array.from([...m.i, ...Array.from(g.i, (x) => x + n)]) };
}

// `seed` keeps the random sequences used for the published table.
export const SHAPES = [
  { name: 'square column', seed: 16, mesh: squareColumn() }, { name: 'I-beam', seed: 6, mesh: iBeam() }, { name: 'channel', seed: 6, mesh: channel() },
  { name: 'cylinder, 16 sides', seed: 10, mesh: cylinder() }, { name: 'slab', seed: 4, mesh: slab() }, { name: 'angle', seed: 11, mesh: angle() },
  { name: 'stair', seed: 8, mesh: stair() }, { name: 'flat plate', seed: 11, mesh: flatPlate() }, { name: 'plate with hole', seed: 13, mesh: plateWithHole() },
];
