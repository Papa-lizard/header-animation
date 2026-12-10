// First learning step: one tiny artwork plugged into OUR ArtEngine.
// No shaders yet. Follow: register() -> mount() -> create() -> frame().
window.ArtEngine.register('classic-study', {
  create({ canvas }) {
    // ArtEngine made the canvas. This variant chooses how to draw on it.
    const ctx = canvas.getContext('2d');

    return {
      // ArtEngine calls frame() repeatedly and passes elapsed seconds.
      frame(seconds) {
        const { width, height } = canvas;
        ctx.clearRect(0, 0, width, height);

        // The circle stays centered; its radius changes with time.
        const radius = 20 + 10 * Math.sin(seconds * 4);
        ctx.fillStyle = '#438ec5';
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };
  }
});
