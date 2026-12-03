// src/engine/supportersEngine.js — the fans and the rivals.
//
// Every club has a supporter culture (fixed per club: demanding, loyal, lovers of flair, proud of
// their own, working-class terraces or a family club) that weighs what the fans care about. For
// the manager's club the fans' satisfaction is followed week by week from what actually happens:
// results, ambition (the board's target), the style (goals), transfers (stars sold or signed),
// academy players' minutes, ticket prices, loyalty and the results against the rivals. It moves the
// existing fan mood (and with it gates, merchandise and sponsors), and the fans react: protests,
// criticism of the board, celebrations, banners for the manager.
// Rivalries: two local rivals from the start, and new ones that grow out of finals, title races,
// play-offs and transfers. Derbies are louder (and bring a bigger gate); every meeting is recorded.
// No randomness is drawn from the world: choices come from hashes of club ids.

const { clamp, hashString } = require('../utils');
const FIN = require('./financeEngine');
const EV = require('./events');

const CULTURES = {
  demanding: { label: 'Demanding', text: 'Expect to win every week; patience runs out quickly.', w: { results: 1.5, ambition: 1.3, style: 0.8, transfers: 1, youth: 0.6, tickets: 0.8, loyalty: 0.5, rivalry: 1.1 } },
  loyal: { label: 'Loyal', text: 'Stand by the club through thick and thin.', w: { results: 0.8, ambition: 0.7, style: 0.8, transfers: 0.8, youth: 1, tickets: 0.9, loyalty: 1.8, rivalry: 1 } },
  flair: { label: 'Lovers of flair', text: 'Want attacking, exciting football more than anything.', w: { results: 1, ambition: 0.9, style: 1.8, transfers: 1, youth: 0.8, tickets: 0.8, loyalty: 0.7, rivalry: 1 } },
  youth: { label: 'Proud of their own', text: 'Love seeing academy players come through.', w: { results: 0.9, ambition: 0.8, style: 0.9, transfers: 0.9, youth: 1.9, tickets: 0.8, loyalty: 1, rivalry: 1 } },
  working: { label: 'Working-class terraces', text: 'Hate dear tickets, value effort and the derby.', w: { results: 1.1, ambition: 0.8, style: 0.9, transfers: 0.8, youth: 1, tickets: 1.8, loyalty: 1, rivalry: 1.4 } },
  family: { label: 'Family club', text: 'A friendly ground: fair prices and a good day out.', w: { results: 0.9, ambition: 0.7, style: 1, transfers: 0.8, youth: 1.1, tickets: 1.5, loyalty: 1.3, rivalry: 0.8 } },
};
const FACTORS = ['results', 'ambition', 'style', 'transfers', 'youth', 'tickets', 'loyalty', 'rivalry'];
const FACTOR_LABEL = { results: 'Results', ambition: 'Ambition', style: 'Style of play', transfers: 'Transfers', youth: 'Youth', tickets: 'Ticket prices', loyalty: 'Loyalty', rivalry: 'Against the rivals' };
const MAX_RIVALS = 4;
const DERBY_GATE = 0.15;

function cultureOf(club) {
  const keys = Object.keys(CULTURES);
  if (club.identity === 'youth') return 'youth';
  if (club.identity === 'attacking') return 'flair';
  const h = hashString(`fans:${club.id}:${club.name}`);
  return club.prestige >= 65 && h % 3 === 0 ? 'demanding' : keys[h % keys.length];
}

function ensure(world, club) {
  if (club.supporters) return club.supporters;
  club.supporters = { culture: cultureOf(club), f: Object.fromEntries(FACTORS.map(k => [k, 55])), satisfaction: 55, approval: 55, events: [], derbies: [] };
  return club.supporters;
}

