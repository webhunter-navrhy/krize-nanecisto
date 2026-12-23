// Formulář: demo režim neodesílá nic, ostrý režim posílá na endpoint ze site.json (data-endpoint).
(function () {
  document.querySelectorAll('form.formular').forEach(function (f) {
    var stav = f.querySelector('.formular-stav');
    f.addEventListener('submit', function (e) {
      var endpoint = f.getAttribute('data-endpoint');
      var demo = f.getAttribute('data-demo') === '1';
      if (f.querySelector('.past input').value) { e.preventDefault(); return; }   // robot
      if (demo || !endpoint) {
        e.preventDefault();
        stav.textContent = 'Ukázka formuláře: nic se neodesílá. Po spuštění webu bude zpráva doručena na e-mail firmy.';
        return;
      }
      e.preventDefault();
      // server (webhunter-admin) bere jen JSON { type, fields: { popisek: hodnota }, page }, ne FormData
      var POPISKY = {
        _subject: 'Formulář', skola: 'Škola', trida: 'Třída / ročník', skupina: 'Pro koho', organizace: 'Organizace',
        pocet: 'Počet osob', pobocky: 'Počet poboček', den: 'Preferovaný den', temata: 'Témata', zavazadla: 'Zavazadla',
        jmeno: 'Jméno', email: 'E-mail', telefon: 'Telefon', kdo: 'Kdo píše', zprava: 'Zpráva'
      };
      var data = new FormData(f), fields = {};
      Object.keys(POPISKY).forEach(function (n) {
        var v = data.getAll(n).map(function (x) { return String(x).trim(); }).filter(Boolean).join(', ');
        if (v) fields[POPISKY[n]] = v;
      });
      if (!data.has('jmeno')) fields['Jméno'] = 'Zájemce o novinky';   // odběr novinek má jen e-mail, server jméno vyžaduje
      var typ = data.has('kdo') || !data.has('jmeno') ? 'kontakt' : 'dopyt';
      var tl = f.querySelector('button[type="submit"]');
      var chyba = 'Odeslání se nepodařilo. Napište nám prosím e-mailem.';
      stav.textContent = 'Odesílám…';
      tl.disabled = true;
      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ type: typ, fields: fields, page: location.href.split('#')[0], lang: 'cs' })
      })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (o) { return { ok: r.ok && o.ok, status: r.status, error: o.error }; }); })
        .then(function (r) {
          if (r.ok) { f.reset(); stav.textContent = 'Děkujeme, zpráva byla odeslána.'; }
          else stav.textContent = (r.status === 400 || r.status === 429) && r.error ? r.error : chyba;
        })
        .catch(function () { stav.textContent = chyba; })
        .then(function () { tl.disabled = false; });
    });
  });
})();

document.documentElement.classList.add('js');

