// Self-test of the verifier: cases with a known answer, and recorded answers that are corrupted on purpose.
import assert from 'node:assert';
import fs from 'node:fs';
import { vertexDistance, sameSurface, apply, isRigid, closestRigid, runAndVerify, diameter } from './lib/verify.mjs';
import { recordedSession } from './lib/recorded.mjs';
import { syntheticSessions } from './lib/cases.mjs';

const T = 1.01e-3, V = Float64Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0, 0.9, 0.1, 0]), shift = (d) => V.map((x, k) => (k % 3 ? x : x + d));
assert(Math.abs(vertexDistance(V, shift(5e-4), T) - 5e-4) < 1e-12); assert(Math.abs(vertexDistance(V, shift(2e-3), T) - 2e-3) < 1e-12);
assert.equal(sameSurface(V, [0, 1, 3, 1, 2, 3], V, [0, 1, 3, 1, 2, 3], T), true);
assert.equal(sameSurface(V, [0, 1, 3, 1, 2, 3], V, [0, 1, 2, 0, 2, 3], T), false);      // same vertices, different surface
const Q = Float64Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]); assert.equal(sameSurface(Q, [0, 1, 2, 0, 2, 3], Q, [0, 1, 3, 1, 2, 3], T), true);
const c = Math.cos(0.7), s = Math.sin(0.7), M = [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 5, -3, 2, 1];
assert(isRigid(M)); assert(!isRigid(M.map((x, k) => (k < 3 ? 1.001 * x : x)))); assert(!isRigid(M.map((x, k) => (k < 3 ? -x : x))));
assert(vertexDistance(apply(M, V), apply(M, V), T) === 0);
closestRigid(M, V).forEach((x, k) => assert(Math.abs(x - M[k]) < 1e-9));

// A recorded copy moved by 2 mm, or assigned to a different part, must be reported.
const S = syntheticSessions(), rec = JSON.parse(fs.readFileSync(new URL('./answers/synthetic.json', import.meta.url))).sessions, k = S.findIndex((x) => x.test === 'vertices permuted');
const copy = () => structuredClone(rec[k]); assert.equal(runAndVerify(recordedSession(copy()), S[k].parts).summary.outside, 0);
const moved = copy(); moved.motions[5][9] += 0.002; assert.equal(runAndVerify(recordedSession(moved), S[k].parts).summary.outside, 1);
const p = S.findIndex((x) => x.test === 'similar' && x.name.includes('6003')), merged = { groups: [0, 0], motions: [null, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]] };
assert.equal(runAndVerify(recordedSession(merged), S[p].parts).summary.outside, 1);
const D = S[p].parts; assert(Math.abs(diameter(D[0].v) - diameter(D[1].v)) > 2.02e-3); assert.equal(runAndVerify(recordedSession(merged), D).summary.different, 1);   // 6000 / 6003 mm
console.log('verifier self-test: OK');
