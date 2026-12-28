// Reimplementations of published copy-detection methods, written for this comparison. Their authors have not reviewed them.
//   ivson     Ivson & Celes (2014), from their published code (github.com/potato3d/instancing, duplicate_instance_renderer.cpp):
//             key = number of unique positions; GENERAL 3x3 matrix by least squares plus translation (admits non-uniform scale,
//             shear and reflection); takes the candidate with the smallest sum of squared residuals if it is below 1e-3 (absolute; here in m2).
//             Assumption: if the covariance is singular (flat part) there is no match.
//   rigid     Variant made for this study, NOT a published method: same vertex-order correspondence, rigid motion, maximum error 1 mm.
//   vonthron  Vonthron, Koch & Koenig (2018): groups by entity, requires the same index buffer, Kabsch rotation with UNIFORM SCALE and
//             point-by-point check. The article gives no tolerance; 1 mm is used here.
//   liu       Liu, Xie, Tang & Jia (2016): groups by entity, aligns with ICP and accepts if HD^2 / D^2 < 0.1, where D is the diagonal
//             of the larger box: a tolerance RELATIVE to part size.
//   sun       Sun, Wang & Wu (2024): same element type, number of vertices and number of triangles; aligns with principal components of the
//             triangle centroids; Hausdorff distance both ways between vertices + centroids; takes the FIRST group within 1 mm (the article says
//             "default millimeter precision"). Gaps resolved IN FAVOUR of the method: components are computed on centred data without dividing by the
//             standard deviation (that division is not preserved when the part rotates), vertices are compared with vertices and centroids with
//             centroids (the article does not say whether they form one set; as one set, parts beyond 1 mm are accepted), and the 4 proper sign combinations are tried (the article
//             does not discuss signs or equal eigenvalues). Without an IFC element type, no type filter is applied.
//   sun-literal  The same, read literally: standardized data, axes as computed (they may be a reflection), a single orientation, vertices and centroids as one set.
// Assumptions not fixed by the articles: ICP starts from principal axes with the 4 proper sign combinations and runs 20 iterations
// on at most 256 points; size prefilter (diagonals within a factor of 1.5); Vonthron's scale uses centred norms.
//
// Interface: createSession(method).add(v, i, type) -> { group, T }, where T (column-major 4x4) moves the first part of the group onto this one.

function centroid(v) { const c = [0, 0, 0], n = v.length / 3; for (let i = 0; i < v.length; i += 3) { c[0] += v[i]; c[1] += v[i + 1]; c[2] += v[i + 2]; } return c.map((x) => x / n); }
function topEigenvector4(A) {   // eigenvector of the largest eigenvalue of a symmetric 4x4 matrix
  const a = A.map((r) => r.slice()), V = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let it = 0; it < 60; it++) {
    let p = 0, q = 1, m = 0;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (Math.abs(a[i][j]) > m) { m = Math.abs(a[i][j]); p = i; q = j; }
    if (m < 1e-15) break;
    const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
    const c = 1 / Math.sqrt(t * t + 1), s = t * c;
    for (let k = 0; k < 4; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
    for (let k = 0; k < 4; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
    for (let k = 0; k < 4; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
  }
  let b = 0; for (let i = 1; i < 4; i++) if (a[i][i] > a[b][b]) b = i;
  return [V[0][b], V[1][b], V[2][b], V[3][b]];
}
// optimal rotation (Horn, 1987) taking P to Q (paired, centred points); row-major 3x3
function horn(P, Q, idxP, idxQ) {
  let Sxx = 0, Sxy = 0, Sxz = 0, Syx = 0, Syy = 0, Syz = 0, Szx = 0, Szy = 0, Szz = 0;
  for (let k = 0; k < idxP.length; k++) {
    const i = 3 * idxP[k], j = 3 * idxQ[k], x = P[i], y = P[i + 1], z = P[i + 2], X = Q[j], Y = Q[j + 1], Z = Q[j + 2];
    Sxx += x * X; Sxy += x * Y; Sxz += x * Z; Syx += y * X; Syy += y * Y; Syz += y * Z; Szx += z * X; Szy += z * Y; Szz += z * Z;
  }
  const N = [[Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx], [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz],
    [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy], [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz]];
  const [w, x, y, z] = topEigenvector4(N);
  return [w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z];
}
const centre = (v, c) => { const o = new Float64Array(v.length); for (let i = 0; i < v.length; i += 3) { o[i] = v[i] - c[0]; o[i + 1] = v[i + 1] - c[1]; o[i + 2] = v[i + 2] - c[2]; } return o; };
const rot = (R, v) => { const o = new Float64Array(v.length); for (let i = 0; i < v.length; i += 3) { const x = v[i], y = v[i + 1], z = v[i + 2]; o[i] = R[0] * x + R[1] * y + R[2] * z; o[i + 1] = R[3] * x + R[4] * y + R[5] * z; o[i + 2] = R[6] * x + R[7] * y + R[8] * z; } return o; };
const mulR = (A, B) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j]); return o; };
// column-major 4x4: x' = s R (x - cp) + cq
const mat4 = (R, s, cp, cq) => {
  const t = [0, 1, 2].map((i) => cq[i] - s * (R[3 * i] * cp[0] + R[3 * i + 1] * cp[1] + R[3 * i + 2] * cp[2]));
  return [s * R[0], s * R[3], s * R[6], 0, s * R[1], s * R[4], s * R[7], 0, s * R[2], s * R[5], s * R[8], 0, t[0], t[1], t[2], 1];
};
const diag = (v) => { const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], v[i + k]); b[k] = Math.max(b[k], v[i + k]); } return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); };
const equal = (a, b) => { if (!a || !b) return a === b; if (a.length !== b.length) return false; for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false; return true; };
const range = (n) => Int32Array.from({ length: n }, (_, k) => k);

