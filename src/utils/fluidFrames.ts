// The "liquid cursor" on pictures: the picture is drawn on a canvas and the pointer pulls a fluid through it (lib/zen/ImageFluidEngine,
// the same as the project gallery). Desktop with a mouse only; nothing with reduced motion. Returns a function that stops it.
// Making an engine (a WebGL context, shaders, the picture as a texture) costs tens of milliseconds, so it is NOT done as the page
// opens or while it scrolls (that was a visible hitch in the page transition): only after the page has settled, one frame at a
// time, for frames that are near the screen, and only while the page is at rest.
import { ImageFluidEngine } from '../lib/zen/ImageFluidEngine.js';

export function initFluidFrames(frames: HTMLElement[]): () => void {
	const ok = window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches
		&& !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (!ok || !frames.length) return () => {};

	const engines = new Map<HTMLElement, ImageFluidEngine>();
	const queue: HTMLElement[] = [];
	const queued = new Set<HTMLElement>();
	let lastScroll = 0;
	let timer = 0;
	let dead = false;
	const onScroll = () => { lastScroll = performance.now(); };
	window.addEventListener('scroll', onScroll, { passive: true });

	const pump = () => {
		timer = 0;
		if (dead) return;
		if (performance.now() - lastScroll < 500) { timer = window.setTimeout(pump, 300); return; }
		const f = queue.shift();
		if (!f) return;
		const make = () => {
			if (dead || engines.has(f)) return;
			engines.set(f, new ImageFluidEngine(f, {
				maxPixelRatio: 1.5,
				fluid: { brushSize: 25, brushStrength: 0.5, distortion: 120, decay: 0.98, trail: 0.8, stopDecay: 0.85, resolution: 0.5 },
				grain: { amount: 0, blend: 0 },
			}));
		};
		if ('requestIdleCallback' in window) (window as any).requestIdleCallback(make, { timeout: 1500 }); else make();
		timer = window.setTimeout(pump, 450);
	};

	const io = new IntersectionObserver((entries) => entries.forEach((e) => {
		const f = e.target as HTMLElement;
		if (!e.isIntersecting || queued.has(f)) return;
		queued.add(f);
		io.unobserve(f);
		queue.push(f);
		if (!timer) timer = window.setTimeout(pump, 0);
	}), { rootMargin: '60% 0px' });

	// not while the page is still arriving (the transition's entrance)
	const start = window.setTimeout(() => frames.forEach((f) => io.observe(f)), 1500);

	return () => {
		dead = true;
		clearTimeout(start);
		clearTimeout(timer);
		io.disconnect();
		window.removeEventListener('scroll', onScroll);
		engines.forEach((e) => e.dispose());
		engines.clear();
	};
}
