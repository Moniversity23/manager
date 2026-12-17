import numpy as np, sys
from PIL import Image
d = sys.argv[1]; out = sys.argv[2]
near, wide = np.load(f'{d}/near.npy'), np.load(f'{d}/wide.npy')
# Empty texels (outside the islands, after the bake margin) stay white: no darkening anywhere unexpected.
mask = (near > 0.001) | (wide > 0.001)
n = np.where(mask, np.clip(near, 0, 1), 1.0); w = np.where(mask, np.clip(wide, 0, 1), 1.0)
rgb = np.stack([n, w, np.sqrt(n * w)], -1)
Image.fromarray((rgb * 255 + 0.5).astype(np.uint8)).save(out, 'WEBP', quality=88, method=6)
print('ok')
