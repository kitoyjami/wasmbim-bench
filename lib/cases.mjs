// Synthetic benchmark. Each session is a list of parts that a method receives in order, starting empty.
import { rng, randomRotation, place } from './geometry.mjs';
import { SHAPES, squareColumn, iBeam, channel, angle, plateWithHole, mirror, withGusset } from './shapes.mjs';

// Swaps the shared diagonal of coplanar triangle pairs. Convex quads keep the same surface; non-convex quads give a different one.
function swapDiagonals(m, r, convex) {
  const V = m.v, I = Int32Array.from(m.i), nt = I.length / 3, edges = new Map(), used = new Uint8Array(nt); let changes = 0;
  const P = (x) => [V[3 * x], V[3 * x + 1], V[3 * x + 2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (u, w) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  const normal = (t) => { const a = P(I[3 * t]), n = cross(sub(P(I[3 * t + 1]), a), sub(P(I[3 * t + 2]), a)), l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
  for (let t = 0; t < nt; t++) for (let q = 0; q < 3; q++) edges.set(`${I[3 * t + q]},${I[3 * t + (q + 1) % 3]}`, [t, q]);
  for (let t = 0; t < nt; t++) for (let q = 0; q < 3; q++) {
    if (used[t] || (convex && r() < 0.5)) continue;
    const a = I[3 * t + q], b = I[3 * t + (q + 1) % 3], c = I[3 * t + (q + 2) % 3], o = edges.get(`${b},${a}`);
    if (!o || used[o[0]] || o[0] === t) continue;
    const [t2, q2] = o, d = I[3 * t2 + (q2 + 2) % 3], n = normal(t); if (dot(n, normal(t2)) < 0.99999) continue;
    const side = (p, s, x) => dot(n, cross(sub(s, p), sub(x, p)));
    if ((side(P(c), P(d), P(a)) * side(P(c), P(d), P(b)) < 0 && side(P(a), P(b), P(c)) * side(P(a), P(b), P(d)) < 0) !== convex) continue;
    changes++; I.set([a, d, c], 3 * t); I.set([d, b, c], 3 * t2); used[t] = used[t2] = 1;
    for (let k = 0; k < 3; k++) edges.delete(`${I[3 * t + k]},${I[3 * t + (k + 1) % 3]}`);
  }
  return { v: V, i: I, changes };
}
const shuffled = (n, r) => { const p = Int32Array.from({ length: n }, (_, k) => k); for (let k = n - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [p[k], p[j]] = [p[j], p[k]]; } return p; };
const VARIANTS = [
  { name: 'vertices permuted', seed: 19, f(m, r) { const n = m.v.length / 3, p = shuffled(n, r), inv = new Int32Array(n), v = new Float32Array(3 * n); p.forEach((x, k) => { inv[x] = k; v.set(m.v.subarray(3 * x, 3 * x + 3), 3 * k); }); return { v, i: Int32Array.from(m.i, (x) => inv[x]) }; } },
  { name: 'triangles reordered', seed: 32, f(m, r) { const i = new Int32Array(m.i.length); shuffled(i.length / 3, r).forEach((t, k) => { const c = Math.floor(r() * 3); for (let q = 0; q < 3; q++) i[3 * k + q] = m.i[3 * t + (q + c) % 3]; }); return { v: m.v, i }; } },
  { name: 'diagonals changed', seed: 54, f: (m, r) => swapDiagonals(m, r, true) },
];
const put = (m, r, range) => ({ v: place(m, randomRotation(r), [r() * range, r() * range, 0]), i: m.i });

export function syntheticSessions() {
  const S = [], gA = withGusset(angle(), [0.01, 0.005, 0.3]), gC = withGusset(channel(), [0.006, 0.12, 0.5]);
  // 1. Similar parts that must not be merged: 10 random placements of each pair. Differences are at least 3 mm: with 2 mm, a
  // 1 mm shift leaves both parts exactly at the tolerance.
  const pairs = [['hole moved 3 mm', plateWithHole(), plateWithHole(0.003)], ['hole moved 5 mm', plateWithHole(), plateWithHole(0.005)], ['hole moved 12 mm', plateWithHole(), plateWithHole(0.012)],
    ['I-beam 6000 / 6003 mm', iBeam(), iBeam(0.3, 0.15, 0.012, 0.008, 6.003)], ['I-beam 6000 / 6010 mm', iBeam(), iBeam(0.3, 0.15, 0.012, 0.008, 6.01)],
    ['column 400 / 402 mm', squareColumn(0.4), squareColumn(0.402)], ['angle with gusset / mirror image', gA, mirror(gA)], ['channel with gusset / mirror image', gC, mirror(gC)]];
  let r = rng(77);
  for (const [name, a, b] of pairs) for (let k = 0; k < 10; k++) S.push({ test: 'similar', name, parts: [put(a, r, 50), put(b, r, 50)] });
  // 2. Same vertices, different surface: must not be merged. Parts alternate original, modified.
  for (const s of SHAPES) {
    r = rng(s.seed * 97); const x = swapDiagonals(s.mesh, r, false); if (!x.changes) continue;
    const parts = []; for (let k = 0; k < 10; k++) parts.push(put(s.mesh, r, 50), put(x, r, 50));
    S.push({ test: 'surface', name: s.name, parts });
  }
  // 3. 990 different plates: the hole centre moves on a 3 mm grid inside one eighth of the plate, so no plate is a rotated copy of another.
  r = rng(11); const plates = [];
  for (let cx = 0.003; cx <= 0.135; cx += 0.003) for (let cy = 0.0015; cy < cx - 0.00075; cy += 0.003) plates.push(put(plateWithHole(cx - 0.07, cy - 0.05), r, 100));
  S.push({ test: 'plates', name: `${plates.length} plates`, parts: plates });
  // 4. The same part with another mesh encoding: 40 copies that must be recognized.
  for (const s of SHAPES) for (const w of VARIANTS) {
    r = rng(s.seed * 31 + w.seed); const parts = [put(s.mesh, r, 50)];
    for (let k = 0; k < 40; k++) parts.push(put(w.f(s.mesh, r), r, 50));
    S.push({ test: w.name, name: s.name, parts });
  }
  return S;
}
