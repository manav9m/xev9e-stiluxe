/* Cloth: small-step position based dynamics on a grid, colliding with the car's distance field.
   Frame: x = towards the rear of the car, y = up, z = car's left. Runs in a worker (see app.js) and in node (pre-drape). */
class Cloth {
  constructor(o) {
    this.nx = o.nx; this.nz = o.nz; this.n = o.nx * o.nz;
    this.p = new Float32Array(this.n * 3); this.q = new Float32Array(this.n * 3); this.v = new Float32Array(this.n * 3);
    this.nrm = new Float32Array(this.n * 3);
    this.dx = o.lx / (o.nx - 1); this.dz = o.lz / (o.nz - 1);
    this.sdf = o.sdf; this.sn = o.sn; this.lo = o.lo; this.h = o.h;
    this.thick = 0.034; this.fric = 0.16; this.gravity = -9.8; this.damp = 0.35; this.air = 1.6;
    this.grab = null; this.time = 0;
    this.buildConstraints();
  }
  buildConstraints() {
    const { nx, nz, dx, dz } = this, dg = Math.hypot(dx, dz), A = [], id = (i, k) => i * nz + k;
    const add = (a, b, l, s) => A.push([a, b, l, s]);
    // coloured order keeps neighbours apart, which spreads corrections evenly
    for (let c = 0; c < 2; c++) for (let i = c; i < nx - 1; i += 2) for (let k = 0; k < nz; k++) add(id(i, k), id(i + 1, k), dx, 1);
    for (let c = 0; c < 2; c++) for (let i = 0; i < nx; i++) for (let k = c; k < nz - 1; k += 2) add(id(i, k), id(i, k + 1), dz, 1);
    for (let c = 0; c < 2; c++) for (let i = c; i < nx - 1; i += 2) for (let k = 0; k < nz - 1; k++) { add(id(i, k), id(i + 1, k + 1), dg, .35); add(id(i, k + 1), id(i + 1, k), dg, .35); }
    for (let i = 0; i < nx - 2; i++) for (let k = 0; k < nz; k++) add(id(i, k), id(i + 2, k), 2 * dx, .035);
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz - 2; k++) add(id(i, k), id(i, k + 2), 2 * dz, .035);
    const m = A.length; this.ca = new Int32Array(m); this.cb = new Int32Array(m); this.cl = new Float32Array(m); this.cs = new Float32Array(m);
    for (let i = 0; i < m; i++) { this.ca[i] = A[i][0] * 3; this.cb[i] = A[i][1] * 3; this.cl[i] = A[i][2]; this.cs[i] = A[i][3] * .5; }
  }
  sample(x, y, z) { // car frame of the field: (x, left, up) = (x, z, y)
    const h = this.h, [nx, ny, nz] = this.sn, a = (x - this.lo[0]) / h, b = (z - this.lo[1]) / h, c = (y - this.lo[2]) / h;
    if (a < 0 || b < 0 || c < 0 || a >= nx - 1 || b >= ny - 1 || c >= nz - 1) return 1;
    const i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, s = this.sdf, sy = nz, sx = ny * nz, o = i * sx + j * sy + k;
    const c00 = s[o] * (1 - w) + s[o + 1] * w, c01 = s[o + sy] * (1 - w) + s[o + sy + 1] * w, c10 = s[o + sx] * (1 - w) + s[o + sx + 1] * w, c11 = s[o + sx + sy] * (1 - w) + s[o + sx + sy + 1] * w;
    return ((c00 * (1 - v) + c01 * v) * (1 - u) + (c10 * (1 - v) + c11 * v) * u) * .0025;
  }
  step(dt, sub) {
    const { p, q, v, n, ca, cb, cl, cs } = this, m = ca.length, h = dt / sub, g = this.gravity * h, kd = Math.exp(-this.damp * h), T = this.thick;
    this.computeNormals(); const N = this.nrm, ka = 1 - Math.exp(-this.air * dt);
    for (let i = 0; i < n * 3; i += 3) { const d = (v[i] * N[i] + v[i + 1] * N[i + 1] + v[i + 2] * N[i + 2]) * ka; v[i] -= N[i] * d; v[i + 1] -= N[i + 1] * d; v[i + 2] -= N[i + 2] * d; }
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < n * 3; i += 3) {
        v[i] *= kd; v[i + 1] = (v[i + 1] + g) * kd; v[i + 2] *= kd;
        const sp = v[i] * v[i] + v[i + 1] * v[i + 1] + v[i + 2] * v[i + 2]; if (sp > 196) { const f = 14 / Math.sqrt(sp); v[i] *= f; v[i + 1] *= f; v[i + 2] *= f; }
        q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2]; p[i] += v[i] * h; p[i + 1] += v[i + 1] * h; p[i + 2] += v[i + 2] * h;
      }
      if (this.grab) this.pull(h);
      for (let c = 0; c < m; c++) {
        const a = ca[c], b = cb[c]; let x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2]; const L = Math.sqrt(x * x + y * y + z * z) + 1e-9, l0 = cl[c]; let k = cs[c];
        if (L < l0 && k > .4) k *= .25; // fabric buckles rather than resisting compression
        const f = k * (L - l0) / L; x *= f; y *= f; z *= f; p[a] += x; p[a + 1] += y; p[a + 2] += z; p[b] -= x; p[b + 1] -= y; p[b + 2] -= z;
      }
      const mu = this.fric;
      for (let i = 0; i < n * 3; i += 3) {
        if (p[i + 1] < .008) { const d = .008 - p[i + 1]; p[i + 1] = .008; const f = Math.min(1, .05 + 6 * d); p[i] += (q[i] - p[i]) * f * .5; p[i + 2] += (q[i + 2] - p[i + 2]) * f * .5; }
        const X = p[i], Y = p[i + 1], Z = p[i + 2]; if (Y > 1.85) continue;
        const d = this.sample(X, Y, Z); if (d < T) {
          const e = .03; let gx = this.sample(X + e, Y, Z) - this.sample(X - e, Y, Z), gy = this.sample(X, Y + e, Z) - this.sample(X, Y - e, Z), gz = this.sample(X, Y, Z + e) - this.sample(X, Y, Z - e); const L = Math.hypot(gx, gy, gz) + 1e-6, w = Math.min(T - d, .05); gx /= L; gy /= L; gz /= L;
          p[i] += gx * w; p[i + 1] += gy * w; p[i + 2] += gz * w;
          let tx = p[i] - q[i], ty = p[i + 1] - q[i + 1], tz = p[i + 2] - q[i + 2]; const dn = tx * gx + ty * gy + tz * gz; tx -= dn * gx; ty -= dn * gy; tz -= dn * gz; const tl = Math.hypot(tx, ty, tz) + 1e-9, fr = Math.min(1, mu * w / tl + mu * .05); p[i] -= tx * fr; p[i + 1] -= ty * fr; p[i + 2] -= tz * fr;
        }
      }
      const ih = 1 / h; for (let i = 0; i < n * 3; i++) v[i] = (p[i] - q[i]) * ih;
    }
    this.time += dt;
  }
  setGrab(i, r) { // take a handful of cloth around particle i
    const { p, nx, nz, dx, dz } = this, I = (i / nz) | 0, K = i % nz, ids = [], w = [], off = [], ri = Math.ceil(r / dx), rk = Math.ceil(r / dz);
    for (let a = Math.max(0, I - ri); a <= Math.min(nx - 1, I + ri); a++) for (let b = Math.max(0, K - rk); b <= Math.min(nz - 1, K + rk); b++) {
      const d = Math.hypot((a - I) * dx, (b - K) * dz) / r; if (d > 1) continue; const j = (a * nz + b) * 3; ids.push(j); w.push((1 - d * d)); off.push((p[j] - p[i * 3]) * .55, (p[j + 1] - p[i * 3 + 1]) * .55, (p[j + 2] - p[i * 3 + 2]) * .55);
    }
    this.grab = { ids, w, off, x: p[i * 3], y: p[i * 3 + 1], z: p[i * 3 + 2], tx: p[i * 3], ty: p[i * 3 + 1], tz: p[i * 3 + 2], max: 7 };
  }
  pull(h) {
    const G = this.grab, p = this.p; let x = G.tx - G.x, y = G.ty - G.y, z = G.tz - G.z; const L = Math.hypot(x, y, z), m = G.max * h, f = L > m ? m / L : 1; G.x += x * f; G.y += y * f; G.z += z * f;
    for (let a = 0; a < G.ids.length; a++) { const j = G.ids[a], k = Math.min(1, G.w[a] * 1.2) * .6; p[j] += (G.x + G.off[a * 3] - p[j]) * k; p[j + 1] += (G.y + G.off[a * 3 + 1] - p[j + 1]) * k; p[j + 2] += (G.z + G.off[a * 3 + 2] - p[j + 2]) * k; }
  }
  computeNormals() {
    const { p, nrm, nx, nz } = this;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const a = (Math.max(i - 1, 0) * nz + k) * 3, b = (Math.min(i + 1, nx - 1) * nz + k) * 3, c = (i * nz + Math.max(k - 1, 0)) * 3, d = (i * nz + Math.min(k + 1, nz - 1)) * 3, o = (i * nz + k) * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2];
      let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux; const L = Math.sqrt(x * x + y * y + z * z) + 1e-12; nrm[o] = x / L; nrm[o + 1] = y / L; nrm[o + 2] = z / L;
    }
  }
  auto(dx, dz) { // finish the pull by itself: drag the leading hem away from the car
    const { p, nx, nz } = this, L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; let best = -1e9, bi = 0;
    if (this.grab) { const G = this.grab; this.pullDir = [dx, dz]; this.fric = .03; this.pullV = 1.5; G.max = 14; return; }
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const j = (i * nz + k) * 3, s = (p[j] - 1.55) * dx + p[j + 2] * dz - .9 * Math.abs((p[j] - 1.55) * dz - p[j + 2] * dx); if (s > best) { best = s; bi = i * nz + k; } }
    this.setGrab(bi, 1.1); this.grab.max = 14; this.fric = .03; this.pullDir = [dx, dz]; this.pullV = 1;
  }
  advance(dt) { // move the auto-pull target
    const G = this.grab; if (!this.pullDir || !G) return; this.pullV = Math.min(9, this.pullV + dt * 5.5); G.tx += this.pullDir[0] * this.pullV * dt; G.tz += this.pullDir[1] * this.pullV * dt; G.ty += (1.15 - G.ty) * Math.min(1, dt * 2.2);
  }
  covered() { // share of particles still resting over the car
    const p = this.p; let c = 0, t = 0; for (let i = 0; i < p.length; i += 3) { if (p[i] > -.75 && p[i] < 3.9 && Math.abs(p[i + 2]) < .9 && p[i + 1] > .35) c++; t++; } return c / t;
  }
}
if (typeof module !== 'undefined') module.exports = { Cloth };
