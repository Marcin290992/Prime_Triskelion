// The home hero's light on the About page: the same shader (utils/lightRays.ts) and the hero's settings made into a BEAM (a narrow
// cone, sharp denser rays, little glow and haze: wide, soft settings spread it into a stain over the page), from the top RIGHT
// corner, aimed at an angle down onto the title ("Who's Behind?") instead of falling straight down from the top centre.
//
//  - a mouse (desktop) and touch alike: createLightRays; on touch lighter (DPR 1, 24 fps, no cursor effects, as in the hero)
//  - no WebGL2: a copy of HeroSection's initLegacyRays shader (the hero's own touch light), with the source in the corner
//
// The About page's own scene (about.astro) fades the canvas and sets `.rays-off` on the host once the light is out: drawing stops
// then (and while the host is off screen or the tab is hidden), and starts again when the class goes.

import gsap from 'gsap';
import { createLightRays, type LightRaysController } from './lightRays';

export interface AboutLight { destroy(): void; }

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

export function mountAboutLight(host: HTMLElement): AboutLight | null {
	let canvas = host.querySelector<HTMLCanvasElement>('canvas.am-rays');
	if (!canvas) return null;
	const coarse = window.matchMedia('(pointer: coarse)').matches;
	const state = { reveal: document.documentElement.classList.contains('pt-restoring') ? 1 : 0 };
	// the light grows out of its corner as the page arrives (the hero's entrance, shorter)
	const grow = state.reveal < 1 ? gsap.to(state, { reveal: 1, duration: 2.4, delay: 0.25, ease: 'power2.out' }) : null;

	// Where the title is, from the corner: the source sits a fifth of the height above the top right corner, the title in the
	// middle of the screen. The angle follows the screen's shape (a phone is tall, so its light falls steeper).
	const aim = () => {
		const w = canvas.offsetWidth || innerWidth, h = canvas.offsetHeight || innerHeight;
		return Math.atan2(0.5 * w, 0.7 * h);   // radians off straight down, towards the left
	};

	type Ctl = { start(): void; stop(): void; resize(): void; destroy(): void; relayout(): void };
	let ctl: Ctl | null = null;
	const tilt = () => clamp(aim() * 180 / Math.PI, 0, 65);
	const rays: LightRaysController | null = createLightRays(canvas, {
		reveal: () => state.reveal,
		raysOrigin: 'top-right',
		tilt: tilt(),
		intensity: coarse ? 1.1 : 1.5,
		rayLength: coarse ? 1.15 : 3.4,       // (on a tall screen the light's reach is scaled up by lightRays.ts: much shorter here)
		lightSpread: coarse ? 0.07 : 0.14,
		rayDensity: coarse ? 1.2 : 2.2,       // (a phone is narrow: the hero's touch light used a low density to avoid hard bands)
		raySharpness: coarse ? 0.75 : 0.8,
		glow: 0.12,
		haze: 0.0,
		maxDevicePixelRatio: coarse ? 1 : 2,
		frameMs: coarse ? 1000 / 24 : 0,
		mouseInfluence: coarse ? 0 : 0.05,
		cursorShadow: !coarse,
		clickPulse: !coarse,
	});
	if (rays) {
		ctl = {
			start: () => rays.start(), stop: () => rays.stop(), resize: () => rays.resize(), destroy: () => rays.destroy(),
			relayout: () => { rays.update({ tilt: tilt() }); rays.resize(); },
		};
	} else {
		// (the WebGL2 context is taken by the failed attempt: a fresh canvas for the old light)
		const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
		canvas.replaceWith(fresh);
		canvas = fresh;
		ctl = createLegacy(fresh, () => state.reveal);
		if (!ctl) return null;
	}

	// ── when it draws ──
	let visible = true, dead = false;
	const update = () => {
		if (dead) return;
		if (visible && !document.hidden && !host.classList.contains('rays-off')) ctl!.start(); else ctl!.stop();
	};
	const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); });
	io.observe(host);
	const mo = new MutationObserver(update);
	mo.observe(host, { attributes: true, attributeFilter: ['class'] });
	document.addEventListener('visibilitychange', update);
	let lastW = canvas.offsetWidth;
	const onResize = () => {
		if (document.hidden || canvas.offsetWidth === lastW) return;   // (the phone's URL bar changes only the height)
		lastW = canvas.offsetWidth;
		ctl!.relayout();
	};
	window.addEventListener('resize', onResize, { passive: true });
	setTimeout(() => { if (!dead) ctl!.relayout(); }, 220);   // the first height may be a stale one (see Layout.astro)
	update();

	return {
		destroy() {
			dead = true;
			grow?.kill();
			io.disconnect(); mo.disconnect();
			document.removeEventListener('visibilitychange', update);
			window.removeEventListener('resize', onResize);
			ctl!.destroy();
		},
	};
}

