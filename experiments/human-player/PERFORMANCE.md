# Human pipeline lab measurements

Measurements captured on this Windows development system on 2026-12-01 in Chrome headless with SwiftShader software WebGL. These are asset and scene diagnostics; they are **not** physical-GPU or phone performance claims.

## High-detail local candidate

| Measurement | Result |
|---|---:|
| GLB source size | 32,013,480 bytes (30.5 MiB) |
| Height | 1.69 m |
| Skinned joints | 69 |
| Mesh triangles | 70,440 |
| WebGL draw calls | 1 |
| Named morph targets | 34 facial expression/viseme targets |
| Clips parsed by Three.js r170 | 259 |
| Animation tracks parsed by Three.js | 23,310 |
| Image/texture entries | 19 / 19 |
| Headless SwiftShader sample | 1.2 FPS average, 1,502.3 ms p95 frame time |

The detailed GLB does load and render, and its embedded clips use the candidate's own skeleton. The file is large primarily because it contains hundreds of animation clips. Its expression targets provide facial poses; this sample does not expose separate face-identity shapes. A single draw call is promising for rendering, but the asset's download and animation data make it unsuitable for 22 direct copies without LOD, clip pruning, and likely texture/mesh optimisation.

## Existing Gaffer athlete, 22-instance scene

| Measurement | Result |
|---|---:|
| Loaded characters | 22 |
| Match-LOD model triangles rendered | 520,552 total |
| WebGL draw calls | 419 |
| Headless virtual-time sample | 0 FPS average, 17,446.4 ms p95 frame time |

The 22-player scene completed loading and showed 22 skinned characters. Chrome's headless virtual-time capture was dominated by SwiftShader and multi-minute page processing; its reported frame time is not representative of normal interactive Chrome on this PC. Use the lab's live counters in a regular browser, then repeat on a physical Android phone before setting performance targets. The scene's 419 draw calls and approximately 521k triangles are useful counters to address in a later instancing/material-batching pass; no optimisation or frame-rate claim is made here.

The single-player full-detail lab initially reported 18,761 triangles and 29 draw calls while the `view.body` status still read "loading athlete". That capture is recorded as the visible fallback/initial-load state, not proof the 37-target athlete model had completed loading.

## Limits

- Native interactive-browser control was unavailable in this session. Screenshots and counters came from a headless local browser; software rendering is not a physical GPU test.
- The planted-foot diagnostic is the repository's existing in-place match locomotion measurement. It reports the aggregate sample for the current 22-player roster and does not yet calculate contact percentiles or directional-turn/acceleration matrices.
- The candidate model has no integrated ball or authoritative match events. Its football actions are posed independently; no boot-to-ball result was measured.
- The 22-player view is a load scene, not a formation or simulated match.

