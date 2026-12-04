// Team schedules: games as rows (date, home/away, opponent, time or result) kept in step with the poster's
// schedule text; dates and sorting; a library of saved schedules in this browser; calendar (.ics) and
// spreadsheet (.csv) files; and opponent logos found for games typed in by hand or imported.
window.PM = window.PM || {};
(function (PM) {
  const SC = {};
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // ---------- games <-> schedule text ----------
  SC.games = (text) => PM.parseSchedule(text).map((g) => ({ date: g.date, ha: g.ha === '@' ? '@' : 'vs', opp: g.opp, time: g.time }));
  SC.line = (g) => [g.date || '', g.ha === '@' ? '@' : 'vs', g.opp || ''].join(' | ') + (g.time ? ' | ' + g.time : '');
  SC.text = (games) => games.map(SC.line).join('\n');

  // ---------- dates ----------
  // "Fri Sep 5", "Sept 12, 2026", "9/12", "9/12/26", "2026-09-12" -> { m, d, y|null }
  SC.dateParts = (s) => {
    s = String(s || '').trim().toLowerCase();
    let m;
    if ((m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) return { y: +m[1], m: +m[2] - 1, d: +m[3] };
    if ((m = s.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/))) return { m: +m[1] - 1, d: +m[2], y: m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null };
    if ((m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/))) return { m: MONTHS.indexOf(m[1]), d: +m[2], y: m[3] ? +m[3] : null };
    return null;
  };
  // A season that runs over New Year (basketball, hockey) puts its Jan–Jun games in the next year.
  const spansNewYear = (parts) => { const ms = parts.filter((p) => p && p.y == null).map((p) => p.m); return ms.some((m) => m >= 7) && ms.some((m) => m <= 5); };
  // The season's first year, from a season line like "2026 Schedule" or "2025–26 Schedule".
  SC.seasonYear = (seasonText, games = []) => {
    const m = String(seasonText || '').match(/\b(19|20)\d{2}\b/);
    if (m) return +m[0];
    const now = new Date();
    return spansNewYear(games.map((g) => SC.dateParts(g.date))) && now.getMonth() <= 6 ? now.getFullYear() - 1 : now.getFullYear();
  };
  SC.datesOf = (games, year = new Date().getFullYear()) => {
    const parts = games.map((g) => SC.dateParts(g.date)), spans = spansNewYear(parts);
    return parts.map((p) => (p && p.m >= 0 && p.d ? new Date(p.y != null ? p.y : spans && p.m <= 5 ? year + 1 : year, p.m, p.d) : null));
  };
  SC.fmtDate = (dt) => `${DAYS[dt.getDay()]} ${MON[dt.getMonth()]} ${dt.getDate()}`;
  // Games in date order; games without a date keep their place at the end.
  SC.sorted = (games, year) => {
    const ds = SC.datesOf(games, year);
    return games.map((g, i) => ({ g, i, t: ds[i] ? ds[i].getTime() : Infinity })).sort((a, b) => a.t - b.t || a.i - b.i).map((x) => x.g);
  };
  // The date one week after the last game (or today), for a new row.
  SC.nextDate = (games, year) => {
    const ds = SC.datesOf(games, year).filter(Boolean);
    const last = ds.length ? new Date(Math.max(...ds.map((d) => d.getTime()))) : null;
    const dt = last ? new Date(last.getFullYear(), last.getMonth(), last.getDate() + 7) : new Date();
    return SC.fmtDate(dt);
  };
  // "7:00 PM", "7pm", "noon", "19:30" -> { h, m } (24h); results and TBA -> null
  SC.timeOf = (s) => {
    s = String(s || '').trim().toLowerCase();
    if (s === 'noon') return { h: 12, m: 0 };
    let m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m?\.?$/);
    if (m) { let h = +m[1] % 12; if (m[3] === 'p') h += 12; return { h, m: +(m[2] || 0) }; }
    m = s.match(/^(\d{1,2}):(\d{2})$/);
    return m && +m[1] < 24 ? { h: +m[1], m: +m[2] } : null;
  };

  // ---------- files ----------
  // Calendar file any calendar app (and this app's own import) reads. Games with a time get a 3-hour slot.
  SC.toICS = (games, { team = '', year } = {}) => {
    const ds = SC.datesOf(games, year), pad = (n) => String(n).padStart(2, '0');
    const ymd = (dt) => `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}`;
    const esc = (s) => String(s).replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const slug = String(team || 'team').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pennant Maker//Schedule//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + esc(team ? team + ' schedule' : 'Schedule')];
    games.forEach((g, i) => {
      const dt = ds[i]; if (!dt) return;
      const tm = SC.timeOf(g.time);
      out.push('BEGIN:VEVENT', `UID:${ymd(dt)}-${i}-${slug}@pennantmaker`, 'DTSTAMP:' + stamp);
      if (tm) out.push(`DTSTART:${ymd(dt)}T${pad(tm.h)}${pad(tm.m)}00`, 'DURATION:PT3H');
      else out.push('DTSTART;VALUE=DATE:' + ymd(dt), 'DTEND;VALUE=DATE:' + ymd(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1)));
      const opp = g.opp || 'TBA';
      out.push('SUMMARY:' + esc(team ? (g.ha === '@' ? `${team} at ${opp}` : `${team} vs. ${opp}`) : `${g.ha === '@' ? 'at' : 'vs.'} ${opp}`));
      if (g.time && !tm) out.push('DESCRIPTION:' + esc(g.time));   // a result or "TBA"
      out.push('END:VEVENT');
    });
    out.push('END:VCALENDAR');
    return out.join('\r\n') + '\r\n';
  };
  const cell = (v) => (/[",\n]/.test(v = String(v || '')) ? '"' + v.replace(/"/g, '""') + '"' : v);
  SC.toCSV = (games) => ['date,home_away,opponent,time'].concat(games.map((g) => [g.date, g.ha === '@' ? 'away' : 'home', g.opp, g.time].map(cell).join(','))).join('\n') + '\n';
  // A spreadsheet saved as CSV: named columns (date, opponent, home/away, time or result), or bare rows.
  SC.fromCSV = (text) => {
    const rows = PM.bulk.parseCSV(text);
    const keys = rows.length ? Object.keys(rows[0]) : [];
    const col = (re) => keys.find((k) => re.test(k));
    const kOpp = col(/^(opponent|opp|against|team|matchup|vs)/), kDate = col(/^(date|day|when)/);
    if (kOpp || kDate) {
      const kHa = col(/home|away|site|location|h\/a|^ha$|venue/), kTime = col(/^(time|result|score|outcome)/);
      return rows.map((r) => {
        let opp = (kOpp && r[kOpp]) || '', ha = 'vs';
        if (/^\s*(@|at)\s/i.test(opp)) ha = '@';
        if (kHa && /^(@|at|away|a|road|visitor|visiting)$/i.test((r[kHa] || '').trim())) ha = '@';
        opp = opp.replace(/^\s*(vs\.?|v\.?|@|at)\s+/i, '').trim();
        return { date: (kDate && r[kDate]) || '', ha, opp, time: ((kTime && r[kTime]) || '').toUpperCase() };
      }).filter((g) => g.opp || g.date);
    }
    // no header: read each row like a pasted schedule table
    return SC.games(String(text || '').split(/\r?\n/).map((l) => l.replace(/,/g, '\t')).join('\n'));
  };

  // ---------- library (saved in this browser) ----------
  const KEY = 'pm_schedules';
  SC.library = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
  // One entry per team and season: saving again replaces it. Too big for the browser's storage
  // (a season of logos is usually well under the limit) -> saved without the logos.
  SC.save = (entry) => {
    const e = Object.assign({ id: 's' + Date.now().toString(36), saved: Date.now() }, entry);
    const all = [e].concat(SC.library().filter((x) => x.id !== e.id && !(x.team === e.team && x.season === e.season)));
    try { localStorage.setItem(KEY, JSON.stringify(all)); }
    catch { e.logos = {}; e.noLogos = true; localStorage.setItem(KEY, JSON.stringify(all)); }
    return e;
  };
  SC.remove = (id) => localStorage.setItem(KEY, JSON.stringify(SC.library().filter((x) => x.id !== id)));

  // ---------- opponent logos ----------
  const n = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const ALIAS = { uconn: 'connecticut', connecticut: 'uconn', 'ole miss': 'mississippi', pitt: 'pittsburgh', umass: 'massachusetts', 'st johns': 'st john s' };
  SC.matchTeam = (list, name) => {
    const q = n(name), a = ALIAS[q] || q;
    const fields = (t) => [t.name, t.location, t.nickname, t.abbr].map(n);
    return list.find((t) => fields(t).includes(q) || fields(t).includes(a))
      || list.find((t) => n(t.name).startsWith(q + ' ') || n(t.name).startsWith(a + ' '))
      || null;
  };
  // Finds a logo for each opponent that has none: the team's ESPN league first (pro and college),
  // then the high school directory (for a school team, in its state), then Wikipedia. -> { opponent: dataURL }
  SC.findLogos = async (games, { team = null, have = {}, onProgress = () => {} } = {}) => {
    const need = [...new Set(games.map((g) => g.opp).filter((o) => o && !have[o]))];
    const L = team && PM.sources.ESPN.find((l) => l.id === team.leagueId);
    const espn = L ? await PM.sources.espnTeams(L).catch(() => []) : [];
    const out = {}; let done = 0;
    const one = async (opp) => {
      let url = null;
      const hit = SC.matchTeam(espn, opp);
      if (hit) url = hit.logo;
      if (!url && (!team || team.highSchool) && PM.schools) {
        const rows = await PM.schools.search(opp, { limit: 3, state: (team && team.state) || '' }).catch(() => []);
        const s = rows.find((r) => r.lg && n(PM.schools.shortName(r.n)).startsWith(n(opp).split(' ')[0]));
        if (s) url = s.lg;
      }
      if (!url && !(team && team.highSchool)) {
        const ws = await PM.sources.wikiTeams(opp, 6).catch(() => []);
        const w = ws.find((t) => t.logo && n(t.name).includes(n(opp)));
        if (w) url = w.logo;
      }
      if (url) { try { out[opp] = await PM.sources.smallLogo(url); } catch {} }
      onProgress(++done, need.length);
    };
    for (let i = 0; i < need.length; i += 4) await Promise.all(need.slice(i, i + 4).map(one));
    return { found: out, missing: need.filter((o) => !out[o]) };
  };

  PM.schedule = SC;
})(window.PM);
