// src/engine/managersEngine.js — the other managers.
//
// Every AI club has a manager: a person with a nationality, an age, an ability, a reputation, a
// preferred formation and tactic, and a career (every club, from when to when, how it ended, and
// the matches he won). The board's sacking (GameWorld._aiBoards) now removes a real person, who
// joins the pool of managers out of work; the club appoints the best candidate it can attract from
// that pool (his reputation against the club's standing), who brings his formation and tactic with
// him. Reputations follow results at season end: managers who do well are poached by bigger clubs,
// those who struggle drift down. Notable players who retire sometimes start coaching and join the pool.
// Names of the existing managers are kept (they were shown before); nothing here draws the
// world's random numbers.

const { RNG, clamp, hashString } = require('../utils');
const { poolFor } = require('../names');
const H = require('./historyEngine');
const EV = require('./events');

const FORMS = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '5-3-2', '4-1-4-1'];
const TACTICS = ['high_press', 'counter', 'possession', 'low_block'];
const POOL_MAX = 40;

function ensure(world) {
  const M = world.managers || (world.managers = { seq: 0, byId: {}, pool: [] });
  return M;
}
function make(world, { name, nation, rep, clubId = null, seed, formerPlayer = null }) {
  const M = ensure(world);
  const r = new RNG(hashString(`mgr:${world.seed}:${seed}`));
  const id = ++M.seq;
  const m = { id, name: name || `${r.pick(poolFor(nation).first)} ${r.pick(poolFor(nation).last)}`, nation, age: formerPlayer ? formerPlayer.age + 1 : r.int(36, 62),
    ability: clamp(Math.round(rep + r.int(-12, 12)), 15, 95), reputation: clamp(Math.round(rep), 5, 95), formation: r.pick(FORMS), tactic: r.pick(TACTICS),
    clubId, since: clubId != null ? [world.season, world.currentWeek] : null, career: [], formerPlayer: formerPlayer ? { id: formerPlayer.id, apps: formerPlayer.apps, position: formerPlayer.position } : null,
    w: 0, d: 0, l: 0 };
  M.byId[id] = m;
  return m;
}
// Lazily gives every AI club its manager (named as before, so the history screens stay true).
function ensureClubs(world, nameFor) {
  const M = ensure(world);
  const mine = new Set([world.manager.clubId, world.manager.ownedClubId]);
  for (const c of world.clubs) {
    if (mine.has(c.id) || (c.aiManager != null && M.byId[c.aiManager])) continue;
    const m = make(world, { name: c.managerName || nameFor(c), nation: c.country, rep: clamp(c.prestige + 5, 10, 90), clubId: c.id, seed: `club:${c.id}` });
    m.formation = c.formation; m.tactic = c.tactic;            // what the club plays now is his way
    m.since = [world.season, 0];
    c.aiManager = m.id; c.managerName = m.name;
  }
  return M;
}
const of = (world, club) => (club && club.aiManager != null ? ensure(world).byId[club.aiManager] : null);

// After each round: the record of every AI manager (from the league results of that week).
function recordWeek(world, week) {
  const M = ensure(world);
  for (const lg of world.leagues) for (let i = lg.results.length - 1; i >= 0 && i >= lg.results.length - 24; i--) {
    const r = lg.results[i];
    if (r.week !== week) continue;
    for (const [id, gf, ga] of [[r.h, r.hg, r.ag], [r.a, r.ag, r.hg]]) {
      const c = world.clubById(id), m = of(world, c); if (!m) continue;
      if (gf > ga) m.w++; else if (gf < ga) m.l++; else m.d++;
    }
  }
  return M;
}

function leave(world, club, how) {
  const m = of(world, club); if (!m) return null;
  m.career.push([club.id, m.since ? m.since[0] : world.season, m.since ? m.since[1] : 0, world.season, world.currentWeek, how, m.w, m.d, m.l]);
  m.reputation = clamp(m.reputation + (how === 'sacked' ? -6 : how === 'poached' ? 4 : 0), 5, 95);
  m.clubId = null; m.since = null; m.w = m.d = m.l = 0;
  const M = ensure(world);
  if (!M.pool.includes(m.id)) M.pool.push(m.id);
  club.aiManager = null;
  return m;
}
// The best manager the club can attract: reputation within reach of its standing, a little
// randomness by hash so two clubs do not always want the same man.
function appoint(world, club) {
  const M = ensure(world);
  const reach = club.prestige + 12;
  // Never the man this club sacked in the last three seasons.
  const sackedHere = m => m.career.some(x => x[0] === club.id && x[5] === 'sacked' && x[3] >= world.season - 3);
  const cands = M.pool.map(id => M.byId[id]).filter(m => m && m.clubId == null && m.reputation <= reach && m.age <= 70 && !m.retired && !sackedHere(m))
    .map(m => ({ m, score: m.reputation + m.ability * 0.4 + (hashString(`appoint:${club.id}:${m.id}:${world.season}`) % 12) }))
    .sort((a, b) => b.score - a.score);
  let m = cands.length ? cands[0].m : null;
  if (!m || m.reputation < club.prestige - 25) m = make(world, { nation: club.country, rep: clamp(club.prestige - 3, 8, 85), seed: `new:${club.id}:${world.season}:${world.currentWeek}` });
  M.pool = M.pool.filter(id => id !== m.id);
  m.clubId = club.id; m.since = [world.season, world.currentWeek];
  club.aiManager = m.id; club.managerName = m.name;
  // He brings his way of playing.
  club.formation = m.formation; club.tactic = m.tactic;
  EV.emit(world, 'ManagerAppointed', { clubId: club.id, managerId: m.id, name: m.name }, { quiet: true });
  return m;
}
// The board has sacked him (called from GameWorld._aiBoards): out, and a successor in.
function sack(world, club) {
  const old = leave(world, club, 'sacked');
  const m = appoint(world, club);
  EV.emit(world, 'ManagerDismissed', { clubId: club.id, name: old ? old.name : null, successor: m.name }, { quiet: true });
  return { old, m };
}

