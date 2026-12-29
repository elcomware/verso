# Brand and background library

Verso keeps one default brand and a collection of imported background packs in the installation's SQLite database. The library works offline. It contains no checkout information and never fetches images from the network. Import only artwork you own or have permission to use. A pack identifier is a local name, never proof of purchase.

## Workspace and project settings

The workspace uses the same studio layout for every project. Set a workspace name and a profile picture under Settings. Use the Brand tool on the canvas to apply the design kit to one page or the whole design. A saved default applies to blank posts, carousels, infographics, diagrams and videos. Each design keeps its own snapshot.

New background collections use `verso-backgrounds-v2` with a stable ID and version. Older v1 and v2 packs with the original format tags still import. Inspect new artwork before replacing a collection. One previous version is available for rollback. Images embedded in a project remain intact after removal. Only confirm export rights for material you can share.

Kit transfers require explicit export and import. Signing in restores a shared plan, while a second installation keeps its own kit until import. The optional workspace identity uses `studio.wordmark` and `studio.logo`. POST to `/api/kits` validates the preview without saving. PUT saves a validated change.

## For creators

1. Launch **Brand**. Set a name, upload a transparent PNG or a JPEG or WebP, select the ink, paper and accent by hex value or colour picker, then choose independent heading and body fonts from Inter, Montserrat and Liberation Serif. Switch the sample between light and dark. Low contrast produces a warning.
2. Choose **Apply theme** to update the current project. Clear **Apply to every page** to change only the active page. The brand name replaces an empty or automatic footer. Custom copy and deliberate per-object colour and font overrides remain editable. Existing designs keep their embedded settings.
3. Choose **Save as default** to style future projects on this device. Start a new project from **New content**. To revert, select **Neutral** and apply or save it. **Workspace appearance** changes only the application controls and is remembered where local storage is available.
4. Choose **New content → Templates → Blank post** to start in **Write**. Switch to **Design** to work on the canvas. A blank post uses your default paper without a logo or copy. In **Design**, the **Templates** tool changes the active page. To reuse a saved project, select its copy action in **My projects**. The new project has a separate ID and history. Transfer a template as editable JSON.
5. In **Backgrounds → My background packs** give a collection a name and select **Images** to choose up to 20 files together. PNG, JPEG and WebP inputs are resized to a maximum of 1,920 pixels and converted to JPEG. Click an image to apply it. Adjust the overlay from **Backgrounds**. The built-in patterns adapt to the brand palette. Imported pictures retain their pixels beneath the overlay.
6. Use the download icon to export your own collection. **Import pack** accepts the resulting JSON. For a purchased ZIP, extract it first. A page keeps a snapshot, so removing its pack leaves that page intact. Project files can include private logos and artwork. Share only files whose licence allows redistribution.

## Transferring a personal kit

Choose **Brand → Export kit** on the first device. Transfer the file privately. On the second device use **Brand → Import kit**. The preview loads without changing the current project or the saved default. Use **Apply theme** or **Save as default** as needed. A file can contain a private logo. It carries no project, account, purchase or connected publishing data.

The portable format has a format field of `verso-brand-v1` and a `brand` object as below. The file limit is 700,000 bytes. Verso-generated logos are limited to 640 px along their longest side. The optional `heading` key overrides the headline font on designs without explicit layer-level choices.

## Saving a default

Call `kit.Mount(mux, db)` once per host. The browser and native bridge use the same routes.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/kits` | Read the saved library. An empty installation returns `{"brand":null,"packs":[]}`. |
| `PUT /api/kits` | Send the whole library as `application/json`. A successful replacement returns the saved document. Invalid input leaves the previous library intact. |

A minimal default brand without a logo or imported packs

```json
{
  "brand": {
    "name": "Atelier",
    "logo": "",
    "accent": "#AE6336",
    "ink": "#19222E",
    "paper": "#FFF9EF",
    "font": "Inter",
    "heading": "Montserrat"
  },
  "packs": []
}
```

To remove the default while keeping packs, read the library, set `brand` to `null` and send the full document back. To add a pack, append an object containing `id`, `name` and a `backgrounds` array. Every background needs a `name` and `src`. Preserve the current brand and other packs on every replacement. Concurrent saves use the last completed write.

## Import limits

- Use nonblank names of up to 80 Unicode characters. Each pack ID must be unique and contain 1–64 ASCII letters, digits, underscores or hyphens.
- Choose Inter, Montserrat or LiberationSerif. All colors use a hash followed by six hexadecimal digits.
- Use an empty string or a PNG data URL starting with `data:image/png;base64,` for the logo. Background sources must start with `data:image/jpeg;base64,`. Supply standard padded base64 without line breaks.
- Each image must decode completely using the declared format, with sides up to 8,192 pixels and at most 16,000,000 pixels total. Resize large originals before importing.
- The complete JSON library including encoded images must fit in 14 MiB. Store up to 10 packs with 1–20 backgrounds each.

Errors return a JSON `error` string. HTTP 400 indicates invalid data, 413 indicates size overflow, 415 indicates the wrong content type and 500 indicates a local storage error. Back up the full GET response before replacing an installation. The library does not automatically sync between installations.

Run `go test -race ./internal/adapters/kit` to check persistence, resets, invalid formats, damaged images, dimension limits and rejection of oversized writes.

## Approved kit versions

Sign in and open **Brand → Approved kit versions**. Only the [brand-manager role](accounts.md) can approve a new version. Each approval creates a local snapshot for this profile and leaves existing projects and default settings intact. A stale draft must be reviewed again after a newer approval.

Select a version to compare its preview and changed fields against the current page. **Apply to this page** changes only that page and respects brand locks. Use **Undo** during the edit or choose an earlier approved version after reopening. Guest libraries continue to work independently. Version history does not travel to other installations.
