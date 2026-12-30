"""Compare the owner-supplied screen map and interaction contract. No fixture content is packaged."""
from pathlib import Path
import json
import re

root = Path(__file__).resolve().parents[1]
design = root / '.local/design'
frames = design / 'review-03/Reference/frames'
contract = (design / 'Verso-UI-03-Interaction-Contract.md').read_text()
rows = re.findall(r'^\| (\d\d\.\d\d) · `([\w-]+)`', contract, re.M)
screens = json.loads((design / 'review-03/screens.json').read_text())
assert len(rows) == len(set(rows)) == len(screens) == 228
assert set(rows) == {(s['ref'], s['id']) for s in screens}
for _, name in rows:
    for theme in ('light', 'dark'):
        assert (frames / f'{name}-{theme}.html').is_file(), (name, theme)

record = root / 'docs/agent/checkpoints/review-03.tsv'
header = 'ref\tstate\tstatus\tfeature\tscenario\tevidence or remaining checks'
if not record.exists():
    owners = ['accounts', 'workspace', 'workspace', 'canvas', 'articles', 'video',
              'planner', 'media', 'workspace', 'workspace', 'workspace', 'workspace']
    lines = [header]
    for ref, name in rows:
        feature = owners[int(ref[:2]) - 1]
        if name.startswith(('login', 'profile')):
            feature = 'accounts'
        lines.append(f'{ref}\t{name}\tblocked\t{feature}\t-\treal transition and both themes not yet verified')
    record.write_text('\n'.join(lines) + '\n')
lines = record.read_text().splitlines()
assert lines[0] == header and len(lines) == len(rows) + 1
for line, expected in zip(lines[1:], rows):
    ref, name, status, feature, scenario, evidence = line.split('\t')
    assert (ref, name) == expected and status in {'existing', 'implemented', 'verified', 'blocked'}, line
    assert (root / 'frontend/src/features' / feature).exists() and evidence, line
    if scenario != '-':
        assert (root / f'frontend/tests/e2e/{scenario}.e2e.mjs').exists(), line
    if status == 'verified':
        assert scenario != '-' and all((design / 'evidence' / evidence.replace('{theme}', t)).is_file()
                                       for t in ('light', 'dark')), line
print('228 contract IDs, 456 reference files. Reported dispositions (not a test run):')
for status in ('existing', 'implemented', 'verified', 'blocked'):
    print(status, sum(line.split('\t')[2] == status for line in lines[1:]))
