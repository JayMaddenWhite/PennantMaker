"""Build the US high school list for Pennant Maker (app/data/schools.json + .gz).

Sources, in the order they are merged (later sources only fill gaps or add fields):
  1. NCES public schools (EDGE admin data, current year): every open regular school that teaches 12th grade.
  2. NCES private schools (Private School Survey): every school whose highest grade is 12th, or that NCES calls secondary.
  3. Wikidata: links schools to their Wikipedia article by NCES ID (P2484); free Commons logos (P154).
  4. Wikipedia: mascot / nickname / colors from each linked article's infobox.
  5. State associations (Mississippi first): MHSAA directory, MAIS directory.

Run:  python -I tools/schools/build_schools.py  [--stage nces|wiki|ms|all] [--cache DIR]
Downloads are cached in --cache (default: tools/schools/.cache, not committed) so stages can be rerun cheaply.
Nothing here scrapes MaxPreps.
"""
import argparse, csv, gzip, io, json, os, re, sys, time, urllib.parse, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(REPO, 'app', 'data', 'schools.json')
UA = 'PennantMaker-schools/1.0 (school directory build; +https://pennantmaker.com)'

NCES_ADMIN = 'https://nces.ed.gov/opengis/rest/services/K12_School_Locations/EDGE_ADMINDATA_PUBLICSCH_2425/MapServer/1/query'
PSS_ZIP = 'https://nces.ed.gov/surveys/pss/zip/pss2122_pu_csv.zip'


def get(url, headers=None, tries=4, wait=2.0):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=dict({'User-Agent': UA}, **(headers or {})))
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except Exception as e:  # retry on network hiccups and rate limits
            if i == tries - 1:
                raise
            print(f'  retry {i + 1} after {e}', file=sys.stderr)
            time.sleep(wait * (i + 1) * (30 if '429' in str(e) else 1))


def cached(cache, name, fetch):
    path = os.path.join(cache, name)
    if os.path.exists(path):
        with open(path, 'rb') as f:
            return f.read()
    data = fetch()
    with open(path, 'wb') as f:
        f.write(data)
    return data


# ---------- names ----------
SMALL = {'of', 'and', 'the', 'at', 'for', 'in', 'on', 'de', 'la', 'del', 'y'}
KEEP_UPPER = {'KIPP', 'STEM', 'STEAM', 'IDEA', 'YES', 'JROTC', 'ROTC', 'II', 'III', 'IV', 'JFK', 'MLK', 'NYC', 'LA', 'DC', 'USA', 'AP', 'IB',
              'ECHS', 'MS', 'HS', 'JR', 'SR', 'DSST', 'CICS', 'NOVA', 'TAG', 'SEED', 'GEO', 'ACE', 'CAST', 'MAST', 'BASIS', 'ASPIRA'}
ABBR = [(r'\bH\.? ?S\.?$', 'High School'), (r'\bHS\b', 'High School'), (r'\bSR\.? HIGH\b', 'Senior High'), (r'\bJR\.?/SR\.?\b', 'Junior/Senior'),
        (r'\bSCH\b', 'School'), (r'\bACAD\b', 'Academy'), (r'\bATTEN(DANCE)? CTR\b', 'Attendance Center'), (r'\bCTR\b', 'Center'),
        (r'\bMT\.? ', 'Mount '), (r'\bFT\.? ', 'Fort '), (r'\bCHR\.? ', 'Christian '), (r'\bCATH\.? ', 'Catholic ')]


def title(name):
    """NCES names come in capitals ('AMITE COUNTY HIGH SCHOOL'); make them read like names."""
    s = re.sub(r'\s+', ' ', str(name or '')).strip()
    if not s:
        return s
    if s.upper() == s:
        for pat, rep in ABBR:
            s = re.sub(pat, rep.upper(), s)
        words = []
        for i, w in enumerate(s.split(' ')):
            core = re.sub(r'[^A-Za-z]', '', w)
            if re.fullmatch(r'(?:[A-Z]\.){2,}[A-Z]?\.?', w):          # dotted acronyms: B.E.S.T.
                words.append(w); continue
            if core.upper() in KEEP_UPPER and core.upper() not in ('MS', 'HS', 'LA', 'IV', 'II', 'III') or (len(core) <= 3 and re.fullmatch(r'[BCDFGHJKLMNPQRSTVWXZ]+', core) and core not in ('MT', 'FT', 'ST', 'DR', 'MR', 'JR', 'SR')):
                words.append(w)
            elif i and w.lower() in SMALL:
                words.append(w.lower())
            else:
                words.append('-'.join(p[:1].upper() + p[1:].lower() for p in w.split('-')))
        s = ' '.join(words)
        s = re.sub(r"\bMc([a-z])", lambda m: 'Mc' + m.group(1).upper(), s)
        s = re.sub(r"\bO'([a-z])", lambda m: "O'" + m.group(1).upper(), s)
        s = re.sub(r'\b(Ii|Iii|Iv)\b', lambda m: m.group(1).upper(), s)
    return s


def title_city(c):
    c = re.sub(r'\s+', ' ', str(c or '')).strip()
    return title(c) if c.upper() == c else c


