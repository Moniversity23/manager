# Integration changelog: reference projects, live match, UI and athletes (2026-11-24 to 2026-11-28)

Each entry: what was there before, what changed, the files, why, the tests, and the result.

## 1. Changes while the match is paused (in-match management)
* **Before:** tactics, shape and substitutions could only be changed at half-time. Pause only stopped
  the clock.
* **Change:**
  * Pause opens a panel with style, formation, the three instruction sliders and substitutions.
  * The engine plays the manager's own match in five-minute segments and keeps a snapshot at each
    mark: the match, the world's random state, and the fitness and injuries of both squads.
  * `liveChange` restores the next mark, applies the decisions and replays the rest of the half.
  * In-play substitutions use one of three windows.
  * The second half stays open until full time: `liveResume`, then `liveFinish`. The rest of the
    week then plays in the background while the full-time report is read.
* **Files:**
  * `src/engine/matchEngine.js`: `segmentsOf`, `playRange`; `applyHalftime` takes a minute;
    `playSecondHalf(from)`.
  * `src/index.js`: `_liveCtx`, `_liveMark`, `liveState`, `liveChange`, `liveResume`,
    `liveFinish`, `_sideView`, `_afterFirstHalf`.
  * `src/api.js`: `/api/match/state`, `/api/match/change`, `/api/match/finish`, and
    `/api/match/resume` with `live: true`. The old resume behaviour is kept for other callers.
  * `public/index.html`: the pause panel, `spliceLive`, `applyLiveShape`, `finishLive`.
* **Tests:** `test/live-match.test.js` (6, new). It checks:
  * marks every five minutes;
  * nothing already played changes;
  * same changes, same world;
  * the second half can be changed;
  * no changes after the last mark;
  * three windows;
  * goal and card rates equal to 15-minute segments.

  Existing tests still pass: interactive play equals headless play, and the timeline never changes
  results.
* **Browser check:**
  * paused at 12' and the panel showed "Changes take effect at 15'";
  * the substitution appeared at 15' and the new formation was applied;
  * a second-half change worked;
  * full time, then the week completed.

## 2. The wait at the start of each half
* **Before:** each half built a new WebGL renderer, stadium and 22 players. The first frame then
  compiled every shader and uploaded every texture: 10–13 s in headless Chrome. The second half
  also waited for the whole rest of the week to be simulated.
* **Change:**
  * One shared renderer per session (compiled programs are kept between matches).
  * `warmUp()` compiles the match shaders while the week is simulated.
  * `prepare()` compiles and uploads before the first frame.
  * The first half's view is kept through half-time and reused (`attach`, `rebind`).
  * The rest of the week is simulated after full time, not before the second half.
  * Fixed a pre-existing bug: a frame stamped before the view started could run the clock
    backwards.
* **Files:** `public/match3d.js`, `public/index.html` (`start3D`, `keep3D`, `drop3D`, `viewTick`).
* **Measured (headless Chrome, software rendering):**
  * second half from "resume" to the clock moving: about 20 s → 0.7–1.5 s;
  * first frame of the second half: 10 s → 0.04 s.

  The first half on this machine is dominated by software texture uploads. On a real GPU these
  take milliseconds; real-device timing was not measured.

* **Found on production and fixed (follow-up commit):** the warm-up and the match share one renderer. When the warm-up finished after the match view had started (slower network), its clean-up removed the shared canvas and the match played with a blank 3D view. Each view now claims the renderer when it draws (canvas, size, pixel ratio, shadows) and removes the canvas only if it still owns it. Reproduced locally by forcing a warm-up during a match: the match keeps rendering.

## 3. Skip removed
* `Skip ⏭` removed from the match controls. Tapping the intro or a replay still skips that
  cinematic only.

## 4. Free agents out of the transfer list
* **Before:** the Transfers list mixed free agents with players at other clubs.
* **Change:** two tabs, **At other clubs** (default) and **Free agents**. Signing free agents still
  works from their tab.
* **File:** `public/index.html` (`rTransfers`, `marketView`).

## 5. Football clips from Ara 3D Gen, retargeted
* **Before:** 38 Mesh2Motion clips. Kicks, the keeper's catch and punch, and the standing tackle were
  stand-ins: kickFront/kickSide, block, and a side-kick.
* **Change:**
  * `scripts/anim/extract-ara.js` copies 23 football clips from an Ara export into
    `assets/animations/source/ara3dgen/` (577 KB).
  * `scripts/anim/retarget.js` transfers them onto the Gaffer skeleton: world-space rotation
    transfer with rest-pose alignment (Ara rests in an A-pose, the Gaffer in a T-pose), hips scaled
    by leg length.
  * `build-footballer.js` adds them and fails the build if any limb is more than 1° off.
  * `match3d.js` uses them for:
    * shots, driven passes and inside-foot passes;
    * the first touch and chest control;
    * headers and jumping headers;
    * standing and slide tackles;
    * the keeper's set, catch, punch, dives and low dives;
    * throw-ins;
    * a new celebration.

    Each clip is started so its contact frame meets the ball.
* **Files:** the three scripts above, `public/models/footballer-anims.json` (826 KB → 1.4 MB, 38 →
  61 clips), `public/match3d.js`, `public/index.html`, `studio/js/app.js` (Animation tab lists 43
  clips).
* **Tests:** `test/anim-retarget.test.js` (5, new). It checks:
  * every joint is mapped;
  * clips only use the Gaffer skeleton;
  * every shipped clip is within 1° per limb, frame by frame (worst 0.29°);
  * kicks reach the ball in front of the body at contact;
  * the original clips are kept.
* **Browser check:**
  * The new clips were seen playing in matches. The animation log recorded shots, both kinds of
    pass, keeper dives (high and low), catch and punch, and standing and slide tackles. First touch,
    chest control and throw-in fired when forced. Kick timing was within −0.06 to +0.02 s.
  * Animation-lab screenshots showed natural dives and stances on the Gaffer model.

## 6. The view follows the timeline more closely
* **Before:**
  * Two chances in the same minute collided. The second shot cut the celebration short, and in one
    audited match the ball sat in the net with no goal.
  * Keepers dived at every shot, even ones going well wide.
  * The save type was random.
* **Change:**
  * `chanceShown()`: one chance at a time; the clock holds until the shot has been struck and the
    ball has arrived.
  * The keeper reads the timeline's SAVE (catch, parry or dive), watches shots that are well wide
    or over, dives low or high by shot height, and keeps his side for the whole dive.
* **Browser audit (all events cross-checked every frame):**
  * before: 3 matches, 16 frames of "ball in the net with no goal";
  * after: 9 matches in 3 careers, 0 problems;
  * 110 shots and 110 keeper reactions, each tied to an engine shot or goal;
  * 11 goals celebrated;
  * every substitution reflected.

## 7. UI simplicity redesign
* **Before:** a 26-entry menu in 7 groups. Home showed the next match twice and had two Play
  buttons.
* **Change:**
  * The menu is 7 hubs: Home, Team, Matches, Transfers, Club, World, Game.
  * Each hub's screens are tabs across the top.
  * Home has one next-match block with Line-up, Tactics and Last match links.
  * The floating Play button is hidden on Home on desktop (the hero has it). The phone bottom bar
    is unchanged.
* **File:** `public/index.html` (`HUBS`, `buildNav`, `hubTabs`, `renderSection`, `heroCard`, CSS).
* **Checked:** desktop and phone (390 × 844) screenshots; no undefined, NaN or [object Object] text
  on the screens checked; `test/ui.test.js` and `test/client.test.js` pass.

## 8. Housekeeping
* Service worker cache `gaffer-shell-v19`.
* Asset registers updated (Ara clips; the SoccerDribble rejection).
* Two unused variables removed from `test/studio-api.test.js` (lint warnings).

## 9. Header shots and the keeper's distribution (follow-up)
* **Before:** the timeline marks about 15% of shots as headers, but the view always struck them
  with the foot. After a catch the keeper put the ball down and kicked it.
* **Change:**
  * For a header the scorer gets a cross. When time is short the ball goes straight to him; if he
    already has it he lays it off wide first. The cross lands about half a second before the shot,
    and a late chance holds the clock briefly, as `chanceShown` does.
  * The header leaves from the height the cross arrived at, with `headerA` or `headerJump` timed
    to meet the ball.
  * A keeper who caught the ball keeps it in his hands, then rolls it (`gkRoll`) to a team-mate
    within about 20 m, throws it (`gkThrow`) further, or kicks it long. The choice follows the
    timeline's next pass from him.
* **Checked in the browser:**
  * 9 matches in 3 careers: 10 of the last 12 header chances were shown as headers (0 of 18
    before), keepers threw and rolled the ball out, and still 0 accuracy problems;
  * the 3D clip log shows `headerA`, `headerJump`, `gkThrow` and `gkRoll` playing.
* **Fixed along the way:** the throw-in and keeper-throw windows could outlast their clips and
  replay the release. A keeper whose side lost the ball before he released it no longer mimes a
  throw.

## 10. Movement off the ball, the keeper's angle, and the last header cases (follow-up)
* **Support runs:** the timeline's next receiver moves into the space his pass goes to before it is
  played, and the nearest defender tracks him goal-side.
* **Crosses:** on a cross or a header chance, two more attackers attack the near and far post and
  defenders pick each of them up goal-side. Frozen mid-cross in 3D: 2 attackers and 4 defenders were
  in the box.
* **The keeper narrows the angle:** he comes off his line (at most 6 m) and across with the ball as it
  enters his third.
* **Header chances that run out of time before the cross** get one extension (the clock holds as in
  `chanceShown`): a lay-off if the scorer has the ball, or the cross.
* **Stricter audit (9 matches, 3 careers):**
  * every one of the 124 engine shots and goals was visibly struck before being recorded;
  * 0 problems;
  * 13 of 16 header chances were shown as headers.

## 11. Phones, and what a full match costs to draw (follow-up)
* **All 25 screens checked at 390 × 844:** no undefined, NaN or [object Object] text, and nothing
  wider than the screen. The tab strips scroll sideways.
* **On phones** the bottom bar already holds Play and More. The hero's Play button and the top bar's
  menu button only repeated them, so they are hidden there, and the top bar keeps balance and
  position next to Back.
* **Measured, a full 3D match (22 players, referee, stadium):**
  * about 270 draw calls and 385,000 triangles per frame (shadow passes included);
  * 17–21 shader programs and 235 small textures (64–256 px each, about 25 MB of GPU memory).

  These are within what mid-range phones draw. Without a GPU here the frame rate cannot be judged
  (software rendering gives 1–2 fps), so no further optimisation was made blind. The automatic
  quality setting already picks "low" on touch devices, small screens and devices with 4 GB of
  memory or less.

## 12. Realistic close-up bodies: Ara 3D Gen, optimised (2026-11-26)
**Before:**
* The Player Studio and award ceremonies drew the classic Mesh2Motion figure: 30 meshes and 18,477
  triangles in the Studio.
* Ara 3D Gen bodies had been evaluated and rejected at 29.8 MB each.
* Every Ara body came out with the same androgynous build, because Ara's morph-target pack was empty
  on Windows.

**Changed:**
* **Ara's Windows bug:** fixed in the lab copy, outside this repository. Target keys were built with
  backslashes and looked up with slashes.
