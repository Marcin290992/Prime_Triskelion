// A picture revealed by a band of light (plain WebGL, no dependencies).
//
// The <img> in the page is drawn into a canvas that covers the host box
// (object-fit: cover, centred). As the progress goes 0 -> 1 a tilted beam
// sweeps across the box left to right: behind it the picture is there (it
// settles from a slight zoom), ahead of it there is only the dark. The beam
// itself glows warm with a thin cool streak, and has passed completely by 1,
// where the canvas shows the plain picture.
//
// Frames are drawn only when the progress changes — no permanent rAF loop.
// Returns null without WebGL; the caller then falls back to a plain fade.

export interface BeamReveal {
	/** The picture's texture has been made (before that nothing can be drawn). */
	isReady(): boolean;
	setProgress(p: number): void;
	destroy(): void;
	canvas: HTMLCanvasElement;
}

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform float uP;
uniform float uAspect;
uniform float uAxis;   // 0: the light sweeps left to right, 1: from the top down
varying vec2 vUv;

const float BEAM_WIDTH = 0.11;
const float BEAM_GAIN = 1.1;
const float ZOOM = 1.1;
const vec2 PIVOT = vec2(0.5, 0.45);

void main() {
  float p = clamp(uP, 0.0, 1.0);
  vec2 uv = vUv;
  float tilt = mix(0.35 * (1.0 / max(uAspect, 0.3)), 0.22, uAxis);
  float xAcross = uv.x + (uv.y - 0.5) * tilt;
  float xDown = (1.0 - uv.y) + (uv.x - 0.5) * tilt;
  float x = mix(xAcross, xDown, uAxis);
  float reach = abs(tilt) * 0.5 + 2.5 * BEAM_WIDTH;
  float head = mix(-reach, 1.0 + reach, p);

  // the picture settles in from a slight zoom as the light goes over it
  vec2 st = PIVOT + (uv - PIVOT) / mix(ZOOM, 1.0, p);
  vec3 pic = texture2D(uTex, vec2(clamp(st.x, 0.001, 0.999), 1.0 - clamp(st.y, 0.001, 0.999))).rgb;

  float reveal = smoothstep(head + BEAM_WIDTH * 0.3, head - BEAM_WIDTH * 0.3, x);
  float fade = smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.9, 1.0, p));
  float glow = exp(-pow((x - head) / BEAM_WIDTH, 2.0)) * fade * BEAM_GAIN;
  float streakAcross = exp(-abs(uv.y - 0.5) * 50.0) * exp(-abs(uv.x - head) * 1.4);
  float streakDown = exp(-abs(uv.x - 0.5) * 50.0) * exp(-abs((1.0 - uv.y) - head) * 1.4);
  float streak = mix(streakAcross, streakDown, uAxis);
  // the thin streak through the middle belongs to the sideways sweep only; coming down from the top the edge is enough
  float flare = streak * fade * BEAM_GAIN * 0.5 * (1.0 - uAxis);

  vec3 col = pic * reveal;
  col *= 1.0 + glow * 0.3;
  col += vec3(1.0, 0.95, 0.85) * glow * 0.55 + vec3(0.75, 0.85, 1.0) * flare;
  gl_FragColor = vec4(col, 1.0);
}`;

// The same light as an overlay (utils/beamReveal option `overlay`): ahead of the light the canvas is TRANSPARENT (what is under it
// shows), the picture is the page's grey, dimmed one (as the .pw__pic CSS draws it), and the light itself is the site's red.
const FRAG_OVERLAY = FRAG
	.replace('vec3 col = pic * reveal;', `float lum = dot(pic, vec3(0.299, 0.587, 0.114));
  pic = vec3(clamp((lum - 0.5) * 1.1 + 0.5, 0.0, 1.0) * 0.78);
  vec3 col = pic * reveal;`)
	.replace('vec3(1.0, 0.95, 0.85) * glow * 0.55 + vec3(0.75, 0.85, 1.0) * flare', 'vec3(1.0, 0.24, 0.10) * glow * 0.85 + vec3(1.0, 0.5, 0.3) * flare')
	.replace('gl_FragColor = vec4(col, 1.0);', 'gl_FragColor = vec4(col, clamp(max(reveal, max(glow, flare)), 0.0, 1.0));');

// The opening of the Projects ribbon (src/lib/zen/shaders/ribbon.js, introReveal), for a single picture: a front of light that
// is torn into an ink-like edge by noise, with a hard bright core, a halo, the red / green / blue pulled apart behind it, and
// grain on the edge. The numbers are the ribbon's own (its `intro` config). The Projects front climbs from the bottom; this
// one comes DOWN from the top.
// (the original light, its noise worked out live: the Projects page, whose opening is made at the click and must be ready at once)
const FRAG_INK = `
precision highp float;
uniform sampler2D uTex;
uniform float uP;
uniform float uTime;
uniform float uAspect;
uniform float uPx;
uniform float uSeed;
uniform float uFlip;   // 0: the front comes down from the top, 1: it climbs from the bottom (as on the Projects ribbon)
varying vec2 vUv;

