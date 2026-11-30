function t(text) {
  return window.catalogStrings?.[text] ?? text;
}

const assetBase = document.documentElement.lang === 'en' ? '/assets/' : 'assets/';

// The Romanian URL is the default entry. A direct /en/ link always opens in English.
(() => {
  const key = 'adventist.pro.language';
  const scrollKey = 'adventist.pro.languageScroll';
  const english = document.documentElement.lang === 'en';

  // Project cards exist after the deferred catalog scripts have rendered.
  document.addEventListener('DOMContentLoaded', () => {
    try {
      const saved = sessionStorage.getItem(scrollKey);
      if (!saved) return;
      sessionStorage.removeItem(scrollKey);
      const { href, y } = JSON.parse(saved);
      if (href === location.href && Number.isFinite(y)) window.scrollTo(0, y);
    } catch { /* Navigation also works with storage disabled. */ }
  });

  function applyPreference() {
    if (english || !location.protocol.startsWith('http')) return;
    try {
      if (localStorage.getItem(key) === 'en') {
        location.replace('/en' + location.pathname + location.search + location.hash);
      }
    } catch { /* The language links also work without browser storage. */ }
  }

  applyPreference();
  window.addEventListener('pageshow', event => {
    if (event.persisted) applyPreference();
  });
  document.addEventListener('click', event => {
    const choice = event.target.closest('[data-language]');
    if (!choice || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try { localStorage.setItem(key, choice.dataset.language); } catch { /* Use the URL. */ }
    if (choice.dataset.language !== document.documentElement.lang) {
      const url = new URL(choice.href);
      url.search = location.search;
      // An old #catalog fragment can remain after the visitor scrolls up.
      // Carry the actual viewport to the translated page instead.
      try {
        if (window.scrollY > 0) {
          sessionStorage.setItem(scrollKey, JSON.stringify({ href: url.href, y: window.scrollY }));
        } else {
          sessionStorage.removeItem(scrollKey);
        }
      } catch { /* The link still opens at the header. */ }
      location.assign(url);
    }
  });
})();
