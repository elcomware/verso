"""Compare the owner-supplied screen map and interaction contract. No fixture content is packaged."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import json
import re
import struct

parser = ArgumentParser(description=__doc__)
parser.add_argument('--complete', action='store_true', help='Require all 228 rows to be verified')
parser.add_argument('--evidence', type=Path, help='Capture directory containing tests/ (defaults to .local/design/evidence)')
options = parser.parse_args()
if not __debug__:
    parser.error('Run without Python optimization so validation checks are active.')
root = Path(__file__).resolve().parents[1]
design = root / '.local/design'
frames = design / 'review-03/Reference/frames'
contract = (design / 'Verso-UI-03-Interaction-Contract.md').read_text()
rows = re.findall(r'^\| (\d\d\.\d\d) · `([\w-]+)`', contract, re.M)
screens = json.loads((design / 'review-03/screens.json').read_text())
assert len(rows) == len(set(rows)) == len(screens) == 228
by_state = {(s['ref'], s['id']): s for s in screens}
assert set(rows) == set(by_state)
for _, name in rows:
    for theme in ('light', 'dark'):
        assert (frames / f'{name}-{theme}.html').is_file(), (name, theme)

record = root / 'docs/agent/checkpoints/review-03.tsv'
header = 'ref\tstate\tstatus\tfeature\tscenario\tevidence or remaining checks'
if not record.exists() and not options.complete:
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
captures = {}
for line, expected in zip(lines[1:], rows):
    screen = by_state[expected]
    ref, name, status, feature, scenario, evidence = line.split('\t')
    assert (ref, name) == expected and status in {'existing', 'implemented', 'verified', 'blocked'}, line
    assert (root / 'frontend/src/features' / feature).exists() and evidence, line
    if scenario != '-':
        assert (root / f'frontend/tests/e2e/{scenario}.e2e.mjs').exists(), line
    if status == 'verified':
        assert scenario != '-' and evidence == f'tests/{scenario}/{name}-{{theme}}.png', line
        for theme in ('light', 'dark'):
            path = (options.evidence or design / 'evidence') / evidence.format(theme=theme)
            data = path.read_bytes()
            assert data.startswith(bytes.fromhex('89504e470d0a1a0a')) and data.endswith(
                bytes.fromhex('0000000049454e44ae426082')), f'Incomplete PNG: {path}'
            assert data[12:16] == b'IHDR', f'Missing PNG header: {path}'
            pixels = struct.unpack('>II', data[16:24])
            target = tuple(screen[axis] * screen['scale'] for axis in ('w', 'h'))
            assert pixels == target, f'{path}: expected {target}, found {pixels}'
            key = sha256(data).digest()
            assert key not in captures, f'Duplicate capture: {path} and {captures[key]}'
            captures[key] = path
print(f'{len(captures)} distinct screen captures at reference resolution. This check does not evaluate visual fidelity.')
print('228 contract IDs, 456 reference files. Reported dispositions (not a test run):')
for status in ('existing', 'implemented', 'verified', 'blocked'):
    print(status, sum(line.split('\t')[2] == status for line in lines[1:]))
if options.complete and len(captures) != 2 * len(rows):
    raise SystemExit('Review 03 is incomplete. Check the unverified rows above.')