* **New `tools/character-pipeline/`:** glTF Transform 4.5, meshoptimizer 1.3 and sharp 0.35; build
  time only. Four male recipes (light, brown, dark skin, East Asian) and a female test body.
* **Per body:**
  * the kit and boots are simplified;
  * the skin under the kit is cut away along a line 1.2 cm inside its edges, so the arm cannot come
    through the sleeve when it is raised;
  * the mesh is rebound onto the game's skeleton (every one of the 61 clips works);
  * 16 materials become 4 (WebP atlases);
  * attributes are quantised.
* **Results:** 12,072–12,267 triangles, 4 materials, 0.53–0.56 MB per body, from 2.5 MB (or 29.8 MB
  for the earlier Kofi export).
* **Checked on the CPU against Ara's own skeleton and clips:**
  * at rest: mean 0.27–0.31 mm;
  * in 16 moments of 7 clips: mean 1.9–2.0 mm, 95% under 5.7 mm;
  * skin under the kit is counted on its own.
* **`public/match3d.js`:**
  * `bodyFor` and `chooseBody`, with `makeBodyFootballer` and a kit shader for club colours and
    patterns;
  * `shapeBody` taken out of `makeFootballer` (same code, now shared);
  * the Studio and award views use the body when it has loaded, and the classic figure until then
    or on any failure;
  * the Studio fetches nothing until a look is set;
  * an award ceremony waits at most 6 s for the body (a slow connection gets the classic figure);
  * a Studio .glb export of a realistic body carries the club colours in its vertex colours.
* **Studio:** a "Close-up body" choice (`baseBody`: Automatic, one of the four, or Classic), saved in
  the profile. `assetId` was left as it is (it is the library link).
* **Settings:** "Close-ups": realistic bodies on or off.
* **East Asian bodies:** nationality and nation give an East Asian hint (Japan, Korea, China).

**Not changed:** the 22 players on the pitch, match results, the save format beyond one optional
appearance field, and every API.

**Files:**
* `tools/character-pipeline/*`;
* `public/models/bodies/*` and `assets/characters/build-report.json`;
* `public/match3d.js`, `public/appearance.js` and `public/index.html`;
* `studio/js/app.js` (and `public/studio/js/app.js`);
* `src/studio/profileSchema.js` and `src/studio/appearanceService.js`;
* `test/character-bodies.test.js`;
* the licence registers.

**Tests:**
* `test/character-bodies.test.js` (7):
  * the shipped bodies, their skeleton, materials and extensions;
  * the build report, with a passed deformation check and every hidden skin vertex found;
  * the profile field;
  * the look mapping;
  * identity through save, reload and transfer;
  * the East Asian hint.
* **Browser:**
  * four profiles: faces, kits (plain, stripes, hoops), idle, shot, dive, sprint, celebration, and the
    throw-in for every body;
  * the female body before and after the morph-target fix;
  * the award ceremony: realistic, classic setting, and a failed load falling back to the classic
    figure;
  * Studio save, reload and reopen;
  * the Studio export loaded back with GLTFLoader;
  * a 3D match: no body files requested, and the figures unchanged.

## 13. Match board, tactics, player cards, ball, camera and athletes (2026-11-27)
**Interface:**
* **Free agents:** the Transfers screen lists only deals with other clubs. Free agents have their
  own tab in the Transfers hub (Transfers · Free agents · Scouting), with a message when there are
  none. Nothing about signing them changed, and no transactions are created by looking at them.
