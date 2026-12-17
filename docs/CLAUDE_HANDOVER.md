# Claude handover: The Gaffer

*Updated 2026-11-30 (matchday interface refresh). Live at <https://moniversity23.github.io/manager/> (GitHub Pages, from `main`
through `.github/workflows/pages.yml`).*

## Architecture
* **Engine (authoritative), Node CommonJS:**
  * `src/engine/matchEngine.js` decides results. The manager's own match runs in five-minute
    segments, other matches in fifteen.
  * `src/engine/timeline.js` gives a second-by-second action timeline with its own random stream.
  * Seasons, transfers, finance and the other engines are also in `src/engine/`.
  * The world is `src/index.js` (`GameWorld`).
* **API:** `src/api.js` (every endpoint, transport-free). `src/server.js` serves it over HTTP;
  `src/webEngine.js` runs it in a Web Worker, built into `public/engine.worker.js` by
  `scripts/build-web.js`. Offline saves go to IndexedDB.
* **UI:** `public/index.html` is a single file containing:
  * the menu of 7 hubs with tabs (`HUBS`, `hubTabs`);
  * the screens, including the matchday dashboard with fixture, club marks, recent form and action centre;
  * the match view's simulation (`stepPositions`, `simPass`, `simShoot`, `chanceShown`);
  * live match management (`openLivePanel`, `spliceLive`, `finishLive`).
* **3D:** `public/match3d.js` (three.js r170 vendored in `public/vendor`). It provides:
  * one shared renderer;
  * `warmUp` and `prepare` for shaders;
  * view reuse across halves (`attach`, `rebind`);
  * mocap players (`makeFootballer`, `animateFootballer`);
  * the Studio and award views;
  * athletes (`loadAthleteSet`, `athleteFor`, `athleteRecipe`, `makeAthlete`): every footballer,
    from `public/models/athletes/` (match detail on the pitch, full detail in the Studio and award
    ceremonies), with the mannequin as the fallback;
  * the athlete lab (`athleteLab`, page `public/dev/athletes.html`).
* **Animation pipeline:** `scripts/anim/` (`glb.js`, `inspect.js`, `extract-ara.js`, `retarget.js`,
  `build-footballer.js`), producing `public/models/footballer.glb` and `footballer-anims.json`
  (61 clips).
* **Player Studio:** `studio/` → `public/studio/`, `src/studio/*`, `public/appearance.js`.
* **Character pipeline (build time):** `tools/character-pipeline/` (its own `npm install`). It turns
  Ara 3D Gen exports into the athletes (and the earlier close-up bodies); see its README.
* **Sound:**
  * `public/sound.js` plays the recorded ground: CC0 recordings in `public/audio/stadium/`, built by
    `tools/stadium-audio/`. The Web Audio synthesis is the fallback.
  * `public/commentary.js` plays the recorded commentator from `public/audio/commentary/`, recorded
    with Kokoro by `tools/commentary/`; device speech is an option.
  * See `docs/AUDIO.md`.
* **Portraits:** `public/portraits.js` with `renderPortrait` in `match3d.js`. Each player's own
  athlete is rendered head and shoulders, cached in IndexedDB.

## Completed in this release
See `docs/INTEGRATION_CHANGELOG.md`. In short:
* **Round 4 (2026-12-17), photo identity prototype:** see `docs/ROUND4_PHOTO_IDENTITY_REPORT.md`.
  `src/identity/` (record, packs, `ensurePrototype` once per career via `flags.identityProto`),
  applied last in `mergeForRenderer`. Pack `proto-01` in `public/identities/proto-01/`. 3D:
  `athleteIdentitySkin` and `ATH_ID_FAILED` in `public/match3d.js`. Card photo: `photoPortrait` in
  `public/portraits.js` (`VERSION` `p6`). Import check `public/asset-import.js` in the Studio.
  Cache v43. Build tools in `tools/character-pipeline/identity/`. Tests: `test/identity.test.js`.
* **Round 3 (2026-12-17), photoreal player identity:** see `docs/ROUND3_PLAYER_IDENTITY_REPORT.md`.
  Strand-shaded hair on every hairstyle (`athleteHairMaterial`), full-scalp dreadlocks
  (`dreadsGeometry`, `dreadsMaterial`), neck and collar fixes (`closeNeckHoles`; skin detail starts
  at the head), portrait `VERSION` `p5`, cache v42. Player Studio "Edit his own look here" saves
  only what changed over a squad player's own look (`studio/js/app.js`: `openOwn`, `saveOwn`;
  edit `studio/`, the build copies it to `public/studio/`). `__m3dFocus` / `__m3dFocusYaw` are test
  hooks that frame one player in a match. Offline Cycles reference render of a Studio export:
  `tools/character-pipeline/blender/render_portrait.py`.