# ---------- stage 1: NCES ----------
# schools inside institutions (detention, treatment, hospitals) don't field teams or buy pennants
NOT_SCHOOL = re.compile(r'\b(DETENTION|JUVENILE|JAIL|CORRECTION(AL|S)?|DETENT|INCARCERAT|TREATMENT|HOSPITAL|PSYCHIATRIC|RESIDENTIAL TREATMENT|'
                        r'YOUTH (DEVELOPMENT |SERVICES )?CENTER|FOR CHILDREN|BEHAVIORAL|REHABILITATION|SHELTER|CHILDREN.S HOME|MEDICAL CENTER)\b', re.I)

def nces_public(cache):
    where = "SY_STATUS_TEXT='Open' AND SCHOOL_TYPE_TEXT='Regular School' AND (GSHI='12' OR GSHI='13') AND VIRTUAL<>'Full Virtual'"
    fields = 'NCESSCH,SCH_NAME,LCITY,LSTATE,LEA_NAME,GSLO,GSHI,TOTAL,CHARTER_TEXT'
    rows, offset = [], 0
    while True:
        q = urllib.parse.urlencode({'where': where, 'outFields': fields, 'returnGeometry': 'false', 'f': 'json',
                                    'orderByFields': 'OBJECTID', 'resultOffset': offset, 'resultRecordCount': 2000})
        page = json.loads(cached(cache, f'nces_pub_{offset}.json', lambda: get(NCES_ADMIN + '?' + q)))
        feats = page.get('features', [])
        rows += [f['attributes'] for f in feats]
        print(f'  NCES public: {len(rows)}')
        if len(feats) < 2000 and not page.get('exceededTransferLimit'):
            break
        offset += 2000
    out = []
    for a in rows:
        if NOT_SCHOOL.search(a['SCH_NAME'] or ''):
            continue
        out.append({'id': a['NCESSCH'], 'n': title(a['SCH_NAME']), 'c': title_city(a['LCITY']), 's': (a['LSTATE'] or '').strip(),
                    't': 'p', 'e': max(0, a.get('TOTAL') or 0), 'src': ['nces']})
    return out


def nces_private(cache):
    z = zipfile.ZipFile(io.BytesIO(cached(cache, 'pss2122_pu_csv.zip', lambda: get(PSS_ZIP))))
    name = [n for n in z.namelist() if n.lower().endswith('.csv')][0]
    rows = csv.DictReader(io.TextIOWrapper(z.open(name), encoding='latin-1'))
    out, seen = [], set()
    for r in rows:
        # grade codes: grade = code - 5 (17 = 12th); LEVEL 2 = secondary
        if not (r['HIGR2022'] == '17' or r['LEVEL'] == '2'):
            continue
        if NOT_SCHOOL.search(r['PINST'] or ''):
            continue
        key = (r['PINST'].strip().upper(), r['PCITY'].strip().upper(), r['PSTABB'])
        if key in seen:      # the survey lists a few schools twice
            continue
        seen.add(key)
        try:
            enr = int(float(r.get('NUMSTUDS') or 0))
        except ValueError:
            enr = 0
        out.append({'id': r['PPIN'], 'n': title(r['PINST']), 'c': title_city(r['PCITY']), 's': r['PSTABB'],
                    't': 'r', 'e': enr, 'src': ['nces']})
    print(f'  NCES private: {len(out)}')
    return out


# ---------- output ----------
FIELDS = ['id', 'n', 'c', 's', 't', 'm', 'co', 'cn', 'lg', 'ls', 'e', 'cl', 'w', 'src']


def write(schools):
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    schools.sort(key=lambda x: (x['s'], x['n'], x['c']))
    rows = [[x.get(k) if x.get(k) not in ([], '') else None for k in FIELDS] for x in schools]
    doc = {'v': 1, 'built': time.strftime('%Y-%m-%d'), 'fields': FIELDS, 'count': len(rows),
           'about': 'US high schools. NCES (public 2024-25, private 2021-22); mascots/colors from Wikipedia, Wikidata and state associations. '
                    'Logos only from free Wikimedia Commons files and school associations.',
           'rows': rows}
    raw = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    with open(OUT, 'wb') as f:
        f.write(raw)
    with gzip.open(OUT + '.gz', 'wb', compresslevel=9) as f:
        f.write(raw)
    print(f'wrote {len(rows)} schools: {len(raw) / 1e6:.2f} MB raw, {os.path.getsize(OUT + ".gz") / 1e6:.2f} MB gzipped')


def load_base(cache):
    path = os.path.join(cache, 'base.json')
    if os.path.exists(path):
        return json.load(open(path, encoding='utf-8'))
    base = nces_public(cache) + nces_private(cache)
    json.dump(base, open(path, 'w', encoding='utf-8'))
    return base


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--stage', default='all')
    ap.add_argument('--cache', default=os.path.join(HERE, '.cache'))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    schools = load_base(a.cache)
    if a.stage in ('wiki', 'all'):
        import enrich_wiki
        enrich_wiki.run(schools, a.cache, get)
    if a.stage in ('ms', 'all'):
        import enrich_ms
        enrich_ms.run(schools, a.cache, get)
    write(schools)


if __name__ == '__main__':
    sys.path.insert(0, HERE)
    main()
