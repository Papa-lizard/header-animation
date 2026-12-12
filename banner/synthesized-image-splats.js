// Exemplar-guided outpainting. Keep the source's river and bank structure as
// spatial anchors; synthesize the new width from large, overlapping source
// patterns. The portrait is never scaled, mirrored or tiled into the banner.
import * as THREE from '../vendor/three.module.js';
import { decodePNG, buildClouds, baseMaterial, overlayMaterial } from './animated-image-splats.js';

const sourceURL = new URL('../assets/reference-landscape.png', import.meta.url);
const PATCH = 128, OVERLAP = 32, CORE_BLEND = 64, STEP = PATCH - OVERLAP;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function sourcePatches(source) {
  const { width, height, rgba } = source;
  const pools = { left: [], right: [] };
  // Only exemplar areas made predominantly of meadow may fill meadow gaps.
  // The river and its actual shore remain anchored in the source region.
  for (let y = 12; y <= height - PATCH - 12; y += 9) {
    for (let x = 4; x <= width - PATCH - 4; x += 9) {
      if (x > 215 && x < width - PATCH - 215) continue;
      let foliage = 0, water = 0, yellow = 0;
      for (let dy = 6; dy < PATCH; dy += 12) {
        for (let dx = 6; dx < PATCH; dx += 12) {
          const i = ((y + dy) * width + x + dx) * 4;
          const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
          foliage += b < g * .73 && g > 31;
          water += b > g * .61 && g > 25 && Math.abs(g - r) < 55;
          yellow += r > 110 && g > 100 && b < g * .62 && r > g * .88;
        }
      }
      const sampled = Math.ceil((PATCH - 6) / 12) ** 2;
      if (foliage < sampled * .76 || water > sampled * .045) continue;
      const side = x < width / 2 ? 'left' : 'right';
      pools[side].push({ x, y, yellow });
    }
  }
  if (!pools.left.length || !pools.right.length) throw new Error('No meadow patterns found in the source PNG');
  return pools;
}
function outpaint(source, width, height, pools) {
  const { width: sw, height: sh, rgba: pixels } = source;
  const output = new Uint8Array(width * height * 4);
  const occupied = new Uint8Array(width * height);
  const sourceY = clamp(Math.round((sh - height) * .43), 8, Math.max(8, sh - height - 8));
  const coreWidth = Math.min(width, sw - 8);
  const sourceX = Math.floor((sw - coreWidth) / 2);
  const coreLeft = Math.floor((width - coreWidth) / 2), coreRight = coreLeft + coreWidth;
  // The original structure is the guide, not an enlarged backdrop. At native
  // size these anchored samples retain the actual river bends and reed detail.
  for (let y = 0; y < height; y++) {
    for (let x = coreLeft; x < coreRight; x++) {
      const src = ((sourceY + y) * sw + sourceX + x - coreLeft) * 4;
      const dst = (y * width + x) * 4;
      output[dst] = pixels[src]; output[dst + 1] = pixels[src + 1];
      output[dst + 2] = pixels[src + 2]; output[dst + 3] = 255;
      occupied[y * width + x] = 1;
    }
  }
  const rng = random(0x15a9c0de);
  const recent = { left: [], right: [] };
  function place(side, left, top) {
    const pool = pools[side];
    const guideY = sourceY + top;
    let best = null, bestCost = Infinity;
    // Choose a large source pattern with the closest existing boundary, and
    // from a similar height in the source to retain foreground perspective.
    for (let attempt = 0; attempt < 64; attempt++) {
      const candidate = pool[Math.floor(rng() * pool.length)];
      if (Math.abs(candidate.y - guideY) > 125) continue;
      let cost = 0;
      let compared = 0;
      for (let dy = 2; dy < PATCH && top + dy < height; dy += 5) {
        const gy = top + dy;
        for (let dx = 2; dx < PATCH; dx += 5) {
          const gx = left + dx;
          if (gx < 0 || gx >= width || !occupied[gy * width + gx]) continue;
          const dst = (gy * width + gx) * 4;
          const src = ((candidate.y + dy) * sw + candidate.x + dx) * 4;
          cost += Math.abs(output[dst] - pixels[src]) + Math.abs(output[dst + 1] - pixels[src + 1]) +
            Math.abs(output[dst + 2] - pixels[src + 2]);
          compared++;
        }
      }
      if (!compared) continue;
      cost = cost / compared + Math.abs(candidate.y - guideY) * .17 + rng() * 6;
      for (const previous of recent[side]) {
        const distance = Math.hypot(candidate.x - previous.x, candidate.y - previous.y);
        if (distance < 110) cost += (110 - distance) * .66;
      }
      if (cost < bestCost) { best = candidate; bestCost = cost; }
    }
    if (!best) {
      best = pool.reduce((nearest, item) => Math.abs(item.y - guideY) < Math.abs(nearest.y - guideY) ? item : nearest, pool[0]);
    }
    recent[side].push(best);
    if (recent[side].length > 8) recent[side].shift();
    for (let dy = 0; dy < PATCH && top + dy < height; dy++) {
      for (let dx = 0; dx < PATCH; dx++) {
        const gx = left + dx, gy = top + dy;
        if (gx < 0 || gx >= width) continue;
        const n = gy * width + gx, dst = n * 4;
        const src = ((best.y + dy) * sw + best.x + dx) * 4;
        if (gx >= coreLeft && gx < coreRight) {
          const inward = side === 'left' ? gx - coreLeft : coreRight - 1 - gx;
          const alpha = .78 * clamp(1 - (inward + 5 * Math.sin(gy * .055)) / CORE_BLEND, 0, 1)
            * (top ? clamp(dy / OVERLAP, 0, 1) : 1);
          output[dst] = Math.round(output[dst] * (1 - alpha) + pixels[src] * alpha);
          output[dst + 1] = Math.round(output[dst + 1] * (1 - alpha) + pixels[src + 1] * alpha);
          output[dst + 2] = Math.round(output[dst + 2] * (1 - alpha) + pixels[src + 2] * alpha);
          continue;
        }
        if (occupied[n]) {
          const inward = side === 'right' ? dx : PATCH - 1 - dx;
          const alpha = Math.min(clamp(inward / OVERLAP, 0, 1), clamp(dy / OVERLAP, 0, 1));
          output[dst] = Math.round(output[dst] * (1 - alpha) + pixels[src] * alpha);
          output[dst + 1] = Math.round(output[dst + 1] * (1 - alpha) + pixels[src + 1] * alpha);
          output[dst + 2] = Math.round(output[dst + 2] * (1 - alpha) + pixels[src + 2] * alpha);
        } else {
          output[dst] = pixels[src]; output[dst + 1] = pixels[src + 1];
          output[dst + 2] = pixels[src + 2]; output[dst + 3] = 255;
          occupied[n] = 1;
        }
      }
    }
  }
  for (const side of ['left', 'right']) {
    for (let x = side === 'left' ? coreLeft - (PATCH - CORE_BLEND) : coreRight - CORE_BLEND;
         side === 'left' ? x + PATCH > 0 : x < width;
         x += side === 'left' ? -STEP : STEP) {
      for (let y = 0; y < height; y += STEP) place(side, x, y);
    }
  }
  for (let i = 0; i < occupied.length; i++) {
    if (!occupied[i] || output[i * 4 + 3] !== 255) throw new Error('Unfilled pixel in meadow outpainting');
  }
  return { width, height, rgba: output, coreLeft, coreRight, sourceY };
}

export async function mount(element, { isCurrent = () => true } = {}) {
  const response = await fetch(sourceURL);
  if (!response.ok) throw new Error(`Could not read the PNG (${response.status})`);
  const source = await decodePNG(new Uint8Array(await response.arrayBuffer()));
  if (!isCurrent()) throw new Error('Cancelled scene synthesis');
  const pools = sourcePatches(source);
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
    const panorama = outpaint(source, w, h, pools);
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
    element.dataset.sourcePatches = `${pools.left.length}/${pools.right.length}`;
    element.dataset.anchor = `${panorama.coreLeft}-${panorama.coreRight},y${panorama.sourceY}`;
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
      element.removeAttribute('data-anchor');
    }
  };
}