// Two local rivals from the start: clubs of the same country, preferring the same and the nearest
// divisions, picked by a hash of the pair (the same rivals every time for the same world).
function ensureRivals(world, club) {
  if (club.rivals) return club.rivals;
  const pool = world.clubs.filter(c => c.id !== club.id && c.country === club.country)
    .map(c => ({ c, k: Math.abs(c.division - club.division) * 1e10 + (hashString(`rival:${Math.min(c.id, club.id)}:${Math.max(c.id, club.id)}`) % 1e9) }))
    .sort((a, b) => a.k - b.k).slice(0, 2);
  club.rivals = pool.map(({ c }, i) => ({ clubId: c.id, kind: 'local', intensity: 70 - i * 10, w: 0, d: 0, l: 0, since: world.season, note: 'Local rivals' }));
  club.rivalCand = {};
  return club.rivals;
}
const rivalOf = (club, id) => (club.rivals || []).find(r => r.clubId === id) || null;
// A rival voted out of the league system (re-election) is replaced by the next local club, so a club
// always has its two local rivals.
function topUpLocals(world, club) {
  if (!club.rivals) return;
  club.rivals = club.rivals.filter(r => world.clubById(r.clubId));
  const need = 2 - club.rivals.filter(r => r.kind === 'local').length;
  if (need <= 0) return;
  const have = new Set(club.rivals.map(r => r.clubId));
  const pool = world.clubs.filter(c => c.id !== club.id && c.country === club.country && !have.has(c.id))
    .map(c => ({ c, k: Math.abs(c.division - club.division) * 1e10 + (hashString(`rival:${Math.min(c.id, club.id)}:${Math.max(c.id, club.id)}`) % 1e9) }))
    .sort((a, b) => a.k - b.k).slice(0, need);
  for (const { c } of pool) club.rivals.push({ clubId: c.id, kind: 'local', intensity: 55, w: 0, d: 0, l: 0, since: world.season, note: 'Local rivals' });
}

function addCandidate(world, club, otherId, points, kind, note) {
  if (otherId == null || otherId === club.id || !world.clubById(otherId)) return null;
  const rv = rivalOf(club, otherId);
  if (rv) { rv.intensity = clamp(rv.intensity + Math.round(points / 3), 0, 100); return rv; }
  const cand = club.rivalCand || (club.rivalCand = {});
  const x = cand[otherId] || (cand[otherId] = { points: 0, kind, note });
  x.points += points; x.kind = kind; x.note = note;
  if (x.points >= 60) {
    delete cand[otherId];
    const rivals = club.rivals;
    if (rivals.length >= MAX_RIVALS) { const weakest = rivals.filter(r => r.kind !== 'local').sort((a, b) => a.intensity - b.intensity)[0]; if (!weakest || weakest.intensity > 55) return null; rivals.splice(rivals.indexOf(weakest), 1); }
    const r = { clubId: otherId, kind, intensity: 55, w: 0, d: 0, l: 0, since: world.season, note };
    rivals.push(r);
    EV.emit(world, 'RivalryChanged', { clubId: club.id, rivalId: otherId, kind, note });
    return r;
  }
  return null;
}

// After each of the manager's matches (from the week's reports).
function afterMatch(world, club, rep) {
  ensure(world, club); ensureRivals(world, club);
  const home = rep.homeId === club.id, opp = home ? rep.awayId : rep.homeId;
  const gf = home ? rep.hg : rep.ag, ga = home ? rep.ag : rep.hg;
  const res = gf > ga ? 'w' : gf < ga ? 'l' : 'd';
  const S = club.supporters;
  const rv = rivalOf(club, opp);
  const out = [];
  if (rv) {
    rv[res]++;
    rv.intensity = clamp(rv.intensity + (Math.abs(gf - ga) <= 1 ? 2 : 1) + ((rep.cards || []).filter(c => c.red).length ? 3 : 0), 0, 100);
    S.f.rivalry = clamp(S.f.rivalry + (res === 'w' ? 14 : res === 'l' ? -16 : 2), 0, 100);
    S.derbies.unshift({ season: world.season, week: rep.week, opponent: world.clubById(opp)?.name || '?', score: `${gf}–${ga}`, home, res });
    S.derbies.length = Math.min(S.derbies.length, 20);
    const name = world.clubById(opp)?.name || 'the rivals';
    if (res === 'w') out.push(event(world, club, 'celebration', `🎉 Derby day belongs to us: ${gf}–${ga} against ${name}. The fans will talk about it for weeks.`));
    else if (res === 'l') out.push(event(world, club, 'anger', `😠 Losing ${gf}–${ga} to ${name} has hurt the fans badly.`));
    // A home derby fills the ground: the extra gate beyond a normal match.
    if (home) FIN.post(club, 'Gate receipts', FIN.gateEstimate(club, world) * DERBY_GATE, `Derby day vs ${name}: a sell-out atmosphere`);
  }
  // A manager who keeps beating you (three times) or beats you in a final becomes a rival.
  const oc = world.clubById(opp), mid = oc && oc.aiManager, mname = oc && oc.managerName;
  if (mid != null && res === 'l') {
    const M = S.managers || (S.managers = {});
    M[mid] = (M[mid] || 0) + 1;
    const final = /final/i.test(rep.compName || '') && !/semi|quarter/i.test(rep.compName || '');
    if (M[mid] >= 3 || final) { addCandidate(world, club, opp, final ? 40 : 30, 'manager', `Rivalry with ${mname || 'their manager'}`); if (M[mid] >= 3) M[mid] = 0; }
  }
  // Finals and play-offs make rivals.
  if (/final/i.test(rep.compName || '') && !/semi|quarter/i.test(rep.compName || '')) addCandidate(world, club, opp, 35, 'competition', `${rep.compName} final, ${world.season}`);
  else if (/play-off/i.test(rep.compName || '')) addCandidate(world, club, opp, 20, 'competition', `Play-offs, ${world.season}`);
  else if (rep.comp !== 'league' && rep.comp) addCandidate(world, club, opp, 8, 'competition', 'Repeated cup meetings');
  return out.filter(Boolean);
}

