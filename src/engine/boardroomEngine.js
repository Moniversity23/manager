// src/engine/boardroomEngine.js — the people above the manager.
//
// A club's board: chairman, owner, sporting director, financial director and supporters'
// representative. Each has a style (what he cares about) and a satisfaction score. On top of the
// league target (boardEngine) the board sets two objectives a season, chosen by what its members
// care about; it judges them at season end, answers the manager's requests (transfer funds, a share
// of stadium or facility work, scouting money, an easier target) and, rarely, the club changes hands.
// Ownership events are rare and never end a career: a takeover brings money and higher hopes, and
// resets the board's patience instead of exhausting it.
// Randomness comes from generators seeded by the world seed, the club and the season, so the
// boardroom never changes match results or the market.

const { RNG, clamp, hashString } = require('../utils');
const { poolFor } = require('../names');
const FIN = require('./financeEngine');
const EV = require('./events');

const ROLES = [['chairman', 'Chairman'], ['owner', 'Owner'], ['sporting', 'Sporting director'], ['financial', 'Financial director'], ['supporters', "Supporters' representative"]];
const STYLES = {
  ambitious: { label: 'Ambitious', cares: ['results', 'reputation', 'signing'] },
  frugal: { label: 'Careful with money', cares: ['finances', 'profit', 'wages'] },
  youth: { label: 'Believes in youth', cares: ['youth'] },
  entertainer: { label: 'Wants attacking football', cares: ['attack'] },
  patient: { label: 'Patient', cares: ['stability'] },
  prestige: { label: 'Wants a bigger name', cares: ['reputation', 'signing'] },
};
const ROLE_STYLES = { chairman: ['ambitious', 'patient', 'prestige'], owner: ['ambitious', 'frugal', 'prestige', 'patient'], sporting: ['youth', 'entertainer', 'ambitious'], financial: ['frugal', 'frugal', 'patient'], supporters: ['entertainer', 'youth', 'ambitious'] };
const FUNDS_CAP = [3_000_000, 1_500_000, 600_000, 250_000];

const rngFor = (world, club, tag) => new RNG(hashString(`board:${world.seed}:${club.id}:${world.season}:${tag}`));
const divIdx = c => clamp((c.division || 1) - 1, 0, 3);
const econ = world => world.econ || 1;

function memberName(rng, country) { const p = poolFor(country); return `${rng.pick(p.first)} ${rng.pick(p.last)}`; }

function ensure(world, club) {
  if (club.boardroom) return club.boardroom;
  const rng = new RNG(hashString(`board:${world.seed}:${club.id}:founding`));
  const members = ROLES.map(([role, title]) => ({ role, title, name: memberName(rng, club.country), style: rng.pick(ROLE_STYLES[role]), satisfaction: 50 }));
  if (club.identity === 'youth') members.find(m => m.role === 'sporting').style = 'youth';
  if (club.identity === 'attacking') members.find(m => m.role === 'supporters').style = 'entertainer';
  club.boardroom = {
    members, objectives: [], season: null, requests: {}, history: [], revealed: null,
    owner: { name: members.find(m => m.role === 'owner').name, since: world.season, wealth: Math.round((4_000_000 + (club.prestige || 30) * 150_000) / (divIdx(club) + 1) * econ(world)), restricted: false },
  };
  return club.boardroom;
}