const float SCALE = 1.1;
const float SPEED = 0.4;
const float SPREAD = 0.45;
const float WARP = 3.5;
const float TWIST = 1.5;
const float STREAKS = 0.8;
const float CORE_W = 0.002;
const float CORE_I = 3.0;
const float MID_W = 0.03;
const float MID_I = 0.55;
const float OUTER_W = 0.35;
const float OUTER_I = 0.26;
const float HALO_W = 0.04;
const float FRINGE = 0.0005;
const float ABERR = 0.004;
const float GRAIN = 0.75;

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
// Value noise read from a small repeating random texture (uNoise, 128x128, bilinear): the same smooth lattice noise as
// before, but one texture read instead of four hashes and three mixes. It ran ~12 times for every pixel of every frame.
uniform sampler2D uNoise;
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return texture2D(uNoise, (i + f + 0.5) / 128.0).r;
}
float introFbm(vec2 p) {
  // three octaves, not the ribbon's four: the finest one is lost on a moving edge, and this runs for every pixel
  return (valueNoise(p) * 0.5 + valueNoise(p * 2.0) * 0.25 + valueNoise(p * 4.0) * 0.125) * 1.1428571;
}
float inkNoise(vec2 p, float t) {
  vec2 warp = vec2(introFbm(p + t), introFbm(p + vec2(5.2, 1.3) - t));
  return introFbm(p + (warp - 0.5) * WARP);
}
mat2 introRotate(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}
float introGlow(float width, float x) {
  float t = clamp(1.0 - x / width, 0.0, 1.0);
  return t * t * t;
}
float introSplit(float d) {
  return FRINGE + ABERR * max(d, 0.0);
}
float edgeLight(float trail, float streak, float aa) {
  float behind = max(trail, 0.0);
  float ahead = max(-trail, 0.0);
  float core = (1.0 - smoothstep(0.0, max(CORE_W, aa), abs(trail))) * CORE_W / max(CORE_W, aa);
  float spill = trail > 0.0
    ? introGlow(MID_W, behind) * MID_I + introGlow(OUTER_W, behind) * OUTER_I * streak
    : introGlow(HALO_W, ahead) * MID_I;
  return core * CORE_I + spill;
}

