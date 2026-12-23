// Homepage banner slides and the scroll arrows on each product row.
document.addEventListener("DOMContentLoaded", () => {
  const rtl = () => document.documentElement.dir === "rtl";

  const hero = document.querySelector("[data-carousel]");
  if (hero) {
    const slides = [...hero.querySelectorAll("[data-slide]")];
    const dots = [...hero.querySelectorAll("[data-dot]")];
    const pause = hero.querySelector("[data-pause]");
    let current = 0, timer = 0, startX = null, startY = 0;
    let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let busy = false; // a pointer or keyboard focus is on the banner

    const schedule = () => {
      clearInterval(timer);
      if (!paused && !busy && !document.hidden) timer = setInterval(() => show(current + 1), 6500);
    };
    function show(index) {
      current = (index + slides.length) % slides.length;
      slides.forEach((slide, at) => {
        slide.hidden = at !== current;
        const image = slide.querySelector("img[data-src]");
        if (at === current && image) { image.src = image.dataset.src; image.removeAttribute("data-src"); }
      });
      dots.forEach((dot, at) => dot.setAttribute("aria-pressed", String(at === current)));
    }
    const choose = (index) => { show(index); schedule(); };

    hero.querySelector(".hero-controls").hidden = false;
    dots.forEach((dot, index) => dot.addEventListener("click", () => choose(index)));
    const label = () => { pause.textContent = paused ? "Play slides" : "Pause slides"; };
    pause.addEventListener("click", () => { paused = !paused; label(); schedule(); });
    hero.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") { busy = true; schedule(); } });
    hero.addEventListener("pointerleave", () => { busy = false; schedule(); });
    hero.addEventListener("focusin", (event) => { busy = event.target.matches(":focus-visible"); schedule(); });
    hero.addEventListener("focusout", () => { busy = false; schedule(); });
    document.addEventListener("visibilitychange", schedule);
    hero.addEventListener("touchstart", (event) => { startX = event.touches[0].clientX; startY = event.touches[0].clientY; }, { passive: true });
    hero.addEventListener("touchend", (event) => {
      if (startX === null) return;
      const x = event.changedTouches[0].clientX - startX, y = event.changedTouches[0].clientY - startY;
      startX = null;
      if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y)) choose(current + ((x < 0) !== rtl() ? 1 : -1));
    });
    label();
    schedule();
  }

  document.querySelectorAll("[data-rail]").forEach((rail) => {
    const track = rail.querySelector("[data-rail-track]");
    const [back, next] = rail.querySelectorAll("[data-rail-step]");
    const update = () => {
      const space = track.scrollWidth - track.clientWidth;
      const at = Math.abs(track.scrollLeft);
      back.hidden = next.hidden = space < 8;
      back.disabled = at < 8;
      next.disabled = at > space - 8;
    };
    [back, next].forEach((button) => button.addEventListener("click", () => {
      track.scrollBy({ left: Number(button.dataset.railStep) * (rtl() ? -1 : 1) * track.clientWidth * .9, behavior: "smooth" });
    }));
    track.addEventListener("scroll", update, { passive: true });
    new ResizeObserver(update).observe(track);
  });
});
