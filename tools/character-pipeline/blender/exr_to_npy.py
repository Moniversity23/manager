import bpy, numpy as np, sys
outdir = sys.argv[-1]
def load(n):
    im = bpy.data.images.load(f'{outdir}/ath-{n}.exr'); w, h = im.size
    a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1, :, 0]   # top row first
    return a
near, wide = load('near'), load('wide')
np.save(f'{outdir}/near.npy', near); np.save(f'{outdir}/wide.npy', wide)
print(near.shape, near.min(), near.max(), np.percentile(near[near>0.01], [1,5,25,50]), np.percentile(wide[wide>0.01], [1,5,25,50]))
