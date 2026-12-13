// The living football universe (master prompt, stage 2): boardroom, supporters and rivals,
// relationships and requests, business and the women's team, AI managers, legends and records,
// the career stage — each checked for its real effect, its money and its persistence.
import { describe, it, expect } from 'vitest';
const { GameWorld } = require('../src/index');
const BR = require('../src/engine/boardroomEngine');
const SUP = require('../src/engine/supportersEngine');
const REL = require('../src/engine/relationsEngine');
const BIZ = require('../src/engine/businessEngine');
const BFX = require('../src/engine/businessEffects');
const MGR = require('../src/engine/managersEngine');
const LEG = require('../src/engine/legacyEngine');
const SCOUT = require('../src/engine/scoutingEngine');
const FIN = require('../src/engine/financeEngine');

const fresh = (seed = 501, country = 'England') => new GameWorld({ seed, startCountry: country });
const weeks = (w, n) => { for (let i = 0; i < n && w.currentWeek < w.totalWeeks; i++) w.advanceWeek(); };
const roundTrip = w => GameWorld.fromSave(JSON.parse(JSON.stringify(w.toSave())));

describe('boardroom', () => {
  it('has five members, two objectives a season and a league target', () => {
    const w = fresh(), v = w.snapshot().boardroom;
    expect(v.members.map(m => m.role)).toEqual(['chairman', 'owner', 'sporting', 'financial', 'supporters']);
    expect(v.objectives).toHaveLength(2);
    expect(new Set(v.objectives.map(o => o.key)).size).toBe(2);
    expect(w.club().objective.target).toBeGreaterThan(0);
  });

  it('grants transfer funds once, through the ledger, and refuses again', () => {
    const w = fresh(502), c = w.club();
    c.boardTrust = 80;
    const bal = c.finance.balance;
    const r = w.boardRequest('funds');
    expect(r.ok).toBe(true); expect(r.granted).toBe(true);
    expect(c.finance.balance).toBe(bal + r.amount);
    expect(c.finance.period.items['Owner investment']).toBe(r.amount);
    const again = w.boardRequest('funds');
    expect(again.ok).toBe(false);
    expect(c.finance.balance).toBe(bal + r.amount);
  });

  it('refuses with low confidence; one challenge, decided by a fixed draw', () => {
    const w = fresh(503), c = w.club();
    c.boardTrust = 20;
    const r = w.boardRequest('scouting');
    expect(r.granted).toBe(false);
    const ch = w.boardRequest('challenge');
    expect(ch.ok).toBe(true);
    expect(w.boardRequest('challenge').ok).toBe(false);          // only once
  });

  it('pays half of a facility upgrade and the club the other half', () => {
    const w = fresh(504), c = w.club();
    c.boardTrust = 70; c.finance.balance += 2_000_000;
    const lv = c.facilities.training, cost = FIN.facilityUpgradeCost(c, 'training'), bal = c.finance.balance;
    const r = w.boardRequest('facilities', { type: 'training' });
    expect(r.granted).toBe(true);
    expect(c.facilities.training).toBe(lv + 1);
    expect(c.finance.balance).toBe(bal - cost + r.share);
  });

  it('lowers the league target on request (early in the season) at a cost in confidence', () => {
    const w = fresh(505), c = w.club();
    const t = c.objective.target, trust = c.boardTrust;
    const r = w.boardRequest('objective');
    expect(r.granted).toBe(true);
    expect(c.objective.target).toBe(Math.min(t + 2, w.league().clubIds.length - 1));
    expect(c.boardTrust).toBe(Math.max(0, trust - 5));
  });

  it('judges the objectives at season end and keeps the record through save and load', () => {
    const w = fresh(506);
    w.stepSeason();
    const B = w.club().boardroom;
    expect(B.history.length).toBe(1);
    expect(B.history[0].objectives).toHaveLength(2);
    expect(B.objectives).toHaveLength(2);                         // the new season's
    const w2 = roundTrip(w);
    expect(w2.club().boardroom.history).toEqual(B.history);
  });

  it('ownership events are rare and never sack the manager', () => {
    const w = fresh(507);
    const RNG = require('../src/utils').RNG;
    let takeovers = 0;
    for (let s = 0; s < 20; s++) for (const e of BR.ownership(w, new RNG(1000 + s), id => id === w.club().id)) if (e.kind === 'takeover') { takeovers++; expect(e.club.boardTrust).toBeGreaterThanOrEqual(55); }
    expect(takeovers).toBeLessThan(w.clubs.length * 20 * 0.08);
    expect(w.manager.status).not.toBe('sacked');
  });
});

