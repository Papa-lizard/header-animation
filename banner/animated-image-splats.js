// Animated reference-image splats. The base is the exact PNG pixel cloud; a
// second, selected pixel cloud moves gently over it so no holes appear.
// This is an image-space motion study, not plant reconstruction or depth inference.
import * as THREE from '../vendor/three.module.js';

const sourceURL = new URL('../assets/reference-landscape.png', import.meta.url);
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

export async function decodePNG(bytes) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((v, i) => bytes[i] === v)) throw new Error('Invalid PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8, width, height;
  const idat = [];
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const start = offset + 8;
    if (start + length + 4 > bytes.length) throw new Error('Truncated PNG');
    if (type === 'IHDR') {
      width = view.getUint32(start, false); height = view.getUint32(start + 4, false);
      if (bytes[start + 8] !== 8 || bytes[start + 9] !== 6 || bytes[start + 12] !== 0) {
        throw new Error('Expected non-interlaced 8-bit RGBA PNG');
      }
    }
    if (type === 'IDAT') idat.push(bytes.subarray(start, start + length));
    offset = start + length + 4;
    if (type === 'IEND') break;
  }
  if (!width || !height || !idat.length) throw new Error('Missing PNG image data');
  const stream = new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'));
  const scanlines = new Uint8Array(await new Response(stream).arrayBuffer());
  const stride = width * 4;
  if (scanlines.length !== height * (stride + 1)) throw new Error('Unexpected PNG scanline length');
  const rgba = new Uint8Array(height * stride);
  let cursor = 0;
  for (let y = 0; y < height; y++) {
    const filter = scanlines[cursor++];
    if (filter > 4) throw new Error('Unsupported PNG filter');
    const row = y * stride, previous = row - stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? rgba[row + x - 4] : 0;
      const up = y ? rgba[previous + x] : 0;
      const upperLeft = y && x >= 4 ? rgba[previous + x - 4] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      if (filter === 2) predictor = up;
      if (filter === 3) predictor = (left + up) >> 1;
      if (filter === 4) {
        const p = left + up - upperLeft;
        const a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - upperLeft);
        predictor = a <= b && a <= c ? left : b <= c ? up : upperLeft;
      }
      rgba[row + x] = (scanlines[cursor++] + predictor) & 255;
    }
  }
  return { width, height, rgba };
}

function seedHash(x, y) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return (h ^ h >>> 16) >>> 0;
}

export function buildClouds({ width, height, rgba }) {
  const count = width * height;
  const positions = new Float32Array(count * 3);
  const colors = new Uint8Array(count * 3);
  const movingPositions = [], movingColors = [], kinds = [], strengths = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const n = y * width + x, src = n * 4, dst = n * 3;
      const red = rgba[src], green = rgba[src + 1], blue = rgba[src + 2];
      positions[dst] = x + .5; positions[dst + 1] = y + .5; positions[dst + 2] = 0;
      colors[dst] = red; colors[dst + 1] = green; colors[dst + 2] = blue;
      const vegetation = Math.max(
        clamp((green - blue - 21) / 40) * clamp((green - red + 2) / 30),
        clamp((Math.min(red, green) - blue - 32) / 60) * clamp((red - 70) / 65)
      );
      const water = clamp((29 - Math.abs(green - blue)) / 20) *
        clamp((37 - Math.abs(green - red)) / 24) * (1 - vegetation);
      const hash = seedHash(x, y);
      const kind = vegetation > .26 && hash % 3 === 0 ? 1 : water > .48 && hash % 11 === 0 ? 2 : 0;
      if (kind) {
        movingPositions.push(x + .5, y + .5, .01);
        movingColors.push(red, green, blue);
        kinds.push(kind);
        strengths.push(Math.round(255 * (kind === 1 ? vegetation : water)));
      }
    }
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  base.setAttribute('color', new THREE.Uint8BufferAttribute(colors, 3, true));
  const overlay = new THREE.BufferGeometry();
  overlay.setAttribute('position', new THREE.BufferAttribute(new Float32Array(movingPositions), 3));
  overlay.setAttribute('color', new THREE.Uint8BufferAttribute(new Uint8Array(movingColors), 3, true));
  overlay.setAttribute('aKind', new THREE.Uint8BufferAttribute(new Uint8Array(kinds), 1));
  overlay.setAttribute('aStrength', new THREE.Uint8BufferAttribute(new Uint8Array(strengths), 1, true));
  return { base, overlay, count, animatedCount: kinds.length };
}

export const baseMaterial = new THREE.RawShaderMaterial({
  vertexShader: `precision highp float;
    attribute vec3 position, color;
    uniform mat4 projectionMatrix, modelViewMatrix;
    varying vec3 vRGB;
    void main() { vRGB = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = 1.; }`,
  fragmentShader: `precision highp float;
    varying vec3 vRGB;
    void main() { gl_FragColor = vec4(vRGB, 1.); }`,
  depthTest: false, depthWrite: false
});

