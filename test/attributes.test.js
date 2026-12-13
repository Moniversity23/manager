// The detailed attribute profile (src/attributes.js): complete, in range, stable for a player,
// following his development, distinct between players, wired into the engine and the API.
import { describe, it, expect } from 'vitest';
const A = require('../src/attributes');
const ME = require('../src/engine/matchEngine');
const { GameWorld } = require('../src/index');

const world = new GameWorld({ seed: 21, startCountry: 'England' });
const players = [...world.players.values()].filter(p => !p.retired);

describe('detailed attributes', () => {
  it('gives every player all five groups, every value a whole number from 1 to 99', () => {
    for (const p of players.slice(0, 400)) {
      const prof = A.profile(p);
      expect(Object.keys(prof)).toEqual(['technical', 'physical', 'mental', 'goalkeeping', 'personality']);
      for (const v of Object.values(A.flat(prof))) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(99); }
      expect(Object.keys(A.flat(prof)).length).toBe(A.KEYS.length);
    }
    expect(A.KEYS.length).toBeGreaterThanOrEqual(75);
  });

  it('is the same every time for the same player (no randomness), and get() agrees with profile()', () => {
    const p = players[123], a = A.flat(A.profile(p)), b = A.flat(A.profile(p));
    expect(a).toEqual(b);
    for (const k of ['finishing', 'stamina', 'reflexes', 'professionalism', 'acceleration']) expect(A.get(p, k)).toBe(a[k]);
  });

  it('follows his development: a better core rating raises the attributes made from it', () => {
    const p = players.find(x => x.position === 'ST');
    const before = A.flat(A.profile(p));
    const old = p.attributes.finishing;
    p.attributes.finishing = Math.min(95, old + 15);
    const after = A.flat(A.profile(p));
    expect(after.finishing).toBeGreaterThan(before.finishing);
    expect(after.volleys).toBeGreaterThan(before.volleys);
    expect(A.get(p, 'finishing')).toBe(after.finishing);           // the cache noticed
    p.attributes.finishing = old;
  });

  it('makes players with the same core ratings differ (personal offsets)', () => {
    const a = players.find(x => x.position === 'CM'), b = players.find(x => x.position === 'CM' && x !== a);
    const clone = { ...b, id: b.id, attributes: { ...a.attributes }, age: a.age, look: a.look, personality: a.personality, injuryRisk: a.injuryRisk };
    const pa = A.flat(A.profile(a)), pb = A.flat(A.profile(clone));
    const diffs = Object.keys(pa).filter(k => pa[k] !== pb[k]).length;
    expect(diffs).toBeGreaterThan(30);
  });

  it('rates keepers in goal and outfield players out of it, close to the overall rating', () => {
    let gkOk = 0, gks = 0, diff = 0, n = 0;
    for (const p of players.slice(0, 3000)) {
      const r = A.positionRatings(p);
      if (p.position === 'GK') { gks++; if (r.GK > r.ST && r.GK > r.CB) gkOk++; }
      else { expect(r.GK).toBeLessThan(r[p.position]); diff += r[p.position] - p.currentAbility; n++; }
    }
    expect(gkOk / gks).toBeGreaterThan(0.95);
    expect(Math.abs(diff / n)).toBeLessThan(3);
  });

  it('ties physical attributes to the body: taller players head better and reach higher', () => {
    const LOOK = require('../src/look');
    const tall = players.filter(p => LOOK.unpack(p.look).heightCm >= 190), short = players.filter(p => LOOK.unpack(p.look).heightCm <= 172);
    const mean = (xs, k) => xs.reduce((s, p) => s + A.get(p, k), 0) / xs.length;
    expect(mean(tall, 'heading')).toBeGreaterThan(mean(short, 'heading') + 5);
    expect(mean(tall, 'agility')).toBeLessThan(mean(short, 'agility'));
    const b = A.body(players[5]);
    expect(b.weightKg).toBeGreaterThan(50); expect(b.weightKg).toBeLessThan(110);
  });

  it('drives the engine: fatigue drain falls with stamina', () => {
    const p = { id: 1, attributes: { pace: 50, finishing: 50, passing: 50, dribbling: 50, defending: 50, strength: 50, vision: 50, workRate: 40 }, age: 25 };
    const q = { ...p, attributes: { ...p.attributes, workRate: 85 } };
    expect(ME.drainFactor(q)).toBeLessThan(ME.drainFactor(p));
  });

  it('serves the profile screen, fogged for a player the manager has not scouted', () => {
    const own = world.club().squad[0], r = world.playerAttributes(own.id);
    expect(r.ok).toBe(true); expect(r.known).toBe(100); expect(r.groups.personality).toBeTruthy();
    expect(Object.keys(r.positions).length).toBe(11);
    const stranger = players.find(p => p.clubId !== world.club().id && world.playerAttributes(p.id).known < 30);
    if (stranger) expect(world.playerAttributes(stranger.id).groups).toBeNull();
    expect(world.playerAttributes(999999999).ok).toBe(false);
  });

  it('gives the 3D view a play profile per player', () => {
    const gk = players.find(p => p.position === 'GK'), st = players.find(p => p.position === 'ST');
    expect(Object.keys(A.playProfile(st))).toEqual(expect.arrayContaining(['spd', 'acc', 'ft', 'pow', 'sta']));
    expect(A.playProfile(gk).div).toBeGreaterThan(0);
  });
});