// principal axes (rows), eigenvalues in descending order
function pca(v, raw = false) {   // raw: eigenvectors as computed, without forcing a right-handed system
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < v.length; i += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += v[i + a] * v[i + b];
  const A = C.map((r) => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 50; it++) {
    let p = 0, q = 1; if (Math.abs(A[0][2]) > Math.abs(A[p][q])) { p = 0; q = 2; } if (Math.abs(A[1][2]) > Math.abs(A[p][q])) { p = 1; q = 2; }
    if (Math.abs(A[p][q]) < 1e-18) break;
    const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
    for (let k = 0; k < 3; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y; }
    for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; }
  }
  const o = [0, 1, 2].sort((a, b) => A[b][b] - A[a][a]);
  const ax = o.map((j) => [V[0][j], V[1][j], V[2][j]]);
  if (raw) return ax.flat();
  const cr = [ax[0][1] * ax[1][2] - ax[0][2] * ax[1][1], ax[0][2] * ax[1][0] - ax[0][0] * ax[1][2], ax[0][0] * ax[1][1] - ax[0][1] * ax[1][0]];
  ax[2] = cr; return ax.flat();
}
const sample = (n, k) => { if (n <= k) return range(n); const o = new Int32Array(k); for (let i = 0; i < k; i++) o[i] = Math.floor(i * n / k); return o; };
function nearest(B, x, y, z) { let m = Infinity, j = -1; for (let i = 0; i < B.length; i += 3) { const dx = B[i] - x, dy = B[i + 1] - y, dz = B[i + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) { m = d; j = i / 3; } } return [j, m]; }
function hd(A, B) { let w = 0; for (let i = 0; i < A.length; i += 3) w = Math.max(w, nearest(B, A[i], A[i + 1], A[i + 2])[1]); for (let i = 0; i < B.length; i += 3) w = Math.max(w, nearest(A, B[i], B[i + 1], B[i + 2])[1]); return Math.sqrt(w); }

