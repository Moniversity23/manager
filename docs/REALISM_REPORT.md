# The Gaffer — realism transformation: completion report (2026-12-13)

This is the honest report the realism brief asks for at the end. Details of each change, with
before/after and measurements, are in `docs/INTEGRATION_CHANGELOG.md`.

## Where it stands

Everything below is on `main` and published by GitHub Pages at
https://moniversity23.github.io/manager/. The game was extended in place: no competition, transfer
or career system was removed, nothing new is stored in saves, and no dependency was added.

Rollback points (each one is a working, tested state; reset or check out the commit):

| Commit | Milestone |
| --- | --- |
| `81b736d` | The game before this work |
| `31008d2` | Broadcast look: TV gantry camera, cinema mode, PBR stadium, bloom and grade |
| `58b00dc` | 76 player attributes (1–100) in the engine and on the profile |
| `33e01f8` | Footballer appearance (hair, armband, sleeves, gloves) and attribute-driven 3D play |
| `ceb349c` | Corners and offsides |
| `909b519` | Broadcast graphics: line-ups, lower thirds, half-time and full-time cards |
| `b2ab5cd` | Frame-time governor and on-screen frame monitor |
| later | Goal kicks without the jump; this report |

## Completed

* **Camera and presentation:** a TV gantry camera with a long lens that follows the ball; cinema
  mode (full screen, auto-hiding controls, stats panel, keys S/V/F/P); starting XIs in each
  formation before kick-off; lower thirds for goals (scorer, assist, score), cards, injuries and
  substitutions; half-time and full-time cards with scorers and statistics.
* **Stadium and picture:** physically based pitch, seats, crowd and ball; finer stand rows; a
  denser, varied crowd; warmer sun and soft shadows; bloom and a broadcast colour grade.
* **Attribute database:** 76 ratings in five groups plus weak foot, body and position ratings,
  derived from what each player already has (so every existing save has them). They decide who
  shoots and scores, who assists, keepers, shootouts and fatigue in the engine, and speed,
  acceleration, first touch, dives and shot curl and power in the match view.
* **Footballer appearance:** three new hair styles (360 waves, tight curls, dreadlocks), and the
  fade now drawn as a low or a high fade, making thirteen styles; the captain's armband, long sleeves and gloves by weather and position, boot
  colours. Existing players keep their faces and hair.
* **Match rules:** corners (from parried saves and misses, set up in the box, delivered, cleared or
  claimed) and offsides (pass, flag, whistle, free kick the other way) in the authoritative
  timeline and on screen; corners and offsides in the live stats and the report; goal kicks
  thrown back by a ball boy instead of appearing on the spot.
* **Performance:** on "Automatic" graphics a frame-time governor steps resolution and effects
  down (and back up) to hold 60 fps on a computer and 30 on a phone; a frame monitor (key P or
  Settings) shows fps, frame time, resolution, draw calls and triangles.

## Acceptance tests (Part 18)

"Pass" means checked by the automated tests or in headless Chrome as noted; "Partial" means it
works with the limits stated; nothing here was checked on a real phone or GPU.

| # | Test | Status | Evidence / limit |
| --- | --- | --- | --- |
| 1 | 22 players take part | Pass | Every capture; engine tests |
| 2 | Visibly distinct people | Pass (not photoreal) | Builds, skin, faces, thirteen hair styles; no scanned faces |
| 3 | Identities persist | Pass | `test/looks.test.js` (2,500 players unchanged), attributes deterministic |
| 4 | Players move naturally | Partial | Motion-captured clips as before; no new animations were added |
| 5 | No skating | Partial | Known issue remains for turning at speed (see changelog) |
| 6 | Ball continuous and believable | Partial | Flights, corners and goal kicks continuous; no spin model |
| 7 | Passing and shooting follow attributes | Pass | `test/attributes.test.js`; view uses first touch, curl, power |
| 8 | Tactical instructions followed | Pass | `test/instructions.test.js` (engine) |
| 9 | Goalkeepers behave intelligently | Partial | Angle, dives by diving, corner claims; no sweeping |
| 10 | Defenders position realistically | Partial | Shape and corner marking; no offside line |
| 11 | Camera follows smoothly | Pass | TV camera with easing, checked in captures |
| 12 | Goals, tackles, saves animate | Pass | Existing clips; plus corner claim, header clearance, flag |
| 13 | Substitutions work | Pass | Timeline tests; the substitution graphic was not seen in a capture |
| 14 | Statistics match events | Pass | Timeline `validate()`; one pre-existing substitution case in 320 matches |
| 15 | Audio responds to events | Pass | Existing sounds; whistle for corners and offsides; no new recordings |
| 16 | Reliable under a full workload | Pass (headless) | Season soak test; governor; real devices not measured |
| 17 | Mobile and desktop layouts | Pass (headless) | 390×844 and 1280×720 captures of every new graphic |
| 18 | Competitions, transfers, careers, saves | Pass | Full suite: 252 tests, including save round trips |

