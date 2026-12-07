// The Projects page's liquid under the pointer (lib/zen/ImageFluidEngine: the picture drawn on a canvas with a fluid the cursor pulls
// through it) for the pictures on Selected work and Services.
//
//   const fluid = createFrameFluid(frames);   // frames: the boxes that hold an <img>
//   fluid.lit(frame);                          // call when a frame's picture has been revealed (the light has passed)
//   fluid.destroy();
//
// Only for a screen with a mouse (a phone has no cursor to pull a liquid with), never with reduced motion or data-saver. An engine is
// a WebGL context with its own render targets, so it is made only for a frame that is lit AND near the screen (within 60% of it),
// one at a time and only while the page is at rest (no scroll for 600 ms), and taken away again when the frame is far off: a
// page of six pictures never holds more than two or three. No film grain over the pictures (as on Projects).
import { ImageFluidEngine } from '../lib/zen/ImageFluidEngine.js';

const CONFIG = {
	maxPixelRatio: 1.25,
	fluid: { brushSize: 25, brushStrength: 0.5, distortion: 120, decay: 0.98, trail: 0.8, stopDecay: 0.85, resolution: 0.5 },
	grain: { amount: 0, blend: 0.1 },
};

export function fluidAllowed(): boolean {
	if (typeof window === 'undefined') return false;
	if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return false;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
	const nav = navigator as any;
	if ((nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) || (nav.deviceMemory && nav.deviceMemory <= 2) || nav.connection?.saveData === true) return false;
	return true;
}

export interface FrameFluid {
	lit(frame: HTMLElement): void;
	destroy(): void;
}

export function createFrameFluid(frames: HTMLElement[]): FrameFluid {
	if (!fluidAllowed() || !frames.length) return { lit() {}, destroy() {} };
	const litSet = new Set<HTMLElement>();
	const near = new Set<HTMLElement>();
	const engines = new Map<HTMLElement, ImageFluidEngine>();
	let lastScroll = 0;
	let timer = 0;
	let gone = false;
	const onScroll = () => { lastScroll = performance.now(); };
	window.addEventListener('scroll', onScroll, { passive: true });

	const wants = (f: HTMLElement) => litSet.has(f) && near.has(f);
	const pump = () => {
		timer = 0;
		if (gone) return;
		// away first (frees a context), then one made per turn, at rest
		for (const [f, en] of engines) if (!wants(f)) { en.dispose(); engines.delete(f); }
		const todo = frames.find((f) => wants(f) && !engines.has(f));
		if (!todo) return;
		if (performance.now() - lastScroll < 600) { timer = window.setTimeout(pump, 250); return; }
		engines.set(todo, new ImageFluidEngine(todo, CONFIG));
		timer = window.setTimeout(pump, 400);
	};
	const kick = () => { if (!timer && !gone) timer = window.setTimeout(pump, 0); };

	const io = new IntersectionObserver((entries) => {
		entries.forEach((en) => { if (en.isIntersecting) near.add(en.target as HTMLElement); else near.delete(en.target as HTMLElement); });
		kick();
	}, { rootMargin: '60% 0px', threshold: 0 });
	frames.forEach((f) => io.observe(f));

	return {
		lit(frame) { litSet.add(frame); kick(); },
		destroy() {
			gone = true;
			clearTimeout(timer);
			io.disconnect();
			window.removeEventListener('scroll', onScroll);
			engines.forEach((en) => en.dispose());
			engines.clear();
		},
	};
}