function event(world, club, kind, text) {
  const S = club.supporters;
  const last = S.events.find(e => e.kind === kind);
  if (last && last.season === world.season && world.currentWeek - last.week < 3) return null;
  S.events.unshift({ season: world.season, week: world.currentWeek, kind, text });
  S.events.length = Math.min(S.events.length, 30);
  return { kind, text };
}

// Weekly, after the week's matches: what the fans think now, and how they show it.
function weekly(world, club, reports = []) {
  const S = ensure(world, club); ensureRivals(world, club);
  if (club.rivals.some(r => !world.clubById(r.clubId))) topUpLocals(world, club);
  const out = [];
  for (const rep of reports) if (rep.myKey) out.push(...afterMatch(world, club, rep));
  const lg = world.leagueOf(club.id);
  const rows = lg ? lg.sorted() : [];
  const me = rows.find(r => r.clubId === club.id);
  // Results: the last six league and cup results the club played.
  const recent = (lg ? lg.results.filter(r => r.h === club.id || r.a === club.id).slice(-6) : []);
  const pts = recent.map(r => { const g1 = r.h === club.id ? r.hg : r.ag, g2 = r.h === club.id ? r.ag : r.hg; return g1 > g2 ? 100 : g1 === g2 ? 45 : 0; });
  const blend = (k, v, a = 0.35) => { S.f[k] = clamp(Math.round(S.f[k] + (v - S.f[k]) * a), 0, 100); };
  if (pts.length) blend('results', pts.reduce((t, x) => t + x, 0) / pts.length);
  if (me && club.objective) { const pos = rows.indexOf(me) + 1; blend('ambition', clamp(60 + (club.objective.target - pos) * 6, 5, 100), 0.25); }
  if (me && me.p) { const avg = rows.reduce((t, r) => t + (r.p ? r.gf / r.p : 0), 0) / rows.length || 1.3; blend('style', clamp(50 + (me.gf / me.p - avg) * 45, 5, 100), 0.25); }
  const sq = club.squad.concat(club.youth).filter(p => !p.retired);
  const apps = sq.reduce((t, p) => t + (p.seasonStats.apps || 0), 0) || 1, homeApps = sq.filter(p => p.homegrownClubId === club.id).reduce((t, p) => t + (p.seasonStats.apps || 0), 0);
  blend('youth', clamp(35 + homeApps / apps * 160, 0, 100), 0.2);
  blend('tickets', clamp(Math.round(110 - (club.ticketPrice || 1) * 50), 5, 100), 0.5);
  blend('loyalty', clamp(45 + club.prestige / 4 + Math.min(20, (world.season - (world.manager.joinedSeason || world.season)) * 4), 0, 100), 0.2);
  blend('transfers', 55, 0.08); blend('rivalry', 55, 0.05);
  const w = CULTURES[S.culture].w;
  let tw = 0, ts = 0; for (const k of FACTORS) { tw += w[k]; ts += w[k] * S.f[k]; }
  S.satisfaction = Math.round(ts / tw);
  S.approval = clamp(Math.round(S.approval + ((S.satisfaction * 0.7 + S.f.results * 0.3) - S.approval) * 0.3), 0, 100);
  // The fans' mood behind gates, merchandise and the sponsor moves towards what they think.
  club.fanMood = clamp(Math.round((club.fanMood + (S.satisfaction - club.fanMood) * 0.12) * 10) / 10, 0, 100);
  if (S.satisfaction < 28) { const e = event(world, club, 'protest', `📣 Fans protest outside the ground: ${worst(S)}. The board has noticed.`); if (e) { club.boardTrust = clamp(club.boardTrust - 1.5, 0, 100); out.push(e); } }
  else if (S.approval < 25 && S.satisfaction < 40) { const e = event(world, club, 'criticism', '🗞 Supporters\' groups criticise the board for backing the manager.'); if (e) { club.boardTrust = clamp(club.boardTrust - 1, 0, 100); out.push(e); } }
  else if (S.approval > 82) { const e = event(world, club, 'banner', `🏳️ A banner on the terraces: "In ${world.manager.name} we trust".`); if (e) out.push(e); }
  return out;
}
function worst(S) { const k = FACTORS.slice().sort((a, b) => S.f[a] - S.f[b])[0]; return { results: 'results are not good enough', ambition: 'the club is falling short', style: 'the football is dull', transfers: 'the best players are being sold', youth: 'academy players get no chance', tickets: 'tickets cost too much', loyalty: 'they feel the club has lost its soul', rivalry: 'the rivals keep beating us' }[k]; }