// ── objectives ─────────────────────────────────────────────────────────
function wageBill(club) { return FIN.weeklyWageBill(club); }
const OBJECTIVES = {
  finances: (w, c) => ({ text: 'Finish the season with a positive balance', check: () => c.finance.balance >= 0 }),
  profit: (w, c, o) => ({ text: 'Make a profit on the season', check: () => c.finance.balance >= o.start.balance }),
  wages: (w, c, o) => { const cap = Math.round(o.start.wages * 1.15 / 100) * 100; return { text: `Keep the wage bill under $${Math.round(cap / 1000)}K a week`, target: cap, check: () => wageBill(c) <= cap }; },
  youth: (w, c) => ({ text: 'Give three academy graduates ten or more appearances', target: 3, check: () => c.squad.concat(c.youth).filter(p => p.homegrownClubId === c.id && (p.seasonStats.apps || 0) + (p.seasonStats.subApps || 0) >= 10).length >= 3 }),
  attack: (w, c) => ({ text: 'Play attacking football: score more league goals than any side in the bottom half', check: () => { const lg = w.leagueOf(c.id); if (!lg) return false; const rows = lg.sorted(); const mine = rows.find(r => r.clubId === c.id); return !!mine && rows.slice(Math.ceil(rows.length / 2)).every(r => r.clubId === c.id || r.gf <= mine.gf); } }),
  reputation: (w, c, o) => ({ text: 'Raise the club\'s standing (prestige +3)', target: o.start.prestige + 3, check: () => c.prestige >= o.start.prestige + 3 }),
  signing: (w, c, o) => { const n = Math.round(o.start.avg + 6); return { text: `Sign a player rated ${n} or more`, target: n, check: () => (w.eventLog || []).some(e => e.type === 'PlayerSigned' && e.toClubId === c.id && e.season === o.season && (e.ovr || 0) >= n) }; },
  stability: (w, c) => ({ text: 'Keep the dressing room together: squad morale 60 or more at the end', check: () => { const s = c.squad.filter(p => !p.retired); return s.length && s.reduce((t, p) => t + p.morale, 0) / s.length >= 60; } }),
  results: null,   // the league target itself (boardEngine)
};

function seasonStart(world, club) {
  const B = ensure(world, club);
  if (B.season === world.season) return B.objectives;
  const rng = rngFor(world, club, 'objectives');
  const wants = [];
  for (const m of B.members) for (const k of STYLES[m.style].cares) if (OBJECTIVES[k] && !wants.includes(k)) wants.push(k);
  const keys = rng.shuffle(wants).slice(0, 2);
  const sq = club.squad.filter(p => !p.retired);
  const start = { balance: Math.round(club.finance.balance), prestige: club.prestige, wages: wageBill(club), avg: sq.length ? sq.reduce((t, p) => t + p.currentAbility, 0) / sq.length : 50 };
  B.objectives = keys.map(key => { const o = { key, season: world.season, start, done: null }; const d = OBJECTIVES[key](world, club, o); return { ...o, text: d.text, target: d.target ?? null, by: B.members.filter(m => STYLES[m.style].cares.includes(key)).map(m => m.title) }; });
  B.season = world.season;
  B.requests = {};
  B.scoutBonus = null;
  B.lastRefused = null;
  if (B.owner) B.owner.wealth = Math.round(B.owner.wealth * 1.08 + 300_000 * econ(world) / (divIdx(club) + 1));
  return B.objectives;
}

function progress(world, club) {
  const B = ensure(world, club);
  return B.objectives.map(o => ({ ...o, met: !!OBJECTIVES[o.key](world, club, o).check() }));
}

// Season end: objectives judged; members react; the record is kept.
function seasonEnd(world, club, extras = {}) {
  const B = ensure(world, club);
  const judged = progress(world, club);
  let delta = 0;
  for (const o of judged) {
    o.done = o.met;
    delta += o.met ? 4 : -4;
    for (const m of B.members) if (STYLES[m.style].cares.includes(o.key)) m.satisfaction = clamp(m.satisfaction + (o.met ? 10 : -10), 0, 100);
  }
  for (const m of B.members) {
    if (STYLES[m.style].cares.includes('results')) m.satisfaction = clamp(m.satisfaction + (extras.metTarget ? 8 : -6) + (extras.trophies || 0) * 6, 0, 100);
    if (STYLES[m.style].cares.includes('finances')) m.satisfaction = clamp(m.satisfaction + (club.finance.balance >= 0 ? 3 : -8), 0, 100);
    if (m.style === 'patient') m.satisfaction = clamp(m.satisfaction + 2, 0, 100);
  }
  club.boardTrust = clamp(Math.round(club.boardTrust + delta), 0, 100);
  B.history.unshift({ season: world.season, objectives: judged.map(o => ({ text: o.text, met: o.met })), trust: club.boardTrust, mood: Math.round(B.members.reduce((t, m) => t + m.satisfaction, 0) / B.members.length) });
  B.history.length = Math.min(B.history.length, 15);
  B.objectives = judged;
  return judged;
}

