// src/engine/legacyEngine.js — what a club's history adds up to, and the manager's legacy.
//
// Built on the permanent record (src/engine/historyEngine.js: season archives, every player's
// season-by-season career at each club, transfers with fees, honours, retired players):
//   • Hall of Legends: players who reached a milestone for a club are inducted once and kept, with
//     their portrait look and statistics, after they retire or move on.
//   • Club records: all-time scorers, appearances, assists, longest-serving, record fees, academy
//     graduates, captains, best and worst finishes, financial highs and lows, famous matches.
//   • Trophy cabinet and historic squads.
//   • The manager's career stage (building a club → contender → dynasty → legacy) with the goals
//     that matter at that stage, and the long-term achievements (challenges).
// Everything is computed from the record, so nothing here can disagree with the history screens.


const H = require('./historyEngine');
const AW = require('./awardsEngine');
const EV = require('./events');
const { mergeForRenderer } = require('../studio/appearanceService');

const C = H.CAREER;
const MAJOR = new Set(['L', 'C', 'K']);

// The long-term achievements (Master prompt §14), added to the game's achievement list.
Object.assign(AW.ACHIEVEMENTS, {
  homegrown_revolution: { name: 'Homegrown Revolution', text: 'Win a league title using at least eight academy graduates.' },
  financial_masterclass: { name: 'Financial Masterclass', text: 'Win a trophy in a season with a transfer profit.' },
  fallen_giant: { name: 'Fallen Giant', text: 'Win a title or promotion within three seasons of being relegated.' },
  youth_factory: { name: 'Youth Factory', text: 'Produce three academy graduates rated 75 or more.' },
  european_dynasty: { name: 'Continental Dynasty', text: 'Win three continental titles.' },
  one_club_legend: { name: 'One-Club Legend', text: 'Manage one club for 20 seasons.' },
  global_expansion: { name: 'Global Expansion', text: 'Run three foreign academies at level 3 or higher, each with a graduate.' },
  the_treble: { name: 'The Treble', text: 'Win the league, the cup and a continental title in one season.' },
  national_glory: { name: 'National Glory', text: 'Win an international tournament as national team manager.' },
  legend_maker: { name: 'Legend Maker', text: 'See five of your players inducted into the Hall of Legends.' },
});

// Every club's players across history: their seasons at each club (loans left out), from the
// living and the retired, in one pass over all careers. only: one club id, or null for all.
function aggregate(world, only = null) {
  const a = H.ensure(world);
  const byClub = new Map();
  const take = (p, live) => {
    const rows = p.career;
    if (!rows || !rows.length) return;
    for (const r of rows) {
      const cid = r[C.club];
      if (cid == null || r[C.loan] || (only != null && cid !== only)) continue;
      let m = byClub.get(cid); if (!m) byClub.set(cid, m = new Map());
      let x = m.get(p.id);
      if (!x) m.set(p.id, x = { id: p.id, name: p.name, nation: p.nation, position: p.position, look: p.look ?? null, live, apps: 0, goals: 0, assists: 0, seasons: 0, from: r[C.s], to: r[C.s], ratingSum: 0, ratingN: 0, trophies: 0,
        homegrown: !!(live && (p.homegrownClubId === cid || (p.origin && p.origin.clubId === cid))), goldenBall: false });
      x.apps += r[C.apps] + r[C.sub]; x.goals += r[C.goals]; x.assists += r[C.assists]; x.seasons++;
      if (r[C.s] < x.from) x.from = r[C.s]; if (r[C.s] > x.to) x.to = r[C.s];
      if (r[C.rating]) { x.ratingSum += r[C.rating] / 10; x.ratingN++; }
      if (p.honours && p.honours.length) for (const h of p.honours) if (h[0] === r[C.s]) { if (MAJOR.has(h[1])) x.trophies++; else if (h[1] === 'GB') x.goldenBall = true; }
    }
  };
  for (const p of world.players.values()) take(p, true);
  for (const r of Object.values(a.retired)) take(r, false);
  return byClub;
}
function clubPlayers(world, clubId) { const m = aggregate(world, clubId).get(clubId); return m ? [...m.values()] : []; }

// The look the portraits draw: the living player's own (with any Studio changes), or a retired
// player's stored look at the age he stopped.
function renderLook(world, x) {
  const p = world.players.get(x.id);
  if (p) return mergeForRenderer(p);
  if (x.look == null) return null;
  const r = H.ensure(world).retired[x.id];
  return mergeForRenderer({ id: x.id, look: x.look, nation: x.nation, position: x.position, age: r ? r.age : 33 });
}

