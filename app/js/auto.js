// Automatic design: team record (from lookup or CSV) → full pennant design.
window.PM = window.PM || {};
(function (PM) {
  const A = {};

  // team: {name, location, nickname, primary, secondary, tertiary, logo, ...}
  // opts: {style, order, stamps: true, keepLogo}
  A.fromTeam = async (team, base, opts = {}) => {
    if (team.source === 'Wikipedia' && !team.detailed) team = await PM.sources.wikiDetails(team);
    const d = base ? JSON.parse(JSON.stringify(base)) : PM.defaultDesign();
    d.name = team.name || d.name;
    // posters and cards fill their own lettering (A.posterText); pennants and banners start from city / nickname
    if (!PM.isPoster(d)) { d.line1.text = team.location ?? d.line1.text; d.line2.text = team.nickname ?? d.line2.text; }
    // a high school with no team name on record: its own name is the big line, the town above it
    if (team.highSchool && !team.nickname && !PM.isPoster(d)) {
      d.line2.text = team.location; d.line1.text = team.city && team.city.toLowerCase() !== String(team.location).toLowerCase() ? team.city : '';
    }
    if (opts.order) d.stripes.order = opts.order;

    // schools never inherit the previous team's logo: no logo on record means the text-only monogram below
    let logoData = team.highSchool ? null : d.mark.src;
    if (team.logo && !opts.keepLogo) {
      try { logoData = await PM.sources.imageData(team.logo); } catch (e) { console.warn('logo', e); }
    }
    d.mark.src = logoData || null;

    if (opts.stamps !== false) {
      const st = await PM.sources.stampsFor(team).catch(() => []);
      for (let i = 0; i < 2; i++) {
        const it = d.stamps.items[i];
        if (st[i]) { try { it.src = await PM.sources.imageData(st[i].url); it.label = st[i].label; it.show = true; } catch {} }
        else if (!it.src) it.show = i === 0 ? it.show : false;
      }
    }

    const logoColors = logoData ? await PM.colors.extract(logoData, 6) : [];
    // Vintage logos: take the colors from that era's logo (today's team colors may differ)
    const fromLogo = team.colorsFromLogo ? logoColors.filter((c) => PM.colors.lum(c) < 0.8) : [];
    const pal = PM.colors.fixPalette({
      primary: fromLogo[0] || team.primary || logoColors[0] || '#3a3839',
      secondary: fromLogo[1] || team.secondary || logoColors[1],
      tertiary: fromLogo[2] || team.tertiary || logoColors[2],
      field: d.field.color || PM.DEFAULT_FIELD,
    }, logoColors);
    // posters: the player's name, a team caption and a signature; colors from the team, no wordmark
    if (PM.isPoster(d)) {
      A.posterText(d, team, opts.poster || {});
      PM.colors.applyPalette(d, pal, d.wordStyle);
      await A.fit(d);
      return d;
    }
    // text-only design: a school without an approved logo gets a felt monogram in its colors
    if (team.highSchool && !d.mark.src) { d.mark.src = await A.monogram(team, pal); d.mark.show = true; }
    // team names always start out in capitals (a tall first capital throws off the pennant's taper)
    for (const k of ['line1', 'line2', 'extra']) if (!PM.isLocked(d, k)) d[k].caps = true;
    if (PM.isBanner(d)) A.bannerText(d, team, opts.banner || {});
    PM.colors.applyPalette(d, pal, opts.style || d.wordStyle);
    const wmKey = PM.isBanner(d) ? 'extra' : 'line2';
    if (opts.wordmark !== false && !PM.isLocked(d, wmKey)) await A.useWordmark(d, team, wmKey);
    await A.autoKnockouts(d); // thin felt outline only where a logo would disappear into a stripe
    A.layoutText(d);
    await A.fit(d);
    return d;
  };

  // ---------- Automatic knockouts ----------
  // The stripe / pattern colors of the current background (what a logo can disappear into).
  const PATTERN = {
    classic: (d) => d.stripes.show && [d.stripes.colorA, d.stripes.colorB], hoops: (d) => d.hoops.show && [d.hoops.wedge, d.hoops.stripe],
    hockey: (d) => d.hockey.show && [d.hockey.color], edge: (d) => d.edge.show && [d.edge.colorA, d.edge.colorB],
    split: (d) => d.split.show && [d.split.top, d.split.bottom, d.split.divider], bands: (d) => d.bands.show && [d.bands.colorA, d.bands.colorB],
    gridiron: (d) => d.grid.show && [d.grid.field, d.grid.endzone, d.grid.lines],
  };
  A.patternColors = (d) => {
    const t = PM.TEMPLATES[d.template] || {};
    const list = t.poster ? [] : t.banner ? (d.bnr && d.bnr.show ? [d.bnr.colorA, d.bnr.colorB] : []) : ((PATTERN[d.template] || (() => []))(d) || []);
    return list.map((c) => PM.colors.norm(c)).filter(Boolean);
  };
  const inkCache = new Map();
  const inks = (src) => {
    if (!src) return Promise.resolve([]);
    if (!inkCache.has(src)) inkCache.set(src, PM.colors.extract(src, 6, 0.02).catch(() => []));
    return inkCache.get(src);
  };
  A.AUTO_KO_W = 4; // one thickness for every automatic outline, so similar-size logos match
  // Give each logo / wordmark image a thin felt outline when one of its main colors is close to a stripe color, and
  // take it off when nothing clashes. Locked parts are left alone. Returns true if anything changed.
  A.autoKnockouts = async (d) => {
    const C = PM.colors, pat = A.patternColors(d);
    const clash = async (srcs) => {
      if (!pat.length) return false;
      for (const s of srcs) if ((await inks(s)).some((c) => pat.some((p) => C.dist(c, p) < 48))) return true;
      return false;
    };
    const parts = [
      ['mark', () => d.mark.show && d.mark.src ? [d.mark.src] : [], () => d.mark.knockout],
      ['stamps', () => d.stamps.items.filter((it) => it.show && it.src).map((it) => it.src), () => d.stamps.ko],
      ['maker', () => d.maker.show && d.maker.src ? [d.maker.src] : [], () => d.maker.ko],
      ...['line1', 'line2', 'extra'].map((k) => [k, () => (PM.lineUsesImg(d[k]) ? [d[k].img] : []), () => d[k].ko]),
    ];
    let ch = false;
    for (const [key, srcs, ko] of parts) {
      const list = srcs(), k = ko();
      if (!list.length || !k || PM.isLocked(d, key)) continue;
      const on = await clash(list);
      const want = { on, shape: 'outline', w: A.AUTO_KO_W, color: d.field.color };
      if (k.on !== on || (on && (k.w !== want.w || k.color !== want.color || k.shape !== 'outline'))) { Object.assign(k, on ? want : { on: false }); ch = true; }
    }
    return ch;
  };

  // ---------- Text-only logo ----------
  // Initials for a monogram: "Amite County" -> "AC", "Pillow" -> "P", "Saint Joseph" -> "SJ" (at most 3 letters).
  A.initials = (name) => {
    const w = String(name || '').replace(/[^A-Za-z0-9 \-']/g, ' ').split(/[\s-]+/).filter((x) => x && !/^(of|the|and|at|for)$/i.test(x));
    return (w.length > 3 ? w.filter((x) => !/^(county|city|high|school)$/i.test(x)) : w).slice(0, 3).map((x) => x[0].toUpperCase()).join('') || '?';
  };
  // A felt-style monogram drawn on a canvas (so it can use the app's web fonts), returned as a PNG data URL.
  A.monogram = async (team, pal = {}) => {
    const C = PM.colors, size = 600, cv = document.createElement('canvas'); cv.width = cv.height = size;
    const x = cv.getContext('2d'), P = C.norm(pal.primary || team.primary) || '#1d2c5e';
    const light = [pal.secondary, team.secondary, '#ffffff', '#f2b51c'].map((c) => C.norm(c)).find((c) => c && C.contrast(c, P) >= 2) || '#ffffff';
    const txt = A.initials(team.location || team.name);
    await document.fonts.load('400 200px "Graduate"').catch(() => {});
    const r = size / 2 - 10;
    x.beginPath(); x.arc(size / 2, size / 2, r, 0, Math.PI * 2); x.fillStyle = light; x.fill();           // outer ring
    x.beginPath(); x.arc(size / 2, size / 2, r - 26, 0, Math.PI * 2); x.fillStyle = P; x.fill();         // field
    x.beginPath(); x.arc(size / 2, size / 2, r - 44, 0, Math.PI * 2); x.lineWidth = 6; x.setLineDash([18, 12]); x.strokeStyle = light; x.stroke(); // stitching
    x.setLineDash([]);
    let fs = txt.length === 1 ? 330 : txt.length === 2 ? 250 : 180;
    x.font = `400 ${fs}px "Graduate", "Oswald", sans-serif`;
    while (x.measureText(txt).width > size * 0.62 && fs > 80) { fs -= 10; x.font = `400 ${fs}px "Graduate", "Oswald", sans-serif`; }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineJoin = 'round'; x.lineWidth = fs * 0.07; x.strokeStyle = C.contrast('#141414', P) > 1.6 ? '#141414' : '#ffffff';
    x.strokeText(txt, size / 2, size / 2 + fs * 0.05);
    x.fillStyle = light; x.fillText(txt, size / 2, size / 2 + fs * 0.05);
    return cv.toDataURL('image/png');
  };

  // Image facts: aspect ratio + average color of the inked pixels.
  const inkOf = (data) => new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const w = Math.min(300, img.naturalWidth), h = Math.round(img.naturalHeight * w / img.naturalWidth) || 1;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, w, h);
      const px = cx.getImageData(0, 0, w, h).data; let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
      res({ ar: img.naturalWidth / img.naturalHeight, ink: n ? PM.colors.hex(r / n, g / n, b / n) : null, cover: n / (w * h) });
    };
    img.onerror = () => res(null);
    img.src = data;
  });
  // The team's real wordmark goes in the big line when one is found and reads on the felt; otherwise the font.
  A.useWordmark = async (d, team, key = 'line2') => {
    const l2 = d[key], solo = key === 'line2';
    const wasAuto = l2.autoImg;
    let found = null;
    for (const c of await PM.sources.wordmarks(team, team.eraLabel ? parseInt(team.eraLabel, 10) : 0).catch(() => [])) {
      try {
        const data = await PM.sources.imageData(c.url);
        const f = await inkOf(data);
        if (!f || !f.ink || f.ar < 1.5 || f.cover < 0.04) continue;            // not lettering-shaped / empty
        // colour behind the lettering: the felt, or the pattern on full-colour backgrounds (Gridiron, Split)
        const behind = d.template === 'gridiron' ? d.grid.field : d.template === 'split' ? d.split.top : d.field.color;
        const C = PM.colors;
        if (C.contrast(f.ink, behind) >= 1.6) { found = { data, ar: f.ar, from: c.from, ko: false }; break; }
        // dark lettering on a dark field: cut it out with a felt-coloured edge, if the felt itself reads against it
        if (behind !== d.field.color && C.contrast(f.ink, d.field.color) >= 1.6) { found = { data, ar: f.ar, from: c.from, ko: true }; break; }
      } catch {}
    }
    if (found) {
      Object.assign(l2, { show: true, useImg: true, img: found.data, imgAR: found.ar, imgScale: 1.15, autoImg: true, imgFrom: found.from });
      // banners: the wordmark sits in the gap between the logo and the title lines
      if (!solo && PM.isBanner(d) && !PM.isLocked(d, key)) Object.assign(l2, { size: 80, y: 915, imgScale: 1 });
      l2.ko = Object.assign({}, l2.ko, { on: found.ko, shape: 'outline', w: 5, color: d.field.color });
      if (solo) d.line1.show = false; // the wordmark already carries the name
    } else if (wasAuto) {
      Object.assign(l2, { useImg: false, img: null, autoImg: false, imgFrom: null });
      if (l2.ko) l2.ko.on = false;
      if (solo) d.line1.show = true;
    }
    return !!found;
  };

  // Vintage: swap in the logo the team used in `year` (from Logopedia), and optionally the name it had then.
  A.withEra = async (team, year, useName = true) => {
    const h = await PM.sources.logoHistory(team.wikiTitle || team.name).catch(() => null);
    if (!h || !h.eras.length) return Object.assign({}, team, { eraMissing: true });
    const e = PM.sources.pickEra(h.eras, year);
    const t = Object.assign({}, team, { logo: e.url, eraLabel: `${e.from}–${e.to >= new Date().getFullYear() ? 'now' : e.to}`, colorsFromLogo: true, leagueGuess: h.league, eras: h.eras });
    if (team.source === 'Logopedia' && h.league) t.leagueLabel = h.league;
    if (useName && e.team && e.team.toLowerCase() !== (team.name || '').toLowerCase() && e.team.split(' ').length > 1) {
      const w = e.team.split(' ');
      t.name = e.team; t.location = w.slice(0, -1).join(' '); t.nickname = w[w.length - 1];
    }
    return t;
  };

  // Single-line names get centered bigger; short line1 stays small above.
  A.layoutText = (d) => {
    const L = (PM.TEMPLATES[d.template] || PM.TEMPLATES.classic).layout;
    if (!L) return; // posters keep their template's lettering spots
    // locked lines stay exactly where the user put them
    const keep = ['line1', 'line2'].filter((k) => PM.isLocked(d, k)).map((k) => [k, d[k].x, d[k].y, d[k].size]);
    A._layout(d, L);
    for (const [k, x, y, size] of keep) Object.assign(d[k], { x, y, size });
  };
  A._layout = (d, L) => {
    const has1 = d.line1.show !== false && !!d.line1.text;
    const tpl = PM.TEMPLATES[d.template] || PM.TEMPLATES.classic;
    // Retro pennant letters: both lines start just right of the logo, a small top line over a huge name
    if (d.wordStyle === 'retro' && !tpl.banner && !tpl.poster) {
      const k = L.size2 / 170, m = d.mark;
      const left = m && m.show !== false && m.src ? Math.round(m.x + m.size / 2 + 16) : tpl.bodyX + 120;
      Object.assign(d.line1, { size: Math.round(74 * k), maxWidth: 760, x: left, align: 'start' });
      Object.assign(d.line2, { size: Math.round(198 * k), maxWidth: 1150, x: left, align: 'start' });
      if (has1) { d.line1.y = L.l1y - 14; d.line2.y = L.l2y - 24; } else d.line2.y = L.soloY + 40;
      return;
    }
    // every other style is centred on the template's lettering spot
    if (!tpl.banner && !tpl.poster && tpl.defaults) {
      if (tpl.defaults.line1 && tpl.defaults.line1.x != null) d.line1.x = tpl.defaults.line1.x;
      if (tpl.defaults.line2 && tpl.defaults.line2.x != null) d.line2.x = tpl.defaults.line2.x;
    }
    if (!has1) { d.line2.y = L.soloY; } else { d.line1.y = L.l1y; d.line2.y = L.l2y; }
    d.line2.size = L.size2;
    if (d.wordStyle === 'gothic') d.line2.size = Math.round(L.size2 * 1.3); // narrow letters can stand taller
    if (d.wordStyle === 'classic') d.line2.size = Math.round(L.size2 * 1.05);
    // keep a gap between the small top line and the big line (tall fonts reach higher)
    if (has1) {
      const cap = 0.76 * PM.fitSize(d.line2), gap = 18;
      if (d.line2.y - cap < d.line1.y + gap) d.line2.y = Math.round(d.line1.y + gap + cap);
    }
    if (d.wordStyle === 'script') { d.line2.size = L.size2 + 20; d.line2.y = (has1 ? L.l2y : L.soloY) + 10; }
  };

  // Shrink / nudge the unlocked logo and wordmark lines so nothing spills over the spine or the pennant's edges.
  A.fit = (d) => PM.fitToPennant(d, ['mark', 'line1', 'line2', 'extra', 'years', 'stamps'].filter((k) => !PM.isLocked(d, k))).catch(() => false);

  // ---------- Banners ----------
  // The words above CHAMPIONS, from the team's league.
  const KICKER = { nfl: 'SUPER BOWL', mlb: 'WORLD SERIES', nba: 'NBA', nhl: 'STANLEY CUP', wnba: 'WNBA', mls: 'MLS CUP',
    cfb: 'NATIONAL', cbb: 'NATIONAL', cbase: 'NATIONAL', epl: 'PREMIER LEAGUE', efl: 'CHAMPIONSHIP', laliga: 'LA LIGA', bund: 'BUNDESLIGA', seriea: 'SERIE A', ligue1: 'LIGUE 1', ligamx: 'LIGA MX' };
  A.kickerFor = (team) => {
    if (!team) return 'LEAGUE';
    if (KICKER[team.leagueId]) return KICKER[team.leagueId];
    if (team.college) return 'NATIONAL';
    const lg = (team.leagueLabel || team.leagueGuess || '').replace(/\s*\(.*\)$/, '').trim();
    if (/^(NFL|MLB|NBA|NHL)$/.test(lg)) return { NFL: 'SUPER BOWL', MLB: 'WORLD SERIES', NBA: 'NBA', NHL: 'STANLEY CUP' }[lg];
    return lg && lg.length <= 26 && !/team|club|based|baseball team|hockey team/i.test(lg) ? lg.toUpperCase() : 'LEAGUE';
  };
  // Banner lettering: team name on the small line under the logo, then "<kicker>" / "CHAMPIONS", then the years.
  A.bannerText = (d, team, b = {}) => {
    d.extra.text = (team && team.name) || d.extra.text || '';
    d.extra.show = !!d.extra.text; d.extra.useImg = false; d.extra.autoImg = false;
    d.line1.text = b.kicker != null && b.kicker !== '' ? b.kicker : A.kickerFor(team); d.line1.show = true; d.line1.useImg = false;
    d.line2.text = b.title || 'CHAMPIONS'; d.line2.show = true; d.line2.useImg = false; d.line2.autoImg = false;
    if (b.years != null) d.years.text = b.years;
    d.years.show = true;
    // remember how the team reads on a pennant ("Boston" / "Red Sox") for switching back
    if (team && (team.location !== undefined || team.nickname)) {
      const L = (text) => ({ text, show: true, useImg: false, img: null, autoImg: false, imgFrom: null });
      d.texts = d.texts || {};
      d.texts.pennant = { line1: L(team.location || ''), line2: L(team.nickname || team.name || ''), extra: Object.assign(L(''), { show: false }) };
    }
  };
  // Poster lettering: the player's name big, the signature over the photo, a small team caption.
  A.posterText = (d, team, o = {}) => {
    // schedule poster: the team's name up top, the season line under it, a footer note
    if (d.template === 'posterSchedule') {
      d.line2.text = (team && team.name) || d.line2.text || 'Team Name'; d.line2.show = true; d.line2.useImg = false; d.line2.autoImg = false;
      if (!d.line1.text || /^player name$/i.test(d.line1.text)) d.line1.text = `${new Date().getFullYear()} Schedule`;
      d.line1.show = true; d.line1.useImg = false;
      if (!d.extra.text || /^player name$/i.test(d.extra.text) || d.extra.text === d.line2.text || d.extra.text === (team && team.name)) d.extra.text = 'Home games shaded · times local';
      d.extra.show = true; d.extra.useImg = false;
      return;
    }
    // game-day poster: GAME DAY, our logo vs theirs, date and place
    if (d.template === 'posterGameDay') {
      d.line2.text = d.line2.text && !/^player name$/i.test(d.line2.text) && d.texts && d.texts.gameday ? d.line2.text : 'Game Day';
      d.line2.show = true; d.line2.useImg = false; d.line2.autoImg = false;
      if (/^player name$/i.test(d.line1.text || '') || /schedule$/i.test(d.line1.text || '')) d.line1.text = '';
      if (/^player name$/i.test(d.extra.text || '') || /^home games shaded/i.test(d.extra.text || '')) d.extra.text = '';
      d.line1.show = true; d.line1.useImg = false; d.extra.show = !!d.extra.text; d.extra.useImg = false;
      if (team) d.game.us = team.nickname || team.name || d.game.us;
      return;
    }
    const player = (o.player || '').trim() || (d.line2.text && d.texts && d.texts.poster ? d.line2.text : '') || 'Player Name';
    d.line2.text = player; d.line2.show = true; d.line2.useImg = false; d.line2.autoImg = false;
    d.extra.text = o.signature != null && o.signature !== '' ? o.signature : player; d.extra.useImg = false; d.extra.autoImg = false;
    if (PM.isCard(d)) {
      // cards: position on line 1, team name on the extra line, no signature
      d.line1.text = (o.caption || '').trim() || d.line1.text || 'Position'; d.line1.show = true; d.line1.useImg = false;
      d.extra.text = (team && team.name) || d.extra.text || '';
      return;
    }
    d.line1.text = [team && team.name, (o.caption || '').trim()].filter(Boolean).join('  ·  '); d.line1.useImg = false;
    d.line1.show = /^posterWhite/.test(d.template) ? !!d.line1.text : !!(o.caption || '').trim();
  };
  // Switch a design between pennant and banner, keeping each product's own lettering.
  const TEXT_KEYS = ['text', 'show', 'useImg', 'img', 'imgAR', 'imgScale', 'autoImg', 'imgFrom'];
  const grab = (l) => Object.fromEntries(TEXT_KEYS.map((k) => [k, l[k]]));
  A.toProduct = (d, product, opts = {}) => {
    const cur = PM.productOf(d);
    if (cur === product) return d;
    d.texts = d.texts || {};
    d.texts[cur] = { line1: grab(d.line1), line2: grab(d.line2), extra: grab(d.extra) };
    // what the pennant said becomes the banner's team-name line (and back)
    const pennantName = cur === 'poster' || cur === 'card' ? (d.name || '') : [d.line1.show !== false && !d.line1.useImg ? d.line1.text : '', !d.line2.useImg ? d.line2.text : ''].filter(Boolean).join(' ');
    const wordmark = cur === 'pennant' && d.line2.useImg && d.line2.img ? grab(d.line2) : null;
    const bannerName = cur === 'banner' && d.extra.show ? d.extra.text : '';
    const shape = d.bnr && d.bnr.shape;
    d = PM.setTemplate(d, opts.tpl || ({ banner: 'bannerRafter', poster: 'posterFrame', card: 'cardWood' })[product] || 'classic');
    if (shape) d.bnr.shape = shape;
    // leaving a poster: bring back the felt parts a poster switches off, and centred, capital lettering
    if (cur === 'poster' || cur === 'card') {
      d.spine.show = true; d.ties.top.show = true; d.ties.bottom.show = true; d.mark.show = true; d.mark.knockout.on = true;
      if (!d.field.margin) d.field.margin = 18;
      for (const k of ['line1', 'line2', 'extra']) Object.assign(d[k], { align: 'middle', caps: true });
    }
    const saved = d.texts[product];
    if (saved) { Object.assign(d.line1, saved.line1); Object.assign(d.line2, saved.line2); Object.assign(d.extra, saved.extra); }
    else if (product === 'poster' || product === 'card') {
      A.posterText(d, { name: pennantName || d.name }, opts.poster || {});
    } else if (product === 'banner') {
      A.bannerText(d, { name: pennantName || d.name, leagueId: opts.team && opts.team.leagueId, leagueLabel: opts.team && opts.team.leagueLabel, college: opts.team && opts.team.college }, opts.banner || {});
      if (wordmark) Object.assign(d.extra, wordmark, { show: true });
      d.extra.show = !!(d.extra.text || d.extra.useImg);
    } else {
      const w = (bannerName || d.name || '').split(' ');
      d.line1.text = w.length > 1 ? w.slice(0, -1).join(' ') : ''; d.line2.text = w[w.length - 1] || '';
      d.line1.show = true; d.line2.show = true; d.line1.useImg = false; d.line2.useImg = false; d.extra.show = false;
    }
    A.layoutText(d);
    return d;
  };

  // Which background suits a team: basketball → Vintage Hoops, hockey → Vintage Hockey, everything else → Vintage Baseball.
  A.templateFor = (team) => {
    const L = team && PM.sources.ESPN.find((l) => l.id === team.leagueId);
    if (L && L.sport === 'basketball') return 'hoops';
    if (L && L.sport === 'hockey') return 'hockey';
    if (L && L.sport === 'football') return 'gridiron';
    const sp = team && (team.sport || PM.sources.sportOf(team.leagueLabel));
    if (sp === 'hockey') return 'hockey';
    if (sp === 'basketball') return 'hoops';
    if (sp === 'football') return 'gridiron';
    if (team && /hockey|nhl/i.test(team.leagueLabel || '')) return 'hockey';
    if (team && /basketball|nba|wnba/i.test(team.leagueLabel || '')) return 'hoops';
    return 'classic';
  };
  // A fresh design on the chosen background ('match' = pick by sport).
  A.baseFor = (team, choice) => PM.setTemplate(PM.defaultDesign(), !choice || choice === 'match' ? A.templateFor(team) : choice);
  A.posterBase = (choice, product = 'poster') => PM.setTemplate(PM.defaultDesign(), choice && PM.TEMPLATES[choice] && PM.TEMPLATES[choice].poster ? choice : product === 'card' ? 'cardWood' : 'posterFrame');
  A.bannerBase = (choice, shape) => { const d = PM.setTemplate(PM.defaultDesign(), choice && PM.TEMPLATES[choice] && PM.TEMPLATES[choice].banner ? choice : 'bannerRafter'); if (shape) d.bnr.shape = shape; return d; };

  // Rotate through wordmark styles / fonts for "Remix" in auto mode.
  A.remix = (d) => {
    const keys = Object.keys(PM.colors.STYLES);
    const next = keys[(keys.indexOf(d.wordStyle) + 1) % keys.length];
    PM.colors.applyPalette(d, d.palette, next);
    A.layoutText(d);
    return d;
  };
  A.swapColors = (d) => {
    const p = d.palette;
    PM.colors.applyPalette(d, { primary: p.secondary, secondary: p.primary, tertiary: p.tertiary, field: p.field }, d.wordStyle);
    return d;
  };

  PM.auto = A;
})(window.PM);
