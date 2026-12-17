// "Edit his own look" in the Player Studio stores only what was changed over a squad player's own
// look (plus his height and a weight that keeps his build), so a player opened and saved without a
// change looks exactly as he did — on his card, in the Studio and in every match.
import { describe, it, expect } from 'vitest';
const { GameWorld } = require('../src/index');
const { mergeForRenderer } = require('../src/studio/appearanceService');
const { validateProfile } = require('../src/studio/profileSchema');
const A = require('../public/appearance.js');

const KEYS = ['skin', 'hairStyle', 'hairCol', 'grey', 'eyes', 'beardStyle', 'brows', 'head', 'heightCm', 'build', 'faceSeed', 'face', 'body', 'heritage', 'baseBody'];
const pick = lk => Object.fromEntries(KEYS.map(k => [k, lk[k]]));

function untouched(p) {
  const base = mergeForRenderer({ ...p, studioProfile: null });
  const heightCm = Math.round(base.heightCm || 180);
  const appearance = { heightCm, weightKg: A.weightForBuild(base.build, heightCm), age: p.age, position: p.position, nationality: p.nation };
  return { base, profile: validateProfile({ schemaVersion: 1, playerId: p.id, appearance }) };
}

describe('Player Studio: edit his own look', () => {
it('a squad player saved from the Studio without changes keeps his exact look', () => {
  const w = new GameWorld({ seed: 4242 });
  let n = 0;
  for (const p of [...w.players.values()].slice(0, 600)) {
    const { base, profile } = untouched(p);
    const after = mergeForRenderer({ ...p, studioProfile: profile });
    const b = pick(base), a = pick(after);
    // His height is stored as the whole centimetres he is now.
    b.heightCm = Math.round(b.heightCm);
    expect(a, `player ${p.id}`).toEqual(b);
    n++;
  }
  expect(n).toBeGreaterThanOrEqual(600);
});

it('a change made in the Studio changes only that part of him', () => {
  const w = new GameWorld({ seed: 77 });
  const p = [...w.players.values()].find(x => x.age > 20 && x.age < 30);
  const { base, profile } = untouched(p);
  const edited = validateProfile({ ...profile, appearance: { ...profile.appearance, hairStyle: 'dreads', beardStyle: 'goatee' } });
  const after = mergeForRenderer({ ...p, studioProfile: edited });
  expect(after.hairStyle).toBe('dreads');
  expect(after.beardStyle).toBe('goatee');
  for (const k of ['skin', 'eyes', 'brows', 'build', 'faceSeed', 'head']) expect(after[k], k).toEqual(base[k]);
  expect(after.face).toEqual(base.face);
});

it('the Studio shows a squad player with his own nearest choices', () => {
  const lk = { skin: 6, hairStyle: 'waves', hairCol: 0, grey: 0, eyes: 1, beardStyle: 'goatee', brows: 3, heightCm: 186, build: 11 };
  const a = A.lookToStudio(lk);
  expect([a.skinTone, a.hairStyle, a.eyeColour, a.beardStyle, a.eyebrowShape, a.heightCm]).toEqual(['deep', 'waves', 'hazel', 'goatee', 'thick', 186]);
  expect(a.weightKg).toBeGreaterThanOrEqual(45); expect(a.weightKg).toBeLessThanOrEqual(140);
});

it('every player in the world keeps his exact look through save and reload, own-look edits included', () => {
  const w = new GameWorld({ seed: 9 });
  const all = [...w.players.values()];
  const edited = all.filter(x => !x.retired).slice(0, 40);
  for (const p of edited) {
    const { profile } = untouched(p);
    p.studioProfile = validateProfile({ ...profile, appearance: { ...profile.appearance, hairStyle: 'dreads', beardStyle: 'stubble' } });
  }
  const before = new Map(all.map(p => [p.id, JSON.stringify(pick(mergeForRenderer(p)))]));
  const w2 = GameWorld.fromSave(JSON.parse(JSON.stringify(w.toSave())));
  let n = 0;
  for (const [id, b] of before) { const p2 = w2.players.get(id); expect(p2, `player ${id}`).toBeTruthy(); expect(JSON.stringify(pick(mergeForRenderer(p2))), `player ${id}`).toBe(b); n++; }
  expect(n).toBeGreaterThan(1000);
  for (const p of edited) expect(mergeForRenderer(w2.players.get(p.id)).hairStyle).toBe('dreads');
});
});
