// Source-pixel scene synthesis. A new landscape is quilted from the original
// PNG's meadow, flower, bank and water patches, then rendered as animated splats.
// This does not stretch, mirror, tile or paste the complete portrait image.
import * as THREE from '../vendor/three.module.js';
import { decodePNG, buildClouds, baseMaterial, overlayMaterial } from './animated-image-splats.js';

const sourceURL = new URL('../assets/reference-landscape.png', import.meta.url);
const SIZE = 32, OVERLAP = 8, STEP = SIZE - OVERLAP;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function classify(r, g, b) {
  const meadow = b < g * .79 && g > 42;
  const water = b > g * .72 && g > 63 && Math.abs(g - r) < 52;
  const dark = g < 105 && b < g * .83 && g > 26;
  const bloom = r > 110 && g > 103 && b < g * .62 && r > g * .88;
  return { meadow, water, dark, bloom };
}
function patchPools(source) {
  const pools = { meadow: [], bloom: [], water: [], dark: [] };
  const { width, height, rgba } = source;
  for (let y = 0; y <= height - SIZE; y += 6) {
    for (let x = 0; x <= width - SIZE; x += 6) {
      let meadow = 0, water = 0, dark = 0, bloom = 0;
      for (let sy = 2; sy < SIZE; sy += 5) {
        for (let sx = 2; sx < SIZE; sx += 5) {
          const i = ((y + sy) * width + x + sx) * 4;
          const kind = classify(rgba[i], rgba[i + 1], rgba[i + 2]);
          meadow += kind.meadow; water += kind.water;
          dark += kind.dark; bloom += kind.bloom;
        }
      }
      const total = 36;
      if (meadow / total > .69) pools.meadow.push({ x, y });
      if (meadow / total > .46 && bloom / total > .045) pools.bloom.push({ x, y });
      if (water / total > .72) pools.water.push({ x, y });
      if (dark / total > .54) pools.dark.push({ x, y });
    }
  }
  if (!pools.meadow.length || !pools.water.length || !pools.dark.length) {
    throw new Error('The PNG did not yield enough source patches for the new scene');
  }
  if (!pools.bloom.length) pools.bloom = pools.meadow;
  return pools;
}
function riverDistance(x, y, width, height) {
  const t = y / height;
  const center = width * (.50 + .14 * Math.sin(t * 5.3 + 2.45) + .035 * t);
  const radius = width * (.076 + .02 * t) + 7 * Math.sin(t * 18);
  return Math.abs(x - center) - radius;
}
function choosePool(pools, x, y, width, height, r) {
  const distance = Math.max(0, riverDistance(x, y, width, height));
  const near = Math.exp(-distance / (width * .20));
  const cluster = .5 + .25 * Math.sin(x / 113 + y / 91) + .2 * Math.sin(x / 54 - y / 72);
  const bloomChance = clamp(.09 + near * (.27 + .34 * cluster) * (x > width * .48 ? 1.25 : .76), .05, .72);
  return r() < bloomChance ? pools.bloom : pools.meadow;
}
function quilt(source, width, height, pools, kind, seed) {
  const r = random(seed);
  const output = new Uint8Array(width * height * 3);
  const { rgba, width: sourceWidth } = source;
  for (let top = 0; top < height; top += STEP) {
    for (let left = 0; left < width; left += STEP) {
      const pool = kind === 'land' ? choosePool(pools, left, top, width, height, r) : pools[kind];
      let best = pool[Math.floor(r() * pool.length)], bestCost = Infinity;
      // Adjacent patch colors decide the placement; avoid obvious rectangular seams.
      for (let tryIndex = 0; tryIndex < 14; tryIndex++) {
        const candidate = pool[Math.floor(r() * pool.length)];
        let cost = r() * 450;
        if (top) {
          for (let dy = 1; dy < OVERLAP && top + dy < height; dy += 2) {
            for (let dx = 1; dx < SIZE; dx += 4) {
              if (left + dx >= width) continue;
              const dst = ((top + dy) * width + left + dx) * 3;
              const src = ((candidate.y + dy) * sourceWidth + candidate.x + dx) * 4;
              cost += Math.abs(output[dst] - rgba[src]) + Math.abs(output[dst + 1] - rgba[src + 1]) + Math.abs(output[dst + 2] - rgba[src + 2]);
            }
          }
        }
        if (left) {
          for (let dy = 1; dy < SIZE; dy += 4) {
            if (top + dy >= height) continue;
            for (let dx = 1; dx < OVERLAP; dx += 2) {
              const dst = ((top + dy) * width + left + dx) * 3;
              const src = ((candidate.y + dy) * sourceWidth + candidate.x + dx) * 4;
              cost += Math.abs(output[dst] - rgba[src]) + Math.abs(output[dst + 1] - rgba[src + 1]) + Math.abs(output[dst + 2] - rgba[src + 2]);
            }
          }
        }
        if (cost < bestCost) { best = candidate; bestCost = cost; }
      }
      for (let dy = 0; dy < SIZE && top + dy < height; dy++) {
        for (let dx = 0; dx < SIZE && left + dx < width; dx++) {
          const dst = ((top + dy) * width + left + dx) * 3;
          const src = ((best.y + dy) * sourceWidth + best.x + dx) * 4;
          const alphaX = left ? clamp(dx / OVERLAP, 0, 1) : 1;
          const alphaY = top ? clamp(dy / OVERLAP, 0, 1) : 1;
          const alpha = Math.min(alphaX, alphaY);
          output[dst] = Math.round(output[dst] * (1 - alpha) + rgba[src] * alpha);
          output[dst + 1] = Math.round(output[dst + 1] * (1 - alpha) + rgba[src + 1] * alpha);
          output[dst + 2] = Math.round(output[dst + 2] * (1 - alpha) + rgba[src + 2] * alpha);
        }
      }
    }
  }
  return output;
}
function synthesize(source, width, height, pools) {
  const meadow = quilt(source, width, height, pools, 'land', 2025);
  const water = quilt(source, width, height, pools, 'water', 3157);
  const bank = quilt(source, width, height, pools, 'dark', 7291);
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Fine irregularities break up the shore; the bank is a narrow quilted
      // transition, not a painted outline around the water.
      const d = riverDistance(x, y, width, height)
        + 2.8 * Math.sin(y * .14 + x * .032) + 1.7 * Math.sin(y * .29 - x * .071);
      const layer = d < 0 ? water : d < 7 + 3 * Math.sin(y * .055 + x * .024) ? bank : meadow;
      const src = (y * width + x) * 3, dst = (y * width + x) * 4;
      rgba[dst] = layer[src]; rgba[dst + 1] = layer[src + 1];
      rgba[dst + 2] = layer[src + 2]; rgba[dst + 3] = 255;
    }
  }
  return { width, height, rgba };
}