void main() {
  // the card in the ribbon's own units (a share of the screen's height; the card is 0.65 of it tall)
  float height = 0.65;
  float width = height * uAspect;
  vec2 q = vec2((vUv.x - 0.5) * width, mix(1.0 - vUv.y, vUv.y, uFlip) * height);   // y grows away from the edge the front starts at
  float aa = 1.5 * height / max(uPx, 1.0);

  float start = -(0.5 * SPREAD + HALO_W + introSplit(SPREAD));
  float end = height + 0.5 * SPREAD + max(MID_W, OUTER_W) + introSplit(height + SPREAD);
  float front = mix(start, end, clamp(uP, 0.0, 1.0));

  float r = max(q.y, 0.0);
  float t = uTime * SPEED;
  vec2 n = introRotate(TWIST * front / (1.0 + 2.0 * r)) * q + uSeed;
  float offset = (inkNoise(n * SCALE, t) - 0.5) * SPREAD;
  float streak = mix(1.0, 2.0 * introFbm(vec2(q.x * 6.0, r * 1.5 - t)), STREAKS);
  float trail = front - q.y - offset;

  vec3 trails = trail + vec3(1.0, 0.0, -1.0) * introSplit(r);
  vec3 light = vec3(edgeLight(trails.r, streak, aa), edgeLight(trails.g, streak, aa), edgeLight(trails.b, streak, aa));
  float stored = 0.5 + (hash(vec3(gl_FragCoord.xy, uTime)) - 0.5) * 0.264;
  light *= max(1.0 + GRAIN * (stored * 2.0 - 1.0) / 0.132, 0.0);
  light = 1.0 - exp(-light);

  vec3 pic = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  float shown = smoothstep(-aa, aa, trail);
  float alpha = max(shown, max(light.r, max(light.g, light.b)));
  vec3 rgb = (pic * shown + light) / max(alpha, 1e-4);
  gl_FragColor = vec4(rgb * alpha, 1.0);
}`;

// The same light with its edge's noise BAKED into a small texture (style 'inkbaked': Services, Selected work): about 2.5x lighter on the GPU.
const FRAG_INK_BAKED = `
precision highp float;
uniform sampler2D uTex;
uniform float uP;
uniform float uTime;
uniform float uAspect;
uniform float uPx;
uniform float uSeed;
uniform float uFlip;   // 0: the front comes down from the top, 1: it climbs from the bottom (as on the Projects ribbon)
varying vec2 vUv;

const float SCALE = 1.1;
const float SPEED = 0.4;
const float SPREAD = 0.45;
const float WARP = 3.5;
const float TWIST = 1.5;
const float STREAKS = 0.8;
const float CORE_W = 0.002;
const float CORE_I = 3.0;
const float MID_W = 0.03;
const float MID_I = 0.55;
const float OUTER_W = 0.35;
const float OUTER_I = 0.26;
const float HALO_W = 0.04;
const float FRINGE = 0.0005;
const float ABERR = 0.004;
const float GRAIN = 0.75;

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
// The torn edge's noise is BAKED: instead of ~12 reads of a noise texture for every pixel of every frame, the edge's offset and the streaks are
// worked out once on the CPU (bakeInk below) into a small texture, two moments of the noise (the start and the end of the run) in one RGBA
// texel: R, G = offset and streak early in the run, B, A = late. The shader reads it once and blends the two by how far the run is.
uniform sampler2D uMap;
float introGlow(float width, float x) {
  float t = clamp(1.0 - x / width, 0.0, 1.0);
  return t * t * t;
}
float introSplit(float d) {
  return FRINGE + ABERR * max(d, 0.0);
}
float edgeLight(float trail, float streak, float aa) {
  float behind = max(trail, 0.0);
  float ahead = max(-trail, 0.0);
  float core = (1.0 - smoothstep(0.0, max(CORE_W, aa), abs(trail))) * CORE_W / max(CORE_W, aa);
  float spill = trail > 0.0
    ? introGlow(MID_W, behind) * MID_I + introGlow(OUTER_W, behind) * OUTER_I * streak
    : introGlow(HALO_W, ahead) * MID_I;
  return core * CORE_I + spill;
}

