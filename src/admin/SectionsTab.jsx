import { useState } from 'react';
import { FiStar } from 'react-icons/fi';
import { uploadImage } from '../lib/api.js';
import { SelectField, TextField, moveItem } from './fields.jsx';

const THEMES = { cream: '#ffffcc', maroon: '#990000', black: '#0b0b0b', grey: '#e3e6ef' };
const THEME_LABELS = { cream: 'Cream', maroon: 'Maroon', black: 'Black', grey: 'Light grey' };
const LAYOUTS = { grid: 'Normal grid', carousel: 'Carousel (swipe slider)', logos: 'Logo tiles (square, no captions)', wide: 'Wide (big images)' };
const uid = () => Math.random().toString(36).slice(2, 9);
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
const plural = (n) => `${n} ${n === 1 ? 'work' : 'works'}`;

export default function SectionsTab({ content, edit, notify, pickImage }) {
  const [open, setOpen] = useState(() => new Set());
  const toggle = (id) => setOpen((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const addSection = () => {
    const title = window.prompt('Name of the new section (e.g. Social Media Designs):');
    if (!title) return;
    let id = slug(title);
    while (content.sections.some((s) => s.id === id)) id += `-${uid().slice(0, 3)}`;
    edit((c) => { c.sections.push({ id, title, theme: 'cream', layout: 'grid', visible: true, description: '', items: [] }); });
    setOpen((o) => new Set(o).add(id));
    notify('Section added. Now add some work to it.');
  };

  return (
    <>
      <div className="toolbar">
        <p className="muted">Sections appear on the website in this order. Click a section to open it. Tap ☆ on a work to show it in the “Featured work” slider.</p>
        <button className="btn primary" onClick={addSection}>+ New section</button>
      </div>
      {content.sections.map((s, i) => (
        <SectionCard
          key={s.id}
          section={s}
          index={i}
          isOpen={open.has(s.id)}
          onToggle={() => toggle(s.id)}
          edit={edit}
          notify={notify}
          pickImage={pickImage}
        />
      ))}
    </>
  );
}

function SectionCard({ section: s, index, isOpen, onToggle, edit, notify, pickImage }) {
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);

  // Always find the section by id, so edits still land correctly after reordering
  const editSection = (fn) => edit((c) => { const sec = c.sections.find((x) => x.id === s.id); if (sec) fn(sec, c); });
  const editItem = (j, fn) => editSection((sec) => fn(sec.items[j]));

  const addFiles = async (fileList) => {
    const files = [...fileList].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    setUploading(files.length);
    for (const f of files) {
      try {
        const url = await uploadImage(f);
        const title = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        editSection((sec) => { sec.items.push({ id: uid(), title, image: url, description: '' }); });
      } catch (e) { notify(e.message, true); }
      setUploading((n) => n - 1);
    }
    notify('Added! Remember to press “Save changes”.');
  };

  return (
    <div className="section-card">
      <div className="section-top" onClick={(e) => { if (!e.target.closest('button')) onToggle(); }}>
        <span className="swatch" style={{ background: THEMES[s.theme] || THEMES.cream }} />
        <h3>{isOpen ? '▾' : '▸'} {s.title}</h3>
        <span className="pill">{plural(s.items.length)}</span>
        {s.visible === false && <span className="pill off">Hidden</span>}
        <button className="btn sm" title="Move section up" onClick={() => edit((c) => { c.sections = moveItem(c.sections, index, -1); })}>↑</button>
        <button className="btn sm" title="Move section down" onClick={() => edit((c) => { c.sections = moveItem(c.sections, index, 1); })}>↓</button>
      </div>

      {isOpen && (
        <div className="section-body">
          <div className="row">
            <TextField label="Section name" value={s.title} onChange={(v) => editSection((sec) => { sec.title = v; })} />
            <SelectField label="Background colour" value={s.theme || 'cream'} options={THEME_LABELS} onChange={(v) => editSection((sec) => { sec.theme = v; })} />
            <SelectField label="Layout" value={s.layout || 'grid'} options={LAYOUTS} onChange={(v) => editSection((sec) => { sec.layout = v; })} />
          </div>
          <TextField label="Short description (shown under the section name)" value={s.description} onChange={(v) => editSection((sec) => { sec.description = v; })} />

          <div className="toolbar" style={{ marginTop: 14 }}>
            <label className="check">
              <input type="checkbox" checked={s.visible !== false} onChange={(e) => editSection((sec) => { sec.visible = e.target.checked; })} />
              Show this section on the website
            </label>
            <button className="btn sm danger" onClick={() => {
              if (!window.confirm(`Delete the whole “${s.title}” section and its ${plural(s.items.length)}? (Images stay in the Image Library.)`)) return;
              edit((c) => { c.sections = c.sections.filter((x) => x.id !== s.id); });
            }}>Delete section</button>
          </div>

          <div className="items">
            {s.items.map((it, j) => (
              <div className="item" key={it.id || j}>
                <div className="thumb" title="Click to change image" onClick={async () => {
                  const url = await pickImage();
                  if (url) editItem(j, (item) => { item.image = url; });
                }}>
                  <img src={it.image} alt={it.title || ''} />
                </div>
                <button
                  type="button"
                  className={`star${it.featured ? ' on' : ''}`}
                  title={it.featured ? 'Featured — shown in the Featured work slider' : 'Show in the Featured work slider'}
                  onClick={() => editItem(j, (item) => { item.featured = !item.featured; })}
                >
                  <FiStar /> {it.featured ? 'Featured' : 'Feature'}
                </button>
                <div className="fields">
                  <input value={it.title || ''} placeholder="Title" onChange={(e) => editItem(j, (item) => { item.title = e.target.value; })} />
                  <textarea value={it.description || ''} placeholder="Short description (optional)" onChange={(e) => editItem(j, (item) => { item.description = e.target.value; })} />
                </div>
                <div className="tools">
                  <span>
                    <button className="btn sm" title="Move earlier" onClick={() => editSection((sec) => { sec.items = moveItem(sec.items, j, -1); })}>←</button>{' '}
                    <button className="btn sm" title="Move later" onClick={() => editSection((sec) => { sec.items = moveItem(sec.items, j, 1); })}>→</button>
                  </span>
                  <button className="btn sm danger" onClick={() => {
                    if (!window.confirm(`Remove “${it.title || 'this work'}” from the section?`)) return;
                    editSection((sec) => { sec.items.splice(j, 1); });
                  }}>Remove</button>
                </div>
              </div>
            ))}
          </div>

          <label
            className={`drop${over ? ' over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
          >
            {uploading > 0
              ? `Uploading… ${uploading} left`
              : '+ Add work — click to choose images, or drag them here (you can pick many at once)'}
            <input type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </label>
        </div>
      )}
    </div>
  );
}
