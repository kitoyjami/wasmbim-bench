// Seeded random numbers, rigid motions and small mesh helpers.

// mulberry32: reproducible pseudo-random generator.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Uniform random rotation (Shoemake quaternion) as a row-major 3x3 matrix.
export function randomRotation(r) {
  const u1 = r(), u2 = r(), u3 = r(), a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  const x = a * Math.sin(2 * Math.PI * u2), y = a * Math.cos(2 * Math.PI * u2);
  const z = b * Math.sin(2 * Math.PI * u3), w = b * Math.cos(2 * Math.PI * u3);
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ];
}

// Moves a mesh in double precision and rounds to float32, as exported files do.
export function place(m, R, t) {
  const out = new Float32Array(m.v.length);
  for (let k = 0; k < m.v.length; k += 3) {
    const x = m.v[k], y = m.v[k + 1], z = m.v[k + 2];
    for (let i = 0; i < 3; i++) out[k + i] = R[3 * i] * x + R[3 * i + 1] * y + R[3 * i + 2] * z + t[i];
  }
  return out;
}
