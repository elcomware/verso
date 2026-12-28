#!/usr/bin/env python3
"""Check local Markdown links and section anchors without requesting external URLs."""
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
LINK = re.compile(r'\]\(([^)\s]+)(?:\s+"[^"]*")?\)')
HEADING = re.compile(r'^#{1,6}\s+(.+?)\s*$', re.M)


def anchors(text):
    result = set()
    for title in HEADING.findall(text):
        slug = re.sub(r'[^\w -]', '', title.lower()).replace(' ', '-')
        name, suffix = slug, 0
        while name in result:
            suffix += 1
            name = f'{slug}-{suffix}'
        result.add(name)
    return result


def main():
    files = [ROOT / 'README.md', ROOT / 'packaging/README.md', *sorted((ROOT / 'docs').rglob('*.md'))]
    contents = {path: path.read_text(encoding='utf8') for path in files}
    sections = {path: anchors(text) for path, text in contents.items()}
    errors, checked = [], 0
    for path, text in contents.items():
        fenced = False
        for number, line in enumerate(text.splitlines(), 1):
            if line.lstrip().startswith(('```', '~~~')):
                fenced = not fenced
                continue
            if fenced:
                continue
            for link in LINK.findall(line):
                url = urlsplit(link)
                if url.netloc or url.scheme:
                    continue
                checked += 1
                dest = (path.parent / unquote(url.path)).resolve() if url.path else path
                if not dest.is_relative_to(ROOT) or not dest.exists():
                    issue = 'missing local target'
                elif url.fragment and dest in sections and unquote(url.fragment) not in sections[dest]:
                    issue = 'missing section'
                else:
                    continue
                errors.append(f'{path.relative_to(ROOT)}:{number}: {issue} {link}')
    if errors:
        print(*errors, sep='\n', file=sys.stderr)
        return 1
    print(f'Checked {checked} local links across {len(files)} documents.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