// ── the manager's requests ─────────────────────────────────────────────
const REQUESTS = {
  funds: 'Request transfer funds', stadium: 'Ask for help with a stadium expansion', facilities: 'Ask for help with a facility upgrade',
  scouting: 'Request scouting investment', objective: 'Ask for a more realistic league target', discuss: 'Discuss the objectives', challenge: 'Challenge a refusal',
};
function mood(B) { return B.members.reduce((t, m) => t + m.satisfaction, 0) / B.members.length; }
function member(B, role) { return B.members.find(m => m.role === role); }
// A refused request can be challenged once: the answer depends on the manager's standing, the
// board's confidence and a fixed draw for that week (never re-rolled by asking twice).
function challengeChance(world, club) { return clamp((world.manager.reputation - club.prestige) / 120 + club.boardTrust / 200 + 0.1, 0.08, 0.7); }

function request(world, club, kind, extra = {}) {
  const B = ensure(world, club);
  if (!REQUESTS[kind]) return { ok: false, error: 'Unknown request' };
  if (world.manager.status === 'sacked') return { ok: false, error: 'You are not employed by a club' };
  const used = B.requests[kind];
  if (kind !== 'discuss' && kind !== 'challenge' && used) return { ok: false, error: 'The board has already answered that this season' };
  const trust = club.boardTrust, owner = B.owner, fin = member(B, 'financial'), chair = member(B, 'chairman');
  const refuse = (why) => { B.requests[kind] = { season: world.season, week: world.currentWeek, granted: false, why }; B.lastRefused = { kind, extra, season: world.season }; EV.emit(world, 'BoardRequest', { clubId: club.id, kind, granted: false }); return { ok: true, granted: false, answer: why, kind }; };
  const grant = (answer, extraOut = {}) => { B.requests[kind] = { season: world.season, week: world.currentWeek, granted: true }; EV.emit(world, 'BoardRequest', { clubId: club.id, kind, granted: true }); return { ok: true, granted: true, answer, kind, ...extraOut }; };
  if (kind === 'discuss') {
    B.revealed = world.season;
    return { ok: true, granted: true, kind, answer: `${chair.name} talks you through what each member wants this season.`, members: B.members.map(m => ({ title: m.title, name: m.name, style: STYLES[m.style].label, satisfaction: Math.round(m.satisfaction) })) };
  }
  if (kind === 'challenge') {
    const last = B.lastRefused;
    if (!last || last.season !== world.season || last.challenged) return { ok: false, error: 'There is no refusal to challenge this season' };
    last.challenged = true;
    const roll = (hashString(`board-challenge:${world.seed}:${club.id}:${world.season}:${world.currentWeek}:${last.kind}`) % 1000) / 1000;
    if (roll < challengeChance(world, club)) { delete B.requests[last.kind]; const r = request(world, club, last.kind, { ...last.extra, forced: true }); return { ...r, challenged: true }; }
    club.boardTrust = clamp(club.boardTrust - 6, 0, 100);
    chair.satisfaction = clamp(chair.satisfaction - 8, 0, 100);
    return { ok: true, granted: false, challenged: true, kind: 'challenge', answer: `${chair.name} does not take kindly to being challenged. The answer stands, and the board's confidence falls.` };
  }
  if (kind === 'objective') {
    const obj = club.objective;
    if (!obj) return { ok: false, error: 'No league objective this season' };
    if (world.currentWeek > 8 && !extra.forced) return refuse('It is too late in the season to change the target.');
    obj.target = Math.min(obj.target + 2, (world.leagueOf(club.id)?.clubIds.length || 16) - 1);
    obj.text = `Finish ${obj.target} or better (target lowered at your request).`;
    club.boardTrust = clamp(club.boardTrust - 5, 0, 100);
    chair.satisfaction = clamp(chair.satisfaction - 6, 0, 100);
    return grant(`The board agrees to a target of ${obj.target}th. Their confidence in you drops a little.`, { target: obj.target });
  }
  const needTrust = { funds: 55, stadium: 50, facilities: 45, scouting: 40 }[kind];
  if (!extra.forced && trust < needTrust) return refuse(`${chair.name}: "Show us results first." (board confidence ${Math.round(trust)}, needs ${needTrust})`);
  if (!extra.forced && owner.restricted) return refuse(`${owner.name} has frozen new investment after the club's financial troubles.`);
  if (kind === 'funds') {
    const cap = FUNDS_CAP[divIdx(club)] * econ(world);
    const amount = Math.round(Math.min(owner.wealth * 0.15, cap * clamp((trust - 40) / 60, 0.2, 1)) / 10_000) * 10_000;
    if (amount < 20_000) return refuse(`${owner.name} cannot put more money in at the moment.`);
    owner.wealth -= amount;
    FIN.post(club, 'Owner investment', amount, `${owner.name}: transfer funds at your request`);
    if (fin.style === 'frugal') fin.satisfaction = clamp(fin.satisfaction - 5, 0, 100);
    return grant(`${owner.name} puts $${Math.round(amount / 1000)}K into the club for transfers.`, { amount });
  }
  if (kind === 'stadium' || kind === 'facilities') {
    const type = kind === 'stadium' ? 'stadium' : (FIN.FACILITY_TYPES.includes(extra.type) ? extra.type : null);
    if (!type) return { ok: false, error: 'Choose training, youth or medical' };
    const cost = FIN.facilityUpgradeCost(club, type);
    if (cost == null) return { ok: false, error: 'Already at the top level' };
    const share = Math.round(cost * 0.5 / 1000) * 1000;
    if (owner.wealth < share) return refuse(`${owner.name} cannot fund half of a $${Math.round(cost / 1000)}K project right now.`);
    if (club.finance.balance < cost - share) return refuse(`The club cannot pay its half ($${Math.round((cost - share) / 1000)}K).`);
    owner.wealth -= share;
    FIN.post(club, 'Owner investment', share, `${owner.name} pays half of the ${type === 'stadium' ? 'stadium expansion' : `${type} upgrade`}`);
    const r = FIN.upgradeFacility(club, type);
    if (!r.ok) { FIN.post(club, 'Owner investment', -share, 'Returned: the work could not go ahead'); owner.wealth += share; return refuse(r.error); }
    if (type === 'stadium') EV.emit(world, 'StadiumExpanded', { clubId: club.id, seats: r.newLevel });
    else EV.emit(world, 'FacilityUpgraded', { clubId: club.id, type, level: r.newLevel });
    return grant(`The board pays half ($${Math.round(share / 1000)}K): ${type === 'stadium' ? `${r.newLevel.toLocaleString('en-US')} seats` : `${type} level ${r.newLevel}`}.`, { share, cost, type });
  }
  if (kind === 'scouting') {
    const amount = Math.round(Math.min(owner.wealth * 0.05, [400_000, 200_000, 100_000, 50_000][divIdx(club)] * econ(world)) / 1000) * 1000;
    if (amount < 10_000) return refuse(`${owner.name} cannot fund more scouting this season.`);
    owner.wealth -= amount;
    FIN.post(club, 'Owner investment', amount, 'Scouting budget from the board');
    B.scoutBonus = world.season;      // one more scout this season (scoutingEngine.slots)
    return grant(`The board adds $${Math.round(amount / 1000)}K to scouting and pays for an extra scout this season.`, { amount });
  }
  return { ok: false, error: 'Unknown request' };
}