// Transfers the fans notice: a star sold, a big name signed, business with a rival.
function onTransfer(world, club, e) {
  const S = ensure(world, club); ensureRivals(world, club);
  const p = world.players.get(e.playerId); if (!p) return;
  const sq = club.squad.filter(x => !x.retired && x.id !== p.id); const avg = sq.length ? sq.reduce((t, x) => t + x.currentAbility, 0) / sq.length : 50;
  if (e.fromClubId === club.id) {
    if (p.currentAbility >= avg + 5) S.f.transfers = clamp(S.f.transfers - 10, 0, 100);
    const rv = rivalOf(club, e.toClubId);
    if (rv) { rv.intensity = clamp(rv.intensity + 8, 0, 100); S.f.transfers = clamp(S.f.transfers - 12, 0, 100); event(world, club, 'anger', `😠 Selling ${p.name} to ${world.clubById(e.toClubId)?.name} — of all clubs — has angered the fans.`); }
    else if (p.currentAbility >= avg + 8) addCandidate(world, club, e.toClubId, 20, 'transfer', `They took ${p.name}`);
  } else if (e.toClubId === club.id) {
    if (p.currentAbility >= avg + 3) S.f.transfers = clamp(S.f.transfers + 8, 0, 100);
    const rv = rivalOf(club, e.fromClubId);
    if (rv) { rv.intensity = clamp(rv.intensity + 6, 0, 100); event(world, club, 'celebration', `😏 Prising ${p.name} away from ${world.clubById(e.fromClubId)?.name} has delighted the fans.`); }
  }
}

// Season end: title races make rivals; rivalries cool a little; the fans' season is recorded.
function seasonEnd(world, club, finalTable) {
  const S = ensure(world, club); ensureRivals(world, club);
  if (finalTable) {
    const i = finalTable.findIndex(r => r.clubId === club.id);
    if (i >= 0 && i < 3) for (let j = 0; j < 3; j++) if (j !== i && finalTable[j] && Math.abs(finalTable[j].pts - finalTable[i].pts) <= 5) addCandidate(world, club, finalTable[j].clubId, 30, 'historical', `Title race, ${world.season}`);
  }
  for (const r of club.rivals) r.intensity = clamp(r.intensity - 4, r.kind === 'local' ? 40 : 0, 100);
  club.rivals = club.rivals.filter(r => r.kind === 'local' || r.intensity > 25);
  topUpLocals(world, club);
  (S.seasons || (S.seasons = [])).unshift({ season: world.season, satisfaction: S.satisfaction, approval: S.approval });
  S.seasons.length = Math.min(S.seasons.length, 15);
}

function isDerby(club, otherId) { return !!rivalOf(club, otherId); }

function view(world, club) {
  const S = ensure(world, club); ensureRivals(world, club);
  const C = CULTURES[S.culture];
  return {
    culture: S.culture, cultureLabel: C.label, cultureText: C.text, satisfaction: S.satisfaction, approval: S.approval, fanMood: Math.round(club.fanMood),
    factors: FACTORS.map(k => ({ key: k, label: FACTOR_LABEL[k], value: S.f[k], weight: C.w[k] })),
    events: S.events.slice(0, 12), derbies: S.derbies.slice(0, 10), seasons: S.seasons || [],
    rivals: club.rivals.map(r => { const c = world.clubById(r.clubId); return { clubId: r.clubId, name: c ? c.name : ((world.archive && world.archive.clubNames && world.archive.clubNames[r.clubId]) || 'a former club'), division: c ? c.division : null, kind: r.kind, intensity: Math.round(r.intensity), w: r.w, d: r.d, l: r.l, since: r.since, note: r.note }; }).sort((a, b) => b.intensity - a.intensity),
    ticketPrice: club.ticketPrice || 1,
  };
}

module.exports = { CULTURES, FACTORS, cultureOf, ensure, ensureRivals, afterMatch, weekly, onTransfer, seasonEnd, isDerby, view, addCandidate };
