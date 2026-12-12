// The behavior of the docs pages: the drawer of the navigation on a phone, the section mark of the table of contents,
// and the mermaid drawings. With no script, a page still reads: the navigation shows above the text and each diagram shows its source.
(() => {
  const root = document.documentElement;
  const button = document.querySelector('.menu-button');
  const sidebar = document.getElementById('sidebar');
  const scrim = document.querySelector('.scrim');
  const main = document.getElementById('main');
  const narrow = window.matchMedia('(max-width: 899px)');

  // setDrawer opens or closes the drawer. An open drawer makes the page behind it inert and takes the focus.
  function setDrawer(open, focusBack = true) {
    if (!button || !sidebar) return;
    root.classList.toggle('drawer-open', open);
    button.setAttribute('aria-expanded', String(open));
    if (scrim) scrim.hidden = !open;
    if (main) main.inert = open;
    if (open) (sidebar.querySelector('[aria-current="page"]') || sidebar.querySelector('a, summary'))?.focus();
    else if (focusBack) button.focus();
  }
  button?.addEventListener('click', () => setDrawer(!root.classList.contains('drawer-open')));
  scrim?.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('drawer-open') && !document.querySelector('dialog[open]')) setDrawer(false);
  });
  sidebar?.addEventListener('click', (e) => {
    if (narrow.matches && e.target.closest('a')) setDrawer(false, false);
  });
  narrow.addEventListener('change', () => setDrawer(false, false));

  // The current page of the navigation comes into view in a long sidebar. The window does not scroll.
  const current = sidebar?.querySelector('[aria-current="page"]');
  if (current && !narrow.matches && current.offsetTop > sidebar.clientHeight * 0.6) {
    sidebar.scrollTop = current.offsetTop - sidebar.clientHeight / 3;
  }

  // The table of contents marks the section that is at the top of the window.
  const tocLinks = [...document.querySelectorAll('.toc a')];
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const byId = new Map(tocLinks.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
    const visible = new Set();
    const mark = () => {
      const first = [...byId.keys()].find((id) => visible.has(id));
      if (!first) return;
      tocLinks.forEach((a) => a.removeAttribute('aria-current'));
      byId.get(first).setAttribute('aria-current', 'location');
    };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) (e.isIntersecting ? visible.add(e.target.id) : visible.delete(e.target.id));
      mark();
    }, { rootMargin: '-60px 0px -70% 0px' });
    byId.forEach((_, id) => { const h = document.getElementById(id); if (h) io.observe(h); });
  }

  // Mermaid draws each diagram when it comes near the window, one at a time, with the theme of the tokens.
  // A diagram that does not draw keeps its source and gets a note.
  const blocks = [...document.querySelectorAll('pre.mermaid')];
  const themeNode = document.getElementById('diagram-theme');
  if (!blocks.length || !window.mermaid || !themeNode) return;
  const theme = JSON.parse(themeNode.textContent);
  window.mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    themeVariables: theme,
    fontFamily: theme.fontFamily,
    securityLevel: 'strict',
    flowchart: { useMaxWidth: true },
    sequence: { useMaxWidth: true },
  });
  // addZoom gives a diagram that is wider than its box a button that shows it at full size. The box then scrolls.
  function addZoom(box, holder) {
    const svg = holder.querySelector('svg');
    const natural = svg?.viewBox?.baseVal?.width;
    if (!natural || natural <= holder.clientWidth + 1) return;
    const tools = document.createElement('div');
    tools.className = 'diagram-tools';
    const zoom = document.createElement('button');
    zoom.type = 'button';
    zoom.className = 'diagram-zoom';
    zoom.textContent = 'Full size';
    zoom.setAttribute('aria-pressed', 'false');
    zoom.addEventListener('click', () => {
      const full = box.classList.toggle('is-full');
      zoom.setAttribute('aria-pressed', String(full));
      svg.style.maxWidth = full ? 'none' : natural + 'px';
      svg.style.width = full ? natural + 'px' : '';
    });
    tools.append(zoom);
    box.prepend(tools);
  }
  let queue = document.fonts ? document.fonts.load('16px "Young Serif"').catch(() => {}) : Promise.resolve();
  let count = 0;
  const draw = (pre) => {
    queue = queue.then(async () => {
      const id = 'diagram-' + ++count;
      const box = pre.parentElement;
      try {
        const { svg, bindFunctions } = await window.mermaid.render(id, pre.textContent);
        const holder = document.createElement('div');
        holder.className = 'diagram-svg';
        holder.innerHTML = svg;
        bindFunctions?.(holder);
        box.append(holder);
        box.classList.add('is-drawn');
        addZoom(box, holder);
      } catch (err) {
        console.warn('mermaid:', err?.message ?? err);
        document.getElementById('d' + id)?.remove();
        document.getElementById(id)?.remove();
        const note = document.createElement('p');
        note.className = 'diagram-note';
        note.textContent = 'This diagram did not draw. Its source shows below.';
        box.classList.add('is-failed');
        box.prepend(note);
      }
    });
  };
  if (!('IntersectionObserver' in window)) { blocks.forEach(draw); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      draw(e.target);
    }
  }, { rootMargin: '900px 0px' });
  blocks.forEach((pre) => io.observe(pre));
})();
