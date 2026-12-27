# Storage and account boundaries

## One person, several clients

An installed app without an account server can keep guest work and [Google profiles](google-account.md) on the device. SQLite remembers the selected profile ID and display email. The same verified Google identity selects the same personal identifier on a second installation. Each device has its own drafts until you transfer them. You can reopen local work offline.

On a shared account host, a manager signs in to one Studio account. Each organisation is a space with a separate membership list, language and publishing time zone. Personal work stays in the original profile. XYZ and 123 can have identically named drafts and different handles for the same network. The switcher saves the open design, verifies membership and switches both the local database and browser storage namespace. A stale tab must reload. A workspace name is a label. Membership and folder ownership use immutable IDs.

For shared spaces, choose the same private host and Google account on each installation. The [Google sign-in guide](google-account.md) covers first use, linking and recovery. The default shared limit is three installation sessions in total across all spaces.

| Information | Default location | How a second device receives it |
| --- | --- | --- |
| Hosted identity, signed-in installations, roles, invitations and licence decisions | Private Studio account host using SQLite | Sign in to the same host. Recheck membership before switching. |
| [Personal preferences](preferences.md) | Installation profile | With a shared account host, use **Settings → Preferences → Sync preferences** in the same workspace. Resolve different values explicitly. |
| Editable projects | Local SQLite on installed hosts, or the user's own private web host | For collaborative editing, opt in to the private project pilot and enable **Sync project** on the design. For personal transfers, compare saved versions with Drive or restore a separate copy. |
| Media, original clips, recordings, cached previews and downloadable packs | Workspace-specific device storage or browser profile | Explicitly transfer authorised originals. Pack downloads are per installation. No bulk media upload occurs at sign-in. |
| Shared review images | Private project pilot only | Grant selected pages to an active reviewer in this organisation. A changed revision or membership ends access. |
| Manual social profiles, scheduled occurrences and approval records | The originating installation's workspace database | No automatic queue replication. This prevents a second installation from dispatching the same job. |
| Google Drive copies | The owner's My Drive, under **Social Studio** and a per-space folder | On each installation link the same account and approve Drive separately. Use **Open Google Drive** to browse copies. |

## Drive and unfinished work

The [Drive adapter](DRIVE-API.md) connects the installation host to the user's Drive. It needs no Elcomware S3 bucket. An installed personal profile connects directly. For hosted workspaces the Studio account service handles identity and short-lived authorisation. The account host does not receive Drive file bytes. In the private browser edition, the local web host is the installation and handles those bytes.

Installed personal profiles and the personal space in the [Google-only local web trial](google-account.md#test-web-sign-in-before-hosting) use a stable Drive folder identity derived from the verified Google subject. Restarting that trial resets local data but leaves Drive copies in place. Live access across Google clients still needs verification. Other hosted accounts and all organisation spaces keep separate Drive folders scoped to the Google identity, Studio account ID and workspace ID. A matching email does not combine them. To move work across those boundaries, export an editable project and transfer any separate originals privately.

**Sync now** in **Settings → Account** compares saved drafts after you connect Drive. This is separate from the private server's project sync.

1. Select a draft on the first installation, review it and choose **Send to Drive**. Studio saves versions in **Synced drafts** and keeps earlier versions.
2. In the corresponding profile on the second device, connect Drive separately. Choose **Sync now**, select the draft and choose **Get this draft**. Transfer audio and video originals separately.
3. After further edits, compare again. **Use Drive version** updates a draft with no local changes since the last sync. Overlapping edits or incomplete history leave the local version untouched. Choose **Keep both** when available to import a separate copy. If either version changed during review, compare again.
4. To receive change notices, enable **Check this draft for Drive updates while Studio is open**. This checks metadata. You still confirm transfers. Dated backups below are independent of this comparison.

Only the current workspace owner can copy that space into personal Drive. Being an editor or reviewer does not grant this ability. A manager can use one Google account for all spaces they own. Studio does not move a client's existing Drive into the manager's account. Studio organisations do not grant Google permissions and vice versa. Keep the Drive folders private. Anyone with access outside Studio may retain their own copies. A manager's personal copies remain in their account after leaving. Business-owned shared drives and owner handover need a separate approval and implementation.

Use **Settings → Account → Open Google Drive** to list, create, move and rename folders within the active space. The app works with its own scoped files. It does not index unrelated Drive content. The account should have space for each new version. Each editable copy is at most 16 MiB. Its embedded pictures and review comments travel with it. Restricted account-brand projects are excluded. Authorised originals can be transferred individually up to 48 MiB each. Use **Upload original → Choose from My uploads** for a locally uploaded JPEG, PNG or WebP. Check its preview and name before consenting. In a second installation open the same workspace, choose **Download** for that photo and change **Save image to** to **My uploads**. Studio decodes and stores the verified original in that workspace. Duplicate imports reuse the stored photo. The library route has a 20 MiB limit and excludes generated, paid, credited and online stock files. Device downloads remain available for other supported originals. Audio and video are separate and may require relinking. A failed or conflicting transfer leaves the local draft intact. Restore creates a fresh project ID. The feature does not overwrite, delete or merge earlier Drive copies.

**Automatic draft backups** is off by default. Select each draft on this installation. While Studio is open, the active workspace checks selected drafts after saving, on reconnect and periodically while visible. An automatic copy is made at most once per changed draft in 15 minutes. Back up now requests an immediate check. Studio uses the saved revision’s UTC date to create monthly and daily folders, such as **Backups · 2026-12 → 2026-12-26**. An exact existing copy in that folder or at the original workspace root is reused. Moving a copy elsewhere or renaming it may create another copy at the next manual backup. A background read leaves the active editing session unchanged. Drafts in the trash are skipped. Stop backup removes the local selection and keeps existing copies. An expired grant or account-host restart requires fresh Drive consent. There is no offline upload agent after Studio closes.

## Server choices and remaining checks

- Device databases and the private account service run SQLite today. Media is kept outside the account database by default. The opt-in project pilot can store documents, authorised originals and selected reviews on that server.
- The private loopback web preview supports one trusted installation. Do not open it as a public multi-user service. A future public account host can use PostgreSQL for central records after a migration and tenant isolation test. Public hosting, session separation, recovery and capacity tests remain open.
- Local Google HTTP fixtures, browser tests and two installation sessions exercised identity, separate grants, workspace switching, restored copies and conflicts. Real Google consent, quota handling on a live account, physical-device browser return, large-file memory limits, loss of connectivity during an actual provider transfer and handover to a different business owner remain open.
- Complete social authorisation and job ownership separately. A Google identity, a Drive grant, a manual destination, a subscription and a studio role never substitute for a social network posting grant. Keep checkout, real publishing and public deployment off.
