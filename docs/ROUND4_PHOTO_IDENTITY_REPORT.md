# Round 4: one photo-based prototype player

Date: 2026-12-17. Builds on the Round 3 checkpoint (commit `eefb20f`), which is unchanged underneath.

## Summary

One squad player per career now carries a permanent **photo identity** (pack `proto-01`): a
portrait, a face texture made from a photo, and the game's own 3D head reshaped to fit that photo.
His card, profile, the Player Studio, scouting, academy and match views all read the same record,
so they all show the same man. It is kept in the save, it never changes a result, and if any file
is missing he is drawn from his own look as before.

This is a **hybrid** likeness, not full photorealism. Up close in the Studio and in match
close-ups he is clearly the man in the photo, but the 3D head is the game's own mesh with a
projected photo, so it does not reach the look of a scanned head. See the pictures and the limits
below.

## Architecture findings

- Every view gets a player's look from one function, `mergeForRenderer` in
  `src/studio/appearanceService.js`: the card and profile (`Player.toJSON`), scouting reports and
  assignments, the academy, the match line-ups and bench, the podium, the legacy screens and the
  Studio API. Adding the identity there reaches every view at once.
- The 3D athlete (`public/models/athletes/athlete.glb`, match level `athlete-match.glb`) has 37
  shape targets, 28 of them for the face, and one skin atlas (1024 × 1280) with the eyes in a
  strip at the bottom. A face texture in that layout works on both levels of detail.
- Card portraits are rendered in the browser and cached in IndexedDB by look (`public/portraits.js`).
- The football engine never reads the look, so a picture cannot change a result.

## What was built

| Part | Where |
|---|---|
| Identity record (schema 1): `player.identity = { v, pack, since }`, kept in the save | `src/identity/index.js`, `src/models.js` |
| Pack description: portrait, shirt mask, face texture (full and match), tone, head morphs, hair, skin, animation | `src/identity/packs.js` |
| Full record for any player: player ID, portrait, face texture, head, body, hair, skin material, animation | `IDENTITY.record(player)` |
| Prototype chosen once per career, without random numbers: the best forward with a dark skin tone, else the best forward, else the best outfield player | `IDENTITY.ensurePrototype`, called for new careers and on load (old saves get him once) |
| Look fields applied last in `mergeForRenderer` | `src/studio/appearanceService.js` |
| 3D: identity texture on the skin, fitted face morphs, no hair mesh (hair is on the texture), stock skin shown until the photo loads and kept if it fails | `public/match3d.js` (`athleteIdentitySkin`, `ATH_ID_FAILED`) |
| Card portrait: the photo with the shirt recoloured to his club's kit (keeper kit for a keeper); falls back to the rendered portrait | `public/portraits.js` (`photoPortrait`, version `p6`) |
| Offline cache for the identity files | `public/sw.js` (v43) |
| Import check for PNG, JPEG, GLB and glTF, used by the Player Studio before anything changes | `public/asset-import.js`, `studio/js/app.js` |
| Build pipeline (offline) | `tools/character-pipeline/identity/` |

### The prototype player's files (`public/identities/proto-01/`)

| File | Size | Use |
|---|---|---|
| `portrait.webp` | 384 × 384, 17 KB | Card and profile portrait |
| `shirt-mask.png` | 384 × 384, 4 KB | Which pixels are shirt, for the club colour |
| `face.webp` | 1024 × 1280, 60 KB | Skin texture for close-ups and the Studio |
| `face-match.webp` | 512 × 640, 18 KB | Skin texture for the match level of detail |

The source photo is image 409 of the 16 supplied in the Round 4 brief. It looks AI-made and shows
a fictional man; the crop keeps brand marks out of frame. Its row in `assets/licences/` says the
provenance and terms are for the owner's legal team to confirm. Images that looked like real
players were not used.

## Asset workflow

1. Crop the face (768 px) and the portrait (384 px) from the photo, with no brand marks in frame.
2. Find 478 landmarks on the photo and on a frontal render of the game's head (MediaPipe Face Landmarker).
3. Fit the head: a camera plus bounded least squares on the face targets. One three-quarter photo
   gives little depth, so heritage, lip fullness and nose width are held at values judged from the
   photo. Mean error 6.05 px on the 768 px crop; head turned −46°.
4. Project the photo onto the fitted head in the skin-atlas layout; fill the hidden side from the
   mirror; close the open mouth; flatten the light; tone the body to match; keep the stock eyes.
