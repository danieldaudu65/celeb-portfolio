import { useCallback, useEffect, useState } from 'react';
import { api, uploadImage } from '../lib/api.js';
import { ImageField, ListEditor, Panel, StringList, TextField } from './fields.jsx';

/* ---------------- Dashboard ---------------- */
export function DashboardTab({ content, goTo }) {
  const works = content.sections.reduce((n, s) => n + s.items.length, 0);
  return (
    <>
      <div className="stats">
        <div className="stat"><b>{content.sections.length}</b>Sections</div>
        <div className="stat"><b>{works}</b>Works shown</div>
        <div className="stat"><b>{content.cv.skills.length}</b>Skills</div>
        <div className="stat"><b>{content.cv.experience.length}</b>Jobs in CV</div>
      </div>
      <Panel title={`Welcome back, ${content.profile.name.split(' ')[0]}!`} desc="What would you like to do?">
        <div className="quick">
          <button onClick={() => goTo('sections')}><b>Add new work</b>Upload flyers, logos, covers…</button>
          <button onClick={() => goTo('sections')}><b>Create a new section</b>e.g. “Social Media Designs”</button>
          <button onClick={() => goTo('profile')}><b>Edit About me</b>Name, photo, bio, contact</button>
          <button onClick={() => goTo('cv')}><b>Update CV</b>Skills, jobs, education, awards</button>
        </div>
      </Panel>
      <Panel title="How it works">
        <p>Make your changes in any tab, then press “Save changes” at the top. Visitors see the update as soon as you save. Every save also keeps a backup you can restore from Settings.</p>
      </Panel>
    </>
  );
}

/* ---------------- Profile & About ---------------- */
export function ProfileTab({ content, edit, pickImage }) {
  const p = content.profile;
  const set = (key) => (v) => edit((c) => { c.profile[key] = v; });
  const choose = (key) => async () => { const url = await pickImage(); if (url) set(key)(url); };
  return (
    <>
      <Panel title="Basic details" desc="Shown on the cover page and across the site.">
        <div className="row">
          <TextField label="Full name" value={p.name} onChange={set('name')} />
          <TextField label="Job title" value={p.title} onChange={set('title')} />
          <TextField label="Cover subtitle" value={p.tagline} onChange={set('tagline')} />
          <TextField label="Location" value={p.location} onChange={set('location')} />
          <TextField label="Designing since (year)" type="number" value={p.startYear} onChange={(v) => set('startYear')(Number(v) || '')} />
        </div>
      </Panel>
      <Panel title="Typing animation" desc="These titles are typed out one after another on the cover page.">
        <StringList values={p.roles || []} onChange={set('roles')} label="Title" addLabel="Add title" />
      </Panel>
      <Panel title="Photos" desc="Use a photo with a transparent background (PNG) for the best look, like in the PDF.">
        <div className="row">
          <ImageField label="Cover photo (first page)" value={p.coverPhoto} onPick={choose('coverPhoto')} />
          <ImageField label="About photo" value={p.photo} onPick={choose('photo')} />
        </div>
      </Panel>
      <Panel title="About me" desc="Each box is one paragraph.">
        <TextField label="Heading" value={p.aboutHeading} onChange={set('aboutHeading')} />
        <div style={{ height: 12 }} />
        <StringList values={p.about || []} onChange={set('about')} label="Paragraph" addLabel="Add paragraph" multiline />
      </Panel>
      <Panel title="Contact">
        <div className="row"><TextField label="Email" type="email" value={p.email} onChange={set('email')} /></div>
        <h3 className="sub">Phone numbers (the first one is used for WhatsApp)</h3>
        <StringList values={p.phones || []} onChange={set('phones')} label="Phone" addLabel="Add phone number" />
        <h3 className="sub">Social media links (leave the link empty to hide it)</h3>
        <ListEditor
          items={p.social || []}
          fields={[{ key: 'label', label: 'Name (e.g. Instagram)' }, { key: 'url', label: 'Link', type: 'url', placeholder: 'https://…' }]}
          onChange={set('social')}
          makeNew={() => ({ label: '', url: '' })}
          addLabel="Add social link"
        />
      </Panel>
    </>
  );
}

