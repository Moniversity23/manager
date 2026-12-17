# Round 3: photorealistic player identity (2026-12-17)

The brief asked for one exceptionally good footballer first, shown in the Player Studio, on his
card and in a 3D match, before scaling. Saves, player ids, the appearance format, the match
simulation, the three.js view, the Player Studio and the offline app are unchanged in how they work.
Blender is used only as an offline tool.

## Evidence (all in `docs/evidence/round3/`)

| File | What it shows |
|---|---|
| `portraits-before-after.jpg` | Four looks rendered by the game's portrait code, before (top, round 2 code) and after (bottom). Same looks, same seeds. |
| `prototype-card-studio-match.jpg` | The prototype, Kelechi Ezenwa (ST, id 9430 in that career, dreadlocks, full beard): his card, the Player Studio ("Edit his own look here"), and a 3D match from the front and from behind (his name on the shirt). |
| `prototype-card-full.jpg`, `prototype-studio-full.jpg`, `prototype-match-front.jpg`, `prototype-match-back.jpg`, `prototype-match-wide.jpg` | The same shots uncropped. |
| `prototype-blender-cycles.jpg` | His own model, exported from the Studio as .glb (6.5 MB), rendered in Blender Cycles by `tools/character-pipeline/blender/render_portrait.py` (512 px, 64 samples, 24 s on the build machine's CPU). |

Every screenshot was taken by a headless browser on the build machine (software GPU), from a new
career, with `/tmp/scripts/proto.js`. Careers are random, so the player differs between runs; the
evidence above is one run.

## Measured

* **Tests:** 35 files, 256 tests, all passing (`npm test`), including the new
  `test/studio-own-look.test.js` (4 tests).
* **Studio round trip, end to end:** a squad player opened with "Edit his own look here", facial
  hair changed from goatee to full, Save. Stored: only `beardStyle` plus his height, weight and
  identity. His look before and after differed only in the beard.
* **Triangles for one player (Player Studio):** bald 18,100; fade, waves 20,272; afro 20,292; long
  20,974; dreadlocks 37,552.
* **3D match with 22 players (frame monitor):** about 806,000 triangles and 530 draw calls a
  frame; main-thread work about 18 to 22 ms a frame. Frame rates on the build machine (3 to 11 fps)
  come from its software GPU and say nothing about a phone or laptop.

## Completed and tested

* **Milestone A:** audit and baseline. Checkpoint is commit `dfcf791` (round 2, 252 tests passing).
* **Hair:** every hairstyle mesh now has strand detail, clumps, darker roots and a matte finish;
  black hair no longer shines grey. The swept style no longer falls over one eye, the crop no longer
  reads as a bowl cut, and 360 waves now shows hair.
* **Dreadlocks:** about 94 locks over the whole scalp (no bald crown or centre parting), each with a
  rope twist.
* **Neck and collar:** no smear below the jaw, no stain on the jaw, no specks at the collar (holes in
  the source mesh are filled when the model loads).
* **Milestone B:** the same player on his card, in the Studio and in a match (evidence above), plus
  a Blender Cycles render of his own exported model.
* **Player Studio, edit his own look:** opens a squad player over his own appearance; only what you
  change is saved. 600 players opened and saved untouched keep their exact look (test).
* **Identity:** every player in a world (over 1,000) keeps his exact look through save and reload,
  Studio edits included (test). Looks are still seeded from the player id, so the card, the Studio
  and the match always build the same person.
* Commits: `5ef70cd` (realism), `b5b1464` (Studio), and the commit with this report.

## Implemented but not fully tested

* Speed on real devices: measured only on the build machine's software GPU.
* `render_portrait.py` was run with Blender 5.3 (the `bpy` module) on Linux, on two exports.

## Partial

* **Photorealism:** a clear step up, but the players still read as high-quality game models, not
  photographs. The limit is the open (CC0) base body and real-time browser rendering.
* **Milestones C to G:** generation, body, kit and animation were not reworked in this round;
  they already run on the shared model, so every improvement above reaches every player at once.
* **Dreadlocks cost:** about 17,000 extra triangles per player. A lighter version for far-away
  match players is the next step for phones.
* In Blender, hair is smoother than in the game, because the strand and rope detail is drawn by the
  game's shaders and is not part of the .glb.

## Not done

* **AI-generated photo faces:** no image-generation service could be reached from the build
  machine, and no paid service was used. The four reference images supplied were used only to judge
  the level of realism; nothing in the game copies them.
* **A Blender render for every player:** the game is a static site and each career builds a new
  world of more than 1,000 players, so there is no fixed list to render. Cards are rendered in the
  browser from each player's own model, which is what keeps card, Studio and match the same person.