5. Write the WebP files and the pack entry; register the files and their hashes.
6. Check it from several angles (`view.py`) and in the game.

Full commands: `tools/character-pipeline/identity/README.md`.

### Import pipeline (Player Studio, Library tab)

- **PNG, JPEG:** checked (signature, size 64 to 4096 px, 8 MB at most, name matches content) and
  shown as a reference photo. A face is not built from a photo in the browser.
- **GLB:** checked (version 2, length, JSON chunk, at least one mesh, known extensions). Only a
  Studio export with a profile inside changes a look.
- **glTF:** checked (2.0, a mesh, no files from elsewhere, known extensions); his look is unchanged.
- **Refused or failed:** the reason is shown and his look stays as it was.

## Performance

- The identity player has the same triangle count as every other athlete (12,812 at the match
  level of detail) and one extra texture: 18 KB on disk at match level, 60 KB for close-ups.
  Uncompressed on the GPU that is about 1.3 MB and 5.2 MB.
- Measured in this build environment's headless Chrome with software rendering (SwiftShader, no
  GPU): 5 frames per second, 185 ms a frame, 758,608 triangles and 522 draw calls for the whole
  match scene. That is the cost of software rendering of the full stadium, not of the identity,
  and it says nothing about a real device. **60 FPS on real hardware was not measured.**
- Levels of detail: the existing athlete levels (close-up and match) each get their own texture.
- Caching: the service worker caches the identity files like the models; card portraits are
  cached in IndexedDB.
- GPU-compressed textures (KTX2/Basis) were not added: the game has no transcoder loaded, and
  WebP keeps downloads small.

## Tests

`npm test`: 273 tests, all pass (one existing lint warning). New file `test/identity.test.js`
(17 tests):

- identity consistency: one holder per career, same player every time, no random numbers;
- every view gets him through his look (card, profile, record fields);
- save and reload keep him, and the career continues identically;
- an older save (version 6 fixture) gets the prototype once and keeps everything else;
- he keeps it after leaving the club, and nobody else gets it;
- results unchanged: a career played with and without the identity gives the same state;
- missing or damaged packs fall back to his own look;
- asset loading: every file exists, is WebP where expected and within its size budget; the head
  morphs exist in the athlete model; the renderer, portraits and cache reference the files;
- import check: good and bad PNG, JPEG, GLB and glTF files, the size limit, and the game's own model.

Browser checks (headless Chrome, recorded in the pictures): the identity survived an autosave and a
page reload; he was in the starting XI; the Studio import showed a checked photo, refused a fake
PNG and kept his look for a GLB with no profile.

## Pictures (`docs/evidence/round4/`)

1. `01-photo-vs-3d-head.jpg`: the photo beside the fitted head at 0°, −46°, −90° and 30° (offline render).
2. `02-card-and-profile.jpg`, `03-card-after-reload.jpg`: his card with the photo portrait, before and after a reload.
3. `04-studio-face.jpg`, `05-studio-body.jpg`: the Player Studio.
4. `06-match-close-a.jpg`, `07-match-close-c.jpg`, `08-match-wide.jpg`: in a match.
5. `09-studio-import-check.jpg`: a photo checked, and a fake file refused.
6. `10-squad.jpg`: the squad screen.

## Limits (honest)

- **Not full photorealism.** It is the game's head with a projected photo. Up close the skin looks
  a little rough and older than the photo, and lighting in the game differs from the photo's.
- **One low-resolution three-quarter photo** (a 240 px face). The far side of his face is a mirror
  of the near side, and depth (nose, lips, heritage) is partly judged by eye, not measured.
- **Hair** is painted on the texture as a close crop. There is a hard edge at the hairline on the
  far side, and the side view shows a seam behind the ear.
- **The goatee** in the photo barely shows on the 3D head.
- **The card portrait** is the photo with the shirt recoloured; the club crest and collar are not redrawn.
- **The body** is the game's athlete in his own height and build; only the skin tone follows the photo.
- **Imports do not create new identities in the game.** A photo is checked and shown; making a new
  pack is the offline pipeline, then a code change to `src/identity/packs.js`.
- **60 FPS was not measured** on real hardware (see Performance).
- No other players were given identities, as asked, until this prototype passes your inspection.

## Next steps (if the prototype is approved)

- A frontal, higher-resolution photo per player would remove the mirror and most of the guessing.
- Per-player hair meshes matched to the photo, and a beard layer on the texture.
- A Studio action to assign or remove an identity pack.
- Then packs for more players, one at a time, each checked by eye.