/* ---------------- CV ---------------- */
export function CvTab({ content, edit }) {
  const cv = content.cv;
  const set = (key) => (v) => edit((c) => { c.cv[key] = v; });
  return (
    <>
      <Panel title="Skill set" desc="Drag the slider to set how strong each skill is.">
        <ListEditor items={cv.skills} onChange={set('skills')} addLabel="Add skill" makeNew={() => ({ name: '', level: 50 })}
          fields={[{ key: 'name', label: 'Skill' }, { key: 'level', label: 'Level', type: 'range' }]} />
      </Panel>
      <Panel title="Work experience">
        <ListEditor items={cv.experience} onChange={set('experience')} addLabel="Add job"
          makeNew={() => ({ company: '', period: '', role: '', description: '' })}
          fields={[
            { key: 'company', label: 'Company' },
            { key: 'period', label: 'Period (e.g. 2019 till present)' },
            { key: 'role', label: 'Role' },
            { key: 'description', label: 'What you did', type: 'textarea', full: true },
          ]} />
      </Panel>
      <Panel title="Education & qualifications">
        <ListEditor items={cv.education} onChange={set('education')} addLabel="Add qualification"
          makeNew={() => ({ years: '', title: '', school: '' })}
          fields={[{ key: 'years', label: 'Years' }, { key: 'title', label: 'Qualification' }, { key: 'school', label: 'School' }]} />
      </Panel>
      <Panel title="Awards">
        <ListEditor items={cv.awards} onChange={set('awards')} addLabel="Add award" makeNew={() => ({ year: '', title: '' })}
          fields={[{ key: 'year', label: 'Year' }, { key: 'title', label: 'Award' }]} />
      </Panel>
      <Panel title="Reference">
        <TextField label="Reference text" textarea rows={2} value={cv.reference} onChange={set('reference')} />
      </Panel>
    </>
  );
}

/* ---------------- Image library ---------------- */
export function LibraryTab({ content, notify, handleError }) {
  const [files, setFiles] = useState(null);
  const load = useCallback(() => api('GET', '/api/uploads').then(setFiles).catch(handleError), [handleError]);
  useEffect(() => { load(); }, [load]);
  const used = JSON.stringify(content);

  const upload = async (e) => {
    const list = [...e.target.files];
    e.target.value = '';
    for (const f of list) { try { await uploadImage(f); } catch (err) { notify(err.message, true); } }
    notify('Uploaded'); load();
  };
  const remove = async (f) => {
    if (!window.confirm('Delete this image for good?')) return;
    try { await api('DELETE', `/api/uploads/${encodeURIComponent(f.name)}`); notify('Image deleted'); load(); } catch (e) { handleError(e); }
  };

  return (
    <Panel title="All images" desc="Every picture on the site (stored on Cloudinary). Images still used on the site cannot be deleted.">
      <label className="btn primary upload-btn">Upload images<input type="file" accept="image/*" multiple hidden onChange={upload} /></label>
      <div className="lib-grid">
        {!files && <p className="muted">Loading…</p>}
        {files?.map((f) => (
          <div className="lib" key={f.name}>
            <img src={f.url} alt={f.name} loading="lazy" />
            <div className="meta">
              <span title={f.name}>{used.includes(f.url) ? '● In use' : 'Not used'}</span>
              {f.deletable !== false && <button className="btn sm danger" onClick={() => remove(f)}>Delete</button>}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ---------------- Settings ---------------- */
export function SettingsTab({ notify, handleError, reload, onPasswordChanged }) {
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [backups, setBackups] = useState(null);
  const [chosen, setChosen] = useState('');

  useEffect(() => {
    api('GET', '/api/backups').then((b) => { setBackups(b); setChosen(b[0]?.id || ''); }).catch(handleError);
  }, [handleError]);

  const changePassword = async () => {
    if (pw.next !== pw.again) return notify('The new passwords do not match', true);
    try {
      await api('POST', '/api/password', { current: pw.current, next: pw.next });
      setPw({ current: '', next: '', again: '' });
      onPasswordChanged();
      notify('Password changed');
    } catch (e) { handleError(e); }
  };

  const restore = async () => {
    if (!window.confirm('Replace the current website content with this backup? (Your current version is backed up first.)')) return;
    try { await api('POST', '/api/restore', { file: chosen }); await reload(); notify('Restored'); } catch (e) { handleError(e); }
  };

  const setP = (k) => (e) => setPw({ ...pw, [k]: e.target.value });
  return (
    <>
      <Panel title="Change password" desc="Use at least 8 characters.">
        <div className="row">
          <label>Current password<input type="password" value={pw.current} onChange={setP('current')} /></label>
          <label>New password<input type="password" autoComplete="new-password" value={pw.next} onChange={setP('next')} /></label>
          <label>New password again<input type="password" autoComplete="new-password" value={pw.again} onChange={setP('again')} /></label>
        </div>
        <button className="btn primary" onClick={changePassword}>Update password</button>
      </Panel>
      <Panel title="Backups" desc="Made a mistake? Go back to an earlier saved version.">
        {!backups && <p className="muted">Loading…</p>}
        {backups && backups.length === 0 && <p className="muted">No backups yet. One is made every time you save.</p>}
        {backups && backups.length > 0 && (
          <>
            <div className="row">
              <label>Restore the website to how it was on
                <select value={chosen} onChange={(e) => setChosen(e.target.value)}>
                  {backups.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                </select>
              </label>
            </div>
            <button className="btn" onClick={restore}>Restore this version</button>
          </>
        )}
      </Panel>
    </>
  );
}
