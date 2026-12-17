# Frontal render of the game's own head (orthographic), textured with its stock skin, for landmarking.
import os, sys, json, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glb, rast
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'public', 'models', 'athletes') + os.sep
def head(S, w=None):
    P = S['P'].copy()
    for k, v in (w or {}).items(): P += S['T'][k] * v
    return P
def normals(P, I):
    n = np.zeros_like(P); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    for k in range(3): np.add.at(n, I[:, k], f)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
VIEW = dict(cx=0.0, cy=1.60, span=0.30, W=600)
def project(P, v=VIEW):
    s = v['W'] / v['span']
    return np.stack([(P[:, 0] - v['cx']) * s + v['W'] / 2, (v['cy'] - P[:, 1]) * s + v['W'] / 2], 1)
def render(S, P, tex, v=VIEW):
    I = S['I']; xy = project(P, v); W = v['W']
    sel = (P[I].mean(1)[:, 1] > 1.42)
    tid, bary, zb = rast.raster(xy, P[:, 2], I, W, W, sel)
    T = np.asarray(tex).astype(np.float64) / 255; th, tw = T.shape[:2]
    N = normals(P, I); out = np.full((W, W, 3), 0.55)
    m = tid >= 0; tt = tid[m]; bb = bary[m]
    uv = (S['UV'][I[tt]] * bb[..., None]).sum(1)
    col = T[np.clip((uv[:, 1] * th).astype(int), 0, th - 1), np.clip((uv[:, 0] * tw).astype(int), 0, tw - 1)]
    nn = (N[I[tt]] * bb[..., None]).sum(1); nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    L = np.array([0.25, 0.45, 1.0]); L /= np.linalg.norm(L)
    sh = 0.35 + 0.75 * np.clip(nn @ L, 0, 1)
    out[m] = np.clip(col * sh[:, None] * 1.25, 0, 1)
    return (out * 255).astype(np.uint8), tid, bary
if __name__ == '__main__':
    idx = json.load(open(R + 'index.json'))
    S = glb.skin(R + 'athlete.glb', idx['targetScale'])
    w = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
    P = head(S, w)
    img, tid, bary = render(S, P, Image.open(R + 'skin-young_caucasian.webp').convert('RGB'))
    Image.fromarray(img).save(sys.argv[1])
    np.savez(sys.argv[1] + '.npz', tid=tid, bary=bary)
