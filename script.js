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
  const themeSelect = document.getElementById('theme');
  themeSelect.value = document.documentElement.dataset.theme;
  try {
    const savedArt = localStorage.getItem('header-art');
    const selected = savedArt === 'experiment' ? 'draft' : savedArt;
    if ([...artSelect.options].some(option => option.value === selected)) artSelect.value = selected;
  } catch (error) { /* Storage may be unavailable. */ }
  let variation = 0;
  let lucumrMount = null;
  let draftMount = null;
  let japaneseMount = null;
  const header = document.getElementById('header-image');
  const inspectSelect = document.getElementById('inspect-art');
  const inspector = document.getElementById('layer-inspector');
  const layerBackground = document.getElementById('layer-background');
  const layerGrid = document.getElementById('layer-grid');
  layerBackground.addEventListener('change', () => {
    inspector.dataset.layerBackground = layerBackground.value;
  });

  function layerNote(message) {
    const note = document.createElement('p');
    note.className = 'layer-note';
    note.textContent = message;
    layerGrid.appendChild(note);
  }

  // Strata and Sketchbook pass us their actual temporary wash/pencil canvases.
  // Copy immediately: Strata releases its canvases after uploading to WebGL.
  window.headerLayerInspector = {
    capture(source, images) {
      const active = artSelect.value === 'ridgeline' ? 'strata' : artSelect.value;
      if (source !== active) return;
      if (layerGrid.dataset.source !== source) {
        layerGrid.replaceChildren();
        layerGrid.dataset.source = source;
        for (const [label] of images) {
          const figure = document.createElement('figure');
          figure.className = 'layer-card';
          const viewport = document.createElement('div');
          viewport.className = 'layer-viewport';
          const canvas = document.createElement('canvas');
          canvas.setAttribute('aria-hidden', 'true');
          const caption = document.createElement('figcaption');
          caption.textContent = label;
          viewport.appendChild(canvas);
          figure.append(viewport, caption);
          layerGrid.appendChild(figure);
        }
        layerNote(source === 'strata'
          ? 'Paper, sky, and atmospheric effects are composed in the shader, not separate canvases.'
          : 'These are the working wash and pencil canvases; the final fade is applied during composition.');
      }
      images.forEach(([, image], index) => {
        const canvas = layerGrid.querySelectorAll('.layer-card canvas')[index];
        if (!canvas || !image.width || !image.height) return;
        const scale = Math.min(1, 1600 / image.width);
        const w = Math.max(1, Math.round(image.width * scale));
        const h = Math.max(1, Math.round(image.height * scale));
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(image, 0, 0, w, h);
      });
    }
  };

  function updateScene() {
    const name = sceneSelect?.value || 'quiet';
    if (draftMount) draftMount.setScene(name, variation);
    if (japaneseMount) japaneseMount.setScene(name, variation);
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
    document.body.dataset.art = artSelect.value;
    inspectSelect.value = artSelect.value;
    draftMount?.destroy();
    draftMount = null;
    japaneseMount?.destroy();
    japaneseMount = null;
    layerGrid.replaceChildren();
    delete layerGrid.dataset.source;
    if (artSelect.value === 'draft' || artSelect.value === 'japanese-rise') {
      lucumrMount?.destroy();
      lucumrMount = null;
      if (artSelect.value === 'draft') draftMount = DraftArt.mount(header, layerGrid);
      else japaneseMount = JapaneseRiseArt.mount(header, layerGrid);
    } else {
      if (artSelect.value === 'classic') {
        layerNote('Classic is drawn in one WebGL shader; it has no separate wash or pencil canvases to display.');
      } else {
        layerNote('Rendering layers…');
      }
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
  inspectSelect.addEventListener('change', () => selectArt(inspectSelect.value));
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
  switchArt();
})();
