// lang.js shows the landing page in the language of the reader: English or Spanish.
// build.mjs writes the copy of both languages in front of this script, as self.HB_COPY.
// The page holds the English texts. Each text carries its key in data-i18n, and each translated attribute in data-i18n-<attribute>.
// The first language comes from the stored choice of the reader. With no choice, it comes from the browser languages, and English is the last resort.
// A press on a language button shows that language, stores the choice and sets the lang attribute of the page.
(() => {
  'use strict';
  const COPY = self.HB_COPY;
  const LANGS = Object.keys(COPY);
  const KEY = 'hb-lang';
  const ATTRS = ['alt', 'aria-label', 'content'];

  // The storage can be off, for example in a private window. Then the choice lasts until the reload.
  function stored() {
    try { return localStorage.getItem(KEY); } catch { return null; }
  }
  function store(lang) {
    try { localStorage.setItem(KEY, lang); } catch { /* The choice is not kept. */ }
  }

  // fromBrowser gives the first browser language that the page has, or the base language.
  function fromBrowser() {
    const tags = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    for (const tag of tags) {
      const lang = String(tag || '').toLowerCase().split('-')[0];
      if (LANGS.includes(lang)) return lang;
    }
    return LANGS[0];
  }

  // show writes the texts of one language into the page.
  function show(lang) {
    const texts = COPY[lang];
    document.documentElement.lang = lang;
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = texts[el.getAttribute('data-i18n')];
    for (const attr of ATTRS) {
      for (const el of document.querySelectorAll('[data-i18n-' + attr + ']')) el.setAttribute(attr, texts[el.getAttribute('data-i18n-' + attr)]);
    }
    for (const b of document.querySelectorAll('[data-hb-lang]')) b.setAttribute('aria-pressed', String(b.getAttribute('data-hb-lang') === lang));
  }

  const first = stored();
  show(LANGS.includes(first) ? first : fromBrowser());

  for (const b of document.querySelectorAll('[data-hb-lang]')) {
    b.addEventListener('click', () => {
      const lang = b.getAttribute('data-hb-lang');
      if (!LANGS.includes(lang)) return;
      store(lang);
      show(lang);
      // The texts change length, so the engine measures the acts again.
      const engine = self.ScrollCraft;
      if (engine) engine.instances.forEach((i) => i.layout());
    });
  }
})();
