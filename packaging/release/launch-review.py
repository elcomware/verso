"""Generate or verify the private EW-075 / EW-090 register. No network or credentials."""
import argparse
from datetime import date, datetime, timezone
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
REPORT = ROOT / 'docs' / 'launch-review.md'
REVIEWED = date(2026, 12, 27)
# Keep the existing access checklist's monthly cadence. Regeneration must never
# silently move the deadline or suggest that a human reviewed provider rules.
NEXT = date(2027, 1, 26)

# Each item describes *missing* evidence, never a granted permission.
# Destination -> required identity and grant, cost to check, expected proof, fallback.
CHANNELS = {
    'mastodon': ('Mastodon', 'Instance, profile ID, account read and media/status writes',
                 'Instance fees and quota', 'Status ID and author', 'Check the instance and draft the image with alt text'),
    'bluesky': ('Bluesky', 'Handle, DID and revocable upload and record creation rights',
                'Hosted quota and fees', 'Record URI with the right DID', 'Preview image and caption under the selected handle'),
    'linkedin': ('LinkedIn', 'Member URN and member write grant, or organisation URN, administrator, organisation write and image ownership',
                 'Product access, version and limits', 'Post URN and matching author', 'Select member or Page and attach the export in order'),
    'instagram': ('Instagram', 'Professional ID, publishing rights and explicit temporary hosting consent',
                  'Quota and temporary hosting', 'Album ID, owner and image order', 'Preview the ordered images in a native draft'),
    'facebook': ('Facebook', 'Page ID, content creation role, Page posting, read and list permissions',
                 'Page quota and fees', 'Page post ID and corresponding photo', 'Check the managed Page before preparing a draft'),
    'tiktok': ('TikTok', 'Creator ID, app eligibility, reviewed upload and posting access',
               'Creator caps and upload cost', 'Published post ID and audience', 'Check visibility and interactions in a native preview'),
    'youtube': ('YouTube', 'Channel ID, authorised uploader and video upload grant',
                'Project quota and storage', 'Video ID, channel and visibility', 'Export a video separately and inspect captions locally'),
    'pinterest': ('Pinterest', 'Board ID, section and Pin creation permission',
                  'App tier and limits', 'Pin ID and board', 'Prepare the artwork and link for the chosen board'),
    'x': ('X', 'User ID, user-context post grant and separate media rights',
          'Credits, media costs and spending cap', 'Post ID and author', 'Preview copy, links and attached media in the composer'),
    'threads': ('Threads', 'Threads ID and its own profile and publishing grants',
                'Profile limits and fees', 'Thread ID and profile', 'Preview under the correct Threads profile'),
    'whatsapp': ('WhatsApp Status', 'Authorised number and Status audience. No Status API established',
                 'No API tariff established', 'No verified Status receipt route', 'Check the native Status audience. Never substitute a message'),
}

CMS = {
    'wordpress': ('WordPress', 'Request preview', 'Site, author, media rights and scheduled post ID', 'Copy the article and select the featured image in the CMS'),
    'ghost': ('Ghost', 'Request preview', 'Site, author, audience, newsletter choice and scheduled post ID', 'Check imported formatting and audience in Ghost'),
    'manual': ('Other CMS', 'Manual only', 'Site, publishing role and final URL', 'Use the article transfer bundle and inspect a draft'),
}

SURFACES = {
    'Linux': ('Virtual display checks and bilingual exports', 'Normal desktop session, offline campaigns, installed upgrade and rollback, accessibility'),
    'Windows': ('Desktop build path', 'Signed installer, WebView2 window controls, offline restart, upgrade and recovery'),
    'macOS': ('Native and cross-build paths', 'Signed app on a Mac, window controls, local files, offline restart and rollback'),
    'Web': ('Loopback Google trial, Chromium and Firefox bilingual PNGs, isolated PostgreSQL restore', 'Safari comparison, multi-user isolation, full host restore and capacity, public hosting approval'),
    'Android': ('Private alpha package checks and simulated phone layouts', 'Physical phone upgrade, TalkBack, playback, sharing, offline recovery and store entitlements'),
    'iOS': ('Mobile integration code', 'Signed build, device upgrade, VoiceOver, playback, sharing, offline recovery and store entitlements'),
}


def read(path):
    return (ROOT / path).read_text(encoding='utf-8')


def same(label, current, expected):
    if sorted(current) != sorted(expected):
        raise ValueError(f'{label} changed. Review the register before regenerating. Found {sorted(current)}')


