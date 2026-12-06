// An independent Canvas 2D watercolor header. No LucumrArt dependency.
// Washes, atmosphere and fine marks have separate working canvases.
window.DraftArt = (() => {
  const palettes = {
    light: {
      paper: '#faf7ee', sky: '#fbf7ed', glow: '#f5dfac',
      cloud: '#f7f5e9', shadow: '#526e73',
      hills: ['#b2c5ad', '#94b9a2', '#72a89b', '#418a8d', '#195e6c'],
      mist: '#f8f6ed'
    },
    dark: {
      paper: '#17283b', sky: '#192a40', glow: '#75536a',
      cloud: '#b3c5cd', shadow: '#14283e',
      hills: ['#657d84', '#536f80', '#3e6878', '#2d586d', '#21475f'],
      mist: '#17283b'
    }
  };
  const hills = [
    { base: .48, amplitude: .025 },
    { base: .55, amplitude: .043 },
    { base: .62, amplitude: .051 },
    { base: .69, amplitude: .058 },
    { base: .76, amplitude: .062 }
  ];
  const layers = [
    ['wash', 'Mountain washes'],
    ['atmosphere', 'Cloud shadows + valley mist'],
    ['marks', 'Grain + fine marks']
  ];

  function hash(text) {
    let value = 2166136261;
    for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
    return value >>> 0;
  }
  function random(seed) {
    let value = seed || 1;
    return () => {
      value ^= value << 13;
      value ^= value >>> 17;
      value ^= value << 5;
      return (value >>> 0) / 4294967296;
    };
  }
  function rgb(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); }
  function mixColor(a, b, t) {
    const from = rgb(a), to = rgb(b);
    return `#${from.map((channel, i) =>
      Math.round(channel + (to[i] - channel) * t).toString(16).padStart(2, '0')
    ).join('')}`;
  }
  function translucent(hex, alpha) { return `rgba(${rgb(hex).join(',')},${alpha})`; }

  function buildScene(name, variation) {
    const seed = `${name}:${variation}`;
    const rng = random(hash(`${seed}:marks`));
    return {
      name, seed,
      washes: hills.map((_, layer) => ({ kind: 'hill', layer })),
      strokes: Array.from({ length: 240 }, () => ({
        x: rng(), y: .53 + rng() * .28, length: 2 + rng() * 8, alpha: .07 + rng() * .16
      }))
    };
  }

  function paperGrain(dark) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 160;
    const context = tile.getContext('2d');
    const image = context.createImageData(160, 160);
    const rng = random(dark ? 8746 : 2173);
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = dark ? 220 : 112;
      image.data[i + 1] = dark ? 215 : 91;
      image.data[i + 2] = dark ? 200 : 60;
      image.data[i + 3] = Math.floor(rng() * rng() * 32);
    }
    context.putImageData(image, 0, 0);
    return tile;
  }

  function paintPaper(ctx, w, h, color) {
    ctx.fillStyle = color.paper;
    ctx.fillRect(0, 0, w, h);
    const sky = ctx.createLinearGradient(0, 0, 0, h * .8);
    sky.addColorStop(0, color.sky);
    sky.addColorStop(.58, color.sky);
    sky.addColorStop(.9, color.glow);
    sky.addColorStop(1, color.paper);
    ctx.globalAlpha = .8;
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * .85);
    ctx.globalAlpha = 1;
  }

  function ridgeAt(w, h, scene, seed, layer, x) {
    const phase = random(hash(seed))() * Math.PI * 2;
    const roughness = scene === 'wild' ? 1.5 : scene === 'clouds' ? .7 : scene === 'technical' ? 1.15 : 1;
    const range = hills[layer], offset = phase + layer * 1.73, t = x / w;
    const broad = Math.sin(t * Math.PI * (2.1 + layer * .19) + offset);
    const medium = Math.sin(t * Math.PI * (5.4 + layer * .43) + offset * 1.6) * .3;
    const fine = Math.sin(t * Math.PI * 19 + offset * 2.4) * .065;
    return h * (range.base - range.amplitude * roughness * (broad + medium + fine));
  }

  function paintHill(ctx, w, h, color, seed, scene, layer) {
    const rng = random(hash(`${seed}:hill:${layer}`));
    const range = hills[layer], pigment = color.hills[layer];
    const ridge = x => ridgeAt(w, h, scene, seed, layer, x);
    const trace = shift => {
      ctx.beginPath();
      ctx.moveTo(0, ridge(0) + shift);
      for (let x = 3; x < w; x += 3) ctx.lineTo(x, ridge(x) + shift);
      ctx.lineTo(w, ridge(w) + shift);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
    };

    ctx.save();
    ctx.filter = `blur(${Math.max(3, h * .014)}px)`;
    trace(-h * .007);
    ctx.fillStyle = translucent(pigment, .18);
    ctx.fill();
    ctx.restore();

    const wash = ctx.createLinearGradient(0, h * (range.base - .08), 0, h * (range.base + .26));
    wash.addColorStop(0, translucent(pigment, .72));
    wash.addColorStop(.26, translucent(pigment, .48));
    wash.addColorStop(.7, translucent(pigment, .12));
    wash.addColorStop(1, translucent(pigment, 0));
    trace(0);
    ctx.fillStyle = wash;
    ctx.fill();

    for (let i = 0, count = Math.ceil(w / 11); i < count; i++) {
      const x = rng() * w;
      const y = ridge(x) + (rng() - .35) * h * .025;
      ctx.fillStyle = translucent(pigment, .035 + rng() * .095);
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + rng() * 13, .6 + rng() * h * .018,
        (rng() - .5) * .35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function paintFade(ctx, w, h, color) {
    const fade = ctx.createLinearGradient(0, h * .72, 0, h);
    fade.addColorStop(0, translucent(color.mist, 0));
    fade.addColorStop(.7, translucent(color.mist, .65));
    fade.addColorStop(1, color.paper);
    ctx.fillStyle = fade;
    ctx.fillRect(0, h * .72, w, h * .28);
  }

  function paintWashes(ctx, w, h, scene, color) {
    for (const wash of scene.washes) {
      paintHill(ctx, w, h, color, scene.seed, scene.name, wash.layer);
    }
  }

  // A small value-noise field, built once per scene and size. Unlike separate
  // white ellipses, this changes the colour of the painted ranges themselves.
  function valueNoise(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    function cell(a, b) {
      let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ seed;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    }
    const top = cell(ix, iy) * (1 - fx) + cell(ix + 1, iy) * fx;
    const bottom = cell(ix, iy + 1) * (1 - fx) + cell(ix + 1, iy + 1) * fx;
    return top * (1 - fy) + bottom * fy;
  }
  function fbm(x, y, seed) {
    return .55 * valueNoise(x, y, seed) +
      .3 * valueNoise(x * 2.03 + 7, y * 2.03, seed + 17) +
      .15 * valueNoise(x * 4.1, y * 4.1 + 11, seed + 31);
  }
  function smooth(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function buildWeather(w, h, scene) {
    const cols = Math.max(2, Math.ceil(w / 3));
    const rows = Math.max(2, Math.ceil(h / 3));
    const shadow = new Float32Array(cols * rows);
    const mist = new Float32Array(cols * rows);
    const seed = hash(`${scene.seed}:weather`);
    // Valley heights follow the same ridge profiles that paint the mountains.
    const valleys = Array.from({ length: cols }, (_, col) => {
      const x = (col + .5) * w / cols;
      return hills.slice(0, -1).map((_, i) =>
        (ridgeAt(w, h, scene.name, scene.seed, i, x) +
         ridgeAt(w, h, scene.name, scene.seed, i + 1, x)) / (2 * h)
      );
    });
    for (let row = 0; row < rows; row++) {
      const y = (row + .5) * h / rows, v = y / h;
      for (let col = 0; col < cols; col++) {
        const x = (col + .5) * w / cols;
        const index = row * cols + col;
        if (v < .4 || v > .88) continue;
        const cloud = fbm(x / 190, y / 105, seed);
        shadow[index] = smooth(.46, .59, cloud) * smooth(.4, .52, v) * (1 - smooth(.79, .88, v));
        let band = 0;
        for (const at of valleys[col]) {
          const d = (v - at) / .028;
          band = Math.max(band, Math.exp(-d * d));
        }
        mist[index] = band * smooth(.46, .61, fbm(x / 145 + 8, y / 36, seed + 101));
      }
    }
    return { cols, rows, shadow, mist };
  }

  function paintAtmosphere(ctx, w, h, weather, color, daylight, washCanvas, small, smallCtx) {
    if (small.width !== weather.cols) small.width = weather.cols;
    if (small.height !== weather.rows) small.height = weather.rows;
    function overlay(field, pigment, strength) {
      const image = smallCtx.createImageData(weather.cols, weather.rows);
      const [r, g, b] = rgb(pigment);
      for (let i = 0; i < field.length; i++) {
        const at = i * 4;
        image.data[at] = r;
        image.data[at + 1] = g;
        image.data[at + 2] = b;
        image.data[at + 3] = Math.round(Math.min(1, field[i] * strength) * 255);
      }
      smallCtx.putImageData(image, 0, 0);
      ctx.drawImage(small, 0, 0, w, h);
    }
    overlay(weather.shadow, color.shadow, .42 - .1 * (1 - daylight));
    overlay(weather.mist, color.cloud, .8 - .1 * (1 - daylight));
    // The unpainted paper remains untouched, as in Strata's ambient shader.
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(washCanvas, 0, 0, w, h);
    ctx.restore();
  }

  function paintMarks(ctx, w, h, scene, color, daylight, grain) {
    ctx.fillStyle = ctx.createPattern(grain[daylight < .5 ? 'dark' : 'light'], 'repeat');
    ctx.globalAlpha = .65;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color.hills[4];
    ctx.lineWidth = .75;
    for (const mark of scene.strokes) {
      const x = mark.x * w, y = mark.y * h;
      ctx.globalAlpha = mark.alpha;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + mark.length, y - mark.length * .18);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function mount(element, viewer = document.getElementById('layer-grid')) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const washCanvas = document.createElement('canvas');
    const atmosphereCanvas = document.createElement('canvas');
    const marksCanvas = document.createElement('canvas');
    const washCtx = washCanvas.getContext('2d');
    const atmosphereCtx = atmosphereCanvas.getContext('2d');
    const weatherCanvas = document.createElement('canvas');
    const weatherCtx = weatherCanvas.getContext('2d');
    const marksCtx = marksCanvas.getContext('2d');
    element.appendChild(canvas);
    const previews = viewer ? layers.map(([name, label]) => {
      const figure = document.createElement('figure');
      figure.className = 'layer-card';
      const viewport = document.createElement('div');
      viewport.className = 'layer-viewport';
      const preview = document.createElement('canvas');
      preview.setAttribute('aria-hidden', 'true');
      const caption = document.createElement('figcaption');
      caption.textContent = label;
      viewport.appendChild(preview);
      figure.append(viewport, caption);
      viewer.appendChild(figure);
      return { name, canvas: preview };
    }) : [];
    if (viewer) {
      const note = document.createElement('p');
      note.className = 'layer-note';
      note.textContent = 'Paper and the lower fade are applied when these three canvases are combined.';
      viewer.appendChild(note);
    }
    const grain = { light: paperGrain(false), dark: paperGrain(true) };
    let scene = buildScene('quiet', 0);
    let weather = null;
    let daylight = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
    let animation = 0;

    function draw(updatePreviews = true) {
      const { width: w, height: h } = element.getBoundingClientRect();
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(w * dpr), pixelHeight = Math.round(h * dpr);
      for (const buffer of [canvas, washCanvas, atmosphereCanvas, marksCanvas]) {
        if (buffer.width !== pixelWidth) buffer.width = pixelWidth;
        if (buffer.height !== pixelHeight) buffer.height = pixelHeight;
      }
      for (const context of [ctx, washCtx, atmosphereCtx, marksCtx]) {
        context.setTransform(pixelWidth / w, 0, 0, pixelHeight / h, 0, 0);
        context.clearRect(0, 0, w, h);
      }

      const color = Object.fromEntries(['paper', 'sky', 'glow', 'mist', 'cloud', 'shadow'].map(key =>
        [key, mixColor(palettes.dark[key], palettes.light[key], daylight)]
      ));
      color.hills = palettes.light.hills.map((hill, i) => mixColor(palettes.dark.hills[i], hill, daylight));
      paintWashes(washCtx, w, h, scene, color);
      const weatherKey = `${scene.seed}:${Math.round(w)}:${Math.round(h)}`;
      if (!weather || weather.key !== weatherKey) {
        weather = buildWeather(w, h, scene);
        weather.key = weatherKey;
      }
      paintAtmosphere(atmosphereCtx, w, h, weather, color, daylight, washCanvas, weatherCanvas, weatherCtx);
      paintMarks(marksCtx, w, h, scene, color, daylight, grain);
      paintPaper(ctx, w, h, color);
      ctx.drawImage(washCanvas, 0, 0, w, h);
      ctx.drawImage(atmosphereCanvas, 0, 0, w, h);
      ctx.drawImage(marksCanvas, 0, 0, w, h);
      paintFade(ctx, w, h, color);

      // The inspector copies the actual working canvases after theme changes.
      if (!updatePreviews) return;
      const thumbWidth = Math.min(1200, w);
      const thumbHeight = thumbWidth * h / w;
      const previewDpr = Math.min(dpr, 1600 / thumbWidth);
      for (const item of previews) {
        const thumb = item.canvas;
        const tw = Math.round(thumbWidth * previewDpr), th = Math.round(thumbHeight * previewDpr);
        if (thumb.width !== tw) thumb.width = tw;
        if (thumb.height !== th) thumb.height = th;
        const previewCtx = thumb.getContext('2d');
        previewCtx.setTransform(thumb.width / w, 0, 0, thumb.height / h, 0, 0);
        previewCtx.clearRect(0, 0, w, h);
        const source = item.name === 'wash' ? washCanvas : item.name === 'atmosphere' ? atmosphereCanvas : marksCanvas;
        previewCtx.drawImage(source, 0, 0, w, h);
      }
    }

    function themeChanged() {
      cancelAnimationFrame(animation);
      const start = daylight;
      const end = document.documentElement.dataset.theme === 'dark' ? 0 : 1;
      if (start === end) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        daylight = end;
        draw();
        return;
      }
      const started = performance.now();
      function step(now) {
        const t = Math.min(1, (now - started) / 1400);
        const eased = t * t * (3 - 2 * t);
        daylight = start + (end - start) * eased;
        draw(t >= 1);
        if (t < 1) animation = requestAnimationFrame(step);
        else animation = 0;
      }
      animation = requestAnimationFrame(step);
    }

    const resize = new ResizeObserver(() => draw(!animation));
    resize.observe(element);
    const theme = new MutationObserver(themeChanged);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    // No staged sunrise: Draft is a landscape without a sun.
    draw();

    return {
      setScene(name, seed) { scene = buildScene(name, seed); draw(!animation); },
      destroy() {
        cancelAnimationFrame(animation);
        resize.disconnect();
        theme.disconnect();
        canvas.remove();
        viewer?.replaceChildren();
      }
    };
  }

  return { mount };
})();
