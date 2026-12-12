// The About opening, on every device but reduced motion: the title and the light are one scene played on the CLOCK, not scrubbed
// by the scroll (the method of MOBILE-SCROLL.md: one gesture = one step, the same time on every phone, never left half way).
//
// With a mouse / trackpad the visitor keeps the pace in their own hands: a further gesture (wheel, arrow) while it plays hurries
// it on, a gesture up turns it back, Space pauses and resumes it, and a small control (Pause / Skip) sits at the bottom.
//
//   progress 0 = "Who's Behind?" on black, 1 = the light has passed and it is dark again (the scene's timeline, built in about.astro)
//
//  - one gesture (swipe up, wheel, key) plays the scene from the title to the end, in CFG.forwardMs; a second gesture while it
//    plays hurries it on
//  - when it is over the stage lets the page go (hides itself, starts Lenis) and the portrait's tiles (a scrubbed, pinned scene
//    below, about.astro) begin with the first scroll: the stage stops where the first tile starts to come in
//  - at the top of the page a swipe down / wheel up takes the page again and plays the scene back to the title
//  - a restored scroll (back from another page, an anchor) or reduced motion: no stage, the page is simply let go
//
// Only the mechanism lives here: the look (the timeline, the markup) stays in about.astro. Everything tunable is in CFG.

import gsap from 'gsap';
import { createWheelGesture } from './wheelGesture';

export const ABOUT_CFG = {
	forwardMs: 3400,     // ms  title -> the light has passed (a full run)
	backMs: 2200,        // ms  the way back to the title
	hurry: 3.5,          // a second gesture while it plays: the run goes this much faster
	commitDist: 0.06,    // share of the height a swipe must travel ...
	commitSpeed: 0.3,    // ... or this speed, px / ms
	captureAfter: 6,     // px  a drag captures the pointer only after this
	arriveMs: 150,       // ms  the page has come up to the top: the scene plays back after this beat
	readyMs: 700,        // ms  input opens this long after the page has arrived (the title's own entrance)
	failsafeMs: 2800,    // ms  ... and at the latest this long after the stage started
	skipSpeed: 8,        // Skip: the run finishes this much faster (a quick glide to the end, not a cut)
};

export const isAboutStage = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
// a mouse or trackpad (not a finger): gets the pace controls
const hasPointerControls = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

export interface AboutStageHost {
	tl: gsap.core.Timeline;                 // the scene, paused; progress 0 = title, 1 = the light has passed
	setRays: (off: boolean) => void;        // the veil's light goes out / comes back (about.astro)
	pin: HTMLElement;                       // the fixed layer that carries the scene
	copyBusy?: () => boolean;               // the page's copy is still on screen / going out: the scene waits until it is gone (about.astro)
}

export interface AboutStage {
	open(): void;                           // start taking input (the page's entrance is over)
	destroy(): void;
}

