/* Administrace Krize nanečisto: úvod a akce, byt, kurzy, zóna, zavazadla, edukace, kontakt (+ partneři v patičce), heslo.
   Data jsou v repozitáři (_data/*.json). Uložení = jeden commit přes webhunter-admin,
   GitHub Action pak web přegeneruje (~1 minuta). */
'use strict';
(() => {
const CFG = { id: 'krize-nanecisto', site: '../', api: 'https://webhunter-admin.webhunter.workers.dev' };
const FILES = { site: '_data/site.json', byt: '_data/byt.json', kurzy: '_data/kurzy.json', zona: '_data/zona.json', produkty: '_data/produkty.json', edukace: '_data/edukace.json' };
const SK = 'krize_admin';
const S = { sess: null, def: false, D: {}, snap: {}, pending: {}, preview: {}, saving: false };
const $ = (s) => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 8);
const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
function h(sel, props = {}, ...kids) {
  const [tag, ...cls] = sel.split('.'); const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
}
function toast(t, type = '') { const el = h('div.toast' + (type ? '.' + type : ''), {}, t); $('#toasts').append(el); setTimeout(() => el.remove(), type === 'err' ? 8000 : 4500); }
const b64e = (bytes) => { let s = ''; bytes = new Uint8Array(bytes); for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const utf8b64 = (str) => b64e(new TextEncoder().encode(str));
const saveSess = () => { try { localStorage.setItem(SK, JSON.stringify({ t: S.sess, def: S.def, exp: Date.now() + 11.5 * 3600e3 })); } catch {} };

async function api(path, opt = {}, retried = false) {
  const headers = { ...(typeof opt.body === 'string' ? { 'Content-Type': 'application/json' } : {}) };
  if (S.sess) headers.Authorization = 'Bearer ' + S.sess;
  let r;
  try { r = await fetch(`${CFG.api}/api/${CFG.id}${path}`, { ...opt, headers, cache: 'no-store' }); }
  catch { throw new Error('Nelze se spojit se serverem. Zkontrolujte připojení k internetu.'); }
  if (r.status === 401 && path !== '/login' && !retried && S.D.site) { if (await reauth()) return api(path, opt, true); }
  if (!r.ok) { let m = r.statusText; try { m = (await r.json()).error || m; } catch {} const e = new Error(m); e.status = r.status; throw e; }
  return opt.raw ? r.text() : r.json();
}
const readFile = (p) => api('/file?path=' + encodeURIComponent(p) + '&t=' + Date.now(), { raw: true });
async function commit(files, message) {
  const out = []; const queue = [...files];
  const worker = async () => { while (queue.length) { const f = queue.shift(); const { sha } = await api('/blob', { method: 'POST', body: JSON.stringify({ content: f.b64 ?? utf8b64(f.content), encoding: 'base64' }) }); out.push({ path: f.path, sha }); } };
  await Promise.all([worker(), worker(), worker()]);
  return (await api('/commit', { method: 'POST', body: JSON.stringify({ files: out, message }) })).sha;
}
async function reauth() {
  const pw = prompt('Přihlášení vypršelo. Zadejte heslo znovu (rozdělaná práce zůstane zachována):');
  if (!pw) return false;
  try { const r = await api('/login', { method: 'POST', body: JSON.stringify({ password: pw }) }); S.sess = r.token; S.def = r.def; saveSess(); return true; }
  catch (e) { toast('Přihlášení se nepovedlo: ' + e.message, 'err'); return false; }
}

/* data */
async function loadAll() {
  await Promise.all(Object.keys(FILES).map(async (k) => { S.D[k] = JSON.parse(await readFile(FILES[k])); S.snap[k] = JSON.stringify(S.D[k]); }));
}
const dirty = () => Object.keys(FILES).filter((k) => JSON.stringify(S.D[k]) !== S.snap[k]);
const NAZVY = { site: 'úvod a kontakt', byt: 'byt', kurzy: 'kurzy', zona: 'zóna', produkty: 'zavazadla', edukace: 'edukace' };
const bar = () => { const b = $('#savebar'); if (!b) return; const d = dirty(); b.classList.toggle('on', d.length > 0 || S.saving); b.querySelector('span').textContent = S.saving ? 'Ukládám…' : 'Máte neuložené změny.'; b.querySelectorAll('button').forEach((x) => { x.disabled = S.saving; }); };
window.addEventListener('beforeunload', (e) => { if (dirty().length) { e.preventDefault(); e.returnValue = ''; } });

function kontrola() {
  const D = S.D;
  for (const p of D.produkty.polozky) if (!p.nazev.trim()) return 'Zavazadla: každý produkt musí mít název.';
  for (const s of D.kurzy.skupiny) if (!s.nazev.trim()) return 'Kurzy: každá skupina musí mít název.';
  for (const x of D.kurzy.partneri?.polozky || []) if (!x.nazev.trim()) return 'Kurzy: každý partner musí mít název (nebo ho smažte).';
  for (const s of D.zona.stanoviste) if (!s.nazev.trim()) return 'Zóna: každé stanoviště musí mít název.';
  for (const e of D.edukace.polozky) if (!e.nazev.trim()) return 'Edukace: každý materiál musí mít název (nebo ho smažte).';
  if (!D.edukace.temata.length) return 'Edukace: zadejte aspoň jedno téma.';
  return '';
}
async function saveAll() {
  const keys = dirty(); if (!keys.length || S.saving) return;
  const chyba = kontrola(); if (chyba) return toast(chyba, 'err');
  S.saving = true; bar();
  try {
    const files = keys.map((k) => ({ path: FILES[k], content: JSON.stringify(S.D[k], null, 2) + '\n' }));
    const used = JSON.stringify(S.D);
    const imgs = Object.keys(S.pending).filter((p) => used.includes(p.replace(/^img\//, '')));
    imgs.forEach((p) => files.push({ path: p, b64: S.pending[p] }));
    const sha = await commit(files, 'Administrace: ' + keys.map((k) => NAZVY[k]).join(', ') + (imgs.length ? ` (+${imgs.length} foto)` : ''));
    imgs.forEach((p) => delete S.pending[p]);
    keys.forEach((k) => { S.snap[k] = JSON.stringify(S.D[k]); });
    toast('Uloženo. Změny se na webu objeví přibližně za minutu.', 'ok'); watchPublish(sha);
  } catch (e) { toast('Uložení se nepovedlo: ' + e.message, 'err'); }
  finally { S.saving = false; bar(); }
}
let pubTimer = null;
function setPub(t) { const el = $('.pub'); if (el) el.textContent = t; }
function watchPublish(sha) {
  clearInterval(pubTimer); setPub('Zveřejňuji změny…'); const t0 = Date.now();
  pubTimer = setInterval(async () => {
    try { const v = await fetch(CFG.site + 'version.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.json());
      if (v.sha === sha) { clearInterval(pubTimer); setPub('Web je aktuální'); toast('Změny jsou na webu.', 'ok'); return; } } catch {}
    if (Date.now() - t0 > 8 * 60000) { clearInterval(pubTimer); setPub('Zveřejnění trvá déle než obvykle'); }
  }, 6000);
}

/* obrázky: v prohlížeči se zmenší na 1800 px a převedou na WebP */
async function compress(file, max = 1800) {
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error(`Soubor „${file.name}“ nejde načíst. Použijte JPG, PNG nebo WebP.`); }
  const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  let blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.8)), ext = 'webp';
  if (!blob || blob.type !== 'image/webp') { blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85)); ext = 'jpg'; }
  return { blob, ext };
}
async function upload(file) {
  const { blob, ext } = await compress(file); const d = new Date();
  const name = slug(file.name.replace(/\.[^.]+$/, '')) || 'foto';
  const rel = `uploads/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}/${name}-${uid()}.${ext}`;
  S.pending['img/' + rel] = b64e(await blob.arrayBuffer()); S.preview[rel] = URL.createObjectURL(blob);
  return rel;
}
/* náhled: build ukládá <stem>-<šířka>.webp, stem = cesta s „-“ místo „/“ */
const live = (rel) => { const stem = rel.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9._-]+/g, '-'); return CFG.site + 'img/' + stem + '-640.webp'; };
const src = (rel) => S.preview[rel] || live(rel);

