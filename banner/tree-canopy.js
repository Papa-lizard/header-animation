// A worm's-eye botanical canopy banner inspired by "Stylized tree branches" on the Paper canvas.
// Lush, tightly packed multi-puff tree crowns frame an organic convex sky clearing with thin
// meandering crown-shyness rivers, radiating gouache brushwork, and curving striated trunks.
// Behind the canopy, a Strata-style dual-layer drifting FBM cloud & mist shader animates the sky.
window.ArtEngine.register('tree-canopy', {
  create({ canvas }) {
    const ctx = canvas.getContext('2d');
    const canopyCanvas = document.createElement('canvas');
    const canopyCtx = canopyCanvas.getContext('2d');
    const sdfCanvas = document.createElement('canvas');
    const sdfCtx = sdfCanvas.getContext('2d');
    const skyCanvas = document.createElement('canvas');

    const TAU = Math.PI * 2;
    let cacheKey = '';
    let variation = 0;
    let scene = null;

    // Strata's seamless dual-layer drift periods & half-cycle phase offsets:
    // each layer resets while faded out, so clouds morph and drift endlessly without jumping.
    const PERIODS = [90, 90, 140, 140];
    const SHIFTS = [0, 0.5, 0, 0.5];
    const WIND = 18;           // world px/s for the main drifting cloud bank
    const MIST_DRIFT = 11.5;   // world px/s for the slower wispy mist layer

    const palettes = {
      light: {
        // Fresh, clean sunlit sky-blue with pure luminous cream-white drifting Strata cloud light
        // (zero greyscale shading) + Strata's passing cloud-shadow & sunbreak over the canopy.
        skyBase: [0.804, 0.902, 0.961],    // #cde6f5 clean airy daylight sky blue
        cloudWhite: [1.0, 0.996, 0.969],   // #fffef7 pure sunlit warm-white cloud veil
        sunGlow: [1.0, 0.992, 0.945],      // #fffdf1 soft golden sunbreak
        paper: [0.992, 0.984, 0.941],      // #fdfbf0 reference paper tone for Strata ambient()
        // Canopy palette (preserved untouched).
        rimRgb: [223, 229, 154],
        lightRgb: [181, 202, 104],
        midRgb: [114, 150, 64],
        deepRgb: [72, 108, 42],
        shadowRgb: [49, 77, 29],
        strokeMid: '#587c31',
        strokeDeep: '#35531f',
        strokeDark: '#263e16',
        strokeLight: '#ccd780',
        twig: '#292214',
        barkDark: '#292114',
        barkMid: '#4c3e24',
        barkGrain: '#77673e',
        barkHighlight: '#968656'
      },
      dark: {
        // Clean twilight navy matching the site's dark theme (--background-color: #1b3156),
        // with soft luminous moonlit blue cloud veils (zero dirty greyscale noise).
        skyBase: [0.106, 0.192, 0.337],    // #1b3156 clean dark theme navy sky
        cloudWhite: [0.275, 0.431, 0.631], // #466ea1 soft luminous twilight blue cloud veil
        sunGlow: [0.380, 0.545, 0.745],    // #618bbe gentle moonlit glow
        paper: [0.106, 0.192, 0.337],
        rimRgb: [104, 138, 114],
        lightRgb: [74, 112, 86],
        midRgb: [46, 80, 60],
        deepRgb: [29, 57, 43],
        shadowRgb: [18, 38, 29],
        strokeMid: '#294a38',
        strokeDeep: '#1a3427',
        strokeDark: '#0f2119',
        strokeLight: '#6e947a',
        twig: '#0e1412',
        barkDark: '#0e1413',
        barkMid: '#1e2722',
        barkGrain: '#3c4a40',
        barkHighlight: '#556658'
      }
    };

    function random(seed) {
      let n = (seed + 1) | 0;
      return () => {
        n = (n + 0x6d2b79f5) | 0;
        let t = Math.imul(n ^ (n >>> 15), 1 | n);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function rgba(hex, alpha) {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return `rgba(${r},${g},${b},${alpha})`;
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function smoothstep(lo, hi, x) {
      const t = clamp((x - lo) / (hi - lo), 0, 1);
      return t * t * (3 - 2 * t);
    }

    function lerpRgb(a, b, t) {
      return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t
      ];
    }

    function hash2(ix, iy, seed) {
      let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    function noise2(x, y, seed) {
      const ix = Math.floor(x), iy = Math.floor(y);
      let fx = x - ix, fy = y - iy;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy, seed);
      const b = hash2(ix + 1, iy, seed);
      const c = hash2(ix, iy + 1, seed);
      const d = hash2(ix + 1, iy + 1, seed);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }

    // Smooth-min for plump organic union of rounded puffs within a single tree crown.
    function smin(a, b, k) {
      const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
      return b * (1 - h) + a * h - k * h * (1 - h);
    }

    // ---- Strata-style WebGL drifting FBM cloud sky (with identical 2D fallback) ----

    const VERT_SRC = `
      attribute vec2 a_pos;
      void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
    `;

    // Ported directly from Strata's drifting FBM noise & ambient() cloud-light atmosphere.
    // Clean sunlit sky-blue with pure luminous white clouds behind the canopy (zero grey blobs),
    // plus Strata's subtle drifting cloud-shadow & sunbreak sweeping gently across the canopy.
    const FRAG_SRC = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif

      uniform vec2 u_res;
      uniform vec2 u_clear;
      uniform vec2 u_seed;
      uniform vec4 u_off;
      uniform vec2 u_mix;
      uniform float u_dark;
      uniform vec3 u_skyBase, u_cloudWhite, u_sunGlow, u_paper;
      uniform sampler2D u_canopy;

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * .1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(
          mix(hash(i), hash(i + vec2(1., 0.)), f.x),
          mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        return .5 * vnoise(p) + .3 * vnoise(p * 2.03 + 7.1) + .2 * vnoise(p * 4.1 + 3.3);
      }

      // Strata's variance-preserving dual-layer drifting FBM noise.
      float drifting(vec2 p, float a, float b, float w, float size) {
        float na = fbm(vec2(p.x - a, p.y) / size);
        float nb = fbm(vec2(p.x - b, p.y) / size + vec2(17.3, 9.1));
        return (mix(na, nb, w) - .5) / sqrt(w * w + (1. - w) * (1. - w)) + .5;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        vec2 frag = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
        vec2 wp = vec2(frag.x, frag.y) + u_seed;

        // Strata's two drifting layers: broad luminous clouds & soft wispy sky mist.
        float c = drifting(vec2(wp.x, wp.y * 1.7), u_off.x, u_off.y, u_mix.x, 190.);
        float wisp = drifting(vec2(wp.x, wp.y * 4.2), u_off.z, u_off.w, u_mix.y, 155.);

        // Clean blue sky with pure white/luminous drifting cloud veils (never greyscale smudges).
        float cloudVeil = smoothstep(.42, .68, c);
        float mistVeil = smoothstep(.48, .72, wisp) * .45;
        float dClear = length((frag - u_clear) / max(u_res.y * .85, 1.));
        float glow = (1. - smoothstep(0., 1.2, dClear)) * .22;

        vec3 sky = mix(u_skyBase, u_cloudWhite, clamp(cloudVeil * .82 + mistVeil * .42, 0., 1.));
        sky = mix(sky, u_sunGlow, glow * (1. - cloudVeil * .4));

        // Sample the untouched pre-painted tree canopy (flipped Y for canvas->WebGL texture).
        vec4 tree = texture2D(u_canopy, vec2(uv.x, 1. - uv.y));

        // Apply Strata's signature subtle passing cloud-shadow & sunlit break to the canopy light.
        float signDir = u_dark > .5 ? -.55 : 1.;
        float shade = (smoothstep(.5, .62, c) * .16 - (1. - smoothstep(.36, .48, c)) * .11) * signDir;
        vec3 d = tree.rgb - u_paper;
        vec3 litTree = u_paper + d * (1. + shade);
        if (u_dark < .5) {
          litTree = mix(litTree, litTree * vec3(.88, .92, .98), max(shade, 0.) * .75);
        }
        litTree = clamp(litTree, 0., 1.);

        vec3 outCol = mix(sky, litTree, tree.a);
        gl_FragColor = vec4(outCol, 1.);
      }
    `;

    function initSkyRenderer() {
      let gl = null;
      try {
        gl = skyCanvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
      } catch (e) {
        gl = null;
      }

      if (gl) {
        const compile = (type, src) => {
          const sh = gl.createShader(type);
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            gl.deleteShader(sh);
            return null;
          }
          return sh;
        };
        const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
        const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
        if (vs && fs) {
          const prog = gl.createProgram();
          gl.attachShader(prog, vs);
          gl.attachShader(prog, fs);
          gl.linkProgram(prog);
          if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
            const loc = gl.getAttribLocation(prog, 'a_pos');
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

            const tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

            const u = {};
            for (const name of ['res', 'clear', 'seed', 'off', 'mix', 'dark', 'skyBase', 'cloudWhite', 'sunGlow', 'paper', 'canopy']) {
              u[name] = gl.getUniformLocation(prog, 'u_' + name);
            }

            return {
              kind: 'webgl',
              compositesCanopy: true,
              uploadCanopy(sourceCanvas) {
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, tex);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
              },
              render(w, h, clearX, clearY, palette, air, seedOffset, darkMode) {
                if (skyCanvas.width !== w || skyCanvas.height !== h) {
                  skyCanvas.width = w;
                  skyCanvas.height = h;
                }
                gl.viewport(0, 0, w, h);
                gl.useProgram(prog);
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, tex);
                gl.uniform1i(u.canopy, 0);
                gl.uniform2f(u.res, w, h);
                gl.uniform2f(u.clear, clearX, clearY);
                gl.uniform2f(u.seed, seedOffset.x, seedOffset.y);
                gl.uniform4f(u.off, air.off[0], air.off[1], air.off[2], air.off[3]);
                gl.uniform2f(u.mix, air.mix[0], air.mix[1]);
                gl.uniform1f(u.dark, darkMode ? 1 : 0);
                gl.uniform3fv(u.skyBase, palette.skyBase);
                gl.uniform3fv(u.cloudWhite, palette.cloudWhite);
                gl.uniform3fv(u.sunGlow, palette.sunGlow);
                gl.uniform3fv(u.paper, palette.paper);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
              },
              destroy() {
                gl.deleteTexture(tex);
                gl.deleteProgram(prog);
                gl.deleteShader(vs);
                gl.deleteShader(fs);
                gl.deleteBuffer(buf);
              }
            };
          }
        }
      }

      // Canvas 2D fallback using the exact same clean sky + pure white Strata drifting clouds.
      const sky2d = skyCanvas.getContext('2d');
      let img = null;
      let lastRender = -Infinity;

      function glHash(px, py) {
        let p3x = (px * 0.1031) % 1; if (p3x < 0) p3x += 1;
        let p3y = (py * 0.1031) % 1; if (p3y < 0) p3y += 1;
        let p3z = p3x;
        const d = p3x * (p3y + 33.33) + p3y * (p3z + 33.33) + p3z * (p3x + 33.33);
        p3x += d; p3y += d; p3z += d;
        const r = ((p3x + p3y) * p3z) % 1;
        return r < 0 ? r + 1 : r;
      }

      function vnoise(px, py) {
        const ix = Math.floor(px), iy = Math.floor(py);
        let fx = px - ix, fy = py - iy;
        fx = fx * fx * (3 - 2 * fx);
        fy = fy * fy * (3 - 2 * fy);
        const a = glHash(ix, iy), b = glHash(ix + 1, iy);
        const c = glHash(ix, iy + 1), d = glHash(ix + 1, iy + 1);
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
      }

      function fbm(px, py) {
        return 0.5 * vnoise(px, py)
          + 0.3 * vnoise(px * 2.03 + 7.1, py * 2.03 + 7.1)
          + 0.2 * vnoise(px * 4.1 + 3.3, py * 4.1 + 3.3);
      }

      function drifting(px, py, a, b, wMix, size) {
        const na = fbm((px - a) / size, py / size);
        const nb = fbm((px - b) / size + 17.3, py / size + 9.1);
        return ((na + (nb - na) * wMix) - 0.5) / Math.sqrt(wMix * wMix + (1 - wMix) * (1 - wMix)) + 0.5;
      }

      return {
        kind: '2d',
        compositesCanopy: false,
        uploadCanopy() {},
        render(w, h, clearX, clearY, palette, air, seedOffset, darkMode, seconds, force) {
          const sw = Math.max(1, Math.ceil(w / 4));
          const sh = Math.max(1, Math.ceil(h / 4));
          const resized = skyCanvas.width !== sw || skyCanvas.height !== sh;
          if (!force && !resized && seconds !== undefined && seconds - lastRender < 1 / 24 && lastRender <= seconds) {
            return;
          }
          lastRender = seconds ?? 0;
          if (resized) {
            skyCanvas.width = sw;
            skyCanvas.height = sh;
            img = sky2d.createImageData(sw, sh);
          }
          const data = img.data;
          const base = palette.skyBase, white = palette.cloudWhite, sun = palette.sunGlow;
          const invClear = 1 / Math.max(h * 0.85, 1);

          for (let sy = 0; sy < sh; sy++) {
            const fy = (sy + 0.5) * 4;
            for (let sx = 0; sx < sw; sx++) {
              const fx = (sx + 0.5) * 4;
              const wpx = fx + seedOffset.x;
              const wpy = fy + seedOffset.y;

              const c = drifting(wpx, wpy * 1.7, air.off[0], air.off[1], air.mix[0], 190);
              const wisp = drifting(wpx, wpy * 4.2, air.off[2], air.off[3], air.mix[1], 155);

              const cloudVeil = smoothstep(0.42, 0.68, c);
              const mistVeil = smoothstep(0.48, 0.72, wisp) * 0.45;
              const dClear = Math.hypot(fx - clearX, fy - clearY) * invClear;
              const glow = (1 - smoothstep(0, 1.2, dClear)) * 0.22;

              const cm = clamp(cloudVeil * 0.82 + mistVeil * 0.42, 0, 1);
              let r = base[0] + (white[0] - base[0]) * cm;
              let g = base[1] + (white[1] - base[1]) * cm;
              let b = base[2] + (white[2] - base[2]) * cm;

              const gm = glow * (1 - cloudVeil * 0.4);
              r += (sun[0] - r) * gm; g += (sun[1] - g) * gm; b += (sun[2] - b) * gm;

              const idx = (sy * sw + sx) * 4;
              data[idx] = clamp(Math.round(r * 255), 0, 255);
              data[idx + 1] = clamp(Math.round(g * 255), 0, 255);
              data[idx + 2] = clamp(Math.round(b * 255), 0, 255);
              data[idx + 3] = 255;
            }
          }
          sky2d.putImageData(img, 0, 0);
        },
        destroy() {}
      };
    }

    const skyRenderer = initSkyRenderer();

    // Compute Strata's continuous dual-layer offsets & blend weights from elapsed seconds.
    function computeAir(time) {
      const winds = [WIND, WIND, MIST_DRIFT, MIST_DRIFT];
      const off = [0, 0, 0, 0];
      const phase = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        phase[i] = ((time / PERIODS[i] + SHIFTS[i]) % 1 + 1) % 1;
        off[i] = winds[i] * phase[i] * PERIODS[i];
      }
      return {
        off,
        mix: [Math.abs(2 * phase[0] - 1), Math.abs(2 * phase[2] - 1)]
      };
    }

    // ---- Tree canopy design (preserved untouched) ----

    function buildLayout(w, h, rng) {
      const clearX = w * 0.50 + (rng() - 0.5) * w * 0.025;
      const clearY = h * 0.50 + (rng() - 0.5) * h * 0.03;
      const clearR = clamp(Math.min(w * 0.082, h * 0.195), 50, 92);
      const flightAngle = -0.34 + (rng() - 0.5) * 0.18;

      const dirX = Math.cos(flightAngle), dirY = Math.sin(flightAngle);

      const clearPockets = [
        { x: clearX, y: clearY, r: clearR * 0.92 },
        { x: clearX - dirX * clearR * 0.44, y: clearY - dirY * clearR * 0.44, r: clearR * 0.62 },
        { x: clearX + dirX * clearR * 0.48, y: clearY + dirY * clearR * 0.48, r: clearR * 0.58 }
      ];

      function distToClearing(x, y) {
        let best = 1e9;
        for (const p of clearPockets) {
          const d = Math.hypot(x - p.x, y - p.y) - p.r;
          if (d < best) best = d;
        }
        return best;
      }

      const spacing = clamp(Math.min(w * 0.18, h * 0.43), 152, 212);
      const rawCenters = [];

      function canPlace(x, y, minDist) {
        if (distToClearing(x, y) < spacing * 0.46) return false;
        for (const c of rawCenters) {
          if (Math.hypot(x - c.x, y - c.y) < minDist) return false;
        }
        return true;
      }

      const ringCount = 6;
      const ringStart = rng() * TAU;
      for (let i = 0; i < ringCount; i++) {
        const a = ringStart + (i / ringCount) * TAU + (rng() - 0.5) * 0.16;
        const rx = clearR * 1.15 + spacing * (0.58 + rng() * 0.08);
        const ry = clearR * 1.02 + spacing * (0.52 + rng() * 0.08);
        const x = clearX + Math.cos(a) * rx;
        const y = clearY + Math.sin(a) * ry;
        rawCenters.push({ x, y, ring: true });
      }

      const rowStep = spacing * 0.82;
      const rows = Math.ceil((h + spacing) / rowStep) + 1;
      const cols = Math.ceil((w + spacing) / spacing) + 1;
      for (let r = -1; r <= rows; r++) {
        for (let c = -1; c <= cols; c++) {
          const shift = (r & 1) ? spacing * 0.5 : 0;
          const x = c * spacing + shift + (rng() - 0.5) * spacing * 0.32;
          const y = r * rowStep + (rng() - 0.5) * rowStep * 0.32;
          if (x < -spacing * 0.45 || x > w + spacing * 0.45) continue;
          if (y < -rowStep * 0.45 || y > h + rowStep * 0.45) continue;
          if (canPlace(x, y, spacing * 0.76)) {
            rawCenters.push({ x, y, ring: false });
          }
        }
      }

      for (let attempt = 0; attempt < 90; attempt++) {
        const x = (rng() * 1.12 - 0.06) * w;
        const y = (rng() * 1.12 - 0.06) * h;
        if (canPlace(x, y, spacing * 0.72)) {
          rawCenters.push({ x, y, ring: false });
        }
      }

      const trees = [];
      for (let ti = 0; ti < rawCenters.length; ti++) {
        const center = rawCenters[ti];
        const treeSeed = Math.floor(rng() * 1e9);
        const trng = random(treeSeed);

        const distTop = center.y;
        const distBottom = h - center.y;
        const distLeft = center.x;
        const distRight = w - center.x;
        const minEdge = Math.min(distTop, distBottom, distLeft, distRight);

        let rootX = center.x, rootY = -48;
        const lean = (trng() - 0.5) * 95;
        if (minEdge === distTop) {
          rootX = center.x + lean; rootY = -48;
        } else if (minEdge === distBottom) {
          rootX = center.x + lean; rootY = h + 48;
        } else if (minEdge === distLeft) {
          rootX = -48; rootY = center.y + lean * 0.75;
        } else {
          rootX = w + 48; rootY = center.y + lean * 0.75;
        }

        const trunkDist = Math.hypot(center.x - rootX, center.y - rootY);
        const toRootX = (rootX - center.x) / (trunkDist || 1);
        const toRootY = (rootY - center.y) / (trunkDist || 1);
        const hubX = center.x + toRootX * spacing * 0.12;
        const hubY = center.y + toRootY * spacing * 0.12;

        const crownScale = spacing * (0.58 + trng() * 0.10);
        const puffCount = 6 + Math.floor(trng() * 2);
        const baseA = trng() * TAU;
        const puffs = [];

        puffs.push({
          x: center.x + (trng() - 0.5) * 10,
          y: center.y + (trng() - 0.5) * 10,
          r: crownScale * (0.56 + trng() * 0.08),
          angle: baseA,
          isCenter: true
        });

        for (let p = 0; p < puffCount; p++) {
          const a = baseA + (p / puffCount) * TAU + (trng() - 0.5) * 0.28;
          let reach = crownScale * (0.50 + trng() * 0.18);
          let pr = crownScale * (0.42 + trng() * 0.13);

          let px = center.x + Math.cos(a) * reach;
          let py = center.y + Math.sin(a) * reach;
          const dc = distToClearing(px, py);
          if (dc < pr + 4) {
            const trim = clamp((pr + 4 - dc) * 0.65, 0, reach * 0.55);
            reach -= trim;
            pr = Math.max(crownScale * 0.28, pr - trim * 0.35);
            px = center.x + Math.cos(a) * reach;
            py = center.y + Math.sin(a) * reach;
          }

          for (let oj = 0; oj < rawCenters.length; oj++) {
            if (oj === ti) continue;
            const other = rawCenters[oj];
            const odx = other.x - center.x;
            const ody = other.y - center.y;
            const oDist = Math.hypot(odx, ody);
            if (oDist < 1 || oDist > spacing * 1.45) continue;
            const proj = ((px - center.x) * odx + (py - center.y) * ody) / oDist;
            const maxExtent = oDist * 0.52;
            if (proj + pr * 0.55 > maxExtent) {
              const excess = (proj + pr * 0.55) - maxExtent;
              reach = Math.max(crownScale * 0.26, reach - excess * 0.58);
              pr = Math.max(crownScale * 0.32, pr - excess * 0.22);
              px = center.x + Math.cos(a) * reach;
              py = center.y + Math.sin(a) * reach;
            }
          }

          puffs.push({ x: px, y: py, r: pr, angle: a, isCenter: false });
        }

        let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
        for (const pf of puffs) {
          if (pf.x - pf.r < minX) minX = pf.x - pf.r;
          if (pf.x + pf.r > maxX) maxX = pf.x + pf.r;
          if (pf.y - pf.r < minY) minY = pf.y - pf.r;
          if (pf.y + pf.r > maxY) maxY = pf.y + pf.r;
        }

        const tint = (trng() - 0.5) * 0.14;

        trees.push({
          cx: center.x,
          cy: center.y,
          hubX,
          hubY,
          rootX,
          rootY,
          trunkDist,
          ring: center.ring,
          hasTrunk: false,
          crownScale,
          puffs,
          minX: minX - 64,
          maxX: maxX + 64,
          minY: minY - 64,
          maxY: maxY + 64,
          tint,
          seed: treeSeed
        });
      }

      const candidates = [...trees].sort((a, b) => {
        const sA = (a.ring ? -120 : 0) + a.trunkDist;
        const sB = (b.ring ? -120 : 0) + b.trunkDist;
        return sA - sB;
      });
      const chosenRoots = [];
      const minRootSep = clamp(Math.min(w, h) * 0.34, 140, 210);
      for (const t of candidates) {
        if (t.trunkDist > h * 0.72 && !t.ring) continue;
        const midX = (t.rootX + t.hubX) * 0.5;
        const midY = (t.rootY + t.hubY) * 0.5;
        if (distToClearing(midX, midY) < 16) continue;

        let tooClose = false;
        for (const r of chosenRoots) {
          if (Math.hypot(t.rootX - r.x, t.rootY - r.y) < minRootSep) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        t.hasTrunk = true;
        chosenRoots.push({ x: t.rootX, y: t.rootY });
      }

      return { clearX, clearY, clearR, flightAngle, trees };
    }

    function paintOrganicCrownBase(w, h, palette, layout) {
      const scale = 2;
      const sw = Math.ceil(w / scale);
      const sh = Math.ceil(h / scale);
      sdfCanvas.width = sw;
      sdfCanvas.height = sh;

      const img = sdfCtx.createImageData(sw, sh);
      const data = img.data;

      const cell = 128;
      const gw = Math.ceil(w / cell) + 1;
      const gh = Math.ceil(h / cell) + 1;
      const grid = Array.from({ length: gw * gh }, () => []);
      const trees = layout.trees;

      for (let t = 0; t < trees.length; t++) {
        const tree = trees[t];
        const x0 = clamp(Math.floor(tree.minX / cell), 0, gw - 1);
        const x1 = clamp(Math.floor(tree.maxX / cell), 0, gw - 1);
        const y0 = clamp(Math.floor(tree.minY / cell), 0, gh - 1);
        const y1 = clamp(Math.floor(tree.maxY / cell), 0, gh - 1);
        for (let gy = y0; gy <= y1; gy++) {
          for (let gx = x0; gx <= x1; gx++) {
            grid[gy * gw + gx].push(t);
          }
        }
      }

      const riverWidth = clamp(Math.min(w, h) * 0.017, 7, 10.5);
      const noiseSeed = 2111 + variation * 3571;

      for (let sy = 0; sy < sh; sy++) {
        const y = (sy + 0.5) * scale;
        const gy = clamp(Math.floor(y / cell), 0, gh - 1);

        for (let sx = 0; sx < sw; sx++) {
          const x = (sx + 0.5) * scale;
          const gx = clamp(Math.floor(x / cell), 0, gw - 1);
          const bucket = grid[gy * gw + gx];
          if (bucket.length === 0) continue;

          const wobble = (noise2(x * 0.032, y * 0.032, noiseSeed) - 0.5) * 5.0;

          let d1 = 1e9, d2 = 1e9;
          let bestTree = -1;
          let bestPuffNorm = 1;

          for (let bi = 0; bi < bucket.length; bi++) {
            const ti = bucket[bi];
            const tree = trees[ti];
            if (x < tree.minX || x > tree.maxX || y < tree.minY || y > tree.maxY) continue;

            let td = 1e9;
            let closestNorm = 1;
            const puffs = tree.puffs;
            for (let pi = 0; pi < puffs.length; pi++) {
              const p = puffs[pi];
              const dist = Math.hypot(x - p.x, y - p.y);
              const pd = dist - p.r;
              const norm = dist / p.r;
              if (norm < closestNorm) closestNorm = norm;
              td = pi === 0 ? pd : smin(td, pd, 9);
            }
            td += wobble;

            if (td < d1) {
              d2 = d1;
              d1 = td;
              bestTree = ti;
              bestPuffNorm = closestNorm;
            } else if (td < d2) {
              d2 = td;
            }
          }

          if (bestTree === -1) continue;

          const insideSelf = -d1;
          const shyMargin = (d2 - d1 - riverWidth) * 0.5;
          const edgeDist = smin(insideSelf, shyMargin, 6);

          if (edgeDist <= -1.2) continue;

          const alpha = smoothstep(-0.9, 1.0, edgeDist);
          const tree = trees[bestTree];

          const rimMix = 1 - smoothstep(0, 7.5, edgeDist);
          const pillow = 1 - smoothstep(0.15, 0.94, bestPuffNorm);
          const innerShade = smoothstep(3, 24, edgeDist);
          const hubDist = Math.hypot(x - tree.hubX, y - tree.hubY);
          const hubShadow = 1 - smoothstep(10, tree.crownScale * 0.72, hubDist);
          const grain = (noise2(x * 0.095, y * 0.095, noiseSeed + 99) - 0.5) * 0.18 + tree.tint;

          let col = lerpRgb(palette.lightRgb, palette.midRgb, clamp(innerShade * 0.85 + pillow * 0.34 + grain, 0, 1));
          col = lerpRgb(col, palette.deepRgb, clamp(pillow * 0.50 + hubShadow * 0.32, 0, 0.84));
          col = lerpRgb(col, palette.rimRgb, rimMix * 0.88);

          const idx = (sy * sw + sx) * 4;
          data[idx] = clamp(Math.round(col[0]), 0, 255);
          data[idx + 1] = clamp(Math.round(col[1]), 0, 255);
          data[idx + 2] = clamp(Math.round(col[2]), 0, 255);
          data[idx + 3] = Math.round(alpha * 255);
        }
      }

      sdfCtx.putImageData(img, 0, 0);
      canopyCtx.imageSmoothingEnabled = true;
      canopyCtx.drawImage(sdfCanvas, 0, 0, w, h);
    }

    function paintPuffBrushwork(context, tree, palette, rng) {
      context.lineCap = 'round';

      for (const puff of tree.puffs) {
        const toHubX = tree.hubX - puff.x;
        const toHubY = tree.hubY - puff.y;
        const stemX = puff.isCenter ? puff.x : puff.x + toHubX * 0.32;
        const stemY = puff.isCenter ? puff.y : puff.y + toHubY * 0.32;
        const fanCenter = puff.isCenter ? rng() * TAU : Math.atan2(puff.y - tree.hubY, puff.x - tree.hubX);
        const arcSpan = puff.isCenter ? TAU : 2.95;

        const g = context.createRadialGradient(stemX, stemY, 2, puff.x, puff.y, puff.r * 0.96);
        g.addColorStop(0, rgba(palette.strokeDeep, 0.28));
        g.addColorStop(0.65, rgba(palette.strokeMid, 0.08));
        g.addColorStop(1, rgba(palette.strokeLight, 0));
        context.fillStyle = g;
        context.beginPath();
        context.arc(puff.x, puff.y, puff.r, 0, TAU);
        context.fill();

        const strokes = Math.max(26, Math.round(puff.r * 0.92));
        for (let i = 0; i < strokes; i++) {
          const frac = (i + rng() * 0.7) / strokes;
          const angle = fanCenter + (frac - 0.5) * arcSpan;
          const tier = i % 2 === 0 ? 0.12 : 0.44;
          const r0 = puff.r * (tier + rng() * 0.14);
          const len = puff.r * (0.34 + rng() * 0.28);
          const curve = (rng() - 0.5) * 0.22;

          const sx = stemX + Math.cos(angle) * r0;
          const sy = stemY + Math.sin(angle) * r0;
          const mx = sx + Math.cos(angle + curve * 0.5) * (len * 0.52);
          const my = sy + Math.sin(angle + curve * 0.5) * (len * 0.52);
          const ex = sx + Math.cos(angle + curve) * len;
          const ey = sy + Math.sin(angle + curve) * len;

          context.lineWidth = 1.45 + rng() * 1.1;
          context.strokeStyle = rgba(rng() < 0.55 ? palette.strokeMid : palette.strokeDeep, 0.42 + rng() * 0.24);
          context.beginPath();
          context.moveTo(sx, sy);
          context.quadraticCurveTo(mx, my, ex, ey);
          context.stroke();
        }

        const fine = Math.max(32, Math.round(puff.r * 1.15));
        for (let i = 0; i < fine; i++) {
          const frac = (i + rng() * 0.85) / fine;
          const angle = fanCenter + (frac - 0.5) * arcSpan;
          const r0 = puff.r * (0.14 + rng() * 0.46);
          const len = puff.r * (0.24 + rng() * 0.28);
          const curve = (rng() - 0.5) * 0.18;

          const sx = stemX + Math.cos(angle) * r0;
          const sy = stemY + Math.sin(angle) * r0;
          const mx = sx + Math.cos(angle + curve * 0.5) * (len * 0.5);
          const my = sy + Math.sin(angle + curve * 0.5) * (len * 0.5);
          const ex = sx + Math.cos(angle + curve) * len;
          const ey = sy + Math.sin(angle + curve) * len;

          context.lineWidth = 0.72 + rng() * 0.55;
          context.strokeStyle = rgba(rng() < 0.6 ? palette.strokeDark : palette.strokeDeep, 0.48 + rng() * 0.28);
          context.beginPath();
          context.moveTo(sx, sy);
          context.quadraticCurveTo(mx, my, ex, ey);
          context.stroke();
        }

        const highlights = Math.max(10, Math.round(puff.r * 0.32));
        for (let i = 0; i < highlights; i++) {
          const angle = fanCenter + (rng() - 0.5) * arcSpan;
          const r0 = puff.r * (0.56 + rng() * 0.22);
          const len = puff.r * (0.14 + rng() * 0.16);
          const sx = stemX + Math.cos(angle) * r0;
          const sy = stemY + Math.sin(angle) * r0;
          context.lineWidth = 0.85 + rng() * 0.55;
          context.strokeStyle = rgba(palette.strokeLight, 0.36 + rng() * 0.26);
          context.beginPath();
          context.moveTo(sx, sy);
          context.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
          context.stroke();
        }
      }
    }

    function paintSculpturalWood(context, x0, y0, cx1, cy1, cx2, cy2, x1, y1, w0, w1, palette, rng, withGrain) {
      const steps = Math.max(14, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
      const spine = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        const x = mt * mt * mt * x0 + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * x1;
        const y = mt * mt * mt * y0 + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * y1;
        const width = w0 + (w1 - w0) * Math.pow(t, 0.74);
        spine.push({ x, y, width, t });
      }

      const left = [], right = [];
      for (let i = 0; i <= steps; i++) {
        const prev = spine[Math.max(0, i - 1)];
        const next = spine[Math.min(steps, i + 1)];
        const tx = next.x - prev.x, ty = next.y - prev.y;
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len, ny = tx / len;
        spine[i].nx = nx;
        spine[i].ny = ny;
        const half = spine[i].width * 0.5;
        left.push({ x: spine[i].x + nx * half, y: spine[i].y + ny * half });
        right.push({ x: spine[i].x - nx * half, y: spine[i].y - ny * half });
      }

      context.beginPath();
      context.moveTo(left[0].x, left[0].y);
      for (let i = 1; i <= steps; i++) context.lineTo(left[i].x, left[i].y);
      for (let i = steps; i >= 0; i--) context.lineTo(right[i].x, right[i].y);
      context.closePath();
      context.fillStyle = palette.barkDark;
      context.fill();

      if (!withGrain) return;

      context.save();
      context.clip();
      context.lineCap = 'round';
      const lines = Math.max(8, Math.round(w0 * 0.34));
      for (let g = 0; g < lines; g++) {
        const frac = -0.37 + (g / Math.max(1, lines - 1)) * 0.74 + (rng() - 0.5) * 0.05;
        const wave = rng() * TAU;
        context.beginPath();
        for (let i = 0; i <= steps; i++) {
          const s = spine[i];
          const off = (frac + Math.sin(s.t * 4.8 + wave) * 0.055) * s.width;
          const px = s.x + s.nx * off;
          const py = s.y + s.ny * off;
          if (i === 0) context.moveTo(px, py); else context.lineTo(px, py);
        }
        const lit = frac > 0.08 && g % 2 === 0;
        context.lineWidth = Math.max(0.95, w0 * 0.055);
        context.strokeStyle = rgba(
          lit ? palette.barkHighlight : (g % 2 === 0 ? palette.barkGrain : palette.barkMid),
          lit ? 0.56 : 0.68
        );
        context.stroke();
      }
      context.restore();
    }

    function paintTreeBranches(context, tree, palette, rng) {
      context.lineCap = 'round';
      context.lineJoin = 'round';

      for (const puff of tree.puffs) {
        if (puff.isCenter) continue;
        const dx = puff.x - tree.hubX;
        const dy = puff.y - tree.hubY;
        const dist = Math.hypot(dx, dy);
        if (dist < 14) continue;
        const angle = Math.atan2(dy, dx);
        const px = -dy / dist, py = dx / dist;
        const curve = (rng() - 0.5) * dist * 0.34;

        const mx = tree.hubX + dx * 0.48 + px * curve;
        const my = tree.hubY + dy * 0.48 + py * curve;
        const tipX = tree.hubX + dx * 0.88;
        const tipY = tree.hubY + dy * 0.88;

        paintSculpturalWood(
          context,
          tree.hubX, tree.hubY,
          mx, my,
          (mx + tipX) * 0.5, (my + tipY) * 0.5,
          tipX, tipY,
          tree.hasTrunk ? clamp(dist * 0.09, 4.6, 9.2) : clamp(dist * 0.055, 2.5, 4.8),
          1.25,
          palette,
          rng,
          tree.hasTrunk && dist > 44
        );

        const forkX = 0.25 * tree.hubX + 0.5 * mx + 0.25 * tipX;
        const forkY = 0.25 * tree.hubY + 0.5 * my + 0.25 * tipY;
        const twigs = [
          { sx: forkX, sy: forkY, a: angle - (0.36 + rng() * 0.22), len: puff.r * (0.64 + rng() * 0.16), w: 1.8 },
          { sx: forkX, sy: forkY, a: angle + (0.36 + rng() * 0.22), len: puff.r * (0.64 + rng() * 0.16), w: 1.8 },
          { sx: tipX, sy: tipY, a: angle - (0.28 + rng() * 0.18), len: puff.r * (0.42 + rng() * 0.14), w: 1.15 },
          { sx: tipX, sy: tipY, a: angle + (0.28 + rng() * 0.18), len: puff.r * (0.42 + rng() * 0.14), w: 1.15 }
        ];

        for (const tw of twigs) {
          const bend = (rng() - 0.5) * 0.34;
          const tmx = tw.sx + Math.cos(tw.a + bend * 0.5) * (tw.len * 0.52);
          const tmy = tw.sy + Math.sin(tw.a + bend * 0.5) * (tw.len * 0.52);
          const tex = tw.sx + Math.cos(tw.a + bend) * tw.len;
          const tey = tw.sy + Math.sin(tw.a + bend) * tw.len;

          context.lineWidth = tw.w;
          context.strokeStyle = rgba(palette.twig, 0.84);
          context.beginPath();
          context.moveTo(tw.sx, tw.sy);
          context.quadraticCurveTo(tmx, tmy, tex, tey);
          context.stroke();

          if (tw.w > 1.3) {
            const subBaseX = 0.25 * tw.sx + 0.5 * tmx + 0.25 * tex;
            const subBaseY = 0.25 * tw.sy + 0.5 * tmy + 0.25 * tey;
            const fa = tw.a + bend + (rng() < 0.5 ? -1 : 1) * (0.38 + rng() * 0.2);
            const fl = tw.len * 0.42;
            context.lineWidth = 0.9;
            context.strokeStyle = rgba(palette.twig, 0.72);
            context.beginPath();
            context.moveTo(subBaseX, subBaseY);
            context.lineTo(subBaseX + Math.cos(fa) * fl, subBaseY + Math.sin(fa) * fl);
            context.stroke();
          }
        }
      }

      context.fillStyle = palette.barkDark;
      context.beginPath();
      context.arc(tree.hubX, tree.hubY, tree.hasTrunk ? 6.2 : 3.0, 0, TAU);
      context.fill();
    }

    function paintCanopy(w, h, palette, layout) {
      canopyCanvas.width = w;
      canopyCanvas.height = h;
      canopyCtx.clearRect(0, 0, w, h);

      paintOrganicCrownBase(w, h, palette, layout);

      canopyCtx.save();
      canopyCtx.globalCompositeOperation = 'source-atop';
      for (const tree of layout.trees) {
        const rng = random(tree.seed ^ 0x13579bdf);
        paintPuffBrushwork(canopyCtx, tree, palette, rng);
      }
      for (const tree of layout.trees) {
        const rng = random(tree.seed ^ 0x2468ace0);
        paintTreeBranches(canopyCtx, tree, palette, rng);
      }
      canopyCtx.restore();

      const trunks = [];
      for (const tree of layout.trees) {
        if (!tree.hasTrunk) continue;
        const rng = random(tree.seed ^ 0x517cc1b7);
        const dx = tree.hubX - tree.rootX;
        const dy = tree.hubY - tree.rootY;
        const len = Math.hypot(dx, dy) || 1;
        const px = -dy / len, py = dx / len;
        const s1 = (rng() - 0.5) * Math.min(len * 0.28, 52);
        const s2 = -s1 * (0.45 + rng() * 0.35);

        trunks.push({
          x0: tree.rootX,
          y0: tree.rootY,
          cx1: tree.rootX + dx * 0.34 + px * s1,
          cy1: tree.rootY + dy * 0.34 + py * s1,
          cx2: tree.rootX + dx * 0.70 + px * s2,
          cy2: tree.rootY + dy * 0.70 + py * s2,
          x1: tree.hubX,
          y1: tree.hubY,
          w0: (tree.ring ? 40 : 30) + rng() * 12,
          w1: (tree.ring ? 10.0 : 7.2) + rng() * 2.0,
          seed: tree.seed ^ 0x9e3779b9
        });
      }

      trunks.sort((a, b) => a.w0 - b.w0);
      for (const t of trunks) {
        paintSculpturalWood(
          canopyCtx,
          t.x0, t.y0, t.cx1, t.cy1, t.cx2, t.cy2, t.x1, t.y1,
          t.w0, t.w1,
          palette,
          random(t.seed),
          true
        );
      }
    }

    function rebuild(w, h, darkMode) {
      const palette = darkMode ? palettes.dark : palettes.light;
      const rng = random(6421 + variation * 7919);
      scene = buildLayout(w, h, rng);
      scene.palette = palette;
      scene.skySeed = {
        x: (variation * 237.3) % 1000,
        y: (variation * 151.7) % 1000
      };
      paintCanopy(w, h, palette, scene);
      skyRenderer.uploadCanopy(canopyCanvas);
    }

    return {
      setVariation(value) {
        variation = value;
        cacheKey = '';
      },
      frame(seconds) {
        const w = canvas.width;
        const h = canvas.height;
        if (!w || !h) return;

        const darkMode = document.documentElement.dataset.theme === 'dark';
        const key = `${w}:${h}:${darkMode}:${variation}`;
        const rebuilt = key !== cacheKey;
        if (rebuilt) {
          rebuild(w, h, darkMode);
          cacheKey = key;
        }

        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const time = still ? 14 : seconds;
        const air = computeAir(time);

        skyRenderer.render(w, h, scene.clearX, scene.clearY, scene.palette, air, scene.skySeed, darkMode, seconds, rebuilt);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(skyCanvas, 0, 0, w, h);
        if (!skyRenderer.compositesCanopy) {
          ctx.drawImage(canopyCanvas, 0, 0);
        }
      },
      destroy() {
        skyRenderer.destroy?.();
      }
    };
  }
});