* **Skip:** stays removed (section 3). Speed buttons remain.
* **Player cards:** the Squad screen opens on cards (Cards · List · Season stats); the player profile
  has a large card. A card shows the rating (its colour is the tier: bronze, silver, gold, elite,
  icon), position, nation, portrait, name, role and six key numbers (pace, shooting, passing,
  dribbling, defending, physical), age, condition and potential. The role (for example "Target
  striker" or "Ball-winning midfielder") is the archetype for his position whose key attributes are
  his own strongest. Nothing new is invented and no rating changes.
* **Look:** a brighter "stadium night" palette for the default theme, rounder cards with depth, pill
  tabs, clearer buttons. The light theme is unchanged.

**The match board (pause and half-time), DLS-inspired:**
* **Substitutions tab:** your team on a pitch in its formation (each line left to right) with the
  bench beside it, or below it on phones. Tap the player to take off (OUT), then a substitute (or the
  substitute first). The bench is sorted by how well each fits the outgoing position. The preview
  shows both players, the substitute's rating there and a warning when he is weaker. Then Confirm or
  Cancel; "Compare all" opens the detailed comparison.
* **Positions:** a substitute takes the outgoing player's position, so the formation is kept.
  "⇄ Move positions" swaps two outfield players (engine decision `swaps`).
* **Limits:** substitutions and windows left are shown and enforced. Injured players cannot come on,
  nobody comes back on, and the goalkeeper cannot be swapped.
* **Tactics tab:** style, formation and six sliders: mentality, pressing, defensive line, width,
  passing and tempo.
* **Players tab:** player instructions: shoot on sight, create chances, get forward, stay back.
* **Apply:** changes are applied by the engine at the next five-minute mark, and the toast says when.
  The 3D view swaps the figures when the substitution happens.

**Engine (all deterministic; neutral settings give exactly the old results):**
* **New instructions:** `mentality`, `press` and `passing` (0–100, 50 = no change) in
  `instrMods`.
* **Player instructions:** `PLAYER_INSTRUCTIONS` change the weights of the shooter and assister
  draws the engine already makes, never the number of chances.
* **Position swaps:** `swaps` in `applyHalftime`.
* **Saving:** club instructions and player instructions are now saved with the career (before this
  they went back to normal whenever a career was reloaded).
* **Speed and identical results:** neutral instructions (every AI club, and most of yours) skip the
  instruction work. Measured on 24 weeks, alternating with the previous engine, the median week
  took 296–304 ms against 298–303 ms. After 12 weeks every league table, every player's goals,
  assists, appearances and fitness, and every club's balance match the previous engine exactly.

**Ball and camera:**
* **Ball flight:** lofted balls slow in the air, long balls bounce twice, and a new driven pass
  skims the grass. Spin follows the flight: backspin on lofted passes, sidespin on curl.
* **Ball visibility:** the ball is 1.7× real size (was 2.2×), with a dark outline and a slight glow.
* **Broadcast camera:** about a quarter closer and lower; it leads the ball and adapts its zoom
  slowly. The old view is kept as "Standard".

**Athletes:** the optimised Ara bodies play in matches, each with his own hairstyle, build, skin
tone and kit (see the integration audit), with the mannequins as the fallback and a setting. A body
that fails to download only affects the players who would wear it.

**Half starts (measured, headless Chrome, software rendering):**
* Second half: the engine's reply took 0.95 s, the 3D view was rebuilt in 0.47 s, and the clock ran
  2.1 s after Resume, the same with athletes or mannequins. In Node the engine's resume takes 82 ms.
* First half: 29.5 s from Play. This includes simulating the rest of the week's first matches and,
  on a first match, loading the players, bodies and shaders in software.
* No further change was made, because a real GPU is needed to tell the rest apart from the slow
  software rendering.

**Files:**
* `public/index.html`: board, cards, theme, free-agents tab, camera names, settings, driven pass.
* `public/match3d.js`: camera, ball, `loadBodySet`, athletes, hair fitting.
* `public/ball.js`.
* `src/engine/matchEngine.js`, `src/engine/timeline.js`, `src/api.js`, `src/index.js` and
  `src/models.js`.
* Tests: `test/tactics-extra.test.js` (new), `test/ball.test.js` and `test/instructions.test.js`.

## 14. Athletes with faces, dribbling, sound, Lineup and cards (2026-11-28)

**Footballers (priority 1).** Every footballer is now an athlete: in matches, in the Player Studio
and at award ceremonies. Details are in `PLAYER_STUDIO_INTEGRATION_AUDIT.md`.
* **One base, shape targets:** one base footballer from Ara 3D Gen (MakeHuman CC0 data) with 37 shape
  targets: 28 face features (head shape and width, jaw, chin, cheekbones, brow, forehead, nose width,
  length and hump, mouth width, lips, eye size and spacing, ears), 3 heritages and 2 ages (the face
  only), and 4 builds (muscular, lean, heavy, slim).
* **Hair and kit:** 11 modelled hairstyles (eight MakeHuman styles, and Ara's cornrows, mohawk and
  buzz). Beards (goatee, short, full, moustache, stubble) are soft-edged layers. Keepers wear gloves.
  The skin texture is stylised and tinted to eight tones.
* **His own identity:** his look sets the weights: the Studio's face sliders when set, otherwise the
  hash of his look. Heritage comes from his nationality or skin tone, and build and age from his own.
  His hairstyle and beard come from his look, with two variants for some styles. The result is the
  same every match.
* **Two levels of detail:**
  * Match: 1.17 MB, about 9,400 triangles plus 1,000–2,200 for the hairstyle.
  * Full (Player Studio, award ceremonies): 1.83 MB, about 16,000 triangles plus hair.
  * Hairstyles are 55–203 KB each and load only when a player in view wears one.
* **In the game:** the weights are baked once per player, so nothing morphs per frame. The mannequin
  with his look is the fallback. The four close-up bodies of section 12 are no longer loaded.
* **Fixed in the pipeline:** sparse 8-bit targets that were stored as zero; heritage and age targets
  that moved the head with the height; garments that did not follow a change of build; a skin texture
  too dark to tint lighter; hair textures that made blond hair look black.
* **Comparison scene:** `public/dev/athletes.html` shows 11 outfield players and 2 keepers, with
  different skins, faces, hairstyles, beards, builds, ages and both kits. Views: front, side, match
  camera, and a grid of faces from the front and side. Add `?classic=1` to see the same players as
  mannequins, and `?lod=match` for the match athlete.
* **Measured** (13 players, shadows): the match athletes need 268 draw calls and 309,420 triangles; the
  mannequins need 805 and 477,920. A real 3D match with athletes: 243 draw calls, about 340,000
  triangles.

**Dribbling (priorities 2 and 3).** The match view draws the dribble as touches:
* **Touches:** the carrier pushes the ball ahead, about every 0.36–0.62 s and longer at pace. It rolls
  out and slows between touches: 0.45 m ahead when walking, about 1.9 m at a sprint.
* **Turns** use a curved touch. A tackled or received ball carries on from where it is.
* **Results unchanged:** it runs after the players move, at any speed, and decides nothing.
  Possession, passes and shots still come from the timeline.
* **Measured** on settled dribbling at 4× speed: the ball behind the carrier in 1.5% of frames (19.4%
  before), with 7 jumps (24 before). At 1× speed: 2.1% of frames, no jumps.
* **Passes and shots:** their trajectories are unchanged from section 13 and covered by
  `ball.test.js`.

**Sound (priority 4).** Every sound is still generated in code, so there are no audio files to check.
See `AUDIO.md`. Fixed:
* **Hidden tab:** hiding the tab while no crowd played used to silence every later match sound. This
  was reproduced on the previous file.
* **Phones:** the first tap now unlocks audio, and any later gesture wakes it after the system
  suspends it. Speech is unlocked by the first gesture too and stops while the tab is hidden.
* **Phone speakers:** they get a high-pass filter and a presence lift, and kicks and drums now have
  mid-range sound.
* **Master volume:** it now changes the commentary and announcer volume at once.

**Lineup and cards (priorities 5–8):**
* **Lineup:**
  * The starting XI stands on a pitch in its formation's own shape. Each player is a compact card:
    overall rating (the big number), slot, a separate suitability mark (✓ natural, ≈ can play there,
    ! out of position) and condition.
  * Tap a player, then another: two starters swap places, a substitute or reserve comes in for a
    starter, or two substitutes swap seats. The preview shows both players' cards with overall
    rating, rating in the new slot and condition. Nothing changes until Confirm. On phones the preview
    stays at the bottom of the screen.
  * Substitutes and the rest of the squad are shown as cards, marked for the selected slot.
  * A formation selector sits above the pitch. Before a match every change is free. During one, a
    notice points to the match board.
* **Match board:** it uses the same pitch and cards. The bench shows each player's overall rating, and
  his suitability for the selected slot appears as text. The preview reads, for example, "35 overall ·
  39 as RW". The detailed chooser also shows overall rating as its big number.
* **Formations** come from one table (`FORMATION_LAYOUT`, `src/utils.js`, sent in the snapshot):
  * a 4-4-2 used to be drawn as 4-2-2-2;
  * in the 3D match, a lone holding midfielder (4-3-3, 4-1-4-1) or lone striker (4-3-3, 4-2-3-1,
    4-1-4-1) stood off-centre and now stands central;
  * the formation was already saved with the career; this is now tested.
* **Cards:** about 15% smaller (grid 152 → 128 px, portrait 78 → 64 px), with every number kept. On
  phones they fit three across, and each number sits over its label.

**Files:**
* `public/match3d.js`: athletes (`athleteRecipe`, `makeAthlete`, `loadAthleteSet`, `athleteFor`,
  `athleteLab`) in matches, Studio and awards.
* `public/index.html`: dribble, Lineup, board, cards, settings and audio wiring.
* `public/sound.js`, `public/commentary.js`, `public/sw.js` (v28), `public/dev/athletes.html`, and
  `studio/js/app.js` (body choice; copied to `public/studio/` by the build).
* `src/utils.js`, `src/index.js` (`formationLayouts`).
* `public/models/athletes/` (25 files, 5.6 MB in all; one match loads about 2 MB).
* `tools/character-pipeline/athletes/` and `optimise.mjs`; `assets/characters/athletes-*.json`.
* Tests: `athletes.test.js` (10), `dribble.test.js` (6), `formation-layout.test.js` (5) and
  `sound.test.js` (5), all new.

## 15. Realism milestone: human footballers, football movement, a recorded commentator and ground, installing the app (2026-11-28)

The milestone report is below. The evidence is in `docs/evidence/m15/` (before/after
screenshots, each labelled, with an index). The other documents were updated too:
* `AUDIO.md`, with the phone-testing checklist;
* `PLAYER_STUDIO_INTEGRATION_AUDIT.md`, with the alternatives evaluated for the characters;
* `MATCH_REALISM_UPGRADE_PLAN.md` and `CLAUDE_HANDOVER.md`;
* the asset register;
* `tools/commentary/README.md` and `tools/stadium-audio/README.md`.

### A. Characters

* **Audit first.** The live site (v28) was inspected in its athlete lab: front, side, faces, the match
  camera and walk/jog/sprint, at 1600 × 900. Found:
  * every athlete leaned back (trunk −3.6°, upper body −1.6°), with the toes lifted off the grass;
  * the heads tilted down;
  * everyone had brown eyes and one stylised skin;
  * beards were patchy.

  The installed app's service worker had never installed (see D).
* **Posture.** The athletes were bound with the Ara bind pose, which left the spine, neck, head, legs
  and feet a few degrees off the animation's own rest. The rebind now keeps the animation's rest
  there (`--spine-rest`, `tools/character-pipeline/optimise.mjs`).
  * Standing: trunk 2.0°, upper body 11° forward.
  * Running (the match's own locomotion, measured on the match athlete): 6°, 12°, 16° and 18°
    forward at 1.3, 3.2, 5.5 and 7.2 m/s.
* **Skin, eyes, light.**
  * Photographic MakeHuman skins (CC0, registered) in six groups (young or 31+; European, African or
    East Asian), tinted to each player's exact tone.
  * A four-eye strip under each skin gives dark brown, light brown, blue and green eyes from the look.
  * Image-based light: three.js `RoomEnvironment` for close-ups and portraits, a procedural stadium
    sky in matches.
  * Skin roughness 0.6: not plastic.
* **Beards.** They are 20% fuller in the middle, still soft at the edges, and black beards are lifted
  towards dark brown so they read as hair.
  * Tried and reverted: a matte material. It turned black beards into masks in the portraits.
  * Grey beards come from the look's `grey` (age), by design.
* **Portraits** replace the drawn faces on every card, in the Lineup, lists and the market (see the
  integration audit).
  * His own athlete, head and shoulders, three-quarter, in studio light and his club's home shirt.
  * Cached by look and kit (memory and IndexedDB), with the drawn face shown until the render is
    ready.
  * The server now sends the renderer's look (with Studio changes) in every player summary, so the
    portrait, the Studio, the Lineup and the match show the same man. A Studio change gives a new
    portrait.
  * Cards keep their size (15% smaller since section 14), the three-across phone layout and OVR
    apart from suitability.
* **Sizes:**
  * Close-up athlete: 2.19 MB (finer head for faces and portraits; 1.83 MB before).
  * Match athlete: 1.17 MB.
  * Skin atlases: 6 × 62–91 KB close-up, 6 × about 20–30 KB in matches.
* **Alternatives** (Blender/Rigify custom base, Mixamo, Rokoko, Rocketbox, modular parts) were
  evaluated on appearance, animation, phone cost, licence, access and effort. Details are in the
  integration audit. The MakeHuman/Ara base with shape targets was kept and improved: CC0, scripted
  and phone-sized. Mixamo and Rokoko need accounts and have their own terms; a sculpted base needs an
  artist.

### B. Movement and ball

* **Gaits.**
  * One stride phase drives every forward gait. It advances by the ground covered over the blended
    gaits' stride, so the planted foot stays put.
  * Each forward clip is placed at that phase (the left foot lands at 0, the right at 0.5).
  * The mocap jog and sprint strides were too long: the legs had to slide or the cadence collapse.
    They are shortened per gait by warping each limb towards its mean pose (`warpClip`).
  * The trunk straightens per gait (the mocap sprint leans like a start) and leans into acceleration.
  * Measured on the match athlete:
    * steps per minute: 111, 152, 205 and 208 at 1.3, 3.2, 5.5 and 7.2 m/s (89–151 before);
    * planted foot drifting along the run: 0.13, 0.20, 0.62 and −0.31 m/s;
    * total slip in any direction: 0.25, 0.97, 1.89 and 1.61 m/s. Before, the old gaits slipped at
      0.9–4.9 m/s, half to three-quarters of the running speed.
* **Dribbling** is physics now (`simDribble`, `public/index.html`).
  * The ball rolls and slows with grass friction (2.6 m/s²).
  * Each touch aims it at where he will be a stride or a few later, at his foot. The time to the next
    touch (T) depends on his pace and the play:

    | Pace or play | T |
    |---|---|
    | Close control | 0.55 s |
    | Jog | 0.62–0.9 s |
    | Running with it | up to 1.6 s, the ball 1–2 m ahead |
    | A turn | 0.45 s, round his side on a curve |
    | A ball behind him | a 0.32 s recovery prod |
  * He plays it when he gets to it: sooner if he would run past it, at most 0.4 s late.
  * At close control the feet alternate; running with it he uses his stronger foot (about one player
    in four is left-footed).
  * Tests: touches within 0.12 s of their plan, the ball at his feet at each touch (never behind him,
    within 0.45 m to the side), the ball only slowing between touches, and the feet as described. Plus
    the earlier six tests (ahead at a walk and a sprint, through a U-turn, at 4×, after a tackle, after
    a pass).
* **The foot on the ball.** The 3D view (`public/match3d.js`) does three things:
  * Lines his stride up with the next touch. The foot that needs the smaller change swings through
    just before it lands, and the cadence changes by 15% at most.
  * Reaches that leg forward from 0.2 s before contact to just after (hip, knee, toes).
  * At contact, draws the ball at that boot: a correction of a few centimetres, never more than 35,
    faded in and out.

  Measured in a 3D match: the contacts were sampled over two match runs in headless Chrome, with drawing switched off by a
  test hook so that the match ran at full rate. 11 contacts were caught at the moment of touch:
  * 8 had the boot within 0.18–0.30 m of the ball before the view's correction (median 0.21 m in the
    second run, in line along the run), which the view closes, so the boot is drawn on the ball;
  * 3 were touches forced 0.4 s late, after the player had slowed, with the ball 1.2–1.4 m ahead. They
    are drawn without contact (a known gap; capping the lead to his run's target broke the sprint
    tests, so it was reverted).

  The animation of a whole 3D match costs 7 ms a frame here (median; 19 ms at the 90th percentile)
  without drawing..
* **Ball.** Passes, shots, bounces, spin and woodwork are unchanged from section 13 (`ball.test.js`).
  The dribble's roll is new.
* **The engine decides everything, as before.** The view and the dribble never change possession or
  an outcome. The new sound and the commentary follow the engine's events.

### C. Audio

* **Commentary.** A recorded, mature British male broadcast voice replaces the device's speech
  synthesis (which was often female or robotic). See `AUDIO.md` and `tools/commentary/README.md`.
  * Recorded once with Kokoro-82M (Apache-2.0, run offline on the CPU): a 60/40 blend of the British
    male styles `bm_george` and `bm_lewis`, faster and lifted for excited lines.
  * 205 original lines (`tools/commentary/lines.mjs`) and 503 surnames (every surname in the name
    pools), each calm and called out: lines 1.68 MB, calm names 2.85 MB, called names 2.57 MB, index 60 KB: 7.1 MB in all. A match fetches
    its lines and both teams' names, about 2.5 MB, mostly from the service worker's cache.
  * Calls are put together from what happened: the name, the line, the situation after a goal, the
    score read the British way, and half- and full-time results.
  * Names are matched with accents forgiven. A renamed player gets a line without a name.
  * The voice is mixed through the same chain as the ground, and the crowd ducks under it.
  * Silence when play is quiet (cooldowns, priorities, stale lines dropped).
  * No service, no connection, no cost per match.
  * The device voice remains a choice. The stadium announcer is a chime and a caption with the
    recorded voice.
* **The ground.** 25 cuts from 20 CC0 Freesound recordings, each registered with its URL, author,
  licence and checksum: 1.4 MB.
  * Two crowd beds crossfading with the danger.
  * Three goal roars and an away end; gasps, "ooh"s, groans, applause, boos and cheers.
  * Real whistles: one blast for kick-off, two for half-time, three for full-time.
  * Ball touches (each dribbling touch too) and kicks.
  * The synthesised ground stays as the fallback per sound.
* **Mixing and controls.** Separate sliders for the crowd, referee, ball and boots, commentary and
  the announcer, under the master volume, plus a voice choice with a test button.
* **Measured** in headless Chrome with phone emulation: with a 390 × 844 touch screen, coarse pointer, one real touch and master
  volume 0.6, all 25 stadium recordings decoded.

  | Check | Result |
  |---|---|
  | Crowd bed (RMS) | 0.022–0.027 |
  | Commentator's goal call | 0.073 mean, 0.17 peak: about 10 dB over the bed; three recordings: call, name, situation |
  | Goal roar peak | 0.096 |
  | Whistle peak | 0.19 (0.25 before rebalancing, louder than the voice) |
  | Shot peak | 0.033 |
  | Crowd slider at 0 | 0 |
  | Master at 0 | 0 |
  | Pause / resume | suspended / running |.

### D. Installation (PWA)

* **The service worker never installed on the live site.** Its file list named the same file twice,
  and `Cache.addAll` rejects duplicates, so the install failed every time. There was no offline
  cache and no installed-app behaviour.
  * Now the list is de-duplicated and each file is cached on its own: a missing optional file no
    longer fails the install, a missing core file does.
  * Each update reaches the open app, which says so ("The Gaffer has been updated").
  * Settings → "The app" shows how it is running (browser or installed app), whether it plays
    offline, and the version, with **Check for updates**.
* **Install button.** It sits in the sidebar and in Settings and is shown whenever the app is not
  already installed.
  * Where the browser offers installation (`beforeinstallprompt`: Chrome, Edge, Samsung Internet), it
    opens the browser's own prompt.
  * Elsewhere it opens a help panel for that browser: iOS Safari (Share → Add to Home Screen), iOS in
    another browser (open in Safari), in-app browsers (open in the real browser), Firefox (menu →
    Install, or Add to Home screen), and desktop.
  * The panel explains that an installed app opens in its own window and plays offline, while a
    shortcut only opens the site.
  * It never promises an APK.
* **Paths.** The manifest uses relative `id`, `start_url` (`./?source=pwa`) and `scope` (`./`), so it
  installs under `/manager/` on GitHub Pages. Checked locally and on the live site: 
  * **Locally**, in Chrome with phone emulation: no manifest errors, no installability errors, the
    service worker active and controlling the page, and both Install buttons present.
  * **Live**: see F..

### E. Testing

| Check | Result |
|---|---|
| Build (`scripts/build-web.js`) and ESLint | **Passed** (one existing warning, in `tactics-extra.test.js`) |
| Vitest, full run (`npm test`) | **187 of 188 passed.** The one failure is the soak's speed limit under parallel load (517 ms/week against 400), as in sections 12–14 |
| `soak.test.js` alone | **Passed:** median 338 ms/week, mean 369 (limit 400). Sections 12–14 measured 336–354 alone, so this is machine contention, not a regression |
| New and changed tests: `commentary.test.js` (8, new), `sound.test.js` (10, five new), `dribble.test.js` (9, three new), `athletes.test.js` (size limit 2.3 MB for the finer close-up head) | **Passed** |
| Browser, athlete lab, before (live v28) and after: front, side, three-quarter, faces from the front, three-quarter and side, the match camera, walk, jog and sprint (`LAB.locomote`) | Done: `docs/evidence/m15/` |
| Browser, measurements in the lab (`posture`, `runTest`, match athlete) | Standing trunk 2.0°; lean 6/12/16/18°; 111/152/205/208 steps a minute; drift 0.13/0.20/0.62/−0.31 m/s at 1.3/3.2/5.5/7.2 m/s |
| Browser, portraits in a new career: squad (20 players) and Lineup | **Passed:** 20 of 20 rendered, none failed, drawn faces first |
| Browser, 3D match: recorded commentary captions, athletes, dribble contacts | **Passed**; contact measurements in B |
| Browser, sound with phone emulation | **Passed** (levels in C) |
| Browser, installability (phone emulation) | **Passed:** no manifest or installability errors; service worker active and controlling |
| Real phone, real GPU, installed app, real audio hardware | **Not tested** (no device here). Use the checklist in `AUDIO.md` |

### F. Deployment

* **Pushed** normally (no force) to `main`: `1e034c0..24e6cc1`. The Pages workflow deployed it; the
  live `sw.js` showed `gaffer-shell-v29` 30 s after the check began.
* **Live files match the commit.** 20 files were fetched from https://moniversity23.github.io/manager/
  and compared by SHA-256 with `24e6cc1`; all 20 are identical:
  * `index.html`, `sw.js`, `sound.js`, `commentary.js`, `portraits.js`, `match3d.js`, the manifest and
    the built `engine.worker.js`;
  * both audio indexes, `bed-calm.mp3`, `goal-1.mp3`, `gl1.mp3`, `names/okafor-x.mp3`;
  * `athlete.glb`, `athlete-match.glb`, `skin-young_african.webp`, the athletes' `index.json`;
  * `RoomEnvironment.js` and `dev/athletes.html`.
* **Live installation** (Chrome, phone emulation):
  * no manifest errors and no installability errors;
  * the service worker active with scope `/manager/` and controlling the page;
  * the cache `gaffer-shell-v29` holds 29 files, including `portraits.js` and `RoomEnvironment.js`;
  * both Install buttons present, and no console errors.
* **Live sound** (Chrome, phone emulation, after one touch):
  * all 25 stadium recordings decoded and the beds playing (RMS 0.025);
  * the recorded commentator (205 lines, 503 called names) played a goal call of three recordings
    (peak 0.125).
* **Not done:** a real phone, a real GPU, the installed app on a device. Use the checklist in
  `AUDIO.md`.

## Test results for section 14 (2026-11-28, Windows 10, 4 cores, Node 22)
| Check | Result |
|---|---|
| Build (`scripts/build-web.js`) and ESLint | **Passed** (one existing warning, in `tactics-extra.test.js`) |
| Vitest, full run | **171 of 172 passed**. The one failure is the soak's speed limit under parallel load (415 ms/week), as in sections 12 and 13 |
| `soak.test.js` alone | **Passed:** median 354 ms/week (limit 400; 336–348 in earlier runs, on a machine that was slower that day) |
| New tests: athletes (10), dribbling (6), formations and Lineup cards (5), sound (5) | **Passed** |
| Browser, comparison scene: 11 outfield players and 2 keepers; front, side, match camera, faces front and side; mannequins and match detail | Done (screenshots) |
| Browser, 3D match with athletes: match files requested (`athlete-match.glb` and 9 hairstyles), no errors | **Passed** |
| Browser, sound with phone emulation (touch, coarse pointer, 390 × 844) | **Passed**: no audio before a tap; after one it runs and speech is unlocked; crowd and whistle output 0.051, kick 0.031; master 0 → 0, crowd 0 → 0; pause and resume; hidden and shown recovers (output 0.057) |
| Browser, Lineup at 1366 and 390 wide: 4-2-3-1, 3-5-2, 4-4-2 and 4-3-3; select, preview, confirm; no sideways scroll; half-time board substitution preview | **Passed** after two fixes: a stale selection after a formation change threw an error, and the card numbers overflowed |
| Real phone, real GPU, installed app | **Not tested** |

## Test results for section 13 (2026-11-27, Windows 10, 4 cores, Node 22)
| Check | Result |
|---|---|
| Build (`scripts/build-web.js`) and ESLint | **Passed** |
| Vitest, full run | **145 of 146 passed**. The one failure is the soak's speed limit under parallel load (500 ms/week). It failed the same way before this work (440–493 ms in earlier full runs) |
| `soak.test.js` alone | **Passed:** 336 ms/week (baseline 341–348) |
| New: `tactics-extra.test.js` (10) and 4 new ball tests | **Passed** |
| Changed: `instructions.test.js` | The exact-object checks now include the three new instructions at 50 (still exact) |
| Changed: `ui.test.js` | Its stub element gained `querySelector` (returns nothing, as a real DOM would when nothing matches); the test now also renders the half-time board |
| Browser, live 3D match: board out/in, preview, confirm, cancel, swap, mentality and pressing, a player instruction, apply; substitute on at the next mark; half-time substitution; second half | **Passed** |
| Browser, phone width (390 × 844): board, cards, profile | **Passed** after one fix (the bench strip had widened the board) |
| Browser: before and after screenshots (desktop and phone), Standard and Broadcast cameras, athletes and mannequins, six hairstyles | Done |
| Real phone, real GPU | **Not tested** |

## Test results for section 12 (2026-11-26, Windows 10, 4 cores, Node 22)
| Check | Result |
|---|---|
| Build (`scripts/build-web.js`) and ESLint | **Passed** |
| Vitest, full run | **131 of 132 passed**. The one failure is the soak's speed limit under parallel load (440 ms/week; it was 443 before any of this work) |
| `soak.test.js` alone | **Passed:** 348 ms/week (baseline 341–343) |
| New: `character-bodies.test.js` (7) | **Passed** |
| Body pipeline: 5 bodies optimised and checked | **Passed:** rest mean 0.22–0.31 mm; motion mean 1.75–1.96 mm and 95% under 5.7 mm; every hidden skin vertex found |
| Browser: Studio, 4 profiles, motion, throw-in for every body, classic and realistic | Done (screenshots); no skin through the sleeves |
| Browser: Studio save, page reload, reopen from the library | **Passed** (the body choice is kept) |
| Browser: Studio .glb export loaded back with GLTFLoader | **Passed** (club colours in the file, 66 joints, 61 clips, profile read back) |
| Browser: award ceremony (realistic, classic setting, failed load → classic, nothing left after close) | **Passed** |
| Browser: 3D match | **Passed:** no body files requested; figures as before |
| Live site (GitHub Pages, service worker v25) | **Passed:** the four bodies and `index.json` return 200 at their built sizes. Studio: only the needed body loaded, export with club colours, throw-in clean. Award ceremony shown, no errors. 3D match played with no body files requested. The connection measured about 22 KB/s that day, so first loads were slow (a 0.5 MB body took 33–37 s, the existing 1.4 MB clip file 63 s) |
| Real phone, real GPU | **Not tested** |

## Test results (2026-11-24, Windows 10, 4 cores, Node 22)
| Check | Result |
|---|---|
| Baseline before any change (`npm test`) | 113 of 114 passed; the soak's speed limit failed in parallel (443 ms/week) |
| Build (`scripts/build-web.js`) and ESLint | **Passed** |
| Vitest, full run after the changes | **124 of 125 passed**. The one failure is the same soak speed limit under parallel load (442 ms/week, unchanged from the baseline) |
| `soak.test.js` alone | **Passed:** 341 ms/week (baseline 343) |
| New: `live-match.test.js` (6), `anim-retarget.test.js` (5) | **Passed** |
| Existing: interactive play equals headless play; the timeline never changes results; save and load | **Passed** |
| Browser: event accuracy audit, 9 matches | **0 problems** |
| Browser: pause and change players, formation, style; second-half change; full time; week completes | **Passed** |
| Browser: half-start timing, clip log, animation lab, desktop and phone screenshots | Done (numbers above) |
| Real phone, real GPU | **Not tested** |

## Dashboard and visual refresh (2026-11-30)

* **Change:** the actual Home screen now opens on a matchday fixture panel with generated home/away marks,
  competition, recent form, league position and direct Line-up/Tactics actions. The table, decision centre,
  inbox and starting XI remain in the dashboard. Dark and light themes, navigation, cards, buttons, touch
  targets and the in-match score bug share a greener broadcast palette.
* **Files:** `public/index.html`, `public/sw.js` (shell cache v30), `README.md`, this changelog and
  `docs/CLAUDE_HANDOVER.md`; `test/ui.test.js` asserts the matchday panel renders from the current snapshot.
* **Compatibility:** no simulation, player, save, match result or lineup fields changed. No new packages or
  external assets were added. The club marks are generated from club names in the UI.
* **Verification:** the production build and ESLint passed; the UI and client-script tests passed in the full
  run. The complete run passed 187/188 tests; the existing soak threshold failed at 644 ms/week while the
  full suite ran in parallel. The fixed-seed three-season soak passed alone at 382 ms/week median (445 mean).
  The Pages deployment for `7e0b3c3` succeeded; cache-busted live `index.html` and `sw.js` returned 200 and
  contained the matchday panel and shell cache `v30`. No physical-phone or screenshot verification was
  available in this run.

## Turns on the spot, a stumble, and the human-pipeline lab reviewed (2026-12-01)

* **Codex's human-pipeline lab** (`public/dev/human-pipeline-lab.html`, uncommitted) was reviewed.
  * **What works:** its tests pass. In Chrome the full athlete loads (2.1 MB, 22,377 triangles,
    10 draw calls), gaits and actions switch, and there are no errors.
  * **22-player scene:** it failed here because loading 22 athletes took longer than the lab's fixed
    60 s. `athleteLab` now takes a `timeoutMs`, and the lab passes 3 minutes.
  * **The "stronger local candidate" is not a new model.** `Kofi_Mensah.glb` (32 MB, 69 joints,
    259 clips) is the raw Ara 3D Gen export that the game's athletes and its 23 football clips were
    built from in sections 12–14. Most of its clips are not football (vehicles, weapons, swimming),
    and its locomotion and turns are CMU motion capture. It is not a replacement for the athletes.
* **Turns on the spot (new):**
  * Four recorded turns (45° and 90°, left and right; CMU take 69_17 via Ara) and Ara's stumble were
    extracted (`scripts/anim/extract-ara.js`) and retargeted (limb error ≤ 0.31°).
  * The build moves each turn from the hips into a facing curve (`stripTurn` in
    `scripts/anim/retarget.js`). The checker replays the turns with the curve on the whole player:
    every limb follows the recording within 1° at every frame. Feet match the unstripped clip to
    0.9 mm.
  * The new clips are lowered onto the grass: 3.3 cm for the turns, 0.8 cm for the stumble (Ara's
    foot sits higher on its ankle).
  * **Turn slip:** in the stepping phase a planted toe slips at a median of 0.12–0.18 m/s (90th
    percentile 0.25–0.38). The blended first and last 0.12 s slip more, as they do in the source.
  * **In the match:** a standing player who needs to face 35° or more another way steps round
    instead of spinning, and a turn gives way cleanly when he moves off. A player robbed at speed
    stumbles. The Player Studio preview and both labs turn the player by the curve too.
  * **Measured** in headless matches (drawing off, full athletes): 15 turns in about 50 s of match
    time and one stumble. All 15 gave way when the player moved off, after a median 0.63–0.71 s.
    The player on the ball is left out: standing, he faces a ball at his own feet that moves with
    every touch. Among frames
    where a player needed to turn 35° or more, only 56 of 1,994 (about 3%) were at walking pace or
    slower: most direction changes happen while running, which this does not change.
* **Dashboard text fix:** the matchday panel from `7e0b3c3` showed garbled characters ("â–¶" on the
  Continue button, "Â·" separators, "ðŸ‘‹"). They were UTF-8 read as Windows-1252 and saved again, and
  are now ▶, · and 👋.
* **Files:**
  * Pipeline: `scripts/anim/extract-ara.js`, `retarget.js`, `build-footballer.js`;
    `assets/animations/source/ara3dgen/football-clips.json`; `public/models/footballer-anims.json`
    (1.40 → 1.53 MB).
  * Game: `public/match3d.js`; `public/index.html` (records who lost the ball in a tackle; the
    dashboard text); `public/sw.js` (cache v31).
  * Labs: `public/dev/human-pipeline-lab/lab.js`.
  * Tests and docs: `test/anim-retarget.test.js`; the licence registers; `docs/ANIMATION.md`.
* **Verification:**
  * Build and ESLint passed (the existing warning in `tactics-extra.test.js`).
  * Full Vitest run: 190 of 191 passed. The one failure is the soak's speed limit under parallel load
    (496 ms/week against 400), as in sections 12–15. Alone, the soak passed at a median of
    367 ms/week.
  * Lab frames of a 90° turn and a stumble.
  * A drawn 3D match frame mid-play, with no errors.
  * Not tested on a real phone.

## Turning while running, running with the ball, and a bigger match (2026-12-01)

* **Turning while running** (most direction changes in a match):
  * **Before:** a runner spun about his middle, so the foot he stood on was dragged sideways
    across the grass.
  * **Now:** below sprint speed he turns about that planted foot (`pivotStep` and `findSupport`
    in `public/match3d.js`).
    * The view finds the planted foot from the stride phase: the left foot from its landing, for
      its share of the stride, and the right foot from halfway.
    * It moves the figure so that foot stays put while his facing changes.
    * The small offset this leaves settles back onto his place in the simulation. It is never
      more than 35 cm.
  * **Measured** with the match's own locomotion in the athlete lab (`curveTest`), as the median
    speed of the planted toe across the grass:

    | Running round a bend | About his middle (before) | About the planted foot (now) |
    |---|---|---|
    | 1.4 m/s, turning 1.2 rad/s | 0.40 m/s | 0.22 m/s |
    | 4 m/s, turning 1.5 rad/s | 1.10 m/s | 0.73 m/s |
    | 4 m/s, turning 2.5 rad/s | 1.36 m/s | 0.77 m/s |
    | 6 m/s, turning 1.2 rad/s | 2.39 m/s | 2.39 m/s (unchanged) |

  * **Not changed:**
    * A sprinter (5 m/s and over) still turns about his middle. His feet are mostly in the air,
      and turning about the brief footfalls measured worse.
    * The player on the ball also turns about his middle, so the ball stays at his feet.
    * There is still no plant-and-cut clip.
* **Running with the ball:**
  * **Posture:** he leans a little over the ball, with his arms out for balance. His head goes
    down to the ball at each touch and comes up between touches. There is less of this when he
    knocks the ball on at a sprint.
  * **Turn touch:** the play may turn 50° or more away from the ball while the ball is still
    ahead of him. He now takes it round with him in a touch from his feet (`turnNow` in
    `simDribble`). Before, the ball ran on and was pulled back later.
  * **A ball that has run more than 1.6 m ahead of him** (he slowed, or stopped): he goes to it,
    so the next touch is made at his feet.
  * **Touch reasons:** each touch now records why it was made (`due`, `overrun`, `turn`, `late`
    or `recover`) for the test hooks.
  * **Measured** in headless first halves, drawing off, on two seeds, comparing the turn touch on
    and off. A touch counts as reaching the ball when the boot was within 45 cm of it at contact,
    which is close enough for the view to draw them touching.
    * With the turn touch: 31 of 42 touches (74%) reached the ball.
    * Without it: 11 of 18 (61%).
    * Most of the remaining misses are `recover` touches, which take the ball back after it ran
      too far.
    * The samples are small.
* **Interface:**
  * **A bigger match:** the 3D match window grows with the screen. It keeps a 16:9 picture with
    its controls in view, up to 1,120 px wide. At 1366 × 768 it is now 918 px wide (canvas 859 px).
  * **Match keys:** Space pauses and plays; 1, 2, 4 and 8 set the speed; C changes the camera;
    F goes full screen; X turns sound on and off.
    * The keys are listed with the other shortcuts.
    * Before, every key except Esc and Backspace was ignored while a match played.
    * At half-time and full time Space does not open the pause panel.
  * **The match's sound button** now shows whether sound is on. Before, it kept the icon it opened
    with.
  * **Home matchday card:** its pitch drawing sat over the opponent's name and around the Play
    button. It is now a full, faint pitch behind the fixture: your team on one half, the opponent
    on the other, and VS in the centre circle.
  * **League position:** "4th in the table" no longer appears before a ball is kicked. It shows
    "Table not started" (and "–" in the top bar and the stats) until week 1.
  * **Phones:** the commentary caption over the 3D match is smaller and wider, so it covers about
    half as much of the pitch.
* **Files:** `public/match3d.js`, `public/index.html` and `public/sw.js` (cache v32); this
  changelog, `docs/ANIMATION.md` and `docs/CLAUDE_HANDOVER.md`.
* **Compatibility:** no save, simulation-result, lineup or engine fields changed. No new assets or
  packages.
* **Verification:**
  * Build and ESLint passed.
  * Full Vitest run: 190 of 191 passed. The one failure is the soak's speed limit under parallel
    load (515 ms/week against 400). Alone, the soak passed at a median of 366 ms/week.
  * In a headless 3D match (1366 × 768):
    * every match key did what it should, and other letters (such as S for Squad) still did
      nothing;
    * Space at half-time did nothing.
  * Screenshots on desktop and phone (390 × 844): the home card, squad, line-up, the 3D match and
    the half-time board.
  * Not tested on a real phone.

## Foreign academies, portraits on every screen, and the event log (2026-12-03)

* **What already existed (checked before building):**
  * **Identity:** every player has a permanent identity. That covers his id, a packed look (`src/look.js`) and a face seed, plus optional Player Studio data merged by `mergeForRenderer`.
  * **Faces:** they vary in shape, jaw, chin, cheekbones, brow, nose width, length and hump, lips, mouth, eye size and spacing, ears, heritage, muscle, weight and age (`athleteRecipe`).
  * **Portraits:** these were already rendered from each player's own 3D athlete (`renderPortrait`). They were cached in IndexedDB and drawn while the browser was idle. A drawn SVG portrait was the fallback.
  * **Youth:** a youth academy with seasonal intake already existed, along with region scouting and wonderkids.
* **Feature A — portraits:**
  * **The render** (`public/match3d.js`):
    * A studio headshot: tighter framing with his head filling the picture, and the camera nearer the front.
    * A warm key light, a soft fill and a strong rim light.
    * A lit studio backdrop with a touch of his club colours, or a light headshot backdrop (Settings → Portrait style).
    * Softer skin with a sheen at the edges, and eye whites that are no longer paper-white.
    * Rendered at twice the size and scaled down, for smooth hair and edges. Portraits are now 256 px (were 224).
  * **One render at a time:** portraits share one stage. A render requested while another is drawing now waits for it. Before, two figures could end up in one picture.
  * **Lazy loading and caching** (`public/portraits.js`, cache version `p2`):
    * Only portraits in view, or just below it, are queued, so long lists render as they are scrolled.
    * The manager's squad is prepared in the background after a career opens.
    * The portrait style is part of the cache key.
  * **Where portraits appear now:**
    * Added to the transfer market and free agents, scouting assignments and reports, and region-scouting results.
    * Added to the youth squad, foreign-academy prospects and the prospect evaluation window.
    * Squad, Lineup, profiles and the pickers already had them.
  * **Identity details** (derived from the id, so old saves need nothing): preferred foot, with more left-footers on the left, and a birthday.
  * **Height:** a teenager now shows the height he has reached so far, not the adult height in his look.
* **Feature B — foreign academies** (`src/engine/academyEngine.js`, Team → Academy):
  * **Countries:** up to three academies per club, in 25 countries, never the club's own.
    * Each country has its own city, costs, number of prospects, scouting conditions and football culture.
    * A country never changes how good players can become. A test checks that average potential is the same within 3 points across four countries.
  * **Levels:** five, from Basic to World class. Each level has an upgrade cost, a building time (3–9 weeks), running costs, an intake rate, a quality boost, a chance of exceptional prospects, how much the scouts know, and capacity.
  * **Development budget:** Tight, Standard or Generous. It changes the costs, how many boys are found, how fast they grow and how much the staff know.
  * **Weekly intake:**
    * Prospects are real player records, each with a permanent id, name, nationality, look, attributes, potential and personality.
    * They wait with the academy until the manager decides. While they wait they grow a little.
    * Unanswered boys sign for local clubs after 10 weeks. Monitored ones stay for 30 weeks, and watching them narrows the ranges.
  * **Evaluation:** the prospect window shows ability and potential as ranges, approximate attributes, foot, height, personality and the staff's verdict.
  * **Decisions:**
    * Sign on a three-year youth contract (fee and wage), monitor, or let go.
    * Signed players join the youth squad with their academy origin. From then on they are ordinary players: they develop, debut, sign contracts, and can be loaned, sold or released.
  * **Money:** establishing, upgrading, closing (a fifth of the investment back) and signing are posted once each. The running costs (facilities, coaching, recruitment) are posted once a week, guarded by the week last paid.
  * **Reports:** for the season and each past season: intake, average potential, signed, promoted, debuts, sold, revenue, spent and reputation. They also list the graduates at the club.
  * **AI clubs:** rich first- and second-division clubs open and upgrade academies. Their academies send boys straight to their youth squads at season end, and new academies make the news.
  * **New nationalities:** 15 nationalities came with the academies. Each has its own name pool, appearance weights and regional style.
* **Feature C — one identity:** academy players are made by the same `Player` constructor and the same look rule as everyone else. Their portraits and 3D figures come from that look. When a boy signs, he is registered in the one player database (`world.players`).
* **Event log** (`src/engine/events.js`):
  * Systems announce what happened once: `PlayerSold`, `PlayerSigned`, `PlayerPromoted`, `PlayerDebut`, `AcademyEstablished`, `AcademyUpgraded`, `AcademyIntakeGenerated`, `AcademyPlayerSigned` and more.
  * Listeners keep their own records; for example, academy sales and revenue come from `PlayerSold`.
  * The last 300 events are saved. The busy AI-to-AI transfer market is heard by listeners but not logged.
* **Save format v12:**
  * New optional fields: club `academies` and `academyArchive`; player `origin`; world `eventLog`.
  * The v11 → v12 step changes nothing that exists and adds a note to the inbox.
  * New ids are kept above any prospect waiting at an academy.
* **Commentary:** the recorded commentator calls the new surnames. 1,051 surnames are now recorded, calm and called out, with the same voice and tooling (`tools/commentary`).
* **External assets:** none added. The flags are simplified shapes drawn in code, and the name pools and texts are the game's own.
* **Tests:** `test/academy.test.js`, 14 tests. They cover:
  * establishment limits and costs;
  * running costs charged exactly once a week;
  * prospects: nationality, ids, ranges and looks;
  * potential limits, and potential not depending on nationality;
  * signing, monitoring, rejecting and expiry;
  * five levels with building time, budgets and closing;
  * save and load, whole seasons with AI networks, and the v11 migration.

## The living football universe: boardroom, fans and rivals, relationships, business, AI managers, legends (2026-12-03)

The master prompt asked for many systems, and several already existed. This section lists what was there and what was built; nothing that worked was replaced.

**Already in the game (checked, kept):**
* Leagues, cups, continental competitions, the Nations League and the World Nations Cup.
* Agents and negotiations, release clauses, bidding wars and loans in and out.
* The scouting fog, the AI market, AI boards that sack their managers, and sponsorship.
* Facilities, the debt rule and the season budget.
* The dressing room (morale, roles, promises, talks, transfer requests, the captain), development with potential shifts, ageing and retirement.
* The history archive (every season, career, move and honour), club histories, records and achievements.
* Weekly and season challenges, jobs and the job centre, coaching licences, the national-team job and a second club.

**What was built** (each one with real effects, money through the ledger, saved, and tested):
* **Boardroom** (`src/engine/boardroomEngine.js`, Club → Boardroom):
  * **Members:** chairman, owner, sporting director, financial director and supporters' representative. Each has a style and a satisfaction score.
  * **Objectives:** two a season on top of the league target, chosen from what the members care about: a positive balance, a profit, the wage bill, academy minutes, attacking football, standing, a signing or a settled dressing room. They are judged at season end and move confidence and the members.
  * **Requests:**
    * Transfer funds: the owner's money, posted as "Owner investment".
    * Half of a stadium or facility project.
    * Scouting money with an extra scout for the season.
    * A lower league target, at a cost in confidence.
    * Discussing the objectives, which reveals each member's priorities.
    * One challenge of a refusal, decided by a fixed draw.
  * **Ownership:** rare takeovers with investment that give a fresh start rather than a sacking, financial restructuring of clubs two seasons in debt (with frozen investment), and resignations of members who have lost patience.
* **Supporters and rivals** (`src/engine/supportersEngine.js`, Club → Supporters):
  * **Culture:** every club has one of six fan cultures, which weighs eight factors: results, ambition, style, transfers, youth, ticket prices, loyalty and rivalry.
  * **Mood:** fan satisfaction is followed weekly and moves the existing fan mood, and with it gates, merchandise and the sponsor.
  * **Reactions:** protests (the board loses confidence), criticism of the board, celebrations and banners.
  * **Rivals:** two local rivals from the start, replaced if one is voted out. New rivalries come from finals, play-offs, title races and transfers.
  * **Derbies:** recorded with head-to-head, and a home derby brings a bigger gate.
* **Relationships and players' requests** (`src/engine/relationsEngine.js`, in the Dressing Room):
  * **Traits:** two or three fixed traits per player, from the master prompt's list.
  * **Links:** friendships, rivalries for a place and mentorships, which add up to a squad unity score.
  * **Requests:** a star wants minutes, a youngster asks for a loan, a player wants a new contract, the captain questions tactics, a veteran offers to mentor, a professional asks for better facilities, an ambitious player wants a bigger club, or a friend is upset after a sale.
  * **Answers:** every answer has a consequence: morale, promises, chemistry, a loan or contract window, a transfer request, or a promised upgrade checked twelve weeks later.
  * **Mentors:** a mentor adds 6% to a youngster's development.
* **Business and infrastructure** (`src/engine/businessEngine.js`, Club → Business):
  * **Investments,** three levels each, with building costs and weekly running costs. Each has its effect in the engine that owns it:
    * sports science: fewer training injuries and faster recovery;
    * scouting network: more knowledge of every player;
    * megastore: more merchandise income;
    * club TV: its own income, which can lose money at small clubs;
    * commercial headquarters: a better sponsor value;
    * hospitality: bigger gates.
  * **Naming rights:** weekly income for a term. The fans dislike it.
  * **Affiliate clubs** (up to two): a yearly fee; your scouts know their players well (+35); they always take your players on loan and pay all the wages; their best youngster is shown to you each summer.
  * **Women's team:** her own named squad with contracts, a 14-round league against seven other clubs' women's teams, wages and income, prize money, development, ageing, departures and signings, three levels, and a history of finishes.
* **AI managers** (`src/engine/managersEngine.js`):
  * Every AI club's manager is now a person, with nationality, age, ability, reputation, a preferred formation and tactic, a career and a record.
  * Sacked managers join a pool. Clubs appoint the best they can attract (never the man they sacked), and he brings his formation and tactic.
  * Reputations follow results against what the squad promised. Overperformers are poached by bigger clubs, which makes the news.
  * Managers age and retire. Notable retired players sometimes start coaching.
* **Legacy** (`src/engine/legacyEngine.js`):
  * **Hall of Legends:** players are inducted for 260 appearances, 100 goals, four major trophies in 160 games, a Golden Ball won at the club, or 200 games as an academy graduate (at most three a season per club). They are kept with their portraits after retiring or moving.
  * **Club museum** (World → Club museum): a trophy cabinet; all-time scorers, appearances, assists, longest-serving players and academy graduates; record fees; captains; best and worst finishes; richest and poorest seasons; famous matches; historic squads by season.
  * **Career stage:** building → contender → dynasty → legacy, with four goals for the current stage (Career).
  * **Ten new achievements:** Homegrown Revolution, Financial Masterclass, Fallen Giant, Youth Factory, Continental Dynasty, One-Club Legend, Global Expansion, The Treble, National Glory and Legend Maker.
* **Transfer centre** (Transfers → Transfer centre): your negotiations, rumours (from rich clubs' needs, and from listed or unhappy players elsewhere), your deals, loans, the big deals around the world (from the event log), expiring contracts, and the season's spending and income from the ledger.
* **The player profile:**
  * New facts: nation with flag, birth date, height, foot, potential and contract.
  * Traits, academy origin and mentor.
  * **Individual training plan:** the club plan, technical, physical, tactical, mental, or his position's key skills.
  * A development chart (ability at each season's end), injury history, his career season by season, and his club history.
* **Market value** now also counts the injury record and standing (caps, awards).
* **Loan-to-buy:** a loan can include an option to buy. The loan fee is 15% higher, and the purchase fee (about his value) is agreed at the start. The option can be exercised any time during the loan; it is paid once and recorded as a transfer, and it lapses when the loan ends.
* **Scout recommendations** (in the transfer centre):
  * They list only players your staff know well enough (knowledge 40 or more), so a better chief scout, the scouting network or an affiliate club produces more.
  * Seven kinds: undervalued (a seller in debt), young prospects, expiring contracts, unsettled or listed players, loan chances (young players hardly used at bigger clubs), free agents, and players better than your weakest position.
* **Player conversations:** besides praise, demands, promises and persuading him to stay, you can now:
  * criticise: it lifts the tough characters, hurts after a good game, and angers the temperamental;
  * encourage young players: the youngest gain most;
  * clear the air with an unhappy player: it works while he will still listen.
* **Players refusing a move:**
  * A loyal player, or one with four seasons at his club, will not join that club's rivals.
  * An ambitious star will not drop to a club far below his own.
  * The reason is fixed and shown before talks start.
* **Football technology** (performance analysis), a seventh investment: +3% development for every player per level, shown among the player's development factors.
* **Stadium reputation:** from size, hospitality, the fans' mood and derby wins. It changes what naming-rights offers are worth.
* **Manager rivalries:** a manager who beats you three times, or in a final, becomes a rival.
* **Resignation:** the manager can resign. Offers come from interested clubs and an offer is needed to go on, as after a sacking. A new club's board sets its objectives on the day he arrives.
* **World news from the simulation:** besides the existing stories, the news now covers takeovers, debt restructurings, AI academies opening, legends inducted at big clubs, managers poached by bigger clubs, and the retirement of notable players.

**How the systems connect.** One event (`src/engine/events.js`) updates every system that needs it. Examples:
* A sale updates the academy's revenue, the fans' view of transfers, a rivalry if the buyer is a rival, and the sold player's friends' morale.
* A promotion updates the academy report.
* A debut updates the academy report.
* Board requests move real money and facility levels.
* Fan satisfaction moves the fan mood that finance already used for gates and merchandise.
* Investments change formulas in the finance, development and scouting engines (`src/engine/businessEffects.js`).
* Season end, in order: archive, then legends, then fans, then business, then AI managers, then ownership, then the board's judgement.

**Save format (still v12):** the new club fields are optional:
* `boardroom`, `supporters`, `rivals`, `rivalCand`, `business`, `affiliates`, `legends`, `captains`, `aiManager`, `womensTeam`, `relations`.

So are the new player fields:
* `mentorId`, `devLog`, `injuryLog`, `trainFocus`.

And the world field `managers`. A save made before this section loads with none of these and they appear as the season goes on. Traits, preferred foot and birthday are derived from the id and are not stored.

**Files:**
* New: `src/engine/boardroomEngine.js`, `supportersEngine.js`, `relationsEngine.js`, `businessEngine.js`, `businessEffects.js`, `managersEngine.js`, `legacyEngine.js`, `test/universe.test.js` (34 tests), and screenshots in `docs/evidence/universe/`.
* Changed:
  * `src/index.js`, `src/api.js` (14 routes) and `src/models.js`;
  * `src/engine/developmentEngine.js`, `scoutingEngine.js`, `financeEngine.js` and `transferEngine.js`;
  * `public/index.html`: five new screens (Boardroom, Business, Supporters, Club museum, Transfer centre), plus additions to the Dressing Room, Career and the player profile;
  * `public/sw.js` (shell cache v34).

**Verification (living universe):**
* Build and ESLint passed (only the existing warning in `tactics-extra.test.js`).
* Full Vitest run: 239 of 240 passed. The one failure is the soak's speed limit under parallel load (487 ms/week against 400). Alone, the soak passed at a median of 348 ms/week (the same as before this work). After the last fixes the stage-2, client and UI tests passed again (39/39).
* The new weekly systems (academies, relationships, supporters, AI managers, business) cost about 7 ms a week together. Legends, AI managers and ownership run once a season.
* Five seasons headless (seed 4242, `England`, 70 s on this 4-core machine). The manager opens an academy, answers requests and asks for funds; everything else is the world:

| Season | Your club | Manager careers (pool) | AI clubs with academies | Academy-made players | Legends (all clubs) | Fan satisfaction |
|---|---|---|---|---|---|---|
| 2026 | Division 4 | 0 (0) | 7 | 0 | 1 | 43 |
| 2027 | Division 4 | 78 (11) | 13 | 5 | 2 | 56 |
| 2028 | Division 3 | 136 (18) | 23 | 13 | 3 | 69 |
| 2029 | Division 3 | 215 (31) | 33 | 27 | 4 | 62 |
| 2030 | Division 2 | 279 (40) | 39 | 39 | 30 | 70 |

  Over the five seasons there were 6,385 transfers, 4,954 of them between AI clubs. Every player id stayed unique. The 17.9 MB save reloaded with the same world (players and academy network identical).
* Screenshots: desktop and phone, `docs/evidence/universe/` (see its README).
* Not tested on a real phone.

## The broadcast look: TV gantry camera, cinema mode, physically based stadium and grade (2026-12-13)
* **Before:** the default "Broadcast" camera ran low (8 m) and close (21 m) beside play with a 36°
  lens, so far players were tiny and the stands filled the frame near goal. The 3D match was a box
  inside a dialog with the controls and stats below it. The stadium, pitch and ball used plain lit
  (Lambert) materials; the crowd was one box per fan, one coarse row per 1.2 m step.
* **Change:**
  * **Camera:** the default Broadcast camera is now the TV gantry: 21 m up, 31 m behind the near
    touchline, sliding half the ball's distance from halfway, with a long lens (about 9°–34°,
    usually 15°–18°) that frames about 32 m of pitch around the ball. It never aims beyond the edge
    of the box. The earlier camera is kept as **Pitch-side** in the camera list. Eyes and lips switch
    on by apparent size, not distance, so the long lens does not hide them.
  * **Cinema mode (default):** the match fills the screen. Score bug, camera and radar sit on the
    picture; the controls float at the bottom and fade after 3.5 s of watching (touch, click, mouse
    or any key brings them back; they stay while paused, hovered or with the stats open). 📊 Stats
    (S) opens stats and events in a side panel; 🗗 Window (V) returns to the dialog; ⛶ (F) makes the
    whole layer full screen and locks landscape where the browser allows. A phone held upright
    shows the picture (4:3) on top with controls, stats and events below, and a hint to turn the
    phone. The highlights reel uses the same layout. Settings → 3D match presentation.
  * **Quality tiers:** High (and Automatic on desktops) gets physically based pitch, stands, crowd
    and ball, a 14 px/m pitch with tiling grass-blade detail and view-dependent mowing stripes,
    seats in club colours, two rows per tier at 0.62 m spacing, a muted crowd mix, a lower,
    warmer afternoon sun, and post-processing: a multisampled HDR buffer (at most about 2 MP),
    bloom, the filmic tone curve and a broadcast grade (gentle S-curve, a touch more colour, warm
    highlights and cool shadows, soft vignette). On Automatic, a device that cannot keep 25 fps
    drops bloom, then the post-processing. Phones with 8 GB or more on Automatic keep the phone
    settings (no shadows, coarse crowd) but get the physically based stadium and the grade. Other
    phones and Low are unchanged apart from the camera, the layout and the crowd figures.
  * **Crowd figures:** a torso and a head (skin tone chosen per fan in the shader) instead of a box,
    each fan turned a little and sized 92–108%.
  * **Stadium:** roofs sit about a metre higher with a dark fascia, so the gantry sees the back rows.
* **Files:** `public/match3d.js` (`grassDetailTexture`, `pitchMaterial`, `seatTexture`,
  `rowGeometry`, `fanGeometry`, `buildStands`, `GRADE_SHADER`, `makePost`, the camera block in
  `render`), `public/index.html` (cinema CSS, `cineStart`/`cineWake`/`toggleSide`/`toggleCinema`,
  `toggleFull`, the camera list, settings, keys), `scripts/build-web.js` (vendors the post-processing
  add-ons), `public/sw.js` (v35, caches them).
* **Tests:** the full suite (240) passes. Checked in headless Chrome (software WebGL): desktop
  1600 × 900 day and night on High, phone landscape 844 × 390 on Automatic, phone portrait
  390 × 844 on Low, Pitch-side camera, window mode and the highlights reel; no console errors.
* **Not measured:** frame rate on a real phone or GPU.

## Footballer attributes: 76 ratings on 1–100, used by the engine and shown on the profile (2026-12-13)
* **Before:** a player had eight stored core ratings (pace, shooting, passing, dribbling, defending,
  strength, vision, work rate) and an overall. Nothing finer existed for the engine or the screen.
* **Change:** `src/attributes.js` derives 76 ratings in five groups (technical 21, physical 14,
  mental 17, goalkeeping 15, personality 9) from the stored core ratings, height and build, age,
  position, personality and a fixed per-player offset. Nothing new is stored, so every existing
  save gets them, the same every time. It also gives position-by-position ratings, secondary
  positions, weight, body type, weak foot (1–5) and a compact play profile for the match view.
  * **Engine** (`src/engine/matchEngine.js`): who shoots (finishing, off the ball), how often it goes
    in (finishing, composure, shot power), who assists (passing range, vision, crossing), keepers
    (a goalkeeping rating), shootouts (penalties against penalty saving) and how fast players tire
    (stamina, natural fitness). Team strength is still `positionAbility`, unchanged.
  * **Profile:** an attributes card with tabs, bars, weak-foot stars and position ratings; what you
    have not scouted is hidden. `GET /api/player/:id/attributes`.
* **Cost:** a simulated week went from about 170 ms to about 205 ms (per-match memo and an id-keyed
  cache keep it there). 13,789 players profile in 0.37 s.
* **Tests:** `test/attributes.test.js` (9): ranges, determinism, keepers best in goal, correlation
  of position rating with overall (0.93), engine effects. `test/instructions.test.js` now restores
  fitness between its 60 back-to-back matches (accumulated fatigue, not tempo, was deciding it).

## Footballer appearance and attribute-driven 3D play (2026-12-13)
* **Change:**
  * **Hair:** 360 waves, tight curls and dreadlocks join the existing styles (crop, buzz, afro,
    curly, swept, long, mohawk, bald, fade, twists), and the fade is now drawn as a low or a high
    fade. Waves and fades are painted on the scalp; dreadlocks are real locks that follow the head
    and hang. New looks come
    from one extra draw after all the others, so every existing player keeps his face and hair
    (`test/looks.test.js` compares 2,500 players against the old code).
  * **Kit:** the captain's armband (club captain if he starts, else the starter with the most
    leadership), long sleeves (keepers often; outfield players in the cold), gloves in the cold and
    snow, and boot colours from a palette.
  * **Play:** each player's speed, acceleration and tiring in the match view come from his
    attributes; a poor first touch can run away from him; a keeper's dive reaches by his diving;
    shots curl and carry by technique and power; tired players stand with hands on hips.
* **Files:** `src/look.js`, `public/match3d.js` (scalp shader, `dreadsGeometry`, `armbandGeometry`,
  `fadeHairMaterial`, `boneSkinned`), `public/index.html` (`ppOf`, `firstTouch`), `src/index.js`
  (`pp` and captain in line-ups), studio hair options, `public/dev/looks-lab.html`.

## Corners and offsides (2026-12-13)
* **Before:** a parried save was always held by the keeper or went for nothing, a miss was always a
  goal kick, and the timeline had no offsides. Live stats and the report had no corners or offsides.
* **Change:**
  * **Timeline** (`src/engine/timeline.js`, new types `CORNER` and `OFFSIDE` appended at the end):
    a save pushed round the post (not held) is usually a corner, and a miss off a defender sometimes
    is. A wide player or midfielder of the attacking side takes it from the flag on the side the ball went out; the
    defence heads it clear or the keeper claims it. Only when it fits before the next engine event,
    so subs and cards stay in order. In the final third a forward can be caught offside: the pass
    to him, the flag, and a free kick to the other side where he was. Over 320 matches: about 9
    corners and 4 offsides a match (top leagues: about 10 and 3–4).
  * **Match view:** the ball goes behind, a ball boy throws it to the flag, and the timeline's taker
    runs over (the corner waits for him; the clock waits for the corner). The best in the air go
    to the near post, far post, six-yard box and penalty spot, two stay back; defenders mark them
    goal-side with the keeper on his line and a man on the near post. The delivery is an in-swinger
    or a gentler out-swinger that stays on the pitch; then the defender's header clear or the
    keeper's claim (in 3D he goes up for it). For an offside the assistant in that half stops and
    raises his flag, and the whistle goes.
  * **Stats and commentary:** corners and offsides in the live stats panel and the match report;
    captions for the corner, the clearance, the claim and the flag.
* **Tests:** `test/timeline.test.js` adds rates and structure (each corner from the same side's
  saved or missed shot, taken by the man who crosses it, from the right end; each offside followed
  by a free kick the other way). `test/universe.test.js` keeps the board patient in its two-season
  run, because a sacking there depends on every detail of results (about one start in ten is
  sacked within two seasons).
* **Limits:** a corner never leads to a shot or a goal, because the engine decides every shot and
  these corners come after shots; no short corners. The offside line is not drawn: the flag follows
  the timeline, and the runner is not guaranteed to be visibly past the last defender. Recorded
  commentary has no new lines, so with the recorded voice these are captions only.

## Broadcast graphics: line-ups, lower thirds, half-time and full-time cards (2026-12-13)
* **Before:** the match opened with a 3.4 s fly-over and a "VS" card; a goal flashed "GOAL!" with the
  scorer; cards, substitutions and injuries were captions and the stadium announcer only; a half
  ended straight into the half-time board or the report.
* **Change** (`public/index.html`, styles `.mv-lt`, `.xi-*`, `.ht-*`):
  * **Starting XIs:** at 1× and 2× the pre-match fly-over slows to 10.4 s and, after the VS card,
    shows each team's XI on a pitch in its formation (shirt numbers, surnames, the captain marked,
    the formation named). Tap skips it, as before; at 4× the short intro is unchanged.
  * **Lower thirds** in the team's colour, one at a time, bottom left: the goal (minute, number,
    scorer, assist, score) after the GOAL flash; yellow, second yellow and red cards; injuries;
    substitutions (on and off, with numbers). Minutes in added time read 45+2', 90+3'. On a phone
    the caption and radar step aside while one is up.
  * **Half-time and full-time card** over the picture: score, scorers with minutes, and bars for
    possession, shots, shots on target, expected goals and corners. It stays 5 s (6.5 s at full
    time) or until tapped; at 8× and when skipping, matches go straight on.
  * Both formations now reach the first-half view (`sideFormations` in `halftimeView`; the
    existing `formations` key there is the list the board offers).
