# Fit the game's head to the photo: a scaled-orthographic camera and the athlete's face shape targets
# (bounded least squares), from MediaPipe landmarks on the photo and on a frontal render of the base head.
import os, sys, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glb, front
R = front.R
FACE = ['headSquare', 'headRound', 'headVJaw', 'headWide', 'headNarrow', 'chinWide', 'chinNarrow', 'chinOut', 'chinIn', 'jawStrong', 'cheekHigh', 'noseWide', 'noseNarrow', 'noseLong',
        'noseShort', 'noseHump', 'mouthWide', 'mouthNarrow', 'lipsFull', 'lipsThin', 'eyesBig', 'eyesSmall', 'eyesWide', 'eyesClose', 'browLow', 'foreheadTall', 'afr', 'asi', 'cau', 'older', 'younger']
def bls(A, b, lo, hi, lam, prior):
    # min |A w - b|^2 + lam |w - prior|^2, lo <= w <= hi (coordinate descent)
    G = A.T @ A + lam * np.eye(A.shape[1]); h = A.T @ b + lam * prior
    w = np.clip(prior.copy(), lo, hi)
    for _ in range(400):
        for j in range(len(w)):
            r = h[j] - G[j] @ w + G[j, j] * w[j]
            w[j] = np.clip(r / G[j, j], lo[j], hi[j])
    return w
def anchors(S, lmj, npz):
    d = np.load(npz); tid, bary = d['tid'], d['bary']; I = S['I']
    out = []
    for i, (x, y, z) in enumerate(json.load(open(lmj))['pts']):
        xi, yi = int(round(x - 0.5)), int(round(y - 0.5))
        if 0 <= xi < tid.shape[1] and 0 <= yi < tid.shape[0] and tid[yi, xi] >= 0: out.append((i, I[tid[yi, xi]], bary[yi, xi]))
    return out
def run(photo_lm, front_lm, npz, out, bounds=None, lam=0.02):
    # bounds: optional JSON file {target: [lo, hi]} to hold a target (lo == hi), cap it, or leave it out ([0, 0])
    idx = json.load(open(R + 'index.json')); S = glb.skin(R + 'athlete.glb', idx['targetScale'])
    an = anchors(S, front_lm, npz)
    Q = np.array(json.load(open(photo_lm))['pts'])[:, :2]
    ids = np.array([a[0] for a in an]); V = np.array([a[1] for a in an]); B = np.array([a[2] for a in an])
    A0 = (S['P'][V] * B[..., None]).sum(1)                                   # n x 3
    D = np.stack([(S['T'][k][V] * B[..., None]).sum(1) for k in FACE], -1)   # n x 3 x K
    q = Q[ids]; K = len(FACE); w = np.zeros(K); prior = np.zeros(K)
    lo, hi = np.zeros(K), np.full(K, 1.2)
    for k, (a, b) in (json.load(open(bounds)).items() if bounds else []):
        if k in FACE: lo[FACE.index(k)], hi[FACE.index(k)] = a, b
    prior = np.clip(prior, lo, hi)
    nrm = front.normals(S['P'], S['I']); Nl = (nrm[V] * B[..., None]).sum(1)
    use = np.ones(len(ids), bool)
    for it in range(12):
        X = A0 + D @ w
        Xh = np.c_[X, np.ones(len(X))]
        M = np.linalg.lstsq(Xh[use], q[use], rcond=None)[0].T                # 2 x 4
        U, s, Vt = np.linalg.svd(M[:, :3], full_matrices=False); sc = s.mean(); R2 = U @ Vt
        t = (q[use] - sc * X[use] @ R2.T).mean(0)
        view = np.cross(R2[0], R2[1]); view /= np.linalg.norm(view)
        # image y runs down: the camera looks along -view or +view; pick the side facing the face
        if (Nl @ view).mean() < 0: view = -view
        use = (Nl @ view) > 0.2
        Am = np.concatenate([sc * np.einsum('ij,njk->nik', R2, D[use])]).reshape(-1, K)
        bm = (q[use] - t - sc * A0[use] @ R2.T).reshape(-1)
        w = bls(Am, bm, lo, hi, lam * (Am ** 2).sum() / K, prior)
        res = np.linalg.norm((q - t - sc * (A0 + D @ w) @ R2.T)[use], axis=1).mean()
        print(it, 'used', use.sum(), 'resid px', round(res, 2), 'scale', round(sc, 1))
    yaw = np.degrees(np.arctan2(view[0], view[2]))
    W = {k: round(float(v), 3) for k, v in zip(FACE, w) if v > 0.02}
    json.dump({'w': W, 'cam': {'R2': R2.tolist(), 's': sc, 't': t.tolist(), 'view': view.tolist()}, 'resid': res, 'yaw': yaw}, open(out, 'w'), indent=1)
    print('yaw', round(yaw, 1), W)
if __name__ == '__main__':
    run(*sys.argv[1:6])