## Improved (existing systems made better)

* The match engine's choices now depend on the players' finer attributes (it used eight).
* Tiring depends on stamina and natural fitness.
* The 3D view's movement and touches depend on each player.
* The bloom fallback on weak devices became a stepped governor that also restores quality.
* The live stats and the match report gained corners, offsides, fouls and dribbles.

## Not done

* **Photorealism of EA FC or PES:** no scanned faces, bodies, kits or stadiums; everything new is
  drawn in code. The players remain stylised.
* **Animation library (Part 5):** no new motion capture; none could be recorded or downloaded
  here. Only blends were added (tired stance, keeper claim, assistant's flag).
* **Ball physics (Part 6):** no spin or bounce model beyond curl and the existing flight planner.
* **Football AI (Part 7):** open play still follows the engine's timeline; only set pieces gained
  new positioning.
* **Stadium extras (Part 8):** no tunnel walk-out, warm-ups, dugouts, visible ball boys, flags or
  scarves, home and away sections, or scoreboard.
* **Sound and commentary (Part 10):** no new recorded lines (the voice cannot be generated here);
  corners and offsides are captions with the recorded voice.
* **Rules (Part 12):** no penalties in open play, no VAR, no visible advantage; the offside line is
  not drawn; corners never lead to a shot.
* **Personality (Part 13):** personality attributes exist but only leadership is used (the captain).
* **Analysis (Part 15):** no heat maps or pass maps.

## Files changed

37 files from `81b736d` to `b2ab5cd`, about 3,200 lines added, plus the goal-kick change and this
report.

* Engine: `src/attributes.js` (new), `src/engine/matchEngine.js`, `src/engine/timeline.js`,
  `src/index.js`, `src/api.js`, `src/look.js`, `src/studio/profileSchema.js`.
* Client: `public/index.html`, `public/match3d.js`, `public/commentary.js`, `public/appearance.js`,
  `public/sw.js`, `public/engine.worker.js` (built), `public/dev/looks-lab.html` (new),
  `public/studio/js/app.js`, `studio/js/app.js`.
* Build and vendored code: `scripts/build-web.js`, `public/vendor/jsm/postprocessing/*` and
  `public/vendor/jsm/shaders/*` (new).
* Tests: `test/attributes.test.js` and `test/looks.test.js` (new); `test/timeline.test.js`,
  `test/athletes.test.js`, `test/instructions.test.js`, `test/universe.test.js`,
  `test/studio-api.test.js`, `test/studio-integration.test.js`.
* Docs: `README.md`, `docs/INTEGRATION_CHANGELOG.md`, `docs/REALISM_REPORT.md` (new).

## Assets and dependencies

* No images, models, sounds or fonts were added.
* Ten three.js r170 example modules (post-processing passes and shaders) are vendored beside the
  three.js build the game already ships, under the same MIT licence.
* `package.json` is unchanged: no new dependencies.

## Tests

* 34 test files, 252 tests, all passing (240 before this work; 12 new).
* Two existing tests were made deterministic about things they do not test, each with a comment:
  the tempo test restores fitness between its 60 back-to-back matches, and the two-season world
  test keeps the board patient (about one start in ten is sacked within two seasons).
* Known, pre-existing: the timeline check reports a substitute "not on after his sub" in about one
  match in 320, with or without these changes.

## Performance benchmarks

Measured in headless Chrome with SwiftShader (software rendering on the CPU). Absolute frame times
are far slower than any real GPU; compare the ratios.

* Season simulation: about 170 ms per simulated week before, about 205 ms after (+20%, the
  attribute work).
* Main-thread cost per frame, against the original game (High, 1280×720): view simulation 0.19 →
  0.18 ms, render logic 4.7 → 4.9 ms, render with draw submission 17.4 → 19.8 ms. Memory 65 →
  83 MB.
* What the GPU draws on High: about 400 draw calls and 725k triangles a frame (223 and 344k
  before); the phone tier about 250–285 calls and 350k triangles.
* Governor, 1280×720 Automatic: about 545 ms a frame at full resolution with bloom and the grade,
  about 290 ms at 65% with the grade only (−47%).

## Remaining limitations

* No real GPU, phone, battery or thermal measurements were possible here; the 60/30 fps targets are
  the governor's aim, not verified results.
* The GPU load roughly doubled for the broadcast look on High; phones rely on the lighter tier and
  the governor.
* The recorded commentary cannot name new events; captions cover them.
