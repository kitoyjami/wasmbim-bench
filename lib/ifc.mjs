// Reads the meshes of an IFC file with web-ifc. Each entry is one mesh of one element, in metres and in project position,
// relative to a local origin and rounded to float32: { v, i, type }. Elements without geometry are left out.
// web-ifc throws on a few elements of some files: they are found one by one and skipped, and the rest is read in one clean pass.
import fs from 'node:fs';
import { IfcAPI, IFCPRODUCT } from 'web-ifc';

let api = null;
const NOT_DRAWN = /^Ifc(Space|OpeningElement|OpeningStandardCase)$/i;
export async function readIfc(file) {
  try { return await read(file, null); } catch (e) { if (!(e instanceof WebAssembly.Exception)) throw e; }
  const data = new Uint8Array(fs.readFileSync(file)), open = async () => { api = new IfcAPI(); await api.Init(); api.SetLogLevel?.(6); return api.OpenModel(data, { COORDINATE_TO_ORIGIN: true }); };
  let id = await open(); const list = api.GetLineIDsWithType(id, IFCPRODUCT, true), ids = [], bad = new Set();
  for (let k = 0; k < list.size(); k++) if (!NOT_DRAWN.test(api.GetNameFromTypeCode(api.GetLineType(id, list.get(k))))) ids.push(list.get(k));
  for (const e of ids) try { api.StreamMeshes(id, [e], () => {}); } catch (x) { if (!(x instanceof WebAssembly.Exception)) throw x; bad.add(e); id = await open(); }
  api = null; console.error(`${bad.size} elements skipped: web-ifc cannot read them`); return read(file, ids.filter((e) => !bad.has(e)));
}
async function read(file, ids) {
  if (!api) { api = new IfcAPI(); await api.Init(); api.SetLogLevel?.(6); }
  const id = api.OpenModel(new Uint8Array(fs.readFileSync(file)), { COORDINATE_TO_ORIGIN: true }), geo = new Map(), items = [];
  const each = (element) => {
    const list = element.geometries;
    for (let k = 0; k < list.size(); k++) {
      const p = list.get(k);
      if (!geo.has(p.geometryExpressID)) {
        const g = api.GetGeometry(id, p.geometryExpressID), a = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize());
        const i = Int32Array.from(api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize())), n = a.length / 6, pos = new Float32Array(3 * n);
        for (let q = 0; q < n; q++) for (let c = 0; c < 3; c++) pos[3 * q + c] = a[6 * q + c];
        g.delete?.(); geo.set(p.geometryExpressID, { pos, i });
      }
      let type = ''; try { type = api.GetNameFromTypeCode(api.GetLineType(id, element.expressID)); } catch { /* no type */ }
      items.push({ g: geo.get(p.geometryExpressID), M: Array.from(p.flatTransformation), type });
    }
  };
  if (ids) api.StreamMeshes(id, ids, each); else api.StreamAllMeshes(id, each);
  api.CloseModel(id);
  const o = [12, 13, 14].map((c) => items.reduce((s, x) => s + x.M[c], 0) / Math.max(items.length, 1));
  return items.filter((x) => x.g.pos.length && x.g.i.length).map(({ g, M, type }) => {
    const v = new Float32Array(g.pos.length);
    for (let k = 0; k < v.length; k += 3) for (let r = 0; r < 3; r++) v[k + r] = M[r] * g.pos[k] + M[4 + r] * g.pos[k + 1] + M[8 + r] * g.pos[k + 2] + (M[12 + r] - o[r]);
    return { v, i: g.i, type };
  });
}
