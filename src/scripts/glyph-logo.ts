/*
 * Glyph logo: the Rampear arch as a cloud of particles drawn as ASCII art.
 *
 * The points (public/models/logo-points.bin, sampled from the 3D logo by scripts/logo-points.py)
 * are rendered in a first pass into a tiny target, one texel per character cell, keeping the
 * nearest point's light. A second pass draws every cell of the canvas as a character of the ramp
 * " .:-=+*#%@" in the mono face, denser where the logo is brighter, over a faint drifting haze.
 * The logo assembles from scattered particles once it is on screen, turns slowly, and the
 * particles step aside from the pointer. Behind it, where a page asks (data-dots), a field of
 * dots drifts with a slow noise and lights up around the pointer.
 *
 * Mount: <div data-glyph-logo data-scale="1" data-y="0" data-haze="1" data-dots="0">; the canvas fills it.
 * data-scale-sm / data-y-sm / data-x-sm frame it on phones (under 600 px wide), where it may overflow.
 * data-x / data-y: the model's centre, in view units (the visible half-height is about 1.34).
 * data-frame: a selector, looked up in the host's parent, for an element whose box frames the logo,
 * while the dots fill the whole canvas (the footer: dots behind the columns, the logo at the foot);
 * the logo then assembles once that box comes into view.
 * data-model: another point cloud from public/models (scripts/model-points.py), or "none" for the
 * dot field alone. data-motion: sway (the logo's slow rock, the default), turn (a steady turn) or
 * flip (a faster turn that shows both faces). data-yaw / data-pitch: the resting angle, radians.
 * data-tone="ink": dark glyphs, for the lime band. data-strength: overall opacity, 0..1.
 * data-lazy: the context is made only when the host comes near the screen and given back when it is
 * far again (the section grounds and the footer), so a long page never holds more than a few at
 * once. A host with the class "ground" (SectionGround.astro) draws lighter: finer glyphs on narrow
 * screens, a lower pixel ratio, the model at its set size.
 * data-scene: a whole 3D scene behind the model, over the full canvas: /models/<name>-scene.bin
 * (still scenery) and, with data-flow, /models/<name>-flow.bin (particles that travel), stored in
 * scene units divided by SCENE_UNIT (scripts/model-points.py) around the point the camera looks at.
 * data-scene-cam="yaw,pitch,y,distance" frames it (the camera `distance` units from that point).
 * data-flow="dx,dy,dz,speed,span,centre": the direction of travel (GL axes), units a second, and the
 * stretch it wraps over (centred on `centre` along that direction). data-lane="ax,ay,az,frequency,
 * phase": particles where sin(dot(position, axis) * frequency + phase) is negative travel the other
 * way (two-way lanes). data-scene-fixed: the scene stays put behind the window, like a fixed
 * background, seen through the section's box, so a section taller than the screen shows all of it
 * on every screen; without it, the scene fills the canvas (the thin strips). A scene draws calm (no
 * twinkle), capped at data-scene-cap and at data-scene-alpha opacity; data-scene-level /
 * data-flow-level scale its brightness,
 * and within it each point's normal sets how bright it draws (scripts/model-points.py, Lines), so its
 * subject stands out from a dim floor. Far parts fade with depth. Behind the section's own words
 * (CALM_SELECTOR, or data-calm) it draws nothing, fading back in over a few cells around them, so
 * the copy keeps the focus.
 * data-frame-live: the frame moves on its own (a sticky heading), so its box is measured each frame.
 * Pauses off screen and in hidden tabs. Needs WebGL2; without it nothing is drawn and the plain
 * ground stays.
 *
 * Reduced motion: the particles do not travel in; the logo fades in, and the slow turn stays.
 */

const LOGO_URL = '/models/logo-points.bin';
const BYTES_PER_POINT = 8;
/** The section's words a scene keeps clear of; up to CALM_MAX boxes. */
const CALM_SELECTOR = '.eyebrow, .h2, .head__lead, .checks li, .feature, .close__copy > *, .close__points li, .faq__list details, .biz__copy .btn';
const CALM_MAX = 24;
/** Scene files store positions divided by this (SCENE_UNIT in scripts/model-points.py, the same value). */
const SCENE_UNIT = 32;
// A character cell in CSS px: mono characters are narrower than they are tall.
const CELL_W = 8;
const CELL_H = 13;
/** Spacing of the background dot field, in CSS pixels. */
const DOT_PITCH = 18;
const RAMP = ' .:-=+*#%@';
const BUILD_MS = 2600;
const LIME: [number, number, number] = [0.851, 0.961, 0.361];
const LIME_DIM: [number, number, number] = [0.2, 0.33, 0.12];
const INK: [number, number, number] = [0.02, 0.03, 0.024];
const INK_DIM: [number, number, number] = [0.4, 0.5, 0.12];

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const POINT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aOct;
uniform mat4 uMvp;
uniform mat3 uRot;
uniform float uTime;
uniform float uBuild;
uniform vec2 uPointer;
uniform float uPush;
uniform float uAspect;
// Travel: direction and speed (scene units, stored scale), the stretch it wraps over and its centre,
// the two-way lanes (axis * frequency, phase), depth fade (start, end, floor) and brightness.
uniform vec4 uFlow;
uniform vec2 uFlowSpan;
uniform vec4 uLane;
uniform vec3 uFog;
uniform float uLevel;
// Scenes draw calm (no twinkle, no grain: a line is one even stroke) and capped (never brighter
// than the copy can take); the model sparkles in full.
uniform float uCalm;
uniform float uCap;
out float vLight;
out float vScene;

