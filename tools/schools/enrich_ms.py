"""Stage 3: Mississippi associations. MHSAA (public) and MAIS (private) directory snapshots in tools/schools/data/.
Schools fill in their own association entries, so for Mississippi these win over Wikipedia (except a plural
team name Wikipedia already has, e.g. 'Bulldogs' over the directory's 'Bulldog')."""
import glob, os, re
from colors import to_hex

HERE = os.path.dirname(os.path.abspath(__file__))
S3 = 'https://s3.us-east-1.amazonaws.com/assets.knackhq.com/assets/61324393f989e171ab36a659/'
DROP = r"\b(high school|high|senior|attendance center|attendance ctr|school|public|middle-high|jr|sr|the|of|for|and|county|co|ctr|center|academy|acad|preparatory|prep|christian|chr|catholic|day)\b"


def key(name, keep_county=True):
    s = re.sub(r'/.*$', '', name.lower())                # NCES extras: "Greenwood High School/Votech"
    s = re.sub(r'\b(junior|jr)\s*/\s*(senior|sr)\b', ' ', s)
    s = re.sub(r'\b(att|attendance)\b\.?', 'attendance', s).replace('schools', 'school')
    s = s.replace('&', ' and ').replace("'", '')
    s = re.sub(r'\bst\.?\s', 'saint ', s)
    s = re.sub(r'\bms\b', 'mississippi', s)
    s = re.sub(r'\(([^)]*)\)', r' \1 ', s)
    drop = DROP if not keep_county else DROP.replace('|county|co', '')
    s = re.sub(drop, ' ', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def read_tsv(pattern):
    rows = []
    for path in sorted(glob.glob(os.path.join(HERE, 'data', pattern))):
        for line in open(path, encoding='utf-8'):
            if line.startswith('#') or not line.strip():
                continue
            rows.append(line.rstrip('\n').split('\t'))
    return rows


def best_team(directory, wiki):
    d = (directory or '').strip()
    if d.isupper() and len(d) > 3:
        d = d.title()
    d = re.split(r'\s*/\s*', d)[0]                       # "Rams/Lady Rams"
    d = re.sub(r'^(the)\s+', '', d, flags=re.I)
    if wiki and d and wiki.lower().startswith(d.lower().rstrip('s')[:max(3, len(d) - 2)]):
        return wiki                                      # same mascot, Wikipedia has the team plural
    return d[:1].upper() + d[1:] if d else wiki


def same_city(a, b):
    norm = lambda c: re.sub(r'[^a-z]', '', re.sub(r'\bsaint\b', 'st', (c or '').lower()))
    return bool(a and b) and norm(a) == norm(b)


def match(schools, name, city, state, private):
    """Exact on the normalized name (public first for MHSAA, private first for MAIS), else the school in the
    same town that shares the most distinctive name words ('M. S. Palmer' in Marks -> 'Madison Palmer')."""
    instate = [s for s in schools if s['s'] == state]
    pools = [[s for s in instate if (s['t'] == 'r') == private], [s for s in instate if (s['t'] == 'r') != private]]
    for pool in pools:
        for keep in (True, False):
            k = key(name, keep)
            hits = [s for s in pool if key(s['n'], keep) == k]
            if len(hits) > 1 and city:
                hits = [s for s in hits if same_city(s['c'], city)] or hits
            if hits:
                return hits[0]
    words = set(key(name, False).split()) - {'north', 'south', 'east', 'west', 'central', 'new', 'saint', 'mississippi'}
    best, score = None, 0
    for s in instate:
        if not same_city(s['c'], city):
            continue
        sc = len(words & set(key(s['n'], False).split()))
        if sc > score:
            best, score = s, sc
    return best


def apply(s, team, colors_text, logo, logo_src, cls):
    s['m'] = best_team(team, s.get('m'))
    co = to_hex(colors_text)
    if co:
        s['co'], s['cn'] = co, colors_text.strip()[:60]
    if logo:
        s['lg'], s['ls'] = logo, logo_src
    if cls:
        s['cl'] = cls
    s['src'] = s.get('src', []) + [logo_src]


GENERIC = {'school', 'schools', 'academy', 'high', 'the', 'of', 'st', 'saint', 'campus', 'and', 'inc', 'jr', 'sr'}
TYPE_WORDS = r'\b(school|academy|prep|preparatory|institute|college|high)\b'


def wiki_private(schools, cache, get, state='MS'):
    """Search Wikipedia for private schools in `state` that have no linked article yet; keep only close title matches."""
    import json, time, urllib.parse
    import enrich_wiki as W
    path = os.path.join(cache, f'wiki_search_private_{state}.json')
    found = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    todo = [s for s in schools if s['s'] == state and s['t'] == 'r' and not s.get('w') and s['id'] not in found]
    for s in todo:
        q = urllib.parse.urlencode({'action': 'query', 'list': 'search', 'format': 'json', 'srlimit': 3,
                                    'srsearch': f'"{re.sub(r" (School|Academy)$", "", s["n"])}" {s["c"]} Mississippi school'})
        hits = json.loads(get(W.WP_API + '?' + q)).get('query', {}).get('search', [])
        plain = lambda t: set(re.findall(r'[a-z0-9]+', re.sub(r'\(.*?\)', ' ', t.lower().replace('-', ' ')))) - GENERIC
        want = plain(s['n'])
        # every distinctive word of the name ("DeSoto Christian" is not "DeSoto County"), and a school article, not a town
        pick = next((h['title'] for h in hits if want and want <= plain(h['title']) and re.search(TYPE_WORDS, h['title'], re.I)
                     and not re.fullmatch(r'[^,]+, (Mississippi|Louisiana|Alabama|Arkansas|Tennessee)', h['title'])), '')
        found[s['id']] = pick
        time.sleep(0.3)
    json.dump(found, open(path, 'w', encoding='utf-8'))
    titles = sorted({t for t in found.values() if t})
    infos = W.wikipedia(titles, cache, get)
    n = 0
    for s in schools:
        t = found.get(s['id'])
        if not t:
            continue
        f = infos.get(t) or {}
        team = W.team_name(f, s.get('c', ''))
        raw = next((f[k] for k in ('school_colors', 'colors', 'colours', 'school_colours') if f.get(k)), '')
        if team or raw:
            s['w'] = t
            if team and not s.get('m'):
                s['m'] = team
            co = to_hex(raw)
            if co and not s.get('co'):
                s['co'], s['cn'] = co, W.clean(raw)[:60]
            conf = W.clean(f.get('athletics_conference') or f.get('conference') or '')
            if conf and not s.get('cl'):
                s['cl'] = conf[:60]
            s['src'] = s.get('src', []) + ['wikipedia']
            n += 1
    print(f'  Wikipedia search ({state} private): {sum(1 for t in found.values() if t)} articles found, {n} schools filled')


def run(schools, cache, get):
    # MHSAA: one row per directory entry; several entries can describe one school (district + school, old + new)
    n = 0; unmatched = []
    rows = [r + [''] * (6 - len(r)) for r in read_tsv('mhsaa-*.tsv')]
    rows.sort(key=lambda r: (bool(r[5]), bool(r[2])))      # rows with a logo and a class applied last, so they win
    for name, city, cls, mascot, colors, logo in rows:
        if re.search(r'school district|primary|separate', name, re.I):
            continue
        s = match(schools, name, city, 'MS', False)
        if not s:
            unmatched.append(name); continue
        apply(s, mascot, colors, (S3 + logo[1:]) if logo.startswith('~') else logo, 'mhsaa', f'MHSAA {cls}' if cls else '')
        n += 1
    print(f'  MHSAA: matched {n} entries; not matched: {len(set(unmatched))} {sorted(set(unmatched))[:12]}')
    # Private academies (mostly MAIS members) rarely carry an NCES id on Wikidata: find their article by name + town
    wiki_private(schools, cache, get)
    # MAIS: private academies (name, city, state, mascot, colors, logo)
    m = 0; miss = []
    for r in read_tsv('mais-*.tsv'):
        name, city, state, mascot, colors, logo = (r + [''] * 6)[:6]
        s = match(schools, name, city, state or 'MS', True)
        if not s:
            miss.append(name); continue
        apply(s, mascot, colors, logo, 'mais', 'MAIS')
        m += 1
    if m or miss:
        print(f'  MAIS: matched {m}; not matched: {len(miss)} {miss[:12]}')
