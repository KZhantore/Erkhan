(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const header = document.querySelector(".header");
  const bar = document.createElement("div");
  bar.className = "scroll-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.append(bar);
  const hero = document.querySelector(".hero-content");
  let ticking = false;
  const update = () => {
    const y = window.scrollY, max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    header?.classList.toggle("is-scrolled", y > 24);
    if (hero && !reduce && y < innerHeight) hero.style.transform = `translateY(${y * 0.12}px)`;
    ticking = false;
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();

  if (reduce || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  const groups = new Map();
  document.querySelectorAll(".tour-card, main section h2, [data-reveal], .about-stats li, .feature, .step-grid > *, .faq-list details, .gallery-grid figure, .attr-info article, .tier-box, .rent-list li, .about h2, .about-text").forEach((el) => {
    const i = groups.get(el.parentElement) || 0;
    groups.set(el.parentElement, i + 1);
    el.style.setProperty("--i", Math.min(i, 6));
    el.classList.add("reveal");
    io.observe(el);
  });

  // Цифры в блоке «О компании» считаются от нуля, когда блок попадает на экран.
  const counters = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    counters.unobserve(e.target);
    const el = e.target, m = el.textContent.match(/^(\d+)(.*)$/);
    if (!m) return;
    const end = +m[1], tail = m[2], start = performance.now(), dur = 1400;
    const step = (now) => {
      const p = Math.min((now - start) / dur, 1);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))) + tail;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: 0.6 });
  document.querySelectorAll(".about-stats strong").forEach((el) => counters.observe(el));
})();
