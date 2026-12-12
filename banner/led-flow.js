// Pure 768x256 RGB LED banner registered with ArtEngine on the shared LedGrid base (196,608 LEDs).
// Inspired by "Vibrant orange clouds" on the Paper canvas: real-time boiling, swirling, drifting
// sunset cumulus thunderheads rendered with live 4x4 Bayer dithering on a 768x256 WebGL buffer
// (with Canvas 2D fallback), fiery drifting horizon streaks, wind-rippled evening meadow,
// rustling treeline, swaying grass blades, and drifting twilight fireflies.
window.ArtEngine.register('led-flow', {
  create({ canvas }) {
    const grid = window.LedGrid.create(canvas, {
      cols: 768,
      rows: 256,
      bg: '#06070a',
      off: '#0a0b0f'
    });

    const COLS = grid.cols;   // 768
    const ROWS = grid.rows;   // 256
    const TILE_W = 960;       // Seamless horizontal cloud panorama wrap width
    const NUM_PUFFS = 28;     // Sculpted back-to-front cloud puffs (back massifs + hero thunderhead + shelves)

    let variation = 0;
    let sceneData = null;

    function random(seed) {
      let n = (seed + 1) | 0;
      return () => {
        n = (n + 0x6d2b79f5) | 0;
        let t = Math.imul(n ^ (n >>> 15), 1 | n);
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    // Build 28 back-to-front sculpted sunset cumulus puffs (matching our golden-orange/mauve/plum thunderhead)
    // plus variation-specific seeds for sky, wisps, treeline, and fireflies.
    function buildSceneData(seedIndex) {
      const rng = random(7129 + seedIndex * 4999);
      const puffs = new Float32Array(NUM_PUFFS * 4);    // cx, cy, rx, ry
      const puffMeta = new Float32Array(NUM_PUFFS * 4); // sunBias, layer(0=back,1=front), seed, castCrevice

      let idx = 0;
      function pushPuff(cx, cy, rx, ry, sunBias, layer, castCrevice) {
        if (idx >= NUM_PUFFS) return;
        const o = idx * 4;
        puffs[o] = ((cx % TILE_W) + TILE_W) % TILE_W;
        puffs[o + 1] = cy;
        puffs[o + 2] = rx;
        puffs[o + 3] = ry;
        puffMeta[o] = sunBias;
        puffMeta[o + 1] = layer;
        puffMeta[o + 2] = 10 + rng() * 190;
        puffMeta[o + 3] = castCrevice ? 1 : 0;
        idx++;
      }

      const heroX = 530 + (rng() - 0.5) * 45;
      const leftX = 210 + (rng() - 0.5) * 45;

      // --- Back layer (layer = 0, slower parallax): distant secondary cumulus & deep plum horizon base ---
      // Left secondary thunderhead
      pushPuff(leftX + 46, 134, 58, 42, -0.26, 0, false);
      pushPuff(leftX + 18,  98, 48, 38, -0.06, 0, false);
      pushPuff(leftX - 18,  94, 46, 36,  0.14, 0, true);
      pushPuff(leftX - 42, 128, 52, 34,  0.16, 0, true);
      // Distant right shadow anvil
      pushPuff(heroX + 118, 122, 64, 48, -0.34, 0, false);
      pushPuff(heroX + 168, 152, 68, 30, -0.40, 0, false);
      // Continuous low plum cloud underbelly across the horizon
      pushPuff(80,  160, 86, 22, -0.34, 0, false);
      pushPuff(255, 162, 86, 20, -0.32, 0, false);
      pushPuff(430, 160, 92, 22, -0.34, 0, false);
      pushPuff(625, 162, 92, 22, -0.36, 0, false);
      pushPuff(815, 160, 96, 22, -0.36, 0, false);

      // --- Front layer (layer = 1, faster parallax): giant towering fiery sunset thunderhead + shelves ---
      // Deep shadow mass on the right & underside of the hero thunderhead
      pushPuff(heroX + 68, 118, 66, 48, -0.28, 1, false);
      pushPuff(heroX + 44,  76, 58, 46, -0.14, 1, false);
      pushPuff(heroX + 94, 146, 62, 30, -0.34, 1, false);
      // Towering golden-orange sunlit upper dome & left flank
      pushPuff(heroX + 8,   48, 52, 38,  0.08, 1, true);
      pushPuff(heroX - 30,  58, 54, 40,  0.18, 1, true);
      pushPuff(heroX - 58,  92, 56, 40,  0.20, 1, true);
      pushPuff(heroX - 10,  94, 54, 40,  0.10, 1, true);
      pushPuff(heroX + 32, 108, 50, 36, -0.06, 1, true);
      // Swirling bright golden-orange inner cauliflower turrets
      pushPuff(heroX - 24,  74, 34, 24,  0.22, 1, true);
      pushPuff(heroX - 42, 114, 40, 26,  0.20, 1, true);
      pushPuff(heroX + 10, 128, 38, 24,  0.14, 1, true);
      pushPuff(heroX + 62, 134, 34, 22,  0.06, 1, true);
      // Sweeping sunlit lower cumulus shelf leading into the thunderhead
      pushPuff(heroX - 122, 134, 60, 28,  0.18, 1, true);
      pushPuff(heroX - 208, 140, 62, 28,  0.16, 1, true);
      pushPuff(heroX - 294, 146, 58, 26,  0.14, 1, true);
      pushPuff(heroX - 376, 152, 56, 24,  0.12, 1, true);
      pushPuff(heroX + 178, 142, 58, 24,  0.12, 1, true);

      return {
        puffs,
        puffMeta,
        seed: 17 + seedIndex * 31.7,
        patchX: COLS * (0.20 + (rng() - 0.5) * 0.08)
      };
    }

    // ---- WebGL live 768x256 pixel-art shader (60fps boiling clouds, wind meadow, fireflies) ----
    const glCanvas = document.createElement('canvas');
    glCanvas.width = COLS;
    glCanvas.height = ROWS;

    const VERT_SRC = `
      attribute vec2 a_pos;
      void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
    `;

    const FRAG_SRC = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif

      uniform float u_time;
      uniform float u_seed;
      uniform float u_patchX;
      uniform vec4 u_puffs[${NUM_PUFFS}];
      uniform vec4 u_puffMeta[${NUM_PUFFS}];

      const float COLS = 768.0;
      const float ROWS = 256.0;
      const float TILE_W = 960.0;

      // Exact 4x4 Bayer ordered dithering value in [0, 1) using pure arithmetic (WebGL 1 safe).
      float bayer4(vec2 p) {
        vec2 c = mod(floor(p), 4.0);
        float x = c.x;
        float y = c.y;
        float x0 = mod(x, 2.0);
        float y0 = mod(y, 2.0);
        float x1 = floor(x * 0.5);
        float y1 = floor(y * 0.5);
        float b0 = mod(x0 + y0, 2.0);
        float b1 = mod(x1 + y1, 2.0);
        return (y0 * 8.0 + b0 * 4.0 + y1 * 2.0 + b1) / 16.0;
      }

      float hash2(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash2(i);
        float b = hash2(i + vec2(1.0, 0.0));
        float c = hash2(i + vec2(0.0, 1.0));
        float d = hash2(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        return 0.52 * vnoise(p)
             + 0.30 * vnoise(p * 2.03 + vec2(11.3, 7.1))
             + 0.18 * vnoise(p * 4.10 + vec2(5.7, 3.9));
      }

      // Curated 9-stop sunset cumulus palette sampled from "Vibrant orange clouds".
      vec3 cloudPalette(float idx) {
        if (idx < 0.5) return vec3(253.0, 232.0, 138.0) / 255.0; // blazing butter-gold rim
        if (idx < 1.5) return vec3(248.0, 196.0,  84.0) / 255.0; // warm gold
        if (idx < 2.5) return vec3(240.0, 142.0,  44.0) / 255.0; // rich amber
        if (idx < 3.5) return vec3(222.0,  94.0,  34.0) / 255.0; // fiery tangerine
        if (idx < 4.5) return vec3(182.0,  66.0,  42.0) / 255.0; // burnt coral
        if (idx < 5.5) return vec3(142.0,  78.0,  82.0) / 255.0; // dusty rose-mauve
        if (idx < 6.5) return vec3(108.0,  58.0,  72.0) / 255.0; // cool mauve-violet
        if (idx < 7.5) return vec3( 72.0,  38.0,  54.0) / 255.0; // deep plum shadow
        return vec3(42.0, 20.0, 34.0) / 255.0;                   // darkest plum crevice
      }

      vec3 skyPalette(float idx) {
        if (idx < 0.5) return vec3(16.0, 34.0, 56.0) / 255.0;
        if (idx < 1.5) return vec3(14.0, 58.0, 72.0) / 255.0;
        if (idx < 2.5) return vec3(22.0, 86.0, 98.0) / 255.0;
        return vec3(34.0, 124.0, 136.0) / 255.0;
      }

      vec3 cyanPalette(float idx) {
        if (idx < 0.5) return vec3(34.0, 124.0, 136.0) / 255.0;
        if (idx < 1.5) return vec3(52.0, 158.0, 166.0) / 255.0;
        return vec3(82.0, 192.0, 196.0) / 255.0;
      }

      vec3 horizonPalette(float idx) {
        if (idx < 0.5) return vec3(68.0,  26.0, 38.0) / 255.0;
        if (idx < 1.5) return vec3(128.0, 32.0, 26.0) / 255.0;
        if (idx < 2.5) return vec3(204.0, 58.0, 28.0) / 255.0;
        if (idx < 3.5) return vec3(242.0, 102.0, 34.0) / 255.0;
        return vec3(250.0, 152.0, 46.0) / 255.0;
      }

      vec3 meadowPalette(float idx) {
        if (idx < 0.5) return vec3(78.0, 122.0, 40.0) / 255.0;
        if (idx < 1.5) return vec3(52.0,  88.0, 28.0) / 255.0;
        if (idx < 2.5) return vec3(28.0,  54.0, 20.0) / 255.0;
        return vec3(10.0, 22.0, 11.0) / 255.0;
      }

      float ditherIndex(float t, float maxIdx, float b, float spread) {
        return clamp(floor(clamp(t, 0.0, 1.0) * maxIdx + (b - 0.5) * spread + 0.5), 0.0, maxIdx);
      }

      void main() {
        // Exact integer pixel coords (0..767, 0..255 with y=0 at top).
        vec2 px = floor(vec2(gl_FragCoord.x, ROWS - gl_FragCoord.y));
        float x = px.x;
        float y = px.y;
        float nx = x / COLS;
        float b = bayer4(px);
        float t = u_time;

        // ---- 1. Living twilight sky & shimmering fiery sunset horizon ----
        vec3 col;
        if (y < 166.0) {
          float diag = (1.0 - nx) * 0.68 + (y / 166.0) * 0.44 - 0.16;
          float tex = (fbm(vec2(x * 0.018 - t * 0.04, y * 0.025) + u_seed) - 0.5) * 0.24;
          col = skyPalette(ditherIndex(diag + tex, 3.0, b, 0.85));

          // Luminous turquoise sky opening breathing gently as wispy cloud fingers drift across it.
          float dxp = (x - u_patchX) / 145.0;
          float dyp = (y - 110.0) / 25.0;
          float finger = (fbm(vec2(x * 0.014 - t * 0.14, y * 0.11 + t * 0.03) + u_seed + 19.0) - 0.5) * 0.96;
          float distP = length(vec2(dxp, dyp)) + finger * 0.52;
          if (distP < 0.84) {
            float ct = clamp((0.84 - distP) * 2.1, 0.0, 1.0);
            col = cyanPalette(ditherIndex(ct, 2.0, b, 0.75));
          }

          // Sparse, subtle twinkling twilight stars in the darkest upper sky.
          if (y < 95.0 && diag < 0.34) {
            vec2 cell = floor(px / 18.0);
            float h = hash2(cell + u_seed);
            if (h > 0.91) {
              vec2 starPos = (cell + 0.25 + 0.5 * vec2(hash2(cell + 3.1), hash2(cell + 7.7))) * 18.0;
              if (length(px - starPos) < 0.8) {
                float tw = 0.45 + 0.55 * sin(t * (1.8 + h * 3.0) + h * 40.0);
                col = mix(col, vec3(0.86, 0.94, 0.98), tw * 0.65);
              }
            }
          }
        } else {
          // Shimmering fiery sunset horizon bands with live drifting crimson cloud streaks!
          float ht = clamp((y - 166.0) / 52.0, 0.0, 1.0);
          float shimmer = 0.04 * sin(t * 1.1 + x * 0.018);
          float streak = (fbm(vec2(x * 0.008 - t * 0.12, y * 0.17) + u_seed + 41.0) - 0.5) * 0.44;
          col = horizonPalette(ditherIndex(ht + streak + shimmer, 4.0, b, 0.55));

          // Crisp drifting dark-crimson / plum horizon wisp bands gliding continuously across the sunset.
          float wispField = fbm(vec2(x * 0.007 - t * 0.22, y * 0.24) + u_seed + 83.0);
          if (y > 170.0 && y < 214.0 && wispField > 0.67) {
            col = wispField > 0.74 ? horizonPalette(0.0) : horizonPalette(1.0);
          }
        }

        // ---- 2. Live boiling, churning, drifting sunset cumulus clouds ----
        if (y < 182.0) {
          float backShift = mod(t * 9.5, TILE_W);
          float frontShift = mod(t * 15.5, TILE_W);
          // Subtle warm sunset flare breathing along the left sunlit rims.
          float sunPulse = 0.045 * sin(t * 0.75 + x * 0.006);
          vec3 lightDir = normalize(vec3(-0.78, -0.52, 0.34));
          float baseFade = y > 165.0 ? clamp((y - 165.0) / 17.0, 0.0, 1.0) : 0.0;
          bool hasCloud = false;
          vec3 cloudCol = col;

          for (int i = 0; i < ${NUM_PUFFS}; i++) {
            vec4 pf = u_puffs[i];
            vec4 meta = u_puffMeta[i];
            float layer = meta.y;
            float shift = layer < 0.5 ? backShift : frontShift;

            // Gentle individual turret buoyancy (clouds gently swell & heave as they drift).
            float heave = sin(t * (0.55 + layer * 0.25) + meta.z) * (2.6 + layer * 1.8);
            float swell = 1.0 + 0.045 * sin(t * 0.45 + meta.z * 1.3);
            float cy = pf.y + heave;
            float rx = pf.z * swell;
            float ry = pf.w * swell;

            // Seamless wrapped horizontal distance on [0, TILE_W).
            float cx = mod(pf.x + shift, TILE_W);
            float dxPx = x - cx;
            if (dxPx > TILE_W * 0.5) dxPx -= TILE_W;
            if (dxPx < -TILE_W * 0.5) dxPx += TILE_W;

            float dx = dxPx / rx;
            float dy = (y - cy) / ry;
            if (abs(dx) > 1.32 || abs(dy) > 1.32) continue;
            float r2 = dx * dx + dy * dy;
            if (r2 > 1.56) continue;

            // Convective boiling coordinates: noise rises & curls continuously inside every puff!
            float wx = x - shift;
            float boilRate = layer < 0.5 ? 0.34 : 0.52;
            vec2 boilUv = vec2(wx * 0.048 - t * boilRate * 0.45, y * 0.048 + t * boilRate * 0.72) + meta.z;
            float n1 = fbm(boilUv);
            float n2 = vnoise(vec2(wx * 0.12 + t * 0.35, y * 0.12 + t * 0.55) + meta.z);

            float edgeR = (0.74 + n1 * 0.42 + (n2 - 0.5) * 0.16) * (1.0 - baseFade * 0.25);
            float dist = sqrt(r2);

            if (dist > edgeR) {
              // Crisp plum crevice shadow cast on the bottom-right underside onto clouds behind!
              if (hasCloud && meta.w > 0.5 && dx > 0.04 && dy > 0.10 && dist < edgeR + 0.11) {
                cloudCol = dist < edgeR + 0.06 ? cloudPalette(8.0) : cloudPalette(7.0);
              }
              continue;
            }

            float nxP = dx / edgeR;
            float nyP = dy / edgeR;
            float nzP = sqrt(max(0.02, 1.0 - min(0.99, nxP * nxP + nyP * nyP)));

            // Live internal rolling swirl creates churning golden-orange cauliflower facets!
            vec2 swirlUv = vec2(
              wx * 0.065 + nyP * 1.45 - t * boilRate * 0.55,
              y * 0.065 - nxP * 1.45 + t * boilRate * 0.95
            ) + meta.z * 0.7;
            float swirl = (fbm(swirlUv) - 0.5) * 0.62;
            float bump = (n1 - 0.5) * 0.34 + swirl;

            float ndotl = dot(vec3(nxP, nyP, nzP), lightDir) + bump;
            float rimNorm = clamp((dist / edgeR - 0.64) / 0.36, 0.0, 1.0);
            float sunlitSide = clamp(-nxP * 0.78 - nyP * 0.52, 0.0, 1.0);
            float rimGlow = (rimNorm * rimNorm) * (sunlitSide * sqrt(sunlitSide)) * (0.64 + sunPulse);

            float light = clamp(0.27 + ndotl * 0.46 + rimGlow + meta.x + sunPulse - baseFade * 0.36, 0.0, 1.0);
            cloudCol = cloudPalette(ditherIndex(1.0 - light, 8.0, b, 0.78));
            hasCloud = true;
          }

          if (hasCloud) col = cloudCol;
        }

        // ---- 3. Living distant ridge, rustling treeline, wind-rippled meadow & fireflies ----
        if (y >= 190.0) {
          float meadowY = 228.0;

          // Distant misty blue-teal tree ridge along the horizon.
          float distH = 216.0 - (4.5 * sin(x * 0.025 + u_seed) + 8.5 * vnoise(vec2(x * 0.08, 1.5) + u_seed));
          if (y >= distH && y < meadowY) {
            col = vec3(18.0, 48.0, 56.0) / 255.0;
          }

          // Foreground silhouette treeline with gentle evening breeze rustling the upper canopy.
          float gust = sin(t * 1.8 - x * 0.014) * 1.3;
          float vDist = (nx - 0.44) / 0.20;
          float rDist = (nx - 0.72) / 0.075;
          float valley = exp(-(vDist * vDist));
          float tallRight = exp(-(rDist * rDist));
          float canopyShape = fbm(vec2((x + gust) * 0.055, y * 0.06) + u_seed + 13.0);
          float treeTop = meadowY - (12.0 - valley * 8.5 + tallRight * 22.0 + canopyShape * 15.0);

          if (y >= treeTop && y <= meadowY + 1.0) {
            float leafN = vnoise(vec2((x + gust * 1.4) * 0.26, y * 0.26) + u_seed + 33.0);
            vec3 tCol = vec3(8.0, 18.0, 11.0) / 255.0;
            if ((tallRight > 0.22 || nx > 0.65) && y < meadowY - 3.0) {
              if (leafN > 0.68 && nx < 0.76) tCol = vec3(46.0, 94.0, 34.0) / 255.0;
              else if (leafN > 0.44) tCol = vec3(22.0, 52.0, 24.0) / 255.0;
            }
            col = tCol;
          }

          // Twilight meadow with visible rolling evening wind gusts sweeping across the grass!
          if (y >= meadowY) {
            float mt = (y - meadowY) / (ROWS - meadowY);
            float treeShadow = clamp((nx - 0.56) * 2.2 - mt * 0.35, 0.0, 0.75);
            // Rolling wind ripples travel continuously across the green field.
            float windWave = (fbm(vec2(x * 0.015 - t * 0.95, y * 0.18 - t * 0.15) + u_seed + 77.0) - 0.5) * 0.48;
            float grassStrips = (vnoise(vec2(x * 0.025, y * 0.35) + u_seed) - 0.5) * 0.22;
            col = meadowPalette(ditherIndex(mt * 0.76 + treeShadow + windWave + grassStrips, 3.0, b, 0.72));

            // Lively wind-swaying dark foreground grass blades along the bottom border.
            float bladeCol = floor(x / 5.0);
            float bh = hash2(vec2(bladeCol, u_seed + 9.0));
            float bladeH = 6.0 + bh * 14.0;
            float by = ROWS - 1.0 - y;
            if (by < bladeH) {
              float bt = by / bladeH;
              float windBend = sin(t * (2.2 + bh * 1.4) - bladeCol * 0.35) * 3.0 + 1.2;
              float bx = bladeCol * 5.0 + 2.5 + windBend * bt * bt;
              if (abs(x - bx) < 0.75) {
                col = vec3(10.0, 22.0, 11.0) / 255.0;
              }
            }
          }

          // Warm golden evening fireflies drifting lazily over the dark treeline and meadow!
          if (y > 198.0 && y < 248.0) {
            for (int f = 0; f < 10; f++) {
              float fi = float(f);
              float fh = hash2(vec2(fi * 3.7, u_seed + 55.0));
              float fx = mod(fh * COLS + t * (5.5 + fh * 7.0) + sin(t * 0.9 + fi * 2.1) * 14.0, COLS);
              float fy = 208.0 + hash2(vec2(fi * 5.3, u_seed + 91.0)) * 34.0 + cos(t * 1.1 + fi * 1.7) * 5.5;
              float fd = length(px - vec2(fx, fy));
              if (fd < 1.35) {
                float s = 0.5 + 0.5 * sin(t * (2.0 + fh * 2.5) + fi * 4.2);
                float pulse = 0.25 + 0.75 * (s * s);
                if (pulse > 0.35) {
                  col = mix(col, vec3(253.0, 232.0, 138.0) / 255.0, pulse);
                }
              }
            }
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    function initWebGL() {
      let gl = null;
      try {
        gl = glCanvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
      } catch (e) {
        return null;
      }
      if (!gl) return null;

      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          console.warn('led-flow shader error:', gl.getShaderInfoLog(sh));
          gl.deleteShader(sh);
          return null;
        }
        return sh;
      };

      const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return null;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return null;
      }

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const u = {
        time: gl.getUniformLocation(prog, 'u_time'),
        seed: gl.getUniformLocation(prog, 'u_seed'),
        patchX: gl.getUniformLocation(prog, 'u_patchX'),
        puffs: gl.getUniformLocation(prog, 'u_puffs'),
        puffMeta: gl.getUniformLocation(prog, 'u_puffMeta')
      };

      return {
        uploadScene(data) {
          gl.useProgram(prog);
          gl.uniform1f(u.seed, data.seed);
          gl.uniform1f(u.patchX, data.patchX);
          gl.uniform4fv(u.puffs, data.puffs);
          gl.uniform4fv(u.puffMeta, data.puffMeta);
        },
        render(time) {
          gl.viewport(0, 0, COLS, ROWS);
          gl.useProgram(prog);
          gl.uniform1f(u.time, time);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        },
        destroy() {
          gl.deleteProgram(prog);
          gl.deleteShader(vs);
          gl.deleteShader(fs);
          gl.deleteBuffer(buf);
        }
      };
    }

    const gpu = initWebGL();

    // Lightweight 2D fallback (used only if WebGL is unavailable).
    function renderFallback(data, time) {
      const rgb = grid.rgb;
      const shift = Math.floor(time * 14) % TILE_W;
      for (let y = 0; y < ROWS; y++) {
        const ny = y / ROWS;
        for (let x = 0; x < COLS; x++) {
          const i = (y * COLS + x) * 3;
          if (y < 166) {
            rgb[i] = 18; rgb[i + 1] = 68; rgb[i + 2] = 84;
          } else if (y < 220) {
            rgb[i] = 228; rgb[i + 1] = 88; rgb[i + 2] = 30;
          } else {
            rgb[i] = 36; rgb[i + 1] = 72; rgb[i + 2] = 24;
          }
          // Simple moving cloud silhouette in fallback mode.
          if (y < 178) {
            const p0x = (data.puffs[14 * 4] + shift) % TILE_W;
            if (Math.hypot((x - p0x) / 90, (y - 105) / 58) < 1) {
              rgb[i] = 240; rgb[i + 1] = 142; rgb[i + 2] = 44;
            }
          }
          void ny;
        }
      }
      grid.renderRgb();
    }

    return {
      setVariation(value) {
        variation = value;
        sceneData = buildSceneData(variation);
        gpu?.uploadScene(sceneData);
      },
      frame(seconds) {
        const w = canvas.width;
        const h = canvas.height;
        if (!w || !h) return;

        grid.syncSize(w, h);
        if (!sceneData) {
          sceneData = buildSceneData(variation);
          gpu?.uploadScene(sceneData);
        }

        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const time = still ? 2.5 : seconds;

        if (gpu) {
          gpu.render(time);
          grid.renderCanvas(glCanvas);
        } else {
          renderFallback(sceneData, time);
        }
      },
      destroy() {
        gpu?.destroy();
      }
    };
  }
});