float hash(float n) { return fract(sin(n) * 43758.5453123); }
vec3 octDecode(vec2 e) {
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  float t = max(-n.z, 0.0);
  n.x += n.x >= 0.0 ? -t : t;
  n.y += n.y >= 0.0 ? -t : t;
  return normalize(n);
}

void main() {
  float id = float(gl_VertexID);
  float r1 = hash(id * 1.31 + 0.7);
  float r2 = hash(id * 2.17 + 3.1);
  float r3 = hash(id * 0.73 + 7.7);
  // Assembly: every particle glides in from a scattered start, staggered, on a strong decelerate.
  vec3 scatter = normalize(vec3(r1 - 0.5, r2 - 0.5, r3 - 0.5) + 1e-3) * (2.4 + r1 * 2.0);
  float k = clamp(uBuild * 1.7 - r2 * 0.7, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 4.0);
  vec3 n = octDecode(aOct);
  vec3 base = aPos;
  float edge = 1.0;
  if (uFlow.w != 0.0) {
    float lane = sin(dot(base, uLane.xyz) + uLane.w) < 0.0 ? -1.0 : 1.0;
    float hw = uFlowSpan.x * 0.5;
    float s = dot(base, uFlow.xyz) - uFlowSpan.y;
    float s2 = mod(s + uTime * uFlow.w * lane + hw, uFlowSpan.x) - hw;
    base += uFlow.xyz * (s2 - s);
    // Fade out before the wrap, back in after it, so nothing pops.
    edge = smoothstep(hw, hw * 0.8, abs(s2));
  }
  vec3 p = mix(scatter, base, k) + n * 0.012 * (1.0 - uCalm) * sin(uTime * 1.3 + r1 * 6.2832);
  vec4 clip = uMvp * vec4(p, 1.0);
  // The pointer pushes nearby particles aside, in screen space.
  vec2 ndc = clip.xy / clip.w;
  vec2 d = (ndc - uPointer) * vec2(uAspect, 1.0);
  float f = uPush * smoothstep(0.34, 0.0, length(d));
  ndc += normalize(d + 1e-5) / vec2(uAspect, 1.0) * f * 0.1;
  clip.xy = ndc * clip.w;
  gl_Position = clip;
  gl_PointSize = 1.0;
  vec3 wn = uRot * n;
  float diff = max(dot(wn, normalize(vec3(-0.4, 0.55, 0.75))), 0.0);
  float rim = pow(1.0 - abs(wn.z), 2.0);
  float twinkle = 0.78 + 0.22 * sin(uTime * (0.7 + r3 * 1.8) + r1 * 40.0);
  float fog = mix(1.0, uFog.z, smoothstep(uFog.x, uFog.y, clip.w));
  float grain = mix((0.72 + 0.28 * r2) * twinkle, 0.77, uCalm);
  vScene = uCalm;
  vLight = min((0.2 + 0.6 * diff + 0.4 * rim) * grain * mix(0.5, 1.0, k) * uLevel * fog, uCap) * edge;
}`;

const POINT_FS = `#version 300 es
precision highp float;
in float vLight;
in float vScene;
out vec4 outColor;
void main() {
  // A faded particle leaves its cell to whatever is behind it.
  if (vLight < 0.01) discard;
  outColor = vec4(vLight, 1.0, vScene, 1.0);
}`;

const GRID_VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const GRID_FS = `#version 300 es
precision highp float;
uniform sampler2D uCells;
uniform sampler2D uGlyphs;
uniform vec2 uCell;
uniform float uGlyphCount;
uniform float uTime;
uniform float uHaze;
uniform float uFade;
uniform vec2 uRes;
uniform vec3 uColor;
uniform vec3 uColorDim;
uniform float uDots;
uniform float uDotFade;
uniform float uPitch;
uniform vec3 uMouse;
// The boxes of the section's words (canvas pixels, GL y up: x0, y0, x1, y1) and the soft margin.
uniform vec4 uQuiet[${CALM_MAX}];
uniform int uQuietCount;
uniform float uQuietPad;
// How opaque a scene's glyphs draw (the model's always draw in full).
uniform float uSceneAlpha;
out vec4 outColor;

