// Public IFC models. node run_ifc.mjs [method ...]   methods: proposed ivson rigid vonthron liu. Run `node download_models.mjs` first.
import fs from 'node:fs';
import { readIfc } from './lib/ifc.mjs';
import { createSession, METHODS } from './lib/baselines.mjs';
import { recordedSession } from './lib/recorded.mjs';
import { runAndVerify } from './lib/verify.mjs';

const names = { proposed: 'Proposed (recorded)', ...METHODS }, chosen = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(names);
const { files } = JSON.parse(fs.readFileSync(new URL('./models.json', import.meta.url))), total = {};
for (const f of files) {
  const url = new URL(`./models/${f.name}`, import.meta.url); if (!fs.existsSync(url)) throw new Error(`missing models/${f.name}: run node download_models.mjs`);
  const parts = await readIfc(url), row = [];
  for (const m of chosen) {
    const s = m === 'proposed' ? recordedSession(JSON.parse(fs.readFileSync(new URL(`./answers/${f.name}.json`, import.meta.url))).sessions[0]) : createSession(m);
    const { summary: r } = runAndVerify(s, parts), t = (total[m] ??= { method: names[m], parts: 0, groups: 0, copies: 0, outside: 0, undecided: 0, outsideRigid: 0, different: 0, worst_mm: 0 });
    for (const k of ['parts', 'groups', 'copies', 'outside', 'undecided', 'outsideRigid', 'different']) t[k] += r[k]; t.worst_mm = Math.max(t.worst_mm, r.worst_mm);
    row.push(`${m} ${r.groups} groups, ${r.outside} outside`);
  }
  console.log(`${f.name}: ${parts.length} parts | ${row.join(' | ')}`);
}
console.table(Object.values(total));
