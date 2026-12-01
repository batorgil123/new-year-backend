# MCS Festival — src/ranking/lastdata.xlsx -> data/seed-data.json
#
# Sheet-үүд:
#   Баг    — хүн бүрийн БАГ (мастер жагсаалт). Багана бүлэг: [нэр | компани | хоосон]
#   Ширээ  — 15 ширээ. Мөн багана бүлэглэлт.
#   Tent   — 25 майхан. Мөр 4-9 = гишүүд, багана 1-25 = майхны дугаар.
#   Bus    — 4 автобус. Мөр 5+, багана 1-4.
#   MCST all / All — нэмэлт мастер жагсаалт (одоогоор ашиглахгүй).
#
# Тааруулалт: хүнийг нэрээр нь (таслалын өмнөх хэсэг) багана хооронд холбоно.
import json, re, unicodedata
from collections import defaultdict, Counter
import openpyxl

BASE = __file__.rsplit('/', 1)[0]
XLSX = BASE + '/../src/ranking/lastdata.xlsx'
OUT = BASE + '/seed-data.json'

wb = openpyxl.load_workbook(XLSX, data_only=True)

COMPANIES = {'mcst', 'tpg', 'tpi', 'em', 'vh', 'aa', 'mcscc', 'uss', 'mcsc'}


def norm(s):
    if s is None:
        return ''
    s = unicodedata.normalize('NFC', str(s))
    s = s.replace('\t', ' ')
    s = re.sub(r'\s+', ' ', s).strip().lower()
    return s


def namekey(cell):
    """Нүдний утгаас зөвхөн нэрийг салгаж норм хийнэ.
    'Ананд Оджаргал, M, mcst' -> 'ананд оджаргал'
    'Эрдэнэдалай MCSCC'        -> 'эрдэнэдалай'
    'Munkhbold MCSCC'          -> 'munkhbold'
    """
    if cell is None:
        return ''
    txt = unicodedata.normalize('NFC', str(cell)).replace('\t', ' ')
    txt = txt.split(',')[0]                       # таслалаас өмнөх
    words = [w for w in re.split(r'\s+', txt.strip()) if w]
    # мөрийн төгсгөлийн компанийн товчлолыг хас
    while words and words[-1].lower().strip('.#') in COMPANIES:
        words.pop()
    return norm(' '.join(words))


# ---------- 1. Баг sheet: мастер жагсаалт ----------
ws = wb['Баг']
rows = list(ws.iter_rows(values_only=True))
people = []  # {name, company, teamId, key}
header_re = re.compile(r'^Баг\s*(\d+)', re.I)
for r, row in enumerate(rows):
    for c, cell in enumerate(row):
        if cell and header_re.match(str(cell).strip()):
            team = int(header_re.match(str(cell).strip()).group(1))
            # доош гишүүд цуглуул (нэр хоосон болтол)
            rr = r + 1
            while rr < len(rows):
                name = rows[rr][c] if c < len(rows[rr]) else None
                comp = rows[rr][c + 1] if c + 1 < len(rows[rr]) else None
                if not name or not str(name).strip():
                    break
                # дараагийн толгой мөр дээр зогс
                if header_re.match(str(name).strip()):
                    break
                nm = unicodedata.normalize('NFC', str(name)).replace('\t', ' ')
                nm = re.sub(r'\s+', ' ', nm).strip()
                cm = norm(comp) if comp else ''
                people.append({
                    'name': nm,
                    'company': cm,
                    'teamId': team,
                    'key': namekey(name),
                })
                rr += 1

teamcounts = Counter(p['teamId'] for p in people)
print(f'Баг: {len(people)} хүн | багууд {dict(sorted(teamcounts.items()))}')

# нэр -> хүн индекс (давхардвал ambiguous)
kcount = Counter(p['key'] for p in people)
by_name = {p['key']: p for p in people if kcount[p['key']] == 1}
dups = sorted({k for k, n in kcount.items() if n > 1})
if dups:
    print(f'Давхардсан нэр ({len(dups)}):', dups)

mcscc = [p for p in people if p['company'] == 'mcscc']
uss = [p for p in people if p['company'] == 'uss']

unmatched = []

