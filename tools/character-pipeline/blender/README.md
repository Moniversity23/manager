# Skin detail bake (Blender)

`public/models/athletes/skin-detail.webp` is baked in Blender (Cycles) from the game's own athlete
base mesh (`public/models/athletes/athlete.glb`, CC0, see the athletes pipeline). It is original
work made for The Gaffer and is released under CC0 like the base.

- Red: near ambient occlusion (0.035 m): the fine creases (eyelids, nostrils, lips, ears).
- Green: wide ambient occlusion (0.18 m): the broad shading (eye sockets, under the jaw).
- Blue: the two combined (unused by the game; kept for tools).

Rebuild (Blender 4.2+ or the `bpy` wheel; any OS):

```
python -m pip install bpy numpy pillow
python -I bake_detail.py -- ../../../public/models/athletes/athlete.glb /tmp/bake 1024 64   # ~30 s on a CPU
python -I exr_to_npy.py /tmp/bake
python -I pack_detail.py /tmp/bake ../../../public/models/athletes/skin-detail.webp
```

The game reads it in `athleteSkinMaterial` (public/match3d.js) for the full athletes only (close-ups,
portraits); the match athletes are too small on screen to show it.