export function initAboutStage(host: AboutStageHost): AboutStage {
	const { tl, setRays, pin } = host;
	const root = document.documentElement;
	const C = ABOUT_CFG;

	let on = true;                          // the stage holds the page
	let ready = false;
	let dead = false;
	let lenis: any = null, weStopped = false, lenisRaf = 0, lenisTries = 0;
	let tween: gsap.core.Tween | null = null;
	let heading = 0;                        // where the run is going (0 title, 1 end)
	let drag: { y: number; t: number; id: number; cap: boolean; moved: number } | null = null;
	let gateTimer = 0;
	const menuOpen = () => document.body.classList.contains('oxygen-menu-open');

	// ── holding the page (inline styles: a stylesheet rule for these did not reliably reach the page) ──
	const lock = (yes: boolean) => {
		root.classList.toggle('about-hold', yes);   // html.about-hold { overflow: hidden } (about.astro)
		for (const el of [root.style, document.body.style] as any[]) {
			el.touchAction = yes ? 'none' : '';
			el.overscrollBehavior = yes ? 'none' : '';
			el.userSelect = yes ? 'none' : '';
			el.webkitUserSelect = yes ? 'none' : '';
			el.webkitTouchCallout = yes ? 'none' : '';
		}
	};
	const holdLenis = () => { if (lenis && !lenis.isStopped) { lenis.stop(); weStopped = true; } };
	const releaseLenis = () => { if (lenis && weStopped) { lenis.start(); weStopped = false; } };
	// Lenis is created a frame or so after the page loads: picked up when it appears
	const attachLenis = () => {
		lenis = (window as any).__lenis;
		if (lenis) { if (on) holdLenis(); return; }
		if (++lenisTries < 120) lenisRaf = requestAnimationFrame(attachLenis);
	};
	const keepHeld = () => { if (on) holdLenis(); };

	// ── pace controls (mouse / trackpad): Pause / Play and Skip, shown while the scene runs ──
	let ctl: HTMLElement | null = null, pauseBtn: HTMLButtonElement | null = null;
	if (hasPointerControls()) {
		ctl = document.createElement('div');
		ctl.className = 'about-ctl';
		ctl.setAttribute('role', 'group');
		ctl.setAttribute('aria-label', 'Intro playback');
		pauseBtn = document.createElement('button');
		pauseBtn.type = 'button';
		pauseBtn.textContent = 'Pause';
		const skipBtn = document.createElement('button');
		skipBtn.type = 'button';
		skipBtn.textContent = 'Skip';
		ctl.append(pauseBtn, skipBtn);
		document.body.appendChild(ctl);
		pauseBtn.addEventListener('click', () => togglePause());
		skipBtn.addEventListener('click', () => skip());
	}
	const showCtl = (yes: boolean) => ctl?.classList.toggle('is-on', yes);
	const labelPause = () => { if (pauseBtn) pauseBtn.textContent = tween?.paused() ? 'Play' : 'Pause'; };
	function togglePause() {
		if (!tween) return;
		tween.paused(!tween.paused());
		labelPause();
	}
	// Skip: the run goes on to the end at once, as a quick glide (never a cut), and hands the page over
	function skip() {
		if (!on || !ready || dead) return;
		if (!tween || heading !== 1) play(1);
		tween?.paused(false).timeScale(C.skipSpeed);
		labelPause();
	}

	// ── the run ──
	const play = (to: number) => {
		const from = tl.progress();
		tween?.kill();
		heading = to;
		const dist = Math.abs(to - from);
		if (dist < 0.0005) { tween = null; showCtl(false); if (to === 1) handOff(); return; }
		showCtl(true);
		labelPause();
		tween = gsap.to(tl, {
			progress: to,
			duration: ((to > from ? C.forwardMs : C.backMs) / 1000) * dist,
			ease: 'none',
			overwrite: true,
			onUpdate: () => setRays(tl.progress() >= 0.03),
			onComplete: () => { tween = null; showCtl(false); if (to === 1) handOff(); },
		});
		labelPause();
	};

	// The light has passed and it is dark: the page is let go. Its first scroll begins the portrait's tiles.
	function handOff() {
		if (dead || !on) return;
		on = false;
		showCtl(false);
		pin.style.visibility = 'hidden';
		lock(false);
		releaseLenis();
	}
	// The visitor is back at the top and asks for the title again: the stage takes the page and plays the scene back.
	function engage() {
		if (on || !ready || dead || window.scrollY > 1) return;
		on = true;
		lock(true);
		holdLenis();
		// The copy beside the portrait goes out first: the scene's face is not lit over words that are still fading.
		const start = () => {
			if (dead || !on) return;
			if (host.copyBusy?.()) { gsap.delayedCall(0.05, start); return; }
			pin.style.visibility = '';
			tl.progress(1);
			play(0);
		};
		start();
	}
	// the page came up already past the stage (a restored scroll, an anchor): nothing to play, just let go
	function releaseNow() {
		tween?.kill(); tween = null;
		tl.progress(1);
		setRays(true);
		handOff();
	}

	// one gesture
	const step = (dir: 1 | -1) => {
		if (!ready || dead || menuOpen()) return;
		if (on) {
			// While the scene plays forward the scroll does not touch its pace (no hurrying, no turning back): it runs to the tiles
			// on the clock. (Pause / Skip, the buttons, stay.)
			if (tween && heading === 1 && !tween.paused()) return;
			if (dir > 0) {
				if (tween && heading === 1) { tween.paused(false); labelPause(); }   // paused: a gesture goes on at the same pace
				else play(1);
			} else play(0);
		} else if (dir < 0) engage();
	};

	// ── input ──
	const onKey = (e: KeyboardEvent) => {
		if (!ready || e.altKey || e.ctrlKey || e.metaKey || menuOpen()) return;
		const t = e.target as HTMLElement | null;
		if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
		if (e.key === ' ' && on && tween && heading === 1 && hasPointerControls()) { e.preventDefault(); togglePause(); }   // Space: pause / play
		else if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { if (on) { e.preventDefault(); step(1); } }
		else if (['ArrowUp', 'PageUp'].includes(e.key)) { if (on || window.scrollY <= 1) { if (on) e.preventDefault(); step(-1); } }
	};
	const capture = (e: PointerEvent) => { if (drag) drag.cap = true; try { root.setPointerCapture(e.pointerId); } catch (_) {} };
	const onDown = (e: PointerEvent) => {
		if (e.pointerType === 'mouse' || !ready || menuOpen()) return;
		if (!on && window.scrollY > 1) return;
		drag = { y: e.clientY, t: performance.now(), id: e.pointerId, cap: false, moved: 0 };
		if (on && !(e.target as HTMLElement).closest('button,a')) capture(e);
	};
	const onMove = (e: PointerEvent) => {
		if (!drag || e.pointerId !== drag.id) return;
		drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y));
		if (on && !drag.cap && drag.moved > C.captureAfter) capture(e);
	};
	const onUp = (e: PointerEvent) => {
		if (!drag || e.pointerId !== drag.id) return;
		const y = e.type === 'pointercancel' ? drag.y : e.clientY;   // a cancelled pointer reports y = 0
		const d = y - drag.y, v = d / Math.max(1, performance.now() - drag.t);
		drag = null;
		try { root.releasePointerCapture(e.pointerId); } catch (_) {}
		if (Math.abs(d) > innerHeight * C.commitDist || Math.abs(v) > C.commitSpeed) step(d < 0 ? 1 : -1);
	};
	const wheelStep = createWheelGesture((dir) => step(dir));
	const onWheel = (e: WheelEvent) => {
		if (!ready || menuOpen()) return;
		if (on) e.preventDefault();
		else if (!(e.deltaY < 0 && window.scrollY <= 1)) return;
		wheelStep(e);
	};
	// While the stage holds the page nothing may scroll it; if something does (a restored scroll, an anchor) the stage lets go.
	// Coming back up: the scroll that brings the page to the top is the last one (the dark of the top is that one scroll): the
	// stage takes the page by itself and plays back to the title, without a further gesture started exactly at the top.
	let lastY = window.scrollY, arriveTimer = 0;
	const onScroll = () => {
		keepHeld();
		const y = window.scrollY;
		if (on && y > 1) releaseNow();
		else if (!on && ready && y <= 1 && lastY > 1 && y < lastY) {
			clearTimeout(arriveTimer);
			arriveTimer = window.setTimeout(engage, C.arriveMs);   // (engage checks the page is still at the top)
		}
		lastY = y;
	};

	// ── start ──
	root.classList.add('about-stage');
	tl.pause(0);
	if (window.scrollY > 1) { on = false; tl.progress(1); setRays(true); pin.style.visibility = 'hidden'; }
	else { pin.style.visibility = ''; lock(true); }
	attachLenis();
	gateTimer = window.setTimeout(() => { ready = true; }, C.failsafeMs);

	addEventListener('keydown', onKey);
	document.addEventListener('touchstart', keepHeld, { capture: true, passive: true });
	document.addEventListener('pointerdown', keepHeld, { capture: true, passive: true });
	addEventListener('wheel', onWheel, { passive: false });
	document.addEventListener('pointerdown', onDown);
	document.addEventListener('pointermove', onMove);
	document.addEventListener('pointerup', onUp);
	document.addEventListener('pointercancel', onUp);
	addEventListener('scroll', onScroll, { passive: true });

	return {
		open() { if (!dead) { clearTimeout(gateTimer); gateTimer = window.setTimeout(() => { ready = true; }, C.readyMs); } },
		destroy() {
			dead = true;
			tween?.kill();
			cancelAnimationFrame(lenisRaf);
			clearTimeout(gateTimer); clearTimeout(arriveTimer);
			removeEventListener('keydown', onKey);
			document.removeEventListener('touchstart', keepHeld, true);
			document.removeEventListener('pointerdown', keepHeld, true);
			removeEventListener('wheel', onWheel);
			document.removeEventListener('pointerdown', onDown);
			document.removeEventListener('pointermove', onMove);
			document.removeEventListener('pointerup', onUp);
			document.removeEventListener('pointercancel', onUp);
			removeEventListener('scroll', onScroll);
			lock(false);
			releaseLenis();
			ctl?.remove();
			// Nothing visual is undone here: destroy runs in astro:before-swap, a moment before the page is replaced, and taking the
			// stage class off / un-hiding the pin re-laid the old page out for a frame (the title could flash up in Safari). Astro
			// replaces <html>'s attributes on the swap anyway, and a re-init sets the pin's state itself (see the start).
		},
	};
}
