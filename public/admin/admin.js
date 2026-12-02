(function () {
  'use strict';

  /* ================= helpers ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'value') n.value = v;
      else if (k === 'checked') n.checked = !!v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) n.append(kid);
    return n;
  };
  const uid = () => Math.random().toString(36).slice(2, 9);
  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };

  const THEMES = { cream: '#ffffcc', maroon: '#990000', black: '#0b0b0b', grey: '#e3e6ef' };
  const THEME_LABELS = { cream: 'Cream', maroon: 'Maroon', black: 'Black', grey: 'Light grey' };
  const LAYOUTS = { grid: 'Normal grid', logos: 'Logo tiles (square, no captions)', wide: 'Wide (big images)' };
  const TITLES = { dashboard: 'Dashboard', profile: 'Profile & About', cv: 'CV', sections: 'Work & Sections', library: 'Image Library', settings: 'Settings' };

  let content = null;
  let dirty = false;
  let tab = 'dashboard';
  const openSections = new Set();

  function toast(msg, err) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast' + (err ? ' err' : ''); }, 2600);
  }

  async function api(method, url, body, raw) {
    const opts = { method, headers: {} };
    if (raw) { opts.body = raw; opts.headers['Content-Type'] = 'application/octet-stream'; }
    else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
    const res = await fetch(url, opts);
    let data = {};
    try { data = await res.json(); } catch { /* empty */ }
    if (res.status === 401 && url !== '/api/login') { showLogin(); throw new Error('Please log in again'); }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  function markDirty() {
    dirty = true;
    $('#saveBtn').disabled = false;
    $('#saveStatus').textContent = 'Unsaved changes';
    $('#saveStatus').className = 'status dirty';
  }
  function markClean() {
    dirty = false;
    $('#saveBtn').disabled = true;
    $('#saveStatus').textContent = 'All changes saved';
    $('#saveStatus').className = 'status';
  }

  async function save() {
    $('#saveBtn').disabled = true;
    $('#saveStatus').textContent = 'Saving…';
    try {
      await api('PUT', '/api/content', content);
      markClean();
      toast('Saved! The website is updated.');
    } catch (e) {
      markDirty();
      toast(e.message, true);
    }
  }

  async function uploadFile(file) {
    if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image`);
    if (file.size > 20 * 1024 * 1024) throw new Error(`${file.name} is bigger than 20 MB`);
    const r = await api('POST', '/api/upload?name=' + encodeURIComponent(file.name), undefined, file);
    return r.url;
  }

  /* ================= form building blocks ================= */
  function field(label, obj, key, opts = {}) {
    const type = opts.type || 'text';
    const input = type === 'textarea'
      ? el('textarea', { rows: opts.rows || 4, value: obj[key] ?? '', placeholder: opts.placeholder })
      : el('input', { type, value: obj[key] ?? '', placeholder: opts.placeholder, min: opts.min, max: opts.max });
    input.addEventListener('input', () => {
      obj[key] = type === 'number' || type === 'range' ? Number(input.value) : input.value;
      if (opts.onInput) opts.onInput(input.value);
      markDirty();
    });
    return el('label', {}, label, input);
  }

  function select(label, obj, key, options, onChange) {
    const s = el('select', {}, Object.entries(options).map(([v, t]) => el('option', { value: v, text: t })));
    s.value = obj[key] || Object.keys(options)[0];
    s.addEventListener('change', () => { obj[key] = s.value; markDirty(); if (onChange) onChange(); });
    return el('label', {}, label, s);
  }

  function imageField(label, obj, key) {
    const img = el('img', { src: obj[key] || '', alt: '' });
    return el('div', {}, el('label', { text: label }),
      el('div', { class: 'imgfield', style: 'margin-top:6px' }, img,
        el('div', { class: 'stack' },
          el('button', { class: 'btn', type: 'button', text: 'Change image', onclick: async () => {
            const url = await pickImage(); if (!url) return;
            obj[key] = url; img.src = url; markDirty();
          } }))));
  }

  /** Editable list of objects (skills, education, phones...) */
  function listEditor(arr, fields, makeNew, addLabel) {
    const wrap = el('div');
    const draw = () => {
      wrap.replaceChildren(
        ...arr.map((item, i) => el('div', { class: 'list-item' },
          el('div', { class: 'row', style: 'margin:0' }, fields.map((f) => {
            if (f.type === 'range') {
              const out = el('b', { text: ` ${item[f.key] ?? 0}%` });
              const lab = field(f.label, item, f.key, { type: 'range', min: 0, max: 100, onInput: (v) => { out.textContent = ` ${v}%`; } });
              lab.firstChild.after(out);
              return lab;
            }
            const lab = field(f.label, item, f.key, f);
            if (f.full) lab.style.gridColumn = '1 / -1';
            return lab;
          })),
          el('div', { class: 'list-tools' },
            el('button', { class: 'btn sm', type: 'button', title: 'Move up', text: '↑', onclick: () => { move(arr, i, -1); markDirty(); draw(); } }),
            el('button', { class: 'btn sm', type: 'button', title: 'Move down', text: '↓', onclick: () => { move(arr, i, 1); markDirty(); draw(); } }),
            el('button', { class: 'btn sm danger', type: 'button', text: 'Delete', onclick: () => { arr.splice(i, 1); markDirty(); draw(); } })))),
        el('button', { class: 'btn', type: 'button', text: '+ ' + addLabel, onclick: () => { arr.push(makeNew()); markDirty(); draw(); } }));
    };
    draw();
    return wrap;
  }

  /** Simple list of strings (phone numbers, paragraphs) */
  function stringList(owner, key, label, addLabel, multiline) {
    const objs = (owner[key] || []).map((v) => ({ v }));
    const sync = () => { owner[key] = objs.map((o) => o.v); };
    const wrapProxy = new Proxy(objs, {
      set(t, p, val) { t[p] = val; sync(); return true; },
      deleteProperty(t, p) { delete t[p]; sync(); return true; },
    });
    const editor = listEditor(wrapProxy, [{ key: 'v', label, type: multiline ? 'textarea' : 'text', rows: 5, full: true }], () => ({ v: '' }), addLabel);
    editor.addEventListener('input', sync);
    return editor;
  }

  function panel(title, desc, ...kids) {
    return el('section', { class: 'panel' }, el('h2', { text: title }), desc ? el('p', { class: 'muted', text: desc }) : null, ...kids);
  }

  /* ================= tabs ================= */
  const views = {
    dashboard() {
      const works = content.sections.reduce((n, s) => n + s.items.length, 0);
      const go = (t) => () => switchTab(t);
      return [
        el('div', { class: 'stats' },
          el('div', { class: 'stat' }, el('b', { text: content.sections.length }), 'Sections'),
          el('div', { class: 'stat' }, el('b', { text: works }), 'Works shown'),
          el('div', { class: 'stat' }, el('b', { text: content.cv.skills.length }), 'Skills'),
          el('div', { class: 'stat' }, el('b', { text: content.cv.experience.length }), 'Jobs in CV')),
        panel(`Welcome back, ${content.profile.name.split(' ')[0]}!`, 'What would you like to do?',
          el('div', { class: 'quick' },
            el('button', { onclick: go('sections') }, el('b', { text: 'Add new work' }), 'Upload flyers, logos, covers…'),
            el('button', { onclick: () => { switchTab('sections'); setTimeout(addSection, 0); } }, el('b', { text: 'Create a new section' }), 'e.g. “Social Media Designs”'),
            el('button', { onclick: go('profile') }, el('b', { text: 'Edit About me' }), 'Name, photo, bio, contact'),
            el('button', { onclick: go('cv') }, el('b', { text: 'Update CV' }), 'Skills, jobs, education, awards'))),
        panel('How it works', null,
          el('p', { text: 'Make your changes in any tab, then press “Save changes” at the top. Visitors see the update as soon as you save. Every save also keeps a backup you can restore from Settings.' })),
      ];
    },

    profile() {
      const p = content.profile;
      p.phones = p.phones || []; p.social = p.social || []; p.about = p.about || [];
      return [
        panel('Basic details', 'Shown on the cover page and across the site.',
          el('div', { class: 'row' }, field('Full name', p, 'name'), field('Job title', p, 'title'), field('Cover subtitle', p, 'tagline'))),
        panel('Photos', 'Use a photo with a transparent background (PNG) for the best look, like in the PDF.',
          el('div', { class: 'row' }, imageField('Cover photo (first page)', p, 'coverPhoto'), imageField('About photo', p, 'photo'))),
        panel('About me', 'Each box is one paragraph.',
          field('Heading', p, 'aboutHeading'), el('div', { style: 'height:12px' }),
          stringList(p, 'about', 'Paragraph', 'Add paragraph', true)),
        panel('Contact', null,
          el('div', { class: 'row' }, field('Email', p, 'email', { type: 'email' })),
          el('h3', { style: 'font-size:13px;margin:6px 0 10px', text: 'Phone numbers (the first one is used for WhatsApp)' }),
          stringList(p, 'phones', 'Phone', 'Add phone number'),
          el('h3', { style: 'font-size:13px;margin:18px 0 10px', text: 'Social media links (leave link empty to hide)' }),
          listEditor(p.social, [{ key: 'label', label: 'Name (e.g. Instagram)' }, { key: 'url', label: 'Link', type: 'url', placeholder: 'https://…' }], () => ({ label: '', url: '' }), 'Add social link')),
      ];
    },

    cv() {
      const cv = content.cv;
      return [
        panel('Skill set', 'Drag the slider to set how strong each skill is.',
          listEditor(cv.skills, [{ key: 'name', label: 'Skill' }, { key: 'level', label: 'Level', type: 'range' }], () => ({ name: '', level: 50 }), 'Add skill')),
        panel('Work experience', null,
          listEditor(cv.experience, [
            { key: 'company', label: 'Company' }, { key: 'period', label: 'Period (e.g. 2019 till present)' }, { key: 'role', label: 'Role' },
            { key: 'description', label: 'What you did', type: 'textarea', full: true }], () => ({ company: '', period: '', role: '', description: '' }), 'Add job')),
        panel('Education & qualifications', null,
          listEditor(cv.education, [{ key: 'years', label: 'Years' }, { key: 'title', label: 'Qualification' }, { key: 'school', label: 'School' }], () => ({ years: '', title: '', school: '' }), 'Add qualification')),
        panel('Awards', null,
          listEditor(cv.awards, [{ key: 'year', label: 'Year' }, { key: 'title', label: 'Award' }], () => ({ year: '', title: '' }), 'Add award')),
        panel('Reference', null, field('Reference text', cv, 'reference', { type: 'textarea', rows: 2 })),
      ];
    },

    sections() {
      const list = el('div');
      content.sections.forEach((s, i) => list.append(sectionCard(s, i)));
      return [
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;gap:12px;flex-wrap:wrap' },
          el('p', { class: 'muted', style: 'margin:0', text: 'Sections appear on the website in this order. Click a section to open it.' }),
          el('button', { class: 'btn primary', text: '+ New section', onclick: addSection })),
        list,
      ];
    },

    library() {
      const grid = el('div', { class: 'lib-grid' }, el('p', { class: 'muted', text: 'Loading…' }));
      const load = async () => {
        const files = await api('GET', '/api/uploads');
        const used = JSON.stringify(content);
        grid.replaceChildren(...files.map((f) => el('div', { class: 'lib' },
          el('img', { src: f.url, alt: f.name, loading: 'lazy' }),
          el('div', { class: 'meta' }, el('span', { title: f.name, text: used.includes(f.url) ? '● In use' : 'Not used' }),
            el('button', { class: 'btn sm danger', text: 'Delete', onclick: async () => {
              if (!confirm('Delete this image for good?')) return;
              try { await api('DELETE', '/api/uploads/' + encodeURIComponent(f.name)); toast('Image deleted'); load(); } catch (e) { toast(e.message, true); }
            } })))));
      };
      load().catch((e) => toast(e.message, true));
      const up = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
        for (const f of up.files) { try { await uploadFile(f); } catch (e) { toast(e.message, true); } }
        toast('Uploaded'); load();
      } });
      return [panel('All images', 'Everything uploaded to the site. Images still used on the site cannot be deleted.',
        el('label', { class: 'btn primary upload-btn' }, 'Upload images', up), grid)];
    },

    settings() {
      const pw = { current: '', next: '', again: '' };
      const backups = el('div', {}, el('p', { class: 'muted', text: 'Loading…' }));
      api('GET', '/api/backups').then((files) => {
        if (!files.length) { backups.replaceChildren(el('p', { class: 'muted', text: 'No backups yet. One is made every time you save.' })); return; }
        const sel = el('select', {}, files.map((f) => el('option', { value: f, text: f.replace('content-', '').replace('.json', '').replace('T', ' at ').replace(/-(\d\d)-(\d\d)-\d+Z$/, ':$1:$2 UTC') })));
        backups.replaceChildren(el('div', { class: 'row' }, el('label', {}, 'Restore the website to how it was on', sel)),
          el('button', { class: 'btn', text: 'Restore this version', onclick: async () => {
            if (!confirm('Replace the current website content with this backup? (Your current version is backed up first.)')) return;
            try { await api('POST', '/api/restore', { file: sel.value }); await reload(); toast('Restored'); } catch (e) { toast(e.message, true); }
          } }));
      });
      return [
        panel('Change password', 'Use at least 8 characters.',
          el('div', { class: 'row' },
            el('label', {}, 'Current password', el('input', { type: 'password', oninput: (e) => { pw.current = e.target.value; } })),
            el('label', {}, 'New password', el('input', { type: 'password', autocomplete: 'new-password', oninput: (e) => { pw.next = e.target.value; } })),
            el('label', {}, 'New password again', el('input', { type: 'password', autocomplete: 'new-password', oninput: (e) => { pw.again = e.target.value; } }))),
          el('button', { class: 'btn primary', text: 'Update password', onclick: async () => {
            if (pw.next !== pw.again) return toast('The new passwords do not match', true);
            try { await api('POST', '/api/password', { current: pw.current, next: pw.next }); $('#pwNotice').hidden = true; toast('Password changed'); switchTab('settings'); }
            catch (e) { toast(e.message, true); }
          } })),
        panel('Backups', 'Made a mistake? Go back to an earlier saved version.', backups),
      ];
    },
  };

  /* ================= sections editor ================= */
  function addSection() {
    const title = prompt('Name of the new section (e.g. Social Media Designs):');
    if (!title) return;
    let id = slug(title);
    while (content.sections.some((s) => s.id === id)) id += '-' + uid().slice(0, 3);
    content.sections.push({ id, title, theme: 'cream', layout: 'grid', visible: true, description: '', items: [] });
    openSections.add(id);
    markDirty(); render();
    toast('Section added. Now add some work to it.');
  }

  function sectionCard(s, i) {
    const open = openSections.has(s.id);
    const card = el('div', { class: 'section-card' });
    const top = el('div', { class: 'section-top', onclick: (e) => {
      if (e.target.closest('button')) return;
      open ? openSections.delete(s.id) : openSections.add(s.id); render();
    } },
      el('span', { class: 'swatch', style: `background:${THEMES[s.theme] || THEMES.cream}` }),
      el('h3', { text: `${open ? '▾' : '▸'} ${s.title}` }),
      el('span', { class: 'pill', text: `${s.items.length} ${s.items.length === 1 ? 'work' : 'works'}` }),
      s.visible === false ? el('span', { class: 'pill off', text: 'Hidden' }) : null,
      el('button', { class: 'btn sm', title: 'Move section up', text: '↑', onclick: () => { move(content.sections, i, -1); markDirty(); render(); } }),
      el('button', { class: 'btn sm', title: 'Move section down', text: '↓', onclick: () => { move(content.sections, i, 1); markDirty(); render(); } }));
    card.append(top);
    if (!open) return card;

    const vis = el('input', { type: 'checkbox', checked: s.visible !== false, onchange: (e) => { s.visible = e.target.checked; markDirty(); render(); } });
    const itemsWrap = el('div', { class: 'items' });
    const drawItems = () => {
      itemsWrap.replaceChildren(...s.items.map((it, j) => {
        const img = el('img', { src: it.image, alt: it.title || '' });
        return el('div', { class: 'item' },
          el('div', { class: 'thumb', title: 'Click to change image', onclick: async () => {
            const url = await pickImage(); if (!url) return; it.image = url; img.src = url; markDirty();
          } }, img),
          el('div', { class: 'fields' },
            (() => { const f = el('input', { value: it.title || '', placeholder: 'Title' }); f.oninput = () => { it.title = f.value; markDirty(); }; return f; })(),
            (() => { const f = el('textarea', { value: it.description || '', placeholder: 'Short description (optional)' }); f.oninput = () => { it.description = f.value; markDirty(); }; return f; })()),
          el('div', { class: 'tools' },
            el('span', {},
              el('button', { class: 'btn sm', title: 'Move earlier', text: '←', onclick: () => { move(s.items, j, -1); markDirty(); drawItems(); } }), ' ',
              el('button', { class: 'btn sm', title: 'Move later', text: '→', onclick: () => { move(s.items, j, 1); markDirty(); drawItems(); } })),
            el('button', { class: 'btn sm danger', text: 'Remove', onclick: () => {
              if (!confirm(`Remove “${it.title || 'this work'}” from the section?`)) return;
              s.items.splice(j, 1); markDirty(); drawItems(); updateCount();
            } })));
      }));
    };
    const countPill = top.querySelector('.pill');
    const updateCount = () => { countPill.textContent = `${s.items.length} ${s.items.length === 1 ? 'work' : 'works'}`; };

    const fileIn = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    const drop = el('label', { class: 'drop' }, '+ Add work — click to choose images, or drag them here (you can pick many at once)', fileIn);
    const addFiles = async (files) => {
      const list = [...files].filter((f) => f.type.startsWith('image/'));
      if (!list.length) return;
      drop.firstChild.textContent = `Uploading ${list.length} image(s)…`;
      for (const f of list) {
        try {
          const url = await uploadFile(f);
          s.items.push({ id: uid(), title: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), image: url, description: '' });
          markDirty(); drawItems(); updateCount();
        } catch (e) { toast(e.message, true); }
      }
      drop.firstChild.textContent = '+ Add work — click to choose images, or drag them here (you can pick many at once)';
      toast('Added! Remember to press “Save changes”.');
    };
    fileIn.onchange = () => { addFiles(fileIn.files); fileIn.value = ''; };
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });

    drawItems();
    card.append(el('div', { class: 'section-body' },
      el('div', { class: 'row' },
        field('Section name', s, 'title', { onInput: (v) => { top.querySelector('h3').textContent = '▾ ' + v; } }),
        select('Background colour', s, 'theme', THEME_LABELS, () => { top.querySelector('.swatch').style.background = THEMES[s.theme]; }),
        select('Layout', s, 'layout', LAYOUTS)),
      field('Short description (shown under the section name)', s, 'description'),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-top:14px;flex-wrap:wrap;gap:10px' },
        el('label', { style: 'display:flex;align-items:center;font-size:13px' }, vis, 'Show this section on the website'),
        el('button', { class: 'btn sm danger', text: 'Delete section', onclick: () => {
          if (!confirm(`Delete the whole “${s.title}” section and its ${s.items.length} works? (Images stay in the Image Library.)`)) return;
          content.sections.splice(i, 1); markDirty(); render();
        } })),
      itemsWrap, drop));
    return card;
  }

  /* ================= image picker ================= */
  let pickResolve = null;
  async function pickImage() {
    const grid = $('#pickerGrid');
    grid.replaceChildren(el('p', { class: 'muted', text: 'Loading…' }));
    $('#picker').hidden = false;
    const p = new Promise((res) => { pickResolve = res; });
    try {
      const files = await api('GET', '/api/uploads');
      grid.replaceChildren(...files.map((f) => el('div', { class: 'lib pick', onclick: () => closePicker(f.url) },
        el('img', { src: f.url, alt: f.name, loading: 'lazy' }), el('div', { class: 'meta' }, el('span', { text: f.name })))));
    } catch (e) { toast(e.message, true); }
    return p;
  }
  function closePicker(url) { $('#picker').hidden = true; if (pickResolve) pickResolve(url || null); pickResolve = null; }
  $('#pickerClose').onclick = () => closePicker(null);
  $('#picker').addEventListener('click', (e) => { if (e.target.id === 'picker') closePicker(null); });
  $('#pickerUpload').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { const url = await uploadFile(f); closePicker(url); toast('Uploaded'); } catch (err) { toast(err.message, true); }
  };

  /* ================= app shell ================= */
  function render() {
    const y = window.scrollY;
    $('#tabTitle').textContent = TITLES[tab];
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    $('#view').replaceChildren(...views[tab]());
    window.scrollTo(0, y);
  }
  function switchTab(t) { tab = t; render(); window.scrollTo(0, 0); }

  async function reload() {
    content = await api('GET', '/api/content');
    content.sections.forEach((s) => { s.items = s.items || []; });
    markClean(); render();
  }

  function showLogin() { $('#appView').hidden = true; $('#loginView').hidden = false; $('#loginPass').focus(); }

  async function showApp(mustChange) {
    $('#loginView').hidden = true; $('#appView').hidden = false;
    $('#pwNotice').hidden = !mustChange;
    await reload();
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#loginErr').textContent = '';
    try {
      const r = await api('POST', '/api/login', { password: $('#loginPass').value });
      $('#loginPass').value = '';
      showApp(r.mustChange);
    } catch (err) { $('#loginErr').textContent = err.message; }
  });

  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) switchTab(b.dataset.tab); });
  document.addEventListener('click', (e) => { const g = e.target.closest('[data-goto]'); if (g) switchTab(g.dataset.goto); });
  $('#saveBtn').addEventListener('click', save);
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (dirty) save(); } });
  $('#logoutBtn').addEventListener('click', async () => {
    if (dirty && !confirm('You have unsaved changes. Log out anyway?')) return;
    await api('POST', '/api/logout', {}); dirty = false; showLogin();
  });
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  api('GET', '/api/me').then((r) => (r.admin ? showApp(r.mustChange) : showLogin())).catch(showLogin);
})();