* **Checked:** headless Chrome at 1280×720 and on a 390×844 phone (portrait): line-ups, lower
  thirds and the half-time card fit the picture.

## Frame-time governor and frame monitor (2026-12-13)
* **Before:** on "Automatic" graphics, a device averaging over 40 ms a frame lost bloom, then all
  post-processing. Nothing changed the resolution, and there was no way to see the frame rate.
* **Change** (`public/match3d.js` `govern`, `stats`; `public/index.html` `perfHud`):
  * **Governor** ("Automatic" only): it aims for 60 fps on a computer and 30 on a phone. When frames
    take too long and the main thread is not the cause, it steps down, at most once every 2 s:
    resolution to 87% then 75%, then bloom off, then resolution to the floor (65% on a computer,
    60% on a phone), and last, only below 20 fps, post-processing off (that recompiles every
    shader once, a hitch of a second or more). After 5 s of frames well under the target the
    resolution goes back up 10% at a time. "High" and "Low" stay fixed, as chosen.
  * **Frame monitor:** key **P** or Settings → "Frame rate on screen" shows frames per second, frame
    time and main-thread time, the resolution scale, what post-processing is on, and the frame's
    draw calls and triangles. On a phone it wraps under the score bug.
* **Measured** (headless Chrome with SwiftShader, which draws on the CPU, so the absolute numbers
  are far slower than any real GPU; the ratios are what matter):
  * 1280×720, Automatic: about 545 ms a frame at full resolution with bloom and the grade, about
    290 ms after the governor reached 65% with the grade only (−47%).
  * 390×844 phone size, Automatic (PBR and grade): about 175 ms a frame at full resolution, about
    100–130 ms at 66–76%.
  * Main-thread cost per frame against the original game (same machine, High, 1280×720): view
    simulation 0.19 → 0.18 ms, render logic 4.7 → 4.9 ms, render with draw submission 17.4 →
    19.8 ms; heap 65 → 83 MB; 32 → 75 shader programs.
  * What the GPU draws grew with the broadcast look: on High about 400 draw calls and 725k
    triangles a frame (the original: 223 and 344k); the phone tier about 250–285 and 350–360k.