// A copy of HeroSection.astro's initLegacyRays (shader, values, 24 fps, DPR 1 on touch), with the source in the top right corner and
// the direction aimed at the title; the hero's own menu / visibility handling is the host's here.
function createLegacy(canvas: HTMLCanvasElement, reveal: () => number) {
	const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
	if (!gl) return null;

	const VERT = `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;
	const highpOk = (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ?? 0) > 0;
	const FRAG = `
		precision ${highpOk ? 'highp' : 'mediump'} float;
		uniform float iTime; uniform vec2 iResolution; uniform vec2 rayPos; uniform vec2 rayDir;
		uniform vec3 raysColor; uniform float raysSpeed; uniform float lightSpread; uniform float rayLength;
		uniform float reveal; uniform float pulsating; uniform float fadeDistance; uniform float saturation;
		uniform vec2 mousePos; uniform float mouseInfluence; uniform float noiseAmount; uniform float distortion;

		float noise(vec2 st) { return fract(sin(dot(st, vec2(12.9898, 78.233))) * 43758.5453123); }

		float rayStrength(vec2 src, vec2 refDir, vec2 coord, float sA, float sB, float spd) {
			vec2  s2c = coord - src;
			float ca  = dot(normalize(s2c), refDir);
			float da  = ca + distortion * sin(iTime * 2.0 + length(s2c) * 0.01) * 0.2;
			float sf  = pow(max(da, 0.0), 1.0 / max(lightSpread * (0.7 + 0.3 * reveal), 0.001)); // the cone opens as the light grows
			float d   = length(s2c);
			float md  = max(iResolution.x * rayLength * reveal, 1.0); // rays reach out from the source
			float lf  = clamp((md - d) / md, 0.0, 1.0);
			float ff  = clamp((iResolution.x * fadeDistance - d) / (iResolution.x * fadeDistance), 0.5, 1.0);
			float pulse = pulsating > 0.5 ? (0.8 + 0.2 * sin(iTime * spd * 3.0)) : 1.0;
			float bs  = clamp(
				(0.45 + 0.15 * sin(da * sA + iTime * spd)) +
				(0.3  + 0.2  * cos(-da * sB + iTime * spd)),
				0.0, 1.0);
			return bs * lf * ff * sf * pulse;
		}

		void main() {
			vec2 coord = vec2(gl_FragCoord.x, iResolution.y - gl_FragCoord.y);
			vec2 fd = rayDir;
			if (mouseInfluence > 0.0) {
				vec2 md = normalize(mousePos * iResolution.xy - rayPos);
				fd = normalize(mix(rayDir, md, mouseInfluence));
			}
			vec4 r1 = vec4(1.0) * rayStrength(rayPos, fd, coord, 36.2214, 21.11349, 1.5 * raysSpeed);
			vec4 r2 = vec4(1.0) * rayStrength(rayPos, fd, coord, 22.3991, 18.0234,  1.1 * raysSpeed);
			vec4 fc = r1 * 0.5 + r2 * 0.4;

			if (noiseAmount > 0.0) {
				float n = noise(coord * 0.01 + iTime * 0.1);
				fc.rgb *= (1.0 - noiseAmount + noiseAmount * n);
			}

			float br = 1.0 - (coord.y / iResolution.y);
			fc.x *= 0.1 + br * 0.8; fc.y *= 0.3 + br * 0.6; fc.z *= 0.5 + br * 0.5;

			if (saturation != 1.0) {
				float g = dot(fc.rgb, vec3(0.299, 0.587, 0.114));
				fc.rgb  = mix(vec3(g), fc.rgb, saturation);
			}
			fc.rgb *= raysColor;
			fc *= 2.1; // overall light strength (touch)
			gl_FragColor = fc;
		}
	`;
	const compile = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
	const prog = gl.createProgram()!;
	gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
	gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
	gl.linkProgram(prog);
	if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
	gl.useProgram(prog);

	const buf = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, buf);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
	const aPos = gl.getAttribLocation(prog, 'a_pos');
	gl.enableVertexAttribArray(aPos);
	gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

	const U: Record<string, WebGLUniformLocation | null> = {};
	['iTime', 'iResolution', 'rayPos', 'rayDir', 'raysColor', 'raysSpeed', 'lightSpread', 'rayLength', 'reveal', 'pulsating', 'fadeDistance', 'saturation', 'mousePos', 'mouseInfluence', 'noiseAmount', 'distortion']
		.forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

	// the hero's touch values
	// (the hero's cone, 0.8, is a wide wash from the top; here it must read as a beam from the corner: much narrower (a phone is so narrow that any wider cone covers the whole screen) and it reaches further)
	const CFG = { speed: 1.0, spread: 0.08, length: 4.5, pulsating: 0.0, fadeDistance: 1.0, saturation: 1.0, mouseInfluence: 0.0, noise: 0.0, distortion: 0.0 };
	const FRAME_MS = 1000 / 24;
	let W = 1, H = 1, raf = 0, last = 0, running = false;

	const resize = () => {
		W = Math.max(1, canvas.offsetWidth); H = Math.max(1, canvas.offsetHeight);   // DPR 1, as the hero's light on touch
		canvas.width = W; canvas.height = H;
		gl.viewport(0, 0, W, H);
	};
	const loop = (ts: number) => {
		raf = 0;
		if (!running) return;
		if (ts - last < FRAME_MS) { raf = requestAnimationFrame(loop); return; }
		last = ts;
		// the source a little beyond the right edge: on a tall, narrow screen the title is almost straight below the corner, and the
		// angle would hardly show. The aim is from there to the title.
		const sx = W * 1.15, sy = -H * 0.2;
		const a = Math.atan2(sx - 0.5 * W, 0.5 * H - sy);   // off straight down, towards the left; y grows downwards in the shader's coordinates
		gl.uniform1f(U.iTime, ts * 0.001);
		gl.uniform2f(U.iResolution, W, H);
		gl.uniform2f(U.rayPos, sx, sy);
		gl.uniform2f(U.rayDir, -Math.sin(a), Math.cos(a));
		gl.uniform3f(U.raysColor, 1, 1, 1);
		gl.uniform1f(U.raysSpeed, CFG.speed);
		gl.uniform1f(U.lightSpread, CFG.spread);
		gl.uniform1f(U.rayLength, CFG.length);
		gl.uniform1f(U.reveal, reveal());
		gl.uniform1f(U.pulsating, CFG.pulsating);
		gl.uniform1f(U.fadeDistance, CFG.fadeDistance);
		gl.uniform1f(U.saturation, CFG.saturation);
		gl.uniform2f(U.mousePos, 0.5, 0.5);
		gl.uniform1f(U.mouseInfluence, CFG.mouseInfluence);
		gl.uniform1f(U.noiseAmount, CFG.noise);
		gl.uniform1f(U.distortion, CFG.distortion);
		gl.drawArrays(gl.TRIANGLES, 0, 6);
		raf = requestAnimationFrame(loop);
	};
	resize();

	return {
		start() { if (running) return; running = true; if (!raf) raf = requestAnimationFrame(loop); },
		stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
		resize,
		relayout: resize,
		destroy() {
			running = false;
			if (raf) cancelAnimationFrame(raf);
			// free the GPU context now (each visit made a new one; see HeroSection's initLegacyRays)
			gl.getExtension('WEBGL_lose_context')?.loseContext();
		},
	};
}
