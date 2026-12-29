#!/usr/bin/env python3
import hashlib, json, os, re, subprocess, sys, zipfile
from pathlib import Path
if not __debug__:
    raise SystemExit("Owner package checks require Python assertions.")
base = Path(__file__).resolve().parent
work = Path(sys.argv[1]).resolve(strict=True)
src = work / "build"
dist = src / "frontend/dist"
version = json.loads((src / "frontend/package.json").read_text())["version"]
assert version == "1.0.0-alpha.12"
revision = sys.argv[2] if len(sys.argv) > 2 else ''
assert revision in ('', '-R2', '-R3', '-R4', '-R5', '-R6', '-R7', '-SS6', '-Maths')
maths = revision == '-Maths'
ss6 = revision in ('-SS6', '-Maths')
# The six approved trees predate planAccess. Never accept a downgraded
# manifest if the source contains the plan-aware build or the new layout.
modules = json.loads((src / "features.json").read_text())
expected = set("video articles ai packs plans google drive planner teams".split())
plan_aware = (
    'planAccess' in modules or 'agent' in modules
    or (src/'frontend/src/features/plans/buildAccess.ts').is_file()
    or (src/'frontend/tooling/assetReview.mjs').is_file()
)
if plan_aware:
    assert isinstance(modules.pop("planAccess", None), dict)
    expected.add("agent")
assert set(modules) == expected
assert all(value is True for value in modules.values())
early = not plan_aware and revision in ('', '-R2', '-R3', '-R4')
product, desktop = ('Sivora', 'social-studio') if early else ('Verso', 'verso')
server = desktop + '-server'
launcher = work/'r4-tools' if early else base
outfile = work / f"{product}-{version}-Linux-x64{revision}.zip"
if ss6:
    assert plan_aware
    launcher = base/('maths' if maths else 'ss6')
    outfile = work/('Verso-Maths-Linux-x64.zip' if maths else 'Verso-SS6-Linux-x64.zip')
assert not outfile.exists() and not (work / "extracted").exists()
assert json.loads((dist / 'features.json').read_text()) == {'disabled':[]}
def command(*args):
    return subprocess.check_output(args, cwd=src, text=True, env={**os.environ,"CGO_ENABLED":"0"}).strip()
selection = Path('packaging/build/release.mjs')
if not (src / selection).is_file():
    selection = Path('packaging') / 'release.mjs'
assert not command('node', str(selection))
def digest(data):
    return hashlib.sha256(data).hexdigest()
def marker(file):
    sha = (work / file).read_text().strip()
    assert re.fullmatch('[a-f0-9]{40}', sha)
    return sha
def values(value):
    if isinstance(value,list):
        for item in value: yield from values(item)
    elif isinstance(value,dict):
        for item in value.values(): yield from values(item)
    elif isinstance(value,str) and len(value)>=35:
        yield value.encode()
account_paths = ('internal/accounts', 'internal/adapters/accounts')
forbidden = []
for path in account_paths:
    catalogue = src/path/'organisation.json'
    if catalogue.is_file():
        markers = list(values(json.loads(catalogue.read_text())['items']))
        assert len(markers) >= 6, catalogue
        forbidden.extend(markers)
assert forbidden, "Missing organisation catalogue for private-content verification"
files = {k:(launcher/k).read_bytes() for k in ('start-test','START-HERE.txt')}
day = 28 if revision in ('-R6', '-R7') else 27
if ss6:
    day = 29
    assert (b'$HOME/Verso-Maths-test' if maths else b'$HOME/Verso-SS6-test') in files['start-test']
    assert b'alpha12-test' not in files['start-test']
    assert (b'Verso-One-Wheel-Six-Questions.ewstudio' if maths else b'Verso-SS6-Character-Studio.ewstudio') in files['START-HERE.txt']
if revision in ('-R6', '-R7'):
    files['START-HERE.txt'] = (base/f'START{revision}.txt').read_bytes()
if ss6 or revision in ('-R6', '-R7'):
    assert all((dist/'spelling'/f).is_file() for f in ['en.bin','fr.bin','notices.txt','sources.zip'])
executables = ['start-test']
gosources = {}
for name, tags in [(desktop,'production,purego'), (server,'server,production')]:
    binary = src / 'bin' / name
    assert 'ELF 64-bit LSB executable, x86-64' in command('file',binary)
    if name==server: assert 'statically linked' in command('file',binary)
    else: assert set(re.findall(r'NEEDED.*?\[(.*?)\]',command('readelf','-d',binary))) == {'libdl.so.2','libpthread.so.0','libc.so.6'}
    meta = command('go','version','-m',binary)
    assert all(x in meta for x in ['-tags='+tags, 'CGO_ENABLED=0','GOOS=linux','GOARCH=amd64','-trimpath=true'])
    deps = command('go','list','-buildvcs=false','-tags',tags,'-deps','-f','{{.ImportPath}} {{if .Module}}{{.Module.Path}} {{.Module.Version}} {{.Module.Dir}}{{end}}','.')
    assert all('/'+path not in deps for path in account_paths)
    for entry in deps.splitlines():
        parts = entry.split()
        if len(parts)==4:
            gosources[parts[1]+' '+parts[2]]=Path(parts[3])
    files[name] = binary.read_bytes()
    executables.append(name)
    embedded = [f for f in dist.rglob('*') if f.is_file()]
    for asset in embedded:
        assert asset.read_bytes() in files[name], asset
    print(name, digest(files[name]), 'verified',len(embedded),'embedded files')