* **Not measured:** a real GPU, a real phone, battery and heat. The 60/30 fps targets are what the
  governor aims for; whether a given device reaches them is not verified here.

## Goal kicks without the jump (2026-12-13)
* **Before:** after a miss the ball waited behind the goal line, then appeared on the six-yard box.
* **Change:** a ball boy throws it back in an arc from where it went out to the goal-kick spot
  during the wait (now 1.6 s), and it is placed exactly where it landed.
* **Checked:** in the 2D view (the same simulation as 3D) four goal kicks moved at most 0.8 m
  between 40 ms samples, ending on the spot.

## Remaining issues
* **Turning while running:** below sprint speed the planted foot now stays put. A sprinter and the
  player on the ball still turn about their middle, and there is no plant-and-cut clip.
* About one header chance in five or six is still struck with the foot. This happens when there is
  no way to get a cross in, such as a turnover right before the shot.
* Athletes: MakeHuman-based rather than hand-sculpted; short-hair hairlines are cut-outs; beards are
  shells; only male athletes (see the integration audit).
* **Dribbling:**
  * A `recover` touch (the ball taken back after it ran too far) is often not drawn touching.
  * The dribble's leg reach and posture are overlays on the run, not a dribbling clip.
* Portraits show the club's default home kit, not a kit designed in the Studio.
* **Portrait realism:**
  * Portraits are renders of the game's own MakeHuman-based athletes, so they match the 3D players. They are not photographs.
  * Skin and hair quality is limited by those base assets: hair cards, 1K skin atlases, and no expression targets in the match mesh.
  * Blender is not used, because each portrait must match a character made at run time. Photo-real scanned heads would need paid, licensed assets; none were bought.
