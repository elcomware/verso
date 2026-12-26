"""Sync the backlog workbook and Pro sprint report from backlog.json, or verify with --check."""
from collections import Counter
from pathlib import Path
import json
import sys
import zipfile
from xml.etree import ElementTree as ET

docs = Path(__file__).resolve().parents[1] / 'docs'
book = docs / 'Elcomware-Social-Studio-Backlog.xlsx'
plan = docs / 'backlog.json'
report = docs / 'pro-sprint.md'
data = json.loads(plan.read_text())
stories = data['stories']
index = {s['id']: s for s in stories}
states = ['Backlog', 'Active', 'Review', 'Blocked', 'Done']
check = '--check' in sys.argv
ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
ET.register_namespace('x', ns)
ET.register_namespace('r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')


def stats(group):
    c = Counter(s['status'] for s in group)
    return dict(stories=len(group), points=sum(s['points'] for s in group),
                byStatus={state:c[state] for state in states},
                donePoints=sum(s['points'] for s in group if s['status'] == 'Done'))


assert len(index) == len(stories) == 135
total = dict(sprints=len(data['sprints']), **stats(stories))
assert total['points'] == 575
for s in stories:
    assert s['status'] in states and s['acceptance'].strip()
    if s['status'] == 'Done':
        assert s.get('verification') and s.get('evidence'), s['id']
if check:
    assert data['audit']['current'] == total
data['audit']['current'] = total
print(total)


# The follow-up sprint has independent review evidence and no point estimates.
# Do not fold it into the 135-story audit or its historic Linux test record.
pro = data['proSprint']
ux = pro['stories']
create = pro['createNew']
fields = ['id', 'title', 'status', 'acceptance', 'evidence']
assert [s['id'] for s in ux] == [f'UX-{n:02}' for n in range(1, 12)]
for story in ux:
    assert story['status'] in states and all(story[k].strip() for k in fields), story['id']
    if story['status'] == 'Done':
        assert story.get('verification', '').strip(), story['id']
for items, size in [(pro['referenceScreens'], 7), (pro['supplementalMockups'], 20),
                    (create['starters'], 10), (create['additional'], 2), (create['categories'], 8)]:
    assert len(items) == len(set(items)) == size and all(i.strip() for i in items)
counts = Counter(s['status'] for s in ux)
summary = dict(stories=len(ux), byStatus={state: counts[state] for state in states})
if check:
    assert pro['summary'] == summary, 'Outdated Pro sprint summary'
pro['summary'] = summary
print('Pro sprint', summary)


def sprint_report():
    def row(items):
        return '| ' + ' | '.join(v.replace('|', r'\|').replace('\n', ' ') for v in items) + ' |'

    lines = [
        f"# Public edition sprint · {pro['date']}", '', pro['goal'], '',
        'These checks extend the [135-story baseline](scrum-audit.md). '
        'Product review and engineering checks are separate. Test Android, Linux x64 and web privately.', '',
        row(['Story', 'Deliverable', 'State', 'Acceptance criteria', 'Evidence and remaining checks']),
        row(['---'] * len(fields)),
        *(row([s[k] for k in fields]) for s in ux), '',
        '## Private Android, Linux and web follow-up', '',
        data['deviceSprint']['baseline'], '',
        row(['Ref','Task','Baseline stories','State','Acceptance or evidence']),
        row(['---'] * 5),
        *(row([s[k] for k in ['id','title','stories','status','check']]) for s in data['deviceSprint']['work']), '',
        '## Create New', '',
        row(['Group', 'Options']), row(['---', '---']),
        row(['10 starters', ', '.join(create['starters'])]),
        row(['Additional formats', ', '.join(create['additional'])]),
        row(['8 categories', ', '.join(create['categories'])]), '',
        '## Design references', '',
        'The original artwork uses two generated photo sheets made for this project. '
        'The other local photographs are from the existing gallery. Font licence files are distributed with '
        'the local fonts. No user branding belongs on a new blank document.', '',
        'See the [design study](design-input.md) and [image provider tests](online-media.md). '
        'Update `proSprint` in [backlog.json](backlog.json), '
        'run `python3 packaging/scrum.py` to refresh this report and the workbook, '
        'then run `python3 packaging/scrum.py --check`.', ''
    ]
    return '\n'.join(lines)


