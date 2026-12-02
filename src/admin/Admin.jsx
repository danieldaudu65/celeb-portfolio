import { useCallback, useEffect, useRef, useState } from 'react';
import { FiBookOpen, FiGrid, FiHome, FiImage, FiLogOut, FiExternalLink, FiSettings, FiUser } from 'react-icons/fi';
import { api } from '../lib/api.js';
import Login from './Login.jsx';
import ImagePicker from './ImagePicker.jsx';
import { DashboardTab, ProfileTab, CvTab, LibraryTab, SettingsTab } from './tabs.jsx';
import SectionsTab from './SectionsTab.jsx';
import './admin.css';

const ICONS = { dashboard: FiHome, profile: FiUser, cv: FiBookOpen, sections: FiGrid, library: FiImage, settings: FiSettings };
const TABS = {
  dashboard: 'Dashboard',
  profile: 'Profile & About',
  cv: 'CV',
  sections: 'Work & Sections',
  library: 'Image Library',
  settings: 'Settings',
};

export default function Admin() {
  const [auth, setAuth] = useState(null); // null = checking, false = logged out, { mustChange }
  const [content, setContent] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState('dashboard');
  const [toast, setToast] = useState(null);
  const [picker, setPicker] = useState(null);
  const toastTimer = useRef();

  const notify = useCallback((msg, err = false) => {
    setToast({ msg, err });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  /** Change the content: fn receives a copy it may modify. */
  const edit = useCallback((fn) => {
    setContent((c) => { const next = structuredClone(c); fn(next); return next; });
    setDirty(true);
  }, []);

  /** Opens the image picker; resolves with the chosen url (or null). */
  const pickImage = useCallback(() => new Promise((resolve) => setPicker({ resolve })), []);

  const handleError = useCallback((e) => {
    if (e.status === 401) { setAuth(false); notify('Please log in again', true); } else notify(e.message, true);
  }, [notify]);

  const load = useCallback(async () => {
    const c = await api('GET', '/api/content');
    c.sections.forEach((s) => { s.items = s.items || []; });
    setContent(c);
    setDirty(false);
  }, []);

  useEffect(() => {
    document.title = 'Admin — Portfolio';
    api('GET', '/api/me').then((r) => setAuth(r.admin ? { mustChange: r.mustChange } : false)).catch(() => setAuth(false));
  }, []);

  useEffect(() => { if (auth) load().catch(handleError); }, [auth, load, handleError]);

  const save = useCallback(async () => {
    if (!content) return;
    setSaving(true);
    try {
      await api('PUT', '/api/content', content);
      setDirty(false);
      notify('Saved! The website is updated.');
    } catch (e) { handleError(e); } finally { setSaving(false); }
  }, [content, notify, handleError]);

  useEffect(() => {
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (dirty) save(); } };
    const onLeave = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    document.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onLeave);
    return () => { document.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onLeave); };
  }, [dirty, save]);

  const logout = async () => {
    if (dirty && !window.confirm('You have unsaved changes. Log out anyway?')) return;
    await api('POST', '/api/logout', {}).catch(() => {});
    setDirty(false); setContent(null); setAuth(false);
  };

  if (auth === null) return null;
  if (auth === false) return <Login onLogin={(r) => setAuth({ mustChange: r.mustChange })} />;

  const shared = { content, edit, notify, pickImage, handleError, goTo: setTab, reload: load };

  return (
    <div className="app">
      <aside className="side">
        <div className="side-brand"><span className="logo-sq sm" /> Admin</div>
        <nav>
          {Object.entries(TABS).map(([key, label]) => {
            const Icon = ICONS[key];
            return (
              <button key={key} className={tab === key ? 'active' : ''} onClick={() => { setTab(key); window.scrollTo(0, 0); }}>
                <Icon /> <span>{label}</span>
              </button>
            );
          })}
        </nav>
        <div className="side-foot">
          <a href="/" target="_blank" rel="noreferrer" className="btn ghost"><FiExternalLink /> View website</a>
          <button className="btn ghost" onClick={logout}><FiLogOut /> Log out</button>
        </div>
      </aside>

      <main className="main">
        <header className="bar">
          <h1>{TABS[tab]}</h1>
          <div className="bar-actions">
            <span className={`status${dirty ? ' dirty' : ''}`}>{saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'All changes saved'}</span>
            <button className="btn primary" disabled={!dirty || saving} onClick={save}>Save changes</button>
          </div>
        </header>
        {auth.mustChange && (
          <div className="notice">
            You are still using the starting password. <button className="link" onClick={() => setTab('settings')}>Change it now</button> so nobody else can log in.
          </div>
        )}
        <div className="view">
          {!content ? <p className="muted">Loading…</p> : (
            <>
              {tab === 'dashboard' && <DashboardTab {...shared} />}
              {tab === 'profile' && <ProfileTab {...shared} />}
              {tab === 'cv' && <CvTab {...shared} />}
              {tab === 'sections' && <SectionsTab {...shared} />}
              {tab === 'library' && <LibraryTab {...shared} />}
              {tab === 'settings' && <SettingsTab {...shared} onPasswordChanged={() => setAuth({ mustChange: false })} />}
            </>
          )}
        </div>
      </main>

      {picker && (
        <ImagePicker
          notify={notify}
          onClose={(url) => { picker.resolve(url || null); setPicker(null); }}
        />
      )}
      <div className={`toast${toast ? ' show' : ''}${toast?.err ? ' err' : ''}`}>{toast?.msg}</div>
    </div>
  );
}
