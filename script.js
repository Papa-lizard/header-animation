// Switch between the imported artwork and our independent canvas renderer.
(() => {
  const tagPalette = {
    politics: ['register', '#a8233a', .5, .9],
    rust: ['subject', '#a8431a', .25, .55],
    history: ['register', '#6b4a32', .6, .2],
    tutorial: ['register', '#d9b866', .1, .35],
    engineering: ['subject', '#2f3e6b', .2, .4],
    web: ['subject', '#3d8fc4', .55, .5],
    ai: ['subject', '#7d5ba6', .7, .7],
    culture: ['register', '#c8527a', .75, .5],
    life: ['register', '#c9963a', .9, .25]
  };
  LucumrArt.loadData({ total: 50, tags: Object.fromEntries(
    Object.entries(tagPalette).map(([name, [role, color, loose, energy]]) =>
      [name, { role, color, loose, energy, count: 2 }])
  ), facets: {} });

  const scenes = {
    quiet: { tags: [], energy: .27, wander: .72 },
    wild: { tags: ['politics', 'rust', 'history'], energy: .85, wander: .28 },
    technical: { tags: ['tutorial', 'engineering', 'web'], energy: .56, wander: .38 },
    clouds: { tags: ['ai', 'culture', 'life'], energy: .42, wander: .85 }
  };
  const sceneSelect = document.getElementById('scene');
  const artSelect = document.getElementById('art');
  const bannerSelect = document.getElementById('banner-select');
  const densitySelect = document.getElementById('density-mode');
  const splatFrame = document.getElementById('splat-frame');
  const splatToggle = document.getElementById('splat-toggle');
  const synthToggle = document.getElementById('synth-toggle');
  const motionPreview = new URLSearchParams(location.search).get('motion');
  let splatPlaying = motionPreview === 'off' ? false : motionPreview === 'on' ? true
    : !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  splatToggle.textContent = splatPlaying ? 'Pause motion' : 'Play motion';
  let synthPlaying = splatPlaying;
  synthToggle.textContent = synthPlaying ? 'Pause motion' : 'Play motion';
  const regenerateBanner = document.getElementById('regenerate-banner');
  const themeSelect = document.getElementById('theme');
  themeSelect.value = document.documentElement.dataset.theme;
  try {
    const savedArt = localStorage.getItem('header-art');
    const selected = savedArt === 'experiment' ? 'draft' : savedArt;
    if ([...artSelect.options].some(option => option.value === selected)) artSelect.value = selected;
    const savedBanner = localStorage.getItem('banner-art');
    if (bannerSelect && [...bannerSelect.options].some(option => option.value === savedBanner)) {
      bannerSelect.value = savedBanner;
    }
  } catch (error) { /* Storage may be unavailable. */ }
  const previewBanner = new URLSearchParams(location.search).get('banner');
  if ([...bannerSelect.options].some(option => option.value === previewBanner)) bannerSelect.value = previewBanner;
  const previewDensity = new URLSearchParams(location.search).get('density');
  if ([...densitySelect.options].some(option => option.value === previewDensity)) densitySelect.value = previewDensity;
  const previewFrame = new URLSearchParams(location.search).get('frame');
  if ([...splatFrame.options].some(option => option.value === previewFrame)) splatFrame.value = previewFrame;
  let variation = 0;
  let bannerVariation = 0;
  let lucumrMount = null;
  let draftMount = null;
  let japaneseMount = null;
  let contourMount = null;
  let studyMount = null;
  let bannerMount = null;
  let bannerRequest = 0;
  const header = document.getElementById('header-image');
  const banner = document.getElementById('banner-art');

  function switchBanner() {
    if (document.body.dataset.layout !== 'banner') return;
    bannerMount?.destroy();
    bannerMount = null;
    banner.replaceChildren();
    banner.removeAttribute('data-loading');
    banner.removeAttribute('data-unavailable');
    banner.removeAttribute('data-image-splats');
    banner.removeAttribute('data-synthesized-splats');
    banner.removeAttribute('data-frame');
    const request = ++bannerRequest;
    const chosen = bannerSelect?.value || 'meadow-stream';
    document.body.dataset.banner = chosen;
    banner.setAttribute('aria-label', chosen === 'synthesized-splats'
      ? 'Source-guided wide meadow with the original river bends and flower banks extended by generated source-pixel patterns, animated as splats'
      : chosen === 'image-splats'
      ? 'Original meadow image reconstructed as animated pixel splats, with a drifting breeze and water shimmer'
      : chosen === 'density-study'
      ? `Static meadow density study: ${densitySelect.value} vegetation around a winding creek`
      : chosen === 'three-meadow'
      ? 'Fine-pixel Three.js study of two static wild plants with detailed leaves and yellow florets'
      : chosen === 'meadow-stream'
      ? 'Animated winding creek through lush green grasses and yellow wildflowers'
      : chosen === 'led-flow'
      ? 'Pure 768 by 256 RGB LED matrix showing vibrant pixel-art orange sunset clouds over a dark treeline and meadow'
      : chosen === 'led-display'
      ? 'Pure 384 by 128 LED matrix showing a 3D folded stippled particle orb'
      : chosen === 'tree-canopy'
      ? 'Stylized upward-looking green tree canopy with crown shyness and drifting painted clouds in the sky behind'
      : 'Abstract banner artwork');
    const usesEngine = chosen === 'meadow-stream' || chosen === 'led-flow' || chosen === 'led-display' || chosen === 'tree-canopy';
    if (regenerateBanner) regenerateBanner.hidden = !usesEngine;
    if (chosen === 'three-meadow') {
      banner.setAttribute('data-loading', '');
      banner.textContent = 'Preparing weed study…';
      import('./banner/three-meadow.js?v=17').then(({ mount }) => {
        if (request !== bannerRequest || document.body.dataset.layout !== 'banner') return;
        banner.removeAttribute('data-loading');
        banner.replaceChildren();
        bannerMount = mount(banner);
      }).catch(error => {
        if (request !== bannerRequest || document.body.dataset.layout !== 'banner') return;
        console.error('Three.js weed study unavailable.', error);
        banner.removeAttribute('data-loading');
        banner.setAttribute('data-unavailable', '');
        banner.textContent = '3D rendering is unavailable in this browser. Enable WebGL to view the weed study.';
      });
    } else if (chosen === 'image-splats') {
      banner.setAttribute('data-loading', '');
      banner.textContent = 'Preparing image splats…';
      import('./banner/animated-image-splats.js?v=3').then(({ mount }) =>
        mount(banner, { frame: splatFrame.value,
          isCurrent: () => request === bannerRequest && document.body.dataset.layout === 'banner' })
      ).then(instance => {
        if (request !== bannerRequest || document.body.dataset.layout !== 'banner') {
          instance.destroy();
          return;
        }
        banner.removeAttribute('data-loading');
        bannerMount = instance;
        bannerMount.setFrame(splatFrame.value);
        bannerMount.setPlaying(splatPlaying);
      }).catch(error => {
        if (request !== bannerRequest || document.body.dataset.layout !== 'banner') return;
        console.error('Animated image splats unavailable.', error);
        banner.removeAttribute('data-loading');
        banner.replaceChildren();
        banner.setAttribute('data-image-splats', '');
        banner.dataset.frame = splatFrame.value;
        const image = document.createElement('img');
        image.src = 'assets/reference-landscape.png';
        image.alt = '';
        const warning = document.createElement('div');
        warning.className = 'splat-warning';
        warning.textContent = 'Showing the original image. Animated splats require WebGL.';
        banner.append(image, warning);
      });
    } else if (chosen === 'synthesized-splats') {
      banner.setAttribute('data-loading', '');
      banner.textContent = 'Outpainting source-pixel meadow…';
      import('./banner/synthesized-image-splats.js?v=7').then(({ mount }) =>
        mount(banner, { isCurrent: () => request === bannerRequest && document.body.dataset.layout === 'banner' })
      ).then(instance => {
        if (request !== bannerRequest || document.body.dataset.layout !== 'banner') {
          instance.destroy(); return;
        }
        banner.removeAttribute('data-loading');
        bannerMount = instance;
        bannerMount.setPlaying(synthPlaying);
      }).catch(error => {
        if (request !== bannerRequest || document.body.dataset.layout !== 'banner') return;
        console.error('Synthesized pixel meadow unavailable.', error);
        banner.removeAttribute('data-loading');
        banner.setAttribute('data-unavailable', '');
        banner.textContent = `Scene synthesis unavailable: ${error.message}`;
      });
    } else if (chosen === 'density-study') {
      bannerMount = DensityStudyArt.mount(banner);
      bannerMount.setMode(densitySelect.value);
    } else if (usesEngine) {
      bannerMount = ArtEngine.mount(banner, chosen);
      bannerMount.setVariation(bannerVariation);
    } else {
      bannerMount = BannerArt.mount(banner);
    }
  }

  function layoutFromHash() {
    return location.hash === '#banner' ? 'banner' : 'header';
  }

  function switchLayout(layout, { updateHash = true } = {}) {
    const next = layout === 'banner' ? 'banner' : 'header';
    const targetHash = `#${next}`;
    if (updateHash && location.hash !== targetHash) {
      history.pushState(null, '', targetHash);
    }
    if (document.body.dataset.layout === next && (next === 'banner' ? bannerMount : (lucumrMount || draftMount || japaneseMount || contourMount || studyMount))) {
      return;
    }
    if (next === 'banner') {
      lucumrMount?.destroy(); lucumrMount = null;
      draftMount?.destroy(); draftMount = null;
      japaneseMount?.destroy(); japaneseMount = null;
      contourMount?.destroy(); contourMount = null;
      studyMount?.destroy(); studyMount = null;
      document.body.dataset.layout = 'banner';
      switchBanner();
    } else {
      ++bannerRequest;
      bannerMount?.destroy(); bannerMount = null;
      document.body.dataset.layout = 'header';
      switchArt();
    }
    document.querySelectorAll('.layout-tab').forEach(tab => {
      tab.setAttribute('aria-pressed', String(tab.dataset.layout === next));
    });
  }
  document.querySelectorAll('.layout-tab').forEach(button => {
    button.addEventListener('click', () => switchLayout(button.dataset.layout));
  });
  window.addEventListener('hashchange', () => switchLayout(layoutFromHash(), { updateHash: false }));
  window.addEventListener('popstate', () => switchLayout(layoutFromHash(), { updateHash: false }));
  function updateScene() {
    const name = sceneSelect?.value || 'quiet';
    if (draftMount) draftMount.setScene(name, variation);
    if (japaneseMount) japaneseMount.setScene(name, variation);
    if (contourMount) contourMount.setScene(name, variation);
    if (studyMount) studyMount.setVariation(variation);
    if (lucumrMount) {
      const scene = scenes[name];
      lucumrMount.setPost({
        kind: 'post', slug: `header/${name}`, salt: String(variation),
        date: '2025-05-14', tags: scene.tags, shape: 'h8 p160 p250 h5 p120',
        facets: { energy: scene.energy, wander: scene.wander }
      });
    }
  }

  function switchArt() {
    if (document.body.dataset.layout !== 'header') return;
    document.body.dataset.art = artSelect.value;
    draftMount?.destroy();
    draftMount = null;
    japaneseMount?.destroy();
    japaneseMount = null;
    contourMount?.destroy();
    contourMount = null;
    studyMount?.destroy();
    studyMount = null;
    header.setAttribute('aria-label', artSelect.value === 'contour-flow'
      ? 'Animated cyan topographic contour lines on a charcoal background'
      : artSelect.value === 'water-ripples' ? 'Painterly blue water with two animated droplet ripples'
      : artSelect.value === 'classic-study' ? 'Pulsing circle learning demo'
      : 'Generative watercolor landscape header');
    if (artSelect.value === 'classic-study' || artSelect.value === 'water-ripples') {
      lucumrMount?.destroy();
      lucumrMount = null;
      studyMount = ArtEngine.mount(header, artSelect.value);
    } else if (artSelect.value === 'draft' || artSelect.value === 'japanese-rise' || artSelect.value === 'contour-flow') {
      lucumrMount?.destroy();
      lucumrMount = null;
      if (artSelect.value === 'draft') draftMount = DraftArt.mount(header, null);
      else if (artSelect.value === 'japanese-rise') japaneseMount = JapaneseRiseArt.mount(header, null);
      else contourMount = ContourFlowArt.mount(header, null);
    } else {
      if (lucumrMount) lucumrMount.setVariant(artSelect.value);
      else lucumrMount = LucumrArt.mount({
        header, variant: artSelect.value,
        post: { kind: 'index', slug: 'initial' }
      });
    }
    updateScene();
  }
  function selectArt(value) {
    artSelect.value = value;
    try { localStorage.setItem('header-art', value); } catch (error) { /* Ignore. */ }
    switchArt();
  }
  artSelect.addEventListener('change', () => selectArt(artSelect.value));
  bannerSelect?.addEventListener('change', () => {
    try { localStorage.setItem('banner-art', bannerSelect.value); } catch (error) { /* Ignore. */ }
    switchBanner();
  });
  densitySelect?.addEventListener('change', () => {
    if (bannerSelect.value !== 'density-study') return;
    banner.setAttribute('aria-label', `Static meadow density study: ${densitySelect.value} vegetation around a winding creek`);
    bannerMount?.setMode?.(densitySelect.value);
  });
  splatFrame?.addEventListener('change', () => {
    bannerMount?.setFrame?.(splatFrame.value);
    if (bannerSelect.value === 'image-splats') banner.dataset.frame = splatFrame.value;
  });
  splatToggle?.addEventListener('click', () => {
    splatPlaying = !splatPlaying;
    splatToggle.textContent = splatPlaying ? 'Pause motion' : 'Play motion';
    bannerMount?.setPlaying?.(splatPlaying);
  });
  synthToggle?.addEventListener('click', () => {
    synthPlaying = !synthPlaying;
    synthToggle.textContent = synthPlaying ? 'Pause motion' : 'Play motion';
    bannerMount?.setPlaying?.(synthPlaying);
  });
  regenerateBanner?.addEventListener('click', () => {
    bannerVariation++;
    bannerMount?.setVariation?.(bannerVariation);
  });
  sceneSelect?.addEventListener('change', updateScene);
  document.getElementById('regenerate')?.addEventListener('click', () => { variation++; updateScene(); });
  themeSelect.addEventListener('change', () => {
    document.documentElement.dataset.theme = themeSelect.value;
    try { localStorage.setItem('header-theme', themeSelect.value); } catch (error) { /* Ignore. */ }
  });
  const height = document.getElementById('height');
  height?.addEventListener('input', () => {
    document.documentElement.style.setProperty('--art-height', `${height.value}px`);
    document.getElementById('height-value').value = `${height.value}px`;
  });
  const initialLayout = layoutFromHash();
  if (location.hash !== `#${initialLayout}`) {
    history.replaceState(null, '', `#${initialLayout}`);
  }
  switchLayout(initialLayout, { updateHash: false });
})();
