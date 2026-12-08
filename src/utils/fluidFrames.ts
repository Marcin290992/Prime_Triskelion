// The "liquid cursor" on pictures: the picture is drawn on a canvas and the pointer pulls a fluid through it (lib/zen/ImageFluidEngine,
// the same as the project gallery). Desktop with a mouse only; nothing with reduced motion. Returns a function that stops it.
// Making an engine (a WebGL context, shaders, the picture as a texture) costs tens of milliseconds, so they are made one at a
// time (120 ms apart), for frames that are near the screen, starting a moment after the page has opened.
import { ImageFluidEngine } from '../lib/zen/ImageFluidEngine.js';

export function initFluidFrames(frames: HTMLElement[]): () => void {
	const ok = window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches
		&& !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (!ok || !frames.length) return () => {};

	const engines = new Map<HTMLElement, ImageFluidEngine>();
	const queue: HTMLElement[] = [];
	const queued = new Set<HTMLElement>();
	let timer = 0;
	let dead = false;

	const pump = () => {
		timer = 0;
		if (dead) return;
		const f = queue.shift();
		if (!f) return;
		if (!engines.has(f)) {
			engines.set(f, new ImageFluidEngine(f, {
				maxPixelRatio: 1.25,
				fluid: { brushSize: 25, brushStrength: 0.5, distortion: 120, decay: 0.98, trail: 0.8, stopDecay: 0.85, resolution: 0.4 },
				grain: { amount: 0, blend: 0 },
			}));
		}
		// one at a time, a short breath between (the first one at once, so the effect is there when the visitor reaches the picture)
		timer = window.setTimeout(pump, 120);
	};

	const io = new IntersectionObserver((entries) => entries.forEach((e) => {
		const f = e.target as HTMLElement;
		if (!e.isIntersecting || queued.has(f)) return;
		queued.add(f);
		io.unobserve(f);
		queue.push(f);
		if (!timer) timer = window.setTimeout(pump, 0);
	}), { rootMargin: '80% 0px' });

	// not while the page is still arriving (the transition's entrance)
	const start = window.setTimeout(() => frames.forEach((f) => io.observe(f)), 350);

	return () => {
		dead = true;
		clearTimeout(start);
		clearTimeout(timer);
		io.disconnect();
		engines.forEach((e) => e.dispose());
		engines.clear();
	};
}