// Milestones that make a club legend (any one).
function legendReason(x) {
  if (x.goldenBall) return 'Won the Golden Ball here';
  if (x.apps >= 260) return `${x.apps} appearances`;
  if (x.goals >= 100) return `${x.goals} goals`;
  if (x.apps >= 160 && x.trophies >= 4) return `${x.trophies} major trophies in ${x.apps} games`;
  if (x.homegrown && x.apps >= 200) return `Academy graduate, ${x.apps} appearances`;
  return null;
}

// Season end: new legends for every club (once each; kept for ever).
function induct(world) {
  const inducted = [];
  const byClub = aggregate(world);
  for (const club of world.clubs) {
    const players = byClub.get(club.id);
    if (!players) continue;
    const have = new Set((club.legends || []).map(l => l.id));
    // At most three a season per club, the greatest first: a Hall of Legends is not a squad list.
    const due = [...players.values()].filter(x => !have.has(x.id) && legendReason(x)).sort((a, b) => (b.apps + b.goals * 2 + b.trophies * 25) - (a.apps + a.goals * 2 + a.trophies * 25) || a.id - b.id).slice(0, 3);
    for (const x of due) {
      const reason = legendReason(x);
      const lg = { id: x.id, name: x.name, nation: x.nation, position: x.position, look: x.look, apps: x.apps, goals: x.goals, assists: x.assists, seasons: x.seasons, from: x.from, to: x.to, trophies: x.trophies, rating: x.ratingN ? Math.round(x.ratingSum / x.ratingN * 10) / 10 : null, reason, inducted: world.season };
      (club.legends || (club.legends = [])).push(lg);
      inducted.push({ club, legend: lg });
      EV.emit(world, 'LegendInducted', { clubId: club.id, playerId: x.id, name: x.name, reason }, { quiet: club.id !== world.manager.clubId && club.id !== world.manager.ownedClubId });
    }
    // A legend's line keeps growing while he plays on for the club.
    for (const lg of club.legends || []) {
      const x = players.get(lg.id);
      if (x && x.live) Object.assign(lg, { apps: x.apps, goals: x.goals, assists: x.assists, seasons: x.seasons, to: x.to, trophies: x.trophies });
    }
  }
  return inducted;
}

// The captain each season (the record keeps it after he leaves).
function recordCaptain(world, club) {
  if (club.captainId == null) return;
  const p = world.players.get(club.captainId);
  if (!p) return;
  const caps = club.captains || (club.captains = []);
  if (!caps.some(c => c[0] === world.season)) caps.push([world.season, p.id, p.name]);
}

