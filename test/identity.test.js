// Round 4 photo identity: one player per career carries a permanent identity record (portrait, face
// texture, fitted 3D head) that every view of him reads through his look, that survives save/load,
// that never changes a result, and that falls back to his own look when the pack is missing.
// Also covers the asset import check (PNG, JPEG, GLB, glTF) used by the Player Studio.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { GameWorld } = require('../src/index.js');
const { stateHash, decode } = require('../src/saveStore.js');
const { assertWorldInvariants } = require('../src/engine/seasonEngine.js');
const { mergeForRenderer } = require('../src/studio/appearanceService');
const IDENTITY = require('../src/identity');
const AI = require('../public/asset-import.js');

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const roundTrip = (w) => GameWorld.fromSave(JSON.parse(JSON.stringify(w.toSave())));
const proto = (w) => w.players.get(w.flags.identityProto);
// A save without any identity data, so two careers can be compared on their football alone. The
// looks stored with the last match's line-ups are a picture of the players, not a result, so they
// go too.
const strip = (save) => {
  const s = JSON.parse(JSON.stringify(save));
  for (const p of s.players || []) delete p.identity;
  if (s.flags) delete s.flags.identityProto;
  const noLooks = o => { if (o && typeof o === 'object') { delete o.look; for (const v of Object.values(o)) noLooks(v); } };
  noLooks(s.lastMatch);
  return s;
};