void main() {
  // the card in the ribbon's own units (a share of the screen's height; the card is 0.65 of it tall)
  float height = 0.65;
  float width = height * uAspect;
  vec2 q = vec2((vUv.x - 0.5) * width, mix(1.0 - vUv.y, vUv.y, uFlip) * height);   // y grows away from the edge the front starts at
  float aa = 1.5 * height / max(uPx, 1.0);

  float start = -(0.5 * SPREAD + HALO_W + introSplit(SPREAD));
  float end = height + 0.5 * SPREAD + max(MID_W, OUTER_W) + introSplit(height + SPREAD);
  float front = mix(start, end, clamp(uP, 0.0, 1.0));

  // Where the front has not come yet, or has long passed, nothing of the light reaches the pixel (the noise moves the edge by at most
  // +-SPREAD/2, the glow behind it ends at OUTER_W): skip the noise and the light there. Same picture, a good part of the work saved.
  float dist = front - q.y;
  if (dist > 0.6) { gl_FragColor = vec4(texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb, 1.0); return; }
  if (dist < -0.3) { gl_FragColor = vec4(0.0); return; }

  float r = max(q.y, 0.0);
  vec4 m = texture2D(uMap, vUv);
  float k = smoothstep(0.0, 1.0, clamp(uP, 0.0, 1.0));
  float offset = (mix(m.r, m.b, k) - 0.5) * SPREAD;
  float trail = front - q.y - offset;
  // with the real edge known: no light further than the glow reaches (OUTER_W behind it, HALO_W ahead)
  if (trail > 0.4) { gl_FragColor = vec4(texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb, 1.0); return; }
  if (trail < -0.06) { gl_FragColor = vec4(0.0); return; }
  float streak = mix(1.0, 2.0 * mix(m.g, m.a, k), STREAKS);

  vec3 trails = trail + vec3(1.0, 0.0, -1.0) * introSplit(r);
  vec3 light = vec3(edgeLight(trails.r, streak, aa), edgeLight(trails.g, streak, aa), edgeLight(trails.b, streak, aa));
  // grain on the light, only where there is light (most pixels have none)
  if (max(light.r, max(light.g, light.b)) > 0.0004) {
    float stored = 0.5 + (hash(vec3(gl_FragCoord.xy, uTime)) - 0.5) * 0.264;
    light *= max(1.0 + GRAIN * (stored * 2.0 - 1.0) / 0.132, 0.0);
    light = 1.0 - exp(-light);
  }

  vec3 pic = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  float shown = smoothstep(-aa, aa, trail);
  float alpha = max(shown, max(light.r, max(light.g, light.b)));
  vec3 rgb = (pic * shown + light) / max(alpha, 1e-4);
  gl_FragColor = vec4(rgb * alpha, 1.0);
}`;

// ── The baked noise (a CPU port of the shader's value noise: the same lattice, smoothing, octaves and warp) ──
let _lattice: Uint8Array | null = null;
function lattice(): Uint8Array {
	if (_lattice) return _lattice;
	const L = new Uint8Array(128 * 128);
	let seed = 1337;
	for (let k = 0; k < L.length; k++) { seed = (seed * 1664525 + 1013904223) >>> 0; L[k] = seed >>> 24; }
	return (_lattice = L);
}
function vnoise(L: Uint8Array, px: number, py: number): number {
	const ix = Math.floor(px), iy = Math.floor(py);
	let fx = px - ix, fy = py - iy;
	fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
	const x0 = ((ix % 128) + 128) % 128, y0 = ((iy % 128) + 128) % 128, x1 = (x0 + 1) & 127, y1 = (y0 + 1) & 127;
	const a = L[y0 * 128 + x0] + (L[y0 * 128 + x1] - L[y0 * 128 + x0]) * fx;
	const b = L[y1 * 128 + x0] + (L[y1 * 128 + x1] - L[y1 * 128 + x0]) * fx;
	return (a + (b - a) * fy) / 255;
}
function fbm3(L: Uint8Array, px: number, py: number): number {
	return (vnoise(L, px, py) * 0.5 + vnoise(L, px * 2, py * 2) * 0.25 + vnoise(L, px * 4, py * 4) * 0.125) * 1.1428571;
}
/** One moment of the noise into `out` (RGBA texels; channels `c` and `c + 1`): the edge's offset and the streak, for a front at `frontRef`. */
function bakeInk(out: Uint8Array, mw: number, mh: number, aspect: number, seed: number, flip: boolean, frontRef: number, t: number, c: number) {
	const L = lattice();
	const SCALE = 1.1, WARP = 3.5, TWIST = 1.5, height = 0.65, width = height * aspect;
	for (let j = 0; j < mh; j++) {
		const v = (j + 0.5) / mh;
		const qy = (flip ? v : 1 - v) * height;
		const r = Math.max(qy, 0);
		const ang = TWIST * frontRef / (1 + 2 * r), cs = Math.cos(ang), sn = Math.sin(ang);
		for (let i = 0; i < mw; i++) {
			const qx = ((i + 0.5) / mw - 0.5) * width;
			const px = (cs * qx - sn * qy + seed) * SCALE, py = (sn * qx + cs * qy + seed) * SCALE;
			const wx = fbm3(L, px + t, py + t), wy = fbm3(L, px + 5.2 - t, py + 1.3 - t);
			const val = fbm3(L, px + (wx - 0.5) * WARP, py + (wy - 0.5) * WARP);
			const g = fbm3(L, qx * 6, r * 1.5 - t);
			const o = (j * mw + i) * 4 + c;
			out[o] = Math.max(0, Math.min(255, Math.round(val * 255)));
			out[o + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
		}
	}
}

const NO_IMAGE_WEBGL_TEST = false;

// A tilted band of white light (the hero's, cooling to grey) sweeps over the frame (ported from the V0 "light image"). Behind the band: the picture, settling from
// 1.1x zoom; ahead of it: fully transparent, so the dim picture under the canvas stays in view. The texture is already cropped to the canvas.
const FRAG_SCAN = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uP;
void main() {
  float z = 1.0 + 0.1 * pow(1.0 - uP, 3.0);
  vec2 uv = (vUv - 0.5) / z + 0.5;
  vec3 tex = texture2D(uTex, vec2(uv.x, 1.0 - uv.y)).rgb;
  float s = (vUv.x + (1.0 - vUv.y) * 0.35) / 1.35;
  float p = mix(-0.2, 1.2, uP);
  float d = p - s;
  float fadeOut = 1.0 - smoothstep(0.88, 1.0, uP);
  float behind = smoothstep(0.0, 0.045, d);
  float glow = exp(-abs(d) * 16.0) * 0.9 * fadeOut;
  float core = exp(-d * d * 12000.0) * fadeOut;
  vec3 red = vec3(0.86, 0.89, 0.95);   // the hero's light: white falling off into a cool grey (was the site red)
  vec3 hot = vec3(1.0, 1.0, 1.0);
  vec3 pic = tex + red * exp(-max(d, 0.0) * 9.0) * 0.28 * fadeOut;
  float a = clamp(behind + glow * (1.0 - behind) + core, 0.0, 1.0);
  vec3 col = pic * behind + red * glow * (1.0 - behind * 0.6) + hot * core;
  gl_FragColor = vec4(min(col, vec3(a)), a);
}`;

