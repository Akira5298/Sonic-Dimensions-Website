import * as THREE from 'three';

// Procedurally generated noise textures shared by all worlds (created once, never re-uploaded).

let tex2: THREE.DataTexture | null = null;
let tex3: THREE.Data3DTexture | null = null;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 256² RGBA. G(x,y) = R(x+37, y+17) so a single fetch yields two z-slices (fast 3D value noise). */
export function getNoise2D(): THREE.DataTexture {
  if (tex2) return tex2;
  const N = 256;
  const r = rng(1337);
  const R = new Uint8Array(N * N);
  for (let i = 0; i < R.length; i++) R[i] = Math.floor(r() * 256);
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      data[i] = R[y * N + x];
      data[i + 1] = R[((y + 17) & 255) * N + ((x + 37) & 255)];
      data[i + 2] = Math.floor(r() * 256);
      data[i + 3] = Math.floor(r() * 256);
    }
  tex2 = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex2.wrapS = tex2.wrapT = THREE.RepeatWrapping;
  tex2.magFilter = THREE.LinearFilter;
  tex2.minFilter = THREE.LinearFilter;
  tex2.generateMipmaps = false;
  tex2.needsUpdate = true;
  return tex2;
}

/** 64³ tileable: R = smooth value-noise fbm, G = inverted Worley (billowy, for clouds/smoke). */
export function getNoise3D(): THREE.Data3DTexture {
  if (tex3) return tex3;
  const N = 64;
  const r = rng(4242);
  // lattice values for value noise at several frequencies
  const lattice = (f: number) => {
    const a = new Float32Array(f * f * f);
    for (let i = 0; i < a.length; i++) a[i] = r();
    return a;
  };
  const freqs = [4, 8, 16, 32];
  const lats = freqs.map(lattice);
  const sm = (t: number) => t * t * (3 - 2 * t);
  const vn = (lat: Float32Array, f: number, x: number, y: number, z: number) => {
    const X = x * f, Y = y * f, Z = z * f;
    const xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z);
    const xf = sm(X - xi), yf = sm(Y - yi), zf = sm(Z - zi);
    const idx = (a: number, b: number, c: number) => lat[((c % f + f) % f) * f * f + ((b % f + f) % f) * f + ((a % f + f) % f)];
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(
      l(l(idx(xi, yi, zi), idx(xi + 1, yi, zi), xf), l(idx(xi, yi + 1, zi), idx(xi + 1, yi + 1, zi), xf), yf),
      l(l(idx(xi, yi, zi + 1), idx(xi + 1, yi, zi + 1), xf), l(idx(xi, yi + 1, zi + 1), idx(xi + 1, yi + 1, zi + 1), xf), yf),
      zf,
    );
  };
  // worley feature points, 6 cells per axis (tileable)
  const C = 6;
  const pts = new Float32Array(C * C * C * 3);
  for (let i = 0; i < pts.length; i++) pts[i] = r();
  const worley = (x: number, y: number, z: number) => {
    const X = x * C, Y = y * C, Z = z * C;
    const xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z);
    let d = 9;
    for (let c = -1; c <= 1; c++)
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const cx = xi + a, cy = yi + b, cz = zi + c;
          const k = ((((cz % C) + C) % C) * C * C + (((cy % C) + C) % C) * C + (((cx % C) + C) % C)) * 3;
          const dx = cx + pts[k] - X, dy = cy + pts[k + 1] - Y, dz = cz + pts[k + 2] - Z;
          const dd = dx * dx + dy * dy + dz * dz;
          if (dd < d) d = dd;
        }
    return Math.sqrt(d);
  };
  const data = new Uint8Array(N * N * N * 4);
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = x / N, v = y / N, w = z / N;
        let f = 0, a = 0.5, n = 0;
        for (let o = 0; o < freqs.length; o++) {
          f += a * vn(lats[o], freqs[o], u, v, w);
          n += a;
          a *= 0.5;
        }
        f /= n;
        const wv = 1 - Math.min(1, worley(u, v, w) * 1.15);
        const i = ((z * N + y) * N + x) * 4;
        data[i] = Math.round(f * 255);
        data[i + 1] = Math.round(wv * 255);
        data[i + 2] = 0;
        data[i + 3] = 255;
      }
  tex3 = new THREE.Data3DTexture(data, N, N, N);
  tex3.format = THREE.RGBAFormat;
  tex3.wrapS = tex3.wrapT = tex3.wrapR = THREE.RepeatWrapping;
  tex3.magFilter = THREE.LinearFilter;
  tex3.minFilter = THREE.LinearFilter;
  tex3.unpackAlignment = 1;
  tex3.needsUpdate = true;
  return tex3;
}
