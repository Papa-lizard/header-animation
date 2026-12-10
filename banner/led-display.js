// Pure 384x128 RGB LED grid banner registered with ArtEngine (49,152 LEDs).
// Renders a 3D folded-caustic stippled particle sphere inspired by "Black and white circle"
// on the Paper canvas — pure white LEDs on pitch black, no bloom or cabinet effects.
window.ArtEngine.register('led-display', {
  create({ canvas }) {
    const ctx = canvas.getContext('2d');
    const offGrid = document.createElement('canvas');
    const offGridCtx = offGrid.getContext('2d');
    const rawCanvas = document.createElement('canvas');
    const rawCtx = rawCanvas.getContext('2d');
    const litCanvas = document.createElement('canvas');
    const litCtx = litCanvas.getContext('2d');
    const diodeMask = document.createElement('canvas');
    const diodeMaskCtx = diodeMask.getContext('2d');

    const TAU = Math.PI * 2;
    const COLS = 384;        // Fixed 384x128 LED resolution (49,152 pixels).
    const ROWS = 128;
    const SHELL_COUNT = 5200;
    const FOLD_COUNT = 11500;
    const PARTICLE_COUNT = SHELL_COUNT + FOLD_COUNT;

    rawCanvas.width = COLS;
    rawCanvas.height = ROWS;

    let cacheKey = '';
    let variation = 0;
    let matrix = null;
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

    // Generate uniform random points on the unit sphere + variation-specific fold parameters.
    function buildSphere(seedIndex) {
      const rng = random(4219 + seedIndex * 7919);
      const sx = new Float32Array(PARTICLE_COUNT);
      const sy = new Float32Array(PARTICLE_COUNT);
      const sz = new Float32Array(PARTICLE_COUNT);
      const grain = new Float32Array(PARTICLE_COUNT);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        // Uniform area sampling on the 3D unit sphere.
        const z = rng() * 2 - 1;
        const a = rng() * TAU;
        const r = Math.sqrt(Math.max(0, 1 - z * z));
        sx[i] = r * Math.cos(a);
        sy[i] = r * Math.sin(a);
        sz[i] = z;
        // Per-particle sparkle weight for delicate stipple texture.
        grain[i] = 0.55 + rng() * 0.75;
      }

      return {
        sx, sy, sz, grain,
        // Balanced harmonic fold frequencies & phases for sweeping S-curve caustics across the full orb.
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

    // Build the fixed 384x128 circular LED dot grid and matching aperture mask.
    function buildGrid(w, h) {
      const pitch = Math.min(w / COLS, h / ROWS);
      const gridW = Math.max(COLS, Math.round(COLS * pitch));
      const gridH = Math.max(ROWS, Math.round(ROWS * pitch));
      const stepX = gridW / COLS;
      const stepY = gridH / ROWS;
      const offsetX = Math.round((w - gridW) * 0.5);
      const offsetY = Math.round((h - gridH) * 0.5);
      const ledRadius = Math.max(0.5, Math.min(stepX, stepY) * 0.38);

      offGrid.width = w;
      offGrid.height = h;
      litCanvas.width = gridW;
      litCanvas.height = gridH;
      diodeMask.width = gridW;
      diodeMask.height = gridH;

      // Pure pitch-black ground + subtle dark unlit LED dots.
      offGridCtx.fillStyle = '#000000';
      offGridCtx.fillRect(0, 0, w, h);

      offGridCtx.fillStyle = '#0c0d10';
      diodeMaskCtx.clearRect(0, 0, gridW, gridH);
      diodeMaskCtx.fillStyle = '#ffffff';

      for (let r = 0; r < ROWS; r++) {
        const ly = (r + 0.5) * stepY;
        const cy = offsetY + ly;

        offGridCtx.beginPath();
        diodeMaskCtx.beginPath();
        for (let c = 0; c < COLS; c++) {
          const lx = (c + 0.5) * stepX;
          const cx = offsetX + lx;
          offGridCtx.moveTo(cx + ledRadius, cy);
          offGridCtx.arc(cx, cy, ledRadius, 0, TAU);
          diodeMaskCtx.moveTo(lx + ledRadius, ly);
          diodeMaskCtx.arc(lx, ly, ledRadius, 0, TAU);
        }
        offGridCtx.fill();
        diodeMaskCtx.fill();
      }

      return {
        cols: COLS,
        rows: ROWS,
        gridW,
        gridH,
        offsetX,
        offsetY,
        lum: new Float32Array(COLS * ROWS),
        rawImage: rawCtx.createImageData(COLS, ROWS)
      };
    }

    // Fold the unit sphere smoothly onto itself (S^2 -> S^2) so particle density naturally
    // forms razor-bright caustic curves, silky stippled gradients, velvety black voids,
    // and a crisp luminous circular rim.
    function updateParticleBall(m, sp, time) {
      const { cols, rows, lum } = m;
      lum.fill(0);

      const cx = cols * 0.5;
      const cy = rows * 0.5;
      const radius = rows * 0.44; // ~56 LEDs radius, filling the banner height with clean margin.

      const t = time * 0.28;
      const { sx, sy, sz, grain, f1, f2, f3, p1, p2, p3, p4, amp1, amp2 } = sp;

      // Slow 3D orbital rotation of the folded sphere.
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
          // Outer spherical shell: gentle tangential shimmer preserves the complete 360-degree stippled rim.
          const dx = Math.sin(y * 2.1 + t1) * 0.14;
          const dy = Math.sin(z * 2.1 + t2) * 0.14;
          const dz = Math.sin(x * 2.1 + t3) * 0.14;
          x += dx; y += dy; z += dz;
          const invLen = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
          x *= invLen; y *= invLen; z *= invLen;
        } else {
          // Inner folded caustic sheets: smooth tangential 3D curl-like folds carve bright ribbons & black voids.
          const dx1 = Math.sin(y * f1 + z * 0.95 + t1) + 0.42 * Math.sin(z * f2 - x * 0.8 + t2);
          const dy1 = Math.sin(z * f2 + x * 0.90 + t2) + 0.42 * Math.sin(x * f3 - y * 0.75 + t3);
          const dz1 = Math.sin(x * f3 + y * 0.85 + t3) + 0.42 * Math.sin(y * f1 - z * 0.8 + t4);
          // Project displacement tangentially onto the sphere so particles wrap evenly without collapsing to one side.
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

        // Rotate in 3D space.
        const rx = x * cosY + z * sinY;
        const rz1 = -x * sinY + z * cosY;
        const ry = y * cosX - rz1 * sinX;
        const rz = y * sinX + rz1 * cosX;

        const ix = Math.round(cx + rx * radius);
        const iy = Math.round(cy + ry * radius);
        if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;

        // Grazing Fresnel rim concentration gives the delicate bright ring + crisp dark interior contrast.
        const edge = 1 - Math.abs(rz);
        if (isShell) {
          // Shell particles stay whisper-faint across the face and glow sharply along the circular rim.
          const shellWeight = 0.08 + Math.pow(edge, 2.8) * 1.55;
          lum[iy * cols + ix] += grain[i] * shellWeight;
        } else {
          const depthWeight = rz >= 0 ? 1.0 : 0.36;
          const rimBoost = 0.72 + edge * 0.62;
          lum[iy * cols + ix] += grain[i] * depthWeight * rimBoost;
        }
      }
    }

    function renderMatrix(m) {
      const { cols, rows, gridW, gridH, offsetX, offsetY, lum, rawImage } = m;
      const rgba = rawImage.data;
      const count = cols * rows;

      // High-contrast monochrome stipple tone curve: deep velvety black voids, crisp gleaming ridges & rim.
      for (let p = 0, di = 0; p < count; p++, di += 4) {
        const d = lum[p];
        if (d <= 0.05) {
          rgba[di] = 0;
          rgba[di + 1] = 0;
          rgba[di + 2] = 0;
          rgba[di + 3] = 0;
          continue;
        }
        const t = 1 - Math.exp(-d * 0.27);
        const v = Math.min(255, Math.round(Math.pow(t, 1.38) * 255));
        if (v < 8) {
          rgba[di] = 0;
          rgba[di + 1] = 0;
          rgba[di + 2] = 0;
          rgba[di + 3] = 0;
          continue;
        }
        rgba[di] = v;
        rgba[di + 1] = v;
        rgba[di + 2] = v;
        rgba[di + 3] = 255;
      }
      rawCtx.putImageData(rawImage, 0, 0);

      litCtx.globalCompositeOperation = 'source-over';
      litCtx.clearRect(0, 0, gridW, gridH);
      litCtx.imageSmoothingEnabled = false;
      litCtx.drawImage(rawCanvas, 0, 0, gridW, gridH);
      litCtx.globalCompositeOperation = 'destination-in';
      litCtx.drawImage(diodeMask, 0, 0);

      ctx.drawImage(offGrid, 0, 0);
      ctx.drawImage(litCanvas, offsetX, offsetY);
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

        const key = `${w}:${h}`;
        if (key !== cacheKey) {
          matrix = buildGrid(w, h);
          cacheKey = key;
        }
        if (!sphere) sphere = buildSphere(variation);

        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const time = still ? 3.2 : seconds;

        updateParticleBall(matrix, sphere, time);
        renderMatrix(matrix);
      }
    };
  }
});
