# Project the photo onto the fitted head, into the athlete's skin-atlas layout (face texture), with the
# hidden side filled from the mirrored point, lighting flattened, and the rest of the body toned to match.
import os, sys, json, numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glb, front, rast
R = front.R
def bilinear(img, x, y):
    H, W = img.shape[:2]; x = np.clip(x, 0, W - 1.001); y = np.clip(y, 0, H - 1.001)
    x0 = x.astype(int); y0 = y.astype(int); fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    return img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy) + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy
def blur(a, r):
    import cv2
    b = cv2.GaussianBlur(a.astype(np.float32), (0, 0), r)
    return b.reshape(a.shape)
def run(photo, fitj, base_skin, out_prefix, TW=1024, TH=1280):
    idx = json.load(open(R + 'index.json')); S = glb.skin(R + 'athlete.glb', idx['targetScale'])
    F = json.load(open(fitj)); cam = F['cam']; R2 = np.array(cam['R2']); sc = cam['s']; t = np.array(cam['t']); view = np.array(cam['view'])
    P = front.head(S, F['w']); I = S['I']; N = front.normals(P, I)
    img = np.asarray(Image.open(photo).convert('RGB')).astype(np.float64) / 255; PH, PW = img.shape[:2]
    # visibility buffer in the photo
    pxy = sc * P @ R2.T + t; dep = P @ view
    tc = P[I].mean(1); head = tc[:, 1] > 1.40
    ptid, _, pz = rast.raster(pxy, dep, I, PW, PH, head & ((N[I].mean(1) @ view) > -0.2))
    # every texel of the skin (not the eye strip)
    uvxy = S['UV'] * [TW, TH]
    ttid, tbary, _ = rast.raster(uvxy, np.zeros(len(P)), I, TW, TH, head & (S['UV'][I].mean(1)[:, 1] < 0.8))
    m = ttid >= 0; tt = ttid[m]; bb = tbary[m]
    X = (P[I[tt]] * bb[..., None]).sum(1); Nn = (N[I[tt]] * bb[..., None]).sum(1); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
    def sample(X, Nn):
        q = sc * X @ R2.T + t; d = X @ view
        xi = np.clip(q[:, 0].astype(int), 0, PW - 1); yi = np.clip(q[:, 1].astype(int), 0, PH - 1)
        vis = (d > pz[yi, xi] - 0.004) & (q[:, 0] > 2) & (q[:, 0] < PW - 2) & (q[:, 1] > 2) & (q[:, 1] < PH - 2)
        fac = np.clip((Nn @ view - 0.15) / 0.35, 0, 1) * vis
        c = bilinear(img, q[:, 0], q[:, 1]); L = c @ [0.3, 0.59, 0.11]
        fac *= 1 - np.clip((L - 0.3) / 0.1, 0, 1) * (1 - np.clip((c[:, 0] - c[:, 2] - 0.03) / 0.05, 0, 1))   # not the bright grey stand behind him
        fac *= 1 - np.clip((L - 0.13) / 0.05, 0, 1) * (1 - np.clip((c[:, 0] - c[:, 2] - 0.02) / 0.03, 0, 1)) * (X[:, 1] < 1.645)   # nor grey light on his face that is not his skin (not on the hair)
        return c, fac
    c1, f1 = sample(X, Nn)
    Xm = X * [-1, 1, 1]; Nm = Nn * [-1, 1, 1]
    c2, f2 = sample(Xm, Nm)
    wsum = f1 + f2 * (1 - f1) + 1e-9
    col = (c1 * f1[:, None] + c2 * (f2 * (1 - f1))[:, None]) / wsum[:, None]
    cover = np.clip(f1 + f2 * (1 - f1), 0, 1)
    # only the face, hair line and ears: a soft limit below the jaw (the photo's collar)
    neck = np.clip((X[:, 1] - 1.47) / 0.04, 0, 1)
    cover *= neck
    T = np.zeros((TH, TW, 3)); C = np.zeros((TH, TW))
    T[m] = col; C[m] = cover
    # flatten the photo's light: divide out its broad shading, keep the detail and the colour of features
    lowT = blur(T * C[..., None], 22); lowC = blur(C[..., None], 22) + 1e-6; low = lowT / lowC
    face = (C > 0.6) & (np.arange(TH)[:, None] < TH)
    tone = np.median(T[face], 0)
    lum = lambda a: a @ [0.3, 0.59, 0.11]
    gain = (lum(tone) / np.maximum(lum(low), 1e-3))[..., None] ** 0.75
    flat = np.clip(T * gain, 0, 1)
    # the rest of him: the stock skin of his group, toned to the photo's skin
    base = np.asarray(Image.open(base_skin).convert('RGB')).astype(np.float64) / 255
    bm = base[:int(TH * 0.8)].reshape(-1, 3); bm = bm[bm.sum(1) > 0.1]
    toned = base * (tone / np.median(bm, 0))
    toned[int(TH * 0.8):] = base[int(TH * 0.8):]                 # the eye strip as it is
    a = blur(C[..., None], 4)[..., 0]; a = np.clip((a - 0.15) / 0.6, 0, 1)
    a[int(TH * 0.8):] = 0
    outp = np.clip(toned * (1 - a[..., None]) + flat * a[..., None], 0, 1)
    Image.fromarray((outp * 255).astype(np.uint8)).save(out_prefix + '.png')
    print('tone', (tone * 255).round(), 'covered texels', int((C > 0.5).sum()))
    json.dump({'tone': '#%02x%02x%02x' % tuple((np.clip(tone, 0, 1) * 255).astype(int))}, open(out_prefix + '.json', 'w'))
if __name__ == '__main__':
    run(*sys.argv[1:5])
