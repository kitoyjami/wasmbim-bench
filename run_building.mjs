// Construction elements of the two buildings of the paper (Figure 4). node run_building.mjs [method ...]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createSession, METHODS } from './lib/baselines.mjs';
import { recordedSession } from './lib/recorded.mjs';
import { runAndVerify } from './lib/verify.mjs';

const names = { proposed: 'Proposed (recorded)', ...METHODS }, chosen = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(names);
const read = (s, T) => { const b = Uint8Array.from(Buffer.from(s, 'base64')); return new T(b.buffer); };
for (const [title, s] of [['Apartment building', ''], ['House with shop', '_2']]) {
  const parts = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(`./building/parts${s}.json.gz`, import.meta.url)))).parts.map((p) => ({ type: p.type, v: read(p.v, Float32Array), i: read(p.i, Int32Array) }));
  const rec = JSON.parse(fs.readFileSync(new URL(`./answers/building${s}.json`, import.meta.url))).sessions[0];
  console.log(title);
  console.table(chosen.map((m) => {
    const { summary: r } = runAndVerify(m === 'proposed' ? recordedSession(rec) : createSession(m), parts);
    return { method: names[m], parts: r.parts, groups: r.groups, copies: r.copies, 'outside 1 mm': r.outside, 'outside, rigid motion': r.outsideRigid, 'proven different': r.different, undecided: r.undecided };
  }));
}
