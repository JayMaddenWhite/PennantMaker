// Conference plaque: every school's pennant from one conference season on one graphic, e.g. the
// 1988–89 Big East basketball plaque with its nine pennants. A pennant hangs from the left and points
// right, or hangs from the right and points left (its design's `flip`).
// The member list comes from Wikipedia's article on that conference season (its standings table, or the
// standings template when there is no article). Each school is matched to ESPN for its logo and colors,
// or read from its own Wikipedia page; "logos from that season" swaps in the era's logo (Logopedia).
window.PM = window.PM || {};
(function (PM) {
  const P = {};
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const n = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const dash = (s) => String(s || '').replace(/[-‐‑‒–—]/g, '–');
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // cross: the season runs over New Year ("1988–89"); tpl: the pennant background that suits the sport
  P.SPORTS = [
    { id: 'mbb', label: "Men's basketball", wiki: "men's basketball", espn: 'cbb', cross: true, tpl: 'hoops', sport: 'basketball' },
    { id: 'wbb', label: "Women's basketball", wiki: "women's basketball", cross: true, tpl: 'hoops', sport: 'basketball' },
    { id: 'fb', label: 'Football', wiki: 'football', espn: 'cfb', tpl: 'gridiron', sport: 'football' },
    { id: 'base', label: 'Baseball', wiki: 'baseball', espn: 'cbase', tpl: 'classic', sport: 'baseball' },
    { id: 'mhk', label: "Men's ice hockey", wiki: "men's ice hockey", cross: true, tpl: 'hockey', sport: 'hockey' },
    { id: 'whk', label: "Women's ice hockey", wiki: "women's ice hockey", cross: true, tpl: 'hockey', sport: 'hockey' },
    { id: 'soft', label: 'Softball', wiki: 'softball', tpl: 'classic', sport: 'softball' },
    { id: 'msoc', label: "Men's soccer", wiki: "men's soccer", tpl: 'classic', sport: 'soccer' },
    { id: 'wsoc', label: "Women's soccer", wiki: "women's soccer", tpl: 'classic', sport: 'soccer' },
    { id: 'wvb', label: "Women's volleyball", wiki: "women's volleyball", tpl: 'classic', sport: 'volleyball' },
  ];
  P.sport = (id) => P.SPORTS.find((s) => s.id === id) || P.SPORTS[0];

  // What people call a conference -> how Wikipedia's titles name it
  P.CONF_ALIAS = {
    'big east': 'Big East Conference', acc: 'Atlantic Coast Conference', sec: 'Southeastern Conference', swc: 'Southwest Conference',
    'big 8': 'Big Eight Conference', 'big eight': 'Big Eight Conference', 'big 10': 'Big Ten Conference', 'big ten': 'Big Ten Conference',
    'big 12': 'Big 12 Conference', 'big twelve': 'Big 12 Conference', 'pac 8': 'Pacific-8 Conference', 'pac 10': 'Pacific-10 Conference',
    'pac10': 'Pacific-10 Conference', 'pac 12': 'Pac-12 Conference', 'pac12': 'Pac-12 Conference', wac: 'Western Athletic Conference',
    mac: 'Mid-American Conference', 'a 10': 'Atlantic 10 Conference', a10: 'Atlantic 10 Conference', caa: 'Colonial Athletic Association',
    mvc: 'Missouri Valley Conference', 'missouri valley': 'Missouri Valley Conference', aac: 'American Athletic Conference', 'the american': 'American Athletic Conference',
    'c usa': 'Conference USA', cusa: 'Conference USA', mwc: 'Mountain West Conference', 'mountain west': 'Mountain West Conference', wcc: 'West Coast Conference',
    ivy: 'Ivy League', socon: 'Southern Conference', maac: 'Metro Atlantic Athletic Conference', meac: 'Mid-Eastern Athletic Conference',
    swac: 'Southwestern Athletic Conference', nec: 'Northeast Conference', ovc: 'Ohio Valley Conference', 'big sky': 'Big Sky Conference',
    'big west': 'Big West Conference', 'sun belt': 'Sun Belt Conference', metro: 'Metro Conference', ecac: 'ECAC Hockey', 'ecac hockey': 'ECAC Hockey',
    wcha: 'Western Collegiate Hockey Association', ccha: 'Central Collegiate Hockey Association', nchc: 'National Collegiate Hockey Conference',
    'hockey east': 'Hockey East', 'america east': 'America East Conference', asun: 'ASUN Conference', 'atlantic sun': 'Atlantic Sun Conference',
    horizon: 'Horizon League', patriot: 'Patriot League', summit: 'Summit League', southland: 'Southland Conference', 'big south': 'Big South Conference',
  };
  P.confName = (q) => P.CONF_ALIAS[n(q)] || String(q || '').trim();
  P.CONF_LIST = ['Big East', 'ACC', 'SEC', 'Big Ten', 'Big 12', 'Big Eight', 'Pac-10', 'Pac-12', 'Southwest Conference', 'Metro Conference', 'Atlantic 10',
    'American Athletic', 'Conference USA', 'Mountain West', 'WAC', 'Big West', 'West Coast', 'Missouri Valley', 'Mid-American', 'Sun Belt', 'Colonial',
    'Ivy League', 'Patriot League', 'Southern Conference', 'Big Sky', 'Horizon League', 'MAAC', 'MEAC', 'SWAC', 'America East', 'Big South',
    'Southland', 'Summit League', 'Ohio Valley', 'Northeast Conference', 'Hockey East', 'ECAC Hockey', 'WCHA', 'CCHA', 'NCHC'];

  // "1988-89", "1988–89", "88-89", "198889", "19 8889", "1988" -> { start, end, label } ("1988–89"; football: "1988")
  P.season = (str, sport) => {
    const cross = !sport || sport.cross;
    const s = String(str || '').replace(/\s+/g, '');
    let a, m;
    if ((m = s.match(/^(\d{4})[-‐‑‒–—/](\d{2}|\d{4})$/))) a = +m[1];
    else if ((m = s.match(/^(\d{2})[-‐‑‒–—/](\d{2})$/))) a = (+m[1] > 30 ? 1900 : 2000) + +m[1];
    else if ((m = s.match(/^(\d{4})(\d{2})$/)) && (+m[1] + 1) % 100 === +m[2]) a = +m[1];
    else if ((m = s.match(/^(\d{2})(\d{2})$/)) && +s > new Date().getFullYear() + 1 && (+m[1] + 1) % 100 === +m[2]) a = (+m[1] > 30 ? 1900 : 2000) + +m[1];
    else if ((m = s.match(/^(\d{4})$/))) a = +m[1];
    else return null;
    if (a < 1870 || a > new Date().getFullYear() + 1) return null;
    if (!cross) return { start: a, end: a, label: String(a) };
    return { start: a, end: a + 1, label: `${a}–${a % 100 === 99 ? a + 1 : String(a + 1).slice(2)}` };
  };

  // ---------- members from Wikipedia ----------
  const SPORT_WORDS = "(?:(?:men's|women's)\\s+)?(?:(?:ice\\s+)?hockey|basketball|football|baseball|softball|soccer|lacrosse|volleyball)";
  const TEAM_LINK = new RegExp(`^(\\d{4}(?:–\\d{2,4})?)\\s+(.+?)\\s+(?:${SPORT_WORDS}\\s+(?:team|season)|season)$`, 'i');
  const NOT_TEAM = /\b(conference|league|association|division|tournament|ncaa|naia|nit|championships?|playoffs?|draft|bowl|all[- ]|independents?|polls?|rankings?)\b/i;
  const sportRe = (sport) => new RegExp('(^|\\s)' + reEsc(sport.wiki) + '(\\s|$)', 'i');
  // A link's sport phrase fits the chosen sport: "basketball" or "men's basketball" for men's basketball, never "women's".
  const sportOk = (title, sport) => {
    const m = title.match(new RegExp(SPORT_WORDS, 'i')); if (!m) return true;
    const phrase = m[0].toLowerCase().replace(/\s+/g, ' '), base = sport.wiki.replace(/^(men's|women's)\s+/, '').replace(/^ice\s+/, '');
    if (!phrase.endsWith(base)) return false;
    const g = phrase.match(/^(men's|women's)/), sg = sport.wiki.match(/^(men's|women's)/);
    return !g || !sg || g[1] === sg[1];
  };
  const linkTitle = (a) => dash(a.getAttribute('title').replace(/\s*\(page does not exist\)$/, ''));
  // "Villanova Wildcats men's basketball" (the program's page, when a season has no article) -> "Villanova Wildcats"
  const programName = (title) => { const m = title.match(new RegExp(`^(.+?)\\s+${SPORT_WORDS}(?:\\s+(?:team|program))?$`, 'i')); return m && !/^\d{4}/.test(m[1]) ? m[1] : null; };
  const titleScore = (title, conf, season, sport) => {
    const t = dash(title).replace(/^Template:/i, '').toLowerCase();
    if (!t.startsWith(season.label.toLowerCase() + ' ') || !sportRe(sport).test(t) || /tournament|recruit|award|all-/.test(t)) return -1;
    const have = new Set(n(t).split(' ')), want = n(conf).split(' ').filter((w) => !['conference', 'the', 'of'].includes(w));
    const hit = want.filter((w) => have.has(w)).length;
    if (!want.length || hit < Math.ceil(want.length * 0.75)) return -1;
    return hit * 2 + (/season$|standings$/.test(t) ? 1 : 0) - (/ncaa division/.test(t) ? 3 : 0);
  };
  const best = (titles, ...a) => titles.map((t) => [titleScore(t, ...a), t]).filter((x) => x[0] >= 0).sort((x, y) => y[0] - x[0])[0];
  const parseHtml = (j) => {
    const html = j && j.parse && (typeof j.parse.text === 'string' ? j.parse.text : j.parse.text && j.parse.text['*']);
    return new DOMParser().parseFromString(html || '<body></body>', 'text/html');
  };
  // Team-season links in a page, in page order: [{ name, short, page }]
  P.teamsIn = (root, season, sport) => {
    const out = new Map();
    for (const a of root.querySelectorAll('a[title]')) {
      const title = linkTitle(a);
      const m = title.match(TEAM_LINK); if (!m) continue;
      if (m[1].toLowerCase() !== season.label.toLowerCase() || !sportOk(title, sport)) continue;
      const name = m[2].trim();
      if (NOT_TEAM.test(name) || out.has(n(name))) continue;
      out.set(n(name), { name, short: a.textContent.replace(/\s+/g, ' ').replace(/[*†‡#^]+$/, '').trim(), page: title });
    }
    return [...out.values()];
  };
  // Team cells of standings tables (Wikipedia's standings templates mark them "tcol"): the season's
  // team page, or the program's page when that season has none, or plain text.
  P.standingsIn = (root, season, sport) => {
    const out = new Map();
    for (const td of root.querySelectorAll('td.tcol')) {
      const a = td.querySelector('a[title]');
      const short = (a ? a.textContent : td.textContent).replace(/\s+/g, ' ').replace(/^(no\.|#)\s*\d+\s*/i, '').replace(/[*†‡#^]+$/, '').trim();
      let name = null;
      if (a) {
        const title = linkTitle(a), m = title.match(TEAM_LINK);
        if (m && m[1].toLowerCase() === season.label.toLowerCase() && sportOk(title, sport)) name = m[2].trim();
        else if (sportOk(title, sport)) name = programName(title);
      }
      name = name || short;
      if (!name || NOT_TEAM.test(name) || out.has(n(name))) continue;
      out.set(n(name), { name, short, page: a ? linkTitle(a) : '' });
    }
    return [...out.values()];
  };
  // The members: the standings table's team cells, else the first table holding most of the page's team links
  P.membersIn = (doc, season, sport) => {
    const box = doc.querySelector('table.standings-box') || [...doc.querySelectorAll('table')].find((t) => t.querySelector('td.tcol'));
    if (box) { const st = P.standingsIn(box, season, sport); if (st.length >= 3) return st; }
    const tables = [...doc.querySelectorAll('table')].filter((t) => !t.closest('.navbox, .infobox, .sidebar, .vertical-navbox'));
    const counts = tables.map((t) => P.teamsIn(t, season, sport));
    const most = Math.max(0, ...counts.map((c) => c.length));
    const pick = counts.find((c) => c.length >= 3 && c.length >= most * 0.6);
    return pick || P.teamsIn(doc.body || doc, season, sport);
  };
  const infoboxOf = (doc) => {
    const box = doc.querySelector('table.infobox');
    if (!box) return {};
    const img = [...box.querySelectorAll('img')].find((i) => (+i.getAttribute('width') || 0) >= 40);
    let logo = img && img.getAttribute('src');
    if (logo && logo.startsWith('//')) logo = 'https:' + logo;
    // Wikimedia only serves standard thumbnail widths (250, 330, 500, 960…): ask for 500 px.
    const big = img && ((+img.getAttribute('data-file-width') || 0) >= 500 || img.getAttribute('data-file-type') === 'drawing');
    if (logo && big) logo = logo.replace(/\/(\d+)px-([^/?]+)(\?.*)?$/, (x, w, f) => `/${Math.max(+w, 500)}px-${f}`);
    let champion = '';
    for (const tr of box.querySelectorAll('tr')) {
      const th = tr.querySelector('th'), td = tr.querySelector('td');
      if (th && td && !champion && /champion/i.test(th.textContent) && !/tournament/i.test(th.textContent)) champion = td.textContent.replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim();
    }
    return { logo: logo || null, champion };
  };
  // conf: what the user typed ("Big East"); season from P.season. -> { title, confFull, teams, logo, champion }
  P.lookup = async (conf, season, sport) => {
    const full = P.confName(conf);
    const W = PM.sources.wiki;
    const search = async (q, ns) => ((await W(`action=query&list=search&srlimit=20&srnamespace=${ns}&srsearch=` + encodeURIComponent(q))).query?.search || []).map((x) => x.title);
    // 1) the season article ("1988–89 Big East Conference men's basketball season")
    let hit = best(await search(`${season.label} ${full} ${sport.wiki} season`, 0), full, season, sport);
    let doc = null, teams = [], title = '';
    if (hit) {
      title = hit[1];
      doc = parseHtml(await W('action=parse&prop=text&redirects=1&disableeditsection=1&page=' + encodeURIComponent(title)));
      teams = P.membersIn(doc, season, sport);
    }
    // 2) no article (or no table in it): the standings template that season pages show
    if (teams.length < 3) {
      const t2 = best(await search(`${season.label} ${full} ${sport.wiki} standings`, 10), full, season, sport);
      if (t2) {
        const d2 = parseHtml(await W('action=parse&prop=text&disableeditsection=1&page=' + encodeURIComponent(t2[1])));
        const st = P.standingsIn(d2, season, sport), tm = st.length >= 3 ? st : P.teamsIn(d2, season, sport);
        if (tm.length > teams.length) { teams = tm; title = title || t2[1]; }
      }
    }
    if (!teams.length) throw new Error(`Wikipedia has no ${season.label} ${full} ${sport.label.toLowerCase()} standings. Add the schools yourself below.`);
    const info = doc ? infoboxOf(doc) : {};
    const confFull = dash(title).replace(/^Template:/i, '').replace(new RegExp('^' + reEsc(season.label) + '\\s+', 'i'), '')
      .replace(new RegExp('\\s+' + reEsc(sport.wiki) + '\\s+(season|standings)$', 'i'), '').trim() || full;
    return { title, confFull, teams, logo: info.logo || null, champion: info.champion || '' };
  };

  // ---------- one school -> team record ----------
  const LOC_ALIAS = { connecticut: 'uconn', 'southern california': 'usc', 'louisiana state': 'lsu', 'brigham young': 'byu', 'southern methodist': 'smu',
    'texas christian': 'tcu', 'central florida': 'ucf', 'nevada las vegas': 'unlv', 'unlv': 'unlv', 'miami fl': 'miami', 'mississippi': 'ole miss', 'massachusetts': 'umass' };
  const findEspn = (list, entry) => {
    const name = n(entry.name), short = n(entry.short);
    const loc = (t) => n(t.location);
    return list.find((t) => n(t.name) === name)
      || (short && list.find((t) => loc(t) === short || loc(t) === LOC_ALIAS[short] || n(t.abbr) === short))
      || list.filter((t) => loc(t) && (name.startsWith(loc(t) + ' ') || (LOC_ALIAS[short] && LOC_ALIAS[short] === loc(t))))
        .sort((a, b) => loc(b).length - loc(a).length)[0]
      || null;
  };
  // Location / nickname as the pennant spells them, from the season's own name ("Syracuse Orangemen")
  const split = (name, ...locs) => {
    for (const l of locs.filter(Boolean)) if (name.toLowerCase().startsWith(l.toLowerCase() + ' ')) return { location: name.slice(0, l.length), nickname: name.slice(l.length + 1) };
    const w = name.split(' ');
    return { location: w.length > 1 ? w.slice(0, -1).join(' ') : '', nickname: w[w.length - 1] };
  };
  // entry: { name, short } -> a team record for PM.auto.fromTeam (vintage: that season's logo)
  P.resolve = async (entry, sport, season, { vintage = false } = {}) => {
    const L = sport.espn && PM.sources.ESPN.find((l) => l.id === sport.espn);
    const list = L ? await PM.sources.espnTeams(L).catch(() => []) : [];
    const hit = findEspn(list, entry);
    let t;
    if (hit) {
      t = Object.assign({}, hit, { name: entry.name, currentName: hit.name }, split(entry.name, entry.short, hit.location));
    } else {
      const base = Object.assign({ source: 'Wikipedia', name: entry.name, wikiTitle: entry.name, college: true, sport: sport.sport }, split(entry.name, entry.short));
      t = await PM.sources.wikiDetails(base).catch(() => base);
      Object.assign(t, { name: entry.name, currentName: t.name !== entry.name ? t.name : null }, split(entry.name, entry.short));
    }
    t.sport = sport.sport;
    if (vintage && season) {
      const e = await PM.auto.withEra(Object.assign({}, t, { name: t.currentName || t.name, wikiTitle: t.currentName || t.wikiTitle || t.name }), season.start, false).catch(() => null);
      if (e && !e.eraMissing) Object.assign(t, { logo: e.logo, eraLabel: e.eraLabel, colorsFromLogo: true });
      else t.eraMissing = true;
    }
    return t;
  };

  // A team record -> its pennant design. o: { tpl ('match' = by sport), wordmark, stamp (data URL) }
  P.build = async (team, sport, o = {}) => {
    const tpl = !o.tpl || o.tpl === 'match' ? sport.tpl : o.tpl;
    const d = await PM.auto.fromTeam(team, PM.auto.baseFor(team, tpl), { stamps: false, wordmark: !!o.wordmark });
    d.stamps.items.forEach((it) => { it.show = false; });
    if (o.stamp) { Object.assign(d.stamps.items[0], { src: o.stamp, show: true, label: 'Conference' }); await PM.fitToPennant(d, ['stamps']).catch(() => {}); }
    d.flip = false;
    return d;
  };

  // ---------- the plaque ----------
  P.blank = () => ({
    v: 1, conf: '', season: '', sport: 'mbb', confFull: '', source: '', confLogo: null, color: '#1f3a6b', champion: '',
    title: { top: '', main: '', sub: '' }, teams: [],
    style: { bg: 'wood', look: 'felt', aged: false, cols: 0, order: 'down', length: 0.92, overlap: 0.2, front: 'down', shape: 'fit',
      header: true, plate: true, logos: true, font: 'Cinzel Black', stamp: false, vintage: true, tpl: 'match', wordmark: false },
  });
  P.newTeam = (name, d, short) => ({ id: 't' + Math.random().toString(36).slice(2, 9), name, short: short || '', show: true, flip: false, rev: 0, d });
  P.titleFor = (pl) => {
    const sport = P.sport(pl.sport), season = P.season(pl.season, sport);
    return { top: season ? season.label : pl.season || '', main: (pl.confFull || P.confName(pl.conf) || 'Conference').toUpperCase(), sub: sport.label.toUpperCase() };
  };
  // Point the columns at each other (left column right, right column left), all one way, or alternate.
  P.arrange = (pl, how) => {
    const vis = pl.teams.filter((t) => t.show), L = P.layout(pl, vis.length, 1000);
    vis.forEach((t, i) => {
      const s = L.slots[i];
      t.flip = how === 'left' ? true : how === 'right' ? false : how === 'alternate' ? s.row % 2 === 1 : how === 'out' ? s.col < L.cols / 2 - 0.01 && L.cols > 1 : s.col >= L.cols / 2 && L.cols > 1;
    });
  };

  const RATIO = { fit: 0, '3:4': 3 / 4, '2:3': 2 / 3, '4:5': 4 / 5, '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9 };
  // Where everything goes for `count` pennants on a plaque `W` wide. Boxes are the pennant bodies.
  P.layout = (pl, count, W, ar = 820 / 2000) => {
    const S = pl.style, m = W * 0.055, gut = W * 0.035;
    const cols = Math.max(1, Math.min(4, S.cols || (count <= 5 ? 1 : count <= 14 ? 2 : 3)));
    const rows = Math.max(1, Math.ceil(count / cols));
    const headH = S.header ? W * (S.plate ? 0.19 : 0.16) : W * 0.01;
    const cw = (W - 2 * m - (cols - 1) * gut) / cols;
    let L = cw * Math.max(0.4, Math.min(1, S.length)), ph = L * ar;
    const gap = W * 0.012;
    let pitch = S.overlap > 0 ? ph * (1 - S.overlap) : ph + gap;
    let gridH = (rows - 1) * pitch + ph;
    let H = Math.round(m + headH + gridH + m);
    const ratio = RATIO[S.shape] || 0;
    if (ratio) {
      const target = Math.round(W / ratio), room = target - 2 * m - headH;
      if (gridH > room) { const k = room / gridH; L *= k; ph *= k; pitch *= k; gridH *= k; }
      H = target;
    }
    const top = m + headH + (H - 2 * m - headH - gridH) / 2;
    const perCol = Array.from({ length: cols }, (_, c) => (S.order === 'across' ? Math.ceil((count - c) / cols) : Math.max(0, Math.min(rows, count - c * rows))));
    const slots = Array.from({ length: count }, (_, i) => {
      const col = S.order === 'across' ? i % cols : Math.floor(i / rows), row = S.order === 'across' ? Math.floor(i / cols) : i % rows;
      const shift = ((rows - perCol[col]) * pitch) / 2;          // a shorter column sits in the middle
      return { col, row, cx: m + col * (cw + gut), y: top + shift + row * pitch };
    });
    return { W, H, m, gut, cols, rows, cw, L, ph, pitch, headH, top, slots };
  };

  // ---------- drawing ----------
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const svgImg = (svg, w, h) => PM.out.svgToCanvas(svg, Math.round(w), Math.round(h));
  // Walnut board: stretched fractal noise for the grain over a warm brown, with a soft sheen.
  const woodSvg = (w, h, base = '#5b3a1e') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(0.9 / w).toFixed(6)} ${(46 / w).toFixed(6)}" numOctaves="4" seed="11"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0.13  0 0 0 0 0.07  0 0 0 0 0.03  1.9 0 0 0 -0.62"/></filter>
    <filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(3 / w).toFixed(6)} ${(260 / w).toFixed(6)}" numOctaves="2" seed="4"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0.85  0 0 0 0 0.62  0 0 0 0 0.38  1.2 0 0 0 -0.52"/></filter>
    <linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2d8" stop-opacity=".16"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
    <rect width="${w}" height="${h}" fill="${base}"/><rect width="${w}" height="${h}" filter="url(#g)"/><rect width="${w}" height="${h}" filter="url(#f)" opacity=".5"/><rect width="${w}" height="${h}" fill="url(#s)"/></svg>`;
  // Felt or plaster: fine noise over a color.
  const grainSvg = (w, h, base, amt = 0.18, freq = 0.9) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="3"/><feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncA type="linear" slope="${amt}"/></feComponentTransfer></filter>
    <filter id="m" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(6 / w).toFixed(5)}" numOctaves="3" seed="8"/><feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncA type="linear" slope="${amt * 0.9}"/></feComponentTransfer></filter>
    <rect width="${w}" height="${h}" fill="${base}"/><rect width="${w}" height="${h}" filter="url(#m)" style="mix-blend-mode:soft-light"/><rect width="${w}" height="${h}" filter="url(#n)" style="mix-blend-mode:overlay"/></svg>`;
  const rrect = (o, x, y, w, h, r) => { o.beginPath(); o.moveTo(x + r, y); o.arcTo(x + w, y, x + w, y + h, r); o.arcTo(x + w, y + h, x, y + h, r); o.arcTo(x, y + h, x, y, r); o.arcTo(x, y, x + w, y, r); o.closePath(); };

  async function background(o, pl, W, H) {
    const S = pl.style;
    if (S.bg === 'transparent') return { ink: '#1d1d1d', soft: '#4a4a4a', frame: 0 };
    if (S.bg === 'white') { o.fillStyle = '#ffffff'; o.fillRect(0, 0, W, H); return { ink: '#1d1d1d', soft: '#555', frame: 0 }; }
    if (S.bg === 'wall') {
      o.drawImage(await svgImg(grainSvg(W, H, '#e2d8c9', 0.22, 0.75), W, H), 0, 0);
      const v = o.createRadialGradient(W * 0.35, H * 0.25, H * 0.1, W * 0.5, H * 0.5, Math.max(W, H) * 0.85);
      v.addColorStop(0, 'rgba(255,252,245,0.14)'); v.addColorStop(1, 'rgba(40,28,14,0.18)'); o.fillStyle = v; o.fillRect(0, 0, W, H);
      return { ink: '#2b2118', soft: '#5a4a3a', frame: 0 };
    }
    // wood board (or a felt panel inside a wood frame), with a routed edge
    const r = W * 0.018;
    o.save(); rrect(o, 0, 0, W, H, r); o.clip();
    o.drawImage(await svgImg(woodSvg(W, H), W, H), 0, 0);
    const edge = W * 0.022;
    if (S.bg === 'felt') {
      const fw = W * 0.045;
      o.save(); o.shadowColor = 'rgba(0,0,0,0.55)'; o.shadowBlur = W * 0.008; o.shadowOffsetY = W * 0.002;
      o.drawImage(await svgImg(grainSvg(W - 2 * fw, H - 2 * fw, pl.color || '#1f3a6b', 0.26, 1.1), W - 2 * fw, H - 2 * fw), fw, fw);
      o.restore();
      o.strokeStyle = 'rgba(0,0,0,0.5)'; o.lineWidth = W * 0.003; o.strokeRect(fw, fw, W - 2 * fw, H - 2 * fw);
      o.restore();
      return { ink: '#f3ead2', soft: 'rgba(243,234,210,.8)', frame: fw };
    }
    // routed bevel: light top-left, shade bottom-right
    const g = (x0, y0, x1, y1, a, b) => { const gr = o.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, a); gr.addColorStop(1, b); return gr; };
    o.lineWidth = edge * 0.5;
    o.strokeStyle = g(0, 0, W, H, 'rgba(255,236,200,0.30)', 'rgba(0,0,0,0.38)'); rrect(o, edge * 0.25, edge * 0.25, W - edge * 0.5, H - edge * 0.5, r); o.stroke();
    o.lineWidth = W * 0.0022;
    o.strokeStyle = g(0, 0, W, H, 'rgba(0,0,0,0.45)', 'rgba(255,236,200,0.25)'); rrect(o, edge, edge, W - 2 * edge, H - 2 * edge, r * 0.6); o.stroke();
    o.restore();
    return { ink: '#f3ead2', soft: 'rgba(243,234,210,.8)', frame: edge };
  }

  const fontFor = (name, size) => { const f = PM.fontDef(name); return `${f.style === 'italic' ? 'italic ' : ''}${f.weight} ${Math.round(size)}px "${f.family}"`; };
  const fitText = (o, text, font, size, maxW) => { o.font = fontFor(font, size); const w = o.measureText(text).width; if (w > maxW) { size *= maxW / w; o.font = fontFor(font, size); } return size; };
  async function header(o, pl, L, theme, logoImg) {
    const S = pl.style, W = L.W, T = pl.title || {};
    if (!S.header) return;
    const lines = [T.top, T.main, T.sub].map((x) => String(x || '').trim());
    await Promise.all(lines.filter(Boolean).map((t) => document.fonts.load(fontFor(S.font, 80), t).catch(() => {})));
    const y0 = Math.max(L.m * 0.75, theme.frame + W * 0.02), h = L.headH - W * 0.03;
    const logoS = S.logos && logoImg ? h * 0.92 : 0;
    const pw = Math.min(W * 0.62, W - 2 * L.m - 2 * (logoS + W * 0.03)), px = (W - pw) / 2;
    let ink = theme.ink, hi = null;
    if (S.plate) {
      // engraved brass plate with two screws
      o.save(); o.shadowColor = 'rgba(0,0,0,0.45)'; o.shadowBlur = W * 0.006; o.shadowOffsetY = W * 0.0025;
      const g = o.createLinearGradient(px, y0, px + pw, y0 + h);
      g.addColorStop(0, '#9c7a32'); g.addColorStop(0.25, '#e9cf86'); g.addColorStop(0.5, '#c39d4c'); g.addColorStop(0.75, '#f1dc9c'); g.addColorStop(1, '#8f6d29');
      rrect(o, px, y0, pw, h, W * 0.008); o.fillStyle = g; o.fill(); o.restore();
      o.lineWidth = W * 0.0018; o.strokeStyle = 'rgba(70,48,12,0.75)'; rrect(o, px + W * 0.006, y0 + W * 0.006, pw - W * 0.012, h - W * 0.012, W * 0.005); o.stroke();
      for (const sx of [px + W * 0.02, px + pw - W * 0.02]) {
        const sy = y0 + h / 2, rr = W * 0.0065, sg = o.createRadialGradient(sx - rr * 0.3, sy - rr * 0.3, rr * 0.1, sx, sy, rr);
        sg.addColorStop(0, '#fff3c4'); sg.addColorStop(1, '#7a5a1e'); o.fillStyle = sg; o.beginPath(); o.arc(sx, sy, rr, 0, Math.PI * 2); o.fill();
        o.strokeStyle = 'rgba(60,40,10,.8)'; o.lineWidth = rr * 0.25; o.beginPath(); o.moveTo(sx - rr * 0.6, sy); o.lineTo(sx + rr * 0.6, sy); o.stroke();
      }
      ink = '#3a2a0e'; hi = 'rgba(255,246,214,0.55)';
    }
    const maxW = pw - W * 0.07;
    const sizes = [h * 0.2, h * 0.36, h * 0.18];
    const gaps = [h * 0.06, h * 0.07];
    const present = lines.map((t) => !!t);
    const total = sizes.reduce((a, s, i) => a + (present[i] ? s : 0), 0) + (present[0] && (present[1] || present[2]) ? gaps[0] : 0) + (present[1] && present[2] ? gaps[1] : 0);
    let y = y0 + (h - total) / 2;
    o.textAlign = 'center'; o.textBaseline = 'alphabetic';
    lines.forEach((t, i) => {
      if (!t) return;
      const size = fitText(o, t, S.font, sizes[i], maxW);
      const base = y + sizes[i] * 0.86;
      if (hi) { o.fillStyle = hi; o.fillText(t, W / 2 + size * 0.02, base + size * 0.03); }
      o.fillStyle = i === 1 ? ink : (S.plate ? ink : theme.soft); o.fillText(t, W / 2, base);
      y += sizes[i] + (i === 0 ? gaps[0] : gaps[1]);
    });
    if (logoS) {
      const k = Math.min(logoS / logoImg.width, logoS / logoImg.height), lw = logoImg.width * k, lh = logoImg.height * k;
      for (const cx of [px - W * 0.03 - logoS / 2, px + pw + W * 0.03 + logoS / 2]) {
        o.save(); o.shadowColor = 'rgba(0,0,0,0.35)'; o.shadowBlur = W * 0.004; o.shadowOffsetY = W * 0.002;
        o.drawImage(logoImg, cx - lw / 2, y0 + (h - lh) / 2, lw, lh); o.restore();
      }
    }
  }

  // Rendered pennants are kept (per team, edit, direction, look and size) so flipping one only redraws the plaque.
  P.cache = new Map();
  async function pennant(team, look, aged, w) {
    const key = [team.id, team.rev || 0, team.flip ? 1 : 0, look, aged ? 1 : 0, Math.round(w)].join('|');
    if (P.cache.has(key)) return P.cache.get(key);
    const d = clone(team.d); d.flip = !!team.flip; d.fx = Object.assign({}, d.fx, { aged: !!aged });
    let img;
    if (look === 'felt') { const width = Math.round(w / 0.88); img = { c: await PM.out.felt(d, { width, bg: 'transparent' }), pad: Math.round(width * 0.06) }; img.inner = img.c.width - 2 * img.pad; }
    else { const c = await PM.out.flat(d, { width: Math.round(w) }); img = { c, pad: 0, inner: c.width }; }
    if (P.cache.size > 120) P.cache.delete(P.cache.keys().next().value);
    P.cache.set(key, img);
    return img;
  }
  P.imgCache = new Map();
  const loadImg = async (src) => {
    if (!src) return null;
    if (P.imgCache.has(src)) return P.imgCache.get(src);
    const i = await PM.out.loadImg(src).catch(() => null);
    P.imgCache.set(src, i);
    return i;
  };

  // Draws the plaque `width` px wide. -> { canvas, boxes: [{ id, x, y, w, h, flip }] } (boxes: pennant bodies, canvas px)
  P.render = async (pl, { width = 2400, onProgress = () => {} } = {}) => {
    const vis = pl.teams.filter((t) => t.show && t.d);
    const t0 = vis[0] && PM.TEMPLATES[vis[0].d.template], ar = t0 ? t0.H / t0.W : 0.41;
    const L = P.layout(pl, vis.length, width, ar);
    const c = canvas(L.W, L.H), o = c.getContext('2d');
    const theme = await background(o, pl, L.W, L.H);
    const logoImg = pl.style.logos ? await loadImg(pl.confLogo) : null;
    await header(o, pl, L, theme, logoImg);
    const look = pl.style.look === 'flat' ? 'flat' : 'felt';
    const imgs = [];
    for (let i = 0; i < vis.length; i++) { imgs.push(await pennant(vis[i], look, pl.style.aged, L.L)); onProgress(i + 1, vis.length); }
    const boxes = vis.map((t, i) => {
      const s = L.slots[i], x = t.flip ? s.cx + L.cw - L.L : s.cx;
      return { id: t.id, x, y: s.y, w: L.L, h: L.ph, flip: !!t.flip, name: t.name };
    });
    // front: 'down' = each pennant overlaps the one above it; 'up' = the one below
    const order = vis.map((_, i) => i);
    if (pl.style.front === 'up') order.reverse();
    for (const i of order) {
      const b = boxes[i], im = imgs[i], k = b.w / im.inner;
      if (look === 'flat' && pl.style.bg !== 'transparent') { o.save(); o.shadowColor = 'rgba(0,0,0,0.38)'; o.shadowBlur = L.W * 0.008; o.shadowOffsetX = L.W * 0.002; o.shadowOffsetY = L.W * 0.004; }
      o.drawImage(im.c, b.x - im.pad * k, b.y - im.pad * k, im.c.width * k, im.c.height * k);
      if (look === 'flat' && pl.style.bg !== 'transparent') o.restore();
    }
    return { canvas: c, boxes, layout: L };
  };

  // Each pennant alone (as on the plaque, pointing its way), for the ZIP.
  P.pennantFiles = async (pl, { width = 2400 } = {}) => {
    const out = [];
    for (const t of pl.teams.filter((x) => x.show && x.d)) {
      const d = clone(t.d); d.flip = !!t.flip; d.fx = Object.assign({}, d.fx, { aged: !!pl.style.aged });
      const c = pl.style.look === 'flat' ? await PM.out.flat(d, { width }) : await PM.out.felt(d, { width, bg: 'transparent' });
      out.push({ name: `${t.name.replace(/[<>:"/\\|?*]+/g, '')}${t.flip ? ' (points left)' : ''}.png`, data: await PM.out.canvasBlob(c) });
    }
    return out;
  };

  PM.plaque = P;
})(window.PM);
