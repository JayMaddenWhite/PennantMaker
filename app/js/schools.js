// US high school directory: loaded on first use from data/schools.json (built by tools/schools/build_schools.py).
// Typo-tolerant search by school name, town, mascot and state; each result can become a pennant "team".
window.PM = window.PM || {};
(function (PM) {
  const S = {};
  let rows = null, loading = null, meta = null;

  const STATES = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
    florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
    maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE',
    nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH',
    oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX',
    utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY', 'district of columbia': 'DC' };
  const ABBRS = new Set(Object.values(STATES));
  // words people type differently from how the directory spells them
  const SYN = { hs: ['high', 'school'], st: ['saint'], ste: ['saint'], mt: ['mount'], ft: ['fort'], acad: ['academy'], chr: ['christian'], ctr: ['center'],
    att: ['attendance'], sch: ['school'], prep: ['preparatory'], jr: ['junior'], sr: ['senior'], n: ['north'], s: ['south'], e: ['east'], w: ['west'] };
  // words that don't have to match ("Starkville High" should still find "Starkville High School")
  const SOFT = new Set(['high', 'school', 'schools', 'the', 'of', 'and', 'senior', 'junior', 'academy', 'attendance', 'center', 'secondary', 'public', 'county', 'hs']);

  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ')
    .replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = (s) => norm(s).split(' ').filter(Boolean);

  // Edit distance with an early exit once it passes `max` (only short words are compared, so this stays cheap).
  function close(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return false;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev[j - 2] + 1); // swapped letters
        best = Math.min(best, cur[j]);
      }
      if (best > max) return false;
      prev = cur;
    }
    return prev[b.length] <= max;
  }

  S.load = () => {
    if (rows) return Promise.resolve(rows);
    if (!loading) {
      loading = fetch('data/schools.json').then((r) => { if (!r.ok) throw new Error('School list unavailable (' + r.status + ')'); return r.json(); }).then((j) => {
        meta = { built: j.built, count: j.count, about: j.about };
        const F = j.fields;
        // the directory spells "St", "Mt", "Ft"; searches expand them, so the school's words do too
        const same = (list) => list.map((w) => ({ st: 'saint', ste: 'saint', mt: 'mount', ft: 'fort' })[w] || w);
        rows = j.rows.map((r) => {
          const o = {}; F.forEach((k, i) => { if (r[i] != null) o[k] = r[i]; });
          o.tn = same(words(o.n)); o.tc = same(words(o.c)); o.tm = words(o.m);
          return o;
        });
        return rows;
      }).catch((e) => { loading = null; throw e; });
    }
    return loading;
  };
  S.meta = () => meta;

  // score one query word against a school's words: exact 3, word start 2, typo 1.4 (0 = no match)
  function wordScore(q, list) {
    let best = 0;
    for (const w of list) {
      if (w === q) return 3;
      if (q.length >= 2 && w.startsWith(q)) best = Math.max(best, 2 + Math.min(0.5, q.length / 20));
      else if (q.length >= 4 && best < 1.4 && close(q, w, q.length >= 7 ? 2 : 1)) best = 1.4;
    }
    return best;
  }

  S.search = async (query, { limit = 25, state = '' } = {}) => {
    await S.load();
    let q = norm(query);
    // a state at the end narrows the search: "jackson ms", "pillow academy mississippi"
    let st = state || '';
    for (const [name, ab] of Object.entries(STATES)) {
      if (q.endsWith(' ' + name) || q === name) { st = st || ab; q = q.slice(0, -name.length).trim(); break; }
    }
    let qw = q.split(' ').filter(Boolean);
    const last = qw[qw.length - 1];
    if (qw.length > 1 && last && last.length === 2 && ABBRS.has(last.toUpperCase())) { st = st || last.toUpperCase(); qw = qw.slice(0, -1); }
    qw = qw.flatMap((w) => SYN[w] || [w]);
    if (!qw.length) return [];
    const hard = qw.filter((w) => !SOFT.has(w));
    const need = hard.length ? hard : qw;
    const out = [];
    for (const s of rows) {
      if (st && s.s !== st) continue;
      let score = 0, missed = 0;
      for (const w of qw) {
        const inName = wordScore(w, s.tn), inTown = wordScore(w, s.tc) * 0.8, inMascot = wordScore(w, s.tm) * 0.9;
        const b = Math.max(inName, inTown, inMascot);
        if (!b && need.includes(w)) missed++;
        score += b;
      }
      if (missed) continue;
      // nudges: whole-name start, fuller records, bigger schools
      if (s.tn.join(' ').startsWith(qw.join(' '))) score += 1.5;
      if (s.m) score += 0.4;
      if (s.co) score += 0.2;
      if (s.lg) score += 0.3;
      score += Math.min(0.6, Math.log10((s.e || 0) + 1) / 6);
      out.push([score, s]);
    }
    out.sort((a, b) => b[0] - a[0]);
    return out.slice(0, limit).map((x) => x[1]);
  };

  // The name as it reads on a pennant: "Amite County High School" -> "Amite County", "Jackson Preparatory School" -> "Jackson Prep"
  S.shortName = (n) => {
    let s = String(n || '').replace(/\s*\/.*$/, '').replace(/\bPreparatory School\b/i, 'Prep');
    s = s.replace(/\b(Junior\/Senior|Jr\.?\/Sr\.?|Middle-High|Senior|Sr\.?)\s+High(\s+School)?\b/i, '')
      .replace(/\b(High School|High|Attendance Center|Att Center|Secondary School|School of [A-Z][a-z]+.*|Schools?|Academy|Campus)\b.*$/i, '');
    s = s.replace(/\s+-\s+.*$/, '').replace(/\s{2,}/g, ' ').trim();
    return s || n;
  };

  // School teams go by the plural on a pennant ("Yellow Jacket" -> "Yellow Jackets"), except names that don't take one.
  const NO_PLURAL = /\b(irish|tide|wave|heat|thunder|lightning|storm|fury|crimson|green|blue|gold|power|pride|force|express|fire|flash|steel|magic|blaze|mist|surf|ice|smoke|thunderbolts?|greenwave|hurricane|tornado|cyclone)$/i;
  S.teamName = (m) => {
    const t = String(m || '').trim();
    if (!t || /s$/i.test(t) || NO_PLURAL.test(t)) return t;
    if (/man$/i.test(t)) return t.replace(/man$/i, (x) => (x[0] === 'M' ? 'Men' : 'men'));
    if (/[^aeiou]y$/i.test(t)) return t.slice(0, -1) + (t === t.toUpperCase() ? 'IES' : 'ies');
    if (/(x|ch|sh)$/i.test(t)) return t + (t === t.toUpperCase() ? 'ES' : 'es');
    return t + (t === t.toUpperCase() ? 'S' : 's');
  };

  // A directory entry -> the team record Automatic builds pennants from.
  S.toTeam = (s) => {
    const name = S.shortName(s.n);
    return {
      source: 'School', schoolId: s.id, highSchool: true, name: s.n, location: name, nickname: S.teamName(s.m),
      city: s.c, state: s.s, primary: s.co && s.co[0], secondary: s.co && s.co[1], tertiary: s.co && s.co[2],
      logo: s.lg || null, logoSource: s.ls || null, verified: s.ls === 'school',
      leagueLabel: s.cl || (s.t === 'r' ? 'Private school' : 'High school'), college: false, wikiTitle: s.w || null,
    };
  };

  PM.schools = S;
})(window.PM);
