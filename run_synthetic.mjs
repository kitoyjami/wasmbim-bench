// Synthetic benchmark (Table 1 of the paper). node run_synthetic.mjs [method ...]   methods: proposed ivson rigid vonthron liu
import fs from 'node:fs';
import { syntheticSessions } from './lib/cases.mjs';
import { createSession, METHODS } from './lib/baselines.mjs';
import { recordedSession } from './lib/recorded.mjs';
import { runAndVerify } from './lib/verify.mjs';

const names = { proposed: 'Proposed (recorded)', ...METHODS }, chosen = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(names);
const S = syntheticSessions(), rows = [], detail = {};
for (const m of chosen) {
  const rec = m === 'proposed' ? JSON.parse(fs.readFileSync(new URL('./answers/synthetic.json', import.meta.url))).sessions : null;
  if (rec && rec.length !== S.length) throw new Error('recorded answers do not match the benchmark');
  const similar = new Map(), surface = new Map(), found = {}; let plates = 0, copies = 0, outside = 0, outsideRigid = 0, different = 0, undecided = 0;
  S.forEach((s, k) => {
    const { summary, groups: g } = runAndVerify(rec ? recordedSession(rec[k]) : createSession(m), s.parts);
    copies += summary.copies; outside += summary.outside; outsideRigid += summary.outsideRigid; different += summary.different; undecided += summary.undecided;
    if (s.test === 'similar') similar.set(s.name, similar.get(s.name) || g[0] === g[1]);
    else if (s.test === 'surface') surface.set(s.name, g.some((x, q) => q % 2 && x === g[q - 1]));
    else if (s.test === 'plates') plates = summary.groups;
    else (found[s.test] ??= []).push(g.slice(1).filter((x) => x === g[0]).length / (g.length - 1));
  });
  const count = (M) => `${[...M.values()].filter(Boolean).length}/${M.size}`, pct = (t) => Math.round((100 * found[t].reduce((a, b) => a + b, 0)) / found[t].length);
  rows.push({ method: names[m], 'similar pairs merged': count(similar), 'surface pairs merged': count(surface), 'plate groups (990)': plates, 'vertices permuted %': pct('vertices permuted'),
    'triangles reordered %': pct('triangles reordered'), 'diagonals changed %': pct('diagonals changed'), 'copies accepted': copies, 'outside 1 mm': outside, 'outside, rigid motion': outsideRigid, 'proven different': different, undecided });
}
console.table(rows);