export function overlayMaterial() {
  return new THREE.RawShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmplitude: { value: 4.8 } },
    vertexShader: `precision highp float;
      attribute vec3 position, color;
      attribute float aKind, aStrength;
      uniform mat4 projectionMatrix, modelViewMatrix;
      uniform float uTime, uAmplitude;
      varying vec3 vRGB; varying float vAlpha;
      void main() {
        vec3 p = position;
        float phase = p.x * .018 + p.y * .004;
        if (aKind < 1.5) {
          float wave = sin(uTime * .95 - phase + sin(p.y * .011) * .55);
          float gust = pow(max(0., sin(uTime * .46 - p.x * .011)), 2.);
          float shift = uAmplitude * aStrength * (.4 * wave + .6 * gust);
          p.x += shift;
          p.y += shift * .14;
          vRGB = color * (1. + .025 * wave);
          vAlpha = .72;
        } else {
          float shimmer = sin(uTime * 2.1 + p.x * .07 + p.y * .022);
          vRGB = min(color * (1. + .085 * shimmer), vec3(1.));
          vAlpha = .46 * ( .65 + .35 * abs(shimmer));
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
        gl_PointSize = 1.;
      }`,
    fragmentShader: `precision highp float;
      varying vec3 vRGB; varying float vAlpha;
      void main() { gl_FragColor = vec4(vRGB, vAlpha); }`,
    transparent: true, depthTest: false, depthWrite: false
  });
}

export async function mount(element, { frame = 'cover', isCurrent = () => true } = {}) {
  const response = await fetch(sourceURL);
  if (!response.ok) throw new Error(`Image download failed (${response.status})`);
  const source = await decodePNG(new Uint8Array(await response.arrayBuffer()));
  if (!isCurrent()) throw new Error('Cancelled image-splat mount');
  const { base, overlay, count, animatedCount } = buildClouds(source);
  if (!isCurrent()) { base.dispose(); overlay.dispose(); throw new Error('Cancelled image-splat mount'); }
  const scene = new THREE.Scene();
  const basePoints = new THREE.Points(base, baseMaterial);
  basePoints.frustumCulled = false;
  const movingMaterial = overlayMaterial();
  const movingPoints = new THREE.Points(overlay, movingMaterial);
  movingPoints.frustumCulled = false;
  scene.add(basePoints, movingPoints);
  const camera = new THREE.OrthographicCamera(0, source.width, 0, source.height, .1, 10);
  camera.position.set(0, 0, 1);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
  renderer.setPixelRatio(1);
  renderer.setSize(source.width, source.height, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.imageRendering = 'pixelated';
  element.replaceChildren(canvas);
  element.setAttribute('data-image-splats', '');
  let framing = frame === 'cover' ? 'cover' : 'fit';
  function updateFrame() {
    element.dataset.frame = framing;
    canvas.style.width = framing === 'cover' ? '100%' : 'auto';
    canvas.style.height = '100%';
    canvas.style.objectFit = framing === 'cover' ? 'cover' : 'contain';
  }
  updateFrame();
  // Verify that the immobile foundation still reproduces every source RGB value.
  movingPoints.visible = false;
  renderer.render(scene, camera);
  const gl = renderer.getContext();
  const pixels = new Uint8Array(source.width * source.height * 4);
  gl.finish();
  gl.readPixels(0, 0, source.width, source.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  let baseMismatch = 0;
  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const a = (y * source.width + x) * 4;
      const b = ((source.height - 1 - y) * source.width + x) * 4;
      if (source.rgba[a] !== pixels[b] || source.rgba[a + 1] !== pixels[b + 1] ||
          source.rgba[a + 2] !== pixels[b + 2]) baseMismatch++;
    }
  }
  element.dataset.baseMismatch = String(baseMismatch);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reducedMotion.matches, frameId = 0, startTime = 0, elapsed = 0, disposed = false, lastDraw = 0;
  movingPoints.visible = playing;
  function draw(now) {
    if (disposed || !playing) return;
    if (lastDraw && now - lastDraw < 32) { frameId = requestAnimationFrame(draw); return; }
    lastDraw = now;
    if (!startTime) startTime = now - elapsed * 1000;
    elapsed = (now - startTime) / 1000;
    movingMaterial.uniforms.uTime.value = elapsed;
    renderer.render(scene, camera);
    frameId = requestAnimationFrame(draw);
  }
  function setPlaying(value) {
    playing = Boolean(value);
    cancelAnimationFrame(frameId);
    if (playing) {
      startTime = 0; lastDraw = 0;
      frameId = requestAnimationFrame(draw);
    } else {
      movingPoints.visible = false;
      renderer.render(scene, camera);
    }
    if (playing) movingPoints.visible = true;
  }
  if (playing) frameId = requestAnimationFrame(draw);
  else { movingPoints.visible = false; renderer.render(scene, camera); }
  return {
    count, animatedCount, baseMismatch,
    setFrame(value) { framing = value === 'cover' ? 'cover' : 'fit'; updateFrame(); },
    setPlaying,
    get playing() { return playing; },
    destroy() {
      disposed = true; cancelAnimationFrame(frameId);
      base.dispose(); overlay.dispose(); movingMaterial.dispose();
      renderer.dispose(); canvas.remove();
      element.removeAttribute('data-image-splats');
      element.removeAttribute('data-frame');
      element.removeAttribute('data-base-mismatch');
    }
  };
}
