# Synthesized Pixel Meadow banner

Preview: `http://localhost:8765/?banner=synthesized-splats#banner`

This is a **new image**, not the original portrait scaled to a banner. The source PNG is decoded from its binary bytes. Small 32×32 source patches are classified as meadow, flower-rich meadow, water and dark bank. The banner is assembled at its actual viewport resolution by choosing patches whose overlaps match their neighbors, feathering the overlap to fill seams. A newly composed winding channel chooses which source-derived texture occupies each pixel. A flat Three.js point represents every pixel in the generated image, and a second set of points provides restrained vegetation and water motion. No whole-image paste, mirrored edge strips, stretched portrait, geometry-based plants, lighting or external imagery is used.

The native reconstruction of the **newly synthesized raster** was checked with WebGL `readPixels` in headless Chrome 158: at a 1280 × 520 banner, **0 RGB-mismatched pixels** out of 665,600. This does **not** mean the new panorama is pixel-identical to the original 613 × 891 portrait; new composition and gap filling necessarily change pixel positions and some blended seam colors.

Two animated screenshots at different times differed at **137,842 of 665,600 banner pixels**, with **0 changed pixels outside the banner**. Also checked at a 480 px viewport. The pause button hides the moving layer and reveals the exact synthesized foundation; reduced-motion preference starts with motion off.
