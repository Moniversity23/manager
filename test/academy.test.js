// Foreign academies (src/engine/academyEngine.js): establishing, money, intake, evaluation,
// signing, upgrades, AI clubs, seasons, saving and the shared player identity.
import { describe, it, expect } from 'vitest';
const { GameWorld } = require('../src/index');
const ACAD = require('../src/engine/academyEngine');
const LOOK = require('../src/look');
const { mergeForRenderer } = require('../src/studio/appearanceService');

const fresh = (seed = 314) => { const w = new GameWorld({ seed, startCountry: 'England' }); w.club().finance.balance += 20_000_000; return w; };
const weeks = (w, n) => { for (let i = 0; i < n && w.currentWeek < w.totalWeeks; i++) w.advanceWeek(); };

describe('foreign academies', () => {
  it('opens up to three academies abroad, charging the establishment cost once', () => {
    const w = fresh(), c = w.club();
    const before = c.finance.balance;
    const r = w.establishAcademy('Ghana');
    expect(r.ok).toBe(true);
    expect(c.finance.balance).toBe(before - r.cost);
    expect(r.cost).toBe(ACAD.establishCost(w, 'Ghana'));
    expect(w.establishAcademy('Ghana').ok).toBe(false);                       // one per country
    expect(w.establishAcademy(c.country).ok).toBe(false);                     // abroad only
    expect(w.establishAcademy('Atlantis').ok).toBe(false);
    expect(w.establishAcademy('Brazil').ok).toBe(true);
    expect(w.establishAcademy('Japan').ok).toBe(true);
    const fourth = w.establishAcademy('Senegal');
    expect(fourth.ok).toBe(false);
    expect(fourth.error).toMatch(/at most 3/);
    expect(c.academies.length).toBe(3);
    const v = w.snapshot().academyNetwork;
    expect(v.owned).toBe(3);
    expect(v.options).toEqual([]);
  });

  it('refuses when the club cannot pay, and posts nothing', () => {
    const w = new GameWorld({ seed: 5, startCountry: 'England' }), c = w.club();
    c.finance.balance = 10_000;
    const n = (c.finance.period?.entries || []).length;
    expect(w.establishAcademy('Ghana').ok).toBe(false);
    expect(c.academies || []).toHaveLength(0);
    expect((c.finance.period?.entries || []).length).toBe(n);
  });

  it('charges the running costs exactly once a week, in the club ledger', () => {
    const w = fresh(), c = w.club();
    w.establishAcademy('Nigeria');
    const a = c.academies[0];
    const perWeek = ACAD.upkeepWeek(w, a);
    weeks(w, 4);
    // The first week also carries the establishment cost; the three after it only the running costs.
    const lines = c.ledger.slice(-3).map(l => l.items['Foreign academies'] || 0);
    expect(lines).toHaveLength(3);
    for (const v of lines) expect(v).toBe(-perWeek);
    expect(c.ledger.slice(-4)[0].items['Foreign academies']).toBe(-perWeek - ACAD.establishCost(w, 'Nigeria'));
    // A second call in the same week never charges again.
    const bal = c.finance.balance;
    expect(ACAD.postUpkeep(w, c)).toBe(perWeek);       // the open period of the next week…
    expect(ACAD.postUpkeep(w, c)).toBe(0);             // …but only once
    expect(c.finance.balance).toBe(bal - perWeek);
  });

  it('sends prospects from its own country with permanent ids, looks and realistic ranges', () => {
    const w = fresh(21), c = w.club();
    w.establishAcademy('Brazil'); w.establishAcademy('South Korea');
    weeks(w, 20);
    const seen = new Set(w.players.keys());
    let n = 0;
    for (const a of c.academies) {
      const ids = new Set();
      for (const pr of a.prospects) {
        const d = pr.data;
        n++;
        expect(d.nation).toBe(a.country);
        expect(seen.has(d.id)).toBe(false);                              // not in the database until he signs
        expect(ids.has(d.id)).toBe(false); ids.add(d.id);
        expect(d.age).toBeGreaterThanOrEqual(15); expect(d.age).toBeLessThanOrEqual(17);
        expect(d.look).toBe(LOOK.makeLook(d.id, d.nation, d.position));   // the same permanent look rule as everyone
        expect(d.currentAbility).toBeLessThanOrEqual(60);
        expect(d.hiddenPotential).toBeGreaterThan(d.currentAbility);
        expect(d.origin).toMatchObject({ kind: 'academy', clubId: c.id, academyId: a.id, country: a.country });
        const v = ACAD.prospectView(w, c, a, pr);
        expect(v.ovrLo).toBeLessThanOrEqual(Math.round(d.currentAbility)); expect(v.ovrHi).toBeGreaterThanOrEqual(Math.round(d.currentAbility));
        expect(v.potLo).toBeLessThanOrEqual(d.hiddenPotential); expect(v.potHi).toBeGreaterThanOrEqual(d.hiddenPotential);
        expect(['Left', 'Right', 'Both']).toContain(v.foot);
        expect(v.look.faceSeed).toBe(d.id);
      }
    }
    expect(n).toBeGreaterThan(0);
    expect(w.snapshot().academyNetwork.waiting).toBe(n);
  });

  it('never guarantees elite players: potential stays realistic, level raises the odds', () => {
    // Many prospects straight from the generator, at level 1 and level 5.
    const w = fresh(8), c = w.club();
    w.establishAcademy('Argentina');
    const a = c.academies[0];
    const RNG = require('../src/utils').RNG;
    const pots = { 1: [], 5: [] };
    for (const level of [1, 5]) {
      a.level = level;
      for (let i = 0; i < 400; i++) {
        const rng = new RNG(1000 * level + i);
        const before = a.prospects.length;
        const pr = ACAD.__makeProspect(w, c, a, rng);            // the generator the weekly intake uses
        pots[level].push(pr.data.hiddenPotential);
        expect(a.prospects.length).toBe(before);
      }
    }
    const share80 = xs => xs.filter(x => x >= 80).length / xs.length;
    const avg = xs => xs.reduce((s, x) => s + x, 0) / xs.length;
    expect(avg(pots[5])).toBeGreaterThan(avg(pots[1]));
    expect(share80(pots[1])).toBeLessThan(0.06);
    expect(share80(pots[5])).toBeLessThan(0.2);
    expect(Math.max(...pots[1], ...pots[5])).toBeLessThanOrEqual(93);
  });

  it('nationality does not decide potential', () => {
    const w = fresh(9), c = w.club();
    const RNG = require('../src/utils').RNG;
    const mean = country => {
      const a = { id: 'T-' + country, country, city: 'x', level: 3, budget: 'normal', prospects: [], season: {}, totals: {} };
      let s = 0; for (let i = 0; i < 300; i++) s += ACAD.__makeProspect(w, c, a, new RNG(7000 + i)).data.hiddenPotential;
      return s / 300;
    };
    const means = ['Ghana', 'Norway', 'Japan', 'Brazil'].map(mean);
    expect(Math.max(...means) - Math.min(...means)).toBeLessThan(3);
  });

  it('signs a prospect into the youth squad: one player record, a contract, his origin, the fee once', () => {
    const w = fresh(33), c = w.club();
    w.establishAcademy('Ghana');
    let a = c.academies[0];
    for (let i = 0; i < 25 && !a.prospects.length; i++) weeks(w, 1);
    expect(a.prospects.length).toBeGreaterThan(0);
    const pr = a.prospects[0], id = pr.data.id;
    const v = ACAD.prospectView(w, c, a, pr);
    const bal = c.finance.balance;
    const r = w.signProspect(a.id, id);
    expect(r.ok).toBe(true);
    expect(c.finance.balance).toBe(bal - v.signFee);
    const p = w.players.get(id);
    expect(p).toBeTruthy();
    expect(p.clubId).toBe(c.id);
    expect(c.youth.filter(x => x.id === id)).toHaveLength(1);
    expect(p.contractYears).toBe(3);
    expect(p.weeklyWage).toBeGreaterThan(0);
    expect(p.homegrownClubId).toBe(c.id);
    expect(p.origin.academyId).toBe(a.id);
    expect(a.prospects.some(x => x.data.id === id)).toBe(false);
    expect(w.signProspect(a.id, id).ok).toBe(false);                      // never twice
    expect(a.season.signed).toBe(1);
    // He is a normal player now: in the snapshot, with a look the renderers can draw.
    const row = w.snapshot().youth.find(x => x.id === id);
    expect(row).toBeTruthy();
    expect(row.look).toEqual(mergeForRenderer(p));
    expect(row.origin.country).toBe('Ghana');
    expect(w.eventLog.some(e => e.type === 'AcademyPlayerSigned' && e.playerId === id)).toBe(true);
  });

  it('monitors, rejects and lets prospects leave when nobody answers', () => {
    const w = fresh(44), c = w.club();
    w.establishAcademy('Brazil');
    const a = c.academies[0];
    for (let i = 0; i < 30 && a.prospects.length < 2; i++) weeks(w, 1);
    expect(a.prospects.length).toBeGreaterThanOrEqual(2);
    const [x, y] = a.prospects;
    expect(w.monitorProspect(a.id, x.data.id)).toMatchObject({ ok: true, monitored: true });
    const k0 = ACAD.prospectView(w, c, a, x).known;
    expect(w.rejectProspect(a.id, y.data.id).ok).toBe(true);
    expect(a.prospects.includes(y)).toBe(false);
    weeks(w, 3);
    expect(ACAD.prospectView(w, c, a, x).known).toBeGreaterThan(k0);   // watching him tells the staff more
    // Unwatched boys leave after their weeks run out.
    for (const pr of a.prospects) if (!pr.monitored) pr.weeksLeft = 1;
    const unwatched = a.prospects.filter(pr => !pr.monitored).map(pr => pr.data.id);
    weeks(w, 1);
    for (const id of unwatched) expect(a.prospects.some(pr => pr.data.id === id)).toBe(false);
  });

  it('upgrades through five levels with building time, costs and a bigger intake', () => {
    const w = fresh(55), c = w.club();
    w.establishAcademy('France');
    const a = c.academies[0];
    const chance1 = ACAD.intakeChance(w, a);
    for (let level = 2; level <= 5; level++) {
      const cost = ACAD.upgradeCost(w, a), bal = c.finance.balance;
      const r = w.upgradeAcademy(a.id);
      expect(r.ok).toBe(true);
      expect(c.finance.balance).toBe(bal - cost);
      expect(w.upgradeAcademy(a.id).ok).toBe(false);                     // one build at a time
      weeks(w, ACAD.BUILD_WEEKS[level]);
      if (w.currentWeek >= w.totalWeeks) w.stepSeason();
      expect(a.level).toBe(level);
    }
    expect(w.upgradeAcademy(a.id).ok).toBe(false);                       // level 5 is the top
    expect(ACAD.intakeChance(w, a)).toBeGreaterThan(chance1);
    expect(ACAD.upkeepWeek(w, a)).toBeGreaterThan(ACAD.LEVELS[1].upkeep);
  });

  it('a development budget changes the running costs', () => {
    const w = fresh(56), c = w.club();
    w.establishAcademy('Portugal');
    const a = c.academies[0], normal = ACAD.upkeepWeek(w, a);
    expect(w.setAcademyBudget(a.id, 'high').ok).toBe(true);
    expect(ACAD.upkeepWeek(w, a)).toBeGreaterThan(normal);
    expect(w.setAcademyBudget(a.id, 'lavish').ok).toBe(false);
  });

  it('closing an academy recovers a fifth of the investment once and keeps its record', () => {
    const w = fresh(57), c = w.club();
    const r = w.establishAcademy('Mexico');
    const id = c.academies[0].id, bal = c.finance.balance;
    const x = w.closeAcademy(id);
    expect(x.ok).toBe(true);
    expect(c.finance.balance).toBe(bal + x.recovered);
    expect(x.recovered).toBe(Math.round(r.cost * 0.2 / 1000) * 1000);
    expect(c.academies).toHaveLength(0);
    expect(c.academyArchive[0].country).toBe('Mexico');
    expect(w.closeAcademy(id).ok).toBe(false);
  });

  it('keeps everything through a save and load, without duplicate ids', () => {
    const w = fresh(66), c = w.club();
    w.establishAcademy('Ghana'); w.establishAcademy('Uruguay');
    weeks(w, 12);
    const a = c.academies.find(x => x.prospects.length) || c.academies[0];
    if (a.prospects.length) w.signProspect(a.id, a.prospects[0].data.id);
    const raw = JSON.parse(JSON.stringify(w.toSave()));
    const w2 = GameWorld.fromSave(raw);
    const c2 = w2.club();
    expect(c2.academies.map(x => [x.id, x.level, x.prospects.length])).toEqual(c.academies.map(x => [x.id, x.level, x.prospects.length]));
    expect(JSON.stringify(w2.snapshot().academyNetwork)).toBe(JSON.stringify(w.snapshot().academyNetwork));
    // New ids never collide with prospects waiting at an academy.
    const waiting = c2.academies.flatMap(x => x.prospects.map(pr => pr.data.id));
    expect(w2.ids.pid).toBeGreaterThan(Math.max(0, ...waiting, ...w2.players.keys()));
    // Same week, same seed: the loaded world plays the next week the same way.
    w.advanceWeek(); w2.advanceWeek();
    expect(JSON.stringify(c2.academies)).toBe(JSON.stringify(c.academies));
  });

  it('runs whole seasons: history, ageing, AI networks, no duplicate ids', () => {
    const w = fresh(77), c = w.club();
    w.establishAcademy('Senegal');
    for (let s = 0; s < 2; s++) w.stepSeason();
    const a = c.academies[0];
    expect(a.history.length).toBe(2);
    expect(a.history[0].season).toBe(w.season - 1);
    for (const pr of a.prospects) expect(pr.data.age).toBeLessThan(18);
    // Every registered player id is unique and every academy prospect id is unused.
    const ids = [...w.players.keys()];
    expect(new Set(ids).size).toBe(ids.length);
    for (const x of a.prospects) expect(w.players.has(x.data.id)).toBe(false);
    // AI clubs run their own academies: some opened, and their boys joined their youth squads.
    const ai = w.clubs.filter(x => x.id !== c.id && (x.academies || []).length);
    for (const x of ai) for (const ac of x.academies) expect(ac.country).not.toBe(x.country);
    const aiGrads = [...w.players.values()].filter(p => p.origin && p.origin.kind === 'academy' && p.clubId !== c.id);
    for (const p of aiGrads) if (p.clubId != null) expect(w.clubById(p.clubId)).toBeTruthy();   // released ones are free agents
  });

  it('migrates a version 11 save: nothing lost, academies empty, a note in the inbox', () => {
    const w = new GameWorld({ seed: 88, startCountry: 'England' });
    const raw = JSON.parse(JSON.stringify(w.toSave()));
    raw._v = 11; delete raw.eventLog;
    const w2 = GameWorld.fromSave(raw);
    expect(w2.players.size).toBe(w.players.size);
    expect(w2.club().academies || []).toHaveLength(0);
    expect(w2.inbox.some(m => /foreign academies/.test(m.text))).toBe(true);
    expect(w2.snapshot().academyNetwork.owned).toBe(0);
  });
});

