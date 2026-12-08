// The "liquid cursor" on pictures: the picture is drawn on a canvas and the pointer pulls a fluid through it (lib/zen/ImageFluidEngine,
// the same as the project gallery). Desktop with a mouse only; nothing with reduced motion. Returns a function that stops it.
import { ImageFluidEngine } from '../lib/zen/ImageFluidEngine.js';

export function initFluidFrames(frames: HTMLElement[]): () => void {
	const ok = window.matchMedia('(min-width: 1025px) and (hover: hover) and (pointer: fine)').matches
		&& !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (!ok || !frames.length) return () => {};
	const engines = frames.map((f) => new ImageFluidEngine(f, {
		maxPixelRatio: 1.5,
		fluid: { brushSize: 25, brushStrength: 0.5, distortion: 120, decay: 0.98, trail: 0.8, stopDecay: 0.85, resolution: 0.5 },
		grain: { amount: 0, blend: 0 },
	}));
	return () => engines.forEach((e) => e.dispose());
}
