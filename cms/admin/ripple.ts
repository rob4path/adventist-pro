// Poziția undei urmărește atingerea. Tastatura pornește unda din centru.
function ripple(e: PointerEvent | KeyboardEvent) {
  if (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !(e.target instanceof Element)
  )
    return;
  const target = e.target.closest<HTMLElement>(
    "button:not(:disabled),a.inline-flex,a.nav-link,.upload",
  );
  if (!target || target.classList.contains("handle")) return;
  const rect = target.getBoundingClientRect();
  const x = "clientX" in e ? e.clientX - rect.left : rect.width / 2;
  const y = "clientY" in e ? e.clientY - rect.top : rect.height / 2;
  const radius = Math.hypot(
    Math.max(x, rect.width - x),
    Math.max(y, rect.height - y),
  );
  const wave = document.createElement("span");
  wave.className = "wave";
  wave.setAttribute("aria-hidden", "true");
  target.appendChild(wave);
  const anim = wave.animate(
    [
      { opacity: 0.18, clipPath: "circle(0px at " + x + "px " + y + "px)" },
      {
        opacity: 0,
        clipPath: "circle(" + radius + "px at " + x + "px " + y + "px)",
      },
    ],
    { duration: 420, easing: "ease-out" },
  );
  anim.onfinish = anim.oncancel = () => wave.remove();
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (e.button === 0) ripple(e);
  },
  true,
);
document.addEventListener(
  "keydown",
  (e) => {
    if (!e.repeat && ["Enter", " "].includes(e.key)) ripple(e);
  },
  true,
);
