'use strict';
/* Hüter – Oberfläche (reines JavaScript, kein Framework) */

const EMBLEM = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#070b12" stroke="#9fb4cf" stroke-width="2"/><circle cx="32" cy="32" r="25" fill="none" stroke="#134a7c" stroke-width="1.5"/><path d="M32 9c-9 0-15 7-15 18v15c0 6 6 10 15 12 9-2 15-6 15-12V27C47 16 41 9 32 9z" fill="#1f6fb5" stroke="#9fb4cf" stroke-width="1.5"/><path d="M30.2 15h3.6v26h-3.6z" fill="#e3ebf7"/><path d="M30.2 15L32 11l1.8 4z" fill="#e3ebf7"/><path d="M24 34h16v3.2H24z" fill="#070b12"/><path d="M30.5 37.2h3V46h-3z" fill="#070b12"/></svg>';

const state = { me: null, data: {}, pub: { name: 'Hüter', untertitel: 'Hüter des Jedi-Ordens' } };

/* ---------- Helfer ---------- */
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return e;
}
function svgEl(markup, cls) {
  const d = document.createElement('div');
  d.innerHTML = markup; // konstante Markup-Strings, keine Nutzerdaten
  const s = d.firstChild;
  if (cls) s.setAttribute('class', cls);
  return s;
}
const slug = (s) => String(s).toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const badge = (t) => (t ? h('span', { class: 'badge b-' + slug(t) }, t) : '');
const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('de-DE') : '–');
const fmtTime = (d) => (d ? new Date(d).toLocaleString('de-DE') : '–');
const today = () => new Date().toISOString().slice(0, 10);

async function api(method, url, body) {
  const sends = method === 'POST' || method === 'PUT'; // der Server verlangt bei POST/PUT immer JSON (auch Abmelden ohne Inhalt)
  const r = await fetch(url, {
    method, credentials: 'same-origin',
    headers: body || sends ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : (sends ? '{}' : undefined),
  });
  let data = null;
  try { data = await r.json(); } catch { /* leer */ }
  if (!r.ok) {
    if (r.status === 401 && state.me) { state.me = null; render(); }
    if (r.status === 403 && data && data.code === 'must_change' && state.me && !state.me.mustChange) { state.me.mustChange = true; render(); }
    throw new Error((data && data.error) || 'Fehler ' + r.status);
  }
  return data;
}

function toast(msg, err) {
  let box = document.querySelector('.toasts');
  if (!box) { box = h('div', { class: 'toasts' }); document.body.append(box); }
  const t = h('div', { class: 'toast' + (err ? ' err' : '') }, msg);
  box.append(t);
  setTimeout(() => t.remove(), 3800);
}
const fail = (e) => toast(e.message, true);

function confirmBox(text, onYes) {
  openModal('Bestätigung', h('p', null, text), [
    h('button', { class: 'btn ghost', onclick: closeModal }, 'Abbrechen'),
    h('button', { class: 'btn danger', onclick: () => { closeModal(); onYes(); } }, 'Ja, löschen'),
  ]);
}

