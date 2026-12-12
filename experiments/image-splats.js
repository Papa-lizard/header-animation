import * as THREE from '../vendor/three.module.js';

const sourceURL = '../assets/reference-landscape.png';
const metrics = document.getElementById('metrics');

function readU32(view, offset) { return view.getUint32(offset, false); }

// Decode this source PNG's raw, unmodified 8-bit RGBA samples from its binary IDAT
// stream. Canvas getImageData would measure browser color conversion instead.
async function decodeOriginalPNG(bytes) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((v, i) => bytes[i] === v)) throw new Error('Not a PNG file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8, width, height;
  const idat = [];
  while (offset + 12 <= bytes.length) {
    const length = readU32(view, offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const start = offset + 8;
    if (start + length + 4 > bytes.length) throw new Error('Truncated PNG chunk');
    if (type === 'IHDR') {
      width = readU32(view, start);
      height = readU32(view, start + 4);
      const bitDepth = bytes[start + 8], colorType = bytes[start + 9];
      if (bitDepth !== 8 || colorType !== 6 || bytes[start + 12] !== 0) {
        throw new Error('This experiment expects a non-interlaced 8-bit RGBA PNG');
      }
    }
    if (type === 'IDAT') idat.push(bytes.subarray(start, start + length));
    offset = start + length + 4;
    if (type === 'IEND') break;
  }
  if (!width || !height || !idat.length) throw new Error('PNG is missing IHDR or IDAT');
  const deflated = new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'));
  const scanlines = new Uint8Array(await new Response(deflated).arrayBuffer());
  const stride = width * 4;
  if (scanlines.length !== height * (stride + 1)) throw new Error('Unexpected PNG scanline length');
  const rgba = new Uint8Array(height * stride);
  let cursor = 0;
  for (let y = 0; y < height; y++) {
    const filter = scanlines[cursor++];
    if (filter > 4) throw new Error(`Unknown PNG filter: ${filter}`);
    const row = y * stride, previous = row - stride;
    for (let x = 0; x < stride; x++) {
      const value = scanlines[cursor++];
      const left = x >= 4 ? rgba[row + x - 4] : 0;
      const up = y ? rgba[previous + x] : 0;
      const upperLeft = y && x >= 4 ? rgba[previous + x - 4] : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      if (filter === 2) predictor = up;
      if (filter === 3) predictor = Math.floor((left + up) / 2);
      if (filter === 4) {
        const p = left + up - upperLeft;
        const a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - upperLeft);
        predictor = a <= b && a <= c ? left : b <= c ? up : upperLeft;
      }
      rgba[row + x] = (value + predictor) & 255;
    }
  }
  return { width, height, rgba };
}

function createSplats({ width, height, rgba }) {
  const pixels = width * height;
  const positions = new Float32Array(pixels * 3);
  const colors = new Uint8Array(pixels * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const n = y * width + x;
      const src = n * 4, dst = n * 3;
      if (rgba[src + 3] !== 255) throw new Error('Source has transparency; this flat opaque test cannot represent it exactly');
      positions[dst] = x + .5;
      positions[dst + 1] = y + .5;
      positions[dst + 2] = 0;
      colors[dst] = rgba[src];
      colors[dst + 1] = rgba[src + 1];
      colors[dst + 2] = rgba[src + 2];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Uint8BufferAttribute(colors, 3, true));
  const material = new THREE.RawShaderMaterial({
    vertexShader: `precision highp float;
      attribute vec3 position; attribute vec3 color;
      uniform mat4 projectionMatrix, modelViewMatrix;
      varying vec3 vRGB;
      void main() {
        vRGB = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 1.0;
      }`,
    fragmentShader: `precision highp float;
      varying vec3 vRGB;
      void main() { gl_FragColor = vec4(vRGB, 1.0); }`,
    depthTest: false, depthWrite: false, transparent: false
  });
  const scene = new THREE.Scene();
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  const camera = new THREE.OrthographicCamera(0, width, 0, height, .1, 10);
  camera.position.set(0, 0, 1);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.domElement.style.imageRendering = 'pixelated';
  document.getElementById('rendered').appendChild(renderer.domElement);
  renderer.render(scene, camera);
  return { renderer, geometry, material, pixels };
}

function comparePixels(source, renderer) {
  const { width, height, rgba } = source;
  const gl = renderer.getContext();
  gl.finish();
  const output = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, output);
  const error = gl.getError();
  if (error !== gl.NO_ERROR) throw new Error(`WebGL readPixels failed (error ${error})`);
  let differentPixels = 0, differentChannels = 0, sumAbsoluteError = 0, maxError = 0, alphaDifferences = 0;
  const heat = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = ((height - 1 - y) * width + x) * 4; // WebGL readPixels is bottom-up.
      let mismatch = false;
      for (let c = 0; c < 3; c++) {
        const delta = Math.abs(rgba[src + c] - output[dst + c]);
        if (delta) { mismatch = true; differentChannels++; }
        sumAbsoluteError += delta;
        maxError = Math.max(maxError, delta);
      }
      if (rgba[src + 3] !== output[dst + 3]) alphaDifferences++;
      if (mismatch) {
        differentPixels++;
        heat[src] = 255; heat[src + 3] = 255;
      }
    }
  }
  if (differentPixels) {
    const canvas = document.getElementById('difference-map');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').putImageData(new ImageData(heat, width, height), 0, 0);
    document.getElementById('difference').hidden = false;
  }
  return { differentPixels, differentChannels, sumAbsoluteError, maxError, alphaDifferences,
    meanAbsoluteError: sumAbsoluteError / (width * height * 3) };
}

async function run() {
  const response = await fetch(sourceURL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Could not read source PNG (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const source = await decodeOriginalPNG(bytes);
  const image = document.getElementById('original');
  image.width = source.width; image.height = source.height;
  document.querySelectorAll('.frame, figure, img, canvas').forEach(element => {
    if (element.classList.contains('frame') || element.tagName === 'FIGURE') element.style.width = `${source.width}px`;
    if (element.classList.contains('frame')) element.style.height = `${source.height}px`;
    if (element.tagName === 'IMG' || element.tagName === 'CANVAS') {
      element.style.width = `${source.width}px`; element.style.height = `${source.height}px`;
    }
  });
  const { renderer, pixels } = createSplats(source);
  const result = comparePixels(source, renderer);
  const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = [...sha].map(n => n.toString(16).padStart(2, '0')).join('');
  metrics.dataset.result = result.differentPixels || result.alphaDifferences ? 'fail' : 'pass';
  metrics.innerHTML = `<span><strong>${source.width} × ${source.height}</strong> source pixels</span>
    <span><strong>${pixels.toLocaleString()}</strong> 1px splats</span>
    <span><strong>${result.differentPixels.toLocaleString()}</strong> RGB-mismatched pixels</span>
    <span><strong>${result.differentChannels.toLocaleString()}</strong> mismatched channels</span>
    <span><strong>${result.alphaDifferences}</strong> alpha mismatches</span>
    <span><strong>${result.meanAbsoluteError.toFixed(6)}</strong> mean absolute RGB error</span>
    <span><strong>${result.maxError}</strong> maximum channel error</span>
    <span title="SHA-256 of original PNG bytes">Source SHA-256: <code>${hash}</code></span>`;
  window.imageSplatComparison = { ...result, width: source.width, height: source.height, points: pixels, sha256: hash };
}
run().catch(error => {
  console.error(error);
  metrics.dataset.result = 'fail';
  metrics.innerHTML = `<span class="error">Experiment unavailable: ${error.message}</span>`;
});
