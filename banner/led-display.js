// Pure 384x128 LED banner registered with ArtEngine.
// Renders a 3D folded-caustic stippled particle sphere inspired by "Black and white circle"
// on the Paper canvas — pure white LEDs on pitch black, using the shared LedGrid base.
window.ArtEngine.register('led-display', {
  create({ canvas }) {
    const grid = window.LedGrid.create(canvas, { cols: 384, rows: 128 });
    const TAU = Math.PI * 2;
    const SHELL_COUNT = 5200;
    const FOLD_COUNT = 11500;
    const PARTICLE_COUNT = SHELL_COUNT + FOLD_COUNT;

    let variation = 0;
    let sphere = null;

    function random(seed) {
      let n = (seed + 1) | 0;
      return () => {
        n = (n + 0x6d2b79f5) | 0;
        let t = Math.imul(n ^ (n >>> 15), 1 | n);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function buildSphere(seedIndex) {
      const rng = random(4219 + seedIndex * 7919);
      const sx = new Float32Array(PARTICLE_COUNT);
      const sy = new Float32Array(PARTICLE_COUNT);
      const sz = new Float32Array(PARTICLE_COUNT);
      const grain = new Float32Array(PARTICLE_COUNT);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const z = rng() * 2 - 1;
        const a = rng() * TAU;
        const r = Math.sqrt(Math.max(0, 1 - z * z));
        sx[i] = r * Math.cos(a);
        sy[i] = r * Math.sin(a);
        sz[i] = z;
        grain[i] = 0.55 + rng() * 0.75;
      }

      return {
        sx, sy, sz, grain,
        f1: 1.65 + rng() * 0.45,
        f2: 1.55 + rng() * 0.45,
        f3: 1.75 + rng() * 0.45,
        p1: rng() * TAU,
        p2: rng() * TAU,
        p3: rng() * TAU,
        p4: rng() * TAU,
        tiltX: (rng() - 0.5) * 0.65,
        amp1: 0.62 + rng() * 0.14,
        amp2: 0.34 + rng() * 0.10
      };
    }

    function updateParticleBall(sp, time) {
      const { cols, rows, lum } = grid;
      lum.fill(0);

      const cx = cols * 0.5;
      const cy = rows * 0.5;
      const radius = rows * 0.44;

      const t = time * 0.28;
      const { sx, sy, sz, grain, f1, f2, f3, p1, p2, p3, p4, amp1, amp2 } = sp;

      const rotY = time * 0.14;
      const rotX = sp.tiltX + Math.sin(time * 0.09) * 0.22;
      const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX), sinX = Math.sin(rotX);

      const t1 = t * 0.92 + p1;
      const t2 = -t * 0.76 + p2;
      const t3 = t * 0.60 + p3;
      const t4 = -t * 0.52 + p4;

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        let x = sx[i];
        let y = sy[i];
        let z = sz[i];
        const isShell = i < SHELL_COUNT;

        if (isShell) {
          const dx = Math.sin(y * 2.1 + t1) * 0.14;
          const dy = Math.sin(z * 2.1 + t2) * 0.14;
          const dz = Math.sin(x * 2.1 + t3) * 0.14;
          x += dx; y += dy; z += dz;
          const invLen = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
          x *= invLen; y *= invLen; z *= invLen;
        } else {
          const dx1 = Math.sin(y * f1 + z * 0.95 + t1) + 0.42 * Math.sin(z * f2 - x * 0.8 + t2);
          const dy1 = Math.sin(z * f2 + x * 0.90 + t2) + 0.42 * Math.sin(x * f3 - y * 0.75 + t3);
          const dz1 = Math.sin(x * f3 + y * 0.85 + t3) + 0.42 * Math.sin(y * f1 - z * 0.8 + t4);
          const dot1 = x * dx1 + y * dy1 + z * dz1;
          x += (dx1 - x * dot1) * amp1;
          y += (dy1 - y * dot1) * amp1;
          z += (dz1 - z * dot1) * amp1;
          let invLen = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
          x *= invLen; y *= invLen; z *= invLen;

          const dx2 = Math.cos(y * (f2 * 1.25) - z * 1.15 + t4);
          const dy2 = Math.sin(z * (f3 * 1.20) + x * 1.10 + t1);
          const dz2 = Math.cos(x * (f1 * 1.18) - y * 1.20 + t2);
          const dot2 = x * dx2 + y * dy2 + z * dz2;
          x += (dx2 - x * dot2) * amp2;
          y += (dy2 - y * dot2) * amp2;
          z += (dz2 - z * dot2) * amp2;
          invLen = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
          x *= invLen; y *= invLen; z *= invLen;
        }

        const rx = x * cosY + z * sinY;
        const rz1 = -x * sinY + z * cosY;
        const ry = y * cosX - rz1 * sinX;
        const rz = y * sinX + rz1 * cosX;

        const ix = Math.round(cx + rx * radius);
        const iy = Math.round(cy + ry * radius);
        if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;

        const edge = 1 - Math.abs(rz);
        if (isShell) {
          const shellWeight = 0.08 + Math.pow(edge, 2.8) * 1.55;
          lum[iy * cols + ix] += grain[i] * shellWeight;
        } else {
          const depthWeight = rz >= 0 ? 1.0 : 0.36;
          const rimBoost = 0.72 + edge * 0.62;
          lum[iy * cols + ix] += grain[i] * depthWeight * rimBoost;
        }
      }
    }

    return {
      setVariation(value) {
        variation = value;
        sphere = buildSphere(variation);
      },
      frame(seconds) {
        const w = canvas.width;
        const h = canvas.height;
        if (!w || !h) return;

        grid.syncSize(w, h);
        if (!sphere) sphere = buildSphere(variation);

        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const time = still ? 3.2 : seconds;

        updateParticleBall(sphere, time);
        grid.renderMonochrome(0.27, 1.38);
      }
    };
  }
});
