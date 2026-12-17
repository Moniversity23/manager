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

# Reference portrait of one player (Blender, Cycles)

`render_portrait.py` renders a footballer exported from the Player Studio (**Export .glb**) as a
head-and-shoulders portrait: path traced, subsurface skin, rough hair, key, fill and rim lights, a
dark backdrop. It finds which way he faces from the mesh and frames him from the `head` bone.

```
python -m pip install bpy
python -I render_portrait.py player.glb out.png 512 64      # about 25 s on a laptop CPU
blender -b -P render_portrait.py -- player.glb out.png 512 64
```

It is an offline tool for comparing the in-game portrait with a reference or making one hero image.
The game never needs it: every card is rendered in the browser from the player's own model. The
shader-only parts of the game's look (hair strands, the dreadlock rope twist, the baked skin detail)
are not in the .glb, so the Cycles hair is smoother than in the game.
