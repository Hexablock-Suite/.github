// page.js starts the scrollcraft engine and runs the walk of the four worlds, the signature move of the landing page.
// The walk act holds one board still. The scroll walks a path past the four worlds.
// The sky takes the wash of the world in view, the stone of that world lifts, and the walked part of the path fills.
// The stones are buttons: a press scrolls the page to that world.
(() => {
  'use strict';
  ScrollCraft.mount(document.body);

  // The bar takes its panel band once the page scrolls, so no text runs under the pills.
  const bar = document.querySelector('.hb-bar');
  if (bar) {
    const band = () => bar.classList.toggle('is-solid', scrollY > 8);
    addEventListener('scroll', band, { passive: true });
    band();
  }

  const act = document.getElementById('games');
  if (!act) return;
  const washes = [...act.querySelectorAll('[data-hb-wash]')];
  const stops = [...act.querySelectorAll('[data-hb-stop]')];
  const trail = act.querySelector('[data-hb-trail]');
  const n = stops.length;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  // The trail has a path length of 1 and one dash as long as the path. The offset hides the part still to walk.
  if (trail) trail.style.strokeDasharray = '1 1';

  let lastP = -1;
  let here = -1;
  // paint reads the progress that the engine writes on the act, and paints the walk from it.
  function paint() {
    const p = parseFloat(act.style.getPropertyValue('--sc-p')) || 0;
    if (p === lastP) return;
    lastP = p;
    const x = p * n;
    // Each wash is full inside its world. Two washes cross in a short band at each border.
    washes.forEach((w, i) => {
      let d = Math.abs(x - (i + 0.5));
      if ((i === 0 && x < 0.5) || (i === n - 1 && x > n - 0.5)) d = 0;
      w.style.opacity = clamp01((0.56 - d) / 0.12).toFixed(3);
    });
    if (trail) trail.style.strokeDashoffset = (1 - clamp01(p)).toFixed(4);
    const k = Math.min(n - 1, Math.floor(x));
    if (k !== here) {
      here = k;
      stops.forEach((s, i) => {
        if (i === k) s.setAttribute('aria-current', 'step');
        else s.removeAttribute('aria-current');
        s.classList.toggle('is-past', i < k);
      });
    }
  }

  // The loop runs only while the act is near the viewport.
  let live = false;
  function loop() {
    paint();
    if (live) requestAnimationFrame(loop);
  }
  new IntersectionObserver((entries) => {
    const on = entries.some((e) => e.isIntersecting);
    if (on && !live) { live = true; requestAnimationFrame(loop); }
    live = on;
  }, { rootMargin: '25% 0px' }).observe(act);
  paint();

  // A press on a stone scrolls to the middle of its world.
  stops.forEach((s, i) => s.addEventListener('click', () => {
    const top = act.getBoundingClientRect().top + scrollY;
    const travel = act.offsetHeight - innerHeight;
    scrollTo({ top: top + travel * ((i + 0.5) / n), behavior: reduce ? 'auto' : 'smooth' });
  }));
})();
