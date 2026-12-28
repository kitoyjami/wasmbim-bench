// Independent check of an accepted copy. It compares the two ORIGINAL meshes and knows nothing about the method that accepted them.
//   vertices: Hausdorff distance between both vertex sets, both ways
//   surface:  distance from every triangle centroid to the other surface, both ways (detects different surfaces on the same vertices)
// T is a column-major 4x4 matrix that moves the first part of a group onto the copy.
export const TOLERANCE = 1e-3;      // 1 mm
export const ALLOWANCE = 1e-5;      // 0.01 mm, float32 rounding of the input meshes

export function apply(T, v) {
  const o = new Float64Array(v.length);
  for (let k = 0; k < v.length; k += 3) for (let r = 0; r < 3; r++) o[k + r] = T[r] * v[k] + T[4 + r] * v[k + 1] + T[8 + r] * v[k + 2] + T[12 + r];
  return o;
}

const hash = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
function buildGrid(P, h) {
  const g = new Map();
  for (let k = 0; k < P.length; k += 3) { const c = hash(Math.floor(P[k] / h), Math.floor(P[k + 1] / h), Math.floor(P[k + 2] / h)), l = g.get(c); if (l) l.push(k); else g.set(c, [k]); }
  return g;
}
// Distance to the nearest point if it is within h; otherwise some value above h.
function near(g, P, h, x, y, z) {
  const i = Math.floor(x / h), j = Math.floor(y / h), l = Math.floor(z / h); let m = Infinity;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const s = g.get(hash(i + a, j + b, l + c)); if (s) for (const k of s) m = Math.min(m, (P[k] - x) ** 2 + (P[k + 1] - y) ** 2 + (P[k + 2] - z) ** 2); }
  return Math.sqrt(m);
}
function directed(A, B, tol) {
  const g = buildGrid(B, tol), expensive = (A.length * B.length) / 9 > 4e7; let worst = 0;
  for (let k = 0; k < A.length; k += 3) {
    let d = near(g, B, tol, A[k], A[k + 1], A[k + 2]);
    if (!(d <= tol)) {
      if (expensive) return Infinity;      // already outside; too large to measure by how much
      let m = Infinity; for (let j = 0; j < B.length; j += 3) m = Math.min(m, (B[j] - A[k]) ** 2 + (B[j + 1] - A[k + 1]) ** 2 + (B[j + 2] - A[k + 2]) ** 2);
      d = Math.sqrt(m);
    }
    if (d > worst) worst = d;
  }
  return worst;
}
export const vertexDistance = (A, B, tol) => Math.max(directed(A, B, tol), directed(B, A, tol));

// Squared distance from point p to a triangle (Ericson, Real-Time Collision Detection, 5.1.5).
function pointTriangle2(p, V, a, b, c) {
  const s = (i, j) => [V[i] - V[j], V[i + 1] - V[j + 1], V[i + 2] - V[j + 2]], dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  const ab = s(b, a), ac = s(c, a), ap = [p[0] - V[a], p[1] - V[a + 1], p[2] - V[a + 2]];
  const at = (v, w) => (ap[0] - ab[0] * v - ac[0] * w) ** 2 + (ap[1] - ab[1] * v - ac[1] * w) ** 2 + (ap[2] - ab[2] * v - ac[2] * w) ** 2;
  const d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return at(0, 0);
  const ab2 = dot(ab, ab), ac2 = dot(ac, ac), abc = dot(ab, ac), d3 = d1 - ab2, d4 = d2 - abc, d5 = d1 - abc, d6 = d2 - ac2;
  if (d3 >= 0 && d4 <= d3) return at(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return at(1 - w, w); }
  const q = 1 / (va + vb + vc); return at(vb * q, vc * q);
}
const centroids = (V, I) => { const o = new Float64Array(I.length); for (let t = 0; t < I.length; t += 3) for (let c = 0; c < 3; c++) o[t + c] = (V[3 * I[t] + c] + V[3 * I[t + 1] + c] + V[3 * I[t + 2] + c]) / 3; return o; };
const MAX_PAIRS = Number(process.env.MAX_PAIRS || 4e7);   // point-triangle pairs per direction; raise it only to settle undecided copies
function surfaceDirected(CA, VB, IB, CB, tol) {      // true, false or null (too large to decide)
  const g = buildGrid(CB, tol); let pairs = 0;
  for (let k = 0; k < CA.length; k += 3) {
    if (near(g, CB, tol, CA[k], CA[k + 1], CA[k + 2]) <= tol) continue;
    pairs += IB.length / 3; if (pairs > MAX_PAIRS) return null;
    const p = [CA[k], CA[k + 1], CA[k + 2]]; let ok = false;
    for (let t = 0; t < IB.length && !ok; t += 3) ok = pointTriangle2(p, VB, 3 * IB[t], 3 * IB[t + 1], 3 * IB[t + 2]) <= tol * tol;
    if (!ok) return false;
  }
  return true;
}
export function sameSurface(VA, IA, VB, IB, tol) {
  const CA = centroids(VA, IA), CB = centroids(VB, IB), a = surfaceDirected(CA, VB, IB, CB, tol); if (a === false) return false;
  const b = surfaceDirected(CB, VA, IA, CA, tol); return b === false ? false : a === null || b === null ? null : true;
}
// True if T has no scale, shear or reflection.
export function isRigid(T, eps = 1e-6) {
  const c = [0, 4, 8].map((k) => T.slice(k, k + 3)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i < 3; i++) for (let j = i; j < 3; j++) if (Math.abs(dot(c[i], c[j]) - (i === j ? 1 : 0)) > eps) return false;
  const [a, b, d] = c; return a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0]) > 0;
}

