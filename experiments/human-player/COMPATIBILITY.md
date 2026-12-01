# Human player pipeline experiment

This is a local development experiment. It uses the existing MakeHuman/Ara-derived athlete and the existing Three.js r170 match assets; it does not replace match loading or the authoritative match engine. Open `/dev/human-pipeline-lab.html` on the local Gaffer server. No menu link or production feature flag exposes it.

## Existing pipeline and compatibility

- **Match body:** `public/models/footballer.glb`, a 66-joint Mesh2Motion skeleton with game-facing names such as `pelvis`, `thigh_l`, `calf_l`, `foot_l`, `spine_01` and `neck_01`. The match clone is scaled and receives player kit/face data.
- **Human body:** `public/models/athletes/athlete.glb` (full detail) and `athlete-match.glb` (match LOD) are Ara 3D Gen exports using MakeHuman base data, optimised and rebound onto the same Mesh2Motion skeleton. The base supports 37 named shape targets, separate hair/beard layers, skin variants and kit material recolouring. It is loaded through `athleteFor`/`loadAthleteSet` and `makeAthlete` in `public/match3d.js`.
- **Premium local candidate:** `FOOTBALL-RALISM-LAB/outputs/footballer-models/Kofi_Mensah.glb` is a 32,013,480-byte MakeHuman/Ara export, copied to a Git-ignored local-only lab path on this machine. It is 1.69 m, about 70,440 triangles, one skinned mesh with 69 Mixamo-style joints, and has 34 named face-expression/viseme targets. Three.js r170 parsed 259 clips and 23,310 runtime tracks. The 34 targets are expressions/visemes, not 34 distinct face identities.
  - **Correction (2026-12-01):** this is not a new or stronger candidate. It is the raw Ara 3D Gen export that the game's athletes (`public/models/athletes/`, optimised from 70k to about 9.4k match / 22k close-up triangles and rebound onto the Mesh2Motion rig) and the 23 Ara football clips (`scripts/anim/extract-ara.js`) were built from. Using it directly would be slower without looking better.
  - **Its clips:** most of the 259 are not football (vehicles, weapons, swimming, everyday actions). Its walk, run, strafes and turns are CMU motion capture (Ara's `docs/animations.md`).
  - **What was worth taking**, now in the game: the four turns on the spot (CMU 69_17; registered with CMU's terms and acknowledgement) and Ara's own stumble. See `docs/INTEGRATION_CHANGELOG.md`.
- **Animation:** `footballer-anims.json` has 66 source actions (61 before 2026-12-01) and the match loader derives additional stride-warped gaits. They include walk/jog/sprint, backpedal/strafe, pass variants, shot, receive/first control, tackle/slide, fall/recovery, keeper and celebration actions. Since 2026-12-01 they also include four turns on the spot (with a facing curve) and a stumble. There is still no dedicated dribble-with-ball clip. Kicks have contact times; dribbling has none. The local Kofi candidate has 259 embedded clips, including football pass, shot, first touch, tackle and keeper actions; it has not been retargeted or compared frame-by-frame to the Gaffer rig.
- **Retargeting:** the repository includes Mixamo-to-Mesh2Motion name mapping and rest-pose adjustment in `scripts/anim/retarget.js`; tests compare limb poses for the Ara retargeted clips. The shipped Ara clips are already on the game rig. The experiment does not import an unverified Mixamo rig or claim that retargeting a new Mixamo download has passed.
- **Appearance and saves:** the normal route is permanent `src/look.js` identity plus optional schema-versioned Player Studio data merged by `src/studio/appearanceService.js`. This experiment uses a separate deterministic look generator and does not save profiles or touch careers.
- **Simulation:** `src/engine/matchEngine.js` remains authoritative. The experiment has no simulation input/output and cannot create match events.

## Prototype and test scenes

The browser lab exposes one full-detail character, deterministic appearance regeneration, gait speed/fatigue preview, crossfaded existing football actions and an optional GLB export to the browser's Downloads folder. Its speed control changes the clip's stride rate in place; it does not pretend to spatially move the player. It also exposes a 22-player match-LOD renderer test with FPS/frame-time and WebGL draw-call/triangle counters, plus the current match locomotion driver's planted-foot sample.

The 22-player scene is a rendering/animation stress scene, not a real 11-v-11 formation or match simulation. A visual player action has no ball object in the turntable preview, so passing/shooting clips can be judged for skeleton/animation quality there, but ball contact must be assessed in the actual match. The existing renderer still has no dedicated dribble clip; the lab intentionally reports this gap rather than pretending that a running clip is a completed football dribble.

## Asset source record

| Asset | Source/use | Important restriction |
|---|---|---|
| Existing athlete GLB, hair and skin set | Ara 3D Gen + MakeHuman-derived data; used as the candidate human body | Existing repository asset records and notices are in `docs/ASSET_AND_LICENCE_REGISTER.md`; no new asset downloaded |
| Existing 61-clip library | Ara football keyframes and existing game animations, retargeted/processed for the Mesh2Motion rig | Source/processing record: `assets/animations/licenses/REGISTER.md`; no new animation downloaded |
| Kofi Mensah high-detail GLB | Existing Ara/MakeHuman output; viewed in the isolated lab | Git-ignored, local only. Rights for every embedded general-purpose clip were not checked individually; do not include it in the public build |
| SoccerDribble 55 MB player and its bundled media | Inspected only as a local alternative | Origin/rights are unresolved in the asset register; excluded from the browser lab and game build |
| Mixamo | Compatibility target investigated in existing retargeter | No Mixamo download used in this milestone |

No Blender or standalone MakeHuman command was available on PATH during preflight. No purchase, subscription or external model download was made. Exported GLBs are user-triggered local downloads and should not be copied into the public game without a later integration decision.

## Integration plan

Keep the prototype separate while it is judged. If accepted later, retain the current stable `player.id`, `look`, and `studioProfile` route; adapt the athlete loader/animation set behind the existing match player adapter; route only actual `matchEngine` events to one-shot actions; add a ball-contact clip/marker and test synchronized foot/ball timing before replacing running-with-overlay dribbling. Keep match LOD within the current mobile geometry budget and preserve the `classic` fallback. Do not migrate career save schemas for this experiment.

## Current acceptance status

- Compatible game skeleton and real shape-target athlete: **confirmed in shipped assets**.
- Higher-detail 69-joint candidate loaded and rendered with all 259 embedded animations: **confirmed in headless local Chrome**; animation quality and retarget compatibility still require manual review.
- Deterministic distinguishable looks: **implemented in the isolated lab; unit-tested**.
- Crossfade controller for existing gait and action clips: **implemented; verified in headless Chrome on 2026-12-01** (the athlete loads, gaits and actions switch, no errors).
- 22 match-LOD instances and runtime renderer counters: **implemented**. They failed to load on 2026-12-01 because the lab's fixed 60 s limit was too short for 22 athletes on this machine; `athleteLab` now takes `timeoutMs` and the lab passes 3 minutes. Device measurement is still pending.
- Turns on the spot: **in the game since 2026-12-01**, verified in the athlete lab (frame sequence) and in a headless match. A standing player steps round; a turn gives way cleanly when he moves.
- Turning while running: **in the game since 2026-12-01** below sprint speed. The runner turns about his planted foot, and the lab's `curveTest` measures how far that toe is dragged. A sprinter and the player on the ball still turn about their middle.
- Running with the ball: **posture and touch timing improved on 2026-12-01** (leaning over the ball, the head down at each touch, a touch to take the ball round when the play turns). It is still an overlay on the run.
- New Blender-authored body, new Mixamo retargets, a dedicated dribbling clip, and ball interaction: **not produced or accepted**.
- Physical-GPU/mobile performance and retargeting the candidate's 259 clips: **pending**.

