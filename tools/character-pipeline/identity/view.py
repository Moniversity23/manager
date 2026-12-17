# Render the fitted, textured head from a few angles (numpy, Lambert + a little spec) next to the photo.
import os, sys, json, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glb, front, rast
R = front.R
def rot(P, yaw):
    c, s = np.cos(np.radians(yaw)), np.sin(np.radians(yaw)); M = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); return P @ M.T
def shot(S, P, tex, yaw, W=420):
    Pr = rot(P, yaw); v = dict(cx=0.0, cy=1.60, span=0.30, W=W)
    img, tid, bary = front.render(S, Pr, tex, v); return img
if __name__ == '__main__':
    idx = json.load(open(R + 'index.json')); S = glb.skin(R + 'athlete.glb', idx['targetScale'])
    F = json.load(open(sys.argv[1])); P = front.head(S, F['w'])
    tex = Image.open(sys.argv[2]).convert('RGB')
    ims = [Image.open(sys.argv[4]).convert('RGB').resize((420, 420))] if len(sys.argv) > 4 else []
    for yaw in [0, F.get('yaw', -45), -90, 30]: ims.append(Image.fromarray(shot(S, P, tex, yaw)))
    sheet = Image.new('RGB', (420 * len(ims), 420)); [sheet.paste(im, (420 * k, 0)) for k, im in enumerate(ims)]; sheet.save(sys.argv[3])
