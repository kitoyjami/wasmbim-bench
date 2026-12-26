// Gets the 25 larger IFC files into models/large/ and checks each one against its SHA-256. About 3.1 GB on disk.
//   node download_large.mjs                 the 17 open files, from IFC-Bench (Hugging Face, fixed revision). Check the licence of each project there.
//   node download_large.mjs <folder|url>    the eight synthetic models (<name>.ifc.gz) from a local folder or from the address where they were published
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
const { open, files } = JSON.parse(fs.readFileSync(new URL('./large_models.json', import.meta.url))), from = process.argv[2], dir = new URL('./models/large/', import.meta.url);
const sha = async (f) => { const h = createHash('sha256'); await pipeline(fs.createReadStream(f), h); return h.digest('hex'); };
fs.mkdirSync(dir, { recursive: true }); let n = 0;
for (const f of files.filter((x) => x.set === (from ? 'synthetic' : 'open'))) {
  const to = new URL(f.name, dir), part = new URL(`${f.name}.part`, dir); if (fs.existsSync(to) && await sha(to) === f.sha256) { n++; continue; }
  const steps = [];
  if (from && !/^https?:/.test(from)) steps.push(fs.createReadStream(`${from}/${f.name}.gz`));
  else {
    const r = await fetch(from ? `${from.replace(/\/$/, '')}/${f.name}.gz` : `${open.source}/resolve/${open.revision}/${f.path}`); if (!r.ok) throw new Error(`${f.name}: HTTP ${r.status}`);
    steps.push(Readable.fromWeb(r.body));
  }
  if (from) steps.push(zlib.createGunzip());
  await pipeline(...steps, fs.createWriteStream(part)); if (await sha(part) !== f.sha256) { fs.unlinkSync(part); throw new Error(`${f.name}: unexpected content`); }
  fs.renameSync(part, to); n++; console.log(f.name);
}
console.log(`${n} files ready in models/large/`);