// Burger menu
(function () {
  var b = document.querySelector('.burger'), m = document.getElementById('menu');
  if (!b || !m) return;
  function nastav(o) {
    b.setAttribute('aria-expanded', o ? 'true' : 'false');
    m.classList.toggle('otevreno', o);
    document.body.classList.toggle('menu-otevreno', o);
  }
  b.addEventListener('click', function () { nastav(b.getAttribute('aria-expanded') !== 'true'); });
  m.addEventListener('click', function (e) { if (e.target.closest('a')) nastav(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') nastav(false); });
  window.addEventListener('resize', function () { if (window.innerWidth > 1080) nastav(false); });
})();

// Byt při blackoutu: světlo za kurzorem, klik na místo = detail
(function () {
  var box = document.querySelector('[data-blackout]');
  if (!box) return;
  var byt = box.querySelector('[data-byt]');
  var body = byt.querySelectorAll('.bod');
  var rejstrik = box.querySelectorAll('.byt-rejstrik [data-bod]');
  var detaily = box.querySelectorAll('[data-detail]');
  var pocet = box.querySelector('[data-pocet]');
  var nalezene = {};
  var cekam = null, skokTimer;

  function svetlo(x, y, skok) {
    if (skok) {
      byt.classList.add('skok');
      clearTimeout(skokTimer);
      skokTimer = setTimeout(function () { byt.classList.remove('skok'); }, 650);
    }
    byt.style.setProperty('--x', x + 'px');
    byt.style.setProperty('--y', y + 'px');
  }
  function naBod(id, skok) {
    var b = byt.querySelector('.bod[data-bod="' + id + '"]');
    if (!b) return;
    svetlo(b.offsetLeft, b.offsetTop, skok);
  }
  function ukaz(id) {
    nalezene[id] = true;
    detaily.forEach(function (d) { d.hidden = d.getAttribute('data-detail') !== id; });
    [body, rejstrik].forEach(function (seznam) {
      seznam.forEach(function (el) {
        var k = el.getAttribute('data-bod');
        el.classList.toggle('nalezeno', !!nalezene[k]);
        el.classList.toggle('aktivni', k === id);
        el.setAttribute('aria-pressed', k === id ? 'true' : 'false');
      });
    });
    pocet.textContent = Object.keys(nalezene).length;
    naBod(id, true);
  }
  box.addEventListener('click', function (e) {
    var t = e.target.closest('[data-bod]');
    if (t) ukaz(t.getAttribute('data-bod'));
  });
  byt.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var r = byt.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (cekam) return;
    cekam = requestAnimationFrame(function () { cekam = null; if (!byt.classList.contains('skok')) svetlo(x, y); });
  });
  byt.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch' || e.target.closest('.bod')) return;
    var r = byt.getBoundingClientRect();
    svetlo(e.clientX - r.left, e.clientY - r.top, true);
  });
  // výchozí světlo na prvním místě
  if (body[0]) naBod(body[0].getAttribute('data-bod'));
  window.addEventListener('resize', function () {
    var a = byt.querySelector('.bod.aktivni') || body[0];
    if (a) naBod(a.getAttribute('data-bod'));
  });
})();

// Záložky (kurzy): #skoly, #firmy, #urady, #skupiny
(function () {
  var z = document.querySelector('[data-zalozky]');
  if (!z) return;
  var taby = [].slice.call(z.querySelectorAll('[role="tab"]'));
  var panely = z.querySelectorAll('[role="tabpanel"]');
  function vyber(id, fokus) {
    taby.forEach(function (t) {
      var ano = t.getAttribute('aria-controls') === id;
      t.setAttribute('aria-selected', ano ? 'true' : 'false');
      t.tabIndex = ano ? 0 : -1;
      if (ano && fokus) t.focus();
    });
    panely.forEach(function (p) { p.hidden = p.id !== id; });
  }
  taby.forEach(function (t, i) {
    t.addEventListener('click', function () {
      var id = t.getAttribute('aria-controls');
      vyber(id);
      history.replaceState(null, '', '#' + id);
    });
    t.addEventListener('keydown', function (e) {
      var n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
      if (n === null) return;
      e.preventDefault();
      vyber(taby[(n + taby.length) % taby.length].getAttribute('aria-controls'), true);
    });
  });
  function zHashe() {
    var h = location.hash.slice(1);
    var ok = taby.some(function (t) { return t.getAttribute('aria-controls') === h; });
    vyber(ok ? h : taby[0].getAttribute('aria-controls'));
    if (ok) { var s = document.getElementById('skupiny-h') || z; s.scrollIntoView(); }
  }
  zHashe();
  window.addEventListener('hashchange', zHashe);

  // „Poptat školení pro …“ předvyplní výběr ve formuláři
  var sel = document.querySelector('[data-skupina]');
  document.querySelectorAll('[data-poptat]').forEach(function (a) {
    a.addEventListener('click', function () {
      if (!sel) return;
      var hodnota = a.getAttribute('data-poptat');
      [].forEach.call(sel.options, function (o) { if (o.value === hodnota || o.text === hodnota) sel.value = o.value; });
    });
  });
})();