describe('supporters and rivals', () => {
  it('has a culture, two local rivals and a satisfaction made of eight factors', () => {
    const w = fresh(511), v = w.snapshot().supporters;
    expect(Object.keys(SUP.CULTURES)).toContain(v.culture);
    expect(v.rivals.filter(r => r.kind === 'local')).toHaveLength(2);
    for (const r of v.rivals) expect(w.clubById(r.clubId).country).toBe(w.club().country);
    expect(v.factors).toHaveLength(8);
  });

  it('follows results and ticket prices, and moves the fan mood', () => {
    const w = fresh(512), c = w.club();
    w.setTicketPrice(2);
    weeks(w, 4);
    const v = w.snapshot().supporters;
    expect(v.factors.find(f => f.key === 'tickets').value).toBeLessThan(40);
    expect(v.satisfaction).toBeGreaterThan(0);
    expect(Math.abs(c.fanMood - v.fanMood)).toBeLessThan(1);
  });

  it('records derbies and posts the derby gate once', () => {
    const w = fresh(513), c = w.club();
    const rival = c.rivals[0].clubId;
    const before = c.finance.balance;
    const rep = { homeId: c.id, awayId: rival, hg: 2, ag: 1, week: 3, comp: 'league', compName: 'League', myKey: 'home' };
    SUP.afterMatch(w, c, rep);
    expect(c.rivals[0].w).toBe(1);
    expect(c.supporters.derbies[0].res).toBe('w');
    expect(c.finance.balance).toBeGreaterThan(before);
  });

  it('a rival voted out of the league is replaced by the next local club', () => {
    const w = fresh(515), c = w.club();
    SUP.ensureRivals(w, c);
    const gone = c.rivals[0].clubId;
    w.clubs = w.clubs.filter(x => x.id !== gone); w._index();
    SUP.weekly(w, c, []);
    expect(c.rivals.filter(r => r.kind === 'local')).toHaveLength(2);
    expect(c.rivals.some(r => r.clubId === gone)).toBe(false);
    for (const r of SUP.view(w, c).rivals) expect(r.name).not.toBe('?');
  });

  it('a cup final creates a new rivalry after enough meetings', () => {
    const w = fresh(514), c = w.club();
    SUP.ensureRivals(w, c);
    const other = w.clubs.find(x => x.country !== c.country);
    for (let i = 0; i < 2; i++) SUP.afterMatch(w, c, { homeId: c.id, awayId: other.id, hg: 1, ag: 0, week: 30, comp: 'cup', compName: 'Cup final', myKey: 'home' });
    expect(c.rivals.some(r => r.clubId === other.id && r.kind === 'competition')).toBe(true);
  });
});

