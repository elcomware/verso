# User-owned Google Drive copies

The [Drive adapter](../internal/infrastructure/google/drive/client.go) supports explicit uploads and restores for a signed-in Verso user. Project saves stay local unless the user chooses a transfer. This adapter performs no background sync, account registration, checkout, sharing, publication or deletion. It has been exercised only with an in-memory HTTP fixture.

## Host integration

Create a short-lived client with `drive.New(token, subject, accountID, workspaceID, workspaceName)`. The host must supply an access token and verified Google subject from the same authenticated connection. Resolve the Verso account, active workspace, membership and permissions on the host before each operation. Do not accept these values from a browser file picker or an imported document. OAuth, consent, token storage, refresh and revocation are host responsibilities. Keep credentials and session URLs out of project files, UI responses, logs, backups and sync payloads.

Use `drive.Scope` for Drive file access. Request identity scopes separately for the verified subject. The adapter uses fixed Google Drive v3 endpoints and refuses redirects. It uses an upload session only on the documented Google upload path. Error responses intentionally exclude provider payloads and transfer URLs.

Every operation takes a context first. An empty parent ID means the active workspace folder.

| Method | Result | Behaviour |
| --- | --- | --- |
| `List(ctx, parentID)` | `Listing, error` | Lists a folder, sorted with folders first. Listing the root can initialise the app and workspace folders. |
| `CreateFolder(ctx, parentID, name)` | `Entry, error` | Creates a scoped child folder. |
| `Rename(ctx, id, name)` | `Entry, error` | Changes only a child’s name. |
| `Move(ctx, id, parentID)` | `Entry, error` | Moves a child within its workspace and rejects cycles. |
| `Upload(ctx, parentID, name, mime, data)` | `Entry, error` | Creates a new immutable copy after local validation. |
| `Download(ctx, id)` | `Entry, []byte, error` | Returns the verified original bytes. Restore a project as a separate draft with a fresh local identity. |

`Listing` contains `folder` and `entries`. Entry fields are `id`, `name`, `parentId`, `mime`, `digest`, `size` in bytes and `folder`. The workspace root has an empty parent ID. User-facing names must be 1–400 UTF-8 bytes with no surrounding spaces, slashes, backslashes or control characters. Single and double dots are reserved. Choose another filename if a sibling already has that name, ignoring case.

## Storage and checks

The first root operation creates **Verso** under My Drive and a child with the workspace display name. Anyone with existing access to these folders through Google Drive may see their contents. No permission grants are added by Verso. Use a private folder. The adapter checks ownership and skips discovery by name.

Private app properties on the outer folder bind it to a hash of the Google subject and Verso account ID. Every workspace folder, subfolder and copy carries the further workspace-bound scope. The only allowed private properties are the scope, kind and, for copies, the MIME type and SHA-256 digest. An ID alone never grants access. Each source and destination must be owned, active, in scope and connected through verified parents to the workspace root. External moves, ambiguous roots, shortcuts and unexpected item types are rejected. The app and workspace roots cannot be moved or renamed here.

- **Documents** use raw `application/json` up to 16 MiB and must pass `project.Project.Validate()`. Any page marked `account-brand` blocks both upload and restore. The adapter also rejects unknown project fields.
- **Projects with media** use `application/vnd.verso.project+json` up to 17 MiB. Each envelope holds a validated document, a versioned list of referenced clips and approved audio lanes, an ordered frame index for each unique original, and optionally the parent version digest. Removing all tracks records an explicit empty inventory on the next sync. Plain JSON has no authority to clear existing audio.
- **Managed parts** use `application/vnd.verso.media`. Each frame has the ASCII header `VERSO-MEDIA-1` followed by LF and a payload of 1 byte to 16 MiB. Parts are immutable under the workspace media folder and grouped by the first hex digit of the frame digest. The sender verifies the returned metadata before publishing the version. The receiver verifies each SHA-256, reconstructs each original, checks its length and digest and decodes it before saving. An interrupted upload can leave reusable parts. No automatic cleanup removes earlier media.
- **Originals** have a 48 MiB cap. Supported media are JPEG, PNG, WebP, GIF, MP4, QuickTime, WebM, MP3, WAV, AAC, Ogg and FLAC. The adapter checks container signatures. The editor is responsible for decoding and playback support.
- **Integrity** uses SHA-256 stored in private app properties, the Drive checksum when supplied, and a fresh local digest on download. No method replaces existing file bytes. A single resumable session uploads the validated file in one request. On an uncertain result, reload the folder before retrying. Session URLs are never persisted.
- **Conflicts** include duplicate sibling names, concurrent metadata changes detected before an update, provider precondition failures and digest mismatches. Metadata updates send a conditional header when the provider supplies an ETag. Drive can allow duplicate names during simultaneous creates on separate devices. The adapter does not promise distributed locking.
- **Bounds** include up to 20 pages of 100 items per folder and 32 ancestry checks. New entries and moves into a destination with at least 1,500 entries are refused to preserve room for simultaneous operations. Existing entries can still be renamed or moved to a different folder. The [Verso client](workspace-storage.md) organises automatic backups in monthly and daily folders. Incomplete searches fail. Use a shorter hierarchy and smaller groups for large libraries.

Map `ErrInvalid`, `ErrDenied`, `ErrMissing`, `ErrConflict`, `ErrTooLarge` and `ErrUnavailable` to localised, actionable messages. Treat a cancelled context as a cancelled transfer. The adapter makes no automatic retry of writes.

## Verification

Run `go test -race ./internal/infrastructure/google/drive` and `go vet ./internal/infrastructure/google/drive`. The fixture checks folder creation, pagination, moves, duplicate names, stale updates, immutable copies, byte integrity, caps and separation across Google identities, Verso accounts and organisations. It uses no real credentials or external requests. Live consent, provider interoperability, target-device storage and multi-device races still require authorised tests.

See Google’s reference for [file access](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [private application properties](https://developers.google.com/workspace/drive/api/guides/properties), [resumable uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads) and [metadata updates](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update).
