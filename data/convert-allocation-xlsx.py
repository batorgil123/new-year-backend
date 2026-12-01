# MCS Festival xlsx -> summer-event-backend/data/seed-data.json
# Шинэ Excel бүтэц (2026-07 update):
#   'Баг'   = багийн хуваарь (мастер жагсаалт, teamId)
#   'All'   = бүх хүний бүрэн тайлбар + Gender + Executive
#   'Tent ' = майхны хуваарь (2 band: 1-13, 14-25)
#   'Bus '  = автобус (4 ш)
#   'Ширээ' = ширээний хуваарь (C-level + бусад)
# Имэйл = translit(нэр).translit(овог)[0]@<domain>. MCSCC/USS = утасны дугаар.
import json, re, unicodedata
import openpyxl
from collections import Counter, defaultdict

HERE = __file__.rsplit('/', 1)[0]
XLSX = HERE + '/MCS Festival_Room Tent Bus Game allocation_1.xlsx'
OUT = HERE + '/seed-data.json'

wb = openpyxl.load_workbook(XLSX, data_only=True)


def norm(s):
    if s is None:
        return ''
    s = unicodedata.normalize('NFC', str(s))
    s = s.replace('\t', ' ')
    s = re.sub(r'\s+', ' ', s).strip().lower()
    return s


COMPANIES = ('mcst', 'tpg', 'tpi', 'em', 'vh', 'aa', 'mcscc', 'uss')


def cleanname(cell):
    """'Тэмүүлэн Батсүх mcst' / 'Ананд, M, mcst' -> 'тэмүүлэн батсүх' / 'ананд'"""
    s = norm(cell)
    s = s.split(',')[0]                       # ', M, mcst' салгах
    s = re.sub(r'\b(' + '|'.join(COMPANIES) + r')\b$', '', s).strip()
    s = re.sub(r'\b(m|f)\b$', '', s).strip()
    return s.strip(' ,')


# ---------- 1. 'Баг' sheet: мастер жагсаалт + teamId ----------
ws = wb['Баг']
rows = list(ws.iter_rows(values_only=True))
people = []          # {name, surname, company, teamId, namekey}
seen_keys = set()


def add_person(name, company, team):
    name = re.sub(r'\s+', ' ', str(name)).strip()
    if not name:
        return
    words = name.split()
    first, surname = words[0], (' '.join(words[1:]) if len(words) > 1 else '')
    nk = norm(name)
    if nk in seen_keys:      # давхардлаас сэргийлэх
        return
    seen_keys.add(nk)
    people.append({
        'name': first, 'surname': surname, 'fullname': name,
        'company': norm(company), 'teamId': team, 'namekey': nk,
    })


for band_start, team_offset in ((0, 1), (15, 7)):
    header = rows[band_start]
    # header нүд: 'Баг N' -> баганы индекс
    col_team = {}
    for c, val in enumerate(header):
        m = re.match(r'баг\s*(\d+)', norm(val))
        if m:
            col_team[c] = int(m.group(1))
    r = band_start + 1
    while r < len(rows):
        row = rows[r]
        # дараагийн band-ийн header эсвэл хоосон бол зогсоно
        if any(re.match(r'баг\s*\d+', norm(row[c])) for c in range(len(row))):
            break
        empty = all(not str(row[c]).strip() for c in range(len(row)) if row[c] is not None)
        if all(row[c] is None for c in range(len(row))):
            r += 1
            if r - band_start > 14:
                break
            continue
        for c, team in col_team.items():
            name = row[c] if c < len(row) else None
            comp = row[c + 1] if c + 1 < len(row) else None
            if name and str(name).strip():
                add_person(name, comp, team)
        r += 1
        if r - band_start > 13:
            break

print(f"'Баг': {len(people)} хүн, багууд:", dict(sorted(Counter(p['teamId'] for p in people).items())))

# --- Дутуу хэрэглэгч: 'Баг'-т ороогүй ч хуваарилалттай хүмүүс (гараар) ---
# Анхбаатар Мөнхбаатар (TPG exec) — майхан/автобус/C-level ширээтэй, багт хамааралгүй (team 0)
add_person('Анхбаатар Мөнхбаатар', 'tpg', 0)

by_name = {}
namecount = Counter(p['namekey'] for p in people)
for p in people:
    by_name[p['namekey']] = p
# firstword fallback (зөвхөн давхцалгүй үед)
firstword_count = Counter(p['name'].lower() for p in people)
by_firstword = {p['name'].lower(): p for p in people if firstword_count[p['name'].lower()] == 1}