// Season end: reputations from results against what the squad promised; a few poachings; ageing,
// retirement from management; notable retired players start coaching.
function seasonEnd(world, finalTables, squadStrength) {
  const M = ensure(world);
  const moves = [];
  for (const lg of world.leagues) {
    const rows = finalTables.get(lg.id) || [];
    const byStrength = lg.clubIds.map(id => ({ id, s: squadStrength(world.clubById(id)) })).sort((a, b) => b.s - a.s || a.id - b.id).map(x => x.id);
    rows.forEach((row, i) => {
      const c = world.clubById(row.clubId), m = of(world, c); if (!m) return;
      const expected = byStrength.indexOf(row.clubId) + 1;
      const over = expected - (i + 1);
      m.reputation = clamp(Math.round(m.reputation + over * 1.2 + (i === 0 ? 6 : 0) - (lg.level > 1 ? 0 : 0)), 5, 95);
      m.ability = clamp(Math.round(m.ability + (over > 2 ? 1 : over < -3 ? -1 : 0)), 10, 97);
      m.lastSeason = { season: world.season, pos: i + 1, expected };
    });
  }
  // Poaching: an overperformer is hired by a bigger club whose manager underperformed.
  const stars = Object.values(M.byId).filter(m => m.clubId != null && m.lastSeason && m.lastSeason.expected - m.lastSeason.pos >= 4);
  for (const m of stars.sort((a, b) => b.reputation - a.reputation).slice(0, 3)) {
    const from = world.clubById(m.clubId);
    const target = world.clubs.filter(c => c.aiManager != null && c.prestige > from.prestige + 8 && c.prestige <= m.reputation + 15 && (() => { const x = of(world, c); return x && x.lastSeason && x.lastSeason.pos - x.lastSeason.expected >= 3; })())
      .sort((a, b) => b.prestige - a.prestige || a.id - b.id)[0];
    if (!target) continue;
    const out = leave(world, target, 'sacked');
    leave(world, from, 'poached');
    M.pool = M.pool.filter(id => id !== m.id);
    m.clubId = target.id; m.since = [world.season + 1, 0]; target.aiManager = m.id; target.managerName = m.name; target.formation = m.formation; target.tactic = m.tactic;
    const successor = appoint(world, from);
    H.managerChange(world, target, out ? out.name : '?', m.name, 'sacked');
    H.managerChange(world, from, m.name, successor.name, 'poached');
    moves.push({ manager: m.name, from: from.name, to: target.name, replaced: out ? out.name : null, successor: successor.name, fromId: from.id, toId: target.id });
  }
  // Ageing and retirement from management.
  for (const m of Object.values(M.byId)) {
    m.age++;
    if (m.clubId == null && (m.age >= 71 || (m.age >= 60 && hashString(`mretire:${m.id}:${world.season}`) % 4 === 0))) { M.pool = M.pool.filter(id => id !== m.id); m.retired = world.season; }
  }
  // Notable players who retired this season sometimes start coaching.
  const a = H.ensure(world);
  for (const r of Object.values(a.retired)) {
    if (r.retiredSeason !== world.season) continue;
    const apps = (r.career || []).reduce((t, x) => t + x[2] + x[3], 0);
    if (apps < 250 || hashString(`coach:${r.id}`) % 3 !== 0) continue;
    const m = make(world, { name: r.name, nation: r.nation, rep: clamp(15 + apps / 25, 15, 55), seed: `ex:${r.id}`, formerPlayer: { id: r.id, apps, position: r.position, age: r.age } });
    M.pool.push(m.id);
  }
  // Keep the pool to a sensible size: the least wanted retire.
  if (M.pool.length > POOL_MAX) {
    const keep = M.pool.map(id => M.byId[id]).filter(Boolean).sort((x, y) => y.reputation - x.reputation).slice(0, POOL_MAX).map(m => m.id);
    for (const id of M.pool) if (!keep.includes(id)) M.byId[id].retired = world.season;
    M.pool = keep;
  }
  // Forget long-retired managers with no career worth keeping.
  for (const [id, m] of Object.entries(M.byId)) if (m.retired && m.retired < world.season - 10 && m.career.length < 2) delete M.byId[id];
  return moves;
}

function view(world, clubId) {
  const c = world.clubById(clubId), m = of(world, c);
  if (!m) return null;
  return { name: m.name, nation: m.nation, age: m.age, ability: m.ability, reputation: m.reputation, formation: m.formation, tactic: m.tactic, since: m.since, record: { w: m.w, d: m.d, l: m.l },
    formerPlayer: m.formerPlayer, career: m.career.slice().reverse().map(x => ({ club: H.nameOf(world, x[0]), from: x[1], to: x[3], how: x[5], w: x[6], d: x[7], l: x[8] })) };
}
function poolView(world) {
  const M = ensure(world);
  return M.pool.map(id => M.byId[id]).filter(Boolean).sort((a, b) => b.reputation - a.reputation).slice(0, 15).map(m => ({ name: m.name, nation: m.nation, age: m.age, reputation: m.reputation, formerPlayer: !!m.formerPlayer, lastClub: m.career.length ? H.nameOf(world, m.career[m.career.length - 1][0]) : null }));
}

module.exports = { ensure, ensureClubs, of, recordWeek, leave, appoint, sack, seasonEnd, view, poolView, make };
