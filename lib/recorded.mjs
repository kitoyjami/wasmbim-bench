// Replays the recorded answers of the proposed method. The engine itself is not public; its answers are, so that every copy can be checked.
// File format: { sessions: [{ groups: [...], motions: [...] }] }. groups[k] is the group of part k (-1: degenerate mesh, kept apart).
// motions[k] is null for the first part of a group; otherwise the 12 numbers (columns 0-3, rows 0-2) of the motion of that first part onto part k.
import fs from 'node:fs'; import zlib from 'node:zlib';
export const readAnswers = (url) => { const b = fs.readFileSync(url); return JSON.parse(String(url).endsWith('.gz') ? zlib.gunzipSync(b) : b).sessions; };
export function recordedSession(s) {
  let k = 0;
  return { add() {
    if (k >= s.groups.length) throw new Error('more parts than recorded answers');
    const group = s.groups[k], m = s.motions[k++];
    return { group, T: m ? [m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, m[9], m[10], m[11], 1] : null };
  } };
}