// Club records and the museum (trophy cabinet, legends, famous matches, historic squads).
function museum(world, clubId) {
  const club = world.clubById(clubId);
  const hist = world.clubHistory(clubId);
  if (!hist.ok) return hist;
  const a = H.ensure(world);
  const players = clubPlayers(world, clubId);
  const top = (key, n = 10, f = () => true) => players.filter(x => x[key] > 0 && f(x)).sort((x, y) => y[key] - x[key] || x.id - y.id).slice(0, n)
    .map(x => ({ id: x.id, name: x.name, nation: x.nation, position: x.position, look: renderLook(world, x), live: x.live, [key]: x[key], apps: x.apps, from: x.from, to: x.to }));
  // Fees: from every player's moves (living and retired).
  const fees = { paid: [], received: [] };
  const scan = p => { for (const m of p.moves || []) { if (m[4] <= 0) continue; if (m[3] === clubId) fees.paid.push({ id: p.id, name: p.name, fee: m[4], season: m[0], other: H.nameOf(world, m[2]) }); if (m[2] === clubId) fees.received.push({ id: p.id, name: p.name, fee: m[4], season: m[0], other: H.nameOf(world, m[3]) }); } };
  for (const p of world.players.values()) scan(p);
  for (const r of Object.values(a.retired)) scan(r);
  fees.paid.sort((x, y) => y.fee - x.fee); fees.received.sort((x, y) => y.fee - x.fee);
  // Finishes: the best is the highest level, then the best place; the worst the reverse.
  const seasons = hist.seasons;
  const rank = s => s.level * 100 + s.pos;
  const best = seasons.length ? seasons.reduce((b, s) => (rank(s) < rank(b) ? s : b)) : null;
  const worst = seasons.length ? seasons.reduce((b, s) => (rank(s) > rank(b) ? s : b)) : null;
  // Money: the closing balance in each archived season.
  let rich = null, poor = null;
  for (const [s, rec] of Object.entries(a.seasons)) for (const lg of Object.values(rec.leagues)) for (const r of lg.rows) if (r[0] === clubId && r[9] != null) {
    const bal = r[9];
    if (!rich || bal > rich.balance) rich = { season: Number(s), balance: bal };
    if (!poor || bal < poor.balance) poor = { season: Number(s), balance: bal };
  }
  // Famous matches: the biggest wins and defeats and the finals among the matches you managed.
  const matches = a.matches.filter(m => m.h === clubId || m.a === clubId).map(m => {
    const home = m.h === clubId, gf = home ? m.hg : m.ag, ga = home ? m.ag : m.hg, comp = m.c || '';
    return { id: m.id, season: m.s, comp, opponent: H.nameOf(world, home ? m.a : m.h), score: `${gf}–${ga}`, margin: gf - ga, final: /final/i.test(comp) && !/semi|quarter/i.test(comp) };
  });
  const famous = [...matches.filter(m => m.final), ...matches.slice().sort((x, y) => y.margin - x.margin).slice(0, 4), ...matches.slice().sort((x, y) => x.margin - y.margin).filter(m => m.margin < 0).slice(0, 2)]
    .filter((m, i, arr) => arr.findIndex(z => z.id === m.id) === i).slice(0, 8);
  // Historic squads: the regulars of each season.
  const bySeason = {};
  const add = (p, live) => { for (const r of p.career || []) if (r[C.club] === clubId && !r[C.loan] && r[C.apps] + r[C.sub] >= 5) (bySeason[r[C.s]] || (bySeason[r[C.s]] = [])).push({ id: p.id, name: p.name, position: p.position, apps: r[C.apps] + r[C.sub], goals: r[C.goals], rating: r[C.rating] ? r[C.rating] / 10 : null, live }); };
  for (const p of world.players.values()) add(p, true);
  for (const r of Object.values(a.retired)) add(r, false);
  const squads = Object.keys(bySeason).map(Number).sort((x, y) => y - x).slice(0, 12).map(s => ({ season: s, label: `${s}/${String(s + 1).slice(2)}`, players: bySeason[s].sort((x, y) => y.apps - x.apps).slice(0, 14) }));
  // Trophy cabinet: every trophy by competition.
  const cabinet = {};
  for (const t of hist.trophies) (cabinet[t.comp] || (cabinet[t.comp] = { comp: t.comp, kind: t.kind, seasons: [] })).seasons.push(t.season);
  return {
    ok: true, clubId, name: hist.name, current: hist.current, counts: hist.counts,
    cabinet: Object.values(cabinet).sort((x, y) => ({ continental: 0, league: 1, cup: 2 }[x.kind] ?? 3) - ({ continental: 0, league: 1, cup: 2 }[y.kind] ?? 3) || y.seasons.length - x.seasons.length),
    finals: hist.finals, legends: ((club && club.legends) || []).map(l => ({ ...l, look: renderLook(world, l), live: world.players.has(l.id) })),
    records: {
      scorers: top('goals'), appearances: top('apps'), assists: top('assists'), longest: top('seasons', 8), graduates: top('apps', 10, x => x.homegrown),
      feesPaid: fees.paid.slice(0, 5), feesReceived: fees.received.slice(0, 5), captains: ((club && club.captains) || []).slice().reverse().slice(0, 12).map(c => ({ season: c[0], id: c[1], name: c[2] })),
      bestFinish: best, worstFinish: worst, richest: rich, poorest: poor, match: hist.records,
    },
    famous, squads, seasons: hist.seasons.slice(0, 30), managers: hist.managers.slice(0, 20), myStints: hist.myStints,
  };
}

