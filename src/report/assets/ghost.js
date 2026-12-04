/* Hero: a ghost made of test output. The silhouette is a signed-distance shape computed here, sampled on a glyph grid.
   Haunted (1 in 30 glyphs fail) -> possessed (a pulse locks every glyph to a red cross) -> exorcised (green ticks rise away). */
(() => {
  const canvas = document.getElementById("ghost");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const counter = document.getElementById("counter");
  const counts = JSON.parse(canvas.dataset.counts);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const GLYPHS = ["✓", "✗", "·", "=", "≠", "0", "1", "░", "▒", "⟳", "●"];
  const POOL = [0, 2, 2, 3, 4, 5, 6, 6, 7, 9, 10];
  const COLORS = ["#c9c7bd", "#ffb547", "#ff4d5e", "#9cf2b4", "#8fe7ff", "#6d6b64"];
  const [BONE, CANDLE, HAUNT, CALM, SPECTRAL, DIM] = [0, 1, 2, 3, 4, 5];
  const T_POSSESS = 1.7, T_PULSE = 0.9, T_EXORCISE = 3.9, T_WASH = 1.0, T_DRIFT = T_EXORCISE + T_WASH;
  const STILL_T = T_DRIFT + 3.2;

  let W = 0, H = 0, dpr = 1, cs = 12, cx = 0, cy = 0, fh = 0;
  let cells = [], atlas = null, sprite = 0;
  let t0 = performance.now(), visible = true, raf = 0, shown = -1;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  window.__ghost = { frames: 0 };

  const hash = (i) => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const ellipse = (x, y, rx, ry) => (Math.hypot(x / rx, y / ry) - 1) * Math.min(rx, ry);

  /* signed distance to the ghost in figure units (1 = figure height, y down). Negative is inside. */
  function sdf(x, y, t) {
    x -= Math.sin(t * 0.6 + y * 3) * 0.018 * (y + 0.35);
    const head = ellipse(x, y + 0.25, 0.13, 0.18);
    const k = Math.min(Math.max((y + 0.2) / 0.62, 0), 1);
    const half = 0.13 + 0.22 * Math.pow(k, 1.6);
    const hem = 0.4 + 0.035 * Math.sin(x * 20 + t * 2) + 0.02 * Math.sin(x * 9 - t * 1.3);
    const body = Math.max(Math.abs(x) - half, y - hem);
    let d = smin(head, body, 0.09);
    const eyes = Math.min(ellipse(Math.abs(x) - 0.052, y + 0.27, 0.03, 0.05), ellipse(x, y + 0.16, 0.026, 0.04));
    return Math.max(d, -eyes);
  }

  function layout() {
    const rect = canvas.getBoundingClientRect();
    W = rect.width; H = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const narrow = W < 1000;
    fh = narrow ? Math.min(H * 0.44, W * 1.0) : H * 0.66;
    cx = narrow ? W / 2 : W * 0.6;
    cy = narrow ? H * 0.36 : H * 0.6;
    const budget = W < 700 ? 1300 : 2300;
    cs = Math.min(17, Math.max(8, Math.sqrt((fh * fh * 0.34) / budget)));
    sprite = Math.ceil(cs * 1.6 * dpr);
    atlas = document.createElement("canvas");
    atlas.width = sprite * GLYPHS.length; atlas.height = sprite * COLORS.length;
    const a = atlas.getContext("2d");
    a.font = `${Math.round(cs * 1.05 * dpr)}px "Geist Mono","Segoe UI Symbol","Apple Symbols","DejaVu Sans Mono",monospace`;
    a.textAlign = "center"; a.textBaseline = "middle";
    COLORS.forEach((color, r) => GLYPHS.forEach((g, c) => { a.fillStyle = color; a.fillText(g, c * sprite + sprite / 2, r * sprite + sprite / 2); }));
    const cols = Math.ceil((fh * 0.9) / cs), rows = Math.ceil((fh * 1.05) / cs);
    cells = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const id = j * cols + i;
      cells.push({ u: (i - cols / 2) * cs / fh, v: (j - rows * 0.5) * cs / fh + 0.02, h: hash(id), g: POOL[id % POOL.length], fail: false, next: hash(id + 7) * 0.4 });
    }
  }

  function setCounter(phase) {
    if (phase === shown || !counter) return;
    shown = phase;
    counter.dataset.phase = String(phase);
    counter.querySelector("b").textContent = counts[phase];
    counter.querySelector("span").textContent = ["haunted", "possessed", "exorcised"][phase];
    counter.classList.remove("snap"); void counter.offsetWidth; counter.classList.add("snap");
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    pointer.sx += (pointer.x - pointer.sx) * 0.05; pointer.sy += (pointer.y - pointer.sy) * 0.05;
    const ox = cx + pointer.sx * 14, oy = cy + pointer.sy * 10;
    const pulse = (t - T_POSSESS) / T_PULSE;      // 0..1, front travels bottom to top
    const wash = (t - T_EXORCISE) / T_WASH;       // 0..1, front travels top to bottom
    const phase = t < T_POSSESS + T_PULSE * 0.55 ? 0 : t < T_EXORCISE + 0.25 ? 1 : 2;
    setCounter(phase);
    const drawSize = sprite / dpr;
    for (const c of cells) {
      const d = sdf(c.u, c.v, t);
      if (d > 0.16) continue;
      const inside = d < 0;
      const edge = d > -0.022;
      let g = c.g, color = c.h < 0.12 ? CANDLE : BONE, alpha = inside ? 0.9 : Math.max(0, 0.34 - d * 2.6);
      let dx = 0, dy = 0;
      if (!inside && c.h > 0.34 - d * 1.2) continue;          // the halo is a sparse scatter
      if (t < T_POSSESS) {
        if (t >= c.next) { c.next = t + 0.09 + c.h * 0.42 + Math.random() * 0.3; c.g = POOL[Math.floor(Math.random() * POOL.length)]; c.fail = Math.random() < 1 / 30; }
        g = c.g;
        if (c.fail) { g = 1; color = HAUNT; alpha = 1; }
      }
      const locked = t >= T_POSSESS && (c.v + 0.5 >= 1 - pulse || pulse >= 1);
      if (t >= T_POSSESS && t < T_EXORCISE) {
        if (locked) { g = 1; color = HAUNT; alpha = inside ? 0.95 : alpha; }
        else { if (t >= c.next) { c.next = t + 0.06 + c.h * 0.2; c.g = POOL[Math.floor(Math.random() * POOL.length)]; } g = c.g; }
        if (Math.abs((c.v + 0.5) - (1 - pulse)) < 0.05) { color = CANDLE; alpha = 1; }
        if (locked && pulse > 1 && pulse < 1.6) { dx = (c.h - 0.5) * 1.6; dy = (hash(c.h * 1000) - 0.5) * 1.6; }
      } else if (t >= T_EXORCISE) {
        const washed = (c.v + 0.5) <= wash || wash >= 1;
        if (washed) {
          g = c.h < 0.82 ? 0 : 2; color = c.h < 0.2 ? CANDLE : CALM;
          const age = t - T_DRIFT - c.h * 1.6;
          if (age > 0 && c.h < 0.4) {                    // a third of the glyphs rise away, then keep rising in a loop
            const life = 5 + c.h * 9, p = (age % life) / life;
            dy = -p * fh * (0.25 + c.h);
            dx = Math.sin(age * 1.3 + c.h * 40) * 6;
            alpha *= Math.sin(p * Math.PI) * 0.95;
          } else if (age > 0) {
            alpha *= 0.3 + 0.1 * Math.sin(t * 1.2 + c.h * 30);   // what is left is a calm, dim figure
          }
        } else if (Math.abs((c.v + 0.5) - wash) < 0.05) { color = SPECTRAL; g = 0; alpha = 1; }
        else { g = 1; color = HAUNT; }
      }
      if (edge && inside && color === BONE) color = CANDLE;
      if (alpha <= 0.02) continue;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(atlas, g * sprite, color * sprite, sprite, sprite, Math.round(ox + c.u * fh + dx - drawSize / 2), Math.round(oy + c.v * fh + dy - drawSize / 2), drawSize, drawSize);
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    draw((now - t0) / 1000);
    window.__ghost.frames++;
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && !still) raf = requestAnimationFrame(frame); };

  layout();
  if (still) { draw(STILL_T); } else { start(); }
  let resizing = 0;
  addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(() => { layout(); if (still) draw(STILL_T); }, 120); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(canvas);
  document.addEventListener("visibilitychange", start);
  if (!still) addEventListener("pointermove", (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  document.querySelector("[data-ghost-replay]")?.addEventListener("click", () => { t0 = performance.now(); shown = -1; if (still) draw(STILL_T); });
  if (document.fonts) document.fonts.ready.then(() => { layout(); if (still) draw(STILL_T); });
})();
