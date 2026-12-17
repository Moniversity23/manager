# The Gaffer: merged realism and gameplay directive, with a verification matrix (2026-12-17)

The owner sent two near-identical directives on 2026-12-17: "Mandatory 3D football realism and
gameplay completion project" and "Production gameplay and 3D realism completion directive". This
file merges them into one list of requirements and records, for each one, what the code does now,
what was changed in this round, how it was checked, and what remains. Nothing here is claimed
without a check that was actually run; anything not checked says so.

## Shared ground rules (both directives agree)
* Keep Three.js r170, the existing architecture, saves, player identities, the PWA and offline play.
* The engine (`src/engine/matchEngine.js`) decides every result. The 2D/3D views only show it.
* Audit first, then improve, then prove: `npm test`, `npm run build`, `npm run soak -- 10`, browser
  checks. No fabricated screenshots or figures; no false completion.
* No real players' names, faces or likenesses, no real clubs, badges, kits or sponsors, and no copying
  of another game's art. Reference pictures (EA FC, PES, Dream League) set the level of realism only.
* No paid services without the owner's permission.

Where the two texts differ, the stricter wording was kept. The Windows folder paths in the
directives are the owner's machine; this work uses the GitHub repository.

## Verification matrix

| Area | State before this round | This round | Checked by | Still to do |
| --- | --- | --- | --- | --- |
| View choice (3D, 2D, key moments, radio, instant result) | Settings only; after choosing Instant result there was no way back from the dashboard | Picker under Continue on the dashboard (`viewPicker`, `setViewMode`) | Headless screenshot: five buttons, current one lit; switching re-renders | None |
| Player card portraits | 3D athlete portraits, but only when the view was 3D or 2D; Instant result fell back to cartoon avatars | Portraits draw in every view mode; collar holes closed (two-sided kit); lips no longer covered by moustache shells; physical skin sheen restored (wrong cache-key check); softer three-point light; photo finish (vignette, warm grade, film grain); skin atlases cleaned of the MakeHuman text; portrait `VERSION` `p4` | Before/after portrait renders in headless Chrome; squad cards in Instant mode show 3D portraits | True photographic (AI-generated) faces need an image-generation service; this build machine cannot reach one (huggingface.co is blocked by its network policy), so none were made. Dreadlock hair renders as ribbons over the scalp. A faint dark mark under the jaw on some faces is unexplained |
| Faces, skin, hair, bodies | MakeHuman CC0 athletes, baked skin detail, 11 hairstyles, beards | See portraits row | As above | Hand-sculpted heads, tattoos, sleeves, headbands |
| Kits | Generated, original | No change | — | Studio-designed kits in portraits |
| Animation: dribbling | Procedural touches over the run clip (no dedicated clip) | Reviewed, unchanged | Clip list (66 clips) | A mocap dribble set; none with a commercial licence was reachable from here |
| Animation: passing, shooting, keepers | Ara clips: passes, shots, first touch, headers, tackles, catches, punches, dives | Reviewed, unchanged | Clip list | More keeper saves (tip-over, one-handed) |
| Ball physics, AI, attribute effects | Engine-driven; view follows engine events | Unchanged (engine untouchable for determinism) | `npm test` (live-match, determinism suites) | — |
| Stadium, crowd, broadcast, sound | Sky, skyline, crowd, broadcast cards, commentary | Unchanged | — | Real-device frame rate and sound |
| Transfers | Market listed players the club could never afford (a 4th-tier club saw 70-87 rated targets) | Assistant's shortlist (affordable and better than your best in that position); a fit line on every row ("+N on your best CM", "Backup for you", "over budget"); filters: within budget, would start for you, best deals first | Headless screenshots of the market and the deal sort | Scout-led shortlists by role |
| Training | A focus and an intensity only | Coach's training report: squad averages by area with the weakest marked and a one-tap "Train X", fitness warning, who improved this season, young players with most room to grow and a one-tap key-skills plan | Headless text and screenshot of the report | Individual drills |
| Young players | Academy section existed | Surfaced in the training report (age 21 and under, room to grow) | As above | — |
| Engagement | Level card, scouting report, challenges | "The race": the club to catch, the club to stay ahead of, points to the next better zone, weeks left | Headless screenshot after four played weeks | Season objectives tied to rewards |
| Performance | Frame governor | Unchanged | — | Measure on a real phone |

## Tests run for this round
Recorded in `docs/INTEGRATION_CHANGELOG.md` under "Round 2: realism and play review (2026-12-17)".
