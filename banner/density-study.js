// Test 1: scene distribution only. Same candidates, count, geometry, palette and
// creek in every mode; just the spatial weighting changes. No wind or texture.
window.DensityStudyArt = (() => {
  const W = 1200, H = 520, X0 = -200, X1 = 1400;
  const COUNT = 12500;
  const greens = ['#345b27', '#446d2d', '#567e34', '#6f9240', '#8ca451'];
  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const center = y => 575 + 175 * Math.sin(y / H * 5.5 + 2.5) + 40 * y / H;
  const radius = y => 78 + 44 * y / H + 10 * Math.sin(y / 65);
  const bankDistance = (x, y) => Math.abs(x - center(y)) - radius(y);
  const r = random(73291);
  const candidates = [];
  for (let i = 0; i < 43000; i++) {
    const x = X0 + r() * (X1 - X0), y = -8 + r() * (H + 35);
    if (bankDistance(x, y) < 5) continue;
    candidates.push({ x, y, choice: Math.max(r(), 1e-7), height: r(), bend: r() * 2 - 1,
      color: Math.floor(r() * greens.length), flower: r() < .105,
      size: r(), tilt: r() * 2 - 1 });
  }
  const cr = random(1843);
  const fieldPatches = Array.from({ length: 19 }, () => ({
    x: X0 + cr() * (X1 - X0), y: cr() * H,
    rx: 66 + cr() * 125, ry: 42 + cr() * 105, strength: .8 + cr() * 1.2
  }));
  const br = random(5572);
  const bankPatches = Array.from({ length: 18 }, (_, i) => {
    const y = (i + br() * .8) / 18 * H;
    const side = i % 2 ? 1 : -1;
    return { x: center(y) + side * (radius(y) + 45 + br() * 140), y,
      rx: 65 + br() * 115, ry: 50 + br() * 80, strength: .8 + br() * .9 };
  });
  const selected = {};
  function patchValue(x, y, patches) {
    let strongest = 0;
    for (const patch of patches) {
      const dx = (x - patch.x) / patch.rx, dy = (y - patch.y) / patch.ry;
      const value = patch.strength * Math.exp(-1.7 * (dx * dx + dy * dy));
      if (value > strongest) strongest = value;
    }
    return strongest;
  }
  function plantsFor(mode) {
    if (selected[mode]) return selected[mode];
    const ranked = candidates.map(plant => {
      let weight = 1;
      if (mode === 'clustered') weight = .24 + 2.8 * patchValue(plant.x, plant.y, fieldPatches);
      if (mode === 'bank') {
        const shore = Math.exp(-Math.max(0, bankDistance(plant.x, plant.y)) / 145);
        weight = .22 + 1.55 * shore + 2.2 * patchValue(plant.x, plant.y, bankPatches);
      }
      return { plant, score: -Math.log(plant.choice) / weight };
    });
    ranked.sort((a, b) => a.score - b.score);
    selected[mode] = ranked.slice(0, COUNT).map(item => item.plant).sort((a, b) => a.y - b.y);
    return selected[mode];
  }
  function waterPath(ctx, extra = 0) {
    ctx.beginPath();
    for (let y = -20; y <= H + 20; y += 6) {
      const x = center(y) - radius(y) - extra;
      if (y === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let y = H + 20; y >= -20; y -= 6) ctx.lineTo(center(y) + radius(y) + extra, y);
    ctx.closePath();
  }
  function mount(element) {
    const canvas = document.createElement('canvas');
    canvas.style.imageRendering = 'pixelated';
    element.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    let mode = 'uniform';
    function draw() {
      const width = element.clientWidth, height = element.clientHeight;
      if (!width || !height) return;
      canvas.width = Math.ceil(width / 2);
      canvas.height = Math.ceil(height / 2);
      const scale = canvas.height / H;
      ctx.setTransform(scale, 0, 0, scale, canvas.width / 2 - W * scale / 2, 0);
      ctx.fillStyle = '#637f34';
      ctx.fillRect(X0 - 200, -30, X1 - X0 + 400, H + 80);
      // Fixed river and bank silhouette in all three conditions.
      waterPath(ctx, 19); ctx.fillStyle = '#243e26'; ctx.fill();
      waterPath(ctx, 7); ctx.fillStyle = '#395537'; ctx.fill();
      waterPath(ctx); ctx.fillStyle = '#647d70'; ctx.fill();
      for (const plant of plantsFor(mode)) {
        const near = Math.max(0, Math.min(1, plant.y / H));
        const length = (20 + plant.height * 47) * (.66 + near * .66);
        const bend = plant.bend * (5 + length * .18);
        const tipX = plant.x + bend, tipY = plant.y - length;
        ctx.fillStyle = greens[plant.color];
        ctx.beginPath();
        ctx.moveTo(plant.x - 1.15, plant.y);
        ctx.quadraticCurveTo(plant.x + bend * .18, plant.y - length * .65, tipX, tipY);
        ctx.quadraticCurveTo(plant.x + bend * .18 + 1.8, plant.y - length * .58, plant.x + 1.15, plant.y);
        ctx.fill();
        if (plant.flower) {
          const size = (1.7 + plant.size * 2.3) * (.75 + near * .55);
          ctx.fillStyle = plant.color % 2 ? '#f0d260' : '#d8b63c';
          ctx.beginPath(); ctx.ellipse(tipX, tipY, size * .72, size * 1.2, plant.tilt * .25, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    draw();
    return {
      setMode(value) { mode = ['uniform', 'clustered', 'bank'].includes(value) ? value : 'uniform'; draw(); },
      destroy() { observer.disconnect(); canvas.remove(); }
    };
  }
  return { mount };
})();
