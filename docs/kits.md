# Brand and background library

Studio keeps one default brand and a collection of imported background packs in the installation's SQLite database. The library works offline. It contains no checkout information and never fetches images from the network. Import only artwork you own or have permission to use. A pack identifier is a local name, never proof of purchase.

## For creators

1. Launch **Brand**. Set a name, upload a transparent PNG or a JPEG or WebP, select the ink, paper and accent by hex value or colour picker, then choose Inter or Montserrat. The sample shows the current choices. Low contrast produces a warning.
2. Choose **Apply theme** to update the current project. Clear **Apply to every page** to change only the active page. The brand name replaces an empty or automatic footer. Custom copy and deliberate per-object colour and font overrides remain editable. Existing designs keep their embedded settings.
3. Choose **Save as default** to style future projects on this device. Start a new project from **Projects**. To revert, select **Neutral** and apply or save it. **Workspace appearance** changes only the application controls and is remembered where local storage is available.
4. In **Templates** choose a starter or **Blank canvas**. A blank canvas uses the current paper without a logo or copy. To reuse any of your own designs, select the copy action beside it in **Projects**. The new project has a separate ID and history. Transfer a template as editable JSON.
5. In **Packs** give a collection a name and select **Images** to choose up to 20 files together. PNG, JPEG and WebP inputs are resized to a maximum of 1,920 pixels and converted to JPEG. Click an image to apply it. Adjust the overlay from **Backgrounds**. The built-in patterns adapt to the brand palette. Imported pictures retain their pixels beneath the overlay.
6. Use the download icon to export your own collection. **Import pack** accepts the resulting JSON. For a purchased ZIP, extract it first. A page keeps a snapshot, so removing its pack leaves that page intact. Project files can include private logos and artwork. Share only files whose licence allows redistribution.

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
    "font": "Montserrat"
  },
  "packs": []
}
```

To remove the default while keeping packs, read the library, set `brand` to `null` and send the full document back. To add a pack, append an object containing `id`, `name` and a `backgrounds` array. Every background needs a `name` and `src`. Preserve the current brand and other packs on every replacement. Concurrent saves use the last completed write.

## Import limits

- Use nonblank names of up to 80 Unicode characters. Each pack ID must be unique and contain 1–64 ASCII letters, digits, underscores or hyphens.
- Choose Inter or Montserrat. All colors use a hash followed by six hexadecimal digits.
- Use an empty string or a PNG data URL starting with `data:image/png;base64,` for the logo. Background sources must start with `data:image/jpeg;base64,`. Supply standard padded base64 without line breaks.
- Each image must decode completely using the declared format, with sides up to 8,192 pixels and at most 16,000,000 pixels total. Resize large originals before importing.
- The complete JSON library including encoded images must fit in 14 MiB. Store up to 10 packs with 1–20 backgrounds each.

Errors return a JSON `error` string. HTTP 400 indicates invalid data, 413 indicates size overflow, 415 indicates the wrong content type and 500 indicates a local storage error. Back up the full GET response before replacing an installation. The library does not automatically sync between installations.

Run `go test -race ./internal/kit` to check persistence, resets, invalid formats, damaged images, dimension limits and rejection of oversized writes.
