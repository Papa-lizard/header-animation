# Image-to-splat reconstruction — acceptance check

Source: `assets/reference-landscape.png` (downloaded directly as PNG bytes)

- Source SHA-256: `496a8012c088bd388e89f424b9192823386c5f6a3d85e9490b8a61f7dad58730`
- PNG: 613 × 891, 8-bit RGBA, non-interlaced; all 546,183 alpha values are 255.
- Representation: 546,183 Three.js `Points`, each at `(x + 0.5, y + 0.5, 0)`, with source RGB as normalized unsigned-byte vertex attributes and `gl_PointSize = 1`.
- Projection: orthographic, front-on, native 613 × 891 framebuffer. No lighting, filtering, tone mapping, dithering, depth, animation or procedural recoloring.
- Test: decoded raw PNG channels versus bottom-up WebGL `readPixels` output, compared at every coordinate.
- Measured in Chrome 158 with software WebGL: **0 RGB-mismatched pixels; 0 mismatched channels; 0 alpha mismatches; mean absolute RGB error 0; maximum channel error 0.**

Run `python3 -m http.server 8765` from the project root and open `http://localhost:8765/experiments/image-splats.html`. The page presents the source and reconstruction side by side at 1:1 size and repeats the pixel comparison in the current browser. WebGL and `DecompressionStream` support are required. The source PNG and experiment are independent of the existing banner implementations.