/* ---------- Modal ---------- */
function closeModal() { document.querySelector('.overlay')?.remove(); }
function openModal(title, body, buttons) {
  closeModal();
  const ov = h('div', { class: 'overlay', onmousedown: (e) => { if (e.target === ov) closeModal(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-label': title },
      h('header', null, h('h2', null, title), h('button', { class: 'x', onclick: closeModal, 'aria-label': 'Schließen' }, '×')),
      h('div', { class: 'body' }, body),
      buttons && buttons.length ? h('footer', null, buttons) : null));
  document.body.append(ov);
  return ov;
}

/* Formular-Dialog. fields: {name,label,type,options,full,required,list} */
function formModal({ title, fields, values = {}, submitLabel = 'Speichern', onSubmit, extraButtons = [] }) {
  const inputs = {};
  const grid = h('div', { class: 'formgrid' });
  for (const f of fields) {
    let input;
    const val = values[f.name] ?? f.default ?? '';
    if (f.type === 'textarea') {
      input = h('textarea', { name: f.name }); input.value = val;
    } else if (f.type === 'select') {
      input = h('select', { name: f.name }, (f.options || []).map((o) => {
        const ov = typeof o === 'object' ? o.v : o;
        const ol = typeof o === 'object' ? o.l : o;
        return h('option', { value: ov }, ol);
      }));
      input.value = val;
      if (input.value !== String(val) && input.options.length) input.selectedIndex = 0;
    } else if (f.type === 'checks') {
      const chosen = new Set(Array.isArray(val) ? val : []);
      input = h('div', { class: 'checks' }, (f.options || []).length
        ? f.options.map((o) => h('label', null, h('input', { type: 'checkbox', value: o.v, checked: chosen.has(o.v) || null }), o.l))
        : h('span', { class: 'muted' }, 'Noch keine Einträge vorhanden.'));
    } else {
      input = h('input', { name: f.name, type: f.type || 'text', autocomplete: 'off', list: f.datalist ? 'dl-' + f.name : null });
      input.value = val;
    }
    if (f.required && f.type !== 'checks') input.required = true;
    if (f.disabled) input.disabled = true;
    inputs[f.name] = { input, f };
    grid.append(h('label', { class: 'f' + (f.full ? ' full' : '') }, h('span', null, f.label + (f.required ? ' *' : '')), input,
      f.datalist ? h('datalist', { id: 'dl-' + f.name }, f.datalist.map((o) => h('option', { value: o }))) : null));
  }
  const form = h('form', { novalidate: false }, grid);
  const collect = () => {
    const out = {};
    for (const [name, { input, f }] of Object.entries(inputs)) {
      out[name] = f.type === 'checks' ? [...input.querySelectorAll('input:checked')].map((c) => c.value) : input.value;
    }
    return out;
  };
  const submit = async () => {
    if (!form.reportValidity()) return;
    try { await onSubmit(collect()); closeModal(); } catch (e) { fail(e); }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  openModal(title, form, [
    ...extraButtons,
    h('button', { class: 'btn ghost', type: 'button', onclick: closeModal }, 'Abbrechen'),
    h('button', { class: 'btn', type: 'button', onclick: submit }, submitLabel),
  ]);
  setTimeout(() => form.querySelector('input,select,textarea')?.focus(), 30);
}


/* ---------- Daten ---------- */
const COLLECTIONS = ['einsaetze', 'kodex', 'hueter', 'ausbildungen', 'ankuendigungen'];
async function loadAll() {
  const results = await Promise.all(COLLECTIONS.map((c) => api('GET', '/api/' + c)));
  COLLECTIONS.forEach((c, i) => { state.data[c] = results[i]; });
}
async function reload(view) { await loadAll(); renderView(view); }
const can = (col, what) => !!state.me?.perms?.[col]?.[what];
// Standard-Sortierung überall: höchster Rang zuerst, innerhalb eines Rangs nach Name
const rankIdx = (list, r) => list.indexOf(r);
const hSort = (a, b) => rankIdx(state.me.enums.hueterRang, b.rang) - rankIdx(state.me.enums.hueterRang, a.rang) || a.name.localeCompare(b.name, 'de');

/* ---------- Tabellen-Baustein ---------- */
function table(cols, rows, onRow, emptyText) {
  if (!rows.length) return h('div', { class: 'tablewrap' }, h('div', { class: 'empty' }, emptyText || 'Keine Einträge vorhanden.'));
  return h('div', { class: 'tablewrap' }, h('table', null,
    h('thead', null, h('tr', null, cols.map((c) => h('th', null, c.label)))),
    h('tbody', null, rows.map((r) => h('tr', { class: onRow ? 'click' : null, onclick: onRow ? () => onRow(r) : null },
      cols.map((c) => h('td', { class: c.cls }, c.get(r))))))));
}
function searchBar({ placeholder, onChange, filter, newBtn }) {
  const q = h('input', { class: 'grow', type: 'search', placeholder: placeholder || 'Suchen …', oninput: () => onChange(q.value, sel?.value) });
  const sel = filter ? h('select', { style: 'width:auto', onchange: () => onChange(q.value, sel.value) },
    h('option', { value: '' }, filter.label), filter.options.map((o) => h('option', { value: o }, o))) : null;
  return h('div', { class: 'toolbar' }, q, sel, newBtn);
}
const matches = (obj, q, keys) => !q || keys.some((k) => String(obj[k] ?? '').toLowerCase().includes(q.toLowerCase()));
function pageHead(title, sub, right) {
  return h('div', { class: 'pagehead' }, h('div', null, h('h1', null, title), sub ? h('p', null, sub) : null), right);
}
function detail(rows) {
  return h('dl', { class: 'kv' }, rows.filter((r) => r).map(([k, v]) => [h('dt', null, k), h('dd', null, v || '–')]));
}
function metaLine(r) {
  return h('p', { class: 'muted', style: 'font-size:12px;margin:0' },
    `Angelegt ${fmtTime(r.created)}${r.createdBy ? ' von ' + r.createdBy : ''}` + (r.updated ? ` · Zuletzt bearbeitet ${fmtTime(r.updated)} von ${r.updatedBy}` : ''));
}
function delBtn(col, rec, label, view) {
  return can(col, 'del') ? h('button', { class: 'btn danger', onclick: () => confirmBox(`„${label}“ wirklich löschen?`, async () => {
    try { await api('DELETE', `/api/${col}/${rec.id}`); toast('Gelöscht'); await reload(view); } catch (e) { fail(e); }
  }) }, 'Löschen') : null;
}
function editBtn(col, fn) { return can(col, 'update') ? h('button', { class: 'btn', onclick: fn }, 'Bearbeiten') : null; }

/* ================================================================== */
/* Ansichten                                                           */
/* ================================================================== */
const VIEWS = {};
const OPEN_STATUS = ['Geplant', 'Laufend'];

/* ---------- Start ---------- */
VIEWS.start = () => {
  const d = state.data, s = state.me.settings;
  const urgent = d.einsaetze.filter((e) => e.prioritaet === 'Dringend' && OPEN_STATUS.includes(e.status));
  const stats = [
    ['Laufende Einsätze', d.einsaetze.filter((e) => e.status === 'Laufend').length],
    ['Geplante Einsätze', d.einsaetze.filter((e) => e.status === 'Geplant').length],
    ['Dringend', urgent.length],
    ['Hüter im Dienst', d.hueter.filter((w) => w.status === 'Im Dienst').length],
    ['Geplante Ausbildungen', d.ausbildungen.filter((a) => a.status === 'Geplant').length],
  ];
  const latest = [...d.einsaetze].sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 6);
  const anns = [...d.ankuendigungen].sort((a, b) => (b.created || '').localeCompare(a.created || ''));

  const annForm = () => formModal({
    title: 'Neue Ankündigung', fields: [{ name: 'titel', label: 'Titel', required: true, full: true }, { name: 'text', label: 'Text', type: 'textarea', full: true }],
    onSubmit: async (v) => { await api('POST', '/api/ankuendigungen', v); toast('Ankündigung veröffentlicht'); await reload('start'); },
  });

  return h('div', null,
    pageHead('Start', `Angemeldet als ${state.me.displayName} · ${state.me.label}`),
    h('div', { class: 'banner' }, h('h2', null, s.name), h('p', { style: 'margin:0' }, s.willkommen || s.untertitel)),
    h('div', { class: 'grid stats' }, stats.map(([l, v]) => h('div', { class: 'card stat' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l)))),
    h('div', { class: 'grid cols2' },
      h('div', { class: 'card' }, h('h3', null, 'Neueste Einsatzberichte'),
        latest.length ? table([
          { label: 'Aktenzeichen', cls: 'mono', get: (e) => e.aktenzeichen }, { label: 'Titel', get: (e) => e.titel },
          { label: 'Priorität', get: (e) => badge(e.prioritaet) }, { label: 'Status', get: (e) => badge(e.status) },
        ], latest, () => go('einsaetze')) : h('div', { class: 'empty' }, 'Noch keine Einsatzberichte angelegt.')),
      h('div', { class: 'grid' },
        h('div', { class: 'card' }, h('h3', null, 'Dringende Einsätze'),
          urgent.length ? h('ul', { class: 'list' }, urgent.map((e) => h('li', null, h('span', null, e.titel, h('br'), h('small', { class: 'muted' }, [e.art, e.ort].filter(Boolean).join(' · '))), badge(e.status))))
            : h('div', { class: 'muted' }, 'Aktuell gibt es keine dringenden Einsätze.')),
        h('div', { class: 'card ann' }, h('h3', null, 'Ankündigungen'),
          can('ankuendigungen', 'create') ? h('p', null, h('button', { class: 'btn sm', onclick: annForm }, '+ Neue Ankündigung')) : null,
          anns.length ? h('ul', { class: 'list' }, anns.slice(0, 5).map((a) => h('li', null,
            h('div', null, h('h4', null, a.titel), h('p', null, a.text), h('small', null, `${fmtDate(a.created)} · ${a.createdBy || ''}`)),
            can('ankuendigungen', 'del') ? h('button', { class: 'btn danger sm', onclick: () => confirmBox('Ankündigung löschen?', async () => {
              try { await api('DELETE', '/api/ankuendigungen/' + a.id); await reload('start'); } catch (e) { fail(e); }
            }) }, '×') : null)))
            : h('div', { class: 'muted' }, 'Keine Ankündigungen.')))));
};

/* ---------- Einsatzberichte ---------- */
function einsatzFields() {
  const E = state.me.enums;
  return [
    { name: 'titel', label: 'Titel des Einsatzes', required: true, full: true },
    { name: 'art', label: 'Art', type: 'select', options: E.einsatzArt },
    { name: 'prioritaet', label: 'Priorität', type: 'select', options: E.prioritaet, default: 'Normal' },
    { name: 'status', label: 'Status', type: 'select', options: E.einsatzStatus },
    { name: 'datum', label: 'Datum', type: 'date', default: today() },
    { name: 'ort', label: 'Ort' },
    { name: 'leitung', label: 'Verantwortlicher Hüter', default: state.me.displayName },
    { name: 'beschreibung', label: 'Beschreibung / Verlauf', type: 'textarea', full: true },
    { name: 'ergebnis', label: 'Ergebnis', type: 'textarea', full: true },
  ];
}
function openEinsatz(e) {
  openModal(`Einsatz ${e.aktenzeichen}`, h('div', null,
    detail([['Titel', e.titel], ['Art', e.art], ['Priorität', badge(e.prioritaet)], ['Status', badge(e.status)], ['Datum', fmtDate(e.datum)],
      ['Ort', e.ort], ['Verantwortlich', e.leitung], ['Beschreibung', e.beschreibung], ['Ergebnis', e.ergebnis]]),
    metaLine(e)),
  [delBtn('einsaetze', e, e.aktenzeichen, 'einsaetze'),
    editBtn('einsaetze', () => formModal({ title: `Einsatz ${e.aktenzeichen} bearbeiten`, fields: einsatzFields(), values: e,
      onSubmit: async (v) => { await api('PUT', '/api/einsaetze/' + e.id, v); toast('Einsatz gespeichert'); await reload('einsaetze'); } }))]);
}
VIEWS.einsaetze = () => {
  const E = state.me.enums;
  const holder = h('div');
  const draw = (q = '', st = '') => {
    const rows = [...state.data.einsaetze].filter((e) => (!st || e.status === st) && matches(e, q, ['aktenzeichen', 'titel', 'art', 'ort', 'leitung']))
      .sort((a, b) => (b.aktenzeichen || '').localeCompare(a.aktenzeichen || ''));
    holder.replaceChildren(table([
      { label: 'Aktenzeichen', cls: 'mono', get: (e) => e.aktenzeichen }, { label: 'Titel', get: (e) => e.titel }, { label: 'Art', get: (e) => e.art },
      { label: 'Priorität', get: (e) => badge(e.prioritaet) }, { label: 'Status', get: (e) => badge(e.status) },
      { label: 'Datum', get: (e) => fmtDate(e.datum) }, { label: 'Verantwortlich', get: (e) => e.leitung },
    ], rows, openEinsatz, 'Keine Einsatzberichte gefunden.'));
  };
  const el = h('div', null,
    pageHead('Einsatzberichte', 'Schutzaufträge, Patrouillen und Einsätze der Hüter'),
    searchBar({ placeholder: 'Aktenzeichen, Titel, Ort …', onChange: draw, filter: { label: 'Alle Status', options: E.einsatzStatus },
      newBtn: can('einsaetze', 'create') ? h('button', { class: 'btn', onclick: () => formModal({ title: 'Neuer Einsatzbericht', fields: einsatzFields(), submitLabel: 'Bericht anlegen',
        onSubmit: async (v) => { const r = await api('POST', '/api/einsaetze', v); toast('Einsatz ' + r.aktenzeichen + ' angelegt'); await reload('einsaetze'); } }) }, '+ Neuer Bericht') : null }),
    holder);
  draw();
  return el;
};

/* ---------- Kodex der Hüter ---------- */
function kodexFields() {
  const cats = [...new Set(state.data.kodex.map((r) => r.kategorie).filter(Boolean))];
  return [
    { name: 'nummer', label: 'Nummer / Paragraph', required: true }, { name: 'kategorie', label: 'Kategorie', datalist: cats },
    { name: 'titel', label: 'Titel', required: true, full: true },
    { name: 'text', label: 'Wortlaut', type: 'textarea', full: true },
  ];
}
VIEWS.kodex = () => {
  const holder = h('div');
  const draw = (q = '') => {
    const rows = state.data.kodex.filter((r) => matches(r, q, ['nummer', 'titel', 'text', 'kategorie']));
    holder.replaceChildren();
    if (!rows.length) { holder.append(h('div', { class: 'tablewrap' }, h('div', { class: 'empty' }, state.data.kodex.length ? 'Nichts gefunden.' : 'Der Kodex ist noch leer.'))); return; }
    const groups = {};
    rows.forEach((r) => { (groups[r.kategorie || 'Allgemein'] ||= []).push(r); });
    for (const cat of Object.keys(groups).sort()) {
      holder.append(h('div', { class: 'catname' }, cat));
      groups[cat].sort((a, b) => a.nummer.localeCompare(b.nummer, 'de', { numeric: true })).forEach((r) => holder.append(
        h('div', { class: 'rule' },
          h('div', { class: 'rh' }, h('span', { class: 'mono' }, r.nummer), h('h3', null, r.titel)),
          h('div', { style: 'white-space:pre-wrap' }, r.text || ''),
          (can('kodex', 'update') || can('kodex', 'del')) ? h('div', { style: 'margin-top:10px;display:flex;gap:8px' },
            editBtn('kodex', () => formModal({ title: 'Eintrag bearbeiten', fields: kodexFields(), values: r,
              onSubmit: async (v) => { await api('PUT', '/api/kodex/' + r.id, v); toast('Eintrag gespeichert'); await reload('kodex'); } })),
            delBtn('kodex', r, `${r.nummer} – ${r.titel}`, 'kodex')) : null)));
    }
  };
  const el = h('div', null,
    pageHead('Kodex der Hüter', 'Aufgaben, Pflichten und Dienstregeln der Hüter'),
    searchBar({ placeholder: 'Kodex durchsuchen …', onChange: draw,
      newBtn: can('kodex', 'create') ? h('button', { class: 'btn', onclick: () => formModal({ title: 'Neuer Eintrag', fields: kodexFields(), submitLabel: 'Anlegen',
        onSubmit: async (v) => { await api('POST', '/api/kodex', v); toast('Eintrag angelegt'); await reload('kodex'); } }) }, '+ Neuer Eintrag') : null }),
    holder);
  draw();
  return el;
};

/* ---------- Ausbildungs-Zuordnung (gemeinsam für Register und Ausbildungen) ---------- */
const isDone = (a, wid) => !!(a.abschluesse && a.abschluesse[wid]);
function trainStats(wid) {
  const mine = state.data.ausbildungen.filter((a) => (a.teilnehmer || []).includes(wid));
  return { total: mine.length, done: mine.filter((a) => isDone(a, wid)).length };
}
async function ausbAction(aid, wid, action, datum, reopen) {
  try {
    await api('POST', `/api/ausbildungen/${aid}/teilnehmer`, { hueterId: wid, action, datum });
    await loadAll(); renderView(); reopen();
  } catch (e) { fail(e); }
}
function markDone(aid, wid, reopen) {
  formModal({ title: 'Als erledigt markieren', submitLabel: 'Erledigt',
    fields: [{ name: 'datum', label: 'Erledigt am', type: 'date', default: today(), required: true, full: true }],
    onSubmit: async (v) => {
      await api('POST', `/api/ausbildungen/${aid}/teilnehmer`, { hueterId: wid, action: 'erledigt', datum: v.datum });
      await loadAll(); renderView(); setTimeout(reopen, 0); // das Formular schließt sich danach selbst
    } });
}
const doneBadge = (a, wid) => (isDone(a, wid) ? h('span', { class: 'badge b-erledigt' }, 'Erledigt am ' + fmtDate(a.abschluesse[wid].datum)) : h('span', { class: 'badge b-offen' }, 'Offen'));
function addPicker(label, options, onAdd) {
  const sel = h('select', null, options.map((o) => h('option', { value: o.v }, o.l)));
  return h('div', { class: 'inline-add' }, sel, h('button', { class: 'btn sm', onclick: () => sel.value && onAdd(sel.value) }, label));
}

/* ---------- Hüter-Register ---------- */
function hueterFields(w) {
  const E = state.me.enums;
  const linked = !!(w && w.userId);
  return [
    { name: 'name', label: linked ? 'Name (automatisch aus Personal)' : 'Name', required: true, full: true, disabled: linked },
    { name: 'rang', label: linked ? 'Rang (automatisch aus Personal)' : 'Rang', type: 'select', options: E.hueterRang, disabled: linked },
    { name: 'status', label: 'Status', type: 'select', options: E.hueterStatus },
    { name: 'einheit', label: 'Einheit / Posten' }, { name: 'eintritt', label: 'Eintrittsdatum', type: 'date' },
    { name: 'notizen', label: 'Notizen', type: 'textarea', full: true },
  ];
}
function openHueter(w) {
  const reopen = () => { const f = state.data.hueter.find((x) => x.id === w.id); if (f) openHueter(f); else closeModal(); };
  const canEdit = can('ausbildungen', 'update');
  const mine = state.data.ausbildungen.filter((a) => (a.teilnehmer || []).includes(w.id)).sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
  const st = trainStats(w.id);
  const avail = state.data.ausbildungen.filter((a) => !(a.teilnehmer || []).includes(w.id) && a.status !== 'Abgesagt');

  const trainings = h('div', null,
    h('h3', { class: 'sub' }, `Ausbildungen (${st.done} von ${st.total} erledigt)`),
    mine.length ? table([
      { label: 'Ausbildung', get: (a) => a.titel }, { label: 'Datum', get: (a) => fmtDate(a.datum) }, { label: 'Stand', get: (a) => doneBadge(a, w.id) },
      canEdit ? { label: '', get: (a) => h('div', { class: 'actions' },
        isDone(a, w.id) ? h('button', { class: 'btn ghost sm', onclick: () => ausbAction(a.id, w.id, 'zurueck', null, reopen) }, 'Zurücksetzen')
          : h('button', { class: 'btn sm', onclick: () => markDone(a.id, w.id, reopen) }, 'Erledigt'),
        h('button', { class: 'btn danger sm', onclick: () => ausbAction(a.id, w.id, 'remove', null, reopen), title: 'Ausbildung von diesem Hüter entfernen' }, '×')) } : null,
    ].filter(Boolean), mine) : h('div', { class: 'muted' }, 'Diesem Hüter sind noch keine Ausbildungen zugeordnet.'),
    canEdit && avail.length ? addPicker('+ Ausbildung hinzufügen', [{ v: '', l: '— Ausbildung wählen —' }, ...avail.map((a) => ({ v: a.id, l: `${a.titel} (${fmtDate(a.datum)})` }))],
      (aid) => ausbAction(aid, w.id, 'add', null, reopen)) : null);

  openModal(w.name, h('div', null,
    detail([['Rang', w.rang], ['Status', badge(w.status)], ['Einheit', w.einheit], ['Eintritt', fmtDate(w.eintritt)], ['Notizen', w.notizen],
      w.userId ? ['Konto', 'Verknüpft mit dem Personal. Name und Rang werden automatisch übernommen.'] : null]),
    trainings, h('div', { style: 'margin-top:14px' }, metaLine(w))),
  [w.userId ? null : delBtn('hueter', w, w.name, 'hueter'),
    editBtn('hueter', () => formModal({ title: 'Hüter bearbeiten', fields: hueterFields(w), values: w,
      onSubmit: async (v) => { await api('PUT', '/api/hueter/' + w.id, v); toast('Hüter gespeichert'); await reload('hueter'); } }))]);
}
VIEWS.hueter = () => {
  const holder = h('div');
  const draw = (q = '', st = '') => {
    const rows = state.data.hueter.filter((w) => (!st || w.status === st) && matches(w, q, ['name', 'rang', 'einheit'])).sort(hSort);
    holder.replaceChildren(table([
      { label: 'Name', get: (w) => w.name }, { label: 'Rang', get: (w) => w.rang },
      { label: 'Einheit', get: (w) => w.einheit }, { label: 'Status', get: (w) => badge(w.status) }, { label: 'Eintritt', get: (w) => fmtDate(w.eintritt) },
      { label: 'Ausbildungen', get: (w) => { const s = trainStats(w.id); return s.total ? `${s.done}/${s.total} erledigt` : '–'; } },
    ], rows, openHueter, 'Keine Hüter gefunden.'));
  };
  const el = h('div', null,
    pageHead('Hüter-Register', 'Alle Hüter mit Rang und Dienststatus. Neue Konten erscheinen hier automatisch.'),
    searchBar({ placeholder: 'Name, Rang, Einheit …', onChange: draw, filter: { label: 'Alle Status', options: state.me.enums.hueterStatus },
      newBtn: can('hueter', 'create') ? h('button', { class: 'btn', onclick: () => formModal({ title: 'Hüter eintragen', fields: hueterFields(), submitLabel: 'Eintragen',
        onSubmit: async (v) => { await api('POST', '/api/hueter', v); toast('Hüter eingetragen'); await reload('hueter'); } }) }, '+ Hüter eintragen') : null }),
    holder);
  draw();
  return el;
};

/* ---------- Ausbildungen ---------- */
function ausbFields() {
  return [
    { name: 'titel', label: 'Titel', required: true, full: true }, { name: 'ausbilder', label: 'Ausbilder (Instructor)' },
    { name: 'datum', label: 'Datum', type: 'date', default: today() }, { name: 'ort', label: 'Ort' },
    { name: 'status', label: 'Status', type: 'select', options: state.me.enums.ausbStatus },
    { name: 'beschreibung', label: 'Inhalt / Beschreibung', type: 'textarea', full: true },
    { name: 'teilnehmer', label: 'Teilnehmer (aus Hüter-Register)', type: 'checks', full: true, options: [...state.data.hueter].sort(hSort).map((w) => ({ v: w.id, l: `${w.name} (${w.rang})` })) },
  ];
}
function openAusb(a) {
  const reopen = () => { const x = state.data.ausbildungen.find((y) => y.id === a.id); if (x) openAusb(x); else closeModal(); };
  const canEdit = can('ausbildungen', 'update');
  const members = (a.teilnehmer || []).map((id) => state.data.hueter.find((w) => w.id === id)).filter(Boolean).sort(hSort);
  const doneCount = members.filter((w) => isDone(a, w.id)).length;
  const avail = state.data.hueter.filter((w) => !(a.teilnehmer || []).includes(w.id)).sort(hSort);
  openModal(a.titel, h('div', null,
    detail([['Status', badge(a.status)], ['Datum', fmtDate(a.datum)], ['Ausbilder', a.ausbilder], ['Ort', a.ort], ['Inhalt', a.beschreibung]]),
    h('h3', { class: 'sub' }, `Teilnehmer (${doneCount} von ${members.length} erledigt)`),
    members.length ? table([
      { label: 'Hüter', get: (w) => w.name }, { label: 'Rang', get: (w) => w.rang }, { label: 'Stand', get: (w) => doneBadge(a, w.id) },
      canEdit ? { label: '', get: (w) => h('div', { class: 'actions' },
        isDone(a, w.id) ? h('button', { class: 'btn ghost sm', onclick: () => ausbAction(a.id, w.id, 'zurueck', null, reopen) }, 'Zurücksetzen')
          : h('button', { class: 'btn sm', onclick: () => markDone(a.id, w.id, reopen) }, 'Erledigt'),
        h('button', { class: 'btn danger sm', onclick: () => ausbAction(a.id, w.id, 'remove', null, reopen), title: 'Teilnehmer entfernen' }, '×')) } : null,
    ].filter(Boolean), members) : h('div', { class: 'muted' }, 'Noch keine Teilnehmer zugeordnet.'),
    canEdit && avail.length ? addPicker('+ Hüter hinzufügen', [{ v: '', l: '— Hüter wählen —' }, ...avail.map((w) => ({ v: w.id, l: `${w.name} (${w.rang})` }))],
      (wid) => ausbAction(a.id, wid, 'add', null, reopen)) : null,
    h('div', { style: 'margin-top:14px' }, metaLine(a))),
  [delBtn('ausbildungen', a, a.titel, 'ausbildungen'),
    editBtn('ausbildungen', () => formModal({ title: 'Ausbildung bearbeiten', fields: ausbFields(), values: a,
      onSubmit: async (v) => { await api('PUT', '/api/ausbildungen/' + a.id, v); toast('Ausbildung gespeichert'); await reload('ausbildungen'); } }))]);
}
VIEWS.ausbildungen = () => {
  const holder = h('div');
  const draw = (q = '', st = '') => {
    const rows = state.data.ausbildungen.filter((a) => (!st || a.status === st) && matches(a, q, ['titel', 'ausbilder', 'ort'])).sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
    holder.replaceChildren(table([
      { label: 'Titel', get: (a) => a.titel }, { label: 'Datum', get: (a) => fmtDate(a.datum) }, { label: 'Ausbilder', get: (a) => a.ausbilder },
      { label: 'Ort', get: (a) => a.ort },
      { label: 'Erledigt', get: (a) => { const t = (a.teilnehmer || []).filter((id) => state.data.hueter.some((w) => w.id === id)); return t.length ? `${t.filter((id) => isDone(a, id)).length}/${t.length}` : '–'; } },
      { label: 'Status', get: (a) => badge(a.status) },
    ], rows, openAusb, 'Keine Ausbildungen gefunden.'));
  };
  const el = h('div', null,
    pageHead('Ausbildungen', 'Schulungen der Hüter. Instructor und höher legen sie an und haken sie ab.'),
    searchBar({ placeholder: 'Titel, Ausbilder …', onChange: draw, filter: { label: 'Alle Status', options: state.me.enums.ausbStatus },
      newBtn: can('ausbildungen', 'create') ? h('button', { class: 'btn', onclick: () => formModal({ title: 'Neue Ausbildung', fields: ausbFields(), submitLabel: 'Anlegen',
        onSubmit: async (v) => { await api('POST', '/api/ausbildungen', v); toast('Ausbildung angelegt'); await reload('ausbildungen'); } }) }, '+ Neue Ausbildung') : null }),
    holder);
  draw();
  return el;
};

/* ---------- Personal (Konten) ---------- */
VIEWS.personal = () => {
  const holder = h('div');
  const logHolder = h('div');
  // einstellbar sind nur die Stufen 1–6 (bis Hüter Leitung) und nur unterhalb der eigenen Stufe; 7 = Owner Konto, 8 = Mace Windu
  const levelOpts = Object.entries(state.me.levels).filter(([k]) => Number(k) <= 6 && Number(k) < state.me.level).map(([k, l]) => ({ v: k, l }));
  const mayTouch = (u) => u.level < 8 && (u.id === state.me.id || u.level < state.me.level);

  const load = async () => {
    try {
      const users = await api('GET', '/api/users');
      holder.replaceChildren(table([
        { label: 'Benutzer', get: (u) => u.username, cls: 'mono' }, { label: 'Anzeigename', get: (u) => u.displayName },
        { label: 'Rang', get: (u) => u.label },
        { label: 'Art', get: (u) => badge(u.hub ? 'Hub' : 'Lokal') },
        { label: 'Status', get: (u) => badge(!u.active ? 'Gesperrt' : u.hubBlocked ? 'Vom Hub gesperrt' : 'Aktiv') }, { label: 'Letzter Login', get: (u) => fmtTime(u.lastLogin) },
      ], [...users].sort((a, b) => b.level - a.level || a.displayName.localeCompare(b.displayName, 'de')), (u) => openUser(u), 'Keine Konten.'));
      const log = await api('GET', '/api/log');
      logHolder.replaceChildren(log.length ? table([{ label: 'Zeit', get: (l) => fmtTime(l.time) }, { label: 'Wer', get: (l) => l.user }, { label: 'Aktion', get: (l) => l.text }], log.slice(0, 60))
        : h('div', { class: 'tablewrap' }, h('div', { class: 'empty' }, 'Noch keine Einträge.')));
    } catch (e) { fail(e); }
  };
  const openUser = (u) => {
    if (u.level >= 8) { toast('Das Mace-Windu-Konto ist unantastbar', true); return; }
    if (!mayTouch(u)) { toast('Keine Berechtigung für dieses Konto', true); return; }
    const isOwner = u.level === 7;
    const locked = isOwner || u.id === state.me.id; // Rang nicht änderbar
    formModal({
      title: 'Konto: ' + u.username, values: { displayName: u.displayName, level: String(u.level), active: u.active ? '1' : '0', password: '' },
      fields: [
        { name: 'displayName', label: u.hub ? 'Anzeigename (kommt vom Hub)' : 'Anzeigename', full: true, disabled: u.hub },
        { name: 'level', label: 'Rang', type: 'select', options: locked ? [{ v: String(u.level), l: state.me.levels[u.level] }] : levelOpts },
        { name: 'active', label: 'Zugang', type: 'select', options: [{ v: '1', l: 'Aktiv' }, { v: '0', l: 'Gesperrt' }] },
        ...(u.hub ? [] : [{ name: 'password', label: 'Neues Startpasswort setzen (leer lassen = unverändert)', type: 'password', full: true }]),
      ],
      onSubmit: async (v) => {
        const body = { level: Number(v.level), active: v.active === '1' };
        if (!u.hub) body.displayName = v.displayName;
        if (v.password) body.password = v.password;
        await api('PUT', '/api/users/' + u.id, body); toast('Konto gespeichert'); await load();
      },
      extraButtons: locked || (u.hub && state.me.level < 7) ? [] : [h('button', { class: 'btn danger', type: 'button', onclick: () => { closeModal(); confirmBox(`Konto „${u.username}“ löschen?` + (u.hub ? ' Es kommt vom Hub und wird bei der nächsten Anmeldung oder Synchronisierung neu angelegt, solange der Hub-Zugang bestehen bleibt.' : ''), async () => {
        try { await api('DELETE', '/api/users/' + u.id); toast('Konto gelöscht'); await load(); } catch (e) { fail(e); }
      }); } }, 'Löschen')],
    });
  };
  const newUser = () => formModal({
    title: 'Neues Konto', submitLabel: 'Konto anlegen', values: { level: '1' },
    fields: [
      { name: 'username', label: 'Benutzername', required: true }, { name: 'displayName', label: 'Anzeigename' },
      { name: 'level', label: 'Rang', type: 'select', options: levelOpts },
      { name: 'password', label: 'Startpasswort (min. 8 Zeichen)', type: 'password', required: true },
    ],
    onSubmit: async (v) => { await api('POST', '/api/users', { ...v, level: Number(v.level) }); toast('Konto angelegt'); await load(); },
  });

  const legend = h('div', { class: 'card', style: 'margin-bottom:18px' }, h('h3', null, 'Ränge und Rechte'),
    h('ul', { class: 'list' },
      [['Hüter', 'Lesen, Einsatzberichte anlegen'], ['Klingen Hüter', '+ Einsatzberichte bearbeiten'],
        ['Instructor', '+ Ausbildungen anlegen, bearbeiten und abhaken'],
        ['Leitungsebene', '+ Hüter-Register, Kodex, Ankündigungen, Personal und Protokoll, Einträge löschen'],
        ['Ordensleitung', 'Kann alles, auch die Seiteneinstellungen'], ['Hüter Leitung', 'Über der Ordensleitung, ebenfalls alle Rechte'],
        ['Owner Konto', 'Über der Hüter Leitung (nicht einstellbar)'], ['Mace Windu', 'Über allem, unantastbar (nicht einstellbar)']].map(([a, b]) => h('li', null, h('strong', null, a), h('span', { class: 'muted' }, b)))));

  load();
  return h('div', null,
    pageHead('Personal', 'Konten der Hüter: wer Zugriff hat und was er darf. Hub-Konten: Name und Passwort kommen vom Jedi Hub, den Rang vergebt ihr hier (neue Hub-Konten starten als Hüter).', h('button', { class: 'btn', onclick: newUser }, '+ Neues Konto')),
    legend, holder,
    h('div', { class: 'catname' }, 'Protokoll'), logHolder);
};

/* ---------- Einstellungen ---------- */
VIEWS.einstellungen = () => {
  const theme = localStorage.getItem('hu_theme') || 'azur';
  const themeSel = h('select', { onchange: () => { localStorage.setItem('hu_theme', themeSel.value); applyTheme(); } },
    [['azur', 'Azur (Standard)'], ['smaragd', 'Smaragd'], ['gold', 'Gold']].map(([v, l]) => h('option', { value: v, selected: v === theme || null }, l)));

  const nameIn = h('input', { value: state.me.displayName });
  const oldPw = h('input', { type: 'password', autocomplete: 'current-password' });
  const newPw = h('input', { type: 'password', autocomplete: 'new-password' });

  const cards = [
    h('div', { class: 'card' }, h('h3', null, 'Darstellung'),
      h('label', { class: 'f' }, h('span', null, 'Farbschema (nur in diesem Browser)'), themeSel)),
    h('div', { class: 'card' }, h('h3', null, 'Mein Konto'),
      h('p', { class: 'muted', style: 'margin-top:0' }, `Benutzername: ${state.me.username} · ${state.me.label}`),
      (state.me.level >= 8 || state.me.hub) ? h('p', { class: 'muted' }, state.me.hub ? 'Der Name dieses Kontos wird im Jedi Hub verwaltet.' : 'Das Mace-Windu-Konto ist unantastbar, der Name ist fest.') : [
        h('label', { class: 'f' }, h('span', null, 'Anzeigename'), nameIn),
        h('button', { class: 'btn', onclick: async () => {
          try { const keep = state.me.settings; state.me = await api('PUT', '/api/profile', { displayName: nameIn.value }); state.me.settings = keep; toast('Name gespeichert'); await loadAll(); render(); } catch (e) { fail(e); }
        } }, 'Namen speichern')]),
    h('div', { class: 'card' }, h('h3', null, 'Passwort ändern'),
      state.me.hub ? h('p', { class: 'muted', style: 'margin-top:0' }, 'Das Passwort gilt im ganzen Jedi Hub und wird dort gespeichert. Ändern geht nur, wenn der Hub erreichbar ist (kann bis zu einer Minute dauern).') : null,
      h('label', { class: 'f' }, h('span', null, 'Aktuelles Passwort'), oldPw),
      h('label', { class: 'f' }, h('span', null, 'Neues Passwort (min. 8 Zeichen)'), newPw),
      h('button', { class: 'btn', onclick: async () => {
        try { await api('POST', '/api/password', { old: oldPw.value, new: newPw.value }); oldPw.value = newPw.value = ''; toast('Passwort geändert'); } catch (e) { fail(e); }
      } }, 'Passwort ändern')),
  ];

  if (state.me.perms.editSettings) {
    const s = state.me.settings;
    const n = h('input', { value: s.name }), u = h('input', { value: s.untertitel }), w = h('textarea'); w.value = s.willkommen || '';
    cards.push(h('div', { class: 'card' }, h('h3', null, 'Seite (Ordensleitung und höher)'),
      h('label', { class: 'f' }, h('span', null, 'Name der Seite'), n),
      h('label', { class: 'f' }, h('span', null, 'Untertitel'), u),
      h('label', { class: 'f' }, h('span', null, 'Begrüßungstext auf der Startseite'), w),
      h('button', { class: 'btn', onclick: async () => {
        try { state.me.settings = await api('PUT', '/api/settings', { name: n.value, untertitel: u.value, willkommen: w.value }); toast('Einstellungen gespeichert'); render(); } catch (e) { fail(e); }
      } }, 'Speichern')));
  }
  return h('div', null, pageHead('Einstellungen', 'Darstellung, Konto und Seite'), h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(320px,1fr));align-items:start' }, cards));
};

/* ================================================================== */
/* Rahmen: Login, Navigation, Router                                   */
/* ================================================================== */
const NAV = [
  { group: 'Allgemein', items: [['start', 'Start', '⌂']] },
  { group: 'Hüter', items: [['einsaetze', 'Einsatzberichte', '⚔'], ['kodex', 'Kodex der Hüter', '❖'], ['hueter', 'Hüter-Register', '⛨'], ['ausbildungen', 'Ausbildungen', '✦']] },
  { group: 'Verwaltung', items: [['personal', 'Personal', '♜', 4], ['einstellungen', 'Einstellungen', '⚙']] },
];

function applyTheme() { document.documentElement.setAttribute('data-theme', localStorage.getItem('hu_theme') || 'azur'); }
function currentView() { const v = location.hash.replace(/^#\/?/, ''); return VIEWS[v] ? v : 'start'; }
function go(v) { location.hash = '#/' + v; }

function renderLogin() {
  const err = h('p', { class: 'err-msg' });
  const user = h('input', { autocomplete: 'username', required: true, autofocus: true });
  const pass = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    try { state.me = await api('POST', '/api/login', { username: user.value, password: pass.value }); if (!state.me.mustChange) await loadAll(); render(); } catch (x) { err.textContent = x.message; }
  } },
  h('label', { class: 'f' }, h('span', null, 'Benutzername'), user), h('label', { class: 'f' }, h('span', null, 'Passwort'), pass), err,
  h('button', { class: 'btn', type: 'submit' }, 'Eintreten'));
  return h('div', { class: 'login' }, h('div', { class: 'box' }, svgEl(EMBLEM), h('h1', null, state.pub.name), h('p', { class: 'sub' }, state.pub.untertitel), form,
    state.pub.hubUrl ? h('p', { style: 'margin:18px 0 0' }, h('a', { href: state.pub.hubUrl }, 'Anmeldung über den Jedi Hub')) : null));
}

/* Startpasswort / Einmal-Passwort: erst ein eigenes Passwort wählen, dann geht es weiter */
function renderForcedPassword() {
  const err = h('p', { class: 'err-msg' });
  const old = h('input', { type: 'password', autocomplete: 'current-password', required: true, autofocus: true });
  const n1 = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 8 });
  const n2 = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 8 });
  const btn = h('button', { class: 'btn', type: 'submit' }, 'Passwort speichern');
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    if (n1.value !== n2.value) { err.textContent = 'Die beiden neuen Passwörter sind nicht gleich.'; return; }
    btn.disabled = true; btn.textContent = 'Bitte warten …';
    try { state.me = await api('POST', '/api/password', { old: old.value, new: n1.value }); await loadAll(); toast('Passwort gespeichert'); render(); }
    catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = 'Passwort speichern'; }
  } },
  h('label', { class: 'f' }, h('span', null, 'Aktuelles Passwort (Startpasswort)'), old),
  h('label', { class: 'f' }, h('span', null, 'Neues Passwort (min. 8 Zeichen)'), n1),
  h('label', { class: 'f' }, h('span', null, 'Neues Passwort wiederholen'), n2), err, btn);
  return h('div', { class: 'login' }, h('div', { class: 'box' }, svgEl(EMBLEM), h('h1', null, 'Eigenes Passwort'),
    h('p', { class: 'sub' }, `Hallo ${state.me.displayName}, bitte wähle jetzt dein eigenes Passwort`), form,
    h('p', { style: 'margin:18px 0 0' }, h('a', { href: '#', onclick: async (e) => { e.preventDefault(); try { await api('POST', '/api/logout'); } catch { /* egal */ } state.me = null; render(); } }, 'Abmelden'))));
}

