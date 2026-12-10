// A tiny learning version of core.js. It does only three things:
// store artwork variants, create a canvas, and call frame() repeatedly.
window.ArtEngine = (function () {
    'use strict';

    const variants = new Map();

    function register(name, definition) {
        // A definition supplies create(env), which sets up one piece of artwork.
        variants.set(name, definition);
    }

    function mount(container, name) {
        if (!container) throw new Error('ArtEngine.mount needs a container element');
        const definition = variants.get(name);
        if (!definition) throw new Error(`Unknown art variant: ${name}`);

        const canvas = document.createElement('canvas');
        canvas.style.display = 'block';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        container.appendChild(canvas);

        // The engine owns the canvas; the variant chooses Canvas 2D or WebGL.
        const art = definition.create({ canvas });
        let frameId = 0;
        let started;

        function tick(now) {
            // Resizing a canvas clears it, so only change its size when necessary.
            if (canvas.width !== container.clientWidth) canvas.width = container.clientWidth;
            if (canvas.height !== container.clientHeight) canvas.height = container.clientHeight;

            if (started === undefined) started = now;
            art.frame((now - started) / 1000); // requestAnimationFrame gives milliseconds.
            frameId = requestAnimationFrame(tick);
        }

        frameId = requestAnimationFrame(tick);
        return {
            setVariation(value) { art.setVariation?.(value); },
            destroy() {
                cancelAnimationFrame(frameId);
                art.destroy?.(); // Optional cleanup supplied by the variant.
                canvas.remove();
            }
        };
    }

    // Don't expose functions until they actually exist. combine(), palette(),
    // and the other core.js features can be added later, one at a time.
    return { register, mount, get variants() { return Array.from(variants.values()); } };
})();