# гараар тааруулах хэдэн онцгой нүд (translit / placeholder)
ALIASES = {
    'munkhbold': 'мөнхболд',   # Tent 2 "Munkhbold MCSCC"
}


def fuzzy(k):
    """Тодорхой бус нэрийг мастертай тааруул: эхний үг/угтвараар давхардалгүй бол."""
    cands = [p for key, p in by_name.items()
             if key == k or key.startswith(k + ' ') or key.split()[0] == k]
    uniq = {p['key'] for p in cands}
    return cands[0] if len(uniq) == 1 else None


def match(cell, ctx, pool_iter=None):
    k = namekey(cell)
    if not k:
        return None
    if k in ALIASES:
        k = ALIASES[k]
    if k in by_name:
        return by_name[k]
    fz = fuzzy(k)
    if fz:
        return fz
    # placeholder-ууд (MCSCC #2 Male, USS F 1 гэх мэт) -> pool-оос
    if pool_iter is not None:
        p = next(pool_iter, None)
        if p:
            return p
    unmatched.append((ctx, str(cell).strip()))
    return None


# ---------- 2. Tent sheet ----------
ws = wb['Tent ']
rows = list(ws.iter_rows(values_only=True))
tent_desc = {}
assign_tent = {}
mcscc_pool = iter([p for p in mcscc])   # MCSCC placeholder-д
uss_pool = iter([p for p in uss])       # USS placeholder-д
for col in range(1, 26):
    tent_no = col
    d = rows[3][col] if len(rows) > 3 and col < len(rows[3]) else None
    tent_desc[tent_no] = str(d).strip() if d else f'Майхан {tent_no}'
    for r in rows[4:10]:
        cell = r[col] if col < len(r) else None
        if not cell or not str(cell).strip():
            continue
        low = norm(cell)
        pool = None
        if low.startswith('mcscc') or low.startswith('coca'):
            pool = mcscc_pool
        elif low.startswith('uss'):
            pool = uss_pool
        p = match(cell, f'Tent {tent_no}', pool)
        if p and p['key'] not in assign_tent:
            assign_tent[p['key']] = tent_no

# ---------- 3. Bus sheet ----------
ws = wb['Bus ']
rows = list(ws.iter_rows(values_only=True))
bus_desc = {}
assign_bus = {}
for col in range(1, 5):
    bus_no = col
    d = rows[4][col] if len(rows) > 4 and col < len(rows[4]) else None
    bus_desc[bus_no] = str(d).strip() if d else f'Автобус {bus_no}'
    for r in rows[5:]:
        cell = r[col] if col < len(r) else None
        if not cell or not str(cell).strip():
            continue
        if isinstance(cell, (int, float)):
            continue
        p = match(cell, f'Bus {bus_no}')
        if p and p['key'] not in assign_bus:
            assign_bus[p['key']] = bus_no

# ---------- 4. Ширээ (Table) sheet ----------
ws = wb['Ширээ']
rows = list(ws.iter_rows(values_only=True))
table_re = re.compile(r'^Ширээ\s*(\d+)', re.I)
assign_table = {}
table_nos = set()
for r, row in enumerate(rows):
    for c, cell in enumerate(row):
        if cell and table_re.match(str(cell).strip()):
            tno = int(table_re.match(str(cell).strip()).group(1))
            table_nos.add(tno)
            rr = r + 1
            while rr < len(rows):
                nm = rows[rr][c] if c < len(rows[rr]) else None
                if not nm or not str(nm).strip():
                    break
                if table_re.match(str(nm).strip()):
                    break
                p = match(nm, f'Ширээ {tno}')
                if p and p['key'] not in assign_table:
                    assign_table[p['key']] = tno
                rr += 1

# ---------- 5. seed-data.json угсрах ----------
TEAM_COLORS = ['#fbbf24', '#a855f7', '#22d3ee', '#2dd4bf', '#fb923c', '#818cf8',
               '#34d399', '#f472b6', '#60a5fa', '#fcd34d', '#e879f9', '#4ade80']
USER_COLORS = ['#fbbf24', '#a855f7', '#22d3ee', '#34d399', '#fb923c', '#818cf8',
               '#f472b6', '#60a5fa', '#2dd4bf', '#fcd34d']

