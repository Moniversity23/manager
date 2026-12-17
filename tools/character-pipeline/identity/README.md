# Photo identity pipeline (Round 4)

Builds a player's photographic identity pack (`public/identities/<pack>/`) from one face photo:
a portrait, a face texture in the athlete's skin-atlas layout, and the face-shape weights that fit
the game's own head to the photo. The pack is described in `src/identity/packs.js`.

This is an offline build step. Nothing here runs in the game or in the browser.

## Tools

- Python 3 with numpy and Pillow (`front.py`, `fit.py`, `view.py`, `rast.py`, `glb.py`).
- For landmarks and projection (`lm.py`, `proj.py`): also `mediapipe` (Apache-2.0) and
  `opencv-python-headless` (Apache-2.0), for example in a virtual environment.
- The MediaPipe Face Landmarker model `face_landmarker.task` (Apache-2.0), downloaded from
  Google's MediaPipe model page. It is not committed. Point `FACE_LANDMARKER` at it.
- MediaPipe needs `libEGL.so.1` and `libGLESv2.so.2`. On a headless machine without them, the
  copies that ship with Playwright's headless Chrome work through `LD_LIBRARY_PATH`.

No paid service, account or cloud model is used.

## Steps (proto-01)

1. **Crop the face.** `proto-01.crop.json` holds the square crop of the source photo (x0, y0, size)
   scaled to 768 × 768 (`face.png`). The portrait is a separate 340 px crop scaled to 384 px, with
   no brand marks in frame.
2. **Landmarks on the photo:** `python lm.py face.png lm-photo.json`
3. **Frontal render of the base head and its landmarks:**
   `python front.py front0.png` then `python lm.py front0.png lm-front.json`
   (`front0.png.npz` keeps which triangle each pixel shows).
4. **Fit the head:**
   `python fit.py lm-photo.json lm-front.json front0.png.npz fit.json proto-01.bounds.json`
   A scaled-orthographic camera and bounded least squares on the face shape targets.
   One three-quarter photo says little about depth, so `proto-01.bounds.json` holds heritage
   (`afr` 0.6), lip fullness and nose width at values judged from the photo, caps mouth width, and
   leaves out the opposing half of each target pair. The shipped weights are `proto-01.fit.json`
   (6.05 px mean error on the 768 px crop, yaw −46°). Re-running with the committed bounds file
   gives 6.04 px and weights within 0.06 of the shipped ones (age 0.30 against 0.36).
5. **Project the photo onto the fitted head:** `python proj.py face.png fit.json <stock skin.png> tex`
   Visible texels come from the photo; the hidden side of the face is filled from the mirrored
   point. Background and ear greys are rejected, the open mouth is inpainted closed, the light is
   flattened, the body is toned to the photo, and the eye strip stays stock.
6. **Write the pack:** `tex.png` brightened ×1.12 on the head rows, saved as `face.webp` (1024 ×
   1280) and `face-match.webp` (512 × 640); the portrait as `portrait.webp`; the shirt hue mask as
   `shirt-mask.png` (so the shirt takes the club's colour at run time).
7. **Check it:** `python view.py fit.json tex.png sheet.png face.png` renders the head at several
   angles beside the photo.

## Limits

- One low-resolution three-quarter photo: the far side of the face is a mirror, and depth is
  partly guessed (see the bounds file).
- The hair is painted on the texture (a close crop), with a hard edge at the hairline on the far side.
- The body shape is the game's own; only the skin tone follows the photo.