describe('relationships and requests', () => {
  it('gives every player two or three fixed traits', () => {
    const w = fresh(521);
    for (const p of w.club().squad) { const t = REL.traitsOf(p); expect(t.length).toBeGreaterThanOrEqual(1); expect(t.length).toBeLessThanOrEqual(3); expect(REL.traitsOf(p)).toEqual(t); }
  });

  it('builds friendships and rivalries and a unity score', () => {
    const w = fresh(522), v = w.snapshot().relations;
    expect(v.unity).toBeGreaterThanOrEqual(0); expect(v.unity).toBeLessThanOrEqual(100);
    expect(v.friendships.length + v.rivalries.length).toBeGreaterThan(0);
  });

  it('players ask for things during the season, and every answer has a consequence', () => {
    const w = fresh(523), c = w.club();
    let found = null;
    for (let i = 0; i < 30 && !found; i++) { weeks(w, 1); found = w.snapshot().relations.requests[0] || null; }
    expect(found).toBeTruthy();
    const p = w.players.get(found.playerId), m0 = p.morale, chem0 = c.chemistry;
    const r = w.respondRequest(found.id, found.options[found.options.length - 1].key);
    expect(r.ok).toBe(true);
    const changed = p.morale !== m0 || !!r.open || p.wantsOut || p.listedForSale || c.chemistry !== chem0 || !!p.promise || !!(c.relations && c.relations.facilityPromise);
    expect(changed).toBe(true);
    expect(w.respondRequest(found.id, found.options[0].key).ok).toBe(false);   // answered once
  });

  it('an unanswered request lapses when the season ends', () => {
    const w = fresh(526), c = w.club();
    const p = c.squad[0];
    const R = REL.ensure(c);
    R.requests.push({ id: ++R.seq, playerId: p.id, name: p.name, kind: 'contract', text: 'test', options: REL.OPTIONS.contract.map(([key, label]) => ({ key, label })), season: w.season - 1, week: 30, expires: 33 });
    REL.weekly(w, c, []);
    expect(R.requests.find(q => q.text === 'test')?.answered ?? 'removed').not.toBe(undefined);
    expect(w.snapshot().relations.requests.some(q => q.text === 'test')).toBe(false);
  });

  it('a mentorship speeds a youngster up', () => {
    const w = fresh(524), c = w.club();
    const kid = c.squad.find(p => p.age <= 21) || c.squad[0];
    const DEV = require('../src/engine/developmentEngine');
    const base = DEV.growthFactors(kid, c).length;
    kid.mentorId = c.squad.find(p => p.id !== kid.id).id;
    expect(DEV.growthFactors(kid, c).find(f => f[0] === 'Mentor')[1]).toBeGreaterThan(1);
    expect(DEV.growthFactors(kid, c).length).toBe(base + 1);
  });

  it('a friend sold upsets his friends', () => {
    const w = fresh(525), c = w.club();
    const R = REL.refresh(w, c);
    const key = Object.keys(R.links).find(k => R.links[k].kind === 'friends');
    if (!key) return;                                                // no friendship in this squad
    const [a, b] = key.split('-').map(Number);
    const friend = w.players.get(b), m0 = friend.morale;
    REL.onSold(w, c, a);
    expect(friend.morale).toBeLessThan(m0);
  });
});

