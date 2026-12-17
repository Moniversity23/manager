// The Gaffer — checks a file before the Player Studio (or the identity tools) uses it.
// PNG and JPEG pictures, binary glTF (.glb) and text glTF (.gltf, with its data inside): the file's
// own bytes decide what it is (never only its name), its size and dimensions are checked, and a 3D
// file must be glTF 2.0 with at least one mesh. Anything that fails is refused with the reason, and
// the player keeps the look he has (the fallback is always his current look).
// Works in the browser (window.GafferAssetImport) and in Node (require) for the tests.
(function (root) {
  const LIMITS = { bytes: 8 * 1024 * 1024, imageMin: 64, imageMax: 4096 };
  const u8 = b => (b instanceof Uint8Array ? b : b instanceof ArrayBuffer ? new Uint8Array(b) : ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : new Uint8Array(0));
  const u32 = (a, o) => (a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0;
  const be32 = (a, o) => ((a[o] << 24) | (a[o + 1] << 16) | (a[o + 2] << 8) | a[o + 3]) >>> 0;
  const be16 = (a, o) => (a[o] << 8) | a[o + 1];
  const text = (a, o = 0, n = a.length - o) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(a.subarray(o, o + n)); } catch { return null; } };

  // What the bytes are: 'png', 'jpeg', 'glb', 'gltf' or null.
  function sniff(bytes) {
    const a = u8(bytes);
    if (a.length >= 8 && a[0] === 0x89 && a[1] === 0x50 && a[2] === 0x4e && a[3] === 0x47 && a[4] === 0x0d && a[5] === 0x0a && a[6] === 0x1a && a[7] === 0x0a) return 'png';
    if (a.length >= 3 && a[0] === 0xff && a[1] === 0xd8 && a[2] === 0xff) return 'jpeg';
    if (a.length >= 12 && a[0] === 0x67 && a[1] === 0x6c && a[2] === 0x54 && a[3] === 0x46) return 'glb';   // "glTF"
    let i = 0; if (a[0] === 0xef && a[1] === 0xbb && a[2] === 0xbf) i = 3;                                       // (a UTF-8 mark)
    while (i < a.length && (a[i] === 0x20 || a[i] === 0x0a || a[i] === 0x0d || a[i] === 0x09)) i++;
    if (a[i] === 0x7b) return 'gltf';                                                                          // "{": JSON
    return null;
  }
  const EXT = { png: ['png'], jpeg: ['jpg', 'jpeg'], glb: ['glb'], gltf: ['gltf'] };

  function pngInfo(a) {
    if (a.length < 33 || be32(a, 12) !== 0x49484452) return { error: 'the PNG has no header chunk' };   // IHDR
    return { width: be32(a, 16), height: be32(a, 20), bitDepth: a[24], colourType: a[25] };
  }
  function jpegInfo(a) {
    let o = 2;
    while (o + 9 < a.length) {
      if (a[o] !== 0xff) { o++; continue; }
      const m = a[o + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { o += 2; continue; }
      if (m === 0xd9 || m === 0xda) break;
      const len = be16(a, o + 2);
      if ((m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: be16(a, o + 5), width: be16(a, o + 7), progressive: m === 0xc2 };
      o += 2 + len;
    }
    return { error: 'the JPEG has no frame header (no size)' };
  }
  function gltfCheck(j, embeddedBin) {
    const errors = [], warnings = [];
    if (!j || typeof j !== 'object') return { errors: ['not a glTF document'], warnings };
    const v = j.asset && j.asset.version;
    if (v !== '2.0') errors.push(`glTF ${v || '(no version)'}: only glTF 2.0 is supported`);
    const meshes = Array.isArray(j.meshes) ? j.meshes.length : 0;
    if (!meshes) errors.push('it has no mesh');
    for (const [k, b] of (j.buffers || []).entries()) {
      if (b.uri == null) { if (!(embeddedBin && k === 0)) errors.push(`buffer ${k} has no data`); }
      else if (!/^data:/.test(b.uri)) errors.push(`buffer ${k} is a separate file (${String(b.uri).slice(0, 40)}): one file only, with its data inside`);
    }
    for (const [k, im] of (j.images || []).entries()) if (im.uri && !/^data:/.test(im.uri)) errors.push(`image ${k} is a separate file: pictures must be inside`);
    const req = j.extensionsRequired || [];
    const known = new Set(['KHR_mesh_quantization', 'EXT_meshopt_compression', 'KHR_texture_transform', 'KHR_materials_emissive_strength', 'EXT_texture_webp']);
    for (const e of req) if (!known.has(e)) errors.push(`it needs the extension ${e}, which the game cannot read`);
    const skins = Array.isArray(j.skins) ? j.skins.length : 0, anims = Array.isArray(j.animations) ? j.animations.length : 0;
    if (!skins) warnings.push('no skeleton: it can be looked at but not animated');
    return { errors, warnings, meshes, skins, animations: anims, studio: !!(j.asset && j.asset.extras && j.asset.extras.gafferStudio) || !!(j.extras && j.extras.gafferStudio) };
  }

  // { ok, kind, size, errors[], warnings[], ...details }. name is the file's name (its extension must
  // agree with its bytes); opts.maxBytes overrides the 8 MB limit.
  function validate(name, bytes, opts = {}) {
    const a = u8(bytes), max = opts.maxBytes || LIMITS.bytes;
    const out = { ok: false, kind: null, size: a.length, errors: [], warnings: [] };
    if (!a.length) { out.errors.push('the file is empty'); return out; }
    if (a.length > max) { out.errors.push(`the file is too large (${(a.length / 1048576).toFixed(1)} MB; ${(max / 1048576).toFixed(0)} MB at most)`); return out; }
    const kind = sniff(a); out.kind = kind;
    if (!kind) { out.errors.push('not a PNG, JPEG, GLB or glTF file'); return out; }
    const ext = String(name || '').toLowerCase().split('.').pop();
    if (name && !EXT[kind].includes(ext)) out.errors.push(`its name says .${ext} but it is a ${kind.toUpperCase()} file`);
    if (kind === 'png' || kind === 'jpeg') {
      const info = kind === 'png' ? pngInfo(a) : jpegInfo(a);
      if (info.error) out.errors.push(info.error);
      else {
        Object.assign(out, { width: info.width, height: info.height });
        if (info.width < LIMITS.imageMin || info.height < LIMITS.imageMin) out.errors.push(`the picture is too small (${info.width}×${info.height}; ${LIMITS.imageMin} px at least)`);
        if (info.width > LIMITS.imageMax || info.height > LIMITS.imageMax) out.errors.push(`the picture is too large (${info.width}×${info.height}; ${LIMITS.imageMax} px at most)`);
        if (kind === 'png' && a.length < 45) out.errors.push('the PNG is cut short');
        if (kind === 'jpeg' && !(a[a.length - 2] === 0xff && a[a.length - 1] === 0xd9)) out.warnings.push('the JPEG may be cut short (no end marker)');
      }
    } else if (kind === 'glb') {
      const version = u32(a, 4), length = u32(a, 8);
      if (version !== 2) out.errors.push(`GLB version ${version}: only version 2 is supported`);
      if (length !== a.length) out.errors.push(`the GLB says ${length} bytes but the file has ${a.length} (cut short or padded)`);
      const jl = u32(a, 12), jt = u32(a, 16);
      if (jt !== 0x4e4f534a || 20 + jl > a.length) out.errors.push('the GLB has no JSON chunk');
      else {
        const s = text(a, 20, jl); let j = null;
        try { j = JSON.parse(s); } catch { out.errors.push('the GLB\'s JSON cannot be read'); }
        if (j) { const hasBin = 20 + jl + 8 <= a.length && u32(a, 20 + jl + 4) === 0x004e4942; const g = gltfCheck(j, hasBin); out.errors.push(...g.errors); out.warnings.push(...g.warnings); Object.assign(out, { meshes: g.meshes, skins: g.skins, animations: g.animations, studio: g.studio }); }
      }
    } else if (kind === 'gltf') {
      const s = text(a); let j = null;
      if (s == null) out.errors.push('the glTF is not UTF-8 text');
      else try { j = JSON.parse(s); } catch { out.errors.push('the glTF\'s JSON cannot be read'); }
      if (j) { const g = gltfCheck(j, false); out.errors.push(...g.errors); out.warnings.push(...g.warnings); Object.assign(out, { meshes: g.meshes, skins: g.skins, animations: g.animations, studio: g.studio }); }
    }
    out.ok = !out.errors.length;
    return out;
  }
  // One line for a person: what the file is, or why it was refused.
  function describe(r) {
    if (!r.ok) return `Refused: ${r.errors[0]}${r.errors.length > 1 ? ` (and ${r.errors.length - 1} more)` : ''}. His look is unchanged.`;
    if (r.kind === 'png' || r.kind === 'jpeg') return `${r.kind.toUpperCase()} picture, ${r.width}×${r.height}.`;
    return `${r.kind === 'glb' ? 'GLB' : 'glTF'} 2.0 model: ${r.meshes} mesh${r.meshes === 1 ? '' : 'es'}${r.skins ? ', skeleton' : ''}${r.animations ? `, ${r.animations} animation${r.animations === 1 ? '' : 's'}` : ''}.`;
  }
  const api = { validate, sniff, describe, LIMITS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GafferAssetImport = api;
})(typeof window !== 'undefined' ? window : globalThis);
