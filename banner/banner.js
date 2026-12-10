// Banner experiments live here, independently of ArtEngine and art/*.js.
// This first background is intentionally simple; future banners can replace it.
window.BannerArt = (() => {
  function mount(element) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    element.appendChild(canvas);

    function draw() {
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      const dark = document.documentElement.dataset.theme === 'dark';
      const background = ctx.createLinearGradient(0, 0, width, height);
      background.addColorStop(0, dark ? '#10263f' : '#c9dce6');
      background.addColorStop(.55, dark ? '#235278' : '#88aec3');
      background.addColorStop(1, dark ? '#426b87' : '#e5edf0');
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);

      // Broad, quiet arcs leave the left side free for the banner's message.
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const offset = i * height * .16;
        ctx.beginPath();
        ctx.moveTo(width * .46, height * 1.2 - offset);
        ctx.bezierCurveTo(width * .68, height * .9 - offset,
          width * .7, height * .12 - offset, width * 1.1, height * .2 - offset);
        ctx.lineWidth = height * (.08 + i * .013);
        ctx.strokeStyle = dark ? 'rgba(190,223,236,.08)' : 'rgba(255,255,255,.17)';
        ctx.stroke();
      }
      ctx.restore();
    }

    const resize = new ResizeObserver(draw);
    resize.observe(element);
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    draw();
    return {
      destroy() {
        resize.disconnect();
        theme.disconnect();
        canvas.remove();
      }
    };
  }
  return { mount };
})();
