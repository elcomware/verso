"""Refresh the Scrum reports and workbook, use --wizard for the wizard track, or verify with --check."""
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
wizard_report = docs / 'wizard-sprint.md'
data = json.loads(plan.read_text())
stories = data['stories']
index = {s['id']: s for s in stories}
states = ['Backlog', 'Active', 'Review', 'Blocked', 'Done']
check = '--check' in sys.argv
wizard_only = '--wizard' in sys.argv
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
if check or wizard_only:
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
if check or wizard_only:
    assert pro['summary'] == summary, 'Outdated Pro sprint summary'
pro['summary'] = summary
print('Pro sprint', summary)


def row(items):
    return '| ' + ' | '.join(v.replace('|', r'\|').replace('\n', ' ') for v in items) + ' |'


def sprint_report():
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


# Keep the original audit and workbook baselines comparable across releases.
# Earlier prerequisites make dependency cycles impossible.
wizard = data['wizardSprint']
phases = wizard['phases']
assert len(phases) == 11 and len({p['title'] for p in phases}) == len(phases)
assert [mode['id'] for mode in wizard['modes']] == ['offline', 'local', 'connected']
for mode in wizard['modes']:
    assert all(mode[k].strip() for k in ('label', 'availability', 'behaviour')), mode['id']
seen = set()
activity = Counter()
for phase in phases:
    assert phase['title'].strip() and phase['stories']
    for item in phase['stories']:
        key = item['id']
        assert key == f'CW-{len(seen) + 1:02}', key
        assert item['title'].strip() and item['acceptance'].strip(), key
        needs = item['dependsOn']
        assert len(needs) == len(set(needs)) and set(needs) <= seen, key
        assert item['status'] in states, key
        if item['status'] in ('Done', 'Review', 'Blocked'):
            assert item.get('evidence', '').strip(), key + ' needs evidence or a blocker'
        if item['status'] == 'Done':
            assert item.get('verification', '').strip(), key + ' needs verification'
        seen.add(key)
        activity[item['status']] += 1
assert len(seen) == 45, 'Expected CW-01 through CW-45'
wizard_total = dict(stories=len(seen), byStatus={state: activity[state] for state in states})
if check:
    assert wizard['summary'] == wizard_total, 'Outdated wizard sprint summary'
wizard['summary'] = wizard_total
print('Content Wizard', wizard_total)


def wizard_markdown():
    lines = [
        f"# Verso Agent and Content Wizard · {wizard['date']}", '', wizard['goal'], '',
        'The first release covers No AI. Local AI and Connected AI are optional follow-up work. '
        'The wizard has its own story count alongside the [baseline audit](scrum-audit.md) '
        'and [Pro sprint](pro-sprint.md). R5 remains the [comparison build](verso-r5-verification.md).', '',
        row(['Stories', *states]), row(['---'] * (len(states) + 1)),
        row([str(len(seen)), *(str(activity[state]) for state in states)]), '',
        '## Intended operating modes', '',
        row(['Mode', 'Availability', 'Author controls']), row(['---'] * 3),
        *(row([m['label'], m['availability'], m['behaviour']]) for m in wizard['modes']), '',
        '## Delivery plan', '',
        'Dependencies identify the inputs to each story. Related work can proceed in parallel. '
        'Use simulated accounts and disposable projects for tests. A completed story does not authorise a live post, charge or distribution.', '',
    ]
    for number, phase in enumerate(phases, 1):
        lines.extend([f"### {number}. {phase['title']}", '',
                      row(['Story', 'Deliverable', 'State', 'Depends on', 'Acceptance criteria']), row(['---'] * 5)])
        for item in phase['stories']:
            lines.append(row([item['id'], item['title'], item['status'],
                              ', '.join(item['dependsOn']) or '—', item['acceptance']]))
        lines.append('')
        for item in phase['stories']:
            if item.get('evidence'):
                lines.extend([f"**{item['id']}** {item['evidence']} " + item.get('verification', ''), ''])
    lines.extend([
        '## Repeating the checks', '',
        'From the repository root, run `node --test frontend/tests/wizard-*.test.mjs` for the current suites. '
        'After building the editor and local server, run `bash packaging/acceptance.sh wizard wizard-documents wizard-fit wizard-lifecycle spelling spelling-rich grammar-context` '
        'with a disposable workspace. The browser checks cover visual formats, long documents, responsive layouts, draft recovery, both dictionaries and rich text corrections.', '',
        '## Updating the board', '',
        'Edit `wizardSprint` in [backlog.json](backlog.json). Record `evidence` for Review, Blocked and Done. '
        'For Done, add the repeatable check in `verification`. Run `python3 packaging/scrum.py --wizard` '
        'to refresh this report and its counts. Run `python3 packaging/scrum.py --check` to verify all tracks.', ''
    ])
    return '\n'.join(line.rstrip() for line in lines)


if check:
    assert wizard_report.read_text() == wizard_markdown(), 'Outdated wizard-sprint.md'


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
if not check and not wizard_only:
    with zipfile.ZipFile(tmp,'w') as output:
        for entry,raw in files:
            output.writestr(entry,raw)
    tmp.replace(book)
    report.write_text(sprint_report())
if not check:
    plan.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
    wizard_report.write_text(wizard_markdown())