// ── ownership (season end, every club) ────────────────────────────────
function ownership(world, rng, isMine) {
  const events = [];
  for (const club of world.clubs) {
    const mine = isMine(club.id);
    const B = mine ? ensure(world, club) : club.boardroom;   // AI clubs get a board only when something happens
    const debt = club.finance.balance < 0;
    const seasonsInDebt = club.finance.debtSeasons || 0;
    // Financial restructuring: a club two seasons in debt gets its owner to convert part of it.
    if (seasonsInDebt >= 2 && rng.chance(mine ? 0.5 : 0.35)) {
      const b = B || ensure(world, club);
      const amount = Math.round(Math.min(-club.finance.balance * 0.6 + 100_000, b.owner.wealth * 0.5) / 1000) * 1000;
      if (amount > 0) {
        b.owner.wealth -= amount; b.owner.restricted = true;
        FIN.post(club, 'Owner investment', amount, 'Financial restructuring: the owner converts debt');
        events.push({ kind: 'restructuring', club, amount });
        continue;
      }
    }
    const p = (mine ? 0.015 : 0.02) + (debt ? 0.04 : 0) + (club.prestige >= 70 ? 0.01 : 0);
    if (!rng.chance(p)) continue;
    const b = B || ensure(world, club);
    const r = new RNG(hashString(`takeover:${world.seed}:${club.id}:${world.season}`));
    const old = b.owner.name;
    const wealth = Math.round((8_000_000 + club.prestige * 300_000) / (divIdx(club) + 1) * econ(world) * r.float(0.8, 2.2));
    const investment = Math.round(Math.min(wealth * 0.2, FUNDS_CAP[divIdx(club)] * 2 * econ(world)) / 10_000) * 10_000;
    b.owner = { name: memberName(r, r.chance(0.6) ? club.country : r.pick(['USA', 'Japan', 'Brazil', 'Germany', 'England', 'Spain'])), since: world.season, wealth: wealth - investment, restricted: false, ambition: r.pick(['ambitious', 'prestige', 'patient']) };
    b.members.find(m => m.role === 'owner').name = b.owner.name;
    b.members.find(m => m.role === 'owner').style = b.owner.ambition;
    b.members.find(m => m.role === 'chairman').style = r.chance(0.5) ? 'ambitious' : 'prestige';
    for (const m of b.members) m.satisfaction = 55;
    FIN.post(club, 'Owner investment', investment, `New owner ${b.owner.name}: investment on arrival`);
    club.boardTrust = mine ? Math.max(55, club.boardTrust) : 60;   // new owners give the manager a fresh start
    events.push({ kind: 'takeover', club, old, owner: b.owner.name, investment });
    EV.emit(world, 'OwnershipChange', { clubId: club.id, owner: b.owner.name, previous: old, investment }, { quiet: !mine });
  }
  // A member who has lost patience resigns and is replaced (the manager's club only).
  for (const club of world.clubs) {
    if (!isMine(club.id) || !club.boardroom) continue;
    for (const m of club.boardroom.members) {
      if (m.role === 'owner' || m.satisfaction >= 20) continue;
      const r = new RNG(hashString(`resign:${world.seed}:${club.id}:${world.season}:${m.role}`));
      const before = m.name;
      m.name = memberName(r, club.country); m.style = r.pick(ROLE_STYLES[m.role]); m.satisfaction = 50;
      events.push({ kind: 'resignation', club, role: m.title, old: before, name: m.name });
    }
  }
  return events;
}