TRANSLIT = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'ye', 'ё': 'yo',
    'ж': 'j', 'з': 'z', 'и': 'i', 'й': 'i', 'к': 'k', 'л': 'l', 'м': 'm',
    'н': 'n', 'о': 'o', 'ө': 'u', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't',
    'у': 'u', 'ү': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh',
    'щ': 'sh', 'ъ': '', 'ы': 'ii', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
    ' ': '', '-': '-',
}


def translit(s):
    return ''.join(TRANSLIT.get(c, c) for c in s.lower())


COMPANY_LABEL = {'mcst': 'MCST', 'tpg': 'TPG', 'tpi': 'TPI', 'em': 'EM',
                 'vh': 'VH', 'aa': 'AA', 'mcscc': 'MCSCC', 'uss': 'USS'}
COMPANY_DOMAIN = {'tpg': 'techpack.mn'}   # бусад нь <company>.mn

teams = [{'id': i, 'name': f'Баг {i}', 'initials': str(i),
          'color': TEAM_COLORS[(i - 1) % len(TEAM_COLORS)], 'gc': 0, 'change': 0}
         for i in range(1, 13)]

users = []
seen_emails = set()
per_team = defaultdict(int)
captains = set()
for p in people:
    t = p['teamId']
    per_team[t] += 1
    uid = f'u{t}-{per_team[t]}'
    words = p['name'].split()
    name = words[0]
    surname = ' '.join(words[1:]) if len(words) > 1 else ''
    ini = (name[0] + (surname[0] if surname else (name[1:2] or name[0]))).upper()
    comp = p['company']
    dom = COMPANY_DOMAIN.get(comp, f'{comp}.mn' if comp else 'mcs.mn')
    local = translit(name) + ('.' + translit(surname)[0] if surname else '')
    local = re.sub(r'[^a-z0-9.\-]', '', local) or f'user{len(users) + 1}'
    email, n = f'{local}@{dom}', 2
    while email in seen_emails:
        email, n = f'{local}{n}@{dom}', n + 1
    seen_emails.add(email)
    captain = t not in captains
    if captain:
        captains.add(t)
    users.append({
        'id': uid,
        'name': p['name'],
        'email': email,
        'company': COMPANY_LABEL.get(comp, comp.upper() if comp else '—'),
        'initials': ini,
        'color': USER_COLORS[len(users) % len(USER_COLORS)],
        'teamId': t,
        'tentNo': assign_tent.get(p['key'], 0),
        'busNo': assign_bus.get(p['key'], 0),
        'tableNo': assign_table.get(p['key'], 0),
        'captain': captain,
        'drinks': {'cocktail': False, 'aperol': False},
    })

NA = 'Хуваарилалт гараагүй'
tents = [{'no': 0, 'zone': '—', 'desc': NA, 'teamId': 0}] + [
    {'no': i, 'zone': 'Кемп', 'desc': tent_desc.get(i) or f'Майхан {i}', 'teamId': 0}
    for i in range(1, 26)]
# Бүх автобусны чиглэл нэг — Тэрэлж (bus_desc нь зорчигчийн бүлэглэл, чиглэл биш)
buses = [{'no': 0, 'departTime': '—', 'route': NA, 'gatherPoint': '—'}] + [
    {'no': i, 'departTime': '07:00', 'route': 'Тэрэлж',
     'gatherPoint': 'Төв оффис'} for i in range(1, 5)]
tables = [{'no': 0, 'location': NA, 'seats': 0, 'teamId': 0}] + [
    {'no': i, 'location': f'Ширээ {i}', 'seats': 12, 'teamId': 0}
    for i in range(1, 16)]

data = {'teams': teams, 'tents': tents, 'buses': buses, 'tables': tables, 'users': users}
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

print(f'\nusers: {len(users)} | teams: {len(teams)} | tents: {len(tents)} | '
      f'buses: {len(buses)} | tables: {len(tables)}')
print('Майхантай:', sum(1 for u in users if u['tentNo'] > 0),
      '| Автобустай:', sum(1 for u in users if u['busNo'] > 0),
      '| Ширээтэй:', sum(1 for u in users if u['tableNo'] > 0))
if unmatched:
    print(f'\nТааруулж чадаагүй {len(unmatched)} нүд:')
    for ctx, c in unmatched:
        print(f'  [{ctx}] {c!r}')