def check_access_checklist(adapters, checklist):
    """Require an identity and a test plan for each enabled or manual destination."""
    automated, section, remainder = checklist.partition('## Manual handoff routes')
    if not section:
        raise ValueError('Missing manual access checklist')
    manual = remainder.partition('## Evidence for a future decision')[0]
    headings = re.findall(r'^### (.+)$', automated, re.M)
    same('Access checklist adapters', headings, ['Facebook Pages' if key == 'facebook' else CHANNELS[key][0] for key in adapters])
    for title in headings:
        entry = automated.split('### ' + title + '\n', 1)[1].split('\n### ', 1)[0]
        subjects = ('Personal test', 'Company test') if title == 'LinkedIn' else ('Identity and test', 'Grant and evidence')
        for subject in (*subjects, 'Budget and quota'):
            if not re.search(r'^- \*\*' + re.escape(subject) + r'\.\*\* \S', entry, re.M):
                raise ValueError(f'Missing {subject} for {title}')
    rows = [line.strip('|').split('|') for line in manual.splitlines() if line.startswith('|')]
    if len(rows) < 2 or any(len(row) != 3 or not all(cell.strip() for cell in row) for row in rows):
        raise ValueError('Incomplete manual identity or cost entry')
    same('Access checklist handoffs', [row[0].strip() for row in rows[2:]],
         [row[0] for key, row in CHANNELS.items() if key not in adapters])


def check_sources():
    """Fail on unreviewed destinations, enabled adapter families or launch decisions."""
    targets = json.loads(read('packaging/release/checkout-targets.json'))
    same('Build targets', targets['targets'], SURFACES)
    work = read('docs/open-work.md')
    for key in ('EW-075', 'EW-090'):
        states = re.findall(r'^\| ' + key + r' \| ([^|]+) \|', work, re.M)
        if len(states) != 1 or states[0] not in ('Pending', 'Active', 'Review', 'Blocked'):
            raise ValueError(f'Reconcile {key} with the current hold decisions')
    queue = read('internal/domain/publishing/queue.go')
    planner = re.findall(r'\{ID:\s*"([^"]+)",\s*Name:\s*"([^"]+)"', queue)
    same('Planner', planner, [(key, row[0]) for key, row in CHANNELS.items()])
    providers = read('internal/adapters/publishing/providers.go')
    adapters = re.findall(r'out\["([^"]+)"\]\s*=', providers)
    same('Single-image adapters', adapters, ['mastodon', 'bluesky', 'linkedin', 'facebook'])
    model = read('frontend/src/features/projects/model.ts')
    platforms = re.search(r'export const platforms\s*=\s*\[(.*?)\]', model, re.S)
    presets = re.findall(r"['\"]([^'\"]+)['\"]", platforms[1]) if platforms else []
    same('Design presets', presets, [row[0].removesuffix(' Status') for row in CHANNELS.values()] + ['Snapchat', 'Other'])
    article = read('internal/domain/articles/article.go')
    # The book guard accepts manual handoff only. Audit that boundary separately
    # from the three article routes, including any unrecognised comparisons.
    article_routes, count = re.subn(r'a\.Kind == "book" && \(complete \|\| a\.CMS != "manual"', '', article)
    if count != 1:
        raise ValueError('Review the manual-only book guard')
    same('Article destinations', re.findall(r'a\.CMS\s*!=\s*"([^"]+)"', article_routes), CMS)
    eligibility = read('internal/domain/publishing/eligibility.go')
    same('Grant rules', re.findall(r'case\s+"([^"]+)":', eligibility), adapters)
    check_access_checklist(adapters, read('docs/publishing-readiness.md'))
    return set(adapters)


