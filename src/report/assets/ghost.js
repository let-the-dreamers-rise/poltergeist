/* Hero: a hooded ghost made of test output, standing in candlelight.
   The figure is a signed-distance shape computed here (a peaked hood with a dark face cavity, shoulders, sleeves,
   a robe that tapers into three wisps), sampled on a glyph grid and shaded for volume: a key light, a rim light
   from the candle behind, and folds in the robe. Brighter cells get denser glyphs and a baked glow.
   Story: haunted (1 in 30 glyphs fail) -> possessed (a pulse locks every glyph to a red cross) -> exorcised (ticks, some rise away).
   The pointer carries the key light and nearby glyphs shy from it; scrolling lifts the ghost away. */
(() => {
  const canvas = document.getElementById("ghost");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const hero = canvas.closest(".hero");
  const stage = hero.querySelector(".stage");
  const head = hero.querySelector(".stage-h");
  const rite = document.getElementById("rite");
  const bloom = hero.querySelector(".bloom");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* dark to bright: dot, equals, one, not-equals, zero, retry; then the record dot (eyes), check and cross */
  const GLYPHS = ["\u00b7", "=", "1", "\u2260", "0", "\u27f3", "\u25cf", "\u2713", "\u2717"];
  const LEVELS = 6, DOT = 0, ORB = 6, CHECK = 7, CROSS = 8;
  const COLORS = ["#d8ccb2", "#ffb547", "#ff4d5e", "#9cf2b4", "#8fe7ff", "#ff6a3d", "#fff2d8"];
  const [BONE, CANDLE, HAUNT, CALM, SPECTRAL, EMBER, WHITE] = [0, 1, 2, 3, 4, 5, 6];
  const GLOW = [[255, 170, 70], [255, 64, 80], [160, 255, 190]];   // warm, possessed, calm
  const GRID = 14, BLOOM = 40;
  const TAPS = [1, 3, 6, 3, 1];
  const KERNEL = TAPS.map((r) => TAPS.map((c) => (r * c) / 100));
  const T_POSSESS = 0.9, T_PULSE = 0.7, T_LOCK = T_POSSESS + T_PULSE;
  const T_EXORCISE = 2.2, T_WASH = 0.7, T_DONE = T_EXORCISE + T_WASH;
  const STILL_T = T_DONE + 3;
  const WISPS = [[-0.135, 0.2, 0.05, -1], [-0.065, 0.31, 0.06, -1], [0.01, 0.27, 0.065, 1], [0.08, 0.33, 0.06, 1], [0.145, 0.19, 0.05, 1]];   // base x, length, width, curl
  const REACH = 90;                                                                     // pointer influence, px

  let W = 0, H = 0, dpr = 1, cs = 8, cx = 0, cy = 0, fh = 0, sprite = 0;
  let cells = [], motes = [], atlas = null, dust = null, glowMap = null, gctx = null, pixels = null, acc = null, gw = 0, gh = 0;
  let t0 = 0, visible = true, raf = 0, shown = -1, frozen = false, lift = 0;
  const pointer = { on: false, x: 0, y: 0, lx: -0.25, ly: -0.4 };
  window.__ghost = { frames: 0, seek(t) { frozen = true; draw(t); } };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const hash = (i) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const ellipse = (x, y, rx, ry) => (Math.hypot(x / rx, y / ry) - 1) * Math.min(rx, ry);
  const capsule = (px, py, ax, ay, bx, by, r) => {
    const dx = bx - ax, dy = by - ay;
    const k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(px - ax - dx * k, py - ay - dy * k) - r;
  };

  /* Signed distance to the figure in figure units (1 = figure height, centred, y down, negative inside). */
  function shape(x0, y0, t) {
    const low = smooth(-0.2, 0.5, y0);
    const x = x0 - Math.sin(t * 0.8 + y0 * 3.1) * 0.03 * low * low - Math.sin(t * 0.5) * 0.006;
    const y = y0 - Math.sin(t * 1.1) * 0.005;
    const hood = smin(ellipse(x, y + 0.33, 0.128, 0.14), capsule(x, y, 0, -0.4, -0.018, -0.495, 0.024), 0.08);
    const shoulders = capsule(Math.abs(x), y, 0.05, -0.25, 0.19, -0.13, 0.055);       // sloped, under the drape of the hood
    const k = clamp((y + 0.16) / 0.38, 0, 1);
    const half = 0.2 + 0.02 * Math.sin(k * Math.PI) - 0.035 * k * k;
    const hem = 0.2 + 0.025 * Math.sin(x * 34 + t * 1.6);
    const robe = Math.max(Math.abs(x) - half, -(y + 0.16), y - hem);
    const sleeve = capsule(Math.abs(x), y, 0.2, -0.12, 0.225, 0.08, 0.042);
    let d = smin(smin(smin(hood, shoulders, 0.09), robe, 0.07), sleeve, 0.03);
    for (let i = 0; i < WISPS.length; i++) {
      const [base, len, width, curl] = WISPS[i];
      const s = clamp((y - 0.14) / len, 0, 1);
      const xc = base + Math.sin(t * 1.3 + i * 2.1 + s * 4) * 0.035 * s + curl * s * s * 0.07;
      const wd = y < 0.14 ? Math.max(Math.abs(x - base) - width, 0.14 - y) : s >= 1 ? Math.hypot(x - xc, y - 0.14 - len) : Math.abs(x - xc) - width * Math.pow(1 - s, 1.5);
      d = smin(d, wd, 0.05);
    }
    return d;
  }
  /* Distance to the face cavity under the hood (negative is inside). It turns a little toward the pointer. */
  const look = () => clamp(pointer.lx, -1, 1) * 0.012;
  const cavity = (x, y) => ellipse(x - look(), y + 0.305, 0.056, 0.072);
  const eye = (x, y) => Math.min(Math.hypot(x - look() * 1.6 - 0.024, y + 0.31), Math.hypot(x - look() * 1.6 + 0.024, y + 0.31)) - 0.01;

  function buildAtlas() {
    sprite = Math.ceil(cs * 2.4 * dpr);
    atlas = document.createElement("canvas");
    atlas.width = sprite * GLYPHS.length; atlas.height = sprite * COLORS.length * 2;
    const a = atlas.getContext("2d");
    a.font = `500 ${Math.round(cs * 1.08 * dpr)}px "Geist Mono","Segoe UI Symbol","Apple Symbols","DejaVu Sans Mono",monospace`;
    a.textAlign = "center"; a.textBaseline = "middle";
    COLORS.forEach((color, r) => GLYPHS.forEach((g, c) => {
      const x = c * sprite + sprite / 2;
      a.fillStyle = color;
      a.shadowBlur = 0; a.fillText(g, x, r * 2 * sprite + sprite / 2);
      a.shadowColor = color; a.shadowBlur = cs * 0.9 * dpr;              // the glow row: the same glyph, haloed
      a.fillText(g, x, (r * 2 + 1) * sprite + sprite / 2); a.fillText(g, x, (r * 2 + 1) * sprite + sprite / 2);
    }));
    dust = document.createElement("canvas");
    dust.width = dust.height = 32;
    const d = dust.getContext("2d"), g = d.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,214,150,1)"); g.addColorStop(0.35, "rgba(255,181,71,.45)"); g.addColorStop(1, "rgba(255,181,71,0)");
    d.fillStyle = g; d.fillRect(0, 0, 32, 32);
  }

  function layout() {
    const rect = canvas.getBoundingClientRect(), s = stage.getBoundingClientRect();
    W = rect.width; H = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const top = s.top - rect.top + head.offsetHeight + 18, bottom = s.bottom - rect.top - rite.offsetHeight - 22;
    fh = Math.max(120, Math.min(bottom - top, s.width / 0.62));
    cx = s.left - rect.left + s.width / 2;
    cy = (top + bottom) / 2;
    cs = clamp(fh / 60, 7, 13);
    buildAtlas();
    gw = Math.ceil(W / GRID) + 6; gh = Math.ceil(H / GRID) + 6;
    glowMap = document.createElement("canvas"); glowMap.width = gw; glowMap.height = gh; gctx = glowMap.getContext("2d");
    pixels = gctx.createImageData(gw, gh); acc = new Float32Array(gw * gh * 4);
    const sx = cs * 0.82, sy = cs * 1.08;
    const cols = Math.ceil((fh * 0.66) / sx), rows = Math.ceil((fh * 1.06) / sy);
    cells = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const u = (i - cols / 2 + 0.5) * sx / fh, v = (j - rows / 2 + 0.5) * sy / fh;
      if (shape(u, v, 0) > 0.1) continue;
      const id = j * cols + i;
      cells.push({ u, v, x: u * fh, y: v * fh, h: hash(id), h2: hash(id + 3.7), jit: 0, fail: false, next: hash(id + 7) * 0.4 });
    }
    motes = Array.from({ length: 70 }, (_, i) => ({ u: hash(i + 101) - 0.5, v: hash(i + 211), r: 1 + hash(i + 307) * (i < 60 ? 2.2 : 9), z: i < 60 ? 0.4 : 2.2, s: 0.01 + hash(i + 401) * 0.03, p: hash(i + 503) * 6.28 }));
    bloom.style.width = `${fh * 1.3}px`; bloom.style.height = `${fh * 1.4}px`;
  }

  function setPhase(phase) {
    if (phase === shown) return;
    shown = phase;
    hero.dataset.phase = String(phase);
    rite.dataset.phase = String(phase);
    [...rite.children].forEach((li, i) => { li.classList.toggle("on", i === phase); li.classList.remove("snap"); });
    const on = rite.children[phase];
    void on.offsetWidth; on.classList.add("snap");
  }

  /* Brightness 0..1 of a cell inside the figure: key light on a rounded body, rim light, robe folds, and the pointer's lantern. */
  function shade(u, v, d, t, L) {
    const e = 0.004;
    const gx = shape(u + e, v, t) - d, gy = shape(u, v + e, t) - d, gl = Math.hypot(gx, gy) || 1;
    const th = clamp(-d / 0.17, 0, 1), nz = Math.sqrt(1 - (1 - th) * (1 - th)), side = Math.sqrt(1 - nz * nz);
    const diffuse = Math.max(0, (gx / gl) * side * L[0] + (gy / gl) * side * L[1] + nz * L[2]);
    const fold = v > -0.15 ? 0.72 + 0.28 * Math.sin(u * 52 + Math.sin(v * 7 + t * 0.6) * 1.6) : 1;
    const rim = Math.exp(d / 0.016) * 0.55;                                 // the candle behind outlines both edges
    return clamp((0.1 + 0.75 * (0.4 * diffuse + 0.6 * diffuse * diffuse) * fold + rim) * (1 - 0.55 * smooth(0.12, 0.5, v)), 0, 1);
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const tx = pointer.on ? (pointer.x - cx) / fh * 1.8 : -0.25, ty = pointer.on ? (pointer.y - cy) / fh * 1.8 : -0.4;
    pointer.lx += (tx - pointer.lx) * 0.06; pointer.ly += (ty - pointer.ly) * 0.06;
    const lz = 0.8, ln = Math.hypot(pointer.lx, pointer.ly, lz), L = [pointer.lx / ln, pointer.ly / ln, lz / ln];
    const shake = t > T_LOCK && t < T_LOCK + 0.45 ? (1 - (t - T_LOCK) / 0.45) * 3.5 : 0;
    const ox = cx - pointer.lx * 10 + (shake ? (Math.random() - 0.5) * shake : 0);
    const oy = cy - pointer.ly * 6 - lift * fh * 0.18 + (shake ? (Math.random() - 0.5) * shake : 0);
    const pulse = (t - T_POSSESS) / T_PULSE;      // 0..1, the front travels bottom to top
    const wash = (t - T_EXORCISE) / T_WASH;       // 0..1, the front travels top to bottom
    setPhase(t < T_LOCK - 0.2 ? 0 : t < T_EXORCISE + 0.1 ? 1 : 2);
    bloom.style.transform = `translate3d(${(ox + pointer.lx * 26 - fh * 0.65).toFixed(1)}px, ${(oy - fh * 0.12 + pointer.ly * 18 - fh * 0.7).toFixed(1)}px, 0)`;
    bloom.style.opacity = (1 - lift * 0.85).toFixed(3);
    const size = sprite / dpr;
    const draws = [];
    for (const c of cells) {
      const d = shape(c.u, c.v, t);
      if (d > 0.05) continue;
      const hole = cavity(c.u, c.v), inside = d < 0;
      let b, g, color, tone = 0, dx = 0, dy = 0, glow = false, isEye = false;
      if (inside && hole < 0) {                           // the dark under the hood: only the eyes
        if (eye(c.u, c.v) > 0.004) continue;
        b = 1; g = ORB; isEye = true; color = t < T_LOCK - 0.2 ? CANDLE : t < T_EXORCISE + 0.1 ? HAUNT : CALM; glow = true;
      } else if (inside) {
        b = Math.max(shade(c.u, c.v, d, t, L), Math.exp(-hole / 0.014) * 0.95);
        g = Math.min(LEVELS - 1, Math.floor(b * LEVELS));
        color = hole < 0.02 || Math.exp(d / 0.016) > 0.6 ? CANDLE : b > 0.86 ? WHITE : BONE;
      } else {
        if (c.h > 0.5 * (1 - d / 0.05)) continue;        // a sparse haze around the edge
        b = 0.3 * (1 - d / 0.05); g = DOT; color = CANDLE;
      }
      if (pointer.on) {                                    // the lantern: nearby glyphs brighten and shy away
        const px = ox + c.x - pointer.x, py = oy + c.y - pointer.y, dist = Math.hypot(px, py);
        if (dist < REACH) { const k = (1 - dist / REACH) ** 2; dx += (px / (dist || 1)) * k * 20; dy += (py / (dist || 1)) * k * 20; b = Math.min(1, b + k * 0.45); }
      }
      const row = c.v + 0.5;
      if (t < 0.7) {                                        // the ghost gathers out of scattered output
        const k = smooth(0, 1, (t - c.h * 0.25) / 0.45);
        dx += (1 - k) * (c.h2 - 0.5) * fh * 0.5; dy += (1 - k) * (c.h - 0.5) * fh * 0.3; b *= k;
      }
      if (t < T_POSSESS) {
        if (t >= c.next) { c.next = t + 0.08 + c.h * 0.4 + Math.random() * 0.3; c.jit = Math.floor(Math.random() * 3) - 1; c.fail = Math.random() < 1 / 30; }
        if (!isEye) g = clamp(g + c.jit, 0, LEVELS - 1);
        if (c.fail && !isEye && b > 0.2) { g = CROSS; color = HAUNT; b = Math.max(b, 0.95); tone = 1; glow = true; }
      } else if (t < T_EXORCISE) {
        if (row >= 1 - pulse && !isEye) { g = CROSS; color = b > 0.5 || c.h > 0.2 ? HAUNT : EMBER; tone = 1; b = Math.min(1, b + 0.12); }
        else {
          if (t >= c.next) { c.next = t + 0.05 + c.h * 0.15; c.jit = Math.floor(Math.random() * 3) - 1; }
          if (!isEye) g = clamp(g + c.jit, 0, LEVELS - 1);
        }
        if (pulse > 0 && pulse < 1 && Math.abs(row - (1 - pulse)) < 0.04) { g = CROSS; color = WHITE; b = 1; tone = 1; glow = true; }
      } else if (row <= wash) {
        if (!isEye) { g = b < 0.32 ? DOT : CHECK; color = color === CANDLE ? CANDLE : CALM; }
        tone = color === CANDLE ? 0 : 2;
        const age = t - T_DONE - c.h * 1.4;
        if (age > 0 && c.h < 0.16 && !isEye) {         // the ghost lets go: some ticks rise, loop, and fade
          const life = 4 + c.h * 14, p = (age % life) / life;
          dy -= p * fh * (0.2 + c.h * 1.6);
          dx += Math.sin(age * 1.3 + c.h * 40) * 7;
          b *= Math.sin(p * Math.PI);
        } else if (age > 0) b *= 0.93 + 0.07 * Math.sin(t * 1.4 + c.h * 30);
      } else if (Math.abs(row - wash) < 0.04) { g = CHECK; color = SPECTRAL; b = 1; tone = 2; glow = true; }
      else if (!isEye) { g = CROSS; color = HAUNT; tone = 1; }
      if (lift > 0) { dy -= lift * fh * (0.2 + c.h2 * 0.9); b *= 1 - lift * (0.4 + c.h2 * 0.6); }
      const alpha = Math.min(1, 0.1 + b * 0.95);
      if (alpha > 0.12) draws.push(c, g, color * 2 + (glow || b > 0.72 ? 1 : 0), tone, alpha, dx, dy);
    }
    acc.fill(0);
    for (let i = 0; i < draws.length; i += 7 * 2) {      // glyph bloom: splat every second bright glyph onto a coarse grid, blur by the kernel
      const c = draws[i], a = draws[i + 4];
      if (a < 0.5) continue;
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
    gctx.putImageData(pixels, 0, 0);
    ctx.drawImage(glowMap, -3 * GRID, -3 * GRID, gw * GRID, gh * GRID);
    drawMotes(t, 0.4);
    for (let i = 0; i < draws.length; i += 7) {
      ctx.globalAlpha = draws[i + 4];
      const c = draws[i];
      ctx.drawImage(atlas, draws[i + 1] * sprite, draws[i + 2] * sprite, sprite, sprite, ox + c.x + draws[i + 5] - size / 2, oy + c.y + draws[i + 6] - size / 2, size, size);
    }
    drawMotes(t, 2.2);
    ctx.globalAlpha = 1;
  }

  /* Dust in the candlelight, at two depths: fine motes behind the ghost, a few large soft ones in front. */
  function drawMotes(t, depth) {
    for (const m of motes) {
      if (m.z !== depth) continue;
      const y = cy + fh * 0.6 - ((m.v + t * m.s) % 1) * fh * 1.3 - pointer.ly * 8 * m.z;
      const x = cx + m.u * fh * 1.1 + Math.sin(t * 0.3 + m.p) * 16 - pointer.lx * 12 * m.z;
      const fade = Math.sin(((m.v + t * m.s) % 1) * Math.PI);
      ctx.globalAlpha = fade * (depth > 1 ? 0.12 : 0.5) * (1 - lift);
      ctx.drawImage(dust, x - m.r * 2, y - m.r * 2, m.r * 4, m.r * 4);
    }
  }

  const ready = () => document.documentElement.classList.contains("ready");
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden || frozen) return;
    if (!ready()) t0 = now;                       // the clock starts when the page is shown
    lift = clamp(window.scrollY / (H * 0.9), 0, 1);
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
  if (!still) {
    hero.addEventListener("pointermove", (e) => { const r = canvas.getBoundingClientRect(); pointer.on = true; pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; }, { passive: true });
    hero.addEventListener("pointerleave", () => { pointer.on = false; });
  }
  hero.querySelector("[data-ghost-replay]")?.addEventListener("click", () => { frozen = false; t0 = performance.now(); shown = -1; if (still) draw(STILL_T); else start(); });
  if (document.fonts) document.fonts.ready.then(() => { layout(); if (still || frozen) draw(still ? STILL_T : 0); });
})();