* **Foreign-academy nationalities:** the 15 nations without a league have no national team, so their players are never called up.
* **Women's team:**
  * One eight-team league per country.
  * Her players are not in the main player database, so they have no portraits, 3D figures or international football.
* **Simulated for your club only, for speed:** supporter satisfaction, relationships and players' requests. Every club has a fan culture and AI managers, but only your club's fans and dressing room are followed week by week.
* **AI managers:** their formation and tactic shape their club's play, and ability and reputation decide hiring. Ability does not change match strength (the match engine is unchanged).
* **Not built:** player exchanges between affiliate clubs (affiliates take loans, share scouting and show their best youngster), and job interviews (applying for a job is decided by reputation, as before).
* Sound was not checked on a real Android or iOS device, nor as an installed app.
* Real-phone frame rate and first-half start on a real GPU were not measured.

## Realism and engagement upgrade (2026-12-17)
* **Before:** close-up faces looked flat (no creases or shading baked into the skin), dark skin had no
  highlights and beards read as solid patches. The stadium stood on a grey plane under a plain gradient
  sky, with gaps at the corners and bare concrete outer walls. The title logo showed as a blank green
  box (a later `background` shorthand reset `background-clip: text`). The sidebar read "Division 3 ·
  Div 4". Two players with the same surname looked identical on team sheets. Contract decisions showed
  "(37)", which read as an age.