def render():
    adapters = check_sources()
    rows = [f"""# Launch review · EW-075 and EW-090

**Hold public release and all live publishing.** This register records private engineering evidence as of {REVIEWED}. Every row below remains on hold. The product owner makes both decisions. No individual operator, authorising account owner or monthly reviewer is recorded.

**Next rule check for every destination and platform is {NEXT}.** This proposed deadline follows the [access checklist](publishing-readiness.md) dated 2026-12-26. Recheck earlier if permissions, identity, prices, app versions or platform policies change. A named reviewer and recurring assignment are still missing.

## Evidence missing for every publishing destination

| Decision | Current record | Required before reconsideration |
| --- | --- | --- |
| Owner and consent | No approved pilot identity or consent recorded | Record a redacted account reference, workspace owner, operator and dated approval for the exact audience, revision and time |
| Access | No verified live grant | Confirm identity, scope, role, expiry, revocation and the service-specific checks below |
| Cost | No approved spend or cap | Document the tariff, currency, quota, hosting and budget owner. Unconfirmed costs cannot be treated as zero |
| Pilot approval | No authorised live trial | Obtain separate permission for that destination before any external action |
| Receipt | No verified live receipt | Compare the remote author, content, time and service ID with the approved job. Local confirmations and simulations are separate evidence |

## Social destinations

The planner lists {len(CHANNELS)} destinations. The {len(adapters)} optional single-image adapters can post publicly if independently configured. Keep credentials and grants unset. A saved handle, Google login, Verso plan or enabled feature never authorises a post. The manual steps below stop at a local export or preview. For an uncertain previous attempt, stop and reconcile it before any manual handoff or retry.

| Destination | Route on hold | Identity and access to verify | Cost to verify | Missing receipt evidence | Manual fallback |
| --- | --- | --- | --- | --- | --- |"""]
    for key, (name, grant, cost, proof, action) in CHANNELS.items():
        route = 'Image adapter on hold' if key in adapters else 'Manual only'
        rows.append(f'| {name} | {route} | {grant} | {cost} | {proof} | {action} |')
    rows.append("""
LinkedIn member and organisation approvals must be recorded separately. Facebook delivery targets a managed Page only. [LinkedIn ordered images](linkedin-images.md) and [Instagram carousel recovery](instagram-carousel.md) are local rehearsals. Planner attachments currently accept a single JPEG or PNG. Export videos, documents and image sets separately. **Snapchat and Other** are design presets only. They provide no planner route, grant or receipt. Export locally and check the destination yourself.

## Articles and CMS

The same owner, consent, cost and pilot holds apply. Site access, hosting or API charges and media rights need a separate decision per site. [CMS previews](cms-delivery.md) do not send a request. A reminder or manually entered URL cannot verify a remote schedule.

| Destination | Local capability | Missing access and proof | Manual fallback |
| --- | --- | --- | --- |""")
    for name, route, evidence, action in CMS.values():
        rows.append(f'| {name} | {route} | {evidence} | {action} |')
    rows.append("""
## Release surfaces

Keep private builds undistributed. Paid checkout, store sales and public deployment remain off. Each surface needs its own build ID, verification record, owner decision and rollback check. See [the engineering handover](HANDOVER.md), [native builds](native.md) and [open checks](open-work.md).

| Surface | Decision | Existing evidence or implementation | Outstanding gates |
| --- | --- | --- | --- |""")
    for target, (evidence, pending) in SURFACES.items():
        rows.append(f'| {target} | Hold | {evidence} | {pending} |')
    rows.append("""
## Next decision

1. Ask the product owner to name a reviewer for monthly checks. Record the actual check date, evidence reference and next date only after review. Keep credentials and private identifiers out of Git.
2. Check the same campaign across all six surfaces, accessibility and recovery first. Verify usage rights and provider access separately. Keep each blocked route manual.
3. No measured adoption or operator failure rates are recorded here. Before changing priorities, collect consented aggregate attempts, completions, failures and recovery outcomes by task, build and surface. Record sample sizes and the observation period. Address data loss and duplicate delivery risks first, then compare failure rates and affected users. Do not infer adoption from test counts.

## Reproduce the engineering check

Run from the repository root. The generator reads local sources only. It checks the planner, configured adapter families, design presets, article destinations, checkout targets and outstanding decisions. It cannot inspect provider consoles, actual server configuration or evidence outside the repository.

```sh
python3 packaging/release/launch-review.py --check
go test -tags server ./internal/adapters/publishing/... ./internal/adapters/articles ./internal/domain/articles ./internal/application/editorial ./internal/infrastructure/database/publishing
```

After a source or policy change, review the evidence in [the generator](../packaging/release/launch-review.py), update its dated decisions, regenerate with `python3 packaging/release/launch-review.py` and review the diff. Regeneration does not renew the deadline or authorise release.
""")
    return '\n'.join(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Check for drift without changing files')
    parser.add_argument('--as-of', type=date.fromisoformat, default=datetime.now(timezone.utc).date(),
                        help='Evaluate the monthly review deadline on YYYY-MM-DD')
    args = parser.parse_args()
    try:
        result = render()
        if args.check:
            if not REPORT.exists() or REPORT.read_text(encoding='utf-8') != result:
                raise ValueError('docs/launch-review.md is missing or out of date')
            if args.as_of >= NEXT:
                raise ValueError(f'Monthly review due {NEXT}. Record new evidence before extending it.')
        else:
            REPORT.write_text(result, encoding='utf-8')
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(f'Local hold register covers {len(CHANNELS)} planner destinations, {len(CMS)} CMS routes and {len(SURFACES)} surfaces. Next check {NEXT}.')


if __name__ == '__main__':
    main()
