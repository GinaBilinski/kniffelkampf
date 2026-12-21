(() => {
  'use strict';

  /* ================= Daten ================= */
  const STORE = 'kniffelblock.v2'; // alter Name bleibt, damit gespeicherte Spiele erhalten bleiben
  const OLD_STORE = 'kniffelblock.v1';
  // Reihenfolge = Standardfarben für Spieler 1, 2, 3 …
  const COLORS = ['#8b7bff', '#ffc23d', '#2fd08a', '#ff6fa8', '#45b8ff', '#ff7a59',
                  '#c77dff', '#9bd84d', '#22c3b6', '#ff5d6c', '#5b7cff', '#c9a27c'];
  const { PALETTES, logoSvg } = window.KB;
  // bei neuen Icon-Bildern erhöhen, damit Safari nicht die alten aus dem Zwischenspeicher nimmt
  const ICON_V = 2;
  const MAX_PLAYERS = 8;

  const CATS = [
    { k: 'ones',    l: 'Einser',  face: 1 },
    { k: 'twos',    l: 'Zweier',  face: 2 },
    { k: 'threes',  l: 'Dreier',  face: 3 },
    { k: 'fours',   l: 'Vierer',  face: 4 },
    { k: 'fives',   l: 'Fünfer',  face: 5 },
    { k: 'sixes',   l: 'Sechser', face: 6 },
    { k: 'three',   l: 'Dreierpasch',   hint: 'Alle Augen', sum: true },
    { k: 'four',    l: 'Viererpasch',   hint: 'Alle Augen', sum: true },
    { k: 'full',    l: 'Full House',    hint: '25 Punkte', fixed: 25 },
    { k: 'small',   l: 'Kleine Straße', hint: '30 Punkte', fixed: 30 },
    { k: 'large',   l: 'Große Straße',  hint: '40 Punkte', fixed: 40 },
    { k: 'kniffel', l: 'Kniffel',       hint: '50 Punkte', fixed: 50 },
    { k: 'chance',  l: 'Chance',        hint: 'Alle Augen', sum: true },
  ];
  const UP = CATS.slice(0, 6);
  const LOW = CATS.slice(6);
  const BY_KEY = Object.fromEntries(CATS.map(c => [c.k, c]));

  // Spiel: { id, created, updated, finished, finishedAt, endedEarly, players: [{ name, color, scores }] }
  const fresh = () => ({ screen: 'home', theme: 'auto', palette: 'petrol', names: ['', ''], colors: [], games: [], activeId: null });

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE));
      if (s && Array.isArray(s.games)) return Object.assign(fresh(), s);
    } catch (e) { /* ignore */ }

    // Übernahme aus der ersten Version (ein einzelnes Spiel)
    const s = fresh();
    try {
      const old = JSON.parse(localStorage.getItem(OLD_STORE));
      if (old) {
        s.theme = old.theme || 'auto';
        if (Array.isArray(old.names) && old.names.length) s.names = old.names;
        if (Array.isArray(old.players) && old.players.some(p => Object.keys(p.scores || {}).length)) {
          const now = Date.now();
          const g = { id: uid(), created: now, updated: now, finished: false, finishedAt: null, players: old.players };
          if (isComplete(g)) { g.finished = true; g.finishedAt = now; }
          s.games.push(g);
        }
      }
    } catch (e) { /* ignore */ }
    return s;
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* ignore */ }
  }

  /* ================= Helfer ================= */
  const $ = s => document.querySelector(s);

  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [a, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (a === 'class') e.className = v;
      else if (a === 'html') e.innerHTML = v;
      else if (a.startsWith('on')) e.addEventListener(a.slice(2), v);
      else e.setAttribute(a, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      e.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return e;
  }

  const PIPS = {
    1: [[50, 50]],
    2: [[29, 29], [71, 71]],
    3: [[27, 27], [50, 50], [73, 73]],
    4: [[29, 29], [71, 29], [29, 71], [71, 71]],
    5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
    6: [[29, 25], [71, 25], [29, 50], [71, 50], [29, 75], [71, 75]],
  };
  const dieSvg = n =>
    `<svg class="die" viewBox="0 0 100 100" aria-hidden="true"><rect x="4" y="4" width="92" height="92" rx="24"/>${
      PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9.5"/>`).join('')}</svg>`;

  const num = v => (v === 'x' || v == null ? 0 : v);
  const filled = p => CATS.reduce((n, c) => n + (p.scores[c.k] != null ? 1 : 0), 0);

  function totals(p) {
    const up = UP.reduce((s, c) => s + num(p.scores[c.k]), 0);
    const upDone = UP.every(c => p.scores[c.k] != null);
    const bonus = up >= 63 ? 35 : 0;
    const low = LOW.reduce((s, c) => s + num(p.scores[c.k]), 0);
    return { up, upDone, bonus, upTotal: up + bonus, low, total: up + bonus + low };
  }

  function isComplete(g) { return g.players.length > 0 && g.players.every(p => filled(p) === CATS.length); }
  const hasEntries = g => g.players.some(p => filled(p) > 0);
  const roundOf = g => Math.min(CATS.length, Math.min(...g.players.map(filled)) + 1);

  function currentPlayer(g) {
    if (g.finished) return -1;
    let idx = -1, min = Infinity;
    g.players.forEach((p, i) => { const f = filled(p); if (f < min) { min = f; idx = i; } });
    return min >= CATS.length ? -1 : idx;
  }

  function ranking(g) {
    const r = g.players.map(p => ({ p, t: totals(p).total })).sort((a, b) => b.t - a.t);
    r.forEach(x => { x.rank = r.filter(y => y.t > x.t).length; });
    return r;
  }

  function fmtDate(ts) {
    const d = new Date(ts), now = new Date();
    const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 864e5);
    if (diff === 0) return `Heute, ${time}`;
    if (diff === 1) return `Gestern, ${time}`;
    const opts = { day: 'numeric', month: 'short' };
    if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
    return `${d.toLocaleDateString('de-DE', opts)}, ${time}`;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  /* ================= Zustand ================= */
  let S = load();
  if (S.colorsV !== 2) { S.colors = []; S.colorsV = 2; }
  // entfernte/umbenannte Farbwelten
  S.palette = { wald: 'petrol', indigo: 'himmel', beere: 'koralle' }[S.palette] || S.palette;
  if (!PALETTES[S.palette]) S.palette = 'petrol';
  let unlocked = null; // ID eines beendeten Spiels, das gerade korrigiert werden darf
  const G = () => S.games.find(g => g.id === S.activeId);
  const editable = g => !g.finished || unlocked === g.id;

  /* ================= Theme ================= */
  function applyTheme() {
    const root = document.documentElement;
    const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    const pal = PALETTES[S.palette] ? S.palette : 'petrol';
    root.dataset.mode = dark ? 'dark' : 'light';
    root.dataset.palette = pal;
    // Statusleiste: theme-color als neues Element einsetzen (iOS reagiert nicht immer auf geänderte Werte)
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    const oldMeta = $('meta[name="theme-color"]');
    if (!oldMeta || oldMeta.content !== bg) {
      const m = document.createElement('meta');
      m.name = 'theme-color'; m.content = bg;
      oldMeta ? oldMeta.replaceWith(m) : document.head.append(m);
    }
    document.body.style.backgroundColor = bg; // body-Hintergrund bestimmt die Farbe des Balkens
    $('#homeLogo').innerHTML = logoHtml(pal, 44);
    $('#gameLogo').innerHTML = logoHtml(pal, 40);
    mountLogo($('#homeLogo'), pal);
    mountLogo($('#gameLogo'), pal);
    // Homescreen-Icon passend zur Farbwelt (wird beim "Zum Home-Bildschirm" übernommen)
    $('link[rel="apple-touch-icon"]').setAttribute('href', `icons/icon-${pal}-180.png?v=${ICON_V}`);
    $('link[rel="icon"]').setAttribute('href', 'data:image/svg+xml,' + encodeURIComponent(logoSvg(pal)));
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

  // Vorschaubilder der Farbwelten: sofort beim Start geladen und fertig dekodiert im Speicher gehalten,
  // damit sie beim Öffnen des Menüs ohne Verzögerung da sind
  const PREVIEW = {};
  function previewImg(key) {
    if (!PREVIEW[key]) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'sync';
      img.src = `icons/icon-${key}-180.png?v=${ICON_V}`;
      img.decode?.().catch(() => {});
      PREVIEW[key] = img;
    }
    return PREVIEW[key];
  }
  Object.keys(PALETTES).forEach(previewImg);

  // iOS färbt den Balken hinter der Uhrzeit nur beim Start der Homescreen-App.
  // Nach einem Wechsel von Farbwelt oder Hell/Dunkel lädt die App deshalb beim Schließen des Menüs kurz neu (ohne Intro).
  let barDirty = false;
  const isHomeApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

  function themeSeg() {
    const pals = h('div', { class: 'palettes' },
      Object.entries(PALETTES).map(([key, p]) =>
        h('button', { type: 'button', class: 'pal' + (S.palette === key ? ' on' : ''),
          onclick: e => {
            S.palette = key; save(); applyTheme(); barDirty = true;
            if (S.screen === 'home') renderHome();
            pals.querySelectorAll('.pal').forEach(b => b.classList.toggle('on', b === e.currentTarget));
          } },
        h('span', { class: 'pv' }, previewImg(key)), p.name)));
    const seg = h('div', { class: 'seg' },
      [['auto', 'Auto'], ['dark', 'Dunkel'], ['light', 'Hell']].map(([v, l]) =>
        h('button', { type: 'button', class: S.theme === v ? 'on' : '',
          onclick: e => {
            S.theme = v; save(); applyTheme(); barDirty = true;
            seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget));
          } }, l)));
    // Endsumme verstecken: macht es bis zum Schluss spannend (nur die Endsumme, alles andere bleibt sichtbar)
    const totSeg = h('div', { class: 'seg seg2' },
      [[false, 'Anzeigen'], [true, 'Verstecken']].map(([v, l]) =>
        h('button', { type: 'button', class: !!S.hideTotal === v ? 'on' : '',
          onclick: e => {
            S.hideTotal = v; save();
            totSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget));
            if (S.screen === 'game') renderGame(); else if (S.screen === 'home') renderHome();
          } }, l)));
    return [h('div', { class: 'field-label' }, 'Farbwelt'), pals, h('div', { class: 'field-label' }, 'Hell / Dunkel'), seg,
      h('div', { class: 'field-label' }, 'Endsumme im Spiel'), totSeg];
  }

  /* ================= Navigation ================= */
  function go(screen, id) {
    if (id !== undefined) S.activeId = id;
    if (screen === 'game' && !G()) screen = 'home';
    if (screen !== 'game') unlocked = null;
    S.screen = screen;
    save();
    show();
  }

  function show() {
    for (const s of ['home', 'setup', 'game']) $('#' + s).hidden = S.screen !== s;
    if (S.screen === 'home') { renderHome(); $('#home').scrollTo(0, 0); }
    else if (S.screen === 'setup') { renderSetup(); $('#setup').scrollTo(0, 0); }
    else { renderGame(); $('#scroller').scrollTo(0, 0); }
  }

  /* ================= Startseite ================= */
  function renderHome() {
    const running = S.games.filter(g => !g.finished).sort((a, b) => b.updated - a.updated);
    const done = S.games.filter(g => g.finished).sort((a, b) => (b.finishedAt || b.updated) - (a.finishedAt || a.updated));
    const root = $('#homeContent');
    root.innerHTML = '';

    if (!S.games.length) {
      // unser eigener weißer 3D-Würfel statt Emoji; Antippen würfelt
      const pal = document.documentElement.dataset.palette;
      const logo = h('span', { class: 'empty-logo', html: logoHtml(pal, 42, { solo: true }), onclick: e => rollLogo(e.currentTarget) });
      root.append(h('div', { class: 'empty', style: 'margin-top:24px' },
        logo, 'Noch keine Spiele.', h('br'), 'Starte dein erstes Spiel!'));
      mountLogo(logo, pal);
      return;
    }

    if (running.length) {
      root.append(h('div', { class: 'section-title' }, running.length > 1 ? 'Laufende Spiele' : 'Laufendes Spiel'),
        h('div', { class: 'gcards' }, running.map(runningCard)));
    }
    if (done.length) {
      root.append(h('div', { class: 'section-title' }, 'Statistik'), statsBlock(done));
      root.append(h('div', { class: 'section-title' }, 'Verlauf'),
        h('div', { class: 'gcards' }, done.map(doneCard)));
    }
  }

  function runningCard(g) {
    return h('button', { class: 'gcard', type: 'button', onclick: () => go('game', g.id) },
      h('div', { class: 'gc-top' },
        h('span', { class: 'gc-date' }, fmtDate(g.updated)),
        h('span', { class: 'pill' }, hasEntries(g) ? `Runde ${roundOf(g)} / ${CATS.length}` : 'Neu')),
      h('div', { class: 'gc-chips' }, g.players.map(p =>
        h('span', { class: 'chip', style: `--pc:${p.color}` },
          h('span', { class: 'dot' }), p.name, !S.hideTotal && h('b', {}, totals(p).total)))));
  }

  function doneCard(g) {
    const r = ranking(g);
    const winners = r.filter(x => x.rank === 0);
    const rest = r.filter(x => x.rank > 0);
    return h('button', { class: 'gcard', type: 'button', onclick: () => go('game', g.id) },
      h('div', { class: 'gc-top' },
        h('span', { class: 'gc-date' }, fmtDate(g.finishedAt || g.updated)),
        g.endedEarly && h('span', { class: 'gc-early' }, 'vorzeitig beendet')),
      h('div', { class: 'gc-win' },
        h('span', { class: 'cup' }, '🏆'),
        h('span', { class: 'wn' }, winners.map(w => w.p.name).join(' & ')),
        h('span', { class: 'wp' }, r[0].t)),
      rest.length && h('div', { class: 'gc-rest' }, rest.map(x => `${x.p.name} ${x.t}`).join('  ·  ')));
  }

  function statsBlock(done) {
    let record = null;
    const wins = {};
    for (const g of done) {
      const r = ranking(g);
      for (const x of r) if (!record || x.t > record.t) record = { t: x.t, name: x.p.name };
      if (g.players.length > 1) {
        for (const x of r.filter(y => y.rank === 0)) {
          const key = x.p.name.trim().toLowerCase();
          wins[key] = wins[key] || { name: x.p.name, n: 0 };
          wins[key].n++;
        }
      }
    }
    const top = Object.values(wins).sort((a, b) => b.n - a.n)[0];
    return h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('div', { class: 'sv' }, done.length), h('div', { class: 'sl' }, done.length === 1 ? 'Spiel' : 'Spiele')),
      h('div', { class: 'stat' }, h('div', { class: 'sv' }, record ? record.t : '–'), h('div', { class: 'sl' }, 'Rekord'),
        record && h('div', { class: 'sn' }, record.name)),
      h('div', { class: 'stat' }, h('div', { class: 'sv' }, top ? top.n : '–'), h('div', { class: 'sl' }, top && top.n === 1 ? 'Sieg' : 'Siege'),
        top && h('div', { class: 'sn' }, top.name)));
  }

  $('#newGame').addEventListener('click', () => { shuffleColors(); go('setup'); });
  $('#homeSettings').addEventListener('click', () => openSheet(h('div', {}, sheetHead('Einstellungen'), themeSeg())));

  /* ================= Neues Spiel ================= */
  function recentNames() {
    const seen = new Set(S.names.map(n => n.trim().toLowerCase()).filter(Boolean));
    const out = [];
    const games = [...S.games].sort((a, b) => b.updated - a.updated);
    for (const g of games) for (const p of g.players) {
      const key = p.name.trim().toLowerCase();
      if (!key || seen.has(key) || /^spieler \d+$/.test(key)) continue;
      seen.add(key);
      out.push(p.name);
    }
    return out.slice(0, 12);
  }

  // zufällige freie Farbe
  const freeColor = used => {
    const free = COLORS.filter(c => !used.includes(c));
    return free.length ? free[Math.floor(Math.random() * free.length)] : COLORS[used.length % COLORS.length];
  };

  function ensureColors() {
    S.colors = (S.colors || []).slice(0, S.names.length);
    for (let i = 0; i < S.names.length; i++) {
      if (!S.colors[i] || S.colors.indexOf(S.colors[i]) !== i) S.colors[i] = freeColor(S.colors.slice(0, i));
    }
  }

  // Jedes neue Spiel startet mit zufälligen Farben
  function shuffleColors() {
    S.colors = [];
    ensureColors();
  }

  // Farbraster; Farben anderer Spieler sind ausgegraut und nicht wählbar
  function swatchGrid(current, taken, onPick) {
    return h('div', { class: 'swatches' }, COLORS.map(c =>
      h('button', { type: 'button', class: 'swatch' + (c === current ? ' on' : ''), style: `--sc:${c}`,
        'aria-label': 'Farbe', disabled: c !== current && taken.includes(c),
        onclick: () => onPick(c) })));
  }

  function openSetupColor(i) {
    const taken = S.colors.filter((c, j) => j !== i);
    openSheet(h('div', {},
      sheetHead(S.names[i].trim() || `Spieler ${i + 1}`, 'Farbe wählen', S.colors[i]),
      swatchGrid(S.colors[i], taken, c => {
        S.colors[i] = c;
        save(); closeSheet(); renderSetup();
      })));
  }

  function renderSetup() {
    ensureColors();
    const list = $('#names');
    list.innerHTML = '';
    S.names.forEach((n, i) => {
      const inp = h('input', {
        type: 'text', placeholder: `Spieler ${i + 1}`, maxlength: 16,
        autocomplete: 'off', autocorrect: 'off', autocapitalize: 'words', spellcheck: 'false',
        enterkeyhint: i < S.names.length - 1 ? 'next' : 'done',
      });
      inp.value = n;
      inp.addEventListener('input', () => { S.names[i] = inp.value; save(); });
      inp.addEventListener('change', renderRecent);
      inp.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const next = list.querySelectorAll('input')[i + 1];
        next ? next.focus() : inp.blur();
      });
      list.append(h('div', { class: 'name-row', style: `--pc:${S.colors[i]}` },
        h('button', { class: 'badge', type: 'button', 'aria-label': 'Farbe wählen', onclick: () => openSetupColor(i) }, i + 1),
        inp,
        S.names.length > 1 && h('button', {
          class: 'rm', type: 'button', 'aria-label': 'Spieler entfernen',
          onclick: () => { S.names.splice(i, 1); S.colors.splice(i, 1); save(); renderSetup(); },
        }, '×'),
      ));
    });
    $('#addPlayer').disabled = S.names.length >= MAX_PLAYERS;
    renderRecent();
  }

  function renderRecent() {
    const box = $('#recent');
    box.innerHTML = '';
    const names = recentNames();
    if (!names.length) return;
    box.append(
      h('div', { class: 'card-title' }, 'Zuletzt dabei'),
      h('div', { class: 'chips' }, names.map(n => h('button', { class: 'chip', type: 'button', onclick: () => {
        const empty = S.names.findIndex(x => !x.trim());
        if (empty >= 0) S.names[empty] = n;
        else if (S.names.length < MAX_PLAYERS) S.names.push(n);
        else return toast(`Maximal ${MAX_PLAYERS} Spieler`);
        save(); renderSetup();
      } }, h('span', { class: 'plus' }, '+'), n))));
  }

  $('#addPlayer').addEventListener('click', () => {
    if (S.names.length >= MAX_PLAYERS) return;
    S.names.push('');
    save();
    renderSetup();
    const inputs = $('#names').querySelectorAll('input');
    inputs[inputs.length - 1].focus();
  });

  function newGame(names, colors) {
    const now = Date.now();
    const g = {
      id: uid(), created: now, updated: now, finished: false, finishedAt: null,
      players: names.map((name, i) => ({ name, color: (colors && colors[i]) || COLORS[i % COLORS.length], scores: {} })),
    };
    S.games.push(g);
    go('game', g.id);
  }

  $('#startGame').addEventListener('click', () => {
    ensureColors();
    newGame(S.names.map((n, i) => n.trim() || `Spieler ${i + 1}`), S.colors);
  });
  $('#setupBack').addEventListener('click', () => go('home'));

  /* ================= Block ================= */
  function renderGame(flash) {
    const g = G();
    if (!g) return go('home');
    const P = g.players;
    const cur = currentPlayer(g);
    const T = P.map(totals);
    const canEdit = editable(g);

    $('#round').textContent = g.finished
      ? (unlocked === g.id ? 'Korrekturmodus' : `Beendet · ${fmtDate(g.finishedAt || g.updated)}`)
      : `Runde ${roundOf(g)} von ${CATS.length}`;
    $('#btnTrophy').hidden = !g.finished;

    const pcStyle = i => `--pc:${P[i].color}`;

    const head = h('thead', {}, h('tr', {},
      h('th', { class: 'lbl corner' }),
      P.map((p, i) => h('th', { class: 'ph' + (i === cur ? ' turn' : ''), style: pcStyle(i) },
        h('button', { class: 'pname', type: 'button', 'data-rename': i },
          h('span', { class: 'dot' }),
          h('span', { class: 'nm' }, p.name),
          !g.finished && h('span', { class: 'turnpill' + (i === cur ? '' : ' ghost') }, 'am Zug'),
        ),
      )),
    ));

    const secRow = title => h('tr', { class: 'sec' }, h('th', { class: 'lbl' }, title), h('td', { colspan: P.length }));

    const catRow = c => h('tr', {},
      h('th', { class: 'lbl' },
        h('div', { class: 'lbl-inner' },
          c.face ? h('span', { html: dieSvg(c.face), style: 'display:flex' }) : null,
          h('div', {}, c.l, c.hint && h('span', { class: 'hint' }, c.hint)),
        ),
      ),
      P.map((p, i) => {
        const v = p.scores[c.k];
        const cls = 'cell' + (v === 'x' ? ' struck' : v != null ? ' filled' : '') +
          (canEdit ? '' : ' locked') +
          (flash && flash.pi === i && flash.k === c.k ? ' flash' : '');
        return h('td', { class: i === cur ? 'turn' : null, style: pcStyle(i) },
          h('button', { class: cls, type: 'button', 'data-p': i, 'data-k': c.k, 'aria-label': `${p.name}: ${c.l}` },
            v === 'x' ? '✕' : v ?? ''));
      }),
    );

    const sumRow = (label, fn, extra = '') => h('tr', { class: 'sum ' + extra },
      h('th', { class: 'lbl' }, label),
      P.map((p, i) => h('td', {}, fn(T[i], p))));

    const best = Math.max(...T.map(t => t.total));
    const hideTot = S.hideTotal && !g.finished; // nach Spielende wird immer aufgedeckt

    const body = h('tbody', {},
      secRow('Oberer Teil'),
      UP.map(catRow),
      sumRow('Summe oben', t => t.up, 'divider'),
      sumRow('Bonus ab 63', t => {
        if (t.bonus) return h('span', { class: 'got' }, '+35');
        if (t.upDone || g.finished) return h('span', { class: 'miss' }, '0');
        return h('span', { class: 'need' }, `noch ${63 - t.up}`);
      }, 'bonus'),
      sumRow('Gesamt oben', t => t.upTotal),
      secRow('Unterer Teil'),
      LOW.map(catRow),
      sumRow('Summe unten', t => t.low, 'divider'),
      sumRow('Gesamt oben', t => t.upTotal),
      h('tr', { class: 'total' },
        h('th', { class: 'lbl' }, 'Endsumme'),
        T.map(t => h('td', {}, hideTot
          ? h('div', { class: 'tot hid', 'aria-label': 'versteckt' }, '?')
          : h('div', { class: 'tot' + (P.length > 1 && best > 0 && t.total === best ? ' lead' : '') }, t.total)))),
    );

    const block = $('#block');
    block.innerHTML = '';
    block.append(h('table', { class: 'block' }, head, body));
  }

  $('#block').addEventListener('click', e => {
    const g = G();
    if (!g) return;
    const cell = e.target.closest('.cell');
    if (cell) {
      if (!editable(g)) return toast('Spiel ist beendet – korrigieren über das Menü ⋯');
      return openEntry(+cell.dataset.p, cell.dataset.k);
    }
    const nm = e.target.closest('[data-rename]');
    if (nm) openRename(+nm.dataset.rename);
  });

  function setScore(pi, k, v) {
    const g = G();
    const p = g.players[pi];
    const prev = p.scores[k] ?? null;
    closeSheet();
    if (prev === v) return;
    if (v == null) delete p.scores[k]; else p.scores[k] = v;
    g.updated = Date.now();
    const justFinished = !g.finished && isComplete(g);
    if (justFinished) { g.finished = true; g.finishedAt = g.updated; g.endedEarly = false; }
    save();
    renderGame({ pi, k });
    if (justFinished) setTimeout(showWinner, 350);
  }

  // Logo im Spiel: würfeln wie auf der Startseite (zurück geht's über das Menü)
  $('#btnHome').addEventListener('click', () => { rollLogo($('#gameLogo')); scheduleIdleRoll(); });
  $('#btnTrophy').addEventListener('click', showWinner);
  $('#btnMenu').addEventListener('click', openMenu);

  /* ================= Sheets ================= */
  const sheet = $('#sheet');
  let sheetTimer;

  function openSheet(content) {
    clearTimeout(sheetTimer);
    const box = sheet.querySelector('.sheet-content');
    box.innerHTML = '';
    box.append(content);
    sheet.hidden = false;
    sheet.querySelector('.sheet').scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.add('open')));
  }
  function closeSheet() {
    if (sheet.hidden) return;
    if (document.activeElement && sheet.contains(document.activeElement)) document.activeElement.blur();
    sheet.classList.remove('open');
    sheetTimer = setTimeout(() => {
      sheet.hidden = true;
      if (barDirty && isHomeApp()) {
        barDirty = false;
        try { sessionStorage.setItem('kb-skip-intro', '1'); } catch (e) { /* ignore */ }
        location.reload();
      }
    }, 340);
  }
  sheet.querySelector('.backdrop').addEventListener('click', closeSheet);

  // Sheet nach unten wischen zum Schließen
  (() => {
    const el = sheet.querySelector('.sheet');
    let y0 = null, dy = 0;
    el.addEventListener('touchstart', e => {
      y0 = el.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0;
    }, { passive: true });
    el.addEventListener('touchmove', e => {
      if (y0 == null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (dy > 0) { el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`; }
    }, { passive: true });
    el.addEventListener('touchend', () => {
      if (y0 == null) return;
      el.style.transition = ''; el.style.transform = '';
      if (dy > 90) closeSheet();
      y0 = null;
    });
  })();

  function sheetHead(title, sub, pc, icon) {
    return h('div', { class: 'sheet-head' },
      icon ? h('span', { html: icon, style: 'display:flex' }) : null,
      h('div', {},
        h('div', { class: 'sh-title' }, title),
        sub && h('div', { class: 'sh-sub' }, pc && h('span', { class: 'dot', style: `--pc:${pc}` }), sub)));
  }

  function opt(value, sub, selected, onClick, extra = '') {
    return h('button', { class: `opt ${extra}${selected ? ' sel' : ''}`, type: 'button', onclick: onClick },
      h('span', { class: 'v' }, value), sub && h('span', { class: 's' }, sub));
  }

  function openEntry(pi, k) {
    const p = G().players[pi];
    const c = BY_KEY[k];
    if (!p || !c) return;
    const cur = p.scores[k] ?? null;
    let grid;

    if (c.face) {
      grid = h('div', { class: 'opts cols-5' },
        [1, 2, 3, 4, 5].map(n => opt(c.face * n, `${n}×`, cur === c.face * n, () => setScore(pi, k, c.face * n))));
    } else if (c.sum) {
      const vals = Array.from({ length: 26 }, (_, i) => i + 5);
      grid = h('div', { class: 'opts cols-6' },
        vals.map(n => opt(n, null, cur === n, () => setScore(pi, k, n))));
    } else {
      grid = h('div', { class: 'opts cols-1' },
        opt(c.fixed, 'Punkte eintragen', cur === c.fixed, () => setScore(pi, k, c.fixed), 'big'));
    }

    const sub = c.face ? `${p.name} · Anzahl der ${c.face}er` : c.sum ? `${p.name} · Summe aller Augen` : p.name;

    openSheet(h('div', {},
      sheetHead(c.l, sub, p.color, c.face ? dieSvg(c.face) : null),
      grid,
      h('div', { class: 'actions' },
        h('button', { class: 'btn ghost danger' + (cur === 'x' ? ' sel' : ''), type: 'button', onclick: () => setScore(pi, k, 'x') }, '✕  Streichen'),
        cur != null && h('button', { class: 'btn ghost', type: 'button', onclick: () => setScore(pi, k, null) }, 'Leeren'),
      ),
    ));
  }

  function openRename(pi) {
    const g = G();
    const p = g.players[pi];
    const inp = h('input', { class: 'text-input', type: 'text', maxlength: 16, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done' });
    inp.value = p.name;
    const commit = () => {
      const v = inp.value.trim();
      if (v) { p.name = v; save(); renderGame(); }
      closeSheet();
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
    const taken = g.players.filter((q, j) => j !== pi).map(q => q.color);
    const pickColor = c => {
      p.color = c;
      if (inp.value.trim()) p.name = inp.value.trim(); // getippten Namen nicht verlieren
      save(); renderGame(); openRename(pi);
    };
    openSheet(h('div', {},
      sheetHead('Spieler bearbeiten', p.name, p.color),
      h('div', { class: 'field-label' }, 'Name'),
      inp,
      h('div', { class: 'field-label' }, 'Farbe'),
      swatchGrid(p.color, taken, pickColor),
      h('button', { class: 'btn primary xl', type: 'button', style: 'margin-top:18px', onclick: commit }, 'Fertig')));
  }

  function confirmSheet(title, text, okLabel, onOk, danger) {
    openSheet(h('div', {},
      sheetHead(title),
      h('p', { class: 'sh-text' }, text),
      h('div', { class: 'actions' },
        h('button', { class: 'btn ghost', type: 'button', onclick: closeSheet }, 'Abbrechen'),
        h('button', { class: danger ? 'btn ghost danger' : 'btn primary', type: 'button', onclick: () => { closeSheet(); onOk(); } }, okLabel))));
  }

  const menuBtn = (label, onclick, extra = '') =>
    h('button', { class: 'btn ghost ' + extra, type: 'button', onclick }, label);

  function rematch() {
    const g = G();
    newGame(g.players.map(p => p.name), g.players.map(p => p.color));
  }

  function deleteGame() {
    const g = G();
    S.games = S.games.filter(x => x.id !== g.id);
    S.activeId = null;
    go('home');
    toast('Spiel gelöscht');
  }

  function openMenu() {
    const g = G();
    const items = [];

    if (g.finished) {
      items.push(menuBtn('Ergebnis anzeigen', () => { closeSheet(); showWinner(); }));
      items.push(unlocked === g.id
        ? menuBtn('Korrektur abschließen', () => { closeSheet(); unlocked = null; renderGame(); })
        : menuBtn('Einträge korrigieren', () => { closeSheet(); unlocked = g.id; renderGame(); toast('Felder können jetzt geändert werden'); }));
    }

    items.push(menuBtn(g.finished ? 'Zur Startseite' : 'Spiel speichern & verlassen', () => { closeSheet(); go('home'); }));
    items.push(menuBtn('Neues Spiel starten', () => { closeSheet(); rematch(); }));
    items.push(menuBtn('Spiel löschen', () => confirmSheet(
      'Spiel löschen?',
      'Das Spiel wird endgültig entfernt.',
      'Löschen', deleteGame, true), 'danger'));

    openSheet(h('div', {}, sheetHead('Menü'), themeSeg(), h('div', { class: 'menu-list' }, items)));
  }

  /* ================= Gewinner ================= */
  function showWinner() {
    const g = G();
    if (!g) return;
    const r = ranking(g);
    const winners = r.filter(x => x.rank === 0);
    const top = r[0].t;

    $('#winTitle').textContent =
      g.players.length === 1 ? 'Geschafft!' :
      winners.length > 1 ? 'Unentschieden!' : `${winners[0].p.name} gewinnt!`;
    $('#winSub').textContent =
      winners.length > 1 && g.players.length > 1
        ? `${winners.map(w => w.p.name).join(' & ')} mit je ${top} Punkten`
        : `${top} Punkte`;

    const medals = ['🥇', '🥈', '🥉'];
    const list = $('#ranking');
    list.innerHTML = '';
    r.forEach(x => {
      list.append(h('li', { class: x.rank === 0 ? 'first' : '' },
        h('span', { class: 'rk' }, medals[x.rank] || x.rank + 1),
        h('span', { class: 'nm' }, h('span', { class: 'dot', style: `--pc:${x.p.color}` }), h('span', {}, x.p.name)),
        h('span', { class: 'pt' }, x.t)));
    });

    $('#winner').hidden = false;
    confetti();
  }

  $('#closeWinner').addEventListener('click', () => { $('#winner').hidden = true; });
  $('#winHome').addEventListener('click', () => { $('#winner').hidden = true; go('home'); });
  $('#rematch').addEventListener('click', () => { $('#winner').hidden = true; rematch(); });

  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = $('#confetti');
    const ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.hidden = false;
    const parts = Array.from({ length: 170 }, () => ({
      x: W / 2 + (Math.random() - .5) * W * .4,
      y: H * .35 + (Math.random() - .5) * 40,
      vx: (Math.random() - .5) * 14,
      vy: -6 - Math.random() * 10,
      r: Math.random() * Math.PI,
      vr: (Math.random() - .5) * .4,
      w: 6 + Math.random() * 6,
      h: 9 + Math.random() * 8,
      c: COLORS[(Math.random() * COLORS.length) | 0],
    }));
    const t0 = performance.now();
    (function frame(t) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.vx *= .985; p.vy = p.vy * .985 + .35;
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 1.7)) + 1);
        ctx.restore();
      }
      if (t - t0 < 4500) requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, W, H); cv.hidden = true; }
    })(t0);
  }

  /* ================= Intro & Logo ================= */
  function runIntro() {
    const intro = $('#intro');
    let skip = false;
    try { skip = sessionStorage.getItem('kb-skip-intro') === '1'; sessionStorage.removeItem('kb-skip-intro'); } catch (e) { /* ignore */ }
    if (skip || matchMedia('(prefers-reduced-motion: reduce)').matches) { intro.remove(); return; }
    $('#introLogo').innerHTML = logoHtml(document.documentElement.dataset.palette, 148);
    mountLogo($('#introLogo'), document.documentElement.dataset.palette);
    // Die Würfel überschlagen sich beim Hereinrollen
    const dice = $('#introLogo').querySelectorAll('.lg-die');
    rollDie(dice[0], 200, 900, 3);
    rollDie(dice[1], 300, 1000, 6); // landet mit der 6 vorne
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      intro.classList.add('out');
      setTimeout(() => intro.remove(), 450);
    };
    intro.addEventListener('click', end);
    setTimeout(end, 1900);
  }

  // Augen eines Würfels (Koordinaten in 0–100)
  const FACES = {
    1: [[50, 50]],
    2: [[27, 27], [73, 73]],
    3: [[26, 26], [50, 50], [74, 74]],
    4: [[27, 27], [73, 27], [27, 73], [73, 73]],
    5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
  };
  const faceSvg = n => `<svg viewBox="0 0 100 100">${FACES[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9.5"/>`).join('')}</svg>`;

  // Drehung des Würfels, damit Seite n nach vorne zeigt [rotateX, rotateY]
  const ORIENT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
  // Grundlage der beiden Würfel im Logo: Drehung in der Ebene + leichte 3D-Neigung
  const DICE = {
    'lg-d1': { pct: .344, z: 17, tx: -16, ty: -22, start: 3 },
    'lg-d2': { pct: .445, z: -11, tx: -13, ty: 19, start: 6 },
  };

  const cubeTransform = (cfg, rx, ry) =>
    `rotate(${cfg.z}deg) rotateX(${cfg.tx}deg) rotateY(${cfg.ty}deg) rotateX(${rx}deg) rotateY(${ry}deg)`;

  // Würfel mit abgerundeten Kanten als geschlossener Körper:
  // 6 flache Seiten, 12 schräge Kantenstreifen, 8 dreieckige Ecken – keine Lücken an den Ecken.
  // Koordinaten: x rechts, y unten, z zum Betrachter; Mittelpunkt des Würfels = 0.
  function cubePieces(s) {
    const h = s / 2, c = s * .13, k = h - c, fw = s - 2 * c;
    const add = (a, b) => a.map((v, i) => v + b[i]);
    const sub = (a, b) => a.map((v, i) => v - b[i]);
    const mul = (a, f) => a.map(v => v * f);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = a => mul(a, 1 / Math.hypot(...a));
    const f = x => +x.toFixed(3);
    // Element-Ecke oben links bei T, Breite entlang u, Höhe entlang v; u × v zeigt nach außen
    const m3d = (T, u, v) => `matrix3d(${[...u, 0, ...v, 0, ...cross(u, v), 0, ...T, 1].map(f).join(',')})`;
    const out = [];
    const piece = (cls, T, u, v, w, hh, inner = '') =>
      out.push(`<span class="${cls}" style="width:${f(w)}px;height:${f(hh)}px;transform:${m3d(T, u, v)}">${inner}</span>`);
    const rect = (cls, center, u, v, w, hh, inner) =>
      piece(cls, sub(sub(center, mul(u, w / 2)), mul(v, hh / 2)), u, v, w, hh, inner);

    // Seiten: [Normale, u, v] – 1 vorn, 6 hinten, 2 rechts, 5 links, 3 oben, 4 unten
    const SIDES = {
      1: [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
      6: [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
      2: [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
      5: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      3: [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      4: [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    };
    const ov = .4; // minimale Überlappung gegen Haarlinien
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const [nn, u, v] = SIDES[n];
      rect(`lg-f f${n}`, mul(nn, h), u, v, fw + ov, fw + ov, faceSvg(n).replace('viewBox="0 0 100 100"', 'viewBox="9 9 82 82"'));
    }
    // Kanten zwischen zwei benachbarten Seiten a und b
    const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
      const a = axes[i], b = axes[j];
      if (dot(a, b) !== 0) continue;
      const n = unit(add(a, b)), u = cross(a, b), v = cross(n, u);
      rect('lg-e', mul(add(a, b), h - c / 2), u, v, fw + ov, c * Math.SQRT2 + ov);
    }
    // Ecken: gleichseitiges Dreieck zwischen drei Kanten
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const n = unit([sx, sy, sz]);
      const A = [sx * h, sy * k, sz * k], B1 = [sx * k, sy * h, sz * k], B2 = [sx * k, sy * k, sz * h];
      let u = unit(sub(B2, B1));
      const v = unit(sub(mul(add(B1, B2), .5), A));
      if (dot(cross(u, v), n) < 0) u = mul(u, -1);
      const e = c * Math.SQRT2 * 1.12, H = e * Math.sqrt(3) / 2;
      const G = mul(add(add(A, B1), B2), 1 / 3);
      const apex = add(G, mul(v, -2 / 3 * H));
      piece('lg-c', sub(apex, mul(u, e / 2)), u, v, e, H);
    }
    return out.join('');
  }

  // size = Kantenlänge des ganzen Logos in px
  // opts.solo: nur der weiße Würfel, ohne Hintergrund, füllt die ganze Fläche
  function logoHtml(pal, size, opts = {}) {
    const ink = (PALETTES[pal] || PALETTES.petrol).ink;
    const die = cls => {
      const cfg = DICE[cls];
      const [rx, ry] = ORIENT[cfg.start];
      const s = opts.solo ? size : size * cfg.pct;
      const body = use3D()
        ? `<canvas class="lg-cv" data-s="${s}"></canvas>`
        : `<span class="lg-cube" style="transform:${cubeTransform(cfg, rx, ry)}">${cubePieces(s)}</span>`;
      return `<span class="lg-die ${cls}" style="--s:${s.toFixed(2)}px" data-rx="${rx}" data-ry="${ry}">` +
        `<span class="lg-float"><span class="lg-spin">${body}</span></span></span>`;
    };
    if (opts.solo) return `<span class="lg lg-solo" style="--ink:${ink}">${die('lg-d2')}</span>`;
    return `<span class="lg" style="--ink:${ink}"><span class="lg-bg"></span>${die('lg-d1')}${die('lg-d2')}</span>`;
  }

  // Echte 3D-Würfel per WebGL (dice3d.js); ohne WebGL bleibt die CSS-Variante
  const use3D = () => !!(window.Dice3D && window.Dice3D.supported());

  const mixWhite = (hex, w) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map(c => Math.round(c + (255 - c) * w));
    return '#' + ch.map(c => c.toString(16).padStart(2, '0')).join('');
  };

  function mountLogo(el, pal) {
    const p = PALETTES[pal] || PALETTES.petrol;
    el.querySelectorAll('.lg-die').forEach(die => {
      const cv = die.querySelector('.lg-cv');
      if (!cv) return;
      window.Dice3D.setup(cv, +cv.dataset.s);
      die._colors = die.classList.contains('lg-d2') ? ['#ffffff', p.ink] : [mixWhite(p.g1, .5), '#ffffff'];
      drawDie(die, +die.dataset.rx, +die.dataset.ry);
    });
  }

  function drawDie(die, rx, ry) {
    const cv = die.querySelector('.lg-cv');
    const cfg = DICE[[...die.classList].find(c => DICE[c])];
    if (!cv || !cfg || !die._colors) return;
    window.Dice3D.draw(cv, window.Dice3D.rotation(cfg.z, cfg.tx, cfg.ty, rx, ry), ...die._colors);
  }

  // cubic-bezier als Funktion (wie in CSS)
  function bezier(x1, y1, x2, y2) {
    const B = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
    return x => {
      let lo = 0, hi = 1, t = x;
      for (let i = 0; i < 20; i++) { t = (lo + hi) / 2; if (B(t, x1, x2) < x) lo = t; else hi = t; }
      return B(t, y1, y2);
    };
  }
  const rollEase = bezier(.22, .65, .3, 1);

  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mod360 = a => ((a % 360) + 360) % 360;

  // Würfeln: der Würfel hebt ab, überschlägt sich in 3D und landet auf einer zufälligen Seite
  function rollDie(die, delay = 0, dur = 1250, target) {
    const spin = die.querySelector('.lg-spin');
    const cube = die.querySelector('.lg-cube');
    const cv = die.querySelector('.lg-cv');
    const cfg = DICE[[...die.classList].find(c => DICE[c])];
    if (!spin || !(cube || cv) || !cfg || die.dataset.rolling) return;

    const n = target || 1 + Math.floor(Math.random() * 6);
    const [tx, ty] = ORIENT[n];
    const sx = mod360(+die.dataset.rx), sy = mod360(+die.dataset.ry);
    const dirX = Math.random() < .5 ? -1 : 1, dirY = Math.random() < .5 ? -1 : 1;
    // Ziel = gewünschte Seite + ein bis zwei volle Überschläge
    const ex = tx + dirX * 360 * (1 + (Math.random() < .5 ? 1 : 0));
    const ey = ty + dirY * 360;
    die.dataset.rx = ex; die.dataset.ry = ey;

    if (cv) {
      if (reducedMotion() || !spin.animate) { drawDie(die, ex, ey); return; }
      die.dataset.rolling = '1';
      const t0 = performance.now() + delay;
      const step = now => {
        const p = Math.max(0, Math.min(1, (now - t0) / dur));
        const e = rollEase(p);
        drawDie(die, sx + (ex - sx) * e, sy + (ey - sy) * e);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    } else {
      const end = cubeTransform(cfg, ex, ey);
      if (reducedMotion() || !cube.animate) { cube.style.transform = end; return; }
      die.dataset.rolling = '1';
      cube.style.transform = end;
      cube.animate(
        [{ transform: cubeTransform(cfg, sx, sy) }, { transform: end }],
        { duration: dur, delay, easing: 'cubic-bezier(.22, .65, .3, 1)', fill: 'backwards' });
    }
    const lift = spin.animate([
      { transform: 'translateY(0) scale(1)', easing: 'cubic-bezier(.2, .7, .4, 1)' },
      { transform: 'translateY(-42%) scale(1.1)', offset: .32, easing: 'cubic-bezier(.55, 0, .8, .4)' },
      { transform: 'translateY(0) scale(1)', offset: .7, easing: 'ease-out' },
      { transform: 'translateY(-7%) scale(1.02)', offset: .83, easing: 'ease-in' },
      { transform: 'translateY(0) scale(1)' },
    ], { duration: dur, delay });
    lift.onfinish = lift.oncancel = () => { delete die.dataset.rolling; };
  }

  function rollLogo(el) {
    const dice = el.querySelectorAll('.lg-die');
    if (dice.length === 1) return rollDie(dice[0], 0);
    if (dice[1]) rollDie(dice[1], 0);
    if (dice[0]) rollDie(dice[0], 160);
  }

  // Antippen des Logos auf der Startseite würfelt
  $('#homeLogo').addEventListener('click', e => { rollLogo(e.currentTarget); scheduleIdleRoll(); });

  // Ab und zu würfelt das Logo von selbst (Startseite & Spiel)
  let idleTimer;
  function scheduleIdleRoll() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      const el = S.screen === 'home' ? $('#homeLogo') : S.screen === 'game' ? $('#gameLogo') : null;
      if (el && !document.hidden && sheet.hidden && $('#winner').hidden && !reducedMotion()) rollLogo(el);
      scheduleIdleRoll();
    }, 7000 + Math.random() * 3000);
  }

  /* ================= Start ================= */
  if (!['home', 'setup', 'game'].includes(S.screen) || (S.screen === 'game' && !G())) S.screen = 'home';
  applyTheme();
  runIntro();
  scheduleIdleRoll();
  save();
  show();

  // Speicher als "dauerhaft" markieren, damit iOS ihn nicht aufräumt
  navigator.storage?.persist?.().catch(() => {});

  // Vorschaubilder der Farbwelten schon vorladen, damit sie im Menü sofort da sind

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    // Neue Version im Hintergrund geladen: unsichtbar aktivieren, sobald die App verlassen wird
    // (Spielstand ist immer gespeichert)
    let updateReady = false;
    navigator.serviceWorker.addEventListener('message', e => {
      if (e.data && e.data.type === 'kb-updated') updateReady = true;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && updateReady) location.reload();
    });
  }
})();