// Úložiště (localStorage nemusí být dostupné)
var uloz = {
  cti: function (k, v) { try { var x = localStorage.getItem(k); return x ? JSON.parse(x) : v; } catch (e) { return v; } },
  pis: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

// Předobjednávka zavazadel
(function () {
  var kosik = document.querySelector('[data-kosik]');
  if (!kosik) return;
  var seznam = kosik.querySelector('[data-kosik-seznam]');
  var prazdny = kosik.querySelector('[data-kosik-prazdny]');
  var pole = document.querySelector('[data-kosik-pole]');
  var polozky = uloz.cti('kn-kosik', []);
  var tlacitka = document.querySelectorAll('[data-do-kosiku]');
  function vykresli() {
    seznam.innerHTML = '';
    polozky.forEach(function (p, i) {
      var li = document.createElement('li');
      var s = document.createElement('span'); s.textContent = p.nazev;
      var x = document.createElement('button');
      x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Odebrat ' + p.nazev);
      x.addEventListener('click', function () { polozky.splice(i, 1); ulozit(); });
      li.appendChild(s); li.appendChild(x); seznam.appendChild(li);
    });
    prazdny.hidden = polozky.length > 0;
    if (pole) pole.value = polozky.map(function (p) { return p.nazev; }).join(', ');
    tlacitka.forEach(function (b) {
      var v = polozky.some(function (p) { return p.id === b.getAttribute('data-do-kosiku'); });
      b.setAttribute('aria-pressed', v ? 'true' : 'false');
      b.textContent = v ? 'V předobjednávce' : 'Předobjednat';
    });
  }
  function ulozit() { uloz.pis('kn-kosik', polozky); vykresli(); }
  tlacitka.forEach(function (b) {
    b.addEventListener('click', function () {
      var id = b.getAttribute('data-do-kosiku');
      if (!polozky.some(function (p) { return p.id === id; })) {
        polozky.push({ id: id, nazev: b.getAttribute('data-nazev') });
        ulozit();
      }
      document.getElementById('predobjednavka').scrollIntoView();
    });
  });
  vykresli();
})();

// Seznam na 72 hodin
(function () {
  var s = document.querySelector('[data-seznam]');
  if (!s) return;
  var boxy = s.querySelectorAll('input[type="checkbox"]');
  var stav = uloz.cti('kn-seznam', {});
  var pruh = document.querySelector('[data-seznam-pruh]');
  var hotovo = document.querySelector('[data-seznam-hotovo]');
  document.querySelector('[data-seznam-celkem]').textContent = boxy.length;
  function obnov() {
    var n = 0;
    boxy.forEach(function (b) { if (b.checked) n++; });
    hotovo.textContent = n;
    pruh.style.width = (boxy.length ? n / boxy.length * 100 : 0) + '%';
  }
  boxy.forEach(function (b) {
    b.checked = !!stav[b.getAttribute('data-klic')];
    b.addEventListener('change', function () { stav[b.getAttribute('data-klic')] = b.checked; uloz.pis('kn-seznam', stav); obnov(); });
  });
  document.querySelector('[data-seznam-reset]').addEventListener('click', function () {
    stav = {}; uloz.pis('kn-seznam', stav);
    boxy.forEach(function (b) { b.checked = false; });
    obnov();
  });
  obnov();
})();

// Filtr edukace
(function () {
  var f = document.querySelector('[data-filtr]');
  if (!f) return;
  var tl = f.querySelectorAll('button');
  var radky = document.querySelectorAll('[data-polozky] > li');
  var prazdne = document.querySelector('[data-filtr-prazdne]');
  f.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var t = b.getAttribute('data-tema'), n = 0;
    tl.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    radky.forEach(function (r) { var ok = !t || r.getAttribute('data-tema') === t; r.hidden = !ok; if (ok) n++; });
    prazdne.hidden = n > 0;
  });
})();