function view(world, club) {
  const B = ensure(world, club);
  const known = B.revealed === world.season;
  return {
    members: B.members.map(m => ({ role: m.role, title: m.title, name: m.name, style: known ? STYLES[m.style].label : null, satisfaction: Math.round(m.satisfaction) })),
    revealed: known, owner: { name: B.owner.name, since: B.owner.since, restricted: !!B.owner.restricted, wealthBand: B.owner.wealth > 20_000_000 ? 'Very wealthy' : B.owner.wealth > 5_000_000 ? 'Wealthy' : B.owner.wealth > 1_000_000 ? 'Comfortable' : 'Stretched' },
    objectives: progress(world, club).map(o => ({ key: o.key, text: o.text, met: o.met, by: o.by })),
    requests: Object.entries(REQUESTS).map(([k, label]) => ({ kind: k, label, answered: B.requests[k] ? { granted: B.requests[k].granted, why: B.requests[k].why || null } : null })),
    canChallenge: !!(B.lastRefused && B.lastRefused.season === world.season && !B.lastRefused.challenged), challengeChance: Math.round(challengeChance(world, club) * 100),
    mood: Math.round(mood(B)), history: B.history, scoutBonus: !!B.scoutBonus,
  };
}

module.exports = { ROLES, STYLES, REQUESTS, ensure, seasonStart, seasonEnd, progress, request, ownership, view, challengeChance };
