"""Stage 2: Wikidata (NCES ID -> article, Commons logo) and Wikipedia infoboxes (nickname, mascot, colors)."""
import json, os, re, time, urllib.parse
from colors import to_hex

SPARQL = 'https://query.wikidata.org/sparql'
WP_API = 'https://en.wikipedia.org/w/api.php'
QUERY = '''SELECT ?id ?article ?logo WHERE {
  ?s wdt:P2484 ?id .
  OPTIONAL { ?article schema:about ?s ; schema:isPartOf <https://en.wikipedia.org/> . }
  OPTIONAL { ?s wdt:P154 ?logo . }
}'''


def wikidata(cache, get):
    path = os.path.join(cache, 'wikidata_nces.json')
    if not os.path.exists(path):
        data = get(SPARQL + '?format=json&query=' + urllib.parse.quote(QUERY), {'Accept': 'application/sparql-results+json'}, tries=5, wait=3)
        open(path, 'wb').write(data)
    rows = json.load(open(path, encoding='utf-8'))['results']['bindings']
    out = {}
    for r in rows:
        nid = r['id']['value'].strip()
        o = out.setdefault(nid, {})
        if 'article' in r:
            o['w'] = urllib.parse.unquote(r['article']['value'].rsplit('/wiki/', 1)[1]).replace('_', ' ')
        if 'logo' in r:  # P154 must be a Wikimedia Commons file: free to reuse
            o['logo'] = r['logo']['value']
    print(f'  Wikidata: {len(out)} NCES ids, {sum("w" in o for o in out.values())} with an article, {sum("logo" in o for o in out.values())} with a Commons logo')
    return out


# ---------- infobox parsing ----------
def infobox(text):
    """The first {{Infobox ...}} block's fields, as raw wikitext values."""
    i = re.search(r'\{\{\s*Infobox', text or '', re.I)
    if not i:
        return {}
    depth, j, start = 0, i.start(), i.start()
    while j < len(text) - 1:
        two = text[j:j + 2]
        if two == '{{':
            depth += 1; j += 2; continue
        if two == '}}':
            depth -= 1; j += 2
            if depth == 0:
                break
            continue
        j += 1
    body = text[start + 2:j - 2]
    fields, depth, cur = {}, 0, ''
    parts = []
    k = 0
    while k < len(body):          # split on top-level pipes only
        two = body[k:k + 2]
        if two in ('{{', '[['):
            depth += 1; cur += two; k += 2; continue
        if two in ('}}', ']]'):
            depth -= 1; cur += two; k += 2; continue
        if body[k] == '|' and depth == 0:
            parts.append(cur); cur = ''; k += 1; continue
        cur += body[k]; k += 1
    parts.append(cur)
    for p in parts[1:]:
        if '=' in p:
            key, val = p.split('=', 1)
            fields[key.strip().lower().replace(' ', '_')] = val.strip()
    return fields


def clean(v):
    v = re.sub(r'<ref[^>]*/>|<ref[^>]*>.*?</ref>', '', v or '', flags=re.S)
    v = re.sub(r'<!--.*?-->', '', v, flags=re.S)
    v = re.sub(r'\{\{\s*(?:nowrap|small|nobold|lang\|[a-z-]+)\s*\|([^{}]*)\}\}', r'\1', v, flags=re.I)
    v = re.sub(r'\{\{[^{}]*\}\}', ' ', v)
    v = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', v)
    v = re.sub(r"'{2,}", '', v)
    v = re.sub(r'<br\s*/?>', ', ', v, flags=re.I)
    v = re.sub(r'<[^>]+>', '', v)
    v = re.sub(r'\s+', ' ', v).strip(' ,;:-')
    return v


def _one(f, k, town=''):
    v = clean(f.get(k, ''))
    v = re.split(r'\s*(?:,|/|;| and | & |\(| or )\s*', v)[0].strip()   # first of several ("Wildcats / Lady Wildcats")
    v = re.sub(r'^(the|lady)\s+', '', v, flags=re.I).strip('"“”\' ')
    for t in sorted({town, town.split(' ')[0]} - {''}, key=len, reverse=True):   # "Maplesville Red Devils" -> "Red Devils"
        if v.lower().startswith(t.lower() + ' ') and len(v) > len(t) + 3:
            v = v[len(t) + 1:]
            break
    if 2 <= len(v) <= 26 and not re.search(r'\d{3}|http|none|n/a|unknown', v, re.I):
        return v[:1].upper() + v[1:]
    return ''


