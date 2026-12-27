# Accounts and organisations

Start the private account service as in [accounts.md](accounts.md). Back up the stopped account database and installed profile first. Startup migrates existing project ownership to the personal space with the same ID and preserves its reviews, revisions and media links. Use the pre-migration backup if rolling back. A private web host serves one installation. Do not share a running installation across customers.

1. With the account service configured, open Studio and verify your email to create a profile or resume it. Use the guest option for device-only work. Signing in never imports a guest's projects.
2. Use the workspace button in the sidebar. Create each organisation with its own name, initial language and time zone. Switching first saves the current draft, checks the new membership and reopens the correct local database. Reload any older tabs.
3. Owners can invite an existing verified Studio address as editor, reviewer or brand manager. The invited user accepts or declines inside Studio. The service sends no invitation email. The owner can change a role or remove a member. Another organisation with the same project ID cannot open that document.
4. When the private project pilot is enabled, open **Sync project** under the title to share that project with the organisation's eligible editors. Review conflicts before choosing a version. Audio and video originals have a separate transfer control. Personal review invitations and private brand resources are excluded from client spaces.
5. An outage keeps the last authorised profile and its local drafts available until session expiry. Returning online refreshes access. Opening a different workspace needs a live check. Removing membership restricts the next online request. It cannot erase a former member's offline copies.

Desktop and mobile use a local SQLite database per selected space. The private web preview uses the same installation model. Account membership, entitlements and device sessions remain authoritative on the account service. A public multi-user web application requires separate authenticated browser sessions and server-side data isolation before release. PostgreSQL is a future hosting option. The current service runs SQLite.

## Verification

Build the browser client, account service and private loopback host. Run the Go tests in internal/accounts, internal/accountbridge and internal/projectsync, then run `bash packaging/acceptance.sh organisations workspace-actions`. The organisations suite uses a temporary mail outbox and isolated profiles. It covers two installations, two organisations with the same project ID, invitations and removal. No social provider, real email delivery, external storage or hardware is used.