describe('photo identity record', () => {
  it('gives exactly one squad player of a new career the prototype identity', () => {
    const w = new GameWorld({ seed: 5 });
    const id = w.flags.identityProto;
    expect(id).toBeTypeOf('number');
    const holders = [...w.players.values()].filter(p => p.identity);
    expect(holders.map(p => p.id)).toEqual([id]);
    const p = proto(w);
    expect(p.clubId).toBe(w.club().id);
    expect(p.position).not.toBe('GK');
    expect(p.identity).toEqual({ v: 1, pack: 'proto-01', since: w.season });
  });

  it('chooses the same player every time for the same career, without random numbers', () => {
    const a = new GameWorld({ seed: 31 }), b = new GameWorld({ seed: 31 });
    expect(a.flags.identityProto).toBe(b.flags.identityProto);
    // Choosing again on a career that has him changes nothing.
    const before = JSON.stringify(a.toSave());
    expect(IDENTITY.ensurePrototype(a)).toBeNull();
    expect(JSON.stringify(a.toSave())).toBe(before);
  });

  it('never changes a result: a career plays out the same with or without the identity', () => {
    const a = new GameWorld({ seed: 99, startCountry: 'England' });
    const b = GameWorld.fromSave(JSON.parse(JSON.stringify(a.toSave())));
    for (const p of b.players.values()) delete p.identity;
    for (let i = 0; i < 6; i++) { a.stepWeek({}); b.stepWeek({}); }
    expect(stateHash(strip(b.toSave()))).toBe(stateHash(strip(a.toSave())));
  });

  it('survives save and load, and the career continues identically', () => {
    const a = new GameWorld({ seed: 12 });
    for (let i = 0; i < 3; i++) a.stepWeek({});
    const b = roundTrip(a);
    expect(b.flags.identityProto).toBe(a.flags.identityProto);
    expect(proto(b).identity).toEqual(proto(a).identity);
    expect(stateHash(b.toSave())).toBe(stateHash(a.toSave()));
    for (let i = 0; i < 3; i++) { a.stepWeek({}); b.stepWeek({}); }
    expect(stateHash(b.toSave())).toBe(stateHash(a.toSave()));
  });

  it('an older career save gets the prototype once on load, keeping everything else', () => {
    const v6 = decode(fs.readFileSync(new URL('./fixtures/save_v6_week5.json.gz', import.meta.url)));
    const w = GameWorld.fromSave(v6);
    assertWorldInvariants(w);
    const id = w.flags.identityProto;
    expect(id).toBeTypeOf('number');
    expect(proto(w).clubId).toBe(w.club().id);
    // Loading it again keeps the same man.
    const again = roundTrip(w);
    expect(again.flags.identityProto).toBe(id);
    expect([...again.players.values()].filter(p => p.identity).length).toBe(1);
  });

  it('keeps him when he is sold or moves on, and does not hand it to anyone else', () => {
    const w = new GameWorld({ seed: 8 });
    const p = proto(w);
    const other = [...w.clubs.values()].find(c => c.id !== w.club().id);
    p.clubId = other.id; // a transfer, as far as his identity is concerned
    w.club().squad.splice(w.club().squad.indexOf(p), 1);
    const b = roundTrip(w);
    expect(b.players.get(p.id).identity.pack).toBe('proto-01');
    expect([...b.players.values()].filter(x => x.identity).length).toBe(1);
  });

  it('reaches every view of him through his look', () => {
    const w = new GameWorld({ seed: 5 });
    const p = proto(w);
    const look = mergeForRenderer(p);
    expect(look.identity.pack).toBe('proto-01');
    expect(look.identity.portrait).toBe('identities/proto-01/portrait.webp');
    expect(look.identity.face.full).toBe('identities/proto-01/face.webp');
    expect(Object.keys(look.identity.morphs).length).toBeGreaterThan(8);
    // card / profile / transfers
    expect(p.toJSON().look.identity.pack).toBe('proto-01');
    // the full record lists every part of him
    const r = IDENTITY.record(p);
    for (const k of ['playerId', 'portrait', 'faceTexture', 'head', 'body', 'hair', 'skinMaterial', 'anim']) expect(r[k], k).toBeTruthy();
    expect(r.playerId).toBe(p.id);
    // nobody else gets it
    const plain = [...w.players.values()].find(x => x.id !== p.id);
    expect(mergeForRenderer(plain).identity).toBeUndefined();
  });

  it('falls back to his own look when the pack is unknown or the record is damaged', () => {
    const w = new GameWorld({ seed: 5 });
    const p = proto(w);
    const own = mergeForRenderer({ ...p, identity: undefined });
    for (const bad of [{ v: 1, pack: 'proto-99' }, { v: 2, pack: 'proto-01' }, 'proto-01', null, { pack: 'proto-01' }]) {
      const lk = mergeForRenderer({ ...p, identity: bad });
      expect(lk.identity).toBeUndefined();
      expect(lk).toEqual(own);
      expect(IDENTITY.record({ ...p, identity: bad })).toBeNull();
    }
    expect(IDENTITY.assign(w, p, 'no-such-pack')).toBeNull();
  });

  it('every file the pack names exists and stays within its size budget', () => {
    for (const P of Object.values(IDENTITY.PACKS)) {
      const files = [P.portrait.file, P.portrait.shirtMask, P.face.full, P.face.match, P.head.base];
      for (const f of files) expect(fs.existsSync(path.join(PUB, f)), f).toBe(true);
      const kb = f => fs.statSync(path.join(PUB, f)).size / 1024;
      expect(kb(P.face.full)).toBeLessThan(120);
      expect(kb(P.face.match)).toBeLessThan(40);
      expect(kb(P.portrait.file)).toBeLessThan(40);
      const web = f => fs.readFileSync(path.join(PUB, f)).subarray(0, 12).toString('latin1');
      for (const f of [P.portrait.file, P.face.full, P.face.match]) expect(web(f)).toMatch(/^RIFF....WEBP/s);
      for (const v of Object.values(P.head.morphs)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1.2); }
    }
  });

  it('the athlete model has the face morphs the fitted head uses', () => {
    const idx = JSON.parse(fs.readFileSync(path.join(PUB, 'models/athletes/index.json'), 'utf8'));
    const names = new Set(idx.targets);
    for (const k of Object.keys(IDENTITY.PACKS['proto-01'].head.morphs)) expect(names.has(k), k).toBe(true);
  });

  it('the renderer, portraits and offline cache know the identity files', () => {
    const m3 = fs.readFileSync(path.join(PUB, 'match3d.js'), 'utf8');
    expect(m3).toMatch(/athleteIdentitySkin/);
    expect(m3).toMatch(/ATH_ID_FAILED/); // falls back to the stock skin if the photo texture fails
    const pt = fs.readFileSync(path.join(PUB, 'portraits.js'), 'utf8');
    expect(pt).toMatch(/photoPortrait/);
    const sw = fs.readFileSync(path.join(PUB, 'sw.js'), 'utf8');
    expect(sw).toMatch(/identities/);
  });
});

