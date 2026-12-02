(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null) n.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null) n.append(kid);
    return n;
  };
  const get = (obj, pathStr) => pathStr.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);
  const digits = (s) => String(s || '').replace(/[^\d+]/g, '');
  const pad = (n) => String(n).padStart(2, '0');

  let lightboxList = [];
  let lightboxIndex = 0;

  async function load() {
    let data;
    try {
      const res = await fetch('/api/content', { cache: 'no-store' });
      data = await res.json();
    } catch (e) {
      document.body.prepend(el('p', { class: 'empty', text: 'Could not load the portfolio content. Is the server running?' }));
      return;
    }
    render(data);
  }

  function render(data) {
    const { profile, cv } = data;
    const sections = (data.sections || []).filter((s) => s.visible !== false);

    document.querySelectorAll('[data-bind]').forEach((n) => { n.textContent = get(data, n.dataset.bind) || ''; });
    document.querySelectorAll('[data-src]').forEach((n) => {
      const src = get(data, n.dataset.src);
      if (src) n.src = src; else n.remove();
    });
    document.title = `${profile.name} — ${profile.title} Portfolio`;
    $('#year').textContent = new Date().getFullYear();

    // About
    $('#aboutParas').replaceChildren(...(profile.about || []).map((p) => el('p', { text: p })));

    // Contact links (CV side + contact block)
    const links = () => {
      const out = [];
      if (profile.email) out.push(el('a', { href: `mailto:${profile.email}`, text: profile.email }));
      (profile.phones || []).filter(Boolean).forEach((p) => out.push(el('a', { href: `tel:${digits(p)}`, text: p })));
      if ((profile.phones || [])[0]) out.push(el('a', { href: `https://wa.me/${digits(profile.phones[0]).replace('+', '')}`, target: '_blank', rel: 'noopener', text: 'WhatsApp' }));
      (profile.social || []).filter((s) => s.url).forEach((s) => out.push(el('a', { href: s.url, target: '_blank', rel: 'noopener', text: s.label })));
      return out;
    };
    $('#cvContacts').replaceChildren(...links());
    $('#contactLinks').replaceChildren(...links());

    // CV
    $('#skills').replaceChildren(...(cv.skills || []).map((s) =>
      el('li', {}, el('span', { text: s.name }), el('div', { class: 'bar', role: 'img', 'aria-label': `${s.name}: ${s.level}%` }, el('i', { 'data-w': Math.max(0, Math.min(100, Number(s.level) || 0)) })))));
    $('#education').replaceChildren(...(cv.education || []).flatMap((e) => [
      el('dt', { text: e.years }), el('dd', {}, e.title, el('span', { text: e.school }))]));
    $('#awards').replaceChildren(...(cv.awards || []).flatMap((a) => [el('dt', { text: a.year }), el('dd', { text: a.title })]));
    $('#experience').replaceChildren(...(cv.experience || []).map((j) =>
      el('div', { class: 'job reveal' },
        el('h4', {}, j.company, el('small', { text: [j.period, j.role].filter(Boolean).join(' · ') })),
        el('p', { text: j.description }))));

    // Contents list with page-like numbers
    $('#contentsList').replaceChildren(...sections.map((s, i) =>
      el('li', {}, el('a', { href: `#${s.id}` }, s.title, el('span', { text: pad(i + 1) })))));

    // Work sections
    const host = $('#sections');
    host.replaceChildren(...sections.map((s) => {
      const items = s.items || [];
      const layout = s.layout || 'grid';
      const grid = el('div', { class: `grid ${layout}` }, items.length ? items.map((it, i) =>
        el('figure', { class: 'card reveal', tabindex: '0', onclick: () => openLightbox(items, i), onkeydown: (e) => { if (e.key === 'Enter') openLightbox(items, i); } },
          el('div', { class: 'thumb' }, el('img', { src: it.image, alt: it.title || s.title, loading: 'lazy' })),
          layout === 'logos' ? null : el('figcaption', {}, it.title || '', it.description ? el('span', { text: it.description }) : null)))
        : el('p', { class: 'empty', text: 'New work coming soon.' }));
      return el('section', { class: `work ${s.theme || 'cream'}`, id: s.id },
        el('div', { class: 'work-head' },
          el('div', {}, el('h2', { class: 'work-label', text: s.title }), s.description ? el('p', { class: 'work-desc', text: s.description }) : null),
          el('span', { class: 'work-count', text: `${items.length} ${items.length === 1 ? 'piece' : 'pieces'}` })),
        grid);
    }));

    setupReveal();
  }

  /* ----- Scroll animations ----- */
  function setupReveal() {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        en.target.querySelectorAll('.bar i').forEach((b) => { b.style.width = b.dataset.w + '%'; });
        io.unobserve(en.target);
      });
    }, { threshold: 0.12 });
    document.querySelectorAll('.reveal, .skills').forEach((n) => io.observe(n));
  }

  /* ----- Lightbox ----- */
  function openLightbox(list, i) {
    lightboxList = list; lightboxIndex = i; showLightbox();
    $('#lightbox').hidden = false; document.body.style.overflow = 'hidden';
    $('#lbClose').focus();
  }
  function showLightbox() {
    const it = lightboxList[lightboxIndex];
    $('#lbImg').src = it.image; $('#lbImg').alt = it.title || '';
    $('#lbTitle').textContent = it.title || ''; $('#lbDesc').textContent = it.description || '';
    const multi = lightboxList.length > 1;
    $('#lbPrev').hidden = !multi; $('#lbNext').hidden = !multi;
  }
  function closeLightbox() { $('#lightbox').hidden = true; document.body.style.overflow = ''; }
  function step(d) { lightboxIndex = (lightboxIndex + d + lightboxList.length) % lightboxList.length; showLightbox(); }

  $('#lbClose').addEventListener('click', closeLightbox);
  $('#lbPrev').addEventListener('click', () => step(-1));
  $('#lbNext').addEventListener('click', () => step(1));
  $('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLightbox(); });
  document.addEventListener('keydown', (e) => {
    if ($('#lightbox').hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });

  /* ----- Mobile menu ----- */
  $('#menuBtn').addEventListener('click', () => {
    const open = $('#nav').classList.toggle('open');
    $('#menuBtn').setAttribute('aria-expanded', open);
  });
  $('#nav').addEventListener('click', (e) => { if (e.target.tagName === 'A') $('#nav').classList.remove('open'); });

  load();
})();