if check:
    assert report.read_text() == sprint_report(), 'Outdated pro-sprint.md'


def sync(name, raw):
    tree = ET.fromstring(raw)
    cells = {c.get('r'):c for c in tree.iter(f'{{{ns}}}c')}

    def value(ref):
        return cells[ref].findtext(f'{{{ns}}}v')

    def put(ref, expected):
        if check:
            actual = value(ref)
            if isinstance(expected, str):
                assert actual == expected, (name, ref, actual, expected)
            else:
                assert abs(float(actual)-expected) < 1e-8, ref
        else:
            cells[ref].find(f'{{{ns}}}v').text = str(expected)

    if name == 'sheet1':
        put('B5','Two weeks per sprint. Active means work underway. Done requires verified acceptance criteria. Review sprint and release decisions separately.')
        for n in range(8, 36):
            key = value(f'B{n}')
            group = stories if key == 'Total' else [s for s in stories if s['sprint'] == key]
            t = stats(group)
            row = [len(group),t['points'],*t['byStatus'].values(),t['byStatus']['Done']/len(group),t['donePoints']]
            for col, v in zip('EFGHIJKLM', row):
                put(f'{col}{n}', v)
    if name == 'sheet2':
        put('B5',data['edition']+'  /  Android, Linux and web testing. See docs/backlog.json for story evidence and remaining work. Release decisions stay on separate sheets.')
        keys = [value(f'B{n}') for n in range(8,143)]
        assert set(keys) == set(index)
        for n, key in enumerate(keys,8):
            for col, field in zip('CDEFGHIJK','sprint title status owner priority points acceptance dependencies epic'.split()):
                put(f'{col}{n}', index[key][field])
    if name in ('sheet4','sheet5','sheet6'):
        put('B2',value('B2').split(' for 1.0.0-')[0]+' for '+data['edition'])
    if name == 'sheet7':
        put('B3', f"Pro sprint   /   {pro['date']}   /   Linux x64 and web")
        put('B5', pro['goal'] + '   See docs/pro-sprint.md.')
        for n, story in enumerate(ux, 8):
            for col, field in zip('BCDEF', fields):
                put(f'{col}{n}', story[field])
        for col, state in zip('BCDEF', states):
            put(f'{col}20', state)
            ref = f'{col}21'
            formula = cells[ref].findtext(f'{{{ns}}}f')
            assert formula == f'COUNTIF($D$8:$D$18,{col}20)', (name, ref, formula)
            put(ref, counts[state])
        for n, key in enumerate(('starters', 'additional', 'categories'), 24):
            put(f'C{n}', ' · '.join(create[key]))
    return ET.tostring(tree,encoding='utf-8',xml_declaration=True)


tmp = book.with_suffix('.tmp')
with zipfile.ZipFile(book) as source:
    workbook = ET.fromstring(source.read('xl/workbook.xml'))
    assert workbook.find(f".//{{{ns}}}sheet[@name='Pro sprint'][@sheetId='7']") is not None
    assert 'xl/worksheets/sheet7.xml' in source.namelist()
    files = [(i,source.read(i)) for i in source.infolist()]
for n,(entry,raw) in enumerate(files):
    if entry.filename.startswith('xl/worksheets/sheet') and entry.filename.endswith('.xml'):
        files[n] = (entry,sync(Path(entry.filename).stem,raw))
if not check:
    with zipfile.ZipFile(tmp,'w') as output:
        for entry,raw in files:
            output.writestr(entry,raw)
    tmp.replace(book)
    plan.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
    report.write_text(sprint_report())