export async function mount(element, { isCurrent = () => true } = {}) {
  const response = await fetch(sourceURL);
  if (!response.ok) throw new Error(`Could not read the PNG (${response.status})`);
  const source = await decodePNG(new Uint8Array(await response.arrayBuffer()));
  if (!isCurrent()) throw new Error('Cancelled scene synthesis');
  const pools = patchPools(source);
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const canvas = renderer.domElement;
  canvas.style.imageRendering = 'pixelated';
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  camera.position.set(0, 0, 1); camera.lookAt(0, 0, 0);
  const movingMaterial = overlayMaterial();
  let staticPoints, movingPoints, currentBase, currentOverlay;
  let width = 0, height = 0, count = 0, animatedCount = 0, baseMismatch = 0;
  let playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frameId = 0, elapsed = 0, startTime = 0, lastDraw = 0, disposed = false, resizeTimer = 0;
  function render() { renderer.render(scene, camera); }
  function draw(now) {
    if (disposed || !playing) return;
    if (lastDraw && now - lastDraw < 32) { frameId = requestAnimationFrame(draw); return; }
    lastDraw = now;
    if (!startTime) startTime = now - elapsed * 1000;
    elapsed = (now - startTime) / 1000;
    movingMaterial.uniforms.uTime.value = elapsed;
    render();
    frameId = requestAnimationFrame(draw);
  }
  function rebuild() {
    if (disposed || !isCurrent()) return;
    const w = element.clientWidth, h = element.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    cancelAnimationFrame(frameId);
    width = w; height = h;
    const panorama = synthesize(source, w, h, pools);
    const clouds = buildClouds(panorama);
    if (staticPoints) {
      scene.remove(staticPoints, movingPoints);
      currentBase.dispose(); currentOverlay.dispose();
    }
    currentBase = clouds.base; currentOverlay = clouds.overlay;
    count = clouds.count; animatedCount = clouds.animatedCount;
    staticPoints = new THREE.Points(currentBase, baseMaterial);
    movingPoints = new THREE.Points(currentOverlay, movingMaterial);
    staticPoints.frustumCulled = movingPoints.frustumCulled = false;
    scene.add(staticPoints, movingPoints);
    renderer.setSize(w, h, false);
    camera.left = 0; camera.right = w; camera.top = 0; camera.bottom = h;
    camera.near = .1; camera.far = 10; camera.updateProjectionMatrix();
    movingPoints.visible = false;
    render();
    const gl = renderer.getContext();
    const actual = new Uint8Array(w * h * 4);
    gl.finish(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, actual);
    baseMismatch = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = (y * w + x) * 4, b = ((h - 1 - y) * w + x) * 4;
      if (panorama.rgba[a] !== actual[b] || panorama.rgba[a + 1] !== actual[b + 1] ||
          panorama.rgba[a + 2] !== actual[b + 2]) baseMismatch++;
    }
    element.dataset.baseMismatch = String(baseMismatch);
    element.dataset.sourcePatches = `${pools.meadow.length}/${pools.bloom.length}/${pools.water.length}/${pools.dark.length}`;
    movingPoints.visible = playing;
    if (playing) { startTime = 0; lastDraw = 0; frameId = requestAnimationFrame(draw); }
  }
  element.replaceChildren(canvas);
  element.setAttribute('data-synthesized-splats', '');
  const observer = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(rebuild, 120);
  });
  observer.observe(element);
  rebuild();
  return {
    get count() { return count; }, get animatedCount() { return animatedCount; },
    get playing() { return playing; }, get baseMismatch() { return baseMismatch; },
    setPlaying(value) {
      playing = Boolean(value);
      cancelAnimationFrame(frameId);
      if (playing) {
        movingPoints.visible = true; startTime = 0; lastDraw = 0;
        frameId = requestAnimationFrame(draw);
      } else {
        movingPoints.visible = false; render();
      }
    },
    destroy() {
      disposed = true; cancelAnimationFrame(frameId); clearTimeout(resizeTimer); observer.disconnect();
      if (currentBase) currentBase.dispose();
      if (currentOverlay) currentOverlay.dispose();
      movingMaterial.dispose(); renderer.dispose(); canvas.remove();
      element.removeAttribute('data-synthesized-splats');
      element.removeAttribute('data-base-mismatch');
      element.removeAttribute('data-source-patches');
    }
  };
}