* **Round 2 (2026-12-17):** view picker under Continue (the way back from Instant result); 3D
  portraits in every view mode with a photo finish, clean collar and lips, restored skin sheen, and
  the MakeHuman text removed from the skin atlases (portrait `VERSION` `p4`); assistant's transfer
  shortlist and fit line per player; coach's training report with one-tap plans; "The race" card.
  The owner's two directives are merged in `docs/REALISM_DIRECTIVE_MERGED.md`. Cache
  `gaffer-shell-v41`.
* **Realism and engagement upgrade (2026-12-17):**
  * faces: a skin depth map baked in Blender from the athlete base (`tools/character-pipeline/blender/`,
    `public/models/athletes/skin-detail.webp`, full athletes only), pore-level shine, glossier dark
    skin, finer beards; portrait `VERSION` is `p3`;
  * stadium: a cloud sky with the sun's glow (stars at night, grey decks in rain and snow), parkland,
    streets and a town skyline round the ground, clad outer walls, closed corners, ribbed roofs;
  * dashboard: the manager's level (experience from the permanent record, `_careerLevel`) and the
    assistant's scouting report on the next opponent with a suggested approach (`_scoutReport`, read
    only); the full-time report adds the assistant's analysis;
  * fixes: the title logo's gradient text, "4th tier" in place of "Div 4", initials where two players
    share a surname, and the contract decision's age and rating spelled out.
  No save or simulation fields changed. The UI shell cache is now `gaffer-shell-v40`.
* **Matchday interface refresh (2026-11-30):** the dashboard leads with the next fixture, uses generated
  club marks and recent form, and keeps the table, decisions, inbox and XI visible below. The green
  matchday theme and touch-sized controls carry through navigation and the broadcast match HUD. No save
  or simulation fields changed. The UI shell cache is now `gaffer-shell-v34` (2026-12-03).
* **Realism milestone (2026-11-28, section 15; evidence in `docs/evidence/m15/`):**
  * athletes stand upright (the rebind keeps the animation's rest), with photographic skins by
    heritage and age, four eye colours, image-based light and fuller beards;
  * portraits are rendered from each player's athlete; the server sends the renderer's look, so
    Studio changes show everywhere;
  * gaits are phase-locked and warped to footballers' strides and cadence, with trunk posture;
  * the dribble rolls with friction, touches are planned at the foot, and the 3D stride lines up so
    the boot meets the ball;
  * a recorded British male commentator (Kokoro, offline) and a recorded CC0 ground with event
    reactions;
  * the service worker installs again (duplicate file list fixed); Install App button and per-browser
    help; update notice.
* **Athletes, dribbling, sound, Lineup and cards (2026-11-28, section 14):**
  * every footballer is an athlete: one base with 37 shape targets (face, heritage, build, age),
    11 modelled hairstyles, beards and keeper gloves; his look gives him a face and build of his own;
  * the ball is dribbled ahead of the carrier in touches;
  * sound unlocks on the first tap, survives a hidden tab, and has a phone-speaker EQ;
  * the Lineup is a formation pitch of compact cards (overall rating, suitability apart) with
    select-and-exchange; the match board uses the same pitch and cards; cards are smaller.
* **Match board, cards, ball, camera and athletes (2026-11-27, section 13):**
  * a DLS-inspired substitution board (pitch, bench, out/in, preview, swaps) in pause and half-time;
  * mentality, pressing, passing and player instructions; instructions now saved;
  * player cards with roles, a brighter palette, free agents in their own tab;
  * ball drag, bounces, driven passes, spin and visibility;
  * a closer Broadcast camera with lead and adaptive zoom;
  * realistic athletes on the pitch with their own hairstyles (Settings → Players in matches).
* **Realistic close-up bodies (2026-11-26):**
  * four Ara 3D Gen bodies, optimised to about 12,100 triangles, 4 materials and 0.54 MB, on the
    game skeleton;
  * shown in the Player Studio and award ceremonies, with a "Close-up body" choice in the Studio and
    an on/off setting;
  * Ara's empty morph-target pack on Windows found and fixed (in the lab).
* **Changes while paused:** style, formation, instructions and substitutions, applied from the
  next five-minute mark; three in-play substitution windows.
* **No more wait at the start of each half:** shared renderer, shader warm-up, view reused at
  half-time, rest of the week simulated after full time.
* **Skip removed.**
* **Free agents** have their own tab in Transfers.
* **23 football clips from Ara 3D Gen**, retargeted and proven, used by every player.
* **The view follows the timeline more closely:** one chance at a time; the keeper reads saves and
  watches wide shots.
* **Menu:** 26 entries became 7 hubs with tabs; a simpler Home.
* **Docs:**
  * `REFERENCE_PROJECT_COMPARISON.md`;
  * `PLAYER_STUDIO_INTEGRATION_AUDIT.md`;
  * `MATCH_REALISM_UPGRADE_PLAN.md`;
  * `ASSET_AND_LICENCE_REGISTER.md`;
  * `INTEGRATION_CHANGELOG.md`;
  * this file.

## Outstanding
* Dreadlocks cost about 17,000 triangles per player (a whole athlete is about 20,000); a lighter
  version for match players far from the camera would help phones.
* About one header chance in six is still struck with the foot (it starts while the other side has
  the ball). Keepers now throw or roll the ball out after a catch.
* Photo identities: only the prototype `proto-01` exists, by request, until the owner approves it.
  Limits (mirrored far side, hairline edge, faint goatee, 60 FPS unmeasured) are in the Round 4 report.
* **Athletes:**
  * MakeHuman-based (photographic skins, modelled hair), not hand-sculpted; faces vary within
    MakeHuman's range. Hairlines of the short styles are cut-outs (soft only with antialiasing).
  * No tattoos, headbands or sleeves. Beards are shells (fuller now) rather than strands.
  * The dribble's leg reach is an overlay on the run, not a dedicated dribbling clip.
  * Portraits use the club's default home kit (a Studio-designed kit shows in matches, not yet in
    portraits).
  * Only male athletes. Fingers differ from Ara's by about 15 mm (held poses).
  * The four close-up bodies (`public/models/bodies/`, 2.2 MB) are no longer loaded; deleting them is
    left to the owner.