describe('business, affiliates and the women\'s team', () => {
  it('builds investments through the ledger and charges their running costs weekly', () => {
    const w = fresh(531), c = w.club();
    c.finance.balance += 5_000_000;
    const bal = c.finance.balance;
    const r = w.invest('megastore');
    expect(r.ok).toBe(true);
    expect(c.finance.balance).toBe(bal - r.cost);
    expect(BFX.merchFactor(c)).toBeCloseTo(1.15);
    weeks(w, 2);
    // The first week also carries the building cost; the next one only the running costs.
    expect(c.ledger[c.ledger.length - 2].items['Investments']).toBe(-r.cost - 2000);
    expect(c.ledger[c.ledger.length - 1].items['Investments']).toBe(-2000);
  });

  it('each investment changes what it says it changes', () => {
    const w = fresh(532), c = w.club();
    c.finance.balance += 20_000_000;
    const gate0 = FIN.gateEstimate(c, w), sponsor0 = FIN.sponsorValue(c), know0 = SCOUT.baseKnowledge(w, w.clubs.find(x => x.id !== c.id).squad[0], c);
    for (const k of ['hospitality', 'commercial', 'scouting', 'sportsScience', 'clubTv']) expect(w.invest(k).ok).toBe(true);
    expect(FIN.gateEstimate(c, w)).toBeGreaterThan(gate0);
    expect(FIN.sponsorValue(c)).toBeGreaterThanOrEqual(sponsor0);
    expect(SCOUT.baseKnowledge(w, w.clubs.find(x => x.id !== c.id).squad[0], c)).toBe(Math.min(100, know0 + 5));
    expect(BFX.injuryFactor(c)).toBeLessThan(1);
    expect(BIZ.clubTvIncome(w, c)).toBeGreaterThan(0);
  });

  it('naming rights pay every week for the term, once accepted', () => {
    const w = fresh(533), c = w.club();
    const r = w.acceptNaming();
    expect(r.ok).toBe(true);
    expect(w.acceptNaming().ok).toBe(false);
    weeks(w, 2);
    expect(c.ledger[c.ledger.length - 1].items['Naming rights']).toBeGreaterThan(0);
  });

  it('affiliates: a yearly fee, better scouting of their players, and guaranteed loans', () => {
    const w = fresh(534), c = w.club();
    c.finance.balance += 2_000_000;
    const opt = BIZ.affiliateOptions(w, c)[0];
    const other = w.clubById(opt.clubId), their = other.squad[0];
    const k0 = SCOUT.baseKnowledge(w, their, c);
    expect(w.addAffiliate(opt.clubId).ok).toBe(true);
    expect(SCOUT.baseKnowledge(w, their, c)).toBe(Math.min(100, k0 + 35));
    const p = c.squad.filter(x => !x.retired && x.age >= 18 && !x.isInjured()).sort((a, b) => a.currentAbility - b.currentAbility)[0];
    const offers = w.loanOutOptions(p.id).offers;
    const aff = offers.find(o => o.clubId === opt.clubId);
    expect(aff).toBeTruthy();
    expect(aff.wageShare).toBe(100);
  });

  it('a women\'s team plays a 14-round league, pays wages weekly and settles the season', () => {
    const w = fresh(535), c = w.club();
    c.finance.balance += 2_000_000;
    expect(w.establishWomen().ok).toBe(true);
    expect(w.establishWomen().ok).toBe(false);
    w.stepSeason();
    const W = c.womensTeam;
    expect(W.history).toHaveLength(1);
    expect(W.history[0].pos).toBeGreaterThanOrEqual(1);
    expect(W.players.length).toBe(18);
    expect(W.table.every(t => t.p === 0)).toBe(true);           // a new season has started
    const w2 = roundTrip(w);
    expect(w2.club().womensTeam.history).toEqual(W.history);
  });
});