export function initBeamReveal(host: HTMLElement, img: HTMLImageElement, options: { axis?: 'x' | 'y'; style?: 'beam' | 'ink' | 'inkbaked' | 'scan'; seed?: number; maxDpr?: number; from?: 'top' | 'bottom'; overlay?: boolean } = {}): BeamReveal | null {
	// TEMPORARY TEST: true = no WebGL light on pictures (callers fall back to their plain fade). Set to false to bring it back.
	if (NO_IMAGE_WEBGL_TEST) return null;
	const canvas = document.createElement('canvas');
	canvas.setAttribute('aria-hidden', 'true');
	canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block;z-index:1';
	const gl = canvas.getContext('webgl', { alpha: !!options.overlay, antialias: false, depth: false });
	if (!gl) return null;

	const compile = (type: number, src: string) => {
		const s = gl.createShader(type)!;
		gl.shaderSource(s, src);
		gl.compileShader(s);
		return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
	};
	const vs = compile(gl.VERTEX_SHADER, VERT);
	// overlay (ink style only): ahead of the light the canvas is TRANSPARENT, so what is under it (the old picture) stays in view
	const fs = compile(gl.FRAGMENT_SHADER, options.style === 'scan' ? FRAG_SCAN : (options.style === 'ink' || options.style === 'inkbaked')
		? ((options.style === 'inkbaked' ? FRAG_INK_BAKED : FRAG_INK).replace('gl_FragColor = vec4(rgb * alpha, 1.0);', options.overlay ? 'gl_FragColor = vec4(rgb * alpha, alpha);' : 'gl_FragColor = vec4(rgb * alpha, 1.0);'))
		: (options.overlay ? FRAG_OVERLAY : FRAG));
	if (!vs || !fs) return null;
	const prog = gl.createProgram()!;
	gl.attachShader(prog, vs);
	gl.attachShader(prog, fs);
	gl.linkProgram(prog);
	if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
	gl.useProgram(prog);

	const buf = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, buf);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
	const aPos = gl.getAttribLocation(prog, 'aPos');
	gl.enableVertexAttribArray(aPos);
	gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
	const uP = gl.getUniformLocation(prog, 'uP');
	const uTime = gl.getUniformLocation(prog, 'uTime');
	const uPx = gl.getUniformLocation(prog, 'uPx');
	gl.uniform1f(gl.getUniformLocation(prog, 'uSeed'), options.seed ?? 0);
	gl.uniform1f(gl.getUniformLocation(prog, 'uFlip'), options.from === 'bottom' ? 1 : 0);
	const uAspect = gl.getUniformLocation(prog, 'uAspect');
	gl.uniform1i(gl.getUniformLocation(prog, 'uTex'), 0);
	gl.uniform1f(gl.getUniformLocation(prog, 'uAxis'), options.axis === 'y' ? 1 : 0);

	const isInk = options.style === 'inkbaked';   // (the baked light only: everything below that waits for the map, defers or adapts is for it)
	let mapTex: WebGLTexture | null = null;
	if (options.style === 'ink') {
		// the random lattice, made once per context from a fixed seed (the same noise every time)
		const N = 128;
		const data = new Uint8Array(N * N * 4);
		let seed = 1337;
		for (let k = 0; k < data.length; k += 4) {
			seed = (seed * 1664525 + 1013904223) >>> 0;
			const v = seed >>> 24;
			data[k] = data[k + 1] = data[k + 2] = v;
			data[k + 3] = 255;
		}
		gl.activeTexture(gl.TEXTURE1);
		const noiseTex = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, noiseTex);
		gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
		gl.uniform1i(gl.getUniformLocation(prog, 'uNoise'), 1);
		gl.activeTexture(gl.TEXTURE0);
	}
	if (isInk) {
		// the baked noise lives in texture unit 1 (filled by bake() below, a moment after the context)
		gl.activeTexture(gl.TEXTURE1);
		mapTex = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, mapTex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.uniform1i(gl.getUniformLocation(prog, 'uMap'), 1);
		gl.activeTexture(gl.TEXTURE0);
	}

	let progress = 0;
	let raf = 0;
	let ready = false, texOk = false, mapOk = false;
	const refresh = () => { ready = texOk && (!isInk || mapOk); if (ready) requestDraw(); };
	let sized = false;
	// Adaptive resolution: the full size of the canvas (baseW x baseH) is what the texture is made at; if the frames come slowly while
	// the light runs (a slower GPU, two lights at once) the canvas itself is drawn smaller (down to 45%) and the browser stretches it.
	// A fast machine never leaves 100%, so nothing changes there.
	let baseW = 0, baseH = 0, scale = 1, slow = 0, prevTick = 0, gone = false, upW = 0, upH = 0;
	const applySize = () => {
		canvas.width = Math.max(2, Math.round(baseW * scale));
		canvas.height = Math.max(2, Math.round(baseH * scale));
		gl!.viewport(0, 0, canvas.width, canvas.height);
		gl!.uniform1f(uPx, canvas.height);
	};
	const tex = gl.createTexture();

	// The texture is the photo already cropped (cover, centred) and scaled to
	// the canvas's own pixel size by the browser's resampler, so it is as sharp
	// as the <img> it stands in for.
	const upload = () => {
		if (gone || !sized || !img.naturalWidth || !baseW) return;
		const cw = Math.round(baseW), ch = Math.round(baseH);
		if (texOk && cw === upW && ch === upH) return;   // already made at this size
		// the crop follows the <img>'s own object-position (not always the centre), or the picture jumps when the canvas goes
		const op = getComputedStyle(img).objectPosition.split(' ');
		const fx = op[0]?.endsWith('%') ? parseFloat(op[0]) / 100 : 0.5;
		const fy = op[1]?.endsWith('%') ? parseFloat(op[1]) / 100 : 0.5;
		const nw = img.naturalWidth, nh = img.naturalHeight;
		const sc = Math.max(cw / nw, ch / nh);
		const give = (src: TexImageSource) => {
			gl.bindTexture(gl.TEXTURE_2D, tex);
			gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			texOk = true;
			upW = cw; upH = ch;
			refresh();
		};
		// Cropped and scaled on a 2D canvas (~15 ms). (createImageBitmap with a resize was tried: measured 6x worse, ~100 ms on the main thread.)
		const viaCanvas = () => {
			const c2 = document.createElement('canvas');
			c2.width = cw; c2.height = ch;
			const x = c2.getContext('2d');
			if (!x) return;
			const dw = nw * sc, dh = nh * sc;
			x.imageSmoothingEnabled = true;
			x.imageSmoothingQuality = 'high';
			x.drawImage(img, (cw - dw) * fx, (ch - dh) * fy, dw, dh);
			give(c2);
		};
		viaCanvas();
	};

	// (desktop Safari can fire `load` before we listen: decode() and a couple of
	// retries make sure the texture is made whichever comes first)
	// The first picture upload is made a moment AFTER the context (not in the same task): context + shader and the 15 ms resample were one
	// 40 ms frame. Later ones (a resize) go straight through.
	const later = () => { if (texOk || !isInk) upload(); else setTimeout(upload, 60); };
	img.decode?.().then(later).catch(() => {});
	img.addEventListener('load', later);
	const t1 = setTimeout(() => { if (!ready) upload(); }, 400);
	const t2 = setTimeout(() => { if (!ready) upload(); }, 1500);

	// The baked noise for this box's proportions: two moments of the run, each in its own task (a few ms apiece), a moment after the context.
	let mapAspect = 0, bakeTimer = 0;
	const bake = () => {
		if (!isInk || !sized) return;
		const aspect = host.clientWidth / Math.max(1, host.clientHeight);
		if (mapOk && Math.abs(aspect - mapAspect) < 0.02) return;
		clearTimeout(bakeTimer);
		const mw = 128, mh = Math.max(48, Math.min(192, Math.round(mw / aspect)));
		const data = new Uint8Array(mw * mh * 4);
		const flip = options.from === 'bottom';
		const seed = options.seed ?? 0;
		bakeTimer = window.setTimeout(() => {
			bakeInk(data, mw, mh, aspect, seed, flip, 0.2, 0, 0);
			bakeTimer = window.setTimeout(() => {
				bakeInk(data, mw, mh, aspect, seed, flip, 0.8, 1.6, 2);
				if (gone) return;
				gl!.activeTexture(gl!.TEXTURE1);
				gl!.bindTexture(gl!.TEXTURE_2D, mapTex);
				gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, mw, mh, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, data);
				gl!.activeTexture(gl!.TEXTURE0);
				mapAspect = aspect;
				mapOk = true;
				refresh();
			}, 20);
		}, 20);
	};

	function layout() {
		const W = host.clientWidth || 1, H = host.clientHeight || 1;
		const dpr = Math.min(window.devicePixelRatio || 1, options.maxDpr ?? 2, 4096 / Math.max(W, H));
		baseW = Math.round(W * dpr); baseH = Math.round(H * dpr);
		applySize();
		gl!.uniform1f(uAspect, W / H);
		sized = true;
		later();
		bake();
		draw();   // resizing clears the canvas: draw again in this very frame
	}

	function requestDraw() { if (!raf) raf = requestAnimationFrame(draw); }

	let lastDraw = 0;
	// At most ~60 draws a second (the ink light ~45: its edge is noise, it moves slowly across a small picture, and the shader is the heavy one): on a 144 Hz screen the light was redrawn 144 times a second, more than twice the work for
	// an edge nobody can tell from 60. (A draw called directly, with no timestamp, always goes through.)
	function draw(ts?: number) {
		raf = 0;
		if (typeof ts === 'number' && isInk && progress > 0 && progress < 1) {
			// measured on every animation frame (not only the ones that draw): 34 ms or more between frames (under ~30 fps) three times running -> draw smaller
			if (prevTick && ts - prevTick > 34) slow++; else if (slow > 0) slow--;
			prevTick = ts;
			if (slow >= 3 && scale > 0.46) { scale = Math.max(0.45, scale * 0.8); slow = 0; applySize(); lastDraw = -1e9; }   // (resizing clears the canvas: draw in this very frame)
		} else prevTick = 0;
		if (typeof ts === 'number' && ts - lastDraw < (isInk ? 22 : 15)) { raf = requestAnimationFrame(draw); return; }
		lastDraw = typeof ts === 'number' ? ts : performance.now();
		const g = gl!;
		g.clearColor(0, 0, 0, options.overlay ? 0 : 1);
		g.clear(g.COLOR_BUFFER_BIT);
		if (!ready) return;
		g.activeTexture(g.TEXTURE0);
		g.bindTexture(g.TEXTURE_2D, tex);
		g.uniform1f(uP, progress);
		if (uTime) g.uniform1f(uTime, (performance.now() / 1000) % 1000);
		g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
	}

	host.insertBefore(canvas, host.firstChild);
	const ro = new ResizeObserver(layout);
	ro.observe(host);
	layout();

	return {
		canvas,
		isReady: () => ready,
		setProgress(p: number) {
			const v = p < 0 ? 0 : p > 1 ? 1 : p;
			if (v === progress) return;
			progress = v;
			requestDraw();
		},
		destroy() {
			gone = true;
			clearTimeout(bakeTimer);
			ro.disconnect();
			if (raf) cancelAnimationFrame(raf);
			clearTimeout(t1);
			clearTimeout(t2);
			img.removeEventListener('load', upload);
			canvas.remove();
			gl.getExtension('WEBGL_lose_context')?.loseContext();
		},
	};
}

/**
 * Compiles the ink light's shader once on a throw-away 1x1 context, in idle time, so the first real card does not pay for it as it is
 * made (the first compile is ~70 ms on the main thread: a dropped frame right where the visitor stops to read). The browser keeps the
 * translated program, so the later contexts' compile is fast.
 */
export function warmBeamShader(): void {
	if (NO_IMAGE_WEBGL_TEST) return;
	try {
		const c = document.createElement('canvas');
		c.width = c.height = 1;
		const gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false });
		if (!gl) return;
		const make = (type: number, src: string) => {
			const sh = gl.createShader(type)!;
			gl.shaderSource(sh, src);
			gl.compileShader(sh);
			return sh;
		};
		const prog = gl.createProgram()!;
		gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT));
		gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG_SCAN));
		gl.linkProgram(prog);
		gl.getProgramParameter(prog, gl.LINK_STATUS); // reading the status makes it finish
		gl.getExtension('WEBGL_lose_context')?.loseContext();
	} catch (e) { /* only a warm-up */ }
}