* Real-phone frame rate, first-half start on a real GPU, and sound on a real Android or iOS device
  (and as an installed app) are unmeasured. Headless Chrome on this machine renders in software;
  sound was checked there with phone emulation. `docs/AUDIO.md` has a checklist for real phones.
* The commentary library is about 7 MB. The installed app prefetches it for offline play; a
  browser user streams what a match needs.
* The soak test's 400 ms/week limit fails when the whole suite runs in parallel on this 4-core
  machine. Run alone it passes (341 ms/week).

## Run and test
```
npm install
npm test                  # build-web + ESLint + Vitest (about 4 minutes)
npx vitest run test/soak.test.js   # alone, for the timing limit
npm start                 # server mode on PORT (unset MONGODB_URI locally; .env points at a remote DB)
python -m http.server 3157 --directory public   # the GitHub Pages setup (offline engine in a worker)
node scripts/anim/build-footballer.js            # rebuild the model and clips (fails if a retarget is > 1° off)
node scripts/anim/extract-ara.js [file.glb]      # only when the Ara source clips must be refreshed
cd tools/character-pipeline && npm install && node athletes/variants.mjs && node athletes/build-athletes.mjs && node athletes/build-athletes.mjs --lod match   # rebuild the athletes
cd tools/character-pipeline && node build-bodies.mjs [--export]   # the earlier close-up bodies
```
* **Browser checks** were driven over the Chrome DevTools protocol, including:
  * a frame-by-frame audit that every shot, dive, goal and substitution on screen matches an engine
    event;
  * pausing and changing players;
  * half-start timing;
  * screenshots of every hub on desktop and phone.
* **Deploy:** push `main`; the Pages workflow builds, lints and uploads `public/`. Bump `CACHE` in
  `public/sw.js` when shipped files change (now `gaffer-shell-v41`).
* **Audio builds** (Python 3.12 with kokoro-onnx, soundfile and numpy, in a venv outside git):
  `tools/commentary/README.md` and `tools/stadium-audio/README.md`.

## Rules that still apply
* Never let the view or physics decide an outcome. Keep results deterministic, and keep saves and
  player identities compatible.
* Assets: commercial-use licences only, registered before use. Nothing from SoccerDribble (no
  licence from its author). No real clubs' crests, kits or players.
* `FOOTBALL-RALISM-LAB/`, `.vscode/`, `public/image/` (the owner's DLS and real-player reference
  pictures: reference only, never assets) and the master prompt file stay out of git.
* No photographs of real players; generated faces are not anyone's likeness.