float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy / uCell);
  vec2 local = fract(gl_FragCoord.xy / uCell);
  vec4 c = texelFetch(uCells, ivec2(cell), 0);
  float level = c.r * c.g;
  // Behind the section's words a scene draws nothing, fading back in over a few cells around them.
  if (c.b > 0.5) {
    vec2 q = (cell + 0.5) * uCell;
    float quiet = 1.0;
    for (int i = 0; i < ${CALM_MAX}; i++) {
      if (i >= uQuietCount) break;
      vec4 r = uQuiet[i];
      vec2 d = max(r.xy - q, q - r.zw);
      quiet = min(quiet, smoothstep(0.0, uQuietPad, max(d.x, d.y)));
    }
    level *= quiet;
  }
  // A faint drifting haze of glyphs around the logo, strongest towards the middle.
  vec2 uv = gl_FragCoord.xy / uRes;
  float n = noise(cell * vec2(0.05, 0.08) + vec2(uTime * 0.03, -uTime * 0.02)) * 0.6 + noise(cell * vec2(0.13, 0.2) - uTime * 0.05) * 0.4;
  float mask = smoothstep(0.7, 0.05, length((uv - vec2(0.5, 0.55)) * vec2(1.0, 1.3)));
  level = max(level, uHaze * smoothstep(0.55, 1.0, n) * 0.3 * mask);
  float g = floor(clamp(level * (uGlyphCount - 0.4), 0.0, uGlyphCount - 1.0));
  ivec2 px = ivec2(floor(local * uCell));
  float on = texelFetch(uGlyphs, ivec2(int(g) * int(uCell.x) + px.x, int(uCell.y) - 1 - px.y), 0).a;
  float a = on * smoothstep(0.04, 0.2, level) * uFade * (c.b > 0.5 ? uSceneAlpha : 1.0);
  vec3 col = mix(uColorDim, uColor, smoothstep(0.12, 0.85, level));

  // The ground behind the logo: a square field of dots that swell and fade with a slow noise
  // flowing diagonally, each one twinkling on its own beat, brighter around the pointer. No rings.
  if (uDots > 0.0 && c.g <= 0.0) {
    vec2 gp = gl_FragCoord.xy / uPitch;
    vec2 id = floor(gp);
    vec2 f = fract(gp) - 0.5;
    float flow = noise(id * 0.07 + vec2(uTime * 0.05, uTime * 0.035)) * 0.65 + noise(id * 0.19 - vec2(uTime * 0.03, -uTime * 0.06)) * 0.35;
    float amp = smoothstep(0.3, 0.88, flow);
    float beat = 0.55 + 0.45 * sin(uTime * 1.3 + h2(id) * 6.2832);
    vec2 centre = (id + 0.5) * uPitch;
    float near = uMouse.z * smoothstep(uPitch * 9.0, 0.0, distance(centre, uMouse.xy));
    // Fainter towards the edges; kept low overall, so the copy stays first.
    vec2 q = (centre / uRes - 0.5) * vec2(1.0, 1.25);
    float edge = smoothstep(0.95, 0.2, length(q));
    float level2 = clamp(amp * beat * (0.55 + 0.45 * edge) + near * 0.7, 0.0, 1.0);
    float r = mix(0.07, 0.3, level2);
    float dotA = smoothstep(r, r - 0.08, length(f)) * level2 * 0.5 * uDots * uDotFade;
    if (dotA > a) {
      a = dotA;
      col = mix(uColorDim, uColor, level2 * 0.8);
    }
  }
  outColor = vec4(col * a, a);
}`;

const pointFiles = new Map<string, Promise<ArrayBuffer>>();
const loadPoints = (url: string): Promise<ArrayBuffer> => {
  let file = pointFiles.get(url);
  if (!file) {
    file = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`glyph-logo: points request failed (${r.status})`);
      return r.arrayBuffer();
    });
    pointFiles.set(url, file);
  }
  return file;
};
/** Hosts whose model has already assembled once: coming back, it is simply there. */
const assembled = new WeakSet<HTMLElement>();

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const program = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`glyph-logo: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`glyph-logo: ${gl.getProgramInfoLog(program)}`);
  return program;
}

function uniforms(gl: WebGL2RenderingContext, program: WebGLProgram, names: string[]): Record<string, WebGLUniformLocation | null> {
  return Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]));
}

/** Column-major perspective * translate * rotateX * rotateY * scale. */
function mvp(aspect: number, yaw: number, pitch: number, scale: number, y: number, x = 0, fitWidth = false, distance = 5): { m: Float32Array; r: Float32Array } {
  const f = 1 / Math.tan((30 * Math.PI) / 360);
  const near = 0.1;
  const far = 90;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // Rotation R = Rx(pitch) * Ry(yaw), rows.
  const r = [cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy];
  const tz = -distance;
  // Model-view columns: R * scale, then translation (0, y, tz).
  const mv = [
    r[0] * scale, r[3] * scale, r[6] * scale, 0,
    r[1] * scale, r[4] * scale, r[7] * scale, 0,
    r[2] * scale, r[5] * scale, r[8] * scale, 0,
    x, y, tz, 1,
  ];
  // fitWidth on a tall canvas (a phone): the width keeps a landscape view's span (a scene's sides
  // stay in view, smaller) and the height grows instead.
  const fx = fitWidth && aspect < 1 ? f / 1.3 : f / aspect;
  const fy = fitWidth && aspect < 1 ? (f * aspect) / 1.3 : f;
  const p = [fx, 0, 0, 0, 0, fy, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  const m = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let row = 0; row < 4; row++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += p[k * 4 + row] * mv[c * 4 + k];
      m[c * 4 + row] = s;
    }
  // Normal matrix (rotation only), column-major.
  const rot = new Float32Array([r[0], r[3], r[6], r[1], r[4], r[7], r[2], r[5], r[8]]);
  return { m, r: rot };
}

