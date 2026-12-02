import { useEffect, useState } from 'react';
import { api, uploadImage } from '../lib/api.js';

export default function ImagePicker({ onClose, notify }) {
  const [files, setFiles] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api('GET', '/api/uploads').then(setFiles).catch((e) => notify(e.message, true)); }, [notify]);

  const upload = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try { const url = await uploadImage(f); notify('Uploaded'); onClose(url); } catch (err) { notify(err.message, true); } finally { setBusy(false); }
  };

  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose(null)}>
      <div className="modal-card">
        <div className="modal-head">
          <h2>Choose an image</h2>
          <button className="x" aria-label="Close" onClick={() => onClose(null)}>×</button>
        </div>
        <label className="btn primary upload-btn">
          {busy ? 'Uploading…' : 'Upload new image'}
          <input type="file" accept="image/*" hidden onChange={upload} />
        </label>
        <div className="lib-grid">
          {!files && <p className="muted">Loading…</p>}
          {files?.map((f) => (
            <div key={f.name} className="lib pick" onClick={() => onClose(f.url)}>
              <img src={f.url} alt={f.name} loading="lazy" />
              <div className="meta"><span>{f.name}</span></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
