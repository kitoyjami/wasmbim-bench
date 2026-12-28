// The 25 larger IFC files of the manuscript (Table 3), one process per file. node run_large.mjs [open|synthetic|<file name>] [method ...]
// Default: every file that is in models/large/, recorded answers of the proposed method. Methods: see lib/baselines.mjs. The baselines can take
// minutes per file, and liu more than 15; reading the largest files needs about 4 GB of free memory.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readIfc } from './lib/ifc.mjs';
import { createSession, METHODS } from './lib/baselines.mjs';
import { readAnswers, recordedSession } from './lib/recorded.mjs';
import { runAndVerify } from './lib/verify.mjs';

const { files } = JSON.parse(fs.readFileSync(new URL('./large_models.json', import.meta.url))), args = process.argv.slice(2);
const at = (n) => new URL(`./models/large/${n}`, import.meta.url), names = { proposed: 'Proposed (recorded)', ...METHODS };
if (args[0] === '--one') {
  const [, name, ...methods] = args, parts = await readIfc(at(name));
  for (const m of methods) {
    const { summary: r } = runAndVerify(m === 'proposed' ? recordedSession(readAnswers(new URL(`./answers/large/${name}.json.gz`, import.meta.url))[0]) : createSession(m), parts);
    console.log(JSON.stringify({ name, method: m, ...r }));
  }
} else {
  const chosen = files.filter((f) => !(args[0] in names) && args[0] ? f.set === args[0] || f.name === args[0] : true).filter((f) => fs.existsSync(at(f.name)));
  const methods = args.filter((a) => a in names), total = {}; if (!methods.length) methods.push('proposed');
  if (!chosen.length) throw new Error('no files in models/large/: run node download_large.mjs');
  for (const f of chosen) {
    const p = spawnSync(process.execPath, ['--max-old-space-size=8192', fileURLToPath(import.meta.url), '--one', f.name, ...methods], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] });
    const rows = p.stdout.split('\n').filter((l) => l.startsWith('{')).map(JSON.parse); if (p.status || rows.length !== methods.length) console.log(`${f.name}: NOT FINISHED`);
    for (const r of rows) {
      console.log(`${f.name}: ${r.method} | ${r.parts} parts, ${r.groups} groups, ${r.copies} copies, ${r.outside} outside 1 mm, ${r.outsideRigid} outside with a rigid motion, ${r.different} proven different, ${r.undecided} undecided, worst ${r.worst_mm.toFixed(3)} mm`);
      const t = (total[`${f.set} ${r.method}`] ??= { set: f.set, method: names[r.method], files: 0, parts: 0, groups: 0, copies: 0, outside: 0, outsideRigid: 0, different: 0, undecided: 0 });
      t.files++; for (const k of ['parts', 'groups', 'copies', 'outside', 'outsideRigid', 'different', 'undecided']) t[k] += r[k];
    }
  }
  console.table(Object.values(total));
}