/** Mounts one renderer in the host; returns what takes it down again (null without WebGL2). */
function mount(host: HTMLElement): (() => void) | null {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  host.append(canvas);
  // Everything this renderer listens to or watches, to let go of in one call.
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  const observers: Array<IntersectionObserver | ResizeObserver> = [];
  let disposed = false;

  const framing = (): { scale: number; y: number; x: number; phone: boolean } => {
    const d = host.dataset;
    const phone = host.clientWidth < 600 && d.scaleSm !== undefined;
    return phone
      ? { scale: Number(d.scaleSm), y: Number(d.ySm ?? d.y ?? 0), x: Number(d.xSm ?? d.x ?? 0), phone }
      : { scale: Number(d.scale ?? 1), y: Number(d.y ?? 0), x: Number(d.x ?? 0), phone };
  };
  const haze = Number(host.dataset.haze ?? 1);
  // The animated dot field behind the logo (data-dots: its strength, 0 = off).
  const dots = Number(host.dataset.dots ?? 0);
  const model = host.dataset.model ?? 'logo';
  const pointsUrl = model === 'logo' ? LOGO_URL : model === 'none' ? '' : `/models/${model}-points.bin`;
  const motion = host.dataset.motion ?? 'sway';
  const baseYaw = Number(host.dataset.yaw ?? 0);
  const basePitch = Number(host.dataset.pitch ?? -0.06);
  const ink = host.dataset.tone === 'ink';
  const strength = Number(host.dataset.strength ?? 1);
  // A section ground (SectionGround.astro) draws lighter than the hero's and the footer's logos.
  const ground = host.classList.contains('ground');
  const maxDpr = ground ? 1.5 : 2;
  const list = (value: string | undefined, size: number): number[] => {
    const v = (value ?? '').split(',').map(Number);
    return Array.from({ length: size }, (_, i) => (Number.isFinite(v[i]) ? v[i] : 0));
  };
  const sceneName = host.dataset.scene ?? '';
  const [fdx, fdy, fdz, fSpeed, fSpan, fCentre] = list(host.dataset.flow, 6);
  const fLen = Math.hypot(fdx, fdy, fdz) || 1;
  const flowDir = [fdx / fLen, fdy / fLen, fdz / fLen];
  const [lax, lay, laz, lFreq, lPhase] = list(host.dataset.lane, 5);
  // Lanes: zero axis means one way (sin(phase) > 0).
  const lane = lFreq ? [lax * lFreq * SCENE_UNIT, lay * lFreq * SCENE_UNIT, laz * lFreq * SCENE_UNIT, lPhase] : [0, 0, 0, Math.PI / 2];
  const [camYaw, camPitch, camY, camDistance] = list(host.dataset.sceneCam, 4);
  const sceneDistance = camDistance || 12;
  const sceneFixed = host.dataset.sceneFixed !== undefined;
  const sceneDrift = Number(host.dataset.sceneDrift ?? 0.05);
  const sceneLevel = Number(host.dataset.sceneLevel ?? 0.65);
  const flowLevel = Number(host.dataset.flowLevel ?? 0.75);
  // The brightest a scene draws ('-' on the glyph ramp) and how opaque: a quiet ground, under the
  // copy and the model.
  const sceneCap = Number(host.dataset.sceneCap ?? 0.4);
  const sceneAlpha = Number(host.dataset.sceneAlpha ?? 0.5);
  const frameLive = host.dataset.frameLive !== undefined;

  const pointProgram = compile(gl, POINT_VS, POINT_FS);
  const gridProgram = compile(gl, GRID_VS, GRID_FS);
  const pu = uniforms(gl, pointProgram, ['uMvp', 'uRot', 'uTime', 'uBuild', 'uPointer', 'uPush', 'uAspect', 'uFlow', 'uFlowSpan', 'uLane', 'uFog', 'uLevel', 'uCalm', 'uCap']);
  const gu = uniforms(gl, gridProgram, ['uCells', 'uGlyphs', 'uCell', 'uGlyphCount', 'uTime', 'uHaze', 'uFade', 'uRes', 'uColor', 'uColorDim', 'uDots', 'uDotFade', 'uPitch', 'uMouse', 'uQuietCount', 'uQuietPad', 'uSceneAlpha']);
  const quietLoc = gl.getUniformLocation(gridProgram, 'uQuiet');
  const quiet = new Float32Array(CALM_MAX * 4);
  let quietCount = 0;
  const calmSelector = host.dataset.calm ?? CALM_SELECTOR;

  // Character atlas: the ramp drawn in the mono face, one cell per character, at device pixels.
  const glyphTex = gl.createTexture();
  const drawAtlas = (cw: number, ch: number): void => {
    const c2 = document.createElement('canvas');
    c2.width = cw * RAMP.length;
    c2.height = ch;
    const ctx = c2.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${Math.round(ch * 0.82)}px 'Geist Mono Variable', 'Geist Mono', ui-monospace, monospace`;
    [...RAMP].forEach((char, i) => ctx.fillText(char, i * cw + cw / 2, ch / 2 + ch * 0.04));
    gl.bindTexture(gl.TEXTURE_2D, glyphTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c2);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  };

  // One texel per cell: the nearest point's light (red) and coverage (green).
  const cellTex = gl.createTexture();
  const depth = gl.createRenderbuffer();
  const fbo = gl.createFramebuffer();
  let cols = 1;
  let rows = 1;
  let cellW = CELL_W;
  let cellH = CELL_H;
  let dotPitch = DOT_PITCH;
  let dpr = 1;
  // The canvas in CSS px. A ground's canvas is whole cells, anchored at the host's top left (the host
  // clips the part of the last cell that hangs below), so when its section grows or shrinks (a FAQ
  // answer opening) every glyph stays where it was; GL y counts from the canvas's bottom.
  let canvasCssW = 1;
  let canvasCssH = 1;
  // The logo's box: in cells (GL rows from the bottom) for the particle pass, in CSS px from the
  // canvas's top left for the pointer. Without data-frame it is the whole canvas.
  const frameEl = host.dataset.frame ? (host.parentElement?.querySelector<HTMLElement>(host.dataset.frame) ?? null) : null;
  const box = { x: 0, y: 0, w: 1, h: 1 };
  const boxCss = { left: 0, top: 0, width: 1, height: 1 };

  const vao = gl.createVertexArray();
  const emptyVao = gl.createVertexArray();
  let count = 0;
  const sceneVao = gl.createVertexArray();
  const flowVao = gl.createVertexArray();
  let sceneCount = 0;
  let flowCount = 0;
  /** Puts a points file in a vertex array; returns how many points it holds. */
  const upload = (target: WebGLVertexArrayObject | null, buffer: ArrayBuffer): number => {
    gl.bindVertexArray(target);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, buffer, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, BYTES_PER_POINT, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.BYTE, true, BYTES_PER_POINT, 6);
    gl.bindVertexArray(null);
    return buffer.byteLength / BYTES_PER_POINT;
  };

  let atlasReady = false;
  // The model's box in cells, from its frame's place in the canvas.
  const measure = (): void => {
    const hostRect = host.getBoundingClientRect();
    const frameRect = frameEl?.getBoundingClientRect() ?? hostRect;
    boxCss.left = frameRect.left - hostRect.left;
    boxCss.top = frameRect.top - hostRect.top;
    boxCss.width = Math.max(1, frameRect.width);
    boxCss.height = Math.max(1, frameRect.height);
    const bottom = canvasCssH - (boxCss.top + boxCss.height);
    box.x = Math.min(cols - 1, Math.max(0, Math.floor((boxCss.left * dpr) / cellW)));
    box.y = Math.min(rows - 1, Math.max(0, Math.floor((bottom * dpr) / cellH)));
    box.w = frameEl ? Math.max(1, Math.min(cols - box.x, Math.round((boxCss.width * dpr) / cellW))) : cols;
    box.h = frameEl ? Math.max(1, Math.min(rows - box.y, Math.round((boxCss.height * dpr) / cellH))) : rows;
    // The words a scene keeps clear of, in canvas pixels (GL y up).
    quietCount = 0;
    if (!sceneName) return;
    for (const el of host.parentElement?.querySelectorAll<HTMLElement>(calmSelector) ?? []) {
      if (quietCount >= CALM_MAX) break;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const i = quietCount * 4;
      quiet[i] = (r.left - hostRect.left) * dpr;
      quiet[i + 1] = (hostRect.top + canvasCssH - r.bottom) * dpr;
      quiet[i + 2] = (r.right - hostRect.left) * dpr;
      quiet[i + 3] = (hostRect.top + canvasCssH - r.top) * dpr;
      quietCount++;
    }
  };

  // Only what changed is redone: a size change of less than a cell (a ground) only re-measures, and
  // the canvas is cleared (by resizing it) only when its cells change.
  const resize = (): boolean => {
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(1, Math.round(host.clientWidth * dpr));
    const h = Math.max(1, Math.round(host.clientHeight * dpr));
    // Below 1101px a section's model has a small box: the whole ground draws finer glyphs.
    const cellScale = ground && window.innerWidth < 1101 ? 0.7 : 1;
    const newCellW = Math.max(3, Math.round(CELL_W * cellScale * dpr));
    const newCellH = Math.max(5, Math.round(CELL_H * cellScale * dpr));
    const newCols = Math.ceil(w / newCellW);
    const newRows = Math.ceil(h / newCellH);
    const width = ground ? newCols * newCellW : w;
    const height = ground ? newRows * newCellH : h;
    const cellsChanged = newCellW !== cellW || newCellH !== cellH || !atlasReady;
    const gridChanged = cellsChanged || newCols !== cols || newRows !== rows;
    const cleared = canvas.width !== width || canvas.height !== height;
    if (cleared) {
      canvas.width = width;
      canvas.height = height;
    }
    canvasCssW = width / dpr;
    canvasCssH = height / dpr;
    if (ground) {
      canvas.style.width = `${canvasCssW}px`;
      canvas.style.height = `${canvasCssH}px`;
    }
    cellW = newCellW;
    cellH = newCellH;
    dotPitch = Math.round(DOT_PITCH * dpr);
    cols = newCols;
    rows = newRows;
    measure();
    if (cellsChanged) {
      drawAtlas(cellW, cellH);
      atlasReady = true;
    }
    if (!gridChanged) return cleared;
    gl.bindTexture(gl.TEXTURE_2D, cellTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, cols, rows);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cellTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return cleared;
  };

  // Pointer, eased; only fine pointers push particles.
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  // x, y: in the logo's box, -1..1 (held to ±1.2 so a pointer far away does not tip the logo over);
  // mx, my: CSS px from the canvas's top left, for the dots.
  const target = { x: 0, y: 0, mx: 0, my: 0, push: 0 };
  const pointer = { x: 0, y: 0, mx: 0, my: 0, push: 0 };
  const hold = (v: number): number => Math.max(-1.2, Math.min(1.2, v));
  if (finePointer) {
    window.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      target.x = hold(((px - boxCss.left) / boxCss.width) * 2 - 1);
      target.y = hold(1 - ((py - boxCss.top) / boxCss.height) * 2);
      target.mx = px;
      target.my = py;
      const inX = Math.abs((px / rect.width) * 2 - 1) < 1.2;
      const inY = Math.abs((py / rect.height) * 2 - 1) < 1.2;
      target.push = inX && inY ? 1 : 0;
    }, { passive: true, signal });
    document.documentElement.addEventListener('pointerleave', () => (target.push = 0), { signal });
  }

  let visible = false;
  let running = false;
  let started = 0;
  let buildStart = 0;
  let frameSeen = !frameEl;
  if (frameEl) {
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) frameSeen = true;
    });
    seen.observe(frameEl);
    observers.push(seen);
  }
  // A model that already assembled once is simply there when it comes back.
  const assembledBefore = assembled.has(host);
  // The dot field alone has no points to wait for.
  let ready = !pointsUrl;
  let last = 0;
  let clock = 0;

  const frame = (now: number): void => {
    if (disposed || !visible || document.hidden || !ready) {
      running = false;
      return;
    }
    // About 60 frames a second at most: a 120 or 144 Hz screen would draw twice as often for nothing.
    if (last && now - last < 13) {
      requestAnimationFrame(frame);
      return;
    }
    render(now);
    requestAnimationFrame(frame);
  };

  // One picture. Also drawn straight after a resize that cleared the canvas, so the cleared canvas
  // is never what gets painted (a FAQ answer opening grows its section cell by cell).
  const render = (now: number): void => {
    const reduce = reducedMotion.matches;
    const dt = Math.min(64, now - (last || now));
    last = now;
    clock += dt * (reduce ? 0.5 : 1);
    if (!started) started = now;
    if (!buildStart && frameSeen) buildStart = now;
    // The logo assembles (or, under reduced motion, fades in) once its box is in view; the dots fade
    // in as soon as the canvas is.
    const since = buildStart ? now - buildStart : 0;
    const build = reduce || assembledBefore ? 1 : Math.min(1, since / BUILD_MS);
    if (build >= 1 && buildStart) assembled.add(host);
    const fade = (!buildStart ? 0 : reduce ? Math.min(1, since / 900) : Math.min(1, since / 500)) * strength;
    const dotFade = Math.min(1, (now - started) / 1200);
    const t = clock / 1000;

    pointer.x += (target.x - pointer.x) * 0.08;
    pointer.y += (target.y - pointer.y) * 0.08;
    pointer.mx += (target.mx - pointer.mx) * 0.08;
    pointer.my += (target.my - pointer.my) * 0.08;
    pointer.push += ((reduce ? target.push * 0.4 : target.push) - pointer.push) * 0.06;

    if (frameLive) measure();
    const aspect = (box.w * cellW) / (box.h * cellH);
    // Keep the whole arch inside narrow screens.
    // Keep the arch about inside the frame (it may overflow a little); phones keep their own framing.
    const { scale, y: offsetY, x: offsetX, phone } = framing();
    // The logo shrinks to fit a narrow screen; a section ground's box is already sized for its model.
    const fit = phone || ground ? scale : Math.min(scale, (Math.tan((15 * Math.PI) / 180) * 5 * aspect * 1.25) / 0.98);
    // sway: the logo's slow rock; turn: a steady turn; flip: a faster turn that shows both faces.
    const swing = motion === 'turn' ? t * 0.32 : motion === 'flip' ? t * 0.9 : 0.34 * Math.sin(t * 0.22);
    const yaw = baseYaw + swing + pointer.x * 0.18;
    const pitch = basePitch + 0.05 * Math.sin(t * 0.17) + pointer.y * 0.08;
    // A narrow screen shrinks the arch; its offset shrinks with it, so the framing holds.
    const { m, r } = mvp(aspect, yaw, pitch, fit, offsetY * (fit / scale), offsetX * (fit / scale));

    // Pass 1: particles into the cell grid; the scene over the whole canvas, then the model in its box.
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pointProgram);
    gl.uniform1f(pu.uTime, t);
    if (sceneCount || flowCount) {
      // Where the scene draws, in cells: the canvas, or with data-scene-fixed the window (which can
      // reach past the canvas; what falls outside is clipped). Its projection is then moved by the
      // window's fraction of a cell, so the scene holds still while the page scrolls.
      const cssH = canvasCssH;
      let wx = 0;
      let wy = 0;
      let ww = cols;
      let wh = rows;
      if (sceneFixed) {
        const rect = host.getBoundingClientRect();
        wx = (-rect.left * dpr) / cellW;
        wy = ((rect.top + canvasCssH - window.innerHeight) * dpr) / cellH;
        ww = (window.innerWidth * dpr) / cellW;
        wh = (window.innerHeight * dpr) / cellH;
      }
      const vx = Math.floor(wx);
      const vy = Math.floor(wy);
      const vw = Math.ceil(wx + ww) - vx;
      const vh = Math.ceil(wy + wh) - vy;
      const sceneAspect = (ww * cellW) / (wh * cellH);
      // The pointer in the window's -1..1: the scene leans a little towards it.
      const cx = (pointer.mx * dpr) / cellW;
      const cy = ((cssH - pointer.my) * dpr) / cellH;
      const px = ((cx - wx) / ww) * 2 - 1;
      const py = ((cy - wy) / wh) * 2 - 1;
      const lean = pointer.push;
      const sceneYaw = camYaw + sceneDrift * Math.sin(t * 0.07) + px * 0.05 * lean;
      const scenePitch = camPitch + 0.02 * Math.sin(t * 0.05) + py * 0.025 * lean;
      const s = mvp(sceneAspect, sceneYaw, scenePitch, SCENE_UNIT, camY, 0, true, sceneDistance);
      // From the window's clip space to the viewport's: scale, then shift by the fractions.
      const sx = ww / vw;
      const tx = (2 * (wx - vx) + ww) / vw - 1;
      const sy = wh / vh;
      const ty = (2 * (wy - vy) + wh) / vh - 1;
      for (let c = 0; c < 4; c++) {
        const w = s.m[c * 4 + 3];
        s.m[c * 4] = s.m[c * 4] * sx + w * tx;
        s.m[c * 4 + 1] = s.m[c * 4 + 1] * sy + w * ty;
      }
      gl.viewport(vx, vy, vw, vh);
      gl.uniformMatrix4fv(pu.uMvp, false, s.m);
      gl.uniformMatrix3fv(pu.uRot, false, s.r);
      gl.uniform1f(pu.uBuild, 1);
      gl.uniform2f(pu.uPointer, ((cx - vx) / vw) * 2 - 1, ((cy - vy) / vh) * 2 - 1);
      gl.uniform1f(pu.uPush, pointer.push * 0.6);
      gl.uniform1f(pu.uAspect, (vw * cellW) / (vh * cellH));
      gl.uniform3f(pu.uFog, sceneDistance + 2, sceneDistance + 26, 0.15);
      gl.uniform4f(pu.uLane, lane[0], lane[1], lane[2], lane[3]);
      gl.uniform1f(pu.uCalm, 1);
      gl.uniform1f(pu.uCap, sceneCap);
      if (sceneCount) {
        gl.uniform4f(pu.uFlow, 0, 0, 0, 0);
        gl.uniform1f(pu.uLevel, sceneLevel);
        gl.bindVertexArray(sceneVao);
        gl.drawArrays(gl.POINTS, 0, sceneCount);
      }
      if (flowCount) {
        gl.uniform4f(pu.uFlow, flowDir[0], flowDir[1], flowDir[2], fSpeed / SCENE_UNIT);
        gl.uniform2f(pu.uFlowSpan, Math.max(0.01, fSpan / SCENE_UNIT), fCentre / SCENE_UNIT);
        gl.uniform1f(pu.uLevel, flowLevel);
        gl.bindVertexArray(flowVao);
        gl.drawArrays(gl.POINTS, 0, flowCount);
      }
      // The model always draws over the scene.
      gl.clear(gl.DEPTH_BUFFER_BIT);
    }
    gl.viewport(box.x, box.y, box.w, box.h);
    gl.uniform4f(pu.uFlow, 0, 0, 0, 0);
    gl.uniform3f(pu.uFog, 100, 101, 1);
    gl.uniform1f(pu.uLevel, 1);
    gl.uniform1f(pu.uCalm, 0);
    gl.uniform1f(pu.uCap, 10);
    gl.uniformMatrix4fv(pu.uMvp, false, m);
    gl.uniformMatrix3fv(pu.uRot, false, r);
    gl.uniform1f(pu.uBuild, build);
    gl.uniform2f(pu.uPointer, pointer.x, pointer.y);
    gl.uniform1f(pu.uPush, pointer.push);
    gl.uniform1f(pu.uAspect, aspect);
    if (count) {
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.POINTS, 0, count);
    }

    // Pass 2: every cell of the canvas as a glyph.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(gridProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, cellTex);
    gl.uniform1i(gu.uCells, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glyphTex);
    gl.uniform1i(gu.uGlyphs, 1);
    gl.uniform2f(gu.uCell, cellW, cellH);
    gl.uniform1f(gu.uGlyphCount, RAMP.length);
    gl.uniform1f(gu.uTime, t);
    gl.uniform1f(gu.uHaze, haze);
    gl.uniform1f(gu.uFade, fade);
    gl.uniform2f(gu.uRes, canvas.width, canvas.height);
    gl.uniform3fv(gu.uColor, ink ? INK : LIME);
    gl.uniform3fv(gu.uColorDim, ink ? INK_DIM : LIME_DIM);
    gl.uniform1f(gu.uDots, dots);
    gl.uniform1f(gu.uDotFade, dotFade * strength);
    gl.uniform1f(gu.uPitch, dotPitch);
    // The pointer in canvas pixels (GL y up), for the dots that light up around it.
    gl.uniform3f(gu.uMouse, pointer.mx * dpr, canvas.height - pointer.my * dpr, pointer.push);
    gl.uniform4fv(quietLoc, quiet);
    gl.uniform1i(gu.uQuietCount, quietCount);
    gl.uniform1f(gu.uQuietPad, cellH * 3);
    gl.uniform1f(gu.uSceneAlpha, sceneAlpha);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const wake = (): void => {
    if (disposed || running || !visible || document.hidden || !ready) return;
    running = true;
    last = 0;
    requestAnimationFrame(frame);
  };

  const sizes = new ResizeObserver(() => {
    if (disposed) return;
    if (resize() && running) render(performance.now());
    wake();
  });
  sizes.observe(host);
  const onScreen = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    wake();
  });
  onScreen.observe(host);
  observers.push(sizes, onScreen);
  document.addEventListener('visibilitychange', wake, { signal });
  canvas.addEventListener('webglcontextlost', () => (ready = false), { signal });

  if (pointsUrl)
    loadPoints(pointsUrl)
      .then((buffer) => {
        if (disposed) return;
        count = upload(vao, buffer);
        ready = true;
        wake();
      })
      .catch((error: unknown) => console.warn(error));
  else wake();
  if (sceneName) {
    loadPoints(`/models/${sceneName}-scene.bin`)
      .then((buffer) => {
        if (!disposed) sceneCount = upload(sceneVao, buffer);
      })
      .catch((error: unknown) => console.warn(error));
    if (fSpeed)
      loadPoints(`/models/${sceneName}-flow.bin`)
        .then((buffer) => {
          if (!disposed) flowCount = upload(flowVao, buffer);
        })
        .catch((error: unknown) => console.warn(error));
  }

  return () => {
    disposed = true;
    lifetime.abort();
    for (const observer of observers) observer.disconnect();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };
}

/**
 * A section ground: mounted in an idle moment once its host is within half a screen of the view,
 * taken down again once it is more than a screen away (a phone keeps few WebGL contexts).
 */
function mountWhenNear(host: HTMLElement): void {
  let dispose: (() => void) | null = null;
  let pending = 0;
  const idle = (fn: () => void): number => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 400 }) : window.setTimeout(fn, 60));
  const cancel = (id: number): void => (typeof cancelIdleCallback === 'function' ? cancelIdleCallback(id) : window.clearTimeout(id));
  new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting) || dispose || pending) return;
      pending = idle(() => {
        pending = 0;
        dispose = mount(host);
      });
    },
    { rootMargin: '50% 0px' },
  ).observe(host);
  new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) return;
      if (pending) cancel(pending);
      pending = 0;
      dispose?.();
      dispose = null;
    },
    { rootMargin: '100% 0px' },
  ).observe(host);
}

// The atlas is drawn in the page's mono face: wait for it, so the first characters are not a fallback.
// Then wait for an idle moment, so compiling the shaders does not compete with the hero's entrance.
const start = (): void => {
  for (const host of document.querySelectorAll<HTMLElement>('[data-glyph-logo]')) {
    if (host.dataset.lazy !== undefined) mountWhenNear(host);
    else mount(host);
  }
};
void document.fonts.ready.then(() => {
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 700 });
  else setTimeout(start, 300);
});

export {};
