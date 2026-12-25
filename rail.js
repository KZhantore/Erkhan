// Стрелки каруселей: туры и галерея фото
document.querySelectorAll("[data-rail]").forEach((button) => {
  button.addEventListener("click", () => {
    const rail = document.getElementById(button.dataset.rail);
    const item = rail.querySelector(".tour-card:not([hidden]), figure");
    if (!item) return;
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
    rail.scrollBy({ left: Number(button.dataset.dir) * (item.offsetWidth + gap), behavior: "smooth" });
  });
});