// ── the manager's career stage ──────────────────────────────────────
const STAGES = {
  building: { name: 'Building the club', text: 'Survive financially, recruit, establish a way of playing, improve facilities and bring young players through.' },
  contender: { name: 'Becoming a contender', text: 'Win domestic trophies, qualify for continental football and build a squad that competes every season.' },
  dynasty: { name: 'Building a dynasty', text: 'Dominate, run academies abroad, build the commercial side and produce club legends.' },
  legacy: { name: 'Leaving a legacy', text: 'Develop future generations, manage your country, build a football business and set records that last.' },
};
function careerStage(world) {
  const me = world.club(), m = world.manager, a = H.ensure(world);
  const recent = a.stints.reduce((n, st) => n + st.honours.filter(h => h[0] >= world.season - 5).length, 0);
  const legendsMade = (me.legends || []).filter(l => l.inducted >= (m.joinedSeason || 0)).length;
  const academies = (me.academies || []).filter(x => x.level >= 3).length;
  const biz = me.business ? Object.values(me.business.levels || {}).reduce((s, v) => s + v, 0) : 0;
  let key = 'building';
  if (m.reputation >= 85 || m.trophies >= 12 || (world.intl && world.intl.job && m.trophies >= 4)) key = 'legacy';
  else if (me.division === 1 && (recent >= 2 || me.prestige >= 70)) key = 'dynasty';
  else if (me.division <= 2 && me.prestige >= 40) key = 'contender';
  const g = (text, done, progress = null) => ({ text, done: !!done, progress });
  const goals = {
    building: [g('Keep the balance positive', me.finance.balance >= 0), g('Raise a facility to level 3', Math.max(me.facilities.training, me.facilities.youth, me.facilities.medical) >= 3),
      g('Two academy graduates in the first team', me.squad.filter(p => p.homegrownClubId === me.id).length >= 2, `${me.squad.filter(p => p.homegrownClubId === me.id).length}/2`), g('Win promotion', a.stints.some(st => st.clubId === me.id && st.promotions > 0))],
    contender: [g('Win a domestic trophy', a.stints.some(st => st.honours.length)), g('Reach the top division', me.division === 1), g('Club prestige 60', me.prestige >= 60, `${me.prestige}/60`), g('Open a foreign academy', (me.academies || []).length > 0)],
    dynasty: [g('Two trophies in five seasons', recent >= 2, `${recent}/2`), g('Two academies at level 3', academies >= 2, `${academies}/2`), g('A club legend inducted under you', legendsMade >= 1), g('Six levels of commercial investment', biz >= 6, `${biz}/6`)],
    legacy: [g('Manage a national team', !!(world.intl && world.intl.job)), g('Twelve trophies', m.trophies >= 12, `${m.trophies}/12`), g('Five legends made', legendsMade >= 5, `${legendsMade}/5`), g('Reputation 90', m.reputation >= 90, `${m.reputation}/90`)],
  };
  return { key, ...STAGES[key], goals: goals[key], order: Object.keys(STAGES).map(k => ({ key: k, name: STAGES[k].name, current: k === key })) };
}

// Season-end achievements that need the whole season (called after the season is archived).
function seasonAchievements(world, ctx) {
  const me = world.club(), s = world.season, a = H.ensure(world);
  const rec = a.seasons[s] || { honours: [] };
  const won = rec.honours.filter(h => h.winner === me.id);
  const kinds = new Set(won.map(h => (h.k || '')[0]));
  if (kinds.has('L') && kinds.has('C') && kinds.has('K')) AW.unlock(world, 'the_treble');
  if (kinds.has('L')) {
    const grads = me.squad.filter(p => p.homegrownClubId === me.id && (p.seasonStats.apps || 0) + (p.seasonStats.subApps || 0) > 0).length;
    if (grads >= 8) AW.unlock(world, 'homegrown_revolution');
  }
  if (won.length) {
    const L = me.ledger.filter(l => l.season === s);
    const net = L.reduce((t, l) => t + (l.items['Transfer income'] || 0) + (l.items['Transfer spending'] || 0), 0);
    if (net > 0) AW.unlock(world, 'financial_masterclass');
  }
  if (ctx && (ctx.promoted || kinds.has('L'))) {
    const mine = a.stints.filter(st => st.clubId === me.id);
    const relegatedRecently = Object.entries(a.seasons).some(([ss, r]) => Number(ss) >= s - 3 && Number(ss) < s && Object.values(r.leagues).some(lg => lg.rows.some(x => x[0] === me.id && x[8] === 'R')));
    if (mine.length && relegatedRecently) AW.unlock(world, 'fallen_giant');
  }
  const continental = (world.history.continentalWinners || []).filter(w => w.clubId === me.id).length;
  if (continental >= 3) AW.unlock(world, 'european_dynasty');
  const st = a.stints[a.stints.length - 1];
  if (st && !st.to && s - st.from[0] + 1 >= 20) AW.unlock(world, 'one_club_legend');
  const grads = [...world.players.values()].filter(p => p.homegrownClubId === me.id && p.currentAbility >= 75).length;
  if (grads >= 3) AW.unlock(world, 'youth_factory');
  const acad = (me.academies || []).filter(x => x.level >= 3 && (x.totals.signed || 0) > 0);
  if (acad.length >= 3) AW.unlock(world, 'global_expansion');
  if ((me.legends || []).filter(l => l.inducted >= (world.manager.joinedSeason || 0)).length >= 5) AW.unlock(world, 'legend_maker');
}

function seasonEnd(world, ctx = {}) {
  for (const c of world.clubs) recordCaptain(world, c);
  const inducted = induct(world);
  seasonAchievements(world, ctx);
  return inducted;
}

module.exports = { aggregate, clubPlayers, legendReason, induct, museum, careerStage, seasonEnd, seasonAchievements, STAGES };