gosources[command('go','version')] = Path(command('go','env','GOROOT'))
notices = []
for label, root in sorted(gosources.items()):
    licenses = sorted(f for f in root.iterdir() if f.is_file() and 'LICENSE' in f.name)
    assert licenses, root
    for f in licenses:
        notices.append(f'{label}   {f.name}\n\n' + f.read_text().strip())
for module in 'lucide-react fflate react react-dom mp4-muxer pdf-lib @pdf-lib/upng @pdf-lib/standard-fonts pako scheduler tslib'.split():
    root = src / 'frontend/node_modules' / module
    package = json.loads((root / 'package.json').read_text())
    licenses = sorted(root.glob('LICENSE*'))
    assert licenses, root
    for f in licenses:
        notices.append(f"{module} {package['version']}   {f.name}\n\n" + f.read_text().strip())
files['licenses/software.txt'] = ('\n\n----------------------------------------\n\n'.join(notices)+'\n').encode()
for f in [*sorted((dist / 'fonts').glob('*.txt')), dist / 'provider-notices.txt']:
    files['licenses/'+f.name] = f.read_bytes()
if (dist / 'spelling').is_dir():
    for name in ('notices.txt', 'sources.zip'):
        files['licenses/dictionary-' + name] = (dist / 'spelling' / name).read_bytes()
guides = src/'docs' if early or ss6 or revision == '-R7' else work/'guides'
prefix = 'verso' if ss6 or revision == '-R7' else 'studio'
if ss6:
    animation = 'verso-animation-engine.md'
    files[animation] = (guides/animation).read_bytes()
for name in [f'{prefix}-quickstart.md',f'{prefix}-quickstart-fr.md']:
    guide = (guides/name).read_text()
    if ss6:
        guide = re.sub(r'\[([^\]]+)\]\((?:cms-delivery|export-watermarks|ai-providers)\.md\)', r'\1', guide)
    else:
        guide = re.sub(r' See \[[^]]+\]\((?:cms-delivery|export-watermarks)\.md\)\.', '', guide)
        guide = re.sub(r'\[([^]]+)\]\(ai-providers\.md\)', r'\1', guide)
    note = ('Utilisez le profil local pour ce test privé. Ignorez les étapes qui demandent un compte ou un service externe.' if '-fr.' in name
        else 'Use a local profile for this private test. Skip exercises that require accounts or external services.')
    files[name] = ('> '+note+'\n\n'+guide).encode()
    if not ss6:
        assert all(link.startswith((prefix+'-quickstart','https:','#')) for link in re.findall(r'\]\(([^)]+)\)',guide))
if ss6:
    assert not any(name.lower().endswith('.ewstudio') for name in files)
    for name in ('verso-quickstart.md','verso-quickstart-fr.md', animation):
        for link in re.findall(r'\]\(([^)]+)\)',files[name].decode()):
            assert link in files or link.startswith(('https:', '#')), (name,link)
edition = "Maths" if maths else "SS6"
label = f"{product} {edition}   {version}" if ss6 else f"{product} {version}{revision}"
files['BUILD.txt'] = f"""{label}   Linux x86-64
Unsigned private owner test • {day} December 2026
Source revision    {marker('commit.sha')}
Source tree        {marker('tree.sha')}
Toolchain          {command('go','version')} | Node {command('node','-v')}
Features           {', '.join(modules)}
Offline desktop    {desktop}
Loopback editor    {server}
Start either edition with start-test. See START-HERE.txt.
""".encode()
for name, data in files.items():
    assert all(line not in data for line in forbidden), name
    assert all(pattern not in data for pattern in [b'elcomware_brand_assets',b'/workspace/scratch/',b'WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1']), name
files['SHA256SUMS'] = ''.join(f'{digest(buf)}  {key}\n' for key,buf in sorted(files.items())).encode()
with zipfile.ZipFile(outfile, 'x', compression=zipfile.ZIP_DEFLATED) as out:
    for name, data in sorted(files.items()):
        info = zipfile.ZipInfo(product+'/'+name, date_time=(2026,12,day,0,0,0))
        info.external_attr = (0o100755 if name in executables else 0o100644)<<16
        info.create_system = 3
        out.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=7)
with zipfile.ZipFile(outfile) as zin:
    assert zin.testzip() is None and len(zin.namelist()) == len(files)
subprocess.run(['unzip','-q',outfile,'-d', work/'extracted'],check=True)
rundir = work/'extracted'/product
subprocess.run(['sha256sum','--check','--quiet','SHA256SUMS'],cwd=rundir,check=True)
for name,data in files.items():
    assert (rundir/name).read_bytes()==data
    assert os.access(rundir/name,os.X_OK) == (name in executables)
print(outfile, len(files),'files',outfile.stat().st_size,'bytes',digest(outfile.read_bytes()))