# ---------- 2. 'All' sheet: Gender + Executive ----------
ws = wb['All']
ALL_ALIASES = {'энхсайхан': 'энхсайхан нарангэрэл'}
gender_by = {}
exec_by = {}
all_people = []      # (namekey, gender, company, executive) — reconcile-д хэрэглэнэ
for row in ws.iter_rows(min_row=2, values_only=True):
    desc = row[1]
    if not desc or not str(desc).strip():
        continue
    parts = [p.strip() for p in str(desc).split(',')]
    name = re.sub(r'\s+', ' ', parts[0]).strip()
    nk = norm(name)
    nk = ALL_ALIASES.get(nk, nk)
    rest = [norm(p) for p in parts[1:]]
    gender = next((g.upper() for g in rest if g in ('m', 'f')), '')
    company = next((c for c in rest if c in COMPANIES), '')
    ex = norm(row[3]) if len(row) > 3 else ''
    executive = ex.startswith('y') or ex in ('cto', 'csa')
    gender_by[nk] = gender
    exec_by[nk] = executive
    all_people.append({'namekey': nk, 'gender': gender, 'company': company, 'raw': name})

# MCSCC male/female (tent placeholder-д хэрэглэнэ) — Баг + All-аас gender
mcscc = [p for p in people if p['company'] == 'mcscc']
uss = sorted([p for p in people if p['company'] == 'uss'], key=lambda p: p['name'])


def gender_of(p):
    return gender_by.get(p['namekey'], '')


mcscc_m = [p for p in mcscc if gender_of(p) == 'M']
mcscc_f = [p for p in mcscc if gender_of(p) == 'F']

# ---------- матчлагч ----------
unmatched = []


def match(cell, ctx):
    k = cleanname(cell)
    if not k:
        return None
    if k in by_name:
        return by_name[k]
    fw = k.split()[0] if k.split() else ''
    if fw in by_firstword:
        return by_firstword[fw]
    unmatched.append((ctx, str(cell).strip()))
    return None


# ---------- 3. 'Tent ' sheet ----------
ws = wb['Tent ']
rows = list(ws.iter_rows(values_only=True))
tent_desc = {}
assign_tent = {}
mcscc_f_iter = iter(mcscc_f)
mcscc_m_iter = iter([p for p in mcscc_m if p['namekey'] != norm('Мөнхболд')])

for header_row, desc_row, mem_rows in ((2, 3, range(4, 10)), (16, 17, range(18, 24))):
    header = rows[header_row]
    desc = rows[desc_row] if desc_row < len(rows) else ()
    col_tent = {}
    for c, val in enumerate(header):
        m = re.match(r'tent\s*(\d+)', norm(val))
        if m:
            col_tent[c] = int(m.group(1))
    for c, tno in col_tent.items():
        d = desc[c] if c < len(desc) else None
        tent_desc[tno] = str(d).strip() if d and str(d).strip() else f'Tent {tno}'
        for rr in mem_rows:
            if rr >= len(rows):
                continue
            cell = rows[rr][c] if c < len(rows[rr]) else None
            if not cell or not str(cell).strip():
                continue
            k = norm(cell)
            if 'munkhbold mcscc' in k:
                p = by_name.get(norm('Мөнхболд'))
            elif 'mcscc female' in k:
                # 'MCSCC Female #1' — female-ийг эрэгтэйн branch-аас ӨМНӨ шалгана ('#' давхцдаг)
                p = next(mcscc_f_iter, None)
            elif 'mcscc' in k and ('male' in k or '#' in k):
                p = next(mcscc_m_iter, None)
            elif re.search(r'uss', k):
                m = re.search(r'(\d)', k)
                p = uss[int(m.group(1)) - 1] if m and 0 <= int(m.group(1)) - 1 < len(uss) else None
            else:
                p = match(cell, f'Tent {tno}')
            if p:
                assign_tent[p['namekey']] = tno

# MCSCC-ийн БҮХ хүнийг хүйсээр нь: эрэгтэй -> Tent 2 (Coca Cola Males), эмэгтэй -> Tent 23
# (Excel-ийн placeholder-ууд нэргүй тул бүгдийг шууд хамааруулна; Мягмардорж 'All'-д
# байхгүй ч утасны жагсаалтад M гэсэн тул default нь эрэгтэй)
for p in mcscc:
    assign_tent[p['namekey']] = 23 if gender_of(p) == 'F' else 2

# ---------- 4. 'Bus ' sheet ----------
ws = wb['Bus ']
rows = list(ws.iter_rows(values_only=True))
bus_desc = {}
assign_bus = {}
# header row 4 (idx), desc row 5 (idx), members rows 6+
header = rows[3]
descr = rows[4]
col_bus = {}
for c, val in enumerate(header):
    m = re.match(r'bus\s*(\d+)', norm(val))
    if m:
        col_bus[c] = int(m.group(1))