describe('portrait identity and caching (public/portraits.js)', () => {
  const vm = require('vm');
  const fs = require('fs');
  const path = require('path');
  const load = (style = 'studio') => {
    const win = { portraitStyle: () => style };
    const ctx = { window: win, document: undefined, indexedDB: undefined, URL, console, setTimeout, requestAnimationFrame: undefined };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'portraits.js'), 'utf8'), ctx);
    return win.GafferPortraits;
  };
  it('the same player in the same kit always has the same cached portrait; a new look or style makes a new one', () => {
    const w = fresh(91), c = w.club(), p = c.squad[0];
    const look = mergeForRenderer(p), kit = { shirt: '#c62828', second: '#ffffff' };
    const a = load(), b = load();
    expect(a.keyFor(look, kit, false)).toBe(b.keyFor(look, kit, false));                 // stable across sessions
    expect(a.keyFor(look, kit, false)).toMatch(/^p2-/);
    expect(load('light').keyFor(look, kit, false)).not.toBe(a.keyFor(look, kit, false));  // the style is part of it
    const other = mergeForRenderer(c.squad[1]);
    expect(a.keyFor(other, kit, false)).not.toBe(a.keyFor(look, kit, false));
    // After a save and load the player's look — and so his portrait — is the same.
    const w2 = GameWorld.fromSave(JSON.parse(JSON.stringify(w.toSave())));
    expect(a.keyFor(mergeForRenderer(w2.players.get(p.id)), kit, false)).toBe(a.keyFor(look, kit, false));
  });
});
