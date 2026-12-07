// Parallax for pictures that scroll with the page, on every device: a frame's progress through the screen (-1 just coming in at the
// bottom .. 1 leaving at the top) becomes --py (the picture's offset in %, up to +-MAX). The CSS of the page scales the frame's
// children (the picture and, while it runs, the light's canvas) by the same amount and shifts them by --py, so they always line up.
// Only frames on screen are updated; nothing runs with reduced motion. Returns a function that stops it.
export function initImageParallax(frames: HTMLElement[], max = 5): () => void {
	if (!frames.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
	const visible = new Set<HTMLElement>();
	let ticking = false;
	const update = () => {
		ticking = false;
		const vh = window.innerHeight;
		visible.forEach((f) => {
			const r = f.getBoundingClientRect();
			const p = ((r.top + r.height / 2) - vh / 2) / (vh / 2 + r.height / 2);
			f.style.setProperty('--py', (Math.max(-1, Math.min(1, p)) * -max).toFixed(2));
		});
	};
	const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
	const io = new IntersectionObserver((entries) => {
		entries.forEach((e) => { if (e.isIntersecting) visible.add(e.target as HTMLElement); else visible.delete(e.target as HTMLElement); });
		onScroll();
	}, { rootMargin: '20% 0px' });
	frames.forEach((f) => io.observe(f));
	window.addEventListener('scroll', onScroll, { passive: true });
	window.addEventListener('resize', onScroll, { passive: true });
	return () => {
		io.disconnect();
		window.removeEventListener('scroll', onScroll);
		window.removeEventListener('resize', onScroll);
	};
}
