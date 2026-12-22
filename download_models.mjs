// Downloads the 20 public IFC models from buildingSMART (fixed commit) and checks each file against its git blob hash.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const { repository, commit, files } = JSON.parse(fs.readFileSync(new URL('./models.json', import.meta.url)));
const blob = (b) => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
fs.mkdirSync(new URL('./models/', import.meta.url), { recursive: true });
await Promise.all(files.map(async (f) => {
  const to = new URL(`./models/${f.name}`, import.meta.url); if (fs.existsSync(to) && blob(fs.readFileSync(to)) === f.git_blob_sha1) return;
  const r = await fetch(`https://raw.githubusercontent.com/${repository}/${commit}/${f.path.split('/').map(encodeURIComponent).join('/')}`); if (!r.ok) throw new Error(`${f.path}: HTTP ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()); if (blob(b) !== f.git_blob_sha1) throw new Error(`${f.path}: unexpected content`);
  fs.writeFileSync(to, b);
}));
console.log(`${files.length} models ready in models/`);
