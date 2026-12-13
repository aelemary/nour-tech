document.addEventListener("DOMContentLoaded", () => {
  const hero = document.querySelector(".nt-carousel");
  const slides = Array.from(document.querySelectorAll("[data-hero-slide]"));
  const dots = Array.from(document.querySelectorAll("[data-hero-dot]"));
  const previous = document.querySelector("[data-hero-prev]");
  const next = document.querySelector("[data-hero-next]");
  const pause = document.querySelector("[data-hero-pause]");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!hero || slides.length < 2) return;

  let activeIndex = 0;
  let timer = null;
  let gestureStart = null;
  let paused = reducedMotion.matches;
  let hovered = false;
  let focused = false;

  const showSlide = (index) => {
    activeIndex = (index + slides.length) % slides.length;
    slides.forEach((slide, slideIndex) => {
      const active = slideIndex === activeIndex;
      const image = slide.querySelector("img[data-src]");
      if (active && image) {
        image.src = image.dataset.src;
        delete image.dataset.src;
      }
      slide.hidden = !active;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", String(!active));
    });
    dots.forEach((dot, dotIndex) => {
      const active = dotIndex === activeIndex;
      dot.classList.toggle("is-active", active);
      dot.setAttribute("aria-pressed", String(active));
    });
  };

  const startTimer = () => {
    window.clearInterval(timer);
    if (paused || hovered || focused || document.hidden) return;
    timer = window.setInterval(() => showSlide(activeIndex + 1), 6500);
  };

  const chooseSlide = (index) => {
    showSlide(index);
    startTimer();
  };

  previous?.addEventListener("click", () => chooseSlide(activeIndex - 1));
  next?.addEventListener("click", () => chooseSlide(activeIndex + 1));
  dots.forEach((dot) => dot.addEventListener("click", () => chooseSlide(Number(dot.dataset.heroDot))));
  const updatePause = () => {
    if (pause) {
      pause.textContent = paused ? "Play slides" : "Pause slides";
      pause.setAttribute("aria-pressed", String(paused));
    }
    startTimer();
  };
  pause?.addEventListener("click", () => { paused = !paused; updatePause(); });
  reducedMotion.addEventListener("change", () => { paused = reducedMotion.matches; updatePause(); });
  document.addEventListener("visibilitychange", startTimer);
  hero.addEventListener("mouseenter", () => { hovered = true; startTimer(); });
  hero.addEventListener("mouseleave", () => { hovered = false; startTimer(); });
  hero.addEventListener("focusin", () => { focused = true; startTimer(); });
  hero.addEventListener("focusout", (event) => {
    focused = hero.contains(event.relatedTarget);
    startTimer();
  });

  hero.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest("a, button, input, select, textarea")) return;
    gestureStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    hero.classList.add("is-dragging");
    window.clearInterval(timer);
    hero.setPointerCapture?.(event.pointerId);
  });

  hero.addEventListener("pointerup", (event) => {
    if (!gestureStart || gestureStart.id !== event.pointerId) return;
    const distanceX = event.clientX - gestureStart.x;
    const distanceY = event.clientY - gestureStart.y;
    const wasHorizontalSwipe = Math.abs(distanceX) >= 48 && Math.abs(distanceX) > Math.abs(distanceY);
    gestureStart = null;
    hero.classList.remove("is-dragging");
    if (wasHorizontalSwipe) {
      chooseSlide((distanceX < 0) !== (document.documentElement.dir === "rtl") ? activeIndex + 1 : activeIndex - 1);
    } else {
      startTimer();
    }
  });

  hero.addEventListener("pointercancel", () => {
    gestureStart = null;
    hero.classList.remove("is-dragging");
    startTimer();
  });

  updatePause();
});
