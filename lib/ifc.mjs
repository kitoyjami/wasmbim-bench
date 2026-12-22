// Reads the meshes of an IFC file with web-ifc. Each entry is one mesh of one element, in metres and in project position,
// relative to a local origin and rounded to float32: { v, i, type }.
import fs from 'node:fs';
import { IfcAPI } from 'web-ifc';

let api = null;
export async function readIfc(file) {
  if (!api) { api = new IfcAPI(); await api.Init(); api.SetLogLevel?.(6); }
  const id = api.OpenModel(new Uint8Array(fs.readFileSync(file)), { COORDINATE_TO_ORIGIN: true }), geo = new Map(), items = [];
  api.StreamAllMeshes(id, (element) => {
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
  });
  api.CloseModel(id);
  const o = [12, 13, 14].map((c) => items.reduce((s, x) => s + x.M[c], 0) / Math.max(items.length, 1));
  return items.filter((x) => x.g.pos.length && x.g.i.length).map(({ g, M, type }) => {
    const v = new Float32Array(g.pos.length);
    for (let k = 0; k < v.length; k += 3) for (let r = 0; r < 3; r++) v[k + r] = M[r] * g.pos[k] + M[4 + r] * g.pos[k + 1] + M[8 + r] * g.pos[k + 2] + (M[12 + r] - o[r]);
    return { v, i: g.i, type };
  });
}