// ── asset import check ──
const png = (w, h) => {
  const b = Buffer.alloc(57);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b[24] = 8; b[25] = 2;
  return new Uint8Array(b);
};
const jpeg = (w, h, end = true) => {
  const parts = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0,
    0xff, 0xc0, 0x00, 0x11, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1,
    0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0, 1, 2, 3];
  if (end) parts.push(0xff, 0xd9);
  return new Uint8Array(parts);
};
const gltfJson = (extra = {}) => ({ asset: { version: '2.0' }, meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], ...extra });
const glb = (json, { version = 2, badLength = false } = {}) => {
  let j = Buffer.from(JSON.stringify(json)); while (j.length % 4) j = Buffer.concat([j, Buffer.from(' ')]);
  const len = 12 + 8 + j.length;
  const b = Buffer.alloc(len);
  b.write('glTF', 0, 'latin1'); b.writeUInt32LE(version, 4); b.writeUInt32LE(badLength ? len + 40 : len, 8);
  b.writeUInt32LE(j.length, 12); b.writeUInt32LE(0x4e4f534a, 16); j.copy(b, 20);
  return new Uint8Array(b);
};
const text = s => new Uint8Array(Buffer.from(s));

describe('asset import check', () => {
  it('accepts good PNG and JPEG pictures and reads their size', () => {
    const a = AI.validate('face.png', png(512, 640));
    expect(a.ok).toBe(true); expect(a.kind).toBe('png'); expect([a.width, a.height]).toEqual([512, 640]);
    const b = AI.validate('face.jpg', jpeg(800, 600));
    expect(b.ok).toBe(true); expect(b.kind).toBe('jpeg'); expect([b.width, b.height]).toEqual([800, 600]);
  });

  it('refuses pictures that are too small, too large, renamed or not pictures', () => {
    expect(AI.validate('tiny.png', png(16, 16)).ok).toBe(false);
    expect(AI.validate('huge.png', png(9000, 9000)).ok).toBe(false);
    expect(AI.validate('face.png', jpeg(400, 400)).ok).toBe(false); // a JPEG named .png
    expect(AI.validate('face.png', text('hello')).ok).toBe(false);
    expect(AI.validate('empty.png', new Uint8Array(0)).ok).toBe(false);
    const cut = AI.validate('cut.jpg', jpeg(400, 400, false));
    expect(cut.ok).toBe(true); expect(cut.warnings.length).toBeGreaterThan(0);
  });

  it('accepts a GLB and a glTF with a mesh, and refuses broken or unsafe ones', () => {
    expect(AI.validate('p.glb', glb(gltfJson())).ok).toBe(true);
    expect(AI.validate('p.glb', glb(gltfJson(), { version: 1 })).ok).toBe(false);
    expect(AI.validate('p.glb', glb(gltfJson(), { badLength: true })).ok).toBe(false);
    expect(AI.validate('p.glb', glb({ asset: { version: '2.0' } })).ok).toBe(false); // no mesh
    expect(AI.validate('p.gltf', text(JSON.stringify(gltfJson()))).ok).toBe(true);
    expect(AI.validate('p.gltf', text('{not json')).ok).toBe(false);
    expect(AI.validate('p.gltf', text(JSON.stringify(gltfJson({ asset: { version: '1.0' } })))).ok).toBe(false);
    // a glTF may not pull files from elsewhere
    expect(AI.validate('p.gltf', text(JSON.stringify(gltfJson({ buffers: [{ uri: 'https://example.com/x.bin', byteLength: 4 }] })))).ok).toBe(false);
    expect(AI.validate('p.gltf', text(JSON.stringify(gltfJson({ extensionsRequired: ['VENDOR_unknown'] })))).ok).toBe(false);
  });

  it('refuses files over the size limit', () => {
    const big = new Uint8Array(AI.LIMITS.bytes + 1); big.set(png(512, 512));
    expect(AI.validate('big.png', big).ok).toBe(false);
  });

  it('accepts the game\'s own athlete model and identity pictures', () => {
    const g = AI.validate('athlete.glb', new Uint8Array(fs.readFileSync(path.join(PUB, 'models/athletes/athlete.glb'))));
    expect(g.errors).toEqual([]); expect(g.ok).toBe(true); expect(g.meshes).toBeGreaterThan(0);
    const m = AI.validate('shirt-mask.png', new Uint8Array(fs.readFileSync(path.join(PUB, 'identities/proto-01/shirt-mask.png'))));
    expect(m.ok).toBe(true);
  });

  it('the Player Studio checks every import before it changes a look', () => {
    const html = fs.readFileSync(path.join(ROOT, 'studio/index.html'), 'utf8');
    expect(html).toMatch(/asset-import\.js/);
    expect(html).toMatch(/\.gltf/); expect(html).toMatch(/\.png/);
    const app = fs.readFileSync(path.join(ROOT, 'studio/js/app.js'), 'utf8');
    expect(app).toMatch(/GafferAssetImport/);
    expect(app).toMatch(/look is unchanged/);
  });
});