/* stavebnice formulářů */
const touch = () => bar();
const fld = (obj, key, label, o = {}) => h('label.f', {}, h('span', {}, label),
  o.multi ? h('textarea', { rows: o.rows || 3, oninput: (e) => { obj[key] = e.target.value; touch(); } }, obj[key] || '') : h('input', { type: 'text', value: obj[key] || '', oninput: (e) => { obj[key] = e.target.value; touch(); } }));
const lines = (obj, key, label, rows = 4) => h('label.f', {}, h('span', {}, label + ' (každá položka na samostatný řádek)'),
  h('textarea', { rows, oninput: (e) => { obj[key] = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); touch(); } }, (obj[key] || []).join('\n')));
const card = (title, hint, ...kids) => h('section.card', {}, h('h2', {}, title), h('p.hint', {}, hint), ...kids);
/* seznam s posunem nahoru/dolů, smazáním a přidáním */
function seznam(arr, opt) {
  const box = h('div');
  const render = () => box.replaceChildren(
    ...arr.map((it, i) => h('div.row', {}, h('div.rowhead', {}, h('h3', {}, opt.titulek(it, i)),
      h('span.mini', {},
        i > 0 ? h('button.btn.btn-s', { type: 'button', title: 'Posunout výš', onclick: () => { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); touch(); render(); } }, '↑') : null,
        i < arr.length - 1 ? h('button.btn.btn-s', { type: 'button', title: 'Posunout níž', onclick: () => { arr.splice(i + 1, 0, arr.splice(i, 1)[0]); touch(); render(); } }, '↓') : null,
        opt.novy && arr.length > (opt.min || 0) ? h('button.btn.btn-s.x', { type: 'button', onclick: () => { if (confirm('Opravdu smazat „' + (opt.titulek(it, i) || 'položku') + '“?')) { arr.splice(i, 1); touch(); render(); } } }, 'Smazat') : null)),
      ...opt.pole(it, render))),
    opt.novy ? h('button.btn.btn-p', { type: 'button', onclick: () => { arr.push(opt.novy()); touch(); render(); } }, '＋ ' + opt.pridat) : null);
  render();
  return box;
}

