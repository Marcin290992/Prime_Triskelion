// A picture frame grows from a little smaller to full size as it comes up the screen, tied to the scroll (nothing to wait for).
// Uses the CSS `scale` property (its own property, so it does not touch the frame's transform / reveal). Nothing runs with
// reduced motion. Returns a function that stops it.
export function initScrollGrow(frames: HTMLElement[]): () => void {
	if (!frames.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
	const from = window.matchMedia('(hover: none) and (pointer: coarse)').matches ? 0.94 : 0.88;
	const visible = new Set<HTMLElement>();
	let ticking = false;
	frames.forEach((f) => { f.style.transformOrigin = '50% 100%'; });
	const update = () => {
		ticking = false;
		const vh = window.innerHeight;
		visible.forEach((f) => {
			const top = f.getBoundingClientRect().top;
			const t = Math.max(0, Math.min(1, (vh * 0.98 - top) / (vh * 0.26)));
			f.style.scale = String(from + (1 - from) * t);
		});
	};
	const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
	const io = new IntersectionObserver((entries) => {
		entries.forEach((e) => { if (e.isIntersecting) visible.add(e.target as HTMLElement); else visible.delete(e.target as HTMLElement); });
		onScroll();
	}, { rootMargin: '10% 0px' });
	frames.forEach((f) => io.observe(f));
	window.addEventListener('scroll', onScroll, { passive: true });
	window.addEventListener('resize', onScroll, { passive: true });
	return () => {
		io.disconnect();
		window.removeEventListener('scroll', onScroll);
		window.removeEventListener('resize', onScroll);
		frames.forEach((f) => { f.style.scale = ''; f.style.transformOrigin = ''; });
	};
}
