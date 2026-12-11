# Cloud accessory library

A public, account-free library where anyone can upload a small picture (a hat, a badge, a
floating charm…) and everyone can wear it on any character.

- **Studio UI**: toolbar → ribbon button (also in the mobile "more" menu and the command palette).
  Three tabs: *Library* (browse / wear / like / report / delete your own), *Wearing* (position,
  size, anchor), *Upload* (pick a picture, try it on locally, then publish).
- **Sync**: the list is pulled from the cloud when the panel opens (again on reopening once it is
  more than a minute old) and whenever the *Sync* button is pressed; the time of the last sync is
  shown next to the button. Nothing polls in the background. Worn accessories and their placement
  live in the browser (`localStorage`), not in the cloud.
- **Anchors**: `head` (follows the head), `body` (follows the torso), `float` (bobs beside the
  character). Placement is stored in *eye units* (distance between the rig's eye centres), so one
  accessory fits rigs of any size. Up to 6 accessories can be worn at once.
- **Without the backend** (static hosting, GitHub Pages, a deploy without the binding) the Library
  tab says the cloud library is not enabled; picking a picture and wearing it locally still works.

## Backend

Everything lives in one SQLite-backed Durable Object (`AccessoryLibrary`, binding `ACCESSORIES`,
migration `v2-accessory-library` in `config/wrangler.jsonc`): metadata and PNG bytes in the same
database, so there is no bucket or extra database to create. `wrangler deploy` is enough.

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/accessories[?cursor=]` | Public list, newest first, 48 per page |
| `POST` | `/api/accessories` | `multipart/form-data`: `meta` (JSON: `name`, `anchor`, `placement`, `consent: true`) + `image` (PNG) |
| `GET` | `/api/accessories/:id/image` | PNG bytes, immutable |
| `DELETE` | `/api/accessories/:id` | Uploader (owner token) or admin |
| `POST` / `DELETE` | `/api/accessories/:id/like` | Like an item / take the like back (one per browser token) |
| `POST` | `/api/accessories/:id/report` | Flag an item |
| `POST` | `/api/accessories/:id/restore` | Admin: un-hide a reported item |

`npm run dev` serves the same handler from an in-memory database (`server/accessoryLibraryDevPlugin.ts`),
so the whole flow can be tried locally; uploads vanish when the dev server restarts.

## Limits and abuse controls

All limits are in `src/accessories/accessoryProtocol.ts` (`ACCESSORY_LIMITS`).

- PNG only, verified by signature; at most 300 KB and 512 px on the longest side. The studio trims,
  downsizes and re-encodes every picture on the user's device first, which also strips EXIF data.
- The request body is capped while streaming; images are served with `nosniff` and a sandbox CSP.
- Names are 1–24 characters with control, bidi and markup characters stripped.
- 10 uploads, 20 reports and 200 new likes per client per day; 2,000 items in total.
- An item reported by 3 different clients is hidden from the list and its image stops being served.
- No accounts and no stored IP addresses: quotas use a salted daily hash of the address, and
  ownership is a random token kept in the uploader's browser (only its hash is stored).

## Moderation

Set a moderator secret (16+ characters) once:

```bash
wrangler secret put ACCESSORY_ADMIN_TOKEN --config config/wrangler.jsonc
```

Then, with `Authorization: Bearer <token>`:

```bash
# reported (hidden) items waiting for review
curl -H "Authorization: Bearer $TOKEN" "https://<site>/api/accessories?hidden=1"
# look at one of them
curl -H "Authorization: Bearer $TOKEN" "https://<site>/api/accessories/<id>/image" -o item.png
# delete it for good, or put it back
curl -X DELETE -H "Authorization: Bearer $TOKEN" "https://<site>/api/accessories/<id>"
curl -X POST   -H "Authorization: Bearer $TOKEN" "https://<site>/api/accessories/<id>/restore"
```

To switch the feature off, remove the `ACCESSORIES` binding: the API then answers `503` and the
studio shows the "not enabled" state.
