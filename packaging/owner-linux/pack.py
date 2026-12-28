#!/usr/bin/env python3
import hashlib, json, os, re, subprocess, sys, zipfile
from pathlib import Path
base = Path(__file__).resolve().parent
work = Path(sys.argv[1]).resolve(strict=True)
src = work / "build"
dist = src / "frontend/dist"
version = json.loads((src / "frontend/package.json").read_text())["version"]
assert version == "1.0.0-alpha.12"
revision = sys.argv[2] if len(sys.argv) > 2 else ''
assert revision in ('', '-R2', '-R3', '-R4', '-R5', '-R6')
outfile = work / f"Verso-{version}-Linux-x64{revision}.zip"
assert not outfile.exists() and not (work / "extracted").exists()
modules = json.loads((src / "features.json").read_text())
assert isinstance(modules.pop("planAccess"), dict)
assert set(modules) == set("video articles ai packs plans google drive planner teams agent".split())
assert all(value is True for value in modules.values())
assert json.loads((dist / 'features.json').read_text()) == {'disabled':[]}
def command(*args):
    return subprocess.check_output(args, cwd=src, text=True, env={**os.environ,"CGO_ENABLED":"0"}).strip()
assert not command('node', 'packaging/release.mjs')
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
forbidden = list(values(json.loads((src / 'internal/accounts/organisation.json').read_text())['items']))
assert len(forbidden)>=6
files = {k:(base/k).read_bytes() for k in ('start-test','START-HERE.txt')}
day = 28 if revision == '-R6' else 27
if revision == '-R6':
    files['START-HERE.txt'] = (base/'START-R6.txt').read_bytes()
    assert all((dist/'spelling'/f).is_file() for f in ['en.bin','fr.bin','notices.txt','sources.zip'])
executables = ['start-test']
gosources = {}
for name, tags in [('verso','production,purego'), ('verso-server','server,production')]:
    binary = src / 'bin' / name
    assert 'ELF 64-bit LSB executable, x86-64' in command('file',binary)
    if name=='verso-server': assert 'statically linked' in command('file',binary)
    else: assert set(re.findall(r'NEEDED.*?\[(.*?)\]',command('readelf','-d',binary))) == {'libdl.so.2','libpthread.so.0','libc.so.6'}
    meta = command('go','version','-m',binary)
    assert all(x in meta for x in ['-tags='+tags, 'CGO_ENABLED=0','GOOS=linux','GOARCH=amd64','-trimpath=true'])
    deps = command('go','list','-buildvcs=false','-tags',tags,'-deps','-f','{{.ImportPath}} {{if .Module}}{{.Module.Path}} {{.Module.Version}} {{.Module.Dir}}{{end}}','.')
    assert '/internal/accounts' not in deps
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
for name in ['studio-quickstart.md','studio-quickstart-fr.md']:
    guide = (base.parents[1]/'docs'/name).read_text()
    guide = re.sub(r' See \[[^]]+\]\((?:cms-delivery|export-watermarks)\.md\)\.', '', guide)
    guide = re.sub(r'\[([^]]+)\]\(ai-providers\.md\)', r'\1', guide)
    note = ('Utilisez le profil local pour ce test privé. Ignorez les étapes qui demandent un compte ou un service externe.' if '-fr.' in name
        else 'Use a local profile for this private test. Skip exercises that require accounts or external services.')
    files[name] = ('> '+note+'\n\n'+guide).encode()
    assert all(link.startswith(('studio-quickstart','https:','#')) for link in re.findall(r'\]\(([^)]+)\)',guide))
files['BUILD.txt'] = f"""Verso {version}{revision}   Linux x86-64
Unsigned private owner test • {day} December 2026
Source revision    {marker('commit.sha')}
Source tree        {marker('tree.sha')}
Toolchain          {command('go','version')} | Node {command('node','-v')}
Features           {', '.join(modules)}
Offline desktop    verso
Loopback editor    verso-server
Start either edition with start-test. See START-HERE.txt.
""".encode()
for name, data in files.items():
    assert all(line not in data for line in forbidden), name
    assert all(pattern not in data for pattern in [b'elcomware_brand_assets',b'/workspace/scratch/',b'WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1']), name
files['SHA256SUMS'] = ''.join(f'{digest(buf)}  {key}\n' for key,buf in sorted(files.items())).encode()
with zipfile.ZipFile(outfile, 'x', compression=zipfile.ZIP_DEFLATED) as out:
    for name, data in sorted(files.items()):
        info = zipfile.ZipInfo('Verso/'+name, date_time=(2026,12,day,0,0,0))
        info.external_attr = (0o100755 if name in executables else 0o100644)<<16
        info.create_system = 3
        out.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=7)
with zipfile.ZipFile(outfile) as zin:
    assert zin.testzip() is None and len(zin.namelist()) == len(files)
subprocess.run(['unzip','-q',outfile,'-d', work/'extracted'],check=True)
rundir = work/'extracted/Verso'
subprocess.run(['sha256sum','--check','--quiet','SHA256SUMS'],cwd=rundir,check=True)
for name,data in files.items():
    assert (rundir/name).read_bytes()==data
    assert os.access(rundir/name,os.X_OK) == (name in executables)
print(outfile, len(files),'files',outfile.stat().st_size,'bytes',digest(outfile.read_bytes()))
