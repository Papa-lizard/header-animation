// An original topographic-line header inspired by the supplied contour reference.
// The field itself evolves over time; contours are extracted from it on each frame.
window.ContourFlowArt = (() => {
  const layers = [
    ['background', 'Charcoal field'],
    ['fine', 'Fine contour lines'],
    ['accent', 'Bright contour lines']
  ];
  function palette() {
    const dark = document.documentElement.dataset.theme === 'dark';
    return {
      background: getComputedStyle(document.body).backgroundColor,
      fine: dark ? 'rgba(100,190,207,.55)' : 'rgba(24,111,144,.58)',
      accent: dark ? 'rgba(107,218,240,.95)' : 'rgba(4,119,164,.92)'
    };
  }
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0]];

  function random(seed) {
    let state = seed >>> 0;
    return () => {
      state += 0x6d2b79f5;
      let value = state;
      value = Math.imul(value ^ value >>> 15, value | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }
  function freshSeed() {
    if (window.crypto?.getRandomValues) return window.crypto.getRandomValues(new Uint32Array(1))[0];
    return Math.floor(Math.random() * 4294967296);
  }
  function profile(seed) {
    const rng = random(seed), jitter = amount => (rng() - .5) * amount;
    const hill = (x, y, rx, ry, weight) => [
      x + jitter(.22), y + jitter(.24), rx + jitter(.08), ry + jitter(.16),
      weight, rng() * Math.PI * 2, .28 + rng() * .22
    ];
    return {
      phase: rng() * Math.PI * 2,
      hills: [
        hill(.13, .29, .3, .64, 1.05),
        hill(.58, .86, .38, .82, 1.35),
        hill(1.05, .13, .31, .62, 1.05),
        hill(-.14, 1.35, .37, .82, .58)
      ]
    };
  }
  function animatedField(shape, time) {
    // Each mound has its own phase and speed; saddles and rings change shape,
    // rather than all contours receiving the same translation.
    return {
      phase: shape.phase, time,
      hills: shape.hills.map(([x, y, rx, ry, weight, phase, speed], i) => [
        x + .055 * (Math.sin(time * speed + phase) - Math.sin(phase)),
        y + .09 * (Math.cos(time * (speed + .09) + phase) - Math.cos(phase)),
        rx * (1 + .09 * (Math.sin(time * .39 + phase + i) - Math.sin(phase + i))),
        ry * (1 + .065 * (Math.cos(time * .33 + phase) - Math.cos(phase))),
        weight
      ])
    };
  }
  function field(x, y, w, h, state) {
    const u = x / w, v = y / h, t = state.time, phase = state.phase;
    const a = u + .047 * Math.sin(v * 5.3 + phase + t * .39) +
      .022 * Math.sin(u * 13 + v * 3 - t * .3);
    const b = v + .063 * Math.sin(u * 7.1 - phase * .4 - t * .32) +
      .026 * Math.sin(v * 12 - u * 2 + t * .26);
    let value = .19 * Math.sin(2 * Math.PI * (a * .83 + b * .27) + t * .17) +
      .13 * Math.cos(2 * Math.PI * (b * .72 - a * .34) - t * .14);
    for (const [cx, cy, rx, ry, weight] of state.hills) {
      const dx = (a - cx) / rx, dy = (b - cy) / ry;
      value += weight * Math.exp(-1.7 * (dx * dx + dy * dy));
    }
    return value;
  }
  function sample(size, shape, time) {
    const { w, h, padX, padY, sw, sh } = size, step = 9;
    const cols = Math.ceil(sw / step), rows = Math.ceil(sh / step);
    const values = new Float32Array((cols + 1) * (rows + 1));
    const state = animatedField(shape, time);
    let min = Infinity, max = -Infinity;
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        const value = field(x * step - padX, y * step - padY, w, h, state);
        values[y * (cols + 1) + x] = value;
        min = Math.min(min, value); max = Math.max(max, value);
      }
    }
    return { values, cols, rows, step, min, max };
  }
  function paintContours(fine, accent, grid, levels, sw, sh, colors) {
    fine.clearRect(0, 0, sw, sh);
    accent.clearRect(0, 0, sw, sh);
    const { values, cols, rows, step } = grid;
    const spacing = levels[1] - levels[0];
    const finePath = new Path2D(), accentPath = new Path2D();
    // Visit each cell once; most cells intersect no contour or only one.
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const offset = row * (cols + 1) + col;
        const v0 = values[offset], v1 = values[offset + 1];
        const v2 = values[offset + cols + 2], v3 = values[offset + cols + 1];
        const low = Math.min(v0, v1, v2, v3), high = Math.max(v0, v1, v2, v3);
        const first = Math.max(0, Math.ceil((low - levels[0]) / spacing));
        const last = Math.min(levels.length - 1, Math.floor((high - levels[0]) / spacing));
        if (first > last) continue;
        const corner = [v0, v1, v2, v3];
        for (let index = first; index <= last; index++) {
          const level = levels[index], path = index % 4 === 1 ? accentPath : finePath;
          const cuts = [];
          for (let edge = 0; edge < 4; edge++) {
            const [a, b] = edges[edge];
            if ((corner[a] < level) === (corner[b] < level)) continue;
            const t = (level - corner[a]) / (corner[b] - corner[a]);
            if (edge === 0) cuts.push([col * step + step * t, row * step]);
            else if (edge === 1) cuts.push([(col + 1) * step, row * step + step * t]);
            else if (edge === 2) cuts.push([col * step + step * (1 - t), (row + 1) * step]);
            else cuts.push([col * step, row * step + step * (1 - t)]);
          }
          for (let i = 0; i + 1 < cuts.length; i += 2) {
            path.moveTo(cuts[i][0], cuts[i][1]);
            path.lineTo(cuts[i + 1][0], cuts[i + 1][1]);
          }
        }
      }
    }
    fine.strokeStyle = colors.fine;
    fine.lineWidth = 1.05; fine.lineCap = 'round'; fine.lineJoin = 'round';
    fine.stroke(finePath);
    accent.strokeStyle = colors.accent;
    accent.lineWidth = 2.25; accent.lineCap = 'round'; accent.lineJoin = 'round';
    accent.stroke(accentPath);
  }

  function mount(element, viewer = document.getElementById('layer-grid')) {
    const canvas = document.createElement('canvas'); element.appendChild(canvas);
    const main = canvas.getContext('2d');
    const buffers = Object.fromEntries(layers.map(([name]) => {
      const c = document.createElement('canvas');
      return [name, { canvas: c, ctx: c.getContext('2d') }];
    }));
    const previews = viewer ? layers.map(([name, label]) => {
      const figure = document.createElement('figure'); figure.className = 'layer-card';
      const viewport = document.createElement('div'); viewport.className = 'layer-viewport';
      const thumb = document.createElement('canvas'); thumb.setAttribute('aria-hidden', 'true');
      const caption = document.createElement('figcaption'); caption.textContent = label;
      viewport.appendChild(thumb); figure.append(viewport, caption); viewer.appendChild(figure);
      return { name, canvas: thumb };
    }) : [];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, lastPaint = 0, variation = 0, size = null, disposed = false;
    let seed = freshSeed(), shape = profile(seed), levels = [], startedAt = performance.now();
    let colors = palette();
    let pausedAt = 0;

    function paintMain() {
      const { w, h, padX, padY, sw, sh } = size;
      main.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      main.clearRect(0, 0, w, h);
      main.drawImage(buffers.background.canvas, 0, 0, w, h);
      main.drawImage(buffers.fine.canvas, -padX, -padY, sw, sh);
      main.drawImage(buffers.accent.canvas, -padX, -padY, sw, sh);
    }
    function compose(now = performance.now()) {
      if (!size) return;
      const time = motion.matches ? 0 : Math.max(0, (now - startedAt) / 1000);
      const grid = sample(size, shape, time);
      paintContours(buffers.fine.ctx, buffers.accent.ctx, grid, levels, size.sw, size.sh, colors);
      paintMain();
    }
    function updatePreviews() {
      if (!size) return;
      const { w, h, padX, padY } = size;
      const width = Math.min(w, 1200), height = h * width / w;
      for (const { name, canvas: thumb } of previews) {
        thumb.width = Math.max(1, Math.round(width));
        thumb.height = Math.max(1, Math.round(height));
        const ctx = thumb.getContext('2d');
        ctx.setTransform(thumb.width / w, 0, 0, thumb.height / h, 0, 0);
        if (name === 'background') ctx.drawImage(buffers.background.canvas, 0, 0, w, h);
        else ctx.drawImage(buffers[name].canvas, padX, padY, w, h, 0, 0, w, h);
      }
    }
    function rebuild() {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height || disposed) return;
      const w = rect.width, h = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const padX = Math.max(55, w * .12), padY = Math.max(45, h * .22);
      const sw = w + 2 * padX, sh = h + 2 * padY;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      buffers.background.canvas.width = canvas.width;
      buffers.background.canvas.height = canvas.height;
      for (const name of ['fine', 'accent']) {
        const part = buffers[name];
        part.canvas.width = Math.ceil(sw);
        part.canvas.height = Math.ceil(sh);
        part.ctx.setTransform(part.canvas.width / sw, 0, 0, part.canvas.height / sh, 0, 0);
      }
      const bg = buffers.background.ctx;
      bg.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      bg.fillStyle = colors.background; bg.fillRect(0, 0, w, h);
      size = { w, h, padX, padY, sw, sh };
      const initial = sample(size, shape, 0);
      levels = Array.from({ length: 19 }, (_, i) =>
        initial.min + (initial.max - initial.min) * (.13 + i * .039));
      paintContours(buffers.fine.ctx, buffers.accent.ctx, initial, levels, sw, sh, colors);
      updatePreviews(); // layer snapshots stay still while the header evolves
      if (motion.matches) paintMain();
      else compose();
    }
    function tick(now) {
      if (now - lastPaint >= 32) {
        compose(now);
        lastPaint = now;
      }
      frame = requestAnimationFrame(tick);
    }
    function syncMotion() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (motion.matches || document.hidden) { compose(); return; }
      frame = requestAnimationFrame(tick);
    }
    function visibilityChanged() {
      if (document.hidden) pausedAt = performance.now();
      else if (pausedAt) { startedAt += performance.now() - pausedAt; pausedAt = 0; }
      syncMotion();
    }
    const resize = new ResizeObserver(rebuild); resize.observe(element);
    const theme = new MutationObserver(() => { colors = palette(); rebuild(); });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    motion.addEventListener?.('change', syncMotion);
    document.addEventListener('visibilitychange', visibilityChanged);
    rebuild(); syncMotion();
    return {
      setScene(_name, nextVariation) {
        if (nextVariation === variation) return;
        variation = nextVariation;
        seed = freshSeed(); shape = profile(seed);
        startedAt = performance.now();
        rebuild();
      },
      destroy() {
        disposed = true;
        cancelAnimationFrame(frame);
        resize.disconnect(); theme.disconnect();
        motion.removeEventListener?.('change', syncMotion);
        document.removeEventListener('visibilitychange', visibilityChanged);
        canvas.remove(); viewer?.replaceChildren();
      }
    };
  }
  return { mount };
})();
