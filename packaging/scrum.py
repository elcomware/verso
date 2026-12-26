"""Refresh or verify sprint totals, backlog statuses and existing formula caches."""
from collections import Counter
from pathlib import Path
import json
import sys
import zipfile
from xml.etree import ElementTree as ET

docs = Path(__file__).resolve().parents[1] / 'docs'
book = docs / 'Elcomware-Social-Studio-Backlog.xlsx'
plan = docs / 'backlog.json'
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
        put('B5',data['edition']+'  /  Linux testing. See docs/backlog.json for story evidence and remaining work. Release decisions stay on separate sheets.')
        keys = [value(f'B{n}') for n in range(8,143)]
        assert set(keys) == set(index)
        for n, key in enumerate(keys,8):
            for col, field in zip('CDEFGHIJK','sprint title status owner priority points acceptance dependencies epic'.split()):
                put(f'{col}{n}', index[key][field])
    if name in ('sheet4','sheet5','sheet6'):
        put('B2',value('B2').split(' for 1.0.0-')[0]+' for '+data['edition'])
    return ET.tostring(tree,encoding='utf-8',xml_declaration=True)


tmp = book.with_suffix('.tmp')
with zipfile.ZipFile(book) as source:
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

