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
 * data-scale-sm / data-y-sm frame it on phones (under 600 px wide), where the arch may overflow.
 * data-frame: a selector, looked up in the host's parent, for an element whose box frames the logo,
 * while the dots fill the whole canvas (the footer: dots behind the columns, the logo at the foot);
 * the logo then assembles once that box comes into view.
 * Pauses off screen and in hidden tabs. Needs WebGL2; without it nothing is drawn and the plain
 * ground stays.
 *
 * Reduced motion: the particles do not travel in; the logo fades in, and the slow turn stays.
 */

const POINTS_URL = '/models/logo-points.bin';
const BYTES_PER_POINT = 8;
// A character cell in CSS px: mono characters are narrower than they are tall.
const CELL_W = 8;
const CELL_H = 13;
/** Spacing of the background dot field, in CSS pixels. */
const DOT_PITCH = 18;
const RAMP = ' .:-=+*#%@';
const BUILD_MS = 2600;
const LIME: [number, number, number] = [0.851, 0.961, 0.361];
const LIME_DIM: [number, number, number] = [0.2, 0.33, 0.12];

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
out float vLight;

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
  vec3 p = mix(scatter, aPos, k) + n * 0.012 * sin(uTime * 1.3 + r1 * 6.2832);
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
  vLight = (0.2 + 0.6 * diff + 0.4 * rim) * (0.72 + 0.28 * r2) * twinkle * mix(0.5, 1.0, k);
}`;

const POINT_FS = `#version 300 es
precision highp float;
in float vLight;
out vec4 outColor;
void main() { outColor = vec4(vLight, 1.0, 0.0, 1.0); }`;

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
  // A faint drifting haze of glyphs around the logo, strongest towards the middle.
  vec2 uv = gl_FragCoord.xy / uRes;
  float n = noise(cell * vec2(0.05, 0.08) + vec2(uTime * 0.03, -uTime * 0.02)) * 0.6 + noise(cell * vec2(0.13, 0.2) - uTime * 0.05) * 0.4;
  float mask = smoothstep(0.7, 0.05, length((uv - vec2(0.5, 0.55)) * vec2(1.0, 1.3)));
  level = max(level, uHaze * smoothstep(0.55, 1.0, n) * 0.3 * mask);
  float g = floor(clamp(level * (uGlyphCount - 0.4), 0.0, uGlyphCount - 1.0));
  ivec2 px = ivec2(floor(local * uCell));
  float on = texelFetch(uGlyphs, ivec2(int(g) * int(uCell.x) + px.x, int(uCell.y) - 1 - px.y), 0).a;
  float a = on * smoothstep(0.04, 0.2, level) * uFade;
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

let pointsPromise: Promise<ArrayBuffer> | undefined;
const loadPoints = (): Promise<ArrayBuffer> =>
  (pointsPromise ??= fetch(POINTS_URL).then((r) => {
    if (!r.ok) throw new Error(`glyph-logo: points request failed (${r.status})`);
    return r.arrayBuffer();
  }));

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
function mvp(aspect: number, yaw: number, pitch: number, scale: number, y: number): { m: Float32Array; r: Float32Array } {
  const f = 1 / Math.tan((30 * Math.PI) / 360);
  const near = 0.1;
  const far = 20;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // Rotation R = Rx(pitch) * Ry(yaw), rows.
  const r = [cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy];
  const tz = -5;
  // Model-view columns: R * scale, then translation (0, y, tz).
  const mv = [
    r[0] * scale, r[3] * scale, r[6] * scale, 0,
    r[1] * scale, r[4] * scale, r[7] * scale, 0,
    r[2] * scale, r[5] * scale, r[8] * scale, 0,
    0, y, tz, 1,
  ];
  const p = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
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

function mount(host: HTMLElement): void {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;
  host.append(canvas);

  const framing = (): { scale: number; y: number; phone: boolean } => {
    const phone = host.clientWidth < 600 && host.dataset.scaleSm !== undefined;
    return phone
      ? { scale: Number(host.dataset.scaleSm), y: Number(host.dataset.ySm ?? host.dataset.y ?? 0), phone }
      : { scale: Number(host.dataset.scale ?? 1), y: Number(host.dataset.y ?? 0), phone };
  };
  const haze = Number(host.dataset.haze ?? 1);
  // The animated dot field behind the logo (data-dots: its strength, 0 = off).
  const dots = Number(host.dataset.dots ?? 0);

  const pointProgram = compile(gl, POINT_VS, POINT_FS);
  const gridProgram = compile(gl, GRID_VS, GRID_FS);
  const pu = uniforms(gl, pointProgram, ['uMvp', 'uRot', 'uTime', 'uBuild', 'uPointer', 'uPush', 'uAspect']);
  const gu = uniforms(gl, gridProgram, ['uCells', 'uGlyphs', 'uCell', 'uGlyphCount', 'uTime', 'uHaze', 'uFade', 'uRes', 'uColor', 'uColorDim', 'uDots', 'uDotFade', 'uPitch', 'uMouse']);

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
  // The logo's box: in cells (GL rows from the bottom) for the particle pass, in CSS px from the
  // canvas's top left for the pointer. Without data-frame it is the whole canvas.
  const frameEl = host.dataset.frame ? (host.parentElement?.querySelector<HTMLElement>(host.dataset.frame) ?? null) : null;
  const box = { x: 0, y: 0, w: 1, h: 1 };
  const boxCss = { left: 0, top: 0, width: 1, height: 1 };

  const vao = gl.createVertexArray();
  const emptyVao = gl.createVertexArray();
  let count = 0;

  const resize = (): void => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(host.clientWidth * dpr));
    const h = Math.max(1, Math.round(host.clientHeight * dpr));
    canvas.width = w;
    canvas.height = h;
    cellW = Math.round(CELL_W * dpr);
    cellH = Math.round(CELL_H * dpr);
    dotPitch = Math.round(DOT_PITCH * dpr);
    cols = Math.ceil(w / cellW);
    rows = Math.ceil(h / cellH);
    const hostRect = host.getBoundingClientRect();
    const frameRect = frameEl?.getBoundingClientRect() ?? hostRect;
    boxCss.left = frameRect.left - hostRect.left;
    boxCss.top = frameRect.top - hostRect.top;
    boxCss.width = Math.max(1, frameRect.width);
    boxCss.height = Math.max(1, frameRect.height);
    const bottom = host.clientHeight - (boxCss.top + boxCss.height);
    box.x = Math.min(cols - 1, Math.max(0, Math.floor((boxCss.left * dpr) / cellW)));
    box.y = Math.min(rows - 1, Math.max(0, Math.floor((bottom * dpr) / cellH)));
    box.w = frameEl ? Math.max(1, Math.min(cols - box.x, Math.round((boxCss.width * dpr) / cellW))) : cols;
    box.h = frameEl ? Math.max(1, Math.min(rows - box.y, Math.round((boxCss.height * dpr) / cellH))) : rows;
    drawAtlas(cellW, cellH);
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
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => (target.push = 0));
  }

  let visible = false;
  let running = false;
  let started = 0;
  let buildStart = 0;
  let frameSeen = !frameEl;
  if (frameEl)
    new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) frameSeen = true;
    }).observe(frameEl);
  let last = 0;
  let clock = 0;

  const frame = (now: number): void => {
    if (!visible || document.hidden || !count) {
      running = false;
      return;
    }
    const reduce = reducedMotion.matches;
    const dt = Math.min(64, now - (last || now));
    last = now;
    clock += dt * (reduce ? 0.5 : 1);
    if (!started) started = now;
    if (!buildStart && frameSeen) buildStart = now;
    // The logo assembles (or, under reduced motion, fades in) once its box is in view; the dots fade
    // in as soon as the canvas is.
    const since = buildStart ? now - buildStart : 0;
    const build = reduce ? 1 : Math.min(1, since / BUILD_MS);
    const fade = !buildStart ? 0 : reduce ? Math.min(1, since / 900) : Math.min(1, since / 500);
    const dotFade = Math.min(1, (now - started) / 1200);
    const t = clock / 1000;

    pointer.x += (target.x - pointer.x) * 0.08;
    pointer.y += (target.y - pointer.y) * 0.08;
    pointer.mx += (target.mx - pointer.mx) * 0.08;
    pointer.my += (target.my - pointer.my) * 0.08;
    pointer.push += ((reduce ? target.push * 0.4 : target.push) - pointer.push) * 0.06;

    const aspect = (box.w * cellW) / (box.h * cellH);
    // Keep the whole arch inside narrow screens.
    // Keep the arch about inside the frame (it may overflow a little); phones keep their own framing.
    const { scale, y: offsetY, phone } = framing();
    const fit = phone ? scale : Math.min(scale, (Math.tan((15 * Math.PI) / 180) * 5 * aspect * 1.25) / 0.98);
    const yaw = 0.34 * Math.sin(t * 0.22) + pointer.x * 0.18;
    const pitch = -0.06 + 0.05 * Math.sin(t * 0.17) + pointer.y * 0.08;
    // A narrow screen shrinks the arch; its offset shrinks with it, so the framing holds.
    const { m, r } = mvp(aspect, yaw, pitch, fit, offsetY * (fit / scale));

    // Pass 1: particles into the cell grid.
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(box.x, box.y, box.w, box.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pointProgram);
    gl.uniformMatrix4fv(pu.uMvp, false, m);
    gl.uniformMatrix3fv(pu.uRot, false, r);
    gl.uniform1f(pu.uTime, t);
    gl.uniform1f(pu.uBuild, build);
    gl.uniform2f(pu.uPointer, pointer.x, pointer.y);
    gl.uniform1f(pu.uPush, pointer.push);
    gl.uniform1f(pu.uAspect, aspect);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.POINTS, 0, count);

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
    gl.uniform3fv(gu.uColor, LIME);
    gl.uniform3fv(gu.uColorDim, LIME_DIM);
    gl.uniform1f(gu.uDots, dots);
    gl.uniform1f(gu.uDotFade, dotFade);
    gl.uniform1f(gu.uPitch, dotPitch);
    // The pointer in canvas pixels (GL y up), for the dots that light up around it.
    gl.uniform3f(gu.uMouse, pointer.mx * dpr, canvas.height - pointer.my * dpr, pointer.push);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    requestAnimationFrame(frame);
  };

  const wake = (): void => {
    if (running || !visible || document.hidden || !count) return;
    running = true;
    last = 0;
    requestAnimationFrame(frame);
  };

  new ResizeObserver(() => {
    resize();
    wake();
  }).observe(host);
  new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    wake();
  }).observe(host);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', () => {
    count = 0;
  });

  loadPoints()
    .then((buffer) => {
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, buffer, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.SHORT, true, BYTES_PER_POINT, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.BYTE, true, BYTES_PER_POINT, 6);
      gl.bindVertexArray(null);
      count = buffer.byteLength / BYTES_PER_POINT;
      wake();
    })
    .catch((error: unknown) => console.warn(error));
}

// The atlas is drawn in the page's mono face: wait for it, so the first characters are not a fallback.
void document.fonts.ready.then(() => {
  for (const host of document.querySelectorAll<HTMLElement>('[data-glyph-logo]')) mount(host);
});

export {};
