(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function ripple(control, event) {
    if (!control || reducedMotion.matches) return;
    // The title link's hit area stretches over its card.
    const surface = control.matches('.card-open') ? control.closest('.card') : control;
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const centered = event.type === 'click' && event.detail === 0;
    const x = centered ? 50 : (event.clientX - rect.left) / rect.width * 100;
    const y = centered ? 50 : (event.clientY - rect.top) / rect.height * 100;
    const layer = document.createElement('span');
    layer.className = 'tap-ripple';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.setProperty('--ripple-x', x + '%');
    layer.style.setProperty('--ripple-y', y + '%');
    layer.style.setProperty('--ripple-size', Math.min(240, Math.hypot(rect.width, rect.height) * 2) + 'px');

    if (getComputedStyle(surface).position === 'static') surface.classList.add('tap-ripple-host');
    surface.querySelector(':scope > .tap-ripple')?.remove();
    surface.append(layer);
    window.setTimeout(() => {
      if (layer.parentElement !== surface) return;
      layer.remove();
      surface.classList.remove('tap-ripple-host');
    }, 450);
  }

  function pointerFeedback(event) {
    if (event.button !== 0 || !event.isPrimary) return;
    // Touch scrolling cancels the pointer before pointerup.
    if ((event.pointerType === 'touch') !== (event.type === 'pointerup')) return;
    ripple(event.target.closest('button:enabled, a[href]'), event);
  }
  document.addEventListener('pointerdown', pointerFeedback, { passive: true });
  document.addEventListener('pointerup', pointerFeedback, { passive: true });
  document.addEventListener('click', event => {
    const control = event.target.closest('button:enabled, a[href]');
    if (control?.dataset.save && !control.isConnected) {
      // Saving synchronously replaces the card. Let the new button finish the feedback.
      ripple(document.querySelector('[data-save="' + CSS.escape(control.dataset.save) + '"]'), event);
    } else if (event.detail === 0) {
      ripple(control, event);
    }
  });
})();
