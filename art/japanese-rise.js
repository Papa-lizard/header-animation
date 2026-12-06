// An original Canvas 2D study of ink and watercolor on paper.
// Inspired by the supplied reference: red sun, bare tree, charcoal rock, water.
window.JapaneseRiseArt = (() => {
  const layers = [
    ['paper', 'Ivory paper'],
    ['cloudsBack', 'Clouds behind sun'],
    ['sun', 'Red sun'],
    ['cloudsFront', 'Clouds in front of sun'],
    ['water', 'Water reflections'],
    ['rock', 'Charcoal rock'],
    ['tree', 'Bare tree & birds'],
    ['grain', 'Paper grain']
  ];
  const themes = {
    light: { paper: '#f5ecda', blush: '#d4827c', dusk: '#e0a295', sun: '#c93230',
      rock: '#363533', rockLight: '#8f8b82', ink: '#211f20', water: '#555351' },
    dark: { paper: '#1b2737', blush: '#95586c', dusk: '#614b69', sun: '#e65f4f',
      rock: '#424d5c', rockLight: '#a8a5a1', ink: '#d3c8bd', water: '#9a9392' }
  };
  function hash(text) {
    let n = 2166136261;
    for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    return n >>> 0;
  }
  function random(seed) {
    let n = seed || 1;
    return () => { n ^= n << 13; n ^= n >>> 17; n ^= n << 5; return (n >>> 0) / 4294967296; };
  }
  function rgb(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); }
  function blend(a, b, t) {
    const from = rgb(a), to = rgb(b);
    return `#${from.map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
  }
  function rgba(hex, alpha) { return `rgba(${rgb(hex).join(',')},${alpha})`; }
  function ease(a, b, value) {
    const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  function palette(daylight) {
    return Object.fromEntries(Object.keys(themes.light).map(key =>
      [key, blend(themes.dark[key], themes.light[key], daylight)]));
  }
  function placement(w, h) {
    const width = Math.min(w * .94, h * 3.05);
    return { left: (w - width) / 2, width, h };
  }
  function grainTile() {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 192;
    const g = tile.getContext('2d'), img = g.createImageData(192, 192), rng = random(4819);
    for (let i = 0; i < img.data.length; i += 4) {
      const pale = rng() < .42;
      img.data[i] = pale ? 255 : 87;
      img.data[i + 1] = pale ? 248 : 74;
      img.data[i + 2] = pale ? 230 : 67;
      img.data[i + 3] = Math.floor(rng() * rng() * 29);
    }
    g.putImageData(img, 0, 0);
    return tile;
  }
  // Irregular boundaries, not geometric ellipses or perfectly straight edges.
  function raggedOval(g, cx, cy, rx, ry, rng, roughness = .08) {
    g.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = i / 72 * Math.PI * 2;
      const q = 1 + (rng() - .5) * roughness * 2;
      const x = cx + Math.cos(a) * rx * q, y = cy + Math.sin(a) * ry * q;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  }

  function paintPaper(g, w, h, c) {
    g.fillStyle = c.paper;
    g.fillRect(0, 0, w, h);
    // A broad, translucent dusk stain rather than a uniform colored sky.
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, rgba(c.dusk, 0));
    sky.addColorStop(.38, rgba(c.dusk, .19));
    sky.addColorStop(.64, rgba(c.blush, .26));
    sky.addColorStop(1, rgba(c.dusk, 0));
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
  }
  function paintCloudBank(g, w, h, c, seed, front, daylight) {
    const rng = random(hash(`${seed}:clouds:${front ? 'front' : 'back'}`));
    const count = Math.max(front ? 6 : 8, Math.ceil(w / (front ? 300 : 230)));
    const step = w / count;
    const pigment = front ? blend(c.blush, c.rockLight, .38) : c.blush;
    // Draw at x-w, x, x+w so the tile can drift and wrap without a hard seam.
    for (let i = 0; i < count; i++) {
      const x = (i + .4) * step + (rng() - .5) * step;
      const y = h * (front ? .24 + rng() * .25 : .31 + rng() * .23);
      const rx = step * (front ? .38 + rng() * .42 : .5 + rng() * .5);
      const ry = h * (front ? .03 + rng() * .048 : .06 + rng() * .085);
      for (let pass = 0; pass < 3; pass++) {
        const dx = (rng() - .5) * 9, dy = (rng() - .5) * 8;
        const alpha = front ? .075 + rng() * .055 : .052 + rng() * .05;
        for (const wrap of [-w, 0, w]) {
          raggedOval(g, x + wrap + dx, y + dy, rx * (1 + pass * .1),
            ry * (1 + pass * .09), random(hash(`${seed}:${front}:${i}:${pass}`)), .12);
          g.fillStyle = rgba(pigment, alpha); g.fill();
        }
      }
    }
    // A passing, broken veil crosses part of the sun in the foreground.
    if (front) {
      const { left, width } = placement(w, h);
      const sx = left + width * .75, sy = h * (.27 + (1 - daylight) * .31);
      for (let i = 0; i < 3; i++) {
        const x = sx + (i - 1) * h * .14, y = sy + (i - 1) * h * .035;
        for (const wrap of [-w, 0, w]) {
          raggedOval(g, x + wrap, y, h * (.18 + i * .04), h * .035,
            random(hash(`${seed}:veil:${i}`)), .16);
          g.fillStyle = rgba(c.dusk, .08); g.fill();
        }
      }
    }
    for (let i = 0; i < Math.ceil(w / (front ? 6 : 3)); i++) {
      const x = rng() * w, y = h * (front ? .22 + rng() * .34 : .23 + rng() * .4);
      const alpha = rng() * (front ? .06 : .09), size = .5 + rng() * 5;
      g.fillStyle = rgba(pigment, alpha);
      for (const wrap of [-w, 0, w]) g.fillRect(x + wrap, y, size, .5 + rng() * 2);
    }
  }
  function paintSun(g, w, h, c, daylight, seed) {
    const { left, width } = placement(w, h), rng = random(hash(`${seed}:sun`));
    const x = left + width * .75, y = h * (.27 + (1 - daylight) * .31);
    const r = h * .19;
    const halo = g.createRadialGradient(x, y, r * .4, x, y, r * 2.15);
    halo.addColorStop(0, rgba(c.sun, .13)); halo.addColorStop(1, rgba(c.sun, 0));
    g.fillStyle = halo; g.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
    raggedOval(g, x, y, r, r, rng, .035);
    g.save(); g.clip();
    g.fillStyle = rgba(c.sun, .63); g.fillRect(x - r, y - r, r * 2, r * 2);
    // Water gathers into overlapping dark and light patches inside the disk.
    for (let i = 0; i < 100; i++) {
      const px = x + (rng() - .5) * r * 2.2, py = y + (rng() - .5) * r * 2.2;
      raggedOval(g, px, py, r * (.04 + rng() * .23), r * (.03 + rng() * .14), rng, .16);
      g.fillStyle = rgba(i % 5 === 0 ? c.paper : c.sun, .025 + rng() * .12);
      g.fill();
    }
    // Lift a few pale horizontal streaks through the pigment.
    for (let i = 0; i < 16; i++) {
      const py = y - r + rng() * r * 2;
      g.strokeStyle = rgba(c.paper, .06 + rng() * .18);
      g.lineWidth = .5 + rng() * h * .012;
      g.beginPath(); g.moveTo(x - r * rng(), py);
      g.lineTo(x + r * rng(), py + (rng() - .5) * 3); g.stroke();
    }
    g.restore();
  }
  function paintWater(g, w, h, c, seed) {
    const { left, width } = placement(w, h), rng = random(hash(`${seed}:water`));
    const sunX = left + width * .75;
    // Thin hazy pools sit under the sharper dry-brush reflections.
    g.save(); g.filter = `blur(${Math.max(3, h * .018)}px)`;
    for (let i = 0; i < Math.ceil(w / 160); i++) {
      const x = rng() * w, y = h * (.72 + rng() * .2);
      raggedOval(g, x, y, w * (.035 + rng() * .07), h * (.006 + rng() * .017), rng, .2);
      g.fillStyle = rgba(c.water, .018 + rng() * .035); g.fill();
    }
    g.restore();
    // Reflections continue all the way to the sides, but grow sparse near the edges.
    const count = Math.max(145, Math.ceil(w / 6));
    for (let i = 0; i < count; i++) {
      const warm = i < count * .24;
      const y = h * (warm ? .61 + rng() * .2 : .69 + rng() * .25);
      const x = warm ? sunX + (rng() - .5) * Math.min(w * .4, h * 2.8) : rng() * w;
      const length = (warm ? 7 : 10) + rng() * h * (warm ? .34 : .48);
      const edge = .35 + .65 * Math.sin(Math.PI * Math.max(0, Math.min(1, x / w)));
      g.strokeStyle = rgba(warm ? c.sun : c.water,
        edge * ((warm ? .06 : .025) + rng() * (warm ? .21 : .17)));
      g.lineWidth = .4 + rng() * (warm ? 1.7 : 3.2);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + length * (.42 + rng() * .28), y + (rng() - .5) * 2);
      if (rng() > .28) g.moveTo(x + length * .82, y + (rng() - .5) * 2);
      g.lineTo(x + length, y + (rng() - .5) * 3);
      g.stroke();
    }
  }
  function roughPolygon(g, points, rng, jitter) {
    g.beginPath();
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        const x = a[0] + (b[0] - a[0]) * t + (rng() - .5) * jitter;
        const y = a[1] + (b[1] - a[1]) * t + (rng() - .5) * jitter;
        if (i === 0 && j === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
    }
    g.closePath();
  }
  function paintRock(g, w, h, c, seed) {
    const { left, width } = placement(w, h), rng = random(hash(`${seed}:rock`));
    const point = (x, y) => [left + width * x, h * y];
    // The higher back ridge sits behind the dark foreground slab.
    const back = [point(.44,.55),point(.57,.44),point(.67,.46),point(.77,.57),
      point(.89,.54),point(.96,.61),point(.96,.76),point(.64,.76)];
    roughPolygon(g, back, rng, h * .012);
    g.fillStyle = rgba(c.rock, .45); g.fill();
    const front = [point(.23,.59),point(.3,.54),point(.46,.51),point(.59,.5),
      point(.7,.56),point(.8,.57),point(.94,.63),point(.99,.74),
      point(.97,.82),point(.86,.85),point(.65,.83),point(.38,.81),point(.23,.73)];
    roughPolygon(g, front, rng, h * .014);
    g.save(); g.clip();
    const rock = g.createLinearGradient(0, h * .46, 0, h * .85);
    rock.addColorStop(0, rgba(c.rock, .9));
    rock.addColorStop(.67, rgba(c.rock, .95));
    rock.addColorStop(1, rgba(c.rockLight, .45));
    g.fillStyle = rock; g.fillRect(left, h * .4, width, h * .52);
    // Broad broken strokes lay the ink down in the direction of the reveal.
    g.lineCap = 'round';
    for (let i = 0; i < 85; i++) {
      const x = left + width * (.2 + rng() * .65), y = h * (.52 + rng() * .3);
      const length = width * (.025 + rng() * .18);
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + length * .5, y + (rng() - .5) * h * .016,
        x + length, y + (rng() - .5) * h * .02);
      g.strokeStyle = rgba(i % 4 === 0 ? c.rockLight : c.rock, .035 + rng() * .13);
      g.lineWidth = h * (.002 + rng() * .015);
      g.stroke();
    }
    // Granulating translucent patches give the rock ink-wash variation.
    for (let i = 0; i < 190; i++) {
      const x = left + width * (.2 + rng() * .8), y = h * (.5 + rng() * .35);
      raggedOval(g, x, y, 4 + rng() * h * .11, 2 + rng() * h * .05, rng, .2);
      g.fillStyle = rgba(i % 3 ? c.rockLight : c.rock, .015 + rng() * .09);
      g.fill();
    }
    g.restore();
    // Water softens the lower boundary; the silhouette is not a hard vector cut.
    g.save(); g.filter = `blur(${Math.max(4, h * .025)}px)`;
    roughPolygon(g, front, random(hash(`${seed}:edge`)), h * .012);
    g.fillStyle = rgba(c.rockLight, .17); g.fill(); g.restore();
    for (let i = 0; i < 420; i++) {
      const x = left + width * (.25 + rng() * .73), y = h * (.78 + rng() * .12);
      g.fillStyle = rgba(c.rockLight, rng() * .09);
      g.fillRect(x, y, .5 + rng() * 3, .5 + rng() * 2);
    }
  }
  function paintTree(g, w, h, c, seed, growth = 1, birdOpacity = 1) {
    const { left, width } = placement(w, h), rng = random(hash(`${seed}:tree`));
    const x = left + width * .37, baseY = h * .56;
    g.strokeStyle = c.ink; g.lineCap = 'round'; g.lineJoin = 'round';
    function branch(x0, y0, angle, length, weight, depth) {
      const bend = (rng() - .5) * .3;
      const x1 = x0 + Math.cos(angle) * length, y1 = y0 + Math.sin(angle) * length;
      const cx = (x0 + x1) / 2 + bend * length, cy = (y0 + y1) / 2;
      const level = 6 - depth;
      const amount = ease(level / 7, (level + 1) / 7, growth);
      if (amount > 0) {
        // Subdivide the quadratic so a branch actually extends from its base.
        const partialCx = x0 + (cx - x0) * amount;
        const partialCy = y0 + (cy - y0) * amount;
        const endX = (1 - amount) ** 2 * x0 + 2 * (1 - amount) * amount * cx + amount ** 2 * x1;
        const endY = (1 - amount) ** 2 * y0 + 2 * (1 - amount) * amount * cy + amount ** 2 * y1;
        g.globalAlpha = depth < 2 ? .64 : .86;
        g.lineWidth = Math.max(.45, weight);
        g.beginPath(); g.moveTo(x0, y0);
        g.quadraticCurveTo(partialCx, partialCy, endX, endY);
        g.stroke();
      }
      if (depth <= 0) return;
      branch(x1, y1, angle - (.32 + rng() * .35), length * (.65 + rng() * .09), weight * .68, depth - 1);
      branch(x1, y1, angle + (.27 + rng() * .38), length * (.61 + rng() * .13), weight * .65, depth - 1);
      if (depth > 3 && rng() > .5) branch(x1, y1, angle + (rng() - .5) * .5,
        length * .62, weight * .55, depth - 2);
    }
    branch(x, baseY, -Math.PI / 2, h * .13, h * .012, 6);
    g.globalAlpha = 1;
    // A few birds cross the sun; others carry the sky out to both edges.
    const sunX = left + width * .75;
    const count = Math.max(6, Math.ceil(w / 125));
    for (let i = 0; i < count; i++) {
      const aroundSun = i < 4;
      const bx = aroundSun ? sunX + (rng() - .5) * h * .48
        : (i - 4 + .25 + rng() * .5) / Math.max(1, count - 4) * w;
      const by = h * (.12 + rng() * .3);
      const size = h * (.004 + rng() * .008);
      g.strokeStyle = rgba(c.ink, .42 + rng() * .4);
      g.globalAlpha = birdOpacity;
      g.lineWidth = Math.max(.5, h * .0018);
      g.beginPath(); g.moveTo(bx - size, by - size * .5);
      g.quadraticCurveTo(bx - size * .2, by + size * .4, bx, by);
      g.quadraticCurveTo(bx + size * .35, by + size * .25, bx + size, by - size * .65);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  function mount(element, viewer = document.getElementById('layer-grid')) {
    const canvas = document.createElement('canvas'); element.appendChild(canvas);
    const main = canvas.getContext('2d');
    const buffers = Object.fromEntries(layers.map(([name]) => {
      const c = document.createElement('canvas'); return [name, { canvas: c, ctx: c.getContext('2d') }];
    }));
    const tile = grainTile();
    const previews = viewer ? layers.map(([name, label]) => {
      const figure = document.createElement('figure'); figure.className = 'layer-card';
      const viewport = document.createElement('div'); viewport.className = 'layer-viewport';
      const preview = document.createElement('canvas'); preview.setAttribute('aria-hidden', 'true');
      const caption = document.createElement('figcaption'); caption.textContent = label;
      viewport.appendChild(preview); figure.append(viewport, caption); viewer.appendChild(figure);
      return { name, canvas: preview };
    }) : [];
    let scene = 'quiet', variation = 0;
    let daylight = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
    let sunDaylight = daylight;
    let animation = 0, ambientFrame = 0, lastAmbient = 0;
    let revealProgress = 1, revealStart = performance.now();
    let size = null, currentColor = null;
    const rockReveal = document.createElement('canvas');
    const rockRevealCtx = rockReveal.getContext('2d');
    let rockVersion = 0, revealedVersion = -1, revealedAt = -1;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

    function revealedRock() {
      if (revealedVersion === rockVersion && revealedAt === revealProgress) return rockReveal;
      const { w, h } = size, source = buffers.rock.canvas;
      if (rockReveal.width !== source.width) rockReveal.width = source.width;
      if (rockReveal.height !== source.height) rockReveal.height = source.height;
      const g = rockRevealCtx;
      g.setTransform(source.width / w, 0, 0, source.height / h, 0, 0);
      g.clearRect(0, 0, w, h);
      g.drawImage(source, 0, 0, w, h);
      const { left, width } = placement(w, h);
      const reach = left + width * (.14 + .9 * ease(0, .66, revealProgress));
      const brush = h * .12;
      const mask = g.createLinearGradient(reach - brush, 0, reach + brush * .3, 0);
      mask.addColorStop(0, 'rgba(0,0,0,1)');
      mask.addColorStop(.55, 'rgba(0,0,0,.92)');
      mask.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = mask;
      g.fillRect(0, 0, w, h);
      // Small lifted streaks leave an uneven dry-brush edge, not a vertical cut.
      g.globalCompositeOperation = 'destination-out';
      const rng = random(hash(`${scene}:${variation}:bristle`));
      for (let i = 0; i < 50; i++) {
        const x = reach - rng() * brush * .8, y = h * (.48 + rng() * .4);
        g.strokeStyle = `rgba(0,0,0,${.12 + rng() * .35})`;
        g.lineWidth = .4 + rng() * 2.5;
        g.beginPath(); g.moveTo(x, y);
        g.lineTo(x + brush * (.08 + rng() * .45), y + (rng() - .5) * 2);
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      revealedVersion = rockVersion;
      revealedAt = revealProgress;
      return rockReveal;
    }

    function compose(now = performance.now() / 1000) {
      if (!size) return;
      const { w, h } = size, pw = canvas.width, ph = canvas.height;
      main.setTransform(pw / w, 0, 0, ph / h, 0, 0);
      main.clearRect(0, 0, w, h);
      function drifting(name, speed) {
        const source = buffers[name].canvas;
        const shift = reducedMotion.matches ? 0 : ((now * speed) % w + w) % w;
        const sx = shift * source.width / w;
        if (shift < .01) { main.drawImage(source, 0, 0, w, h); return; }
        main.drawImage(source, sx, 0, source.width - sx, source.height, 0, 0, w - shift, h);
        main.drawImage(source, 0, 0, sx, source.height, w - shift, 0, shift, h);
      }
      main.drawImage(buffers.paper.canvas, 0, 0, w, h);
      drifting('cloudsBack', 8);
      main.drawImage(buffers.sun.canvas, 0, 0, w, h);
      drifting('cloudsFront', -12);
      main.drawImage(buffers.water.canvas, 0, 0, w, h);
      main.drawImage(revealProgress < 1 ? revealedRock() : buffers.rock.canvas, 0, 0, w, h);
      main.drawImage(buffers.tree.canvas, 0, 0, w, h);
      main.drawImage(buffers.grain.canvas, 0, 0, w, h);
      const fade = main.createLinearGradient(0, h * .9, 0, h);
      fade.addColorStop(0, rgba(currentColor.paper, 0));
      fade.addColorStop(1, currentColor.paper);
      main.fillStyle = fade; main.fillRect(0, h * .9, w, h * .1);
    }

    function revealAt(now) {
      return reducedMotion.matches ? 1 : Math.min(1, Math.max(0, (now - revealStart) / 3000));
    }
    function updateTree() {
      if (!size) return;
      const { w, h } = size, part = buffers.tree;
      part.ctx.setTransform(part.canvas.width / w, 0, 0, part.canvas.height / h, 0, 0);
      part.ctx.clearRect(0, 0, w, h);
      paintTree(part.ctx, w, h, currentColor, `${scene}:${variation}`,
        ease(.17, .95, revealProgress), ease(.68, 1, revealProgress));
    }
    function updateSun() {
      if (!size) return;
      const { w, h } = size, part = buffers.sun;
      part.ctx.setTransform(part.canvas.width / w, 0, 0, part.canvas.height / h, 0, 0);
      part.ctx.clearRect(0, 0, w, h);
      paintSun(part.ctx, w, h, currentColor, sunDaylight, `${scene}:${variation}`);
    }
    function ambientTick(now) {
      if (!animation && !document.hidden && !reducedMotion.matches &&
          now - lastAmbient >= (revealProgress < 1 ? 33 : 80)) {
        if (revealProgress < 1) {
          revealProgress = revealAt(now);
          updateTree();
        }
        compose(now / 1000);
        lastAmbient = now;
      }
      ambientFrame = requestAnimationFrame(ambientTick);
    }

    function draw(updatePreviews = true) {
      const { width: w, height: h } = element.getBoundingClientRect();
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const pw = Math.min(3600, Math.round(w * dpr)), ph = Math.round(h * pw / w);
      for (const part of [{ canvas, ctx: main }, ...Object.values(buffers)]) {
        if (part.canvas.width !== pw) part.canvas.width = pw;
        if (part.canvas.height !== ph) part.canvas.height = ph;
        part.ctx.setTransform(pw / w, 0, 0, ph / h, 0, 0);
        part.ctx.clearRect(0, 0, w, h);
      }
      const c = palette(daylight), seed = `${scene}:${variation}`;
      size = { w, h };
      currentColor = c;
      paintPaper(buffers.paper.ctx, w, h, c);
      paintCloudBank(buffers.cloudsBack.ctx, w, h, c, seed, false, daylight);
      paintCloudBank(buffers.cloudsFront.ctx, w, h, c, seed, true, daylight);
      updateSun();
      paintWater(buffers.water.ctx, w, h, c, seed);
      paintRock(buffers.rock.ctx, w, h, c, seed);
      rockVersion++;
      updateTree();
      const grain = buffers.grain.ctx;
      grain.fillStyle = grain.createPattern(tile, 'repeat');
      grain.globalAlpha = .65; grain.fillRect(0, 0, w, h); grain.globalAlpha = 1;
      compose();
      if (updatePreviews) drawPreviews();
    }
    function drawPreviews() {
      if (!size) return;
      const { w, h } = size, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const c = currentColor, seed = `${scene}:${variation}`;
      const thumbWidth = Math.min(1200, w), thumbHeight = thumbWidth * h / w;
      const scale = Math.min(dpr, 1600 / thumbWidth);
      for (const item of previews) {
        const preview = item.canvas;
        const tw = Math.round(thumbWidth * scale), th = Math.round(thumbHeight * scale);
        if (preview.width !== tw) preview.width = tw;
        if (preview.height !== th) preview.height = th;
        const g = preview.getContext('2d');
        g.setTransform(tw / w, 0, 0, th / h, 0, 0);
        g.clearRect(0, 0, w, h);
        if (item.name === 'tree' && revealProgress < 1) {
          paintTree(g, w, h, c, seed, 1, 1);
        } else if (item.name === 'sun' && sunDaylight !== daylight) {
          paintSun(g, w, h, c, daylight, seed);
        } else {
          g.drawImage(buffers[item.name].canvas, 0, 0, w, h);
        }
      }
    }
    function themeChanged() {
      cancelAnimationFrame(animation);
      const start = sunDaylight;
      const end = document.documentElement.dataset.theme === 'dark' ? 0 : 1;
      const paletteChanged = daylight !== end;
      daylight = end;
      if (reducedMotion.matches) {
        sunDaylight = end;
        if (paletteChanged) draw(true);
        else { updateSun(); compose(); drawPreviews(); }
        animation = 0;
        return;
      }
      // Expensive static washes are repainted only when the theme changes.
      if (paletteChanged) draw(false);
      if (Math.abs(start - end) < .001) {
        sunDaylight = end;
        updateSun(); compose(); drawPreviews();
        animation = 0;
        return;
      }
      const began = performance.now();
      let lastPaint = 0;
      function step(now) {
        const t = Math.min(1, (now - began) / 1400);
        if (t >= 1 || now - lastPaint >= 33) {
          sunDaylight = start + (end - start) * t * t * (3 - 2 * t);
          revealProgress = revealAt(now);
          updateSun(); updateTree(); compose(now / 1000);
          lastPaint = now;
        }
        if (t < 1) animation = requestAnimationFrame(step);
        else { animation = 0; drawPreviews(); }
      }
      animation = requestAnimationFrame(step);
    }
    const resize = new ResizeObserver(() => draw(!animation)); resize.observe(element);
    const theme = new MutationObserver(themeChanged);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const target = document.documentElement.dataset.theme === 'dark' ? 0 : 1;
    daylight = target; sunDaylight = target; draw(); // finished inspector previews
    revealProgress = reducedMotion.matches ? 1 : 0;
    revealStart = performance.now();
    sunDaylight = reducedMotion.matches ? target : 1 - target;
    updateSun(); updateTree(); compose();
    themeChanged();
    ambientFrame = requestAnimationFrame(ambientTick);
    return {
      setScene(name, seed) {
        scene = name; variation = seed;
        revealProgress = 1;
        draw(true); // inspector stays a finished still
        if (!reducedMotion.matches) {
          revealProgress = 0; revealStart = performance.now();
          updateTree(); compose();
        }
      },
      destroy() {
        cancelAnimationFrame(animation);
        cancelAnimationFrame(ambientFrame);
        resize.disconnect(); theme.disconnect(); canvas.remove(); viewer?.replaceChildren();
      }
    };
  }
  return { mount };
})();