for c, bno in col_bus.items():
    d = descr[c] if c < len(descr) else None
    bus_desc[bno] = str(d).strip() if d and str(d).strip() else f'Bus {bno}'
    for rr in range(5, len(rows)):
        cell = rows[rr][c] if c < len(rows[rr]) else None
        if cell is None or isinstance(cell, (int, float)) or not str(cell).strip():
            continue
        p = match(cell, f'Bus {bno}')
        if p:
            assign_bus[p['namekey']] = bno

# ---------- 5. 'Ширээ' sheet ----------
ws = wb['Ширээ']
rows = list(ws.iter_rows(values_only=True))
table_desc = {}
assign_table = {}
for ri, row in enumerate(rows):
    col_table = {}
    for c, val in enumerate(row):
        m = re.match(r'ширээ\s*(\d+)', norm(val))
        if m:
            col_table[c] = int(m.group(1))
    if not col_table:
        continue
    for c, tno in col_table.items():
        table_desc[tno] = f'Ширээ {tno}'
        rr = ri + 1
        while rr < len(rows):
            nxt = rows[rr]
            if any(re.match(r'ширээ\s*\d+', norm(nxt[cc])) for cc in range(len(nxt))):
                break
            cell = nxt[c] if c < len(nxt) else None
            if cell and str(cell).strip():
                p = match(cell, f'Ширээ {tno}')
                if p:
                    assign_table[p['namekey']] = tno
            rr += 1
            if rr - ri > 12:
                break

# ---------- 6. seed-data.json угсрах ----------
TEAM_COLORS = ['#fbbf24', '#a855f7', '#22d3ee', '#2dd4bf', '#fb923c', '#818cf8',
               '#34d399', '#f472b6', '#60a5fa', '#fcd34d', '#e879f9', '#4ade80']
USER_COLORS = ['#fbbf24', '#a855f7', '#22d3ee', '#34d399', '#fb923c', '#818cf8',
               '#f472b6', '#60a5fa', '#2dd4bf', '#fcd34d']

TRANSLIT = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'ye', 'ё': 'yo', 'ж': 'j', 'з': 'z',
    'и': 'i', 'й': 'i', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'ө': 'u', 'п': 'p',
    'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ү': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch',
    'ш': 'sh', 'щ': 'sh', 'ъ': '', 'ы': 'ii', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya', ' ': '', '-': '-',
}


def translit(s):
    return ''.join(TRANSLIT.get(c, c) for c in s.lower())


COMPANY_LABEL = {'mcst': 'MCST', 'tpg': 'TPG', 'tpi': 'TPI', 'em': 'EM',
                 'vh': 'VH', 'aa': 'AA', 'mcscc': 'MCSCC', 'uss': 'USS'}
# ЗАСВАРЛАСАН домэйнүүд (2026-07 имэйл жагсаалтын дагуу)
COMPANY_DOMAIN = {'mcst': 'mcst.mn', 'tpg': 'techpack.mn', 'tpi': 'powerintel.mn',
                  'em': 'emconsulting.mn', 'vh': 'verticalharvest.mn', 'aa': 'artiors.mn'}

# Багийн ахлагчид — багийн хуваарийн зурган дээр bold-оор тэмдэглэгдсэн хүмүүс
CAPTAINS = {
    1: 'эвсанаа мөнхбаяр',
    2: 'нурбол болатжан',
    3: 'удвал бүлтэн',
    4: 'төгөлдөр төрбат',
    5: 'бэхболд нарантуяа',
    6: 'рэнцэнлхам цэгмид',
    7: 'мөнхтүшиг энхболд',
    8: 'гантогтох ганзориг',
    9: 'бат-оргил эрдэнэбат',
    10: 'хулан өсөхбаяр',
    11: 'цэнд-аюуш батбаяр',
    12: 'энхсайхан нарангэрэл',
}

# MCSCC / USS -> нэвтрэх утасны дугаар (зурган жагсаалтаас; ШАЛГАХ ШААРДЛАГАТАЙ)
PHONE_LOGIN = {
    'эрдэнэдалай': '80800000', 'цэрэнбат': '80053993', 'баттулга': '88856662',
    'энхсүлд': '89887811', 'мөнхзул': '86068196', 'билгүүн': '88036802',
    'даш-өлзий': '99415341', 'ганбат': '88380168', 'мөнхболд': '89115627',
    'мягмардорж': '85111917',
    'мөнгөндалай': '88660523', 'догсмаа': '86808698', 'чулуунхүү': '99827835',
}

teams = [{'id': i, 'name': f'Баг {i}', 'initials': str(i),
          'color': TEAM_COLORS[i - 1], 'gc': 0, 'change': 0} for i in range(1, 13)]