export const METHODS = { ivson: 'Ivson-Celes (affine)', sun: 'Z. Sun et al.', 'sun-literal': 'Z. Sun et al. (literal)', rigid: 'Rigid variant', vonthron: 'Vonthron et al.', liu: 'Liu et al.' };
export function createSession(method, tol = 1e-3) {
  const prototypes = [];         // { c, vc (centred vertices), idx, d (box diagonal), ... }
  const groups = new Map();  // key -> [ids]
  const create = (v, idx, type, key) => {
    const c = centroid(v), vc = centre(v, c);
    const p = { c, vc, nv: v.length / 3, idx, type, d: diag(v) };
    prototypes.push(p); const id = prototypes.length - 1;
    if (!groups.has(key)) groups.set(key, []); groups.get(key).push(id);
    return { group: id, T: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
  };

  function rigid(v, idx) {
    const nv = v.length / 3, key = `${nv}|${idx ? idx.length : 0}`;
    const c = centroid(v), vc = centre(v, c), id = range(nv);
    for (const pi of groups.get(key) || []) {
      const p = prototypes[pi];
      const R = horn(p.vc, vc, id, id), w = rot(R, p.vc);
      let e = 0; for (let k = 0; k < w.length; k += 3) e = Math.max(e, Math.hypot(w[k] - vc[k], w[k + 1] - vc[k + 1], w[k + 2] - vc[k + 2]));
      if (e <= tol) return { group: pi, T: mat4(R, 1, p.c, c) };
    }
    return create(v, idx, '', key);
  }

  function ivson(v, idx) {
    const seen = new Set(), u = [];
    for (let k = 0; k < v.length; k += 3) { const c = `${v[k]},${v[k + 1]},${v[k + 2]}`; if (!seen.has(c)) { seen.add(c); u.push(v[k], v[k + 1], v[k + 2]); } }
    const key = u.length / 3, c = centroid(u), q = centre(u, c);
    let best = null, e = 1e-3;
    for (const pi of groups.get(key) || []) {
      const p = prototypes[pi]; if (!p.inv) continue;
      const B = new Float64Array(9);
      for (let k = 0; k < q.length; k += 3) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) B[3 * i + j] += q[k + i] * p.u[k + j];
      const A = mulR(B, p.inv), w = rot(A, p.u); let s = 0;
      for (let k = 0; k < w.length && s < e; k++) s += (w[k] - q[k]) ** 2;
      if (s < e) { e = s; best = { pi, T: mat4(A, 1, p.cu, c) }; }
    }
    if (best) return { group: best.pi, T: best.T };
    const r = create(v, idx, '', key), p = prototypes[r.group], S = new Float64Array(9);
    for (let k = 0; k < q.length; k += 3) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[3 * i + j] += q[k + i] * q[k + j];
    const [a, b, d, , f, g, , , h] = S, x = f * h - g * g, y = d * g - b * h, z = b * g - d * f, D = a * x + b * y + d * z;
    p.u = q; p.cu = c;
    p.inv = D > 1e-12 * ((a + f + h) / 3) ** 3 ? [x, y, z, y, a * h - d * d, b * d - a * g, z, b * d - a * g, a * f - b * b].map((t) => t / D) : null;
    return r;
  }

  function vonthron(v, idx, type = '') {
    const nv = v.length / 3, key = `${type}|${nv}|${idx ? idx.length : 0}`;
    const c = centroid(v), vc = centre(v, c), id = range(nv);
    let nq = 0; for (let k = 0; k < vc.length; k += 3) nq += Math.hypot(vc[k], vc[k + 1], vc[k + 2]);
    for (const pi of groups.get(key) || []) {
      const p = prototypes[pi]; if (!equal(p.idx, idx)) continue;   // topology: same index buffer
     
      let np = 0; for (let k = 0; k < p.vc.length; k += 3) np += Math.hypot(p.vc[k], p.vc[k + 1], p.vc[k + 2]);
      const s = np > 0 ? nq / np : 1;
      const R = horn(p.vc, vc, id, id), w = rot(R, p.vc);
      let e = 0; for (let k = 0; k < w.length; k += 3) e = Math.max(e, Math.hypot(s * w[k] - vc[k], s * w[k + 1] - vc[k + 1], s * w[k + 2] - vc[k + 2]));
      if (e <= tol) return { group: pi, T: mat4(R, s, p.c, c) };
    }
    return create(v, idx, type, key);
  }

  function liu(v, idx, type = '') {
    const key = type, c = centroid(v), vc = centre(v, c), d = diag(v);
    const ej = pca(vc), mq = sample(vc.length / 3, 256);
    for (const pi of groups.get(key) || []) {
      const p = prototypes[pi]; if (p.d > 1.5 * d || d > 1.5 * p.d) continue;   // size prefilter
     
      p.axes ??= pca(p.vc);
      let best = null;
      for (const [sa, sb] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        // initial rotation: prototype axes to query axes (with signs; third axis by cross product)
        const ea = [p.axes.slice(0, 3), p.axes.slice(3, 6)], eb = [ej.slice(0, 3).map((x) => x * sa), ej.slice(3, 6).map((x) => x * sb)];
        const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const A = [...ea[0], ...ea[1], ...cross(ea[0], ea[1])], B = [...eb[0], ...eb[1], ...cross(eb[0], eb[1])];
        let R = mulR([B[0], B[3], B[6], B[1], B[4], B[7], B[2], B[5], B[8]], A);
        const mp = sample(p.vc.length / 3, 256);
        for (let it = 0; it < 20; it++) {   // point-to-point ICP
          const w = rot(R, p.vc), iq = new Int32Array(mp.length);
          for (let k = 0; k < mp.length; k++) { const i = 3 * mp[k]; iq[k] = nearest(vc, w[i], w[i + 1], w[i + 2])[0]; }
          R = horn(p.vc, vc, mp, iq);
        }
        const w = rot(R, p.vc), h = hd(w, vc);
        if (!best || h < best.h) best = { h, R };
      }
      const D = Math.max(d, p.d);
      if (best.h * best.h / (D * D) < 0.1) return { group: pi, T: mat4(best.R, 1, p.c, c) };
    }
    return create(v, idx, type, key);
  }

  // grid of side tol: does every point of A have one of B within tol?
  const cells = (P) => { const g = new Map(); for (let k = 0; k < P.length; k += 3) { const c = (Math.floor(P[k] / tol) * 73856093) ^ (Math.floor(P[k + 1] / tol) * 19349663) ^ (Math.floor(P[k + 2] / tol) * 83492791), l = g.get(c); if (l) l.push(k); else g.set(c, [k]); } return g; };
  const covers = (A, s, B, g) => {
    for (let k = 0; k < A.length; k += 3) {
      const x = A[k] * s[0], y = A[k + 1] * s[1], w = A[k + 2] * s[2], i = Math.floor(x / tol), j = Math.floor(y / tol), l = Math.floor(w / tol); let ok = false;
      for (let a = -1; a <= 1 && !ok; a++) for (let b = -1; b <= 1 && !ok; b++) for (let c = -1; c <= 1 && !ok; c++) {
        const q = g.get(((i + a) * 73856093) ^ ((j + b) * 19349663) ^ ((l + c) * 83492791));
        if (q) for (const m of q) if ((B[m] - x) ** 2 + (B[m + 1] - y) ** 2 + (B[m + 2] - w) ** 2 < tol * tol) { ok = true; break; }
      }
      if (!ok) return false;
    }
    return true;
  };
  function sun(v, idx, type = '', literal = false) {
    const nv = v.length / 3, ix = idx || range(nv), nt = Math.floor(ix.length / 3), key = `${/^ifc[a-z0-9]+$/i.test(type) ? type : ''}|${nv}|${nt}`;
    const cen = new Float64Array(3 * nt); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) cen[3 * t + k] = (v[3 * ix[3 * t] + k] + v[3 * ix[3 * t + 1] + k] + v[3 * ix[3 * t + 2] + k]) / 3;
    if (!nt) return create(v, idx, type, key);
    const c = centroid(cen), cc = centre(cen, c); let base = cc;
    if (literal) { const d = [0, 0, 0]; for (let k = 0; k < cc.length; k++) d[k % 3] += cc[k] ** 2; base = cc.map((x, k) => x / (Math.sqrt(d[k % 3] / nt) || 1)); }
    const E = pca(base, literal), a = rot(E, centre(v, c)), b = rot(E, cc), sets = literal ? [Float64Array.from([...a, ...b])] : [a, b];
    for (const pi of groups.get(key) || []) {
      const p = prototypes[pi];
      for (const s of literal ? [[1, 1, 1]] : [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]) {
        p.g ??= p.sets.map(cells); if (!sets.every((A, k) => covers(A, s, p.sets[k], p.g[k]))) continue;
        if (!sets.every((A, k) => { const Q = A.map((x, j) => x * s[j % 3]); return covers(p.sets[k], [1, 1, 1], Q, cells(Q)); })) continue;
        const SE = p.E.map((x, k) => x * s[Math.floor(k / 3)]), R = mulR([E[0], E[3], E[6], E[1], E[4], E[7], E[2], E[5], E[8]], SE);
        return { group: pi, T: mat4(R, 1, p.cs, c) };
      }
    }
    const r = create(v, idx, type, key), p = prototypes[r.group]; p.sets = sets; p.E = E; p.cs = c; return r;
  }

  const add = { ivson, rigid, vonthron, liu, sun, 'sun-literal': (v, i, t) => sun(v, i, t, true) }[method];
  if (!add) throw new Error(`unknown method: ${method}`);
  return { add };
}