/* pohledy */
function vUvod() {
  const s = S.D.site, a = s.akce;
  return h('div', {},
    card('Akce', 'Zobrazuje se na úvodní stránce, na stránce Zóna, v kontaktu i v patičce.',
      fld(a, 'nazev', 'Název akce (např. ASD FEST)'), fld(a, 'termin', 'Termín (např. 3.–5. 11. 2027)'), fld(a, 'misto', 'Místo'), fld(a, 'web', 'Odkaz na web akce (např. https://asdfest.cz)')),
    card('Popis a hesla', 'Popis se ukazuje ve výsledcích Googlu a při sdílení odkazu. Hesla jsou v patičce webu.',
      fld(s, 'popis', 'Popis webu (1–2 věty)', { multi: true }), lines(s, 'claim', 'Hesla v patičce', 3)));
}
function vByt() {
  const B = S.D.byt;
  return card('Byt – místa nebezpečí', 'Interaktivní byt na úvodní stránce. Polohu bodů v obrázku bytu měníme my, tady upravíte texty.',
    fld(B, 'uvod', 'Úvodní text k bytu', { multi: true }),
    seznam(B.mista, { titulek: (m) => m.nazev, pole: (m) => [fld(m, 'nazev', 'Krátký název (v seznamu míst)'), fld(m, 'titulek', 'Nadpis po kliknutí'), fld(m, 'text', 'Text po kliknutí', { multi: true, rows: 4 })] }));
}
function vKurzy() {
  const K = S.D.kurzy;
  return h('div', {},
    card('Kurzy – úvod', 'Úvodní text stránky Kurzy.', fld(K, 'perex', 'Úvodní text', { multi: true })),
    card('Pro koho', 'Skupiny na stránce Kurzy (např. školy, firmy). Objeví se i ve výběru ve formuláři poptávky.',
      seznam(K.skupiny, { titulek: (s) => s.nazev || 'Nová skupina', pridat: 'Přidat skupinu', min: 1,
        novy: () => ({ id: 'skupina-' + uid(), nazev: '', kratce: '', text: '', temata: [] }),
        pole: (s) => [fld(s, 'nazev', 'Název'), fld(s, 'kratce', 'Pro koho přesně (krátce)'), fld(s, 'text', 'Popis', { multi: true }), lines(s, 'temata', 'Témata', 6)] })),
    card('Forma kurzů', 'Jak kurzy probíhají (místo, délka, počet lidí…). Na úvodní stránce i na stránce Kurzy.',
      seznam(K.forma, { titulek: (f) => f.nazev || 'Nová položka', pridat: 'Přidat položku', min: 1, novy: () => ({ nazev: '', text: '' }),
        pole: (f) => [fld(f, 'nazev', 'Nadpis'), fld(f, 'text', 'Text', { multi: true })] })),
    vPartneri());
}
function vPartneri() {
  const K = S.D.kurzy;
  if (!K.partneri) K.partneri = { nadpis: 'Lektoři a partneři', text: '', polozky: [] };
  const P = K.partneri; if (!Array.isArray(P.polozky)) P.polozky = [];
  return card('Lektoři a partneři', 'Seznam na stránce Kurzy. Partner s vyplněným webem bude na webu jako odkaz se šipkou.',
    fld(P, 'nadpis', 'Nadpis'), fld(P, 'text', 'Úvodní text', { multi: true }),
    seznam(P.polozky, { titulek: (x) => x.nazev || 'Nový partner', pridat: 'Přidat partnera', novy: () => ({ nazev: '', popis: '', web: '' }),
      pole: (x) => [fld(x, 'nazev', 'Název partnera'), fld(x, 'popis', 'Popis (např. bezpečnost a krizová připravenost)'), fld(x, 'web', 'Odkaz na web (nepovinné, např. https://vranaresponse.cz)')] }));
}
function vZona() {
  const Z = S.D.zona;
  return h('div', {},
    card('Zóna na akci', 'Stránka Zóna a blok o zóně na úvodní stránce.', fld(Z, 'perex', 'Úvodní text', { multi: true }), fld(Z, 'vek', 'Pro koho / věk', { multi: true }), fld(Z, 'zdarma', 'Vstup zdarma (zvýrazněný rámeček)', { multi: true }), fld(Z, 'rezervace', 'Výzva k rezervaci (pod „Jak se dostat dovnitř“)', { multi: true }), fld(Z, 'asd_co', 'Co je ASD FEST? (rámeček pod „Cesta zónou“)', { multi: true })),
    card('Stanoviště', 'Ikonu u stanoviště upravíme my, tady se mění název a text.',
      seznam(Z.stanoviste, { titulek: (s) => s.nazev || 'Nové stanoviště', pridat: 'Přidat stanoviště', min: 1,
        novy: () => ({ ikona: Z.stanoviste[0]?.ikona || 'oko', nazev: '', text: '' }),
        pole: (s) => [fld(s, 'nazev', 'Název'), fld(s, 'text', 'Text', { multi: true })] })),
    card('Jak se dostat dovnitř', 'Kdo a jak se do zóny dostane.',
      seznam(Z.vstup, { titulek: (v) => v.kdo || 'Nová položka', pridat: 'Přidat položku', min: 1, novy: () => ({ kdo: '', jak: '' }),
        pole: (v) => [fld(v, 'kdo', 'Kdo'), fld(v, 'jak', 'Jak', { multi: true })] })));
}
function fotoPole(p, render) {
  const im = h('img', { alt: '' }); if (p.foto) im.src = src(p.foto);
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { p.foto = await upload(f); im.src = S.preview[p.foto]; touch(); toast('Fotka je připravená. Na web se nahraje po kliknutí na „Uložit změny“.'); } catch (er) { toast(er.message, 'err'); } e.target.value = ''; } });
  return h('div.cover', {}, im, h('button.btn.btn-s', { type: 'button', onclick: () => file.click() }, p.foto ? 'Vyměnit fotku' : 'Nahrát fotku'), file);
}
function vZavazadla() {
  const P = S.D.produkty;
  return h('div', {},
    card('Zavazadla – úvod', 'Úvodní text stránky Zavazadla (i bloku na úvodní stránce).', fld(P, 'perex', 'Úvodní text', { multi: true })),
    card('Produkty', 'Batohy a sady. Fotka se na webu sama zmenší a ořízne.',
      seznam(P.polozky, { titulek: (p) => p.nazev || 'Nový produkt', pridat: 'Přidat produkt', min: 1,
        novy: () => ({ id: 'produkt-' + uid(), nazev: '', typ: '', text: '', foto: P.polozky[0]?.foto || '' }),
        pole: (p, r) => [fotoPole(p, r), fld(p, 'nazev', 'Název'), fld(p, 'typ', 'Typ (např. Evakuační zavazadlo)'), fld(p, 'text', 'Popis', { multi: true })] })),
    card('Co má být uvnitř', 'Seznam věcí po skupinách na stránce Zavazadla.',
      seznam(P.seznam, { titulek: (g) => g.skupina || 'Nová skupina', pridat: 'Přidat skupinu', min: 1, novy: () => ({ skupina: '', veci: [] }),
        pole: (g) => [fld(g, 'skupina', 'Název skupiny'), lines(g, 'veci', 'Věci', 5)] })));
}
function vEdukace() {
  const E = S.D.edukace;
  const temaSel = (e) => { const s = h('select', { onchange: (ev) => { e.tema = ev.target.value; touch(); } }, E.temata.map((t) => h('option', { value: t }, t))); s.value = e.tema; return h('label.f', {}, h('span', {}, 'Téma'), s); };
  const box = h('div');
  const render = () => box.replaceChildren(
    card('Edukace – úvod', 'Úvodní text stránky Edukace.', fld(E, 'perex', 'Úvodní text', { multi: true })),
    card('Témata', 'Filtry nad materiály. Po změně témat klikněte mimo pole, výběr u materiálů se obnoví.',
      h('label.f', {}, h('span', {}, 'Témata (každé na samostatný řádek)'), h('textarea', { rows: 6,
        oninput: (e) => { E.temata = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); touch(); }, onchange: () => render() }, E.temata.join('\n')))),
    card('Materiály', 'Články, videa a materiály ke stažení. První čtyři se ukazují i na úvodní stránce.',
      seznam(E.polozky, { titulek: (e) => e.nazev || 'Nový materiál', pridat: 'Přidat materiál', novy: () => ({ tema: E.temata[0] || '', typ: 'Článek', nazev: '' }),
        pole: (e) => [fld(e, 'nazev', 'Název'), temaSel(e), fld(e, 'typ', 'Typ (Článek, Video, Ke stažení…)')] })));
  render();
  return box;
}
function vKontakt() {
  const k = S.D.site.kontakt, a = k.adresa;
  return h('div', {},
    card('Kontakt', 'Údaje v patičce a na stránce Kontakt. Prázdné pole se na webu nezobrazí.',
      fld(k, 'email', 'E-mail'), fld(k, 'telefon', 'Telefon'), fld(a, 'ulice', 'Ulice a číslo'), fld(a, 'psc', 'PSČ'), fld(a, 'mesto', 'Město')),
    card('Kontaktní osoby', 'Osoby na stránce Kontakt. Bez jména se ukáže „Jméno doplníme“.',
      seznam(k.osoby, { titulek: (o, i) => o.jmeno || `Osoba ${i + 1}`, pridat: 'Přidat osobu', novy: () => ({ jmeno: '', role: '', email: '', telefon: '' }),
        pole: (o) => [fld(o, 'jmeno', 'Jméno'), fld(o, 'role', 'Role (např. lektorka)'), fld(o, 'email', 'E-mail'), fld(o, 'telefon', 'Telefon')] })),
    vSpolupracujeme());
}
function vSpolupracujeme() {
  const s = S.D.site;
  if (!s.spolupracujeme) s.spolupracujeme = { nadpis: 'Spolupracujeme', partneri: [], dovetek: '' };
  const P = s.spolupracujeme; if (!Array.isArray(P.partneri)) P.partneri = [];
  return card('Patička – Spolupracujeme', 'Sloupec „Spolupracujeme“ dole v patičce na všech stránkách. Partner s vyplněným webem bude na webu jako odkaz. Když smažete všechny partnery i větu pod nimi, sloupec se nezobrazí.',
    fld(P, 'nadpis', 'Nadpis sloupce'),
    seznam(P.partneri, { titulek: (x) => x.nazev || 'Nový partner', pridat: 'Přidat partnera', novy: () => ({ nazev: '', web: '' }),
      pole: (x) => [fld(x, 'nazev', 'Název partnera'), fld(x, 'web', 'Odkaz na web (nepovinné, např. https://vranaresponse.cz)')] }),
    fld(P, 'dovetek', 'Věta pod partnery (nepovinné)'));
}
const TABS = [['Úvod a akce', vUvod], ['Byt', vByt], ['Kurzy', vKurzy], ['Zóna', vZona], ['Zavazadla', vZavazadla], ['Edukace', vEdukace], ['Kontakt', vKontakt], ['Heslo', () => vHeslo()]];
let curTab = 0;
function vTabs() {
  const box = h('div'); const tabs = h('div.tabs');
  const show = (i) => { curTab = i; tabs.replaceChildren(...TABS.map((t, j) => h('button' + (j === i ? '.on' : ''), { type: 'button', onclick: () => show(j) }, t[0]))); box.replaceChildren(TABS[i][1]()); };
  show(curTab);
  return h('div', {}, tabs, box);
}
function vHeslo() {
  const o = h('input', { type: 'password', autocomplete: 'current-password' }), a = h('input', { type: 'password', autocomplete: 'new-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' });
  return h('section.card', {}, h('h2', {}, 'Heslo'), S.def ? h('div.banner', {}, 'Používáte výchozí heslo „admin“. Nastavte si prosím vlastní.') : null,
    h('label.f', {}, h('span', {}, 'Současné heslo'), o), h('label.f', {}, h('span', {}, 'Nové heslo (min. 8 znaků)'), a), h('label.f', {}, h('span', {}, 'Nové heslo znovu'), b),
    h('button.btn', { type: 'button', onclick: async () => {
      if (a.value.length < 8) return toast('Heslo musí mít aspoň 8 znaků.', 'err'); if (a.value !== b.value) return toast('Hesla se neshodují.', 'err');
      try { const r = await api('/password', { method: 'POST', body: JSON.stringify({ old: o.value, password: a.value }) }); if (r.token) { S.sess = r.token; S.def = false; saveSess(); } o.value = a.value = b.value = ''; toast('Heslo změněno.', 'ok'); }
      catch (e) { toast('Heslo se nepodařilo změnit: ' + e.message, 'err'); } } }, 'Změnit heslo'));
}
function shell() {
  $('#app').replaceChildren(
    h('header.top', {}, h('b', {}, 'Krize nanečisto – administrace'), h('span.pub', {}, 'Web je aktuální'),
      h('span', {}, h('a.btn.btn-s', { href: CFG.site, target: '_blank', rel: 'noopener' }, 'Zobrazit web'), ' ',
        h('button.btn.btn-s', { type: 'button', onclick: () => { if (dirty().length && !confirm('Máte neuložené změny. Opravdu se odhlásit?')) return; try { localStorage.removeItem(SK); } catch {} S.sess = null; login(); } }, 'Odhlásit'))),
    h('div.wrap', {}, S.def ? h('div.banner', {}, 'Používáte výchozí heslo „admin“. V záložce Heslo si nastavte vlastní.') : null, vTabs()),
    h('div.savebar', { id: 'savebar' }, h('span', {}, ''),
      h('span', {}, h('button.btn.btn-s', { type: 'button', onclick: () => { if (confirm('Zahodit neuložené změny?')) location.reload(); } }, 'Zahodit'), ' ',
        h('button.btn.btn-p', { type: 'button', onclick: saveAll }, 'Uložit změny'))));
  bar();
}
function login(msg = '') {
  const inp = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Heslo', required: true });
  const err = h('p.err', {}, msg); const btn = h('button.btn.btn-p', { type: 'submit' }, 'Přihlásit se');
  $('#app').replaceChildren(h('form.login', { onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    try { const r = await api('/login', { method: 'POST', body: JSON.stringify({ password: inp.value }) }); S.sess = r.token; S.def = r.def; saveSess(); start(); }
    catch (er) { err.textContent = er.message; btn.disabled = false; inp.select(); } } },
    h('h1', {}, 'Administrace webu'), h('p', {}, 'Krize nanečisto'), h('label.f', {}, h('span', {}, 'Heslo'), inp), btn, err));
  setTimeout(() => inp.focus(), 50);
}
async function start() {
  try { await loadAll(); } catch (e) { if (e.status === 401) { try { localStorage.removeItem(SK); } catch {} S.sess = null; return login('Přihlášení vypršelo, přihlaste se znovu.'); } return login('Obsah se nepodařilo načíst: ' + e.message); }
  shell();
}
let s = null; try { s = JSON.parse(localStorage.getItem(SK) || 'null'); } catch {}
if (s && s.exp > Date.now()) { S.sess = s.t; S.def = s.def; start(); } else login();
})();