* **Change:**
  * `tools/character-pipeline/blender/`: Blender (Cycles) bakes near and wide ambient occlusion of the
    athlete's skin in its UV layout; `public/models/athletes/skin-detail.webp` (54 KB) and
    `index.json` `detail` (null for the match level of detail).
  * `public/match3d.js`: `athleteDetailTexture`; `athleteSkinMaterial` darkens creases and the broad
    shading on the head, takes them out of the reflected light, varies the shine per pore, and is a
    little less rough (cache key `athlete-skin4`); `athleteBeardMaterial` breaks beards into strands.
  * `public/match3d.js`: `skyTexture` (clouds by weather, the sun's glow, stars), `landTexture`,
    `skylineTexture`, `facadeTexture`, `roofTexture`; corner blocks in `buildStands`; clear-day fog
    pushed back.
  * `src/index.js`: `_scoutReport` (next opponent: both elevens' strength as your scouts rate them,
    shape, approach, form, players to watch) on `nextFixture.scout`; `_careerLevel` on `career`.
    Both are read-only views of the world.
  * `public/index.html`: `careerCard`, `scoutCard` (with a one-tap "Play <approach>"),
    `matchAnalysis` in the full-time report, a level-up notice, `tierName`, `sheetNames`,
    `sharedSurname`; the title logo fix.
  * `public/portraits.js`: `VERSION` `p3`; `public/sw.js`: `gaffer-shell-v40`.
* **Tests:** `npm test` (the portrait key test now expects `p3-`). Screenshots of the athlete lab, the
  stadium by weather, the dashboard, the title page and the full-time report checked in headless Chrome.

## Round 2: realism and play review (2026-12-17)
* **Before:**
  * after choosing Instant result there was no way back to the 3D or 2D view from the dashboard;
  * player cards fell back to cartoon avatars in Instant result mode;
  * portraits had holes in the collar, moustache shells over the lips, the physical skin sheen
    silently off (the check looked for `athlete-skin2` while the key was `athlete-skin4`), and
    "PUBLICDOMAIN MAKEHUMAN.ORG" baked into the skin atlases;
  * the transfer market offered a 4th-tier club players it could never afford, with no sense of fit;
  * training was a focus and an intensity, with no feedback.
* **Change:**
  * `public/index.html`: `viewPicker`, `setViewMode` (five view buttons under Continue);
    `portraits3d` no longer skips Instant result; market `marketFit`, `marketTargets` (assistant's
    shortlist), fit line per row and the `#tFit` filter (within budget, would start for you, best
    deals first); `trainingReport` (averages by area, weakest marked with a one-tap plan, fitness
    warning, improvers, young players with most room to grow); `chaseCard` ("The race").
  * `public/match3d.js`: beard lip mask (`athlete-beard3-`), `portraitSkin` key test fixed,
    two-sided kit in portraits, softer lights, photo finish (vignette, warm soft-light grade, seeded
    grain, so the same player always gets the same image).
  * `public/models/athletes/skin-*.webp`: the MakeHuman text painted over (see
    `assets/licences/ASSET_REGISTER.md`); sizes in `index.json`, hashes in
    `assets/characters/athletes-files.json`.
  * `public/portraits.js` `VERSION` `p4`; `public/sw.js` `gaffer-shell-v41`.
  * `docs/REALISM_DIRECTIVE_MERGED.md`: the owner's two directives merged, with a verification
    matrix.
  * No engine, save or simulation fields changed; every new card reads the snapshot only.
* **Not done, and why:** photographic AI-generated faces need an image-generation service, which
  this build machine's network blocks; a dedicated mocap dribble set and more keeper saves need
  licensed motion data that was not reachable; dreadlocks still render as ribbons.
* **Checks:** headless Chrome screenshots of the dashboard (picker, race card), the market (shortlist,
  fit lines, deal sort), the training report and the squad cards in Instant mode; before and after
  portrait renders. Test results below.
* **Test results (2026-12-17, this machine):** `npm test` (build, ESLint, Vitest): 34 files, 252 tests
  passed; soak inside the suite 96 weeks at a median 236 ms/week. `npm run soak -- 10`: 320 weeks in
  84.5 s (264 ms/week including season ends), zero exceptions.
