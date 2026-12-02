// Reusable form pieces for the admin page

export function TextField({ label, value, onChange, type = 'text', textarea, rows = 4, placeholder, full }) {
  return (
    <label style={full ? { gridColumn: '1 / -1' } : undefined}>
      {label}
      {textarea ? (
        <textarea rows={rows} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type={type} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

export function SelectField({ label, value, options, onChange }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(options).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

export function Panel({ title, desc, children }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {desc && <p className="muted">{desc}</p>}
      {children}
    </section>
  );
}

export function ImageField({ label, value, onPick }) {
  return (
    <div>
      <label>{label}</label>
      <div className="imgfield" style={{ marginTop: 6 }}>
        {value ? <img src={value} alt="" /> : <div className="img-empty">No image</div>}
        <button type="button" className="btn" onClick={onPick}>Change image</button>
      </div>
    </div>
  );
}

const moveItem = (arr, i, d) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const copy = [...arr];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
};
export { moveItem };

/**
 * Editable list of objects, e.g. skills or jobs.
 * fields: [{ key, label, type?: 'text'|'textarea'|'range'|'url'|'email', full? }]
 */
export function ListEditor({ items, fields, onChange, makeNew, addLabel }) {
  const setField = (i, key, val) => onChange(items.map((it, j) => (j === i ? { ...it, [key]: val } : it)));
  return (
    <div>
      {items.map((item, i) => (
        <div className="list-item" key={i}>
          <div className="row" style={{ margin: 0 }}>
            {fields.map((f) =>
              f.type === 'range' ? (
                <label key={f.key}>
                  {f.label} <b>{item[f.key] ?? 0}%</b>
                  <input type="range" min="0" max="100" value={item[f.key] ?? 0} onChange={(e) => setField(i, f.key, Number(e.target.value))} />
                </label>
              ) : (
                <TextField
                  key={f.key}
                  label={f.label}
                  type={f.type === 'textarea' ? 'text' : f.type || 'text'}
                  textarea={f.type === 'textarea'}
                  rows={f.rows}
                  full={f.full}
                  placeholder={f.placeholder}
                  value={item[f.key]}
                  onChange={(v) => setField(i, f.key, v)}
                />
              ),
            )}
          </div>
          <div className="list-tools">
            <button type="button" className="btn sm" title="Move up" onClick={() => onChange(moveItem(items, i, -1))}>↑</button>
            <button type="button" className="btn sm" title="Move down" onClick={() => onChange(moveItem(items, i, 1))}>↓</button>
            <button type="button" className="btn sm danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>Delete</button>
          </div>
        </div>
      ))}
      <button type="button" className="btn" onClick={() => onChange([...items, makeNew()])}>+ {addLabel}</button>
    </div>
  );
}

/** Editable list of plain strings (paragraphs, phone numbers) */
export function StringList({ values, onChange, label, addLabel, multiline }) {
  return (
    <ListEditor
      items={values.map((v) => ({ v }))}
      fields={[{ key: 'v', label, type: multiline ? 'textarea' : 'text', rows: 5, full: true }]}
      onChange={(list) => onChange(list.map((o) => o.v))}
      makeNew={() => ({ v: '' })}
      addLabel={addLabel}
    />
  );
}