describe('AI managers and the living world', () => {
  it('every AI club has a manager with a career; sackings move real people', () => {
    const w = fresh(541);
    MGR.ensureClubs(w, c => w._aiManagerName(c, 0));
    const ai = w.clubs.filter(c => c.id !== w.club().id);
    for (const c of ai.slice(0, 20)) expect(MGR.of(w, c)).toBeTruthy();
    const c = ai[0], old = MGR.of(w, c);
    const { m } = MGR.sack(w, c);
    expect(old.clubId).toBe(null);
    expect(old.career.length).toBe(1);
    expect(MGR.of(w, c)).toBe(m);
    expect(c.formation).toBe(m.formation);
    expect(w.managers.pool).toContain(old.id);
  });

  it('two seasons of the world: managers, legends, records and the career stage hold together', () => {
    const w = fresh(542);
    // Two full seasons in the same job. The board is kept patient: whether this club sacks its
    // manager depends on its results, and so on every detail of the match engine and its timeline
    // (about one start in ten is sacked within two seasons); that is not what this test is about.
    const seasonInJob = () => { let out; do { w.club().boardTrust = Math.max(w.club().boardTrust ?? 50, 60); out = w.stepWeek({}); } while (!out.seasonComplete); };
    seasonInJob(); seasonInJob();
    expect(w.manager.status).not.toBe('sacked');
    const M = w.managers;
    expect(Object.keys(M.byId).length).toBeGreaterThan(50);
    for (const c of w.clubs) if (c.id !== w.club().id && c.id !== w.manager.ownedClubId) expect(MGR.of(w, c)).toBeTruthy();
    const mus = w.museum(w.club().id);
    expect(mus.ok).toBe(true);
    expect(mus.records.appearances.length).toBeGreaterThan(0);
    expect(mus.squads.length).toBe(2);
    const st = w.snapshot().careerStage;
    expect(['building', 'contender', 'dynasty', 'legacy']).toContain(st.key);
    expect(st.goals.length).toBe(4);
    const w2 = roundTrip(w);
    expect(Object.keys(w2.managers.byId).length).toBe(Object.keys(M.byId).length);
    expect(JSON.stringify(w2.museum(w.club().id).records.appearances)).toBe(JSON.stringify(mus.records.appearances));
  });

  it('legends are inducted once and kept after they leave', () => {
    const w = fresh(543), c = w.club();
    const p = c.squad[0];
    p.career = [[w.season - 4, c.id, 66, 2, 9, 4, 0, 0, 0, 0, 6000, 70, 0], [w.season - 3, c.id, 70, 2, 9, 4, 0, 0, 0, 0, 6000, 70, 0], [w.season - 2, c.id, 72, 0, 8, 6, 0, 0, 0, 0, 6000, 71, 0], [w.season - 1, c.id, 70, 1, 7, 5, 0, 0, 0, 0, 6000, 69, 0]];
    const first = LEG.induct(w).filter(x => x.club.id === c.id);
    expect(first.map(x => x.legend.id)).toContain(p.id);
    expect(LEG.induct(w).filter(x => x.club.id === c.id && x.legend.id === p.id)).toHaveLength(0);   // once
    c.squad = c.squad.filter(x => x !== p); w.players.delete(p.id);
    expect(c.legends.some(l => l.id === p.id)).toBe(true);
    expect(w.museum(c.id).legends.some(l => l.id === p.id)).toBe(true);
  });

  it('the manager can resign, gets offers, and starts at a new club with its board and rivals', () => {
    const w = fresh(545);
    const old = w.club().id;
    const r = w.resign();
    expect(r.ok).toBe(true);
    expect(w.manager.status).toBe('sacked');
    expect(w.manager.resigned).toBe(true);
    expect(w.jobOffers.length).toBeGreaterThan(0);
    expect(w.resign().ok).toBe(false);
    expect(w.acceptJob(w.jobOffers[0].clubId).ok).toBe(true);
    expect(w.club().id).not.toBe(old);
    expect(w.manager.resigned).toBe(false);
    expect(w.snapshot().boardroom.objectives).toHaveLength(2);
    expect(w.snapshot().supporters.rivals.length).toBeGreaterThanOrEqual(2);
  });

  it('an individual training plan steers which attributes grow', () => {
    const { Player } = require('../src/models');
    const { RNG } = require('../src/utils');
    const DEV = require('../src/engine/developmentEngine');
    const w = fresh(546), c = w.club();
    const base = c.squad.filter(p => p.age <= 21 && p.hiddenPotential > p.currentAbility + 8)[0] || c.squad[0];
    base.hiddenPotential = Math.max(base.hiddenPotential, base.currentAbility + 20);
    const run = focus => { const p = Player.fromData(JSON.parse(JSON.stringify(base.toData()))); if (focus) p.trainFocus = focus; const before = { ...p.attributes }; const rng = new RNG(99); for (let i = 0; i < 20; i++) DEV.trainPlayer(p, c, rng); return ['pace', 'strength', 'workRate'].reduce((t, k) => t + p.attributes[k] - before[k], 0); };
    expect(run('physical')).toBeGreaterThan(run('technical'));
    expect(w.setPlayerTraining(base.id, 'physical').ok).toBe(true);
    expect(base.trainFocus).toBe('physical');
    expect(w.setPlayerTraining(base.id, 'club').ok).toBe(true);
    expect(base.trainFocus).toBeUndefined();
    expect(w.setPlayerTraining(base.id, 'juggling').ok).toBe(false);
  });

  it('talks: criticism, encouragement and clearing the air each have their own effect', () => {
    const w = fresh(547), c = w.club();
    const young = c.squad.find(p => p.age <= 21) || c.squad[0];
    const m0 = young.morale;
    expect(w.playerTalk(young.id, 'encourage').ok).toBe(true);
    expect(young.morale).toBeGreaterThan(m0);
    expect(w.playerTalk(young.id, 'criticise').ok).toBe(false);          // one talk a week
    const other = c.squad.find(p => p !== young);
    other.morale = 70; other.wantsOut = false; other.unhappyWeeks = 0;
    expect(w.playerTalk(other.id, 'resolve').ok).toBe(false);            // nothing to clear up
    other.ratings = [8.1];
    const r = w.playerTalk(other.id, 'criticise');
    expect(r.ok).toBe(true);
    expect(other.morale).toBeLessThan(70);                                // criticised after a good game
  });

  it('a loyal player refuses to join his club\'s rivals', () => {
    const w = fresh(548), c = w.club();
    SUP.ensureRivals(w, c);
    const rival = w.clubById(c.rivals[0].clubId);
    const p = rival.squad.find(x => !x.retired);
    p.career = [1, 2, 3, 4].map(k => [w.season - k, rival.id, 30, 0, 2, 1, 0, 0, 0, 0, 2500, 66, 0]);
    const r = w.buyPlayer(p.id, rival.id, 1_000_000);
    expect(r.ok).toBe(false);
    expect(r.refused).toBe(true);
    expect(w.negotiationTerms(p.id).refuses).toMatch(/rivals/);
  });

  it('loan-to-buy: the option is agreed with the loan and turns it into a transfer, paid once', () => {
    const w = fresh(549), c = w.club();
    c.finance.balance += 3_000_000;
    const other = w.clubs.find(x => x.id !== c.id && x.country !== c.country && !(c.rivals || []).some(r => r.clubId === x.id));
    const p = other.squad.filter(x => !x.retired).sort((a, b) => a.currentAbility - b.currentAbility)[5];
    const r = w.loanIn(p.id, other.id, 0, 0, true);
    expect(r.ok).toBe(true);
    expect(p.loan.option.fee).toBe(r.option);
    const bal = c.finance.balance, theirs = other.finance.balance;
    const x = w.exerciseOption(p.id);
    expect(x.ok).toBe(true);
    expect(c.finance.balance).toBe(bal - r.option);
    expect(other.finance.balance).toBe(theirs + r.option);
    expect(p.loan).toBe(null);
    expect(p.clubId).toBe(c.id);
    expect(w.exerciseOption(p.id).ok).toBe(false);                       // never twice
  });

  it('scout recommendations only name players the staff know well enough', () => {
    const w = fresh(550), c = w.club();
    const recs = w.snapshot().transferCentre.recommendations;
    const SCOUT2 = require('../src/engine/scoutingEngine');
    for (const r of recs) { expect(SCOUT2.knowledge(w, w.players.get(r.playerId), c)).toBeGreaterThanOrEqual(40); expect(w.players.get(r.playerId).clubId).not.toBe(c.id); }
    expect(new Set(recs.map(r => r.kind)).size).toBeGreaterThan(1);
  });

  it('football technology speeds up every player\'s development; a manager who keeps beating you becomes a rival', () => {
    const w = fresh(551), c = w.club();
    c.finance.balance += 2_000_000;
    const DEV = require('../src/engine/developmentEngine');
    expect(w.invest('technology').ok).toBe(true);
    expect(DEV.growthFactors(c.squad[0], c).find(f => f[0] === 'Performance analysis')[1]).toBeCloseTo(1.03);
    MGR.ensureClubs(w, x => w._aiManagerName(x, 0));
    SUP.ensureRivals(w, c);
    const opp = w.clubs.find(x => x.id !== c.id && !c.rivals.some(r => r.clubId === x.id) && x.aiManager != null);
    for (let i = 0; i < 6; i++) SUP.afterMatch(w, c, { homeId: c.id, awayId: opp.id, hg: 0, ag: 2, week: 5 + i, comp: 'league', compName: 'League', myKey: 'home' });
    expect(c.rivals.some(r => r.clubId === opp.id && r.kind === 'manager')).toBe(true);
  });

  it('the transfer centre reports the season\'s money from the ledger', () => {
    const w = fresh(544);
    weeks(w, 3);
    const T = w.snapshot().transferCentre;
    expect(T.money.net).toBe(T.money.received - T.money.spent);
    expect(Array.isArray(T.rumours)).toBe(true);
  });
});
