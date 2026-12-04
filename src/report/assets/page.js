(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* scroll reveals */
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("in");
      seen.unobserve(e.target);
    }
  }, { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
  $$(".rv, .seals, .bar, .term, .strip.flick").forEach((el) => seen.observe(el));

  /* the séance strip: haunted -> possessed -> exorcised */
  $$(".seance").forEach((box) => {
    let timers = [];
    const set = (p) => { box.dataset.phase = String(p); };
    const play = () => {
      timers.forEach(clearTimeout);
      set(0);
      timers = [setTimeout(() => set(1), 1700), setTimeout(() => set(2), 3900)];
    };
    if (still) { set(2); } else {
      new IntersectionObserver((entries, io) => {
        if (entries.some((e) => e.isIntersecting)) { play(); io.disconnect(); }
      }, { threshold: 0.5 }).observe(box);
    }
    box.querySelector("[data-replay]")?.addEventListener("click", play);
  });

  /* tooltip for cells: pointer hover, or arrow keys once a strip has focus */
  const tip = document.getElementById("tip");
  const showTip = (cell) => {
    tip.replaceChildren();
    const lines = cell.dataset.tip.split("|");
    lines.forEach((text, i) => {
      const row = document.createElement(i === 0 ? "b" : "div");
      row.textContent = text;
      if (i === 0) { const s = document.createElement("span"); s.className = cell.dataset.s === "fail" ? "f" : "p"; s.textContent = ` ${cell.dataset.s === "fail" ? "failed" : cell.dataset.s === "skip" ? "skipped" : "passed"}`; row.append(s); }
      tip.append(row);
    });
    const r = cell.getBoundingClientRect();
    const w = tip.offsetWidth;
    const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const y = r.top - tip.offsetHeight - 12 < 8 ? r.bottom + 12 : r.top - tip.offsetHeight - 12;
    tip.style.transform = `translate(${x}px, ${y}px)`;
    tip.classList.add("show");
  };
  const hideTip = () => tip.classList.remove("show");
  document.addEventListener("pointerover", (e) => { const c = e.target.closest?.(".c[data-tip]"); if (c) showTip(c); });
  document.addEventListener("pointerout", (e) => { if (e.target.closest?.(".c[data-tip]")) hideTip(); });
  $$(".strip[tabindex]").forEach((strip) => {
    const cells = $$(".c", strip);
    let at = -1;
    const move = (to) => {
      cells[at]?.classList.remove("on");
      at = Math.max(0, Math.min(cells.length - 1, to));
      cells[at].classList.add("on");
      showTip(cells[at]);
    };
    strip.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step !== undefined) { e.preventDefault(); move(at < 0 ? 0 : at + step); }
      else if (e.key === "Home") { e.preventDefault(); move(0); }
      else if (e.key === "End") { e.preventDefault(); move(cells.length - 1); }
      else if (e.key === "Escape") { cells[at]?.classList.remove("on"); at = -1; hideTip(); }
    });
    strip.addEventListener("blur", () => { cells[at]?.classList.remove("on"); at = -1; hideTip(); });
  });

  /* seed cards tilt at most 6 degrees */
  if (!still) {
    $$(".seed").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
        card.style.setProperty("--rx", `${-((e.clientY - r.top) / r.height - 0.5) * 12}deg`);
      });
      card.addEventListener("pointerleave", () => { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); });
    });
  }

  /* copy buttons */
  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* file:// or denied: fall back */ }
    const area = Object.assign(document.createElement("textarea"), { value: text });
    area.style.cssText = "position:fixed;opacity:0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  };
  $$("[data-copy]").forEach((btn) => btn.addEventListener("click", async () => {
    if (!(await copyText(btn.dataset.copy))) return;
    btn.classList.add("done");
    setTimeout(() => btn.classList.remove("done"), 1800);
  }));

  /* nav pill follows the chapter in view */
  const links = new Map($$(".pills a").map((a) => [a.getAttribute("href").slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      links.forEach((a) => a.removeAttribute("aria-current"));
      links.get(e.target.id)?.setAttribute("aria-current", "true");
    }
  }, { rootMargin: "-45% 0px -50% 0px" });
  links.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });
})();
