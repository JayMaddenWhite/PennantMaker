// The Plaque product: find a conference season, line up its schools' pennants, point each one right or
// left (click its arrow box on the preview), style the board and download it. Uses the editor's helpers
// (PM.uiKit, set up by ui.js) and the plaque engine (PM.plaque).
window.PM = window.PM || {};
(function (PM) {
  const U = {};
  const K = () => PM.uiKit, P = () => PM.plaque;
  const KEY = 'pm_plaque';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let pl = null, busy = false, renderSeq = 0, renderT = 0, statusEl = null, statusMsg = '';

  // ---------- state ----------
  const fixup = (j) => {
    const b = P().blank();
    return Object.assign(b, j, { style: Object.assign(b.style, j.style || {}), title: Object.assign(b.title, j.title || {}), teams: (j.teams || []).filter((t) => t && t.d) });
  };
  const load = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.v === 1) return fixup(j); } catch {} return P().blank(); };
  let saveT = 0, warned = false;
  const write = () => {
    clearTimeout(saveT); saveT = 0;
    if (!pl) return;
    try { localStorage.setItem(KEY, JSON.stringify(pl)); }
    catch { if (!warned) { warned = true; K().toast('This plaque is too big to keep in the browser between visits: use Save plaque to keep it as a file', 5000); } }
  };
  const save = () => { clearTimeout(saveT); saveT = setTimeout(write, 400); };
  window.addEventListener('pagehide', () => { if (saveT) write(); });   // don't lose the last change when the tab closes
  U.get = () => (pl = pl || load());
  const changed = (rebuild) => { save(); if (rebuild) K().buildPanel(); queueView(); };
  const queueView = () => { clearTimeout(renderT); renderT = setTimeout(() => U.render(), 60); };
  const status = (msg) => { statusMsg = msg; if (statusEl) { statusEl.textContent = msg; statusEl.hidden = !msg; } };
  const teamOf = (id) => pl.teams.find((t) => t.id === id);

  // ---------- open / close / edit one pennant ----------
  U.open = () => {
    const st = K().st;
    if (st.plaqueEdit) { U.done(); return; }
    U.get(); st.plaque = true; st.sel = null;
    K().buildPanel(); K().render();
  };
  // Edit a school's pennant with the full editor, then come back.
  U.edit = (id) => {
    const st = K().st, t = teamOf(id); if (!t) return;
    st.plaqueStash = { d: JSON.stringify(st.d), lastTeam: st.lastTeam, mode: st.mode };
    st.plaqueEdit = id; st.plaque = false; st.mode = 'manual'; st.sel = null;
    K().replaceDesign(clone(t.d), { fit: false });
    K().toast(`Editing ${t.name}. Click Done (top of the panel) to put it back on the plaque.`, 4200);
  };
  const restore = () => {
    const st = K().st, s = st.plaqueStash || {};
    st.plaqueEdit = null; st.plaqueStash = null; st.plaque = true;
    if (s.mode) st.mode = s.mode;
    st.lastTeam = s.lastTeam || null;
    K().replaceDesign(s.d ? JSON.parse(s.d) : PM.defaultDesign(), { fit: false });
  };
  U.done = () => {
    const st = K().st, t = teamOf(st.plaqueEdit);
    if (t) {
      if (PM.productOf(st.d) !== 'pennant') { K().toast('A plaque holds pennants: switch back to Pennant, or Cancel', 4000); return; }
      t.d = clone(st.d); t.d.flip = false; t.rev = (t.rev || 0) + 1; save();
    }
    restore();
    if (t) K().toast(`${t.name} updated on the plaque`, 2000);
  };
  U.cancel = () => { restore(); K().toast('No changes made', 1500); };
  U.editBar = () => {
    const { h } = K(), t = teamOf(K().st.plaqueEdit);
    return h('div', { class: 'plaque-edit' }, h('span', {}, `Editing ${t ? t.name : 'a pennant'} for the plaque`),
      h('div', { class: 'btns' }, h('button', { class: 'primary', type: 'button', onclick: U.done }, 'Done: back to the plaque'), h('button', { type: 'button', onclick: U.cancel }, 'Cancel')));
  };

  // ---------- building ----------
  const opts = () => ({ tpl: pl.style.tpl, wordmark: pl.style.wordmark, stamp: pl.style.stamp ? pl.confLogo : null });
  async function find() {
    const { toast } = K(), sport = P().sport(pl.sport), season = P().season(pl.season, sport);
    if (!String(pl.conf || '').trim()) { toast('Type the conference first, e.g. Big East'); return; }
    if (!season) { toast('Type the season, e.g. 1988-89'); return; }
    if (busy) return;
    busy = true; K().buildPanel();
    status(`Looking up the ${season.label} ${P().confName(pl.conf)} on Wikipedia…`);
    try {
      const r = await P().lookup(pl.conf, season, sport);
      Object.assign(pl, { confFull: r.confFull, champion: r.champion, source: r.title, confLogo: null, teams: [] });
      pl.season = season.label;
      if (r.logo) {
        pl.confLogo = await PM.sources.imageData(r.logo).catch(() => null);
        const cs = pl.confLogo ? await PM.colors.extract(pl.confLogo, 4).catch(() => []) : [];
        const c = cs.find((x) => PM.colors.lum(x) < 0.6); if (c) pl.color = c;
      }
      pl.title = P().titleFor(pl);
      changed(true);
      for (let i = 0; i < r.teams.length; i++) {
        const e = r.teams[i];
        status(`Making the ${e.name} pennant (${i + 1} of ${r.teams.length})…`);
        try {
          const team = await P().resolve(e, sport, season, { vintage: pl.style.vintage });
          const d = await P().build(team, sport, opts());
          const t = P().newTeam(e.name, d, e.short); t.era = team.eraLabel || ''; t.eraMissing = !!team.eraMissing;
          pl.teams.push(t);
        } catch (er) { console.warn(e.name, er); toast(`Could not make ${e.name}: ${er.message}`, 4000); }
        P().arrange(pl, 'in'); changed(true);
      }
      toast(`${pl.teams.length} schools from the ${season.label} ${pl.confFull}. Click an arrow on the preview to point a pennant the other way.`, 5000);
    } catch (e) { toast(e.message, 6000); }
    finally { busy = false; status(''); changed(true); }
  }
  // A school picked in the search (or typed in the list) -> its pennant at the end of the plaque.
  async function addTeam(t0, label) {
    const { toast } = K(), sport = P().sport(pl.sport), season = P().season(pl.season, sport);
    try {
      status(`Making the ${t0.name} pennant…`);
      let t = t0;
      if (t.source === 'Wikipedia' && !t.detailed) t = await PM.sources.wikiDetails(t);
      if (pl.style.vintage && season && !t.highSchool) { const e = await PM.auto.withEra(t, season.start, false).catch(() => null); if (e && !e.eraMissing) t = e; }
      const d = await P().build(t, sport, opts());
      pl.teams.push(P().newTeam(label || t.name, d, t.location));
      const vis = pl.teams.filter((x) => x.show);
      if (vis.length > 1) { const L = P().layout(pl, vis.length, 1000), s = L.slots[vis.length - 1]; vis[vis.length - 1].flip = L.cols > 1 && s.col >= L.cols / 2; }
      changed(true); toast(`${t.name} added`, 2000);
    } catch (e) { toast(`Could not add ${t0.name}: ${e.message}`, 4000); }
    finally { status(''); }
  }
  async function addNames(text) {
    const names = String(text || '').split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);
    if (!names.length) return;
    const sport = P().sport(pl.sport), season = P().season(pl.season, sport);
    busy = true; K().buildPanel();
    for (const [i, name] of names.entries()) {
      status(`Looking up ${name} (${i + 1} of ${names.length})…`);
      try {
        const team = await P().resolve({ name, short: name }, sport, season, { vintage: pl.style.vintage });
        pl.teams.push(P().newTeam(team.name, await P().build(team, sport, opts()), name));
        changed(true);
      } catch (e) { K().toast(`Could not find ${name}: ${e.message}`, 3500); }
    }
    P().arrange(pl, 'in');
    busy = false; status(''); changed(true);
  }
  // Rebuild every pennant (after changing the background, wordmarks or the conference stamp).
  async function rebuildAll() {
    const sport = P().sport(pl.sport), season = P().season(pl.season, sport);
    busy = true; K().buildPanel();
    for (const [i, t] of pl.teams.entries()) {
      status(`Rebuilding ${t.name} (${i + 1} of ${pl.teams.length})…`);
      try {
        const team = await P().resolve({ name: t.name, short: t.short || t.name }, sport, season, { vintage: pl.style.vintage });
        t.d = await P().build(team, sport, opts()); t.rev = (t.rev || 0) + 1; t.era = team.eraLabel || ''; t.eraMissing = !!team.eraMissing;
        changed(false);
      } catch (e) { K().toast(`Could not rebuild ${t.name}: ${e.message}`, 3500); }
    }
    busy = false; status(''); changed(true);
  }

  // ---------- files ----------
  const fileBase = () => [pl.title.top, pl.title.main, pl.title.sub].filter(Boolean).join(' ').replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '').replace(/\s+/g, ' ').trim() || 'Conference plaque';
  const titleCase = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/'S\b/g, "'s");
  // JPEG is far smaller (wood grain doesn't compress as PNG); a see-through board stays PNG.
  const asJpeg = () => pl.exportFmt === 'jpg' && pl.style.bg !== 'transparent';
  const plaqueFile = async (c) => {
    if (!asJpeg()) return { blob: await PM.out.canvasBlob(c), ext: 'png' };
    const j = document.createElement('canvas'); j.width = c.width; j.height = c.height;
    const x = j.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, j.width, j.height); x.drawImage(c, 0, 0);
    return { blob: await new Promise((res) => j.toBlob(res, 'image/jpeg', 0.92)), ext: 'jpg' };
  };
  async function downloadPng(width) {
    const { toast } = K();
    if (!pl.teams.some((t) => t.show)) { toast('Add some schools first'); return; }
    status(`Drawing the plaque at ${width} px…`);
    try { const r = await P().render(pl, { width }); const f = await plaqueFile(r.canvas); await PM.out.saveAs(f.blob, `${titleCase(fileBase())} plaque.${f.ext}`); }
    catch (e) { toast('Could not draw the plaque: ' + e.message, 5000); }
    finally { status(''); }
  }
  async function downloadZip(width) {
    const { toast } = K();
    if (!pl.teams.some((t) => t.show)) { toast('Add some schools first'); return; }
    status('Drawing each pennant…');
    try {
      const files = await P().pennantFiles(pl, { width: Math.min(width, 3000) });
      const r = await P().render(pl, { width });
      const f = await plaqueFile(r.canvas);
      files.unshift({ name: `${titleCase(fileBase())} plaque.${f.ext}`, data: f.blob });
      files.push({ name: `${titleCase(fileBase())}.plaque.json`, data: JSON.stringify(pl) });
      await PM.out.saveAs(await PM.zip(files), `${titleCase(fileBase())} pennants.zip`);
    } catch (e) { toast('Could not make the ZIP: ' + e.message, 5000); }
    finally { status(''); }
  }

  // ---------- panel ----------
  U.panel = (p) => {
    const { h, row, toast } = K(); U.get();
    const sport = P().sport(pl.sport);
    const text = (val, ph, set, attrs = {}) => { const i = h('input', Object.assign({ type: 'text', value: val || '', placeholder: ph }, attrs)); i.addEventListener('input', () => set(i.value)); return i; };
    const select = (val, options, set) => { const s = h('select', {}, options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(val) }, l))); s.addEventListener('change', () => set(s.value)); return s; };
    const check = (val, label, set) => { const c = h('input', { type: 'checkbox', checked: !!val }); c.addEventListener('change', () => set(c.checked)); return h('label', { class: 'chk' }, c, label); };
    const slider = (val, min, max, step, set, fmt) => {
      const r = h('input', { type: 'range', min, max, step, value: val }), out = h('span', { class: 'fine', style: 'margin:0;min-width:38px' }, fmt(val));
      r.addEventListener('input', () => { out.textContent = fmt(+r.value); set(+r.value); });
      return h('div', { class: 'col', style: 'flex-wrap:nowrap' }, r, out);
    };
    const style = (k, rebuild) => (v) => { pl.style[k] = v; changed(rebuild); };

    p.append(h('h2', {}, 'Conference plaque'),
      h('p', { class: 'lead' }, "Every school's pennant from one conference season on one plaque. Click the arrow box on a pennant to point it the other way."));
    statusEl = h('p', { class: 'suggest plaque-status', hidden: !statusMsg }, statusMsg);
    p.append(statusEl);

    // 1. the season
    const dl = h('datalist', { id: 'plaqueConfs' }, P().CONF_LIST.map((c) => h('option', { value: c })));
    p.append(h('div', { class: 'card' }, h('h3', {}, '1. Find a conference season'),
      h('div', { class: 'sec-body', style: 'padding:0' },
        row('Conference', h('div', {}, text(pl.conf, 'e.g. Big East', (v) => { pl.conf = v; save(); }, { list: 'plaqueConfs' }), dl)),
        row('Season', text(pl.season, sport.cross ? 'e.g. 1988-89' : 'e.g. 1988', (v) => { pl.season = v; save(); })),
        row('Sport', select(pl.sport, P().SPORTS.map((s) => [s.id, s.label]), (v) => { pl.sport = v; save(); K().buildPanel(); })),
        row('Logos', check(pl.style.vintage, 'From that season (vintage, when known)', (v) => { pl.style.vintage = v; save(); })),
        h('div', { class: 'btns' }, h('button', { class: 'primary', type: 'button', disabled: busy, onclick: find }, busy ? 'Working…' : 'Find the schools')),
        h('p', { class: 'fine', style: 'margin:0' }, "The schools come from Wikipedia's standings for that season; logos and colors from ESPN or each school's Wikipedia page. Check them: you can add, remove, reorder and edit any of them.")),
    ));

    // 2. the schools
    const list = h('div', { class: 'plaque-list' });
    pl.teams.forEach((t, i) => {
      const move = (dir) => { const j = i + dir; if (j < 0 || j >= pl.teams.length) return; [pl.teams[i], pl.teams[j]] = [pl.teams[j], pl.teams[i]]; changed(true); };
      const thumb = t.d.mark && t.d.mark.src ? h('img', { src: t.d.mark.src, alt: '' }) : h('span', { class: 'dot', style: `background:${(t.d.palette && t.d.palette.primary) || '#556'}` });
      const show = h('input', { type: 'checkbox', checked: t.show, title: 'Show on the plaque' });
      show.addEventListener('change', () => { t.show = show.checked; changed(false); });
      const name = h('input', { type: 'text', value: t.name, 'aria-label': 'School' });
      name.addEventListener('change', () => { t.name = name.value; save(); });
      list.append(h('div', { class: 'prow' + (t.show ? '' : ' off') }, show, h('span', { class: 'pthumb' }, thumb), name,
        h('button', { type: 'button', class: 'dir', title: t.flip ? 'Points left (hangs from the right). Click to point it right' : 'Points right (hangs from the left). Click to point it left',
          onclick: () => { t.flip = !t.flip; changed(true); } }, t.flip ? '◀' : '▶'),
        h('button', { type: 'button', class: 'mini', title: 'Move up', disabled: i === 0, onclick: () => move(-1) }, '↑'),
        h('button', { type: 'button', class: 'mini', title: 'Move down', disabled: i === pl.teams.length - 1, onclick: () => move(1) }, '↓'),
        h('button', { type: 'button', class: 'mini', title: 'Edit this pennant (logo, colors, lettering…)', onclick: () => U.edit(t.id) }, 'Edit'),
        h('button', { type: 'button', class: 'mini', title: 'Remove', onclick: () => { pl.teams.splice(i, 1); changed(true); } }, '×')));
      if (t.eraMissing && pl.style.vintage) list.append(h('p', { class: 'fine', style: 'margin:-2px 0 2px 30px' }, 'No logo history found: using the current logo.'));
    });
    const arrange = (how, label) => h('button', { type: 'button', onclick: () => { P().arrange(pl, how); changed(true); } }, label);
    const paste = h('textarea', { rows: 4, placeholder: 'One school per line, e.g.\nGeorgetown\nSyracuse\nVillanova' });
    p.append(h('div', { class: 'card' }, h('h3', {}, `2. Schools (${pl.teams.filter((t) => t.show).length} on the plaque)`),
      pl.teams.length ? h('div', { class: 'btns', style: 'margin-bottom:8px' }, arrange('in', 'Face in'), arrange('out', 'Face out'), arrange('right', 'All point right'), arrange('left', 'All point left'), arrange('alternate', 'Alternate rows')) : null,
      list,
      h('details', { class: 'subsec' }, h('summary', {}, 'Add a school'), K().teamSearch((t) => addTeam(t))),
      h('details', { class: 'subsec' }, h('summary', {}, 'Add several by name'), paste,
        h('div', { class: 'btns', style: 'margin-top:6px' }, h('button', { type: 'button', disabled: busy, onclick: () => addNames(paste.value) }, 'Add these'))),
      pl.teams.length ? h('div', { class: 'btns', style: 'margin-top:8px' }, h('button', { type: 'button', disabled: busy, onclick: rebuildAll, title: 'Make every pennant again with the settings below' }, 'Rebuild all pennants'),
        h('button', { type: 'button', onclick: () => { if (confirm('Remove every school from the plaque?')) { pl.teams = []; changed(true); } } }, 'Remove all')) : null));

    // 3. the look
    const tplOpts = [['match', 'Match the sport'], ...PM.templatesFor('pennant').map(([k, v]) => [k, v.name])];
    const logoIn = h('input', { type: 'file', accept: 'image/*', hidden: true });
    logoIn.addEventListener('change', async () => {
      const f = logoIn.files[0]; logoIn.value = ''; if (!f) return;
      const r = new FileReader(); r.onload = () => { pl.confLogo = r.result; pl.style.logos = true; changed(true); }; r.readAsDataURL(f);
    });
    const T = pl.title;
    p.append(h('div', { class: 'card' }, h('h3', {}, '3. The plaque'),
      h('div', { class: 'sec-body', style: 'padding:0' },
        row('Top line', text(T.top, 'e.g. 1988–89', (v) => { T.top = v; changed(false); })),
        row('Title', text(T.main, 'e.g. BIG EAST CONFERENCE', (v) => { T.main = v; changed(false); })),
        row('Bottom line', text(T.sub, "e.g. MEN'S BASKETBALL", (v) => { T.sub = v; changed(false); })),
        row('Lettering', select(pl.style.font, ['Cinzel Black', 'Oswald', 'Graduate', 'Playfair Display Bold', 'Bebas Neue', 'Alfa Slab One', 'Libre Baskerville Bold'].map((f) => [f, f]), style('font'))),
        row('Header', h('div', { class: 'col' }, check(pl.style.header, 'Show', style('header', true)), check(pl.style.plate, 'Brass plate', style('plate')),
          check(pl.style.logos, 'Conference logo', style('logos')), h('button', { type: 'button', class: 'swap', onclick: () => logoIn.click() }, pl.confLogo ? 'Change logo' : 'Add logo'), logoIn)),
        row('Board', select(pl.style.bg, [['wood', 'Walnut board'], ['felt', 'Felt in a wood frame'], ['wall', 'Beige wall'], ['white', 'White'], ['transparent', 'Transparent']], style('bg', true))),
        pl.style.bg === 'felt' ? row('Felt color', (() => { const c = h('input', { type: 'color', value: pl.color || '#1f3a6b' }); c.addEventListener('input', () => { pl.color = c.value; changed(false); }); return c; })()) : null,
        row('Pennants', h('div', { class: 'col' }, select(pl.style.look, [['felt', 'Felt'], ['flat', 'Flat']], style('look')), check(pl.style.aged, 'Aged', style('aged')))),
        row('Columns', select(pl.style.cols, [[0, 'Automatic'], [1, '1'], [2, '2'], [3, '3'], [4, '4']], (v) => { pl.style.cols = +v; P().arrange(pl, 'in'); changed(true); })),
        row('Order', select(pl.style.order, [['down', 'Down each column'], ['across', 'Across each row']], (v) => { pl.style.order = v; P().arrange(pl, 'in'); changed(true); })),
        row('Length', slider(pl.style.length, 0.5, 1, 0.01, style('length'), (v) => Math.round(v * 100) + '%')),
        row('Overlap', slider(pl.style.overlap, 0, 0.6, 0.01, style('overlap'), (v) => Math.round(v * 100) + '%')),
        row('In front', select(pl.style.front, [['down', 'Lower pennants'], ['up', 'Upper pennants']], style('front'))),
        row('Shape', select(pl.style.shape, [['fit', 'Fit the pennants'], ['3:4', 'Portrait 3:4'], ['2:3', 'Portrait 2:3'], ['4:5', 'Portrait 4:5'], ['1:1', 'Square'], ['4:3', 'Landscape 4:3'], ['16:9', 'Wide 16:9']], style('shape'))),
        h('details', { class: 'subsec' }, h('summary', {}, 'Pennant style (rebuilds the pennants)'),
          h('div', { class: 'sub-body' },
            row('Background', select(pl.style.tpl, tplOpts, (v) => { pl.style.tpl = v; save(); })),
            row('Lettering', check(pl.style.wordmark, "Team wordmarks when found (slower)", (v) => { pl.style.wordmark = v; save(); })),
            row('Stamp', check(pl.style.stamp, 'Conference logo on each pennant', (v) => { pl.style.stamp = v; save(); })),
            h('div', { class: 'btns' }, h('button', { type: 'button', disabled: busy || !pl.teams.length, onclick: rebuildAll }, 'Rebuild all pennants')))),
      )));

    // 4. download
    const width = select(pl.exportW || 3600, [[2400, '2400 px wide'], [3600, '3600 px wide'], [4800, '4800 px wide (print)']], (v) => { pl.exportW = +v; save(); });
    const fmt = select(pl.exportFmt || 'png', [['png', 'PNG (best quality)'], ['jpg', 'JPEG (much smaller file)']], (v) => { pl.exportFmt = v; save(); });
    if (pl.style.bg === 'transparent') { fmt.value = 'png'; fmt.disabled = true; fmt.title = 'A see-through board needs PNG'; }
    const open = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    open.addEventListener('change', async () => {
      const f = open.files[0]; open.value = ''; if (!f) return;
      try { const j = JSON.parse(await f.text()); if (j.v !== 1 || !Array.isArray(j.teams)) throw new Error(); pl = fixup(j); P().cache.clear(); changed(true); toast('Opened ' + f.name); }
      catch { toast('That file is not a saved plaque'); }
    });
    p.append(h('div', { class: 'card' }, h('h3', {}, '4. Download'),
      h('div', { class: 'sec-body', style: 'padding:0' },
        row('Size', width),
        row('Format', fmt),
        h('div', { class: 'btns' },
          h('button', { class: 'primary', type: 'button', onclick: () => downloadPng(+width.value) }, 'Download plaque'),
          h('button', { type: 'button', onclick: () => downloadZip(+width.value), title: 'The plaque, each pennant on its own (pointing its way) and the plaque file' }, 'Plaque + each pennant (ZIP)')),
        h('div', { class: 'btns' },
          h('button', { type: 'button', onclick: () => PM.out.saveAs(new Blob([JSON.stringify(pl)], { type: 'application/json' }), `${titleCase(fileBase())}.plaque.json`) }, 'Save plaque'),
          h('button', { type: 'button', onclick: () => open.click() }, 'Open plaque'), open,
          h('button', { type: 'button', onclick: () => { if (!pl.teams.length || confirm('Start a new plaque? (Save this one first to keep it.)')) { pl = P().blank(); P().cache.clear(); changed(true); } } }, 'New plaque')),
        pl.source ? h('p', { class: 'fine', style: 'margin:0' }, 'Schools from Wikipedia: ', h('a', { href: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(pl.source.replace(/ /g, '_')), target: '_blank', rel: 'noopener' }, pl.source.replace(/^Template:/, '')), pl.champion ? ` · Champion: ${pl.champion}` : '') : null)));
  };

  // ---------- preview with the clickable arrow boxes ----------
  U.render = async () => {
    const { h } = K(); U.get();
    const stage = document.querySelector('#stage'), hint = document.querySelector('#stageHint');
    const seq = ++renderSeq;
    stage.classList.remove('aging');
    if (!pl.teams.some((t) => t.show && t.d)) {
      stage.innerHTML = '';
      stage.append(h('div', { class: 'plaque-empty' }, h('b', {}, 'Your conference plaque goes here'),
        h('span', {}, 'Type a conference and a season (say, Big East 1988-89) and click Find the schools, or add schools one by one.')));
      if (hint) hint.textContent = '';
      return;
    }
    if (!stage.querySelector('.plaque-view')) { stage.innerHTML = ''; stage.append(h('div', { class: 'busy' }, 'Drawing the plaque…')); }
    try {
      const W = Math.round(Math.min(1800, Math.max(1000, stage.clientWidth * Math.min(2, window.devicePixelRatio || 1))));
      const r = await P().render(pl, { width: W });
      if (seq !== renderSeq) return;
      const c = r.canvas, Wc = c.width, Hc = c.height;
      const view = h('div', { class: 'plaque-view' }, c);
      for (const b of r.boxes) {
        const t = teamOf(b.id), cx = b.flip ? b.x + b.w * 0.94 : b.x + b.w * 0.06;
        view.append(h('button', {
          type: 'button', class: 'pflip' + (b.flip ? ' left' : ''), style: `left:${(cx / Wc) * 100}%;top:${((b.y + b.h * 0.5) / Hc) * 100}%`,
          title: `${b.name}: points ${b.flip ? 'left' : 'right'}. Click to point it ${b.flip ? 'right' : 'left'}`, 'aria-label': `Point ${b.name} ${b.flip ? 'right' : 'left'}`,
          onclick: () => { if (t) { t.flip = !t.flip; save(); K().buildPanel(); U.render(); } },
        }, b.flip ? '◀' : '▶'));
        view.append(h('div', { class: 'phit', style: `left:${(b.x / Wc) * 100}%;top:${(b.y / Hc) * 100}%;width:${(b.w / Wc) * 100}%;height:${(b.h / Hc) * 100}%` }));
      }
      stage.innerHTML = ''; stage.append(view);
      if (hint) hint.textContent = 'Click the arrow box on a pennant to point it the other way.';
    } catch (e) {
      console.error(e);
      if (seq === renderSeq) { stage.innerHTML = ''; stage.append(h('p', {}, 'Preview failed: ' + e.message)); }
    }
  };

  PM.plaqueUI = U;
})(window.PM);