def team_name(f, town=''):
    """The team name a pennant would carry. The team-name fields first, then the mascot; the infobox 'nickname'
    is often the school's own nickname ('Pot Town'), so it only wins when it's the mascot's plural ('Wildcat' -> 'Wildcats')."""
    for k in ('team_name', 'athletics_nickname'):
        v = _one(f, k, town)
        if v:
            return v
    mascot, nick = _one(f, 'mascot', town), _one(f, 'nickname', town)
    if mascot and nick and nick.lower().startswith(mascot.lower().rstrip('s')[:max(3, len(mascot) - 2)]):
        return nick
    return mascot or nick


def wikipedia(titles, cache, get):
    path = os.path.join(cache, 'wikipedia_infobox.json')
    done = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    todo = [t for t in titles if t not in done]
    print(f'  Wikipedia: {len(done)} cached, {len(todo)} to fetch')
    for i in range(0, len(todo), 50):
        batch = todo[i:i + 50]
        q = urllib.parse.urlencode({'action': 'query', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main', 'redirects': 1,
                                    'format': 'json', 'formatversion': 2, 'titles': '|'.join(batch)})
        j = json.loads(get(WP_API + '?' + q, tries=5, wait=2))
        back = {}
        for r in (j.get('query', {}).get('redirects') or []) + (j.get('query', {}).get('normalized') or []):
            back[r['to']] = back.get(r['from'], r['from'])
        for page in j.get('query', {}).get('pages', []):
            text = ((page.get('revisions') or [{}])[0].get('slots', {}).get('main', {}).get('content', ''))
            f = infobox(text)
            want = {k: f[k] for k in ('nickname', 'team_name', 'athletics_nickname', 'mascot', 'colors', 'colours', 'school_colors',
                                      'school_colours', 'athletics_conference', 'conference') if k in f}
            done[back.get(page['title'], page['title'])] = want
        for t in batch:
            done.setdefault(t, {})
        if (i // 50) % 20 == 0:
            json.dump(done, open(path, 'w', encoding='utf-8'))
            print(f'    {min(i + 50, len(todo))}/{len(todo)}')
        time.sleep(0.4)
    json.dump(done, open(path, 'w', encoding='utf-8'))
    return done


def commons_url(file_url, width=400):
    """A Commons file link -> a fixed-width PNG thumbnail URL the app can fetch through its proxy."""
    name = urllib.parse.unquote(file_url.rsplit('/', 1)[-1]).replace(' ', '_')
    return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + urllib.parse.quote(name) + f'?width={width}'


def run(schools, cache, get):
    wd = wikidata(cache, get)
    by_id = {s['id']: s for s in schools}
    titles = sorted({o['w'] for nid, o in wd.items() if 'w' in o and nid in by_id})
    infos = wikipedia(titles, cache, get)
    n_team = n_col = n_logo = 0
    for nid, o in wd.items():
        s = by_id.get(nid)
        if not s:
            continue
        if 'w' in o:
            s['w'] = o['w']
            f = infos.get(o['w']) or {}
            t = team_name(f, s.get('c', ''))
            if t and not s.get('m'):
                s['m'] = t; n_team += 1
            col_raw = next((f[k] for k in ('school_colors', 'colors', 'colours', 'school_colours') if f.get(k)), '')
            co = to_hex(col_raw)
            if co and not s.get('co'):
                s['co'] = co; s['cn'] = clean(col_raw)[:60]; n_col += 1
            conf = clean(f.get('athletics_conference') or f.get('conference') or '')
            if conf and not s.get('cl'):
                s['cl'] = conf[:60]
            if t or co:
                s['src'] = s.get('src', []) + ['wikipedia']
        if 'logo' in o and not s.get('lg'):
            s['lg'] = commons_url(o['logo']); s['ls'] = 'commons'; n_logo += 1
    print(f'  added: {n_team} team names, {n_col} color sets, {n_logo} Commons logos')