users = []
seen_emails = set()
per_team_count = defaultdict(int)

for p in sorted(people, key=lambda x: (x['teamId'], people.index(x))):
    t = p['teamId']
    per_team_count[t] += 1
    uid = f'u{t}-{per_team_count[t]}'
    full = p['fullname']
    ini = (p['name'][0] + (p['surname'][0] if p['surname'] else p['name'][1:2])).upper()

    if p['company'] in ('mcscc', 'uss'):
        # нэвтрэх = утас
        login = PHONE_LOGIN.get(p['namekey'], '')
        email = login or f"{translit(p['name'])}@{p['company']}.mn"
    else:
        dom = COMPANY_DOMAIN.get(p['company'], f"{p['company']}.mn")
        local = translit(p['name']) + ('.' + translit(p['surname'])[0] if p['surname'] else '')
        local = re.sub(r'[^a-z0-9.\-]', '', local) or f'user{len(users)+1}'
        email, n = f'{local}@{dom}', 2
        while email in seen_emails:
            email, n = f'{local}{n}@{dom}', n + 1
    seen_emails.add(email)

    captain = CAPTAINS.get(t) == p['namekey']
    users.append({
        'id': uid, 'name': full, 'email': email,
        'company': COMPANY_LABEL.get(p['company'], p['company'].upper()),
        'initials': ini, 'color': USER_COLORS[len(users) % len(USER_COLORS)],
        'teamId': t,
        'tentNo': assign_tent.get(p['namekey'], 0),
        'busNo': assign_bus.get(p['namekey'], 0),
        'tableNo': assign_table.get(p['namekey'], 0),
        'captain': captain,
        'drinks': {'cocktail': False, 'aperol': False, 'tequila': False},
    })

NA = 'Хуваарилалт гараагүй'
tents = [{'no': 0, 'zone': '—', 'desc': NA, 'teamId': 0}] + [
    {'no': i, 'zone': 'Кемп', 'desc': tent_desc.get(i) or f'Tent {i}', 'teamId': 0}
    for i in range(1, 26)]
buses = [{'no': 0, 'departTime': '—', 'route': NA, 'gatherPoint': '—'}] + [
    {'no': i, 'departTime': '07:00', 'route': bus_desc.get(i) or f'Bus {i}',
     'gatherPoint': 'Төв оффис'} for i in range(1, 5)]
tables = [{'no': 0, 'location': NA, 'seats': 0, 'teamId': 0}] + [
    {'no': i, 'location': table_desc.get(i, f'Ширээ {i}'), 'seats': 12, 'teamId': 0}
    for i in range(1, 16)]

data = {'teams': teams, 'tents': tents, 'buses': buses, 'tables': tables, 'users': users}
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

# ---------- 7. Тайлан ----------
print(f'\nusers: {len(users)}, teams: {len(teams)}, tents: {len(tents)}, buses: {len(buses)}, tables: {len(tables)}')
print('Багийн гишүүд:', dict(sorted(per_team_count.items())))
print('Майхантай:', sum(1 for u in users if u['tentNo'] > 0),
      '| Автобустай:', sum(1 for u in users if u['busNo'] > 0),
      '| Ширээтэй:', sum(1 for u in users if u['tableNo'] > 0))

# reconcile: All-д байгаа ч Баг-т алга (dutuu user)
bag_keys = {p['namekey'] for p in people}
all_keys = {a['namekey'] for a in all_people}
missing_in_bag = [a for a in all_people if a['namekey'] not in bag_keys]
missing_in_all = [p for p in people if p['namekey'] not in all_keys]
print('\n[dutuu] All-д байгаа ч БАГ-т алга (баггүй хүмүүс):')
for a in missing_in_bag:
    print(f"  - {a['raw']} ({a['company']}, {a['gender']})")
print('[dutuu] Баг-т байгаа ч All-д алга:')
for p in missing_in_all:
    print(f"  - {p['fullname']} ({p['company']}, team {p['teamId']})")

no_tent = [u['name'] for u in users if u['tentNo'] == 0]
no_bus = [u['name'] for u in users if u['busNo'] == 0]
no_table = [u['name'] for u in users if u['tableNo'] == 0]
print(f'\nМайхангүй ({len(no_tent)}):', ', '.join(no_tent))
print(f'Автобусгүй ({len(no_bus)}):', ', '.join(no_bus))
print(f'Ширээгүй ({len(no_table)}):', ', '.join(no_table))
if unmatched:
    print('\nТааруулж чадаагүй нүднүүд:')
    for ctx, c in unmatched:
        print(f'  [{ctx}] {c!r}')
