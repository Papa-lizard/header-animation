// A living meadow and winding creek, inspired by the landscape pinned in Paper.
// Static, densely painted foliage is cached; only reeds, flowers and water-light move.
window.ArtEngine.register('meadow-stream', {
  create({ canvas }) {
    const ctx = canvas.getContext('2d');
    const still = document.createElement('canvas');
    const paint = still.getContext('2d');
    const W = 1200, H = 520, TAU = Math.PI * 2;
    let seed = 0, cached = '', reeds = [], glints = [];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function random(n) {
      return () => {
        n = (n + 0x6d2b79f5) | 0;
        let t = Math.imul(n ^ n >>> 15, 1 | n);
        t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    const center = y => 575 + 175 * Math.sin(y / H * 5.5 + 2.5) + 40 * y / H;
    const radius = y => 78 + 44 * y / H + 10 * Math.sin(y / 65);
    const distance = (x, y) => Math.abs(x - center(y)) - radius(y);

    function waterPath(g, extra = 0) {
      g.beginPath();
      for (let y = -15; y <= H + 15; y += 5) {
        const x = center(y) - radius(y) - extra;
        if (y === -15) g.moveTo(x, y); else g.lineTo(x, y);
      }
      for (let y = H + 15; y >= -15; y -= 5) g.lineTo(center(y) + radius(y) + extra, y);
      g.closePath();
    }

    function blade(g, x, y, length, bend, width, color, sag = 0) {
      g.beginPath();
      g.moveTo(x - width * .5, y);
      g.quadraticCurveTo(x + bend * .16, y - length * .58, x + bend, y - length + sag);
      g.quadraticCurveTo(x + bend * .16 + width, y - length * .58 + sag * .4, x + width * .5, y);
      g.closePath();
      g.fillStyle = color;
      g.fill();
    }

    function flower(g, x, y, size, bright, tilt = -.18) {
      // Small, uneven florets rather than a single round yellow dot.
      g.fillStyle = bright ? '#ecc748' : '#caa639';
      g.beginPath();
      g.ellipse(x, y, size * .68, size * 1.2, tilt, 0, TAU);
      g.ellipse(x - size * .43, y + size * .22, size * .33, size * .65, tilt - .3, 0, TAU);
      g.fill();
      g.fillStyle = bright ? '#ffeb83' : '#e3c35c';
      g.beginPath();
      g.ellipse(x - size * .23, y - size * .4, size * .27, size * .52, tilt, 0, TAU);
      g.fill();
    }

    function reedDetail(g, x, y, length, bend, sag, leafSide) {
      // A pale midrib catches light; two narrow side leaves branch from the stalk.
      g.strokeStyle = 'rgba(204,218,122,.48)';
      g.lineWidth = .55;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + bend * .16, y - length * .58, x + bend, y - length + sag);
      g.stroke();
      const mx = x + bend * .28, my = y - length * .49 + sag * .2;
      g.strokeStyle = 'rgba(36,77,29,.63)';
      g.lineWidth = .75;
      g.beginPath();
      g.moveTo(mx, my);
      g.quadraticCurveTo(mx + leafSide * 7, my - 2, mx + leafSide * (10 + length * .11), my - length * .17);
      g.moveTo(x + bend * .13, y - length * .3);
      g.quadraticCurveTo(x + bend * .13 - leafSide * 6, y - length * .35,
        x + bend * .13 - leafSide * (8 + length * .07), y - length * .44);
      g.stroke();
    }

    function build() {
      still.width = W; still.height = H;
      const r = random(81091 + seed * 1579);
      reeds = []; glints = [];

      // A soft, aerial view: green banks, a quiet slate-green river, and shadowed edges.
      const ground = paint.createLinearGradient(0, 0, W, H);
      ground.addColorStop(0, '#657d32');
      ground.addColorStop(.52, '#718b39');
      ground.addColorStop(1, '#4d702e');
      paint.fillStyle = ground;
      paint.fillRect(0, 0, W, H);
      for (let i = 0; i < 2200; i++) {
        const x = r() * W, y = r() * H;
        if (distance(x, y) < 0) continue;
        paint.fillStyle = ['#86994b', '#4b692b', '#9b9e50', '#597733'][i % 4];
        paint.globalAlpha = .12 + r() * .22;
        paint.beginPath(); paint.ellipse(x, y, 4 + r() * 18, 2 + r() * 8, -.3, 0, TAU); paint.fill();
      }
      paint.globalAlpha = 1;

      // Dark submerged ledge, followed by a gently shaded water channel.
      waterPath(paint, 14); paint.fillStyle = '#283e25'; paint.fill();
      waterPath(paint, 5); paint.fillStyle = '#394e38'; paint.fill();
      waterPath(paint);
      const water = paint.createLinearGradient(0, 0, W, H);
      water.addColorStop(0, '#718b7b');
      water.addColorStop(.45, '#506a5c');
      water.addColorStop(1, '#788c7a');
      paint.fillStyle = water; paint.fill();
      paint.save(); waterPath(paint); paint.clip();
      // Mottled reflection: broad translucent sky patches and tiny broken ripples.
      for (let i = 0; i < 700; i++) {
        const y = r() * H, x = center(y) + (r() * 2 - 1) * radius(y);
        paint.fillStyle = r() < .46 ? 'rgba(204,214,178,.09)' : 'rgba(22,51,43,.12)';
        paint.beginPath(); paint.ellipse(x, y, 2 + r() * 23, .6 + r() * 3, 0, 0, TAU); paint.fill();
      }
      for (let i = 0; i < 620; i++) {
        const y = r() * H, x = center(y) + (r() * 2 - 1) * radius(y);
        paint.strokeStyle = r() < .5 ? 'rgba(201,218,191,.23)' : 'rgba(23,54,46,.2)';
        paint.lineWidth = .4 + r();
        paint.beginPath(); paint.moveTo(x, y); paint.lineTo(x + 2 + r() * 18, y + (r() - .5) * 2); paint.stroke();
      }
      paint.restore();

      // Tiny dark soil and upright blades give the banks the cropped, densely planted edge.
      for (let side of [-1, 1]) {
        for (let i = 0; i < 1000; i++) {
          const y = r() * (H + 36) - 18;
          const edge = center(y) + side * radius(y);
          const x = edge + side * (r() * 34 - 4);
          const len = 43 + r() * 43 + y / H * 15;
          const bend = side * (2 + r() * 12);
          const baseY = y + len * .32;
          blade(paint, x, baseY, len, bend, .65 + r() * 1.25,
            ['#243f21', '#355323', '#52732d', '#68843b'][Math.floor(r() * 4)]);
          if (r() < .55) reedDetail(paint, x, baseY, len, bend, 0, side);
        }
      }

      // Thousands of tapered grass leaves. The river stays open and legible.
      const greens = ['#284a23', '#386328', '#537b31', '#789847', '#8ca74f', '#a2ad55', '#496e2d'];
      for (let i = 0; i < 12500; i++) {
        const x = r() * W, y = r() * (H + 32);
        if (distance(x, y) < 4) continue;
        const near = y / H;
        const len = (24 + r() * 35) * (.72 + near * .63);
        const bend = (r() - .5) * (4 + len * .4);
        blade(paint, x, y, len, bend, .5 + r() * 1.05,
          greens[Math.floor(r() * greens.length)]);
        if (i % 5 === 0) reedDetail(paint, x, y, len, bend, 0, r() < .5 ? -1 : 1);
      }
      // Flowers gather into drifts, rather than an even polka-dot scatter.
      for (let i = 0; i < 3100; i++) {
        const x = r() * W, y = r() * H;
        const d = distance(x, y);
        if (d < 8 || r() > (.45 + .22 * Math.sin(x / 88 + y / 100) + .18 * Math.sin(x / 147 - y / 52))) continue;
        const size = (1 + r() * 2.6) * (.62 + y / H * .78);
        flower(paint, x, y - 3 - r() * 6, size, r() > .36);
      }

      // Tall live stems are distributed throughout the meadow, not just at the shoreline.
      for (let i = 0; i < 3200; i++) {
        const x = r() * W, y = r() * (H + 10);
        if (distance(x, y) < 2) continue;
        const near = y / H;
        reeds.push({ x, y, length: (43 + r() * 44) * (.76 + near * .42), bend: (r() - .5) * 12,
          width: .6 + r() * 1.15, phase: r() * TAU, leafSide: r() < .5 ? -1 : 1,
          detail: r() < .56, flower: r() < .38,
          color: greens[Math.floor(r() * greens.length)] });
      }
      for (let i = 0; i < 140; i++) {
        const y = r() * H;
        glints.push({ x: center(y) + (r() * 2 - 1) * (radius(y) - 10), y,
          length: 3 + r() * 17, phase: r() * TAU });
      }
    }

    return {
      setVariation(value) { seed = value; cached = ''; },
      frame(time) {
        if (reducedMotion.matches) time = 0;
        const w = canvas.width, h = canvas.height;
        if (!w || !h) return;
        const key = `${w}:${h}:${seed}`;
        if (key !== cached) { build(); cached = key; }
        ctx.setTransform(w / W, 0, 0, h / H, 0, 0);
        ctx.drawImage(still, 0, 0);
        // Ripples travel across the surface without changing the creek silhouette.
        ctx.save(); waterPath(ctx); ctx.clip();
        for (const glint of glints) {
          const alpha = .08 + .2 * Math.pow(.5 + .5 * Math.sin(time * 1.25 + glint.phase), 3);
          ctx.strokeStyle = `rgba(233,236,205,${alpha})`;
          ctx.lineWidth = .7;
          const drift = Math.sin(time * .65 + glint.phase) * 4;
          ctx.beginPath(); ctx.moveTo(glint.x + drift, glint.y);
          ctx.quadraticCurveTo(glint.x + drift + glint.length / 2, glint.y - 1,
            glint.x + drift + glint.length, glint.y); ctx.stroke();
        }
        ctx.restore();
        // A gust front crosses the field. Nearby stems lean together; their small
        // individual flutter and trailing rebound keep it from looking rigid.
        const front = (time * 145) % (W + 950) - 475;
        for (const reed of reeds) {
          const dx = (reed.x - front) / 235;
          const gust = Math.exp(-dx * dx) * (0.78 + .22 * Math.sin(time * 2.8 - reed.y / 95));
          const wakeX = (reed.x - front + 230) / 340;
          const wake = Math.exp(-wakeX * wakeX);
          const breeze = Math.sin(time * .82 - reed.x / 240 - reed.y / 290) * .19;
          const flutter = Math.sin(time * 2.15 + reed.phase) * .055;
          const bend = reed.bend + reed.length * (breeze + gust * .66
            + wake * Math.sin(time * 2.3 - reed.x / 130) * .16 + flutter);
          const sag = Math.max(0, bend - reed.bend) * .27;
          blade(ctx, reed.x, reed.y, reed.length, bend, reed.width, reed.color, sag);
          if (reed.detail) reedDetail(ctx, reed.x, reed.y, reed.length, bend, sag, reed.leafSide);
          if (reed.flower) flower(ctx, reed.x + bend, reed.y - reed.length + sag,
            2.1 + reed.y / H * 1.5, true, -.18 + bend / reed.length * .65);
        }
      }
    };
  }
});