function renderShell() {
  const view = currentView();
  const side = h('aside', { class: 'sidebar', id: 'sidebar' },
    h('div', { class: 'brand' }, svgEl(EMBLEM), h('div', null, h('div', { class: 't' }, state.me.settings.name), h('div', { class: 's' }, state.me.settings.untertitel))),
    h('nav', { class: 'nav' }, NAV.map((g) => {
      const items = g.items.filter((i) => !i[3] || state.me.level >= i[3]);
      return items.length ? [h('h4', null, g.group), items.map(([id, label, ic]) => h('a', { href: '#/' + id, class: id === view ? 'active' : null, onclick: () => side.classList.remove('open') }, h('span', { class: 'ic' }, ic), label))] : null;
    }), state.me.hubUrl ? [h('h4', null, 'Jedi Hub'), h('a', { href: state.me.hubUrl }, h('span', { class: 'ic' }, '↩'), 'Zurück zum Hub')] : null),
    h('div', { class: 'userbox' }, h('div', { class: 'avatar' }, state.me.displayName.slice(0, 1).toUpperCase()),
      h('div', null, h('div', { class: 'n' }, state.me.displayName), h('div', { class: 'r' }, state.me.label)),
      h('button', { class: 'btn ghost sm', onclick: async () => { try { await api('POST', '/api/logout'); } catch { /* egal */ } state.me = null; render(); }, title: 'Abmelden' }, 'Abmelden')));
  const top = h('div', { class: 'topbar' }, h('button', { class: 'btn ghost sm', onclick: () => side.classList.toggle('open'), 'aria-label': 'Menü' }, '☰'), h('span', { class: 't' }, state.me.settings.name));
  return h('div', { class: 'shell' }, side, h('div', { class: 'main' }, top, h('main', { class: 'content', id: 'view' })));
}

function renderView(view) {
  const target = document.getElementById('view');
  if (!target) return render();
  document.title = state.me.settings.name;
  target.replaceChildren(VIEWS[view || currentView()]());
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#/' + (view || currentView())));
}

function render() {
  const app = document.getElementById('app');
  applyTheme();
  closeModal();
  if (!state.me) { app.replaceChildren(renderLogin()); return; }
  if (state.me.mustChange) { app.replaceChildren(renderForcedPassword()); return; }
  if (currentView() === 'personal' && state.me.level < 4) { go('start'); return; }
  app.replaceChildren(renderShell());
  renderView();
}

window.addEventListener('hashchange', () => { if (state.me) { closeModal(); renderView(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

(async function boot() {
  applyTheme();
  try { state.pub = await api('GET', '/api/public'); } catch { /* Standardwerte */ }
  try { state.me = await api('GET', '/api/me'); if (!state.me.mustChange) await loadAll(); } catch { state.me = null; }
  render();
})();
