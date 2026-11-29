// A row you swipe sideways (the Three Pillars on a phone, plain CSS scroll-snap) next to Lenis.
//
// Lenis drives touch itself (syncTouch) and calls preventDefault on a touchmove it takes as a vertical scroll, which cancels the
// browser's own sideways pan for the whole gesture. It works out the direction from each tiny move on its own, so a thumb's first
// bit of jitter was enough to make it vertical and the row "was hard to scroll". (Its allowNestedScroll, which would leave such
// a row alone, is off by default and not direction-aware.)
//
// So a gesture that starts on an element with `data-h-scroll` gets a direction lock: undecided for the first few pixels, then
// 'x' or 'y' from how far the finger has gone in total. Lenis ignores the gesture while it is undecided or 'x' (the browser pans
// the row), and takes it as usual when it is 'y' (the page scrolls). The row itself has `touch-action: pan-x`, so a vertical
// swipe on it is not panned by the browser (nothing to fight Lenis) and a sideways one is.
//
// `hScrollPrevent` is Lenis's `prevent` option (Layout.astro).

const DECIDE_PX = 7;   // total travel after which the direction is chosen

let lock: '?' | 'x' | 'y' | null = null;
let x0 = 0, y0 = 0;

export const hScrollPrevent = (node: Element): boolean => !!node.hasAttribute?.('data-h-scroll') && lock !== null && lock !== 'y';

if (typeof document !== 'undefined' && !(window as any).__ptHScroll) {
	(window as any).__ptHScroll = true;
	const opts = { passive: true, capture: true } as const;
	document.addEventListener('touchstart', (e) => {
		const el = e.target as Element | null;
		if (!el?.closest?.('[data-h-scroll]')) { lock = null; return; }
		const t = e.touches[0];
		x0 = t.clientX; y0 = t.clientY; lock = '?';
	}, opts);
	document.addEventListener('touchmove', (e) => {
		if (lock !== '?') return;
		const t = e.touches[0];
		const dx = Math.abs(t.clientX - x0), dy = Math.abs(t.clientY - y0);
		if (Math.max(dx, dy) < DECIDE_PX) return;
		lock = dx > dy ? 'x' : 'y';
	}, opts);
	const end = () => { lock = null; };
	document.addEventListener('touchend', end, opts);
	document.addEventListener('touchcancel', end, opts);
}
