// A painterly, two-impact water study inspired by the image on the Paper canvas.
// The brushwork is cached, then gently advected by a moving water field.
window.ArtEngine.register('water-ripples', {
  create({ canvas }) {
    const ctx = canvas.getContext('2d');
    const painting = document.createElement('canvas');
    const brush = painting.getContext('2d');
    let size = '', variation = 0, colors = null;
    let sourcePixels, warpedPixels, flow, lastFrame = -Infinity;
    const TAU = Math.PI * 2;
    const RIPPLE_SPEED = .55; // 1 = original tempo; lower values slow the whole water field.
    const light = ['#06132e', '#092c66', '#104fa0', '#1682bd', '#9ec8dc', '#f1f0e9'];
    const dark = ['#02091b', '#061d46', '#0b397d', '#15629c', '#629bbc', '#c5dbe2'];

    function random(seed) {
      let n = seed + 1;
      return () => {
        n = (n + 0x6d2b79f5) | 0;
        let t = Math.imul(n ^ (n >>> 15), 1 | n);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function impacts(w, h) {
      return [
        { x: w * .31, y: h * .69, reach: h * 1.28, phase: 0 },
        { x: w * .74, y: h * .32, reach: h * .65, phase: .42 }
      ];
    }
    function rgba(hex, alpha) {
      return `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
    }
    // Slightly uneven hand-painted arcs, rather than mechanically perfect circles.
    function arc(context, cx, cy, radius, from, to, wobble) {
      const steps = Math.max(4, Math.ceil((to - from) * radius / 5));
      context.beginPath();
      for (let i = 0; i <= steps; i++) {
        const angle = from + (to - from) * i / steps;
        const r = radius + wobble * (Math.sin(angle * 7 + radius * .07) + .5 * Math.sin(angle * 17 - radius * .13));
        const x = cx + Math.cos(angle) * r, y = cy + Math.sin(angle) * r;
        if (i === 0) context.moveTo(x, y); else context.lineTo(x, y);
      }
      context.stroke();
    }
    function paint(w, h, palette) {
      painting.width = w;
      painting.height = h;
      const rng = random(4057 + variation * 7919);
      const gradient = brush.createLinearGradient(0, 0, w, h * .45);
      gradient.addColorStop(0, palette[0]);
      gradient.addColorStop(.24, palette[1]);
      gradient.addColorStop(.5, palette[2]);
      gradient.addColorStop(.76, palette[4]);
      gradient.addColorStop(1, palette[5]);
      brush.fillStyle = gradient;
      brush.fillRect(0, 0, w, h);

      const drops = impacts(w, h);
      // Small raised strokes follow the tangents of the two circular currents.
      // Their slightly offset shadow/highlight gives the surface an impasto edge.
      const count = Math.min(11500, Math.round(w * h / 38));
      for (let i = 0; i < count; i++) {
        const x = rng() * w, y = rng() * h;
        const a = drops[0], b = drops[1];
        const da = Math.hypot(x - a.x, y - a.y);
        const db = Math.hypot(x - b.x, y - b.y);
        const focus = da / a.reach < db / b.reach ? a : b;
        const angle = Math.atan2(y - focus.y, x - focus.x) + Math.PI / 2 + (rng() - .5) * .5;
        const length = 3 + rng() * 15, weight = .7 + rng() * 3.2;
        const shade = Math.max(0, Math.min(1, x / w + (y / h - .5) * .17));
        const index = Math.max(0, Math.min(5, Math.floor(shade * 5 + (rng() - .5) * 3)));
        brush.lineCap = 'round';
        brush.lineWidth = weight + 1;
        brush.strokeStyle = rgba(palette[Math.max(0, index - 1)], .25 + rng() * .28);
        brush.beginPath();
        brush.moveTo(x + 1, y + 1.5);
        brush.lineTo(x + Math.cos(angle) * length + 1, y + Math.sin(angle) * length + 1.5);
        brush.stroke();
        brush.lineWidth = weight;
        brush.strokeStyle = rgba(palette[Math.min(5, index + (rng() < .22 ? 1 : 0))], .45 + rng() * .55);
        brush.beginPath();
        brush.moveTo(x, y);
        brush.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
        brush.stroke();
      }
      // Each annulus has its own pigment and brush marks. They become part of
      // the underpainting before the whole surface is displaced by the water.
      const rings = [];
      drops.forEach((drop, d) => {
        const count = d === 0 ? 17 : 10;
        for (let j = 0; j < count; j++) {
          const radius = 13 + (j + .35) * (drop.reach / count);
          const extent = Math.ceil(radius + 15);
          const layer = document.createElement('canvas');
          layer.width = layer.height = extent * 2;
          const ink = layer.getContext('2d');
          ink.translate(extent, extent);
          ink.lineCap = 'round';

          // A narrow belt of short, tangent-oriented strokes turns with the ridge.
          const marks = Math.round(radius * 1.9);
          for (let k = 0; k < marks; k++) {
            const angle = rng() * TAU;
            const r = radius + (rng() - .5) * 17;
            const x = Math.cos(angle) * r, y = Math.sin(angle) * r;
            const length = 2 + rng() * 11;
            const shade = Math.max(0, Math.min(5,
              Math.floor((drop.x + x) / w * 5 + (rng() - .5) * 2)));
            ink.lineWidth = .7 + rng() * 2.8;
            ink.strokeStyle = rgba(palette[shade], .25 + rng() * .5);
            ink.beginPath();
            ink.moveTo(x, y);
            ink.lineTo(x - Math.sin(angle) * length, y + Math.cos(angle) * length);
            ink.stroke();
          }
          const pieces = Math.max(14, Math.floor(radius / 6));
          for (let k = 0; k < pieces; k++) {
            if (rng() < .15) continue;
            const start = k * TAU / pieces + (rng() - .5) * .06;
            const end = (k + .65 + rng() * .35) * TAU / pieces;
            ink.lineWidth = 2 + rng() * 5;
            ink.strokeStyle = rgba(palette[rng() < .43 ? 5 : 2 + Math.floor(rng() * 3)], .2 + rng() * .46);
            arc(ink, 0, 0, radius, start, end, 1.6);
            if (rng() < .58) {
              ink.lineWidth = .7 + rng() * 1.3;
              ink.strokeStyle = rgba(palette[5], .2 + rng() * .4);
              arc(ink, 0, -1.8, radius - 1.5, start, end, 1.6);
            }
          }
          rings.push({ layer, extent, x: drop.x, y: drop.y });
        }
      });
      for (const ring of rings) {
        brush.drawImage(ring.layer, ring.x - ring.extent, ring.y - ring.extent);
      }
      sourcePixels = brush.getImageData(0, 0, w, h).data;
      warpedPixels = ctx.createImageData(w, h);
      flow = buildFlow(w, h, drops);
      lastFrame = -Infinity;
    }
    // Precompute the radial field once per size. The soft seam keeps the two
    // impacts from making a sharp Voronoi boundary where their currents meet.
    function buildFlow(w, h, drops) {
      const count = w * h;
      const ux = new Float32Array(count), uy = new Float32Array(count);
      const phase = new Float32Array(count), swirl = new Float32Array(count);
      const fade = new Float32Array(count);
      for (let y = 0, p = 0; y < h; y++) {
        for (let x = 0; x < w; x++, p++) {
          const da = Math.hypot(x - drops[0].x, y - drops[0].y);
          const db = Math.hypot(x - drops[1].x, y - drops[1].y);
          const a = da / drops[0].reach, b = db / drops[1].reach;
          const nearest = a < b ? 0 : 1;
          const drop = drops[nearest], r = Math.max(1, nearest ? db : da);
          const angle = Math.atan2(y - drop.y, x - drop.x);
          ux[p] = (x - drop.x) / r;
          uy[p] = (y - drop.y) / r;
          // Uneven wave edges stay coherent as they travel across the pigment.
          phase[p] = r * .12 + .7 * Math.sin(angle * 5) + .22 * Math.sin(angle * 11);
          // Neighboring bands shear in opposite directions, without rigid rotation.
          swirl[p] = Math.sin(r * .13 + nearest * .8);
          const seam = Math.min(1, .3 + Math.abs(a - b) * 4);
          fade[p] = seam * Math.min(1, r / 22) * Math.max(0, Math.min(1, (1.45 - Math.min(a, b)) * 2));
        }
      }
      return { ux, uy, phase, swirl, fade };
    }
    function movePigment(w, h, seconds) {
      const out = warpedPixels.data;
      for (let y = 0, p = 0; y < h; y++) {
        for (let x = 0; x < w; x++, p++) {
          const f = flow.fade[p];
          const wave = flow.phase[p] - seconds * 2.1;
          const radial = Math.cos(wave) * 3.2 * f;
          const tangent = flow.swirl[p] * Math.sin(seconds * .9) * 4.2 * f;
          const sx = Math.max(0, Math.min(w - 1, Math.round(x - flow.ux[p] * radial + flow.uy[p] * tangent)));
          const sy = Math.max(0, Math.min(h - 1, Math.round(y - flow.uy[p] * radial - flow.ux[p] * tangent)));
          const from = (sy * w + sx) * 4, to = p * 4;
          // A little pigment gathers at the dark trough and lifts at the crest.
          // This is a colour shift in the existing strokes, not an added ring.
          const bloom = Math.cos(wave) * f * 5;
          out[to] = sourcePixels[from] + bloom;
          out[to + 1] = sourcePixels[from + 1] + bloom;
          out[to + 2] = sourcePixels[from + 2] + bloom;
          out[to + 3] = 255;
        }
      }
      ctx.putImageData(warpedPixels, 0, 0);
    }
    // A crest is one moving, irregular waterline. The dark trough, diluted
    // blue pigment and scattered white glints share a contour, but not a width.
    function wavePoint(drop, radius, angle, seconds, seed, offset = 0) {
      const drift = seconds * .38;
      const wobble = (1 + Math.sqrt(radius) * .17) * (
        .65 * Math.sin(angle * 3 + drift + seed) +
        .28 * Math.sin(angle * 8 - drift * 1.4 + seed * 2.3) +
        .13 * Math.sin(angle * 17 + drift * 2 + seed * .7)
      );
      const r = radius + offset + wobble;
      return [drop.x + Math.cos(angle) * r, drop.y + Math.sin(angle) * r];
    }
    function waveStroke(drop, radius, from, to, seconds, seed, offset, width, color) {
      ctx.beginPath();
      const steps = Math.max(4, Math.ceil((to - from) * radius / 3));
      for (let j = 0; j <= steps; j++) {
        const angle = from + (to - from) * j / steps;
        const [x, y] = wavePoint(drop, radius, angle, seconds, seed, offset);
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    function movingRings(w, h, seconds) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      impacts(w, h).forEach((drop, index) => {
        for (let i = 0; i < 3; i++) {
          const progress = (seconds * .13 + i / 3 + drop.phase) % 1;
          // The front slows as it spreads; each successive wave is weaker.
          const radius = 6 + Math.pow(progress, .83) * drop.reach;
          const strength = Math.pow(Math.sin(Math.PI * progress), .7) * (index ? .85 : 1);
          if (strength < .025) continue;
          const seed = i * 2.7 + index * 5.3;
          const pieces = Math.max(12, Math.min(30, Math.round(radius / 10)));
          for (let part = 0; part < pieces; part++) {
            const middle = (part + .5) * TAU / pieces;
            // Coherent gaps travel around the wave, rather than a fixed dash pattern.
            const current = Math.sin(middle * 5 - seconds * .45 + seed) +
              .45 * Math.sin(middle * 11 + seconds * .7 + seed * 2);
            if (current < -.85) continue;
            const start = (part + .05) * TAU / pieces;
            const end = (part + .92) * TAU / pieces;
            const wet = strength * (.7 + .3 * Math.max(0, current));
            // A translucent wash rolls ahead of a dark trough and bright crest.
            waveStroke(drop, radius, start, end, seconds, seed, -7, 14,
              rgba(colors[3], wet * .27));
            waveStroke(drop, radius, start, end, seconds, seed, 3, 5.5,
              rgba(colors[1], wet * .68));
            waveStroke(drop, radius, start, end, seconds, seed, -2, 3,
              rgba(colors[4], wet * .78));
            // Short flecks of reflected light collect in changing parts of the crest.
            if (current > .15) {
              const glintStart = start + (end - start) * .23;
              const glintEnd = start + (end - start) * (.46 + .25 * Math.min(1, current));
              waveStroke(drop, radius, glintStart, glintEnd, seconds, seed, -2.2, 1.6,
                rgba(colors[5], wet * .85));
            }
          }
        }
        // The small drop rises and falls; its contact point flashes with each pulse.
        const pulse = .5 + .5 * Math.cos(TAU * (seconds * .13 + drop.phase));
        const hover = 3 * Math.sin(seconds * 1.7 + index * 2);
        ctx.fillStyle = rgba(colors[5], .65 + pulse * .3);
        ctx.beginPath();
        ctx.ellipse(drop.x, drop.y - 7 + hover, 1.5, 4 + pulse * 2, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = rgba(colors[5], .3 + pulse * .65);
        ctx.beginPath();
        ctx.ellipse(drop.x, drop.y, 2 + pulse * 2, 1 + pulse, 0, 0, TAU);
        ctx.fill();
      });
    }
    return {
      setVariation(value) { variation = value; size = ''; },
      frame(seconds) {
        const w = canvas.width, h = canvas.height;
        if (!w || !h) return;
        const darkMode = document.documentElement.dataset.theme === 'dark';
        const key = `${w}:${h}:${darkMode}:${variation}`;
        if (key !== size) {
          colors = darkMode ? dark : light;
          paint(w, h, colors);
          size = key;
        }
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const time = still ? 2 : seconds * RIPPLE_SPEED;
        // Throttle using real elapsed seconds, not the slowed artwork clock.
        // Resize, variation and theme still paint on the next frame.
        if (seconds - lastFrame < 1 / 30 && lastFrame <= seconds) return;
        lastFrame = seconds;
        movePigment(w, h, time);
        movingRings(w, h, time);
      }
    };
  }
});