// Least-squares rigid motion (Horn, 1987) that best reproduces, on the vertices v, what T does. Equal to T if T is already rigid.
export function closestRigid(T, v) {
  const w = apply(T, v), n = v.length / 3, cp = [0, 0, 0], cq = [0, 0, 0], S = new Float64Array(9);
  for (let k = 0; k < v.length; k += 3) for (let c = 0; c < 3; c++) { cp[c] += v[k + c] / n; cq[c] += w[k + c] / n; }
  for (let k = 0; k < v.length; k += 3) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[3 * i + j] += (v[k + i] - cp[i]) * (w[k + j] - cq[j]);
  const [a, b, c, d, e, f, g, h, i] = S, s = Math.max(...S.map(Math.abs)) || 1;
  const N = [[a + e + i, f - h, g - c, b - d], [f - h, a - e - i, b + d, g + c], [g - c, b + d, e - a - i, f + h], [b - d, g + c, f + h, i - a - e]].map((r) => r.map((x) => x / s));
  const V = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let it = 0; it < 100; it++) {      // Jacobi
    let p = 0, q = 1; for (let r = 0; r < 4; r++) for (let t = r + 1; t < 4; t++) if (Math.abs(N[r][t]) > Math.abs(N[p][q])) { p = r; q = t; }
    if (Math.abs(N[p][q]) < 1e-16) break;
    const th = (N[q][q] - N[p][p]) / (2 * N[p][q]), t = (th < 0 ? -1 : 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), co = 1 / Math.sqrt(t * t + 1), si = t * co;
    for (const M of [N, V]) for (let k = 0; k < 4; k++) { const x = M[k][p], y = M[k][q]; M[k][p] = co * x - si * y; M[k][q] = si * x + co * y; }
    for (let k = 0; k < 4; k++) { const x = N[p][k], y = N[q][k]; N[p][k] = co * x - si * y; N[q][k] = si * x + co * y; }
  }
  let m = 0; for (let k = 1; k < 4; k++) if (N[k][k] > N[m][m]) m = k;
  const [q0, x, y, z] = V.map((r) => r[m]);
  const R = [q0 * q0 + x * x - y * y - z * z, 2 * (x * y + q0 * z), 2 * (x * z - q0 * y), 2 * (x * y - q0 * z), q0 * q0 - x * x + y * y - z * z, 2 * (y * z + q0 * x), 2 * (x * z + q0 * y), 2 * (y * z - q0 * x), q0 * q0 - x * x - y * y + z * z];
  const t = [0, 1, 2].map((r) => cq[r] - R[r] * cp[0] - R[3 + r] * cp[1] - R[6 + r] * cp[2]);
  return [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, ...t, 1];
}

// Largest distance between two vertices of a part. A rigid motion preserves it: if two parts differ by more than twice the tolerance, no rigid motion
// can make them copies. Exact; pairs are pruned with the distance to the box centre.
const known = new WeakMap();
export function diameter(v) {
  if (known.has(v)) return known.get(v);
  const n = v.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < v.length; k++) { lo[k % 3] = Math.min(lo[k % 3], v[k]); hi[k % 3] = Math.max(hi[k % 3], v[k]); }
  const c = lo.map((x, k) => (x + hi[k]) / 2), o = Array.from({ length: n }, (_, k) => [Math.hypot(v[3 * k] - c[0], v[3 * k + 1] - c[1], v[3 * k + 2] - c[2]), 3 * k]).sort((x, y) => y[0] - x[0]); let m = 0;
  for (let i = 0; i < n && 2 * o[i][0] > m; i++) for (let j = i + 1; j < n && o[i][0] + o[j][0] > m; j++) { const a = o[i][1], b = o[j][1]; m = Math.max(m, Math.hypot(v[a] - v[b], v[a + 1] - v[b + 1], v[a + 2] - v[b + 2])); }
  known.set(v, m); return m;
}

// Runs a method over a list of parts and checks every copy it accepts, twice:
//   outside       with the method's own transformation, which may include scale, shear or reflection (error of the displayed part)
//   outsideRigid  with the closest rigid motion (is it the same part?)
//   different     of those, copies whose diameters prove that no rigid motion exists
export function runAndVerify(session, parts, tol = TOLERANCE + ALLOWANCE) {
  const first = new Map(), groups = [], r = { parts: parts.length, groups: 0, degenerate: 0, copies: 0, outsideVertices: 0, outsideSurface: 0, undecided: 0, outsideRigid: 0, different: 0, worst_mm: 0 };
  for (const p of parts) {
    const a = session.add(p.v, p.i, p.type || ''); groups.push(a.group);
    if (a.group < 0) { r.degenerate++; r.groups++; continue; }      // degenerate mesh, kept apart: not a copy
    const f = first.get(a.group); if (!f) { first.set(a.group, p); r.groups++; continue; }
    r.copies++;
    const check = (T) => { const w = apply(T, f.v), d = vertexDistance(w, p.v, tol); return { d, s: d > tol ? null : sameSurface(w, f.i, p.v, p.i, tol) }; };
    const own = check(a.T); r.worst_mm = Math.max(r.worst_mm, own.d * 1000);
    if (own.d > tol) r.outsideVertices++; else if (own.s === false) r.outsideSurface++; else if (own.s === null) r.undecided++;
    const rig = isRigid(a.T, 1e-9) ? own : check(closestRigid(a.T, f.v)); if (rig.d > tol || rig.s === false) { r.outsideRigid++; if (Math.abs(diameter(f.v) - diameter(p.v)) > 2 * tol) r.different++; }
  }
  r.outside = r.outsideVertices + r.outsideSurface; return { summary: r, groups };
}
