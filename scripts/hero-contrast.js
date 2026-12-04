// Evaluated inside the page by screens.ts (plain JS, no imports). Pixel-accurate contrast for hero and nav text:
// contrast.js only sees DOM background colours, so it cannot judge text drawn over the ghost <canvas> or the
// CSS bloom (.hero::before). This evaluates to an object with three steps that screens.ts calls in order:
//   collect()   read each candidate's text colour while text is still visible, keep the elements on window
//   hide(true)  make all hero/nav text transparent so a screenshot shows only what is behind the text
//   check(png)  sample that screenshot (base64 PNG, viewport, deviceScaleFactor 1) inside each text box
// The background is the worst-case percentile of pixel luminance in the box: the 90th percentile for text
// lighter than the box's median, the 10th for darker text. Returns failures only, as readable strings.
({
  collect() {
    const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
    const items = [];
    for (const el of document.querySelectorAll(".nav, .nav *, .hero, .hero *")) {
      const texts = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
      if (!texts.length || el.closest("[aria-hidden='true'], canvas")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (cs.webkitTextFillColor === "rgba(0, 0, 0, 0)" || cs.color === "rgba(0, 0, 0, 0)") continue;
      if (!el.getClientRects().length) continue;
      const [r, g, b, a = 1] = parse(cs.color);
      // Ancestor opacity fades the text too, so fold it into the alpha. Fully transparent text (an unrevealed
      // scroll reveal, say) is invisible rather than low-contrast, so it is skipped.
      let opacity = 1;
      for (let p = el; p; p = p.parentElement) opacity *= Number(getComputedStyle(p).opacity);
      if (a * opacity === 0) continue;
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const cls = (el.getAttribute("class") || "").trim().split(/\s+/).filter(Boolean).join(".");
      const label = `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} "${texts.map((n) => n.textContent).join(" ").trim().replace(/\s+/g, " ").slice(0, 20)}"`;
      items.push({ el, texts, label, color: [r, g, b, a * opacity], large });
    }
    window.__hcItems = items;
    return items.length;
  },

  hide(on) {
    document.getElementById("hc-hide")?.remove();
    if (!on) return;
    const style = document.createElement("style");
    style.id = "hc-hide";
    style.textContent = ".hero, .hero *, .nav, .nav * { color: transparent !important; -webkit-text-fill-color: transparent !important;"
      + " text-shadow: none !important; caret-color: transparent !important; text-decoration-color: transparent !important }";
    document.head.appendChild(style);
  },

  async check(png) {
    const channel = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    const LUT = Float64Array.from({ length: 256 }, (_, v) => channel(v));
    const lum = (r, g, b) => 0.2126 * LUT[Math.round(r)] + 0.7152 * LUT[Math.round(g)] + 0.0722 * LUT[Math.round(b)];
    // Each sampled pixel is packed into one sortable number: luminance (to 1e-6) in the high part, pixel index below.
    const SHIFT = 2 ** 23; // more pixels than any viewport screenshot holds
    const img = new Image();
    img.src = "data:image/png;base64," + png;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const W = canvas.width, H = canvas.height;
    const data = ctx.getImageData(0, 0, W, H).data;
    const bad = [];
    for (const { texts, label, color, large } of window.__hcItems || []) {
      const keys = [];
      for (const node of texts) {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          const x0 = Math.max(0, Math.floor(rect.left)), x1 = Math.min(W, Math.ceil(rect.right));
          const y0 = Math.max(0, Math.floor(rect.top)), y1 = Math.min(H, Math.ceil(rect.bottom));
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * W + x) * 4;
              keys.push(Math.round(lum(data[i], data[i + 1], data[i + 2]) * 1e6) * SHIFT + i / 4);
            }
          }
        }
      }
      if (!keys.length) continue; // off-screen at this scroll position
      const sorted = Float64Array.from(keys).sort();
      const median = Math.floor(sorted[sorted.length >> 1] / SHIFT) / 1e6;
      const [r, g, b, a] = color;
      const textIsLighter = lum(r, g, b) >= median;
      const at = (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * (textIsLighter ? 0.9 : 0.1)))] % SHIFT) * 4;
      const bg = [data[at], data[at + 1], data[at + 2]];
      const fg = a < 1 ? [0, 1, 2].map((k) => color[k] * a + bg[k] * (1 - a)) : [r, g, b];
      const lf = lum(fg[0], fg[1], fg[2]), lb = lum(bg[0], bg[1], bg[2]);
      const ratio = (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05);
      if (ratio < (large ? 3 : 4.5)) bad.push(`${label} ${ratio.toFixed(2)} (bg L=${lb.toFixed(2)})`);
    }
    return bad;
  },
})
