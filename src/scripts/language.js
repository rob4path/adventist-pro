function t(text) {
  return window.catalogStrings?.[text] ?? text;
}

const assetBase = document.documentElement.lang === 'en' ? '/assets/' : 'assets/';

// The Romanian URL is the default entry. A direct /en/ link always opens in English.
(() => {
  const key = 'adventist.pro.language';
  const english = document.documentElement.lang === 'en';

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
      url.hash = location.hash;
      location.assign(url);
    }
  });
})();
