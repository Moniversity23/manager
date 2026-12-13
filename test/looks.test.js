// Permanent looks (src/look.js): the later hairstyles (dreadlocks, 360 waves, short curls) reach new
// players only by one extra draw after every other field, so no other part of anyone's look changes.
import { describe, it, expect } from 'vitest';
const LOOK = require('../src/look');
const { hashString } = require('../src/utils');

// The look generator as it was before the later styles (kept here to compare against).
function oldLook(id, nation, position) {
  let h = hashString(`look:${id}:${nation}`);
  const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; h = (h ^ (h >>> 16)) >>> 0; return h / 4294967296; };
  const W = { Nigeria: { skin: [0, 0, 0, 0, 1, 3, 4, 3], hairCol: [9, 1, 0, 0, 0, 0], hair: [3, 5, 4, 1, 0, 0, 1, 1, 4, 3] }, England: { skin: [4, 3, 2, 1, 1, 1, 2, 1], hairCol: [2, 3, 3, 2, 2, 2], hair: [4, 3, 1, 2, 3, 1, 1, 2, 3, 1] } }[nation];
  const weighted = (w, x) => { const t = w.reduce((a, b) => a + b, 0); let y = x * t; for (let i = 0; i < w.length; i++) { y -= w[i]; if (y < 0) return i; } return w.length - 1; };
  const BASE = { GK: 189, CB: 187, CDM: 182, CM: 179, CAM: 176, LB: 177, RB: 177, LW: 174, RW: 174, ST: 183, CF: 179 }, HEAVY = { CB: 3, CDM: 2, ST: 2, GK: 2, CF: 1, CM: 1, LB: 0, RB: 0, CAM: 0, LW: -1, RW: -1 };
  const skin = weighted(W.skin, r()), hairCol = skin >= 5 ? (r() < 0.93 ? 0 : 1) : weighted(W.hairCol, r()), hair = weighted(W.hair, r()), beard = weighted([5, 3, 1, 2, 1, 1], r());
  const tall = BASE[position] + Math.round((r() + r() + r() - 1.5) * 8), build = Math.max(0, Math.min(15, Math.round(7 + HEAVY[position] * 1.3 + (r() - 0.5) * 7)));
  return { skin, hair, hairCol, beard, head: Math.floor(r() * 4), eyes: skin >= 4 ? 0 : weighted([5, 3, 2, 1], r()), brows: Math.floor(r() * 4), height: Math.max(0, Math.min(39, tall - 165)), build, cel: Math.floor(r() * 4) };
}

describe('permanent looks', () => {
  it('keeps every field of every look but the hairstyle, which only ever becomes a later style', () => {
    const later = { 10: [2, 9], 11: [1], 12: [3] };
    let changed = 0;
    for (const nation of ['Nigeria', 'England']) for (let id = 1; id <= 2500; id++) {
      const pos = ['GK', 'CB', 'CM', 'ST', 'LW'][id % 5], now = LOOK.unpack(LOOK.makeLook(id, nation, pos)), was = oldLook(id, nation, pos);
      for (const k of ['skin', 'hairCol', 'beard', 'head', 'eyes', 'brows', 'height', 'build', 'cel']) expect(now[k], `${nation} ${id} ${k}`).toBe(was[k]);
      if (now.hair !== was.hair) { changed++; expect(later[now.hair], `${nation} ${id}`).toContain(was.hair); }
    }
    expect(changed).toBeGreaterThan(100);
  });

  it('gives Nigerian players dreadlocks, waves and short curls among their styles, and describes them', () => {
    const styles = new Set();
    for (let id = 1; id <= 3000; id++) styles.add(LOOK.describe(LOOK.makeLook(id, 'Nigeria', 'ST'), 25).hairStyle);
    for (const s of ['dreads', 'waves', 'curls', 'afro', 'fade']) expect(styles.has(s), s).toBe(true);
    for (const s of styles) expect(LOOK.HAIR.concat('receding')).toContain(s);
  });
});
