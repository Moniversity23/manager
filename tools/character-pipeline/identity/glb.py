# Minimal GLB reader for the athlete base: the skin primitive's positions, normals, uvs, indices and shape targets.
import json, struct, numpy as np
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def load(path):
    f = open(path, 'rb').read()
    L = struct.unpack('<I', f[12:16])[0]; j = json.loads(f[20:20 + L])
    off = 20 + L; bl = struct.unpack('<I', f[off:off + 4])[0]; binb = f[off + 8: off + 8 + bl]
    def acc(i):
        a = j['accessors'][i]
        dt = CT[a['componentType']]; n = NC[a['type']]; cnt = a['count']
        if 'bufferView' not in a:
            arr = np.zeros((cnt, n), np.float64)
            sp = a.get('sparse')
            if sp:
                ib = j['bufferViews'][sp['indices']['bufferView']]; vb = j['bufferViews'][sp['values']['bufferView']]
                ii = np.frombuffer(binb, CT[sp['indices']['componentType']], count=sp['count'], offset=ib.get('byteOffset', 0) + sp['indices'].get('byteOffset', 0)).astype(np.int64)
                vv = np.frombuffer(binb, dt, count=sp['count'] * n, offset=vb.get('byteOffset', 0) + sp['values'].get('byteOffset', 0)).reshape(-1, n).astype(np.float64)
                if a.get('normalized'): vv = vv / {np.int8: 127., np.uint8: 255., np.int16: 32767., np.uint16: 65535., np.float32: 1.}[dt]
                arr[ii] = vv
            return arr, dt, a
        bv = j['bufferViews'][a['bufferView']]
        st = bv.get('byteStride', 0); o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        isz = np.dtype(dt).itemsize * n
        if st and st != isz:
            raw = np.frombuffer(binb, np.uint8, count=st * (cnt - 1) + isz, offset=o)
            arr = np.stack([np.frombuffer(raw[k * st:k * st + isz].tobytes(), dt) for k in range(cnt)])
        else:
            arr = np.frombuffer(binb, dt, count=cnt * n, offset=o).reshape(cnt, n)
        arr = arr.astype(np.float64) if dt != np.uint32 and dt != np.uint16 or a.get('normalized') else arr
        if a.get('normalized'):
            arr = arr / {np.int8: 127., np.uint8: 255., np.int16: 32767., np.uint16: 65535.}[dt]
        return arr, dt, a
    return j, acc
def skin(path, scale=None):
    j, acc = load(path)
    m = j['meshes'][0]; names = m['extras']['targetNames']
    prim = [p for p in m['primitives'] if j['materials'][p['material']]['name'] == 'skin'][0]
    P, _, _ = acc(prim['attributes']['POSITION']); N, _, _ = acc(prim['attributes']['NORMAL'])
    UV, _, _ = acc(prim['attributes']['TEXCOORD_0']); I, _, _ = acc(prim['indices'])
    T = {}
    for k, t in enumerate(prim.get('targets', [])):
        if 'POSITION' not in t: continue
        d, dt, a = acc(t['POSITION'])
        if not a.get('normalized') and dt in (np.int8, np.int16): d = d / (127. if dt == np.int8 else 32767.)
        T[names[k]] = d * ((scale or {}).get(names[k], 1))
    return dict(P=P, N=N, UV=UV, I=I.reshape(-1, 3).astype(np.int64), T=T, names=names)
