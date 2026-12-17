# Small numpy triangle rasteriser: per-pixel triangle id, barycentrics and depth (larger z = nearer).
import numpy as np
def raster(xy, z, tris, W, H, cull=None):
    tid = -np.ones((H, W), np.int64); bary = np.zeros((H, W, 3)); zb = np.full((H, W), -1e9)
    for t, (a, b, c) in enumerate(tris):
        if cull is not None and not cull[t]: continue
        pa, pb, pc = xy[a], xy[b], xy[c]
        x0, x1 = int(max(0, np.floor(min(pa[0], pb[0], pc[0])))), int(min(W - 1, np.ceil(max(pa[0], pb[0], pc[0]))))
        y0, y1 = int(max(0, np.floor(min(pa[1], pb[1], pc[1])))), int(min(H - 1, np.ceil(max(pa[1], pb[1], pc[1]))))
        if x1 < x0 or y1 < y0: continue
        den = (pb[1] - pc[1]) * (pa[0] - pc[0]) + (pc[0] - pb[0]) * (pa[1] - pc[1])
        if abs(den) < 1e-12: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        l0 = ((pb[1] - pc[1]) * (X - pc[0]) + (pc[0] - pb[0]) * (Y - pc[1])) / den
        l1 = ((pc[1] - pa[1]) * (X - pc[0]) + (pa[0] - pc[0]) * (Y - pc[1])) / den
        l2 = 1 - l0 - l1
        m = (l0 >= -1e-6) & (l1 >= -1e-6) & (l2 >= -1e-6)
        if not m.any(): continue
        zz = l0 * z[a] + l1 * z[b] + l2 * z[c]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        m &= zz > sub
        sub[m] = zz[m]
        tid[y0:y1 + 1, x0:x1 + 1][m] = t
        bb = bary[y0:y1 + 1, x0:x1 + 1]; bb[m] = np.stack([l0[m], l1[m], l2[m]], -1)
    return tid, bary, zb
