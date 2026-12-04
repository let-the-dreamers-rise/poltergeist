/* Hero: a ghost made of test output. The silhouette is a signed-distance shape computed here, sampled on a glyph grid.
   Haunted (1 in 30 glyphs fail) -> possessed (a pulse locks every glyph to a red cross) -> exorcised (green ticks, rising away).
   Two passes per frame from one cell table: a soft warm bloom, then the glyphs. */
(() => {
  const canvas = document.getElementById("ghost");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const counter = document.getElementById("counter");
  const hero = canvas.closest(".hero");
  const counts = JSON.parse(canvas.dataset.counts);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* check, cross, dot, equals, not-equals, 0, 1, light shade, medium shade, retry, record */
  const GLYPHS = ["\u2713", "\u2717", "\u00b7", "=", "\u2260", "0", "1", "\u2591", "\u2592", "\u27f3", "\u25cf"];
  const POOL = [5, 6, 3, 4, 10, 9, 5, 6, 0, 2, 5, 6, 3, 7];
  const COLORS = ["#efe3c8", "#ffb547", "#ff4d5e", "#9cf2b4", "#8fe7ff", "#ff6a3d", "#fff4de"];
  const [BONE, CANDLE, HAUNT, CALM, SPECTRAL, EMBER, WHITE] = [0, 1, 2, 3, 4, 5, 6];
  const GLOW = [[255, 170, 70], [255, 64, 80], [170, 255, 190]];   // warm, possessed, calm
  const GRID = 14, BLOOM = 44;
  const TAPS = [1, 3, 6, 3, 1];
  const KERNEL = TAPS.map((r) => TAPS.map((c) => (r * c) / 100));
  const T_POSSESS = 0.9, T_PULSE = 0.7, T_LOCK = T_POSSESS + T_PULSE;
  const T_EXORCISE = 2.2, T_WASH = 0.7, T_DONE = T_EXORCISE + T_WASH;
  const STILL_T = T_DONE + 3;

  let W = 0, H = 0, dpr = 1, cs = 8, cx = 0, cy = 0, fh = 0, narrow = false;
  let cells = [], atlas = null, sprite = 0, bloom = null, bctx = null, pixels = null, acc = null, gw = 0, gh = 0;
  let t0 = 0, visible = true, raf = 0, shown = -1, frozen = false;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  window.__ghost = { frames: 0, seek(t) { frozen = true; draw(t); } };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hash = (i) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const ellipse = (x, y, rx, ry) => (Math.hypot(x / rx, y / ry) - 1) * Math.min(rx, ry);
  const capsule = (px, py, ax, ay, bx, by, r) => {
    const dx = bx - ax, dy = by - ay;
    const k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(px - ax - dx * k, py - ay - dy * k) - r;
  };

  /* Signed distance to the ghost in figure units (1 = figure height, y down, negative inside):
     a hooded dome, a skirt that flares to a wavy hem, and two drooping arms. The face is cut out separately. */
  const swayX = (x, y, t) => x - Math.sin(t * 0.7 + y * 2.2) * 0.016 * (y + 0.5);
  const swayY = (y, t) => y - Math.sin(t * 1.1) * 0.006;
  function sdf(x0, y0, t) {
    const x = swayX(x0, y0, t), y = swayY(y0, t);
    const dome = Math.hypot(x, y + 0.27) - 0.165;
    const k = clamp((y + 0.27) / 0.7, 0, 1);
    const half = 0.158 + 0.12 * Math.pow(k, 1.4);
    const hem = 0.43 + 0.028 * Math.sin(x * 21 + t * 2.6) + 0.018 * Math.sin(x * 9 - t * 1.7);
    const body = Math.max(Math.abs(x) - half, y - hem, -(y + 0.27));
    const arm = capsule(Math.abs(x), y, 0.16, -0.1, 0.38, 0.17, 0.045);
    return smin(smin(dome, body, 0.08), arm, 0.05);
  }
  /* Signed distance to the two eyes and the mouth. Negative is a hole. */
  function hollow(x0, y0, t) {
    const x = swayX(x0, y0, t), y = swayY(y0, t);
    return Math.min(ellipse(Math.abs(x) - 0.076, y + 0.3, 0.044, 0.085), ellipse(x, y + 0.14, 0.04, 0.06));
  }

  function layout() {
    const rect = canvas.getBoundingClientRect();
    W = rect.width; H = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    narrow = W < 1000;
    fh = narrow ? Math.min(W * 0.98, 380) : Math.min(H * 0.74, W * 0.5);
    cx = narrow ? W / 2 : W * 0.56;
    cy = narrow ? 140 + fh * 0.44 : H * 0.56;
    cs = clamp(fh / 50, 8, 14);
    sprite = Math.ceil(cs * 1.3 * dpr);
    atlas = document.createElement("canvas");
    atlas.width = sprite * GLYPHS.length; atlas.height = sprite * COLORS.length;
    const a = atlas.getContext("2d");
    a.font = `500 ${Math.round(cs * 1.12 * dpr)}px "Geist Mono","Segoe UI Symbol","Apple Symbols","DejaVu Sans Mono",monospace`;
    a.textAlign = "center"; a.textBaseline = "middle";
    COLORS.forEach((color, r) => GLYPHS.forEach((g, c) => { a.fillStyle = color; a.fillText(g, c * sprite + sprite / 2, r * sprite + sprite / 2); }));
    gw = Math.ceil(W / GRID) + 6; gh = Math.ceil(H / GRID) + 6;
    bloom = document.createElement("canvas"); bloom.width = gw; bloom.height = gh; bctx = bloom.getContext("2d");
    pixels = bctx.createImageData(gw, gh); acc = new Float32Array(gw * gh * 4);
    const cols = Math.ceil((fh * 1.0) / cs), rows = Math.ceil((fh * 1.1) / cs);
    cells = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const u = (i - cols / 2 + 0.5) * cs / fh, v = (j - rows / 2 + 0.5) * cs / fh;
      if (sdf(u, v, 0) > 0.2) continue;
      const id = j * cols + i;
      cells.push({ u, v, x: u * fh, y: v * fh, h: hash(id), g: POOL[id % POOL.length], fail: false, next: hash(id + 7) * 0.4, n: cells.length });
    }
    if (hero) { hero.style.setProperty("--gx", `${cx}px`); hero.style.setProperty("--gy", `${cy}px`); }
    if (counter) {
      counter.style.left = `${cx}px`;
      counter.style.top = `${Math.max(cy - fh * 0.44 - 96, 72)}px`;
    }
  }

  function setPhase(phase) {
    if (phase === shown) return;
    shown = phase;
    if (hero) hero.dataset.phase = String(phase);
    if (!counter) return;
    counter.dataset.phase = String(phase);
    counter.querySelector("b").textContent = counts[phase];
    counter.querySelector("span").textContent = ["haunted", "possessed", "exorcised"][phase];
    counter.classList.remove("snap"); void counter.offsetWidth; counter.classList.add("snap");
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    pointer.sx += (pointer.x - pointer.sx) * 0.05; pointer.sy += (pointer.y - pointer.sy) * 0.05;
    const shake = t > T_LOCK && t < T_LOCK + 0.45 ? (1 - (t - T_LOCK) / 0.45) * 3.5 : 0;
    const ox = cx + pointer.sx * 16 + (shake ? (Math.random() - 0.5) * shake : 0);
    const oy = cy + pointer.sy * 11 + (shake ? (Math.random() - 0.5) * shake : 0);
    const pulse = (t - T_POSSESS) / T_PULSE;      // 0..1, the front travels bottom to top
    const wash = (t - T_EXORCISE) / T_WASH;       // 0..1, the front travels top to bottom
    setPhase(t < T_LOCK - 0.2 ? 0 : t < T_EXORCISE + 0.1 ? 1 : 2);
    const size = sprite / dpr;
    const band = ((t * 0.18) % 1.4) - 0.45;       // a slow band of light drifting down the figure
    const draws = [];
    for (const c of cells) {
      const d = sdf(c.u, c.v, t);
      if (d > 0.14) continue;
      const hole = hollow(c.u, c.v, t);
      if (hole < 0) continue;                                // the face is empty
      const inside = d < 0;
      let alpha;
      if (inside) {
        const rim = Math.exp(d / 0.03);
        const lit = 0.62 + 0.4 * Math.max(rim, Math.exp(-hole / 0.02)) + 0.25 * Math.exp(-Math.pow((c.v - band) / 0.06, 2));
        alpha = lit * (1 - 0.3 * (c.v + 0.45));
      } else {
        if (c.h > 0.55 * (1 - d / 0.14)) continue;       // the halo is a sparse scatter
        alpha = 0.55 * (1 - d / 0.14);
      }
      let g = c.g, color = c.h < 0.1 || (inside && (d > -0.018 || hole < 0.03)) ? CANDLE : BONE, tone = 0, dx = 0, dy = 0;
      const row = c.v + 0.5;
      if (t < T_POSSESS) {
        if (t >= c.next) { c.next = t + 0.08 + c.h * 0.4 + Math.random() * 0.3; c.g = POOL[Math.floor(Math.random() * POOL.length)]; c.fail = Math.random() < 1 / 30; }
        g = c.g;
        if (c.fail) { g = 1; color = HAUNT; alpha = Math.max(alpha, 0.95); tone = 1; }
      } else if (t < T_EXORCISE) {
        const locked = row >= 1 - pulse;
        if (locked) {
          g = 1; color = c.h < 0.18 ? EMBER : HAUNT; tone = 1; alpha = Math.min(1, alpha + 0.2);
        } else {
          if (t >= c.next) { c.next = t + 0.05 + c.h * 0.15; c.g = POOL[Math.floor(Math.random() * POOL.length)]; }
          g = c.g;
        }
        if (Math.abs(row - (1 - pulse)) < 0.045 && pulse > 0 && pulse < 1) { color = WHITE; alpha = 1; g = 1; tone = 1; }
      } else {
        const washed = row <= wash;
        if (washed) {
          g = c.h < 0.8 ? 0 : c.h < 0.9 ? 2 : 10; color = c.h < 0.22 ? CANDLE : CALM; tone = 2;
          const age = t - T_DONE - c.h * 1.4;
          alpha = Math.min(1, alpha * 1.2 + 0.18);
          if (age > 0 && c.h < 0.18) {                    // the ghost lets go: some glyphs rise, loop, and fade
            const life = 4 + c.h * 14, p = (age % life) / life;
            dy = -p * fh * (0.35 + c.h * 1.2);
            dx = Math.sin(age * 1.3 + c.h * 40) * 7;
            alpha *= Math.sin(p * Math.PI);
          } else if (age > 0) {
            alpha *= 0.92 + 0.08 * Math.sin(t * 1.4 + c.h * 30);
          }
        } else if (Math.abs(row - wash) < 0.05) { color = SPECTRAL; g = 0; alpha = 1; tone = 2; }
        else { g = 1; color = HAUNT; tone = 1; }
      }
      if (alpha > 0.07) draws.push(c, g, color, tone, Math.min(1, alpha), dx, dy);
    }
    acc.fill(0);
    for (let i = 0; i < draws.length; i += 7 * 2) {      // bloom: splat every second glyph onto a coarse grid, blur by the kernel
      const c = draws[i], a = draws[i + 4];
      if (a < 0.4) continue;
      const rgb = GLOW[draws[i + 3]];
      const gx = Math.round((ox + c.x + draws[i + 5]) / GRID) + 3, gy = Math.round((oy + c.y + draws[i + 6]) / GRID) + 3;
      for (let ky = -2; ky <= 2; ky++) for (let kx = -2; kx <= 2; kx++) {
        const w = KERNEL[ky + 2][kx + 2] * a, o = ((gy + ky) * gw + gx + kx) * 4;
        if (o < 0 || o >= acc.length - 4) continue;
        acc[o] += rgb[0] * w; acc[o + 1] += rgb[1] * w; acc[o + 2] += rgb[2] * w; acc[o + 3] += w;
      }
    }
    const px = pixels.data, strength = BLOOM * (0.9 + 0.1 * Math.sin(t * 1.3));
    for (let o = 0; o < acc.length; o += 4) {
      const w = acc[o + 3];
      px[o] = w ? acc[o] / w : 0; px[o + 1] = w ? acc[o + 1] / w : 0; px[o + 2] = w ? acc[o + 2] / w : 0;
      px[o + 3] = Math.min(255, w * strength);
    }
    bctx.putImageData(pixels, 0, 0);
    ctx.drawImage(bloom, -3 * GRID, -3 * GRID, gw * GRID, gh * GRID);
    for (let i = 0; i < draws.length; i += 7) {
      ctx.globalAlpha = draws[i + 4];
      const c = draws[i];
      ctx.drawImage(atlas, draws[i + 1] * sprite, draws[i + 2] * sprite, sprite, sprite, ox + c.x + draws[i + 5] - size / 2, oy + c.y + draws[i + 6] - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  const ready = () => document.documentElement.classList.contains("ready");
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden || frozen) return;
    if (!ready()) t0 = now;                       // the clock starts when the page is shown
    draw((now - t0) / 1000);
    window.__ghost.frames++;
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && !still && !frozen) raf = requestAnimationFrame(frame); };

  layout();
  if (still) { draw(STILL_T); } else { t0 = performance.now(); start(); }
  let resizing = 0;
  addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(() => { layout(); if (still || frozen) draw(still ? STILL_T : 0); }, 120); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(canvas);
  document.addEventListener("visibilitychange", start);
  if (!still) addEventListener("pointermove", (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  document.querySelector("[data-ghost-replay]")?.addEventListener("click", () => { frozen = false; t0 = performance.now(); shown = -1; if (still) draw(STILL_T); else start(); });
  if (document.fonts) document.fonts.ready.then(() => { layout(); if (still) draw(STILL_T); });
})();
