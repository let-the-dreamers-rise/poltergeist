/* The séance room. A hooded ghost made of test-result glyphs, sampled from a 3D signed-distance figure, drawn as depth-sorted
   instanced sprites in WebGL2 (Canvas2D with the same perspective projection when WebGL2 is missing).
   States: 0 haunted (1 in 30 glyphs flicker to a red cross), 1 possessed (a red pulse locks every glyph to a cross),
   2 exorcised (green checks, some drifting upward as particles). One simulation on the CPU feeds both renderers. */
(() => {
  const canvas = document.getElementById("seance");
  if (!canvas) return;
  const room = canvas.closest(".room");
  const stage = document.getElementById("stage");
  const DATA = JSON.parse(canvas.dataset.seance);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* check, cross, middle dot, 0, 1, light shade, medium shade */
  const GLYPHS = ["\u2713", "\u2717", "\u00b7", "0", "1", "\u2591", "\u2592"];
  const [CHECK, CROSS, DOT] = [0, 1, 2];
  const POOL = [3, 4, 2, 3, 4, 0, 3, 4, 2, 3, 4, 5];
  const PALETTE = ["#efe3c8", "#ffb547", "#ff6a3d", "#ff4d5e", "#ffd9cf", "#9cf2b4", "#8fe7ff", "#ffe9c2"];
  const [BONE, CANDLE, EMBER, HAUNT, HOT, CALM, SPECTRAL, WARM] = [0, 1, 2, 3, 4, 5, 6, 7];
  const GLOW = [[1, 0.6, 0.24], [1, 0.22, 0.28], [0.55, 0.95, 0.72]];
  const STARTS = [0, 2.4, 5.2];                       // autoplay: when each state begins, in seconds
  const STILL_AT = [1.2, 1.6, 3.6];                   // the frame shown for each state when motion is reduced
  const FLICKER = 1 / 30;
  const NAMES = ["Haunted", "Possessed", "Exorcised"];
  const D = 3.6, PITCH = 0.2, FOCUS = 0.16, DOF = 1.0;
  const STRIDE = 7;                                   // x, y, z, glyph, colour, alpha, size

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = (i) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  function ellipsoid(x, y, z, rx, ry, rz) {
    const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
    return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  }
  /* A capsule whose radius changes linearly from a to b. */
  function cone(x, y, z, a, b, r1, r2) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r1 + (r2 - r1) * h);
  }

  /* ---- the figure: y up, z towards the viewer, about 2.3 units tall ---- */
  const TENDRILS = Array.from({ length: 7 }, (_, k) => {
    const a0 = (k / 7) * Math.PI * 2 + 0.3 + 0.2 * Math.sin(k * 3.1), len = 0.5 + 0.2 * hash(k + 1), curl = k % 2 ? 0.55 : -0.55;
    const pts = [0, 0.25, 0.5, 0.75, 1].map((s) => {
      const a = a0 + curl * s * s, r = 0.5 * (1 - 0.5 * s);
      return [Math.cos(a) * r, -0.5 - s * len, Math.sin(a) * r * 0.88];
    });
    return { pts, radii: [0.13, 0.085, 0.05, 0.022, 0.004] };
  });
  function robe(x, y, z) {
    const q = Math.hypot(x, z * 1.12), a = Math.atan2(z, x);
    const r = (0.13 + 0.15 * smooth(0.5, 0.12, y) + 0.24 * smooth(0.12, -0.62, y)) * (1 + 0.07 * Math.sin(6 * a + 1.7 * y) * smooth(0.15, -0.4, y));
    return Math.max((q - r) * 0.8, y - 0.5, -0.6 + 0.05 * Math.sin(7 * a + 0.5) - y);
  }
  function hood(x, y, z) {
    const cowl = cone(x, y, z, [0, 0.62, -0.02], [0, 0.3, -0.04], 0.24, 0.3);             // drapes onto the shoulders
    const head = ellipsoid(x, y - 0.66, z + 0.02, 0.24, 0.31, 0.27);
    return smin(smin(head, cone(x, y, z, [0, 0.76, -0.06], [0, 1.12, -0.2], 0.2, 0.008), 0.05), cowl, 0.08);
  }
  const sleeve = (x, y, z) => cone(Math.abs(x), y, z, [0.24, 0.3, 0.02], [0.4, -0.22, 0.16], 0.07, 0.05);
  /* Region: 0 robe and hood, 1 inside the hood, 2 face, -1 a wall that must not be drawn (eye sockets). */
  function field(x, y, z) {
    let body = smin(smin(robe(x, y, z), hood(x, y, z), 0.1), sleeve(x, y, z), 0.06);
    if (y < -0.35) for (const t of TENDRILS) for (let i = 0; i < 4; i++) body = smin(body, cone(x, y, z, t.pts[i], t.pts[i + 1], t.radii[i], t.radii[i + 1]), 0.05);
    const open = -ellipsoid(x, y - 0.61, z - 0.26, 0.19, 0.26, 0.22);
    const cut = Math.max(body, open);
    const face = ellipsoid(x, y - 0.6, z - 0.03, 0.15, 0.19, 0.13);
    const eye = -ellipsoid(Math.abs(x) - 0.064, y - 0.64, z - 0.15, 0.046, 0.064, 0.09);
    const faceCut = Math.max(face, eye);
    if (faceCut < cut) return { d: faceCut, region: eye >= face ? -1 : 2 };
    return { d: cut, region: open >= body ? 1 : 0 };
  }
  function normal(x, y, z) {
    const e = 0.002, f = (a, b, c) => field(a, b, c).d;
    const nx = f(x + e, y, z) - f(x - e, y, z), ny = f(x, y + e, z) - f(x, y - e, z), nz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  }

  /* Points on the surface: random candidates near it, pulled onto it along the gradient. A third are drawn from the head,
     so the hood and the eye hollows get the density they need to read. */
  function sampleFigure(n) {
    let s = 0x9e3779b9;
    const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    const pts = [];
    for (let tries = 0; pts.length < n && tries < 4e6; tries++) {
      const head = rnd() < 0.22;
      let x = head ? (rnd() * 2 - 1) * 0.32 : (rnd() * 2 - 1) * 0.72;
      let y = head ? 0.35 + rnd() * 0.68 : -1.25 + rnd() * 2.3;
      let z = head ? -0.32 + rnd() * 0.62 : (rnd() * 2 - 1) * 0.72;
      let d = field(x, y, z).d;
      if (Math.abs(d) > 0.05) continue;
      for (let k = 0; k < 2; k++) { const g = normal(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; d = field(x, y, z).d; }
      const hit = field(x, y, z);
      if (Math.abs(hit.d) > 0.004 || hit.region < 0) continue;
      const nrm = normal(x, y, z);
      if (hit.region === 0 && y < -0.45 && nrm[1] < -0.6) continue;          // the flat cap under the hem
      pts.push({ x, y, z, n: nrm, region: hit.region });
    }
    return pts;
  }
  /* The séance circle on the floor. */
  function sampleRing(n, floor) {
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2, r = 0.74 + (i % 3) * 0.028;
      return { x: Math.cos(a) * r, y: floor, z: Math.sin(a) * r * 0.96, n: [0, 1, 0], region: 4 };
    });
  }
  /* Candle below and in front, a cool fill from the upper right. Fixed to the room, so it is baked once. */
  function light(p) {
    const lx = -p.x, ly = -1.35 - p.y, lz = 0.8 - p.z, ld = Math.hypot(lx, ly, lz);
    const diff = Math.max(0, (p.n[0] * lx + p.n[1] * ly + p.n[2] * lz) / ld) / (1 + 0.25 * ld * ld);
    const fill = Math.max(0, p.n[0] * 0.5 + p.n[1] * 0.7 + p.n[2] * 0.5);
    const shade = [0.9, 0.14, 0.8, 1, 0.7][p.region];
    return clamp((0.26 + 0.9 * diff + 0.3 * fill) * shade, 0.06, 1);
  }

  /* ---- layout and camera ---- */
  let W = 0, H = 0, dpr = 1, f = 1, ox = 0, oy = 0, unit = 0.034;
  let pts = [], N = 0, yTop = 1, yBot = -1, cy = 0;
  let sim, sorted, depth, order, counts;
  const cam = { yaw: 0, pitch: -0.06, cyaw: 1, syaw: 0, cp: 1, sp: 0 };

  function setCamera(yaw, pitch) {
    cam.yaw = yaw; cam.pitch = pitch;
    cam.cyaw = Math.cos(yaw); cam.syaw = Math.sin(yaw); cam.cp = Math.cos(pitch); cam.sp = Math.sin(pitch);
  }
  /* Screen position (CSS px), view depth and the view-space z of a world point. Same maths as the vertex shader. */
  function project(x, y, z, out) {
    const px = x, py = y - cy, pz = z;
    const x1 = px * cam.cyaw + pz * cam.syaw, z1 = -px * cam.syaw + pz * cam.cyaw;
    const y2 = py * cam.cp - z1 * cam.sp, z2 = py * cam.sp + z1 * cam.cp;
    const dep = D - z2;
    out[0] = ox + (f * x1) / dep; out[1] = oy - (f * y2) / dep; out[2] = dep; out[3] = z2;
    return out;
  }
  /* Fits the figure into the stage for every yaw and the full pitch range, so text never sits on it while it turns. */
  function fit(rect) {
    const saved = [cam.yaw, cam.pitch], tmp = [0, 0, 0, 0];
    const probe = pts.filter((_, i) => i % 3 === 0).concat([-0.3, 0, 0.3].map((x) => ({ x, y: yTop + 0.12, z: 0 })));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    f = 1; ox = 0; oy = 0;
    for (let k = 0; k < 16; k++) for (const p of [-PITCH, 0, PITCH]) {
      setCamera((k / 16) * Math.PI * 2, p);
      for (const q of probe) {
        project(q.x, q.y, q.z, tmp);
        const m = (unit * 1.7) / tmp[2] / 2;
        x0 = Math.min(x0, tmp[0] - m); x1 = Math.max(x1, tmp[0] + m); y0 = Math.min(y0, tmp[1] - m); y1 = Math.max(y1, tmp[1] + m);
      }
    }
    f = Math.min(rect.width / (x1 - x0), rect.height / (y1 - y0)) * 0.93;
    ox = rect.left + rect.width / 2 - (f * (x0 + x1)) / 2;
    oy = rect.top + rect.height / 2 - (f * (y0 + y1)) / 2;
    setCamera(saved[0], saved[1]);
  }

  function build() {
    const r = canvas.getBoundingClientRect();
    const n = Math.round(clamp(6000 + 3000 * Math.min(1, (r.width * r.height) / (1440 * 900)), 6000, 12000));
    const body = sampleFigure(n);
    yTop = Math.max(...body.map((p) => p.y)); yBot = Math.min(...body.map((p) => p.y));
    cy = (yTop + yBot) / 2;
    pts = body.concat(sampleRing(220, yBot - 0.05));
    pts.forEach((p, i) => { p.light = light(p); p.seed = hash(i * 1.618 + 0.5); p.drifts = p.region < 4 && hash(i * 3.7) < 0.3; });
    N = pts.length;
    unit = 0.05 * Math.sqrt(9000 / n);
    sim = new Float32Array(N * STRIDE); sorted = new Float32Array(N * STRIDE);
    depth = new Float32Array(N); order = new Uint32Array(N); counts = new Uint32Array(1024);
  }
  function layout() {
    const r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const s = stage.getBoundingClientRect();
    fit({ left: s.left - r.left, top: s.top - r.top, width: s.width, height: s.height });
  }

  /* ---- simulation: what every glyph looks like at this moment ---- */
  function simulate(state, local, anim) {
    const span = yTop - yBot + 0.2;
    const v = [0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      const p = pts[i], o = i * STRIDE;
      const w = smooth(yTop, yBot, p.y);
      let x = p.x + Math.sin(anim * 0.9 + p.y * 3) * 0.03 * w * w;
      let y = p.y + Math.sin(anim * 1.1) * 0.012;
      let z = p.z + Math.cos(anim * 0.7 + p.y * 2.4) * 0.03 * w * w;
      if (p.region === 4) { x = p.x; y = p.y; z = p.z; }
      const lit = p.light;
      let free = false;                                // a particle drifting away no longer belongs to the surface
      const slot = Math.floor(local * 7 + p.seed * 31);
      const fails = hash(i * 7.31 + slot) < FLICKER;
      let glyph = POOL[Math.floor(hash(i * 13.7 + Math.floor(anim / (1.5 + 2 * p.seed) + p.seed)) * POOL.length)];
      let color = p.region === 2 || lit > 0.62 ? BONE : lit > 0.36 ? CANDLE : EMBER;
      let alpha = 0.18 + 0.82 * lit, size = p.y > 0.3 ? 0.8 : 1;
      if (p.region === 4) { glyph = i % 7 ? DOT : POOL[i % POOL.length]; color = CANDLE; alpha = 0.55 + 0.2 * Math.sin(anim * 2 + i); }
      if (state === 0 && fails && p.region < 4) { glyph = CROSS; color = HAUNT; alpha = 1; size = 1.25; }
      if (state === 1) {
        const front = yTop + 0.1 - (local / 0.9) * span;
        if (p.y > front) {
          const band = Math.exp(-(((p.y - front) / 0.07) ** 2));
          color = band > 0.5 || p.region === 2 ? HOT : HAUNT;
          if (p.region < 4) { glyph = CROSS; size = 1 + 0.5 * band; }
          alpha = clamp((0.45 + 0.55 * lit) * (0.85 + 0.15 * Math.sin(local * 7 - p.y * 5)) + band, 0, 1);
          if (local < 1.6) { x += (hash(i + Math.floor(local * 24)) - 0.5) * 0.008; z += (hash(i * 2 + Math.floor(local * 24)) - 0.5) * 0.008; }
        } else if (fails && p.region < 4) { glyph = CROSS; color = HAUNT; alpha = 1; }
      }
      if (state === 2) {
        const front = yBot - 0.1 + (local / 0.8) * span;
        if (p.y < front) {
          if (p.region < 4) glyph = CHECK;
          color = p.region === 2 ? WARM : CALM;
          alpha = Math.min(1, 0.4 + 0.75 * lit) * (0.88 + 0.12 * Math.sin(local * 1.5 + p.y * 2));
          if (p.region === 2) alpha = Math.max(alpha, 0.85);
          if (p.drifts && local > 0.6) {
            const period = 3.5 + 3 * hash(i * 1.7), c0 = (local - 0.6) / period - hash(i * 3.3);
            if (c0 > 0) {
              const c = c0 - Math.floor(c0);
              free = c > 0.05;
              y += c * c * (0.8 + 0.5 * p.seed);
              x += Math.sin(c * 6 + i) * 0.05 * c;
              if (c > 0.35) glyph = DOT;
              if (c > 0.55) color = SPECTRAL;
              alpha *= (1 - smooth(0.5, 1, c)) * (1 - smooth(yTop - 0.15, yTop + 0.1, y));
              size *= 1 - 0.35 * c;
            }
          }
        } else { glyph = p.region < 4 ? CROSS : DOT; color = HAUNT; alpha = 0.45 + 0.55 * lit; }
      }
      if (p.region < 4 && !free) {
        const nx = p.n[0], nz = p.n[2];
        const nz1 = -nx * cam.syaw + nz * cam.cyaw;
        const facing = p.n[1] * cam.sp + nz1 * cam.cp;
        alpha *= 0.1 + 0.9 * smooth(-0.3, 0.35, facing);
        if (p.y < yBot + 0.5) alpha *= 0.3 + 0.7 * smooth(yBot, yBot + 0.5, p.y);   // wisps fade at the tips
      }
      project(x, y, z, v);
      depth[i] = v[3];
      sim[o] = x; sim[o + 1] = y; sim[o + 2] = z; sim[o + 3] = glyph; sim[o + 4] = color; sim[o + 5] = alpha; sim[o + 6] = size;
    }
    sortByDepth();
  }
  /* Far to near, a counting sort on quantised view depth. */
  function sortByDepth() {
    counts.fill(0);
    const key = (z) => clamp(Math.floor((z + 1.6) * 320), 0, 1023);
    for (let i = 0; i < N; i++) counts[key(depth[i])]++;
    for (let k = 1; k < 1024; k++) counts[k] += counts[k - 1];
    for (let i = N - 1; i >= 0; i--) order[--counts[key(depth[i])]] = i;
    for (let j = 0; j < N; j++) { const a = order[j] * STRIDE, b = j * STRIDE; for (let k = 0; k < STRIDE; k++) sorted[b + k] = sim[a + k]; }
  }

  /* ---- glyph atlas: one white row sharp, one blurred for depth of field ---- */
  const CELL = 64;
  function drawAtlas(colors) {
    const a = document.createElement("canvas");
    a.width = CELL * GLYPHS.length; a.height = CELL * 2 * colors.length;
    const c = a.getContext("2d");
    c.font = `500 ${CELL * 0.66}px "Geist Mono","Segoe UI Symbol","Apple Symbols","DejaVu Sans Mono",monospace`;
    c.textAlign = "center"; c.textBaseline = "middle";
    colors.forEach((color, r) => GLYPHS.forEach((g, k) => {
      c.fillStyle = color; c.shadowColor = color;
      const x = k * CELL + CELL / 2, y = r * 2 * CELL + CELL / 2;
      c.shadowBlur = 5; c.filter = "none"; c.fillText(g, x, y);
      c.shadowBlur = 0; c.filter = "blur(3px)"; c.fillText(g, x, y + CELL); c.filter = "none";
    }));
    return a;
  }

  /* ---- WebGL2 renderer ---- */
  const GLYPH_VS = `#version 300 es
layout(location=0) in vec2 aCorner; layout(location=1) in vec3 aPos; layout(location=2) in vec4 aLook;
uniform vec4 uRot; uniform vec3 uC; uniform float uD, uF, uUnit, uFocus, uDof; uniform vec2 uO, uView; uniform vec3 uPal[8];
out vec2 vUv; out vec3 vCol; out float vA, vBlur;
void main() {
  vec3 p = aPos - uC;
  float x1 = p.x * uRot.x + p.z * uRot.y, z1 = -p.x * uRot.y + p.z * uRot.x;
  float y2 = p.y * uRot.z - z1 * uRot.w, z2 = p.y * uRot.w + z1 * uRot.z;
  float dep = uD - z2;
  float blur = clamp(abs(z2 - uFocus) / uDof, 0.0, 1.0);
  float size = uUnit * aLook.w * uF / dep * (1.0 + 0.7 * blur * blur);
  vec2 s = uO + uF * vec2(x1, -y2) / dep + aCorner * size;
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0);
  vUv = vec2((aLook.x + aCorner.x + 0.5) / 7.0, aCorner.y + 0.5);
  vCol = uPal[int(aLook.y)]; vA = aLook.z * (1.0 - 0.5 * blur * blur); vBlur = blur;
}`;
  const GLYPH_FS = `#version 300 es
precision mediump float;
uniform sampler2D uAtlas; in vec2 vUv; in vec3 vCol; in float vA, vBlur; out vec4 o;
void main() {
  float sharp = texture(uAtlas, vec2(vUv.x, vUv.y * 0.5)).a, soft = texture(uAtlas, vec2(vUv.x, 0.5 + vUv.y * 0.5)).a;
  float a = mix(sharp, soft, smoothstep(0.15, 0.85, vBlur)) * vA;
  if (a < 0.004) discard;
  o = vec4(vCol * a, a * 0.85);
}`;
  const GLOW_VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const GLOW_FS = `#version 300 es
precision mediump float;
uniform vec2 uView; uniform float uDpr, uI; uniform vec4 uBase, uAura; uniform vec3 uGlow; out vec4 o;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 a = (px - uBase.xy) / uBase.zw, b = (px - uAura.xy) / uAura.zw;
  float g = (exp(-dot(a, a) * 2.4) * 0.5 + exp(-dot(b, b) * 2.0) * 0.12) * uI;
  o = vec4(uGlow * g, g);
}`;

  function webgl() {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return null;
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`séance shader: ${gl.getShaderInfoLog(s)}`);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`séance program: ${gl.getProgramInfoLog(p)}`);
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const name = gl.getActiveUniform(p, i).name.replace("[0]", "");
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    };
    const glyphs = program(GLYPH_VS, GLYPH_FS), glow = program(GLOW_VS, GLOW_FS);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.bufferData(gl.ARRAY_BUFFER, sorted.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STRIDE * 4, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, STRIDE * 4, 12); gl.vertexAttribDivisor(2, 1);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas(["#fff"]));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const pal = new Float32Array(PALETTE.flatMap((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255)));
    return {
      mode: "webgl2",
      draw(g, withGlow) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (withGlow) {
          gl.disable(gl.BLEND); gl.useProgram(glow.p);
          gl.uniform2f(glow.u.uView, W, H); gl.uniform1f(glow.u.uDpr, dpr); gl.uniform1f(glow.u.uI, g.intensity);
          gl.uniform4f(glow.u.uBase, ...g.base); gl.uniform4f(glow.u.uAura, ...g.aura); gl.uniform3f(glow.u.uGlow, ...g.color);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(glyphs.p);
        const u = glyphs.u;
        gl.uniform4f(u.uRot, cam.cyaw, cam.syaw, cam.cp, cam.sp); gl.uniform3f(u.uC, 0, cy, 0);
        gl.uniform1f(u.uD, D); gl.uniform1f(u.uF, f); gl.uniform1f(u.uUnit, unit); gl.uniform1f(u.uFocus, FOCUS); gl.uniform1f(u.uDof, DOF);
        gl.uniform2f(u.uO, ox, oy); gl.uniform2f(u.uView, W, H); gl.uniform3fv(u.uPal, pal);
        gl.bindVertexArray(vao); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sorted);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
      },
      lit() {
        const px = new Uint8Array(canvas.width * canvas.height * 4);
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return px;
      },
    };
  }

  /* ---- Canvas2D renderer: same projection, pre-coloured atlas ---- */
  function canvas2d() {
    const ctx = canvas.getContext("2d");
    const atlas = drawAtlas(PALETTE);
    const v = [0, 0, 0, 0];
    return {
      mode: "canvas2d",
      draw(g, withGlow) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = "lighter";
        if (withGlow) for (const [e, k] of [[g.base, 0.5], [g.aura, 0.12]]) {
          const grad = ctx.createRadialGradient(e[0], e[1], 0, e[0], e[1], e[2]);
          const rgb = g.color.map((c) => Math.round(c * 255)).join(",");
          grad.addColorStop(0, `rgba(${rgb},${k * g.intensity})`); grad.addColorStop(1, `rgba(${rgb},0)`);
          ctx.save(); ctx.translate(e[0], e[1]); ctx.scale(1, e[3] / e[2]); ctx.translate(-e[0], -e[1]);
          ctx.fillStyle = grad; ctx.fillRect(e[0] - e[2], e[1] - e[2], e[2] * 2, e[2] * 2); ctx.restore();
        }
        ctx.globalCompositeOperation = "source-over";
        for (let j = 0; j < N; j++) {
          const o = j * STRIDE, a = sorted[o + 5];
          if (a < 0.01) continue;
          project(sorted[o], sorted[o + 1], sorted[o + 2], v);
          const blur = clamp(Math.abs(v[3] - FOCUS) / DOF, 0, 1);
          const s = ((unit * sorted[o + 6] * f) / v[2]) * (1 + 0.7 * blur * blur);
          ctx.globalAlpha = a * (1 - 0.5 * blur * blur);
          ctx.drawImage(atlas, sorted[o + 3] * CELL, (sorted[o + 4] * 2 + (blur > 0.5 ? 1 : 0)) * CELL, CELL, CELL, v[0] - s / 2, v[1] - s / 2, s, s);
        }
        ctx.globalAlpha = 1;
      },
      lit: () => ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    };
  }

  /* ---- time, state and input ---- */
  let renderer = null, start = performance.now(), locked = still ? 2 : null, frozen = still ? STILL_AT[2] : null, shown = -1;
  let userYaw = 0.25, pitch = -0.06, spin = 0, drag = null;
  const glow = { color: GLOW[0].slice(), intensity: 1 };
  const api = {
    frames: 0, mode: "none",
    get state() { return now().state; },
    set(s) { locked = s; start = performance.now(); frozen = still ? STILL_AT[s] : null; frame(); },
    seek(t) { locked = null; frozen = t; frame(); },
    litPixels() {
      frame(false);
      const px = renderer.lit();
      let lit = 0;
      for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 30) lit++;
      frame();
      return lit;
    },
    figureRect() {
      const v = [0, 0, 0, 0], r = canvas.getBoundingClientRect();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let j = 0; j < N; j++) {
        const o = j * STRIDE;
        if (sorted[o + 5] < 0.05) continue;
        project(sorted[o], sorted[o + 1], sorted[o + 2], v);
        const m = (unit * sorted[o + 6] * f) / v[2] / 2;
        x0 = Math.min(x0, v[0] - m); x1 = Math.max(x1, v[0] + m); y0 = Math.min(y0, v[1] - m); y1 = Math.max(y1, v[1] + m);
      }
      return { x: r.left + x0, y: r.top + y0, w: x1 - x0, h: y1 - y0 };
    },
  };
  window.__seance = api;

  function now() {
    const t = frozen ?? (performance.now() - start) / 1000;
    if (locked !== null) return { state: locked, local: t, anim: t };
    const state = t < STARTS[1] ? 0 : t < STARTS[2] ? 1 : 2;
    return { state, local: t - STARTS[state], anim: t };
  }

  function showState(state) {
    if (state === shown) return;
    shown = state;
    room.dataset.state = String(state);
    document.getElementById("state-num").textContent = `0${state + 1}`;
    document.getElementById("state-name").textContent = NAMES[state];
    const count = document.getElementById("count");
    count.textContent = DATA.counts[state];
    document.getElementById("count-label").textContent = DATA.labels[state];
    count.classList.remove("snap"); void count.offsetWidth; count.classList.add("snap");
    for (const b of document.querySelectorAll("[data-state]")) if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", String(Number(b.dataset.state) === state));
  }

  function frame(withGlow = true) {
    if (!renderer) return;
    const { state, local, anim } = now();
    showState(state);
    if (!drag && !still) { userYaw += spin; spin *= 0.94; }
    setCamera(userYaw + (still ? 0 : 0.32 * Math.sin(anim * 0.22)), pitch);
    simulate(state, local, anim);
    const target = GLOW[state], k = frozen !== null ? 1 : 0.06;
    glow.color = glow.color.map((c, i) => c + (target[i] - c) * k);
    const pulse = state === 1 ? Math.exp(-(((local - 0.45) / 0.35) ** 2)) * 0.6 : 0;
    glow.intensity = (still ? 1 : 0.88 + 0.08 * Math.sin(anim * 13) * Math.sin(anim * 7.3) + 0.04 * Math.sin(anim * 2.1)) + pulse;
    const base = project(0, yBot + 0.02, 0, [0, 0, 0, 0]), head = project(0, yTop - 0.35, 0, [0, 0, 0, 0]);
    const reach = (f * 1.15) / D;
    glow.base = [base[0], base[1], reach, reach * 0.45];
    glow.aura = [head[0], (head[1] + base[1]) / 2, reach * 0.9, reach * 1.3];
    renderer.draw(glow, withGlow);
    api.frames++;
  }
  function loop() { frame(); requestAnimationFrame(loop); }

  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, dx: 0 }; canvas.setPointerCapture(e.pointerId); canvas.classList.add("dragging"); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    drag.dx = (e.clientX - drag.x) * 0.0075;
    userYaw += drag.dx; pitch = clamp(pitch + (e.clientY - drag.y) * 0.004, -PITCH, PITCH);
    drag.x = e.clientX; drag.y = e.clientY;
    if (still) frame();
  });
  const release = () => { if (drag) spin = drag.dx; drag = null; canvas.classList.remove("dragging"); };
  canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release);
  for (const b of document.querySelectorAll("button[data-state]")) b.addEventListener("click", () => api.set(Number(b.dataset.state)));
  addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !["1", "2", "3"].includes(e.key)) return;
    api.set(Number(e.key) - 1);
  });
  addEventListener("resize", () => { if (!renderer) return; layout(); if (still) frame(); });

  const fonts = document.fonts ? Promise.race([document.fonts.load('500 42px "Geist Mono"'), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
  fonts.catch(() => {}).then(() => {
    build();
    layout();
    renderer = webgl() ?? canvas2d();
    api.mode = renderer.mode;
    start = performance.now();
    if (still) frame(); else requestAnimationFrame(loop);
  });
})();
