// Shared pure circular LED matrix renderer (supports 384x128, 768x256, etc.).
// No cabinet bezel, module seams, vignette, or outer glow — purely crisp circular LED dots.
window.LedGrid = (() => {
  'use strict';

  function parseHex(hex) {
    const h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }

  function create(canvas, options = {}) {
    const cols = options.cols || 384;
    const rows = options.rows || 128;
    const bgHex = options.bg || '#000000';
    const offHex = options.off || '#0c0d10';
    const bgRgb = parseHex(bgHex);
    const offRgb = parseHex(offHex);

    const ctx = canvas.getContext('2d');
    const offGrid = document.createElement('canvas');
    const offGridCtx = offGrid.getContext('2d');
    const rawCanvas = document.createElement('canvas');
    const rawCtx = rawCanvas.getContext('2d');
    const litCanvas = document.createElement('canvas');
    const litCtx = litCanvas.getContext('2d');
    const diodeMask = document.createElement('canvas');
    const diodeMaskCtx = diodeMask.getContext('2d');

    rawCanvas.width = cols;
    rawCanvas.height = rows;

    const lum = new Float32Array(cols * rows);
    const rgb = new Uint8Array(cols * rows * 3);
    const rawImage = rawCtx.createImageData(cols, rows);

    let sizeKey = '';
    let gridW = cols;
    let gridH = rows;
    let offsetX = 0;
    let offsetY = 0;

    // Build exact anti-aliased circular LED dots & aperture mask in one fast pass
    // (scales effortlessly to 768x256 = 196,608 LEDs without Canvas2D path overhead).
    function syncSize(w, h) {
      const key = `${w}:${h}`;
      if (key === sizeKey) return false;
      sizeKey = key;

      const pitch = Math.min(w / cols, h / rows);
      gridW = Math.max(1, Math.round(cols * pitch));
      gridH = Math.max(1, Math.round(rows * pitch));
      const stepX = gridW / cols;
      const stepY = gridH / rows;
      offsetX = Math.round((w - gridW) * 0.5);
      offsetY = Math.round((h - gridH) * 0.5);
      const ledRadius = Math.max(0.45, Math.min(stepX, stepY) * 0.38);

      offGrid.width = w;
      offGrid.height = h;
      litCanvas.width = gridW;
      litCanvas.height = gridH;
      diodeMask.width = gridW;
      diodeMask.height = gridH;

      offGridCtx.fillStyle = bgHex;
      offGridCtx.fillRect(0, 0, w, h);

      const maskImg = diodeMaskCtx.createImageData(gridW, gridH);
      const mData = maskImg.data;
      const offImg = offGridCtx.createImageData(gridW, gridH);
      const oData = offImg.data;

      // Precompute squared horizontal offset from nearest LED column center for every screen x.
      const dx2 = new Float32Array(gridW);
      for (let x = 0; x < gridW; x++) {
        const fx = ((x + 0.5) / stepX) % 1 - 0.5;
        const d = fx * stepX;
        dx2[x] = d * d;
      }

      const outerEdge = ledRadius + 0.5;
      const outerEdge2 = outerEdge * outerEdge;
      const bgR = bgRgb[0], bgG = bgRgb[1], bgB = bgRgb[2];
      const dr = offRgb[0] - bgR, dg = offRgb[1] - bgG, db = offRgb[2] - bgB;

      for (let y = 0; y < gridH; y++) {
        const fy = ((y + 0.5) / stepY) % 1 - 0.5;
        const dy = fy * stepY;
        const dy2 = dy * dy;
        let idx = y * gridW * 4;

        for (let x = 0; x < gridW; x++, idx += 4) {
          const d2 = dx2[x] + dy2;
          if (d2 >= outerEdge2) {
            oData[idx] = bgR;
            oData[idx + 1] = bgG;
            oData[idx + 2] = bgB;
            oData[idx + 3] = 255;
            mData[idx + 3] = 0;
            continue;
          }
          const dist = Math.sqrt(d2);
          const cov = Math.min(1, outerEdge - dist);
          oData[idx] = Math.round(bgR + dr * cov);
          oData[idx + 1] = Math.round(bgG + dg * cov);
          oData[idx + 2] = Math.round(bgB + db * cov);
          oData[idx + 3] = 255;

          mData[idx] = 255;
          mData[idx + 1] = 255;
          mData[idx + 2] = 255;
          mData[idx + 3] = Math.round(cov * 255);
        }
      }

      offGridCtx.putImageData(offImg, offsetX, offsetY);
      diodeMaskCtx.putImageData(maskImg, 0, 0);
      return true;
    }

    function flush() {
      rawCtx.putImageData(rawImage, 0, 0);

      litCtx.globalCompositeOperation = 'source-over';
      litCtx.clearRect(0, 0, gridW, gridH);
      litCtx.imageSmoothingEnabled = false;
      litCtx.drawImage(rawCanvas, 0, 0, gridW, gridH);
      litCtx.globalCompositeOperation = 'destination-in';
      litCtx.drawImage(diodeMask, 0, 0);

      ctx.drawImage(offGrid, 0, 0);
      ctx.drawImage(litCanvas, offsetX, offsetY);
    }

    function renderMonochrome(gain = 0.27, gamma = 1.38) {
      const rgba = rawImage.data;
      const count = cols * rows;
      for (let p = 0, di = 0; p < count; p++, di += 4) {
        const d = lum[p];
        if (d <= 0.05) {
          rgba[di] = 0;
          rgba[di + 1] = 0;
          rgba[di + 2] = 0;
          rgba[di + 3] = 0;
          continue;
        }
        const t = 1 - Math.exp(-d * gain);
        const v = Math.min(255, Math.round(Math.pow(t, gamma) * 255));
        if (v < 8) {
          rgba[di] = 0;
          rgba[di + 1] = 0;
          rgba[di + 2] = 0;
          rgba[di + 3] = 0;
          continue;
        }
        rgba[di] = v;
        rgba[di + 1] = v;
        rgba[di + 2] = v;
        rgba[di + 3] = 255;
      }
      flush();
    }

    // Linear 0..1 brightness rendering for crisp star dots without exponential compression.
    function renderLinear() {
      const rgba = rawImage.data;
      const count = cols * rows;
      for (let p = 0, di = 0; p < count; p++, di += 4) {
        const d = lum[p];
        if (d <= 0.02) {
          rgba[di] = 0;
          rgba[di + 1] = 0;
          rgba[di + 2] = 0;
          rgba[di + 3] = 0;
          continue;
        }
        const v = Math.min(255, Math.round(d * 255));
        rgba[di] = v;
        rgba[di + 1] = v;
        rgba[di + 2] = v;
        rgba[di + 3] = 255;
      }
      flush();
    }

    function renderRgb() {
      const rgba = rawImage.data;
      const count = cols * rows;
      for (let p = 0, si = 0, di = 0; p < count; p++, si += 3, di += 4) {
        const r = rgb[si], g = rgb[si + 1], b = rgb[si + 2];
        rgba[di] = r;
        rgba[di + 1] = g;
        rgba[di + 2] = b;
        rgba[di + 3] = (r | g | b) ? 255 : 0;
      }
      flush();
    }

    // Draw an external cols x rows canvas (e.g. a WebGL shader buffer) directly through the circular LED mask.
    function renderCanvas(sourceCanvas) {
      litCtx.globalCompositeOperation = 'source-over';
      litCtx.clearRect(0, 0, gridW, gridH);
      litCtx.imageSmoothingEnabled = false;
      litCtx.drawImage(sourceCanvas, 0, 0, gridW, gridH);
      litCtx.globalCompositeOperation = 'destination-in';
      litCtx.drawImage(diodeMask, 0, 0);

      ctx.drawImage(offGrid, 0, 0);
      ctx.drawImage(litCanvas, offsetX, offsetY);
    }

    return { cols, rows, lum, rgb, syncSize, renderMonochrome, renderLinear, renderRgb, renderCanvas };
  }

  return { create };
})();
