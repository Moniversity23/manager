// src/engine/relationsEngine.js — players as people: traits, relationships and what they ask for.
//
// Traits: two or three per player, fixed (from his id and his personality, so old saves need
// nothing new): ambitious, loyal, professional, determined, hard-working, temperamental, introverted,
// extroverted, competitive, a leader, money-minded, a team player. They colour behaviour; they never
// decide it alone.
// Relationships (the manager's squad): friendships (shared nationality or age, outgoing players),
// rivalries (the same place in the team, competitive or temperamental characters) and mentorships
// (a veteran and a youngster in the same part of the pitch, when the veteran offers and the manager
// agrees). They make the squad's unity, which feeds team chemistry; a friend sold upsets his friends;
// a mentor helps a youngster develop (developmentEngine reads p.mentorId).
// Requests: a star wants more minutes, a youngster asks to go on loan, a player wants a new
// contract, the captain questions the tactics after a bad run, a veteran offers to mentor, a
// professional asks for better facilities, an ambitious player wants a bigger club. The manager
// answers each one; every answer changes something (morale, promises, chemistry, lists, links).
// Deterministic: whether a request comes up is decided by a hash of the player, the season and
// the week, never by the world's random numbers.

const { clamp, hashString } = require('../utils');
const EV = require('./events');

const TRAITS = ['Ambitious', 'Loyal', 'Professional', 'Determined', 'Hard-working', 'Temperamental', 'Introverted', 'Extroverted', 'Competitive', 'Leader', 'Money-minded', 'Team player'];
const FROM_PERSONALITY = { Professional: ['Professional'], Ambitious: ['Ambitious'], Lazy: [], Leader: ['Leader'], Temperamental: ['Temperamental'], Balanced: ['Team player'], Determined: ['Determined'], 'Model Pro': ['Professional', 'Hard-working'] };
const CLASH = { Introverted: 'Extroverted', Extroverted: 'Introverted', Loyal: 'Money-minded', 'Money-minded': 'Loyal', 'Team player': 'Temperamental', Temperamental: 'Team player' };
const ZONE = { GK: 'g', CB: 'd', LB: 'd', RB: 'd', CDM: 'm', CM: 'm', CAM: 'm', LW: 'a', RW: 'a', ST: 'a', CF: 'a' };
const REQUEST_GAP = 6;            // weeks before the same player asks again
const MAX_OPEN = 4;

function traitsOf(p) {
  const out = [...(FROM_PERSONALITY[p.personality] || [])];
  let h = hashString(`traits:${p.id}`);
  for (let i = 0; out.length < (h % 3 === 0 ? 3 : 2) && i < 12; i++) {
    const t = TRAITS[h % TRAITS.length]; h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0;
    if (!out.includes(t) && !out.includes(CLASH[t]) && !(p.personality === 'Lazy' && (t === 'Hard-working' || t === 'Professional'))) out.push(t);
  }
  return out;
}
const has = (p, t) => traitsOf(p).includes(t);

// ── relationships ─────────────────────────────────────────────────────
function pairKey(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
function ensure(club) { return club.relations || (club.relations = { links: {}, requests: [], seq: 0, unity: 55, asked: {} }); }

// Rebuilt from the squad as it is (new players, departures); existing links keep their history.
function refresh(world, club) {
  const R = ensure(club);
  const sq = club.squad.filter(p => !p.retired && !p.loan);
  const ids = new Set(sq.map(p => p.id));
  for (const k of Object.keys(R.links)) { const [a, b] = k.split('-').map(Number); if (!ids.has(a) || !ids.has(b)) delete R.links[k]; }
  for (let i = 0; i < sq.length; i++) for (let j = i + 1; j < sq.length; j++) {
    const a = sq[i], b = sq[j], k = pairKey(a.id, b.id);
    if (R.links[k]) continue;
    const h = hashString(`rel:${k}`) % 100;
    const ta = traitsOf(a), tb = traitsOf(b);
    const outgoing = (ta.includes('Extroverted') ? 1 : 0) + (tb.includes('Extroverted') ? 1 : 0);
    // About one or two close friends each in a squad of 25: shared nationality and age, and outgoing characters, make it likelier.
    const friend = (a.nation === b.nation ? 3 : 0) + (Math.abs(a.age - b.age) <= 3 ? 2 : 0) + outgoing * 2 + (ta.includes('Team player') && tb.includes('Team player') ? 2 : 0) + (a.nation !== b.nation && a.nation !== club.country && b.nation !== club.country ? 3 : 0);
    const rival = ZONE[a.position] === ZONE[b.position] && Math.abs(a.currentAbility - b.currentAbility) <= 6 ? 6 + (ta.includes('Competitive') || tb.includes('Competitive') ? 8 : 0) + (ta.includes('Temperamental') || tb.includes('Temperamental') ? 6 : 0) : 0;
    if (h < friend) R.links[k] = { kind: 'friends', since: world.season, strength: 50 + (h % 30) };
    else if (h >= 100 - rival) R.links[k] = { kind: 'rivals', since: world.season, strength: 40 + (h % 30), note: `competing for a place (${a.position}/${b.position})` };
  }
  // Mentorships stay only while both are at the club.
  for (const p of sq) if (p.mentorId && !ids.has(p.mentorId)) delete p.mentorId;
  R.unity = unity(club);
  return R;
}
function unity(club) {
  const R = ensure(club);
  const sq = club.squad.filter(p => !p.retired && !p.loan);
  if (!sq.length) return 50;
  let f = 0, r = 0, m = 0;
  for (const l of Object.values(R.links)) { if (l.kind === 'friends') f++; else if (l.kind === 'rivals') r++; }
  for (const p of sq) if (p.mentorId) m++;
  const leaders = sq.filter(p => has(p, 'Leader')).length;
  const morale = sq.reduce((t, p) => t + p.morale, 0) / sq.length;
  return clamp(Math.round(35 + f * 1.2 - r * 2.5 + m * 3 + Math.min(4, leaders) * 3 + (morale - 55) * 0.4), 0, 100);
}
function linksOf(club, id) {
  const R = ensure(club), out = [];
  for (const [k, l] of Object.entries(R.links)) { const [a, b] = k.split('-').map(Number); if (a === id || b === id) out.push({ other: a === id ? b : a, ...l }); }
  return out;
}

// ── requests ──────────────────────────────────────────────────────────
const OPTIONS = {
  minutes: [['promise', 'Promise more games'], ['explain', 'Explain his role'], ['refuse', 'Tell him to fight for his place']],
  loan: [['agree', 'Agree: find him a loan'], ['promise', 'Promise him games here'], ['refuse', 'Keep him and say no']],
  contract: [['talks', 'Open contract talks'], ['later', 'Ask him to wait'], ['refuse', 'No new contract']],
  tactics: [['listen', 'Listen and adjust'], ['insist', 'Insist on your plan']],
  mentor: [['accept', 'Agree to the mentorship'], ['decline', 'Not now']],
  facilities: [['promise', 'Promise a better training ground'], ['refuse', 'Explain there is no money']],
  leave: [['persuade', 'Persuade him to stay'], ['list', 'Agree and list him'], ['refuse', 'Refuse: he has a contract']],
  upset: [['explain', 'Explain the sale'], ['ignore', 'Leave it']],
};
const roll = (world, p, tag) => (hashString(`req:${world.seed}:${p.id}:${world.season}:${world.currentWeek}:${tag}`) % 1000) / 1000;
function playShare(p) { const log = p.playLog || []; return log.length >= 4 ? log.reduce((a, b) => a + b, 0) / log.length : null; }

function addRequest(world, club, p, kind, text, extra = {}) {
  const R = ensure(club);
  if (R.requests.some(r => r.playerId === p.id && !r.answered)) return null;
  const now = world.currentWeek + 1;                 // the week being played (the counter moves on when it closes)
  const q = { id: ++R.seq, playerId: p.id, name: p.name, kind, text, options: OPTIONS[kind].map(([key, label]) => ({ key, label })), season: world.season, week: now, expires: now + 3, ...extra };
  R.requests.push(q);
  R.asked[p.id] = [world.season, world.currentWeek];
  return q;
}

// Weekly for the manager's club, after the week's matches.
function weekly(world, club, reports = []) {
  const R = refresh(world, club);
  const out = [];
  // Unanswered requests lapse; the player takes the silence as a no.
  const now = world.currentWeek + 1;
  for (const q of R.requests) if (!q.answered && (q.season !== world.season || now > q.expires)) { q.answered = 'ignored'; const p = world.players.get(q.playerId); if (p) p.morale = clamp(p.morale - 4, 0, 100); }
  R.requests = R.requests.filter(q => !q.answered || (q.season === world.season && world.currentWeek - q.week <= 6));
  // A promise of better facilities is checked when its time is up.
  if (R.facilityPromise && world.currentWeek >= R.facilityPromise.due) {
    const ok = (club.facilities.training || 1) > R.facilityPromise.level;
    for (const id of R.facilityPromise.ids) { const p = world.players.get(id); if (p && p.clubId === club.id) p.morale = clamp(p.morale + (ok ? 8 : -12), 0, 100); }
    out.push({ type: 'squad', text: ok ? '🏟 The squad is pleased: the training ground was improved as you promised.' : '😠 You promised a better training ground and did not deliver. Some players are unhappy.' });
    R.facilityPromise = null;
  }
  if (R.requests.filter(q => !q.answered).length >= MAX_OPEN) return out;
  const sq = club.squad.filter(p => !p.retired && !p.loan && !p.isInjured());
  if (!sq.length) return out;
  const avg = sq.reduce((t, p) => t + p.currentAbility, 0) / sq.length;
  const top5 = sq.slice().sort((a, b) => b.currentAbility - a.currentAbility).slice(0, 5).map(p => p.id);
  const lg = world.leagueOf(club.id);
  const last3 = lg ? lg.results.filter(r => r.h === club.id || r.a === club.id).slice(-3) : [];
  const losing = last3.length === 3 && last3.every(r => (r.h === club.id ? r.hg < r.ag : r.ag < r.hg));
  for (const p of sq) {
    if (R.requests.filter(q => !q.answered).length >= MAX_OPEN) break;
    const asked = R.asked[p.id];
    if (asked && (asked[0] === world.season && world.currentWeek - asked[1] < REQUEST_GAP)) continue;
    const t = traitsOf(p), share = playShare(p), x = roll(world, p, 'any');
    if (top5.includes(p.id) && share != null && share < 0.5 && (t.includes('Ambitious') || t.includes('Competitive')) && x < 0.35) { const q = addRequest(world, club, p, 'minutes', `${p.name} wants to play more: he has started ${Math.round(share * 100)}% of recent games and thinks he deserves better.`); if (q) out.push({ type: 'request', text: `💬 ${q.text}`, playerId: p.id }); continue; }
    if (p.age <= 21 && share != null && share < 0.2 && x < 0.3) { const q = addRequest(world, club, p, 'loan', `${p.name} (${p.age}) asks to go out on loan to get first-team football.`); if (q) out.push({ type: 'request', text: `💬 ${q.text}`, playerId: p.id }); continue; }
    if (p.contractYears <= 1 && p.currentAbility >= avg && x < 0.18 && world.currentWeek >= 6) { const q = addRequest(world, club, p, 'contract', `${p.name} is in the last year of his contract and wants to talk about a new one${t.includes('Money-minded') ? ' — on better money' : ''}.`); if (q) out.push({ type: 'request', text: `💬 ${q.text}`, playerId: p.id }); continue; }
    if (losing && club.captainId === p.id && x < 0.5) { const q = addRequest(world, club, p, 'tactics', `Your captain ${p.name} questions the tactics after three defeats in a row.`); if (q) out.push({ type: 'request', text: `💬 ${q.text}`, playerId: p.id }); continue; }
    if (p.age >= 30 && !sq.some(y => y.mentorId === p.id) && (t.includes('Leader') || t.includes('Professional')) && x < 0.08) {
      const mentee = sq.filter(y => y.age <= 21 && !y.mentorId && ZONE[y.position] === ZONE[p.position]).sort((a, b) => b.hiddenPotential - a.hiddenPotential)[0];
      if (mentee) { const q = addRequest(world, club, p, 'mentor', `${p.name} offers to take ${mentee.name} under his wing.`, { menteeId: mentee.id }); if (q) out.push({ type: 'request', text: `💬 ${q.text}`, playerId: p.id }); continue; }
    }
    if ((club.facilities.training || 1) < 3 && (t.includes('Professional') || t.includes('Ambitious')) && p.currentAbility >= avg + 5 && x < 0.06) { const q = addRequest(world, club, p, 'facilities', `${p.name} says the training ground is holding the squad back.`); if (q) out.push({ type: 'request', text: `💬 ${q.text}`, playerId: p.id }); continue; }
    if (t.includes('Ambitious') && p.currentAbility >= avg + 8 && club.prestige < 55 && !p.wantsOut && x < 0.05) { const q = addRequest(world, club, p, 'leave', `${p.name} believes he is ready for a bigger club and wants to move on.`); if (q) out.push({ type: 'request', text: `💬 ${q.text}`, playerId: p.id }); continue; }
  }
  return out;
}

// A player is sold: his friends notice.
function onSold(world, club, playerId) {
  const R = ensure(club);
  const out = [];
  for (const l of linksOf(club, playerId)) {
    if (l.kind !== 'friends') continue;
    const f = world.players.get(l.other);
    if (!f || f.clubId !== club.id) continue;
    f.morale = clamp(f.morale - (has(f, 'Loyal') ? 8 : 5), 0, 100);
    const sold = world.players.get(playerId);
    const q = addRequest(world, club, f, 'upset', `${f.name} is upset that his friend ${sold ? sold.name : 'a team-mate'} was sold.`, { soldId: playerId });
    if (q) out.push({ type: 'request', text: `💬 ${q.text}`, playerId: f.id });
  }
  for (const k of Object.keys(R.links)) if (k.split('-').map(Number).includes(playerId)) delete R.links[k];
  return out;
}

// The manager's answer. Returns what happened and anything the interface should open next.
function respond(world, club, requestId, key) {
  const R = ensure(club);
  const q = R.requests.find(x => x.id === Number(requestId));
  if (!q) return { ok: false, error: 'That conversation is over' };
  if (q.answered) return { ok: false, error: 'You have already answered' };
  if (!OPTIONS[q.kind].some(([k]) => k === key)) return { ok: false, error: 'Choose one of the answers' };
  const p = world.players.get(q.playerId);
  if (!p || p.clubId !== club.id) { q.answered = 'gone'; return { ok: false, error: 'He is no longer at the club' }; }
  const t = traitsOf(p), mood = d => { p.morale = clamp(p.morale + d, 0, 100); };
  let text = '', open = null;
  const temper = t.includes('Temperamental') ? 1.5 : t.includes('Professional') ? 0.6 : 1;
  switch (`${q.kind}:${key}`) {
    case 'minutes:promise': p.promise = { role: 'first', season: world.season, week: world.currentWeek }; mood(6); text = `${p.name} is happy — but he will hold you to it.`; break;
    case 'minutes:explain': mood(Math.round(-2 * temper)); text = `${p.name} accepts it for now.`; break;
    case 'minutes:refuse': mood(Math.round(-10 * temper)); if (t.includes('Ambitious')) p.unhappyWeeks = (p.unhappyWeeks || 0) + 3; text = `${p.name} is angry. Ambitious players do not wait for ever.`; break;
    case 'loan:agree': mood(5); open = { loanOut: p.id }; text = `${p.name} thanks you. Choose a club for him.`; break;
    case 'loan:promise': p.promise = { role: 'rotation', season: world.season, week: world.currentWeek }; mood(3); text = `${p.name} will stay and expects games.`; break;
    case 'loan:refuse': mood(-8); text = `${p.name} is disappointed.`; break;
    case 'contract:talks': mood(3); open = { renew: p.id }; text = `Talks with ${p.name}'s agent can start.`; break;
    case 'contract:later': mood(-3); text = `${p.name} will wait — for a while.`; break;
    case 'contract:refuse': mood(Math.round(-10 * temper)); p.listedForSale = p.listedForSale || t.includes('Money-minded'); text = `${p.name} will leave when his contract ends${t.includes('Money-minded') ? ', and his agent is already looking' : ''}.`; break;
    case 'tactics:listen': club.chemistry = clamp((club.chemistry || 50) + 3, 0, 100); mood(5); text = `${p.name} appreciates being heard; the squad feels united.`; break;
    case 'tactics:insist': mood(-8); club.chemistry = clamp((club.chemistry || 50) - 2, 0, 100); text = `${p.name} goes quiet. The dressing room notices.`; break;
    case 'mentor:accept': { const m = world.players.get(q.menteeId); if (m && m.clubId === club.id) { m.mentorId = p.id; mood(4); m.morale = clamp(m.morale + 3, 0, 100); const k = pairKey(p.id, m.id); ensure(club).links[k] = { kind: 'mentor', since: world.season, strength: 70 }; text = `${p.name} will mentor ${m.name}: he will develop faster.`; } else text = 'The youngster has moved on.'; break; }
    case 'mentor:decline': mood(-3); text = `${p.name} understands.`; break;
    case 'facilities:promise': R.facilityPromise = { due: Math.min(world.totalWeeks, world.currentWeek + 12), level: club.facilities.training || 1, ids: [p.id] }; mood(4); text = 'The squad will check that you keep your word: upgrade the training ground within twelve weeks.'; break;
    case 'facilities:refuse': mood(-6); text = `${p.name} is unimpressed.`; break;
    case 'leave:persuade': open = { talk: p.id }; text = `Talk to ${p.name} and try to persuade him.`; break;
    case 'leave:list': p.listedForSale = true; mood(5); text = `${p.name} is listed for sale; clubs can now bid.`; break;
    case 'leave:refuse': p.wantsOut = true; mood(Math.round(-10 * temper)); text = `${p.name} hands in a transfer request.`; break;
    case 'upset:explain': mood(t.includes('Loyal') ? 2 : 4); text = `${p.name} accepts your explanation.`; break;
    case 'upset:ignore': mood(-2); text = `${p.name} keeps it to himself.`; break;
    default: return { ok: false, error: 'Choose one of the answers' };
  }
  q.answered = key;
  EV.emit(world, 'PlayerInteraction', { clubId: club.id, playerId: p.id, kind: q.kind, answer: key });
  R.unity = unity(club);
  return { ok: true, text, open, morale: Math.round(p.morale) };
}

function view(world, club) {
  const R = refresh(world, club);
  const name = id => world.players.get(id)?.name || '?';
  const links = Object.entries(R.links).map(([k, l]) => { const [a, b] = k.split('-').map(Number); return { a, b, aName: name(a), bName: name(b), ...l }; });
  return {
    unity: R.unity,
    friendships: links.filter(l => l.kind === 'friends').sort((x, y) => y.strength - x.strength).slice(0, 12),
    rivalries: links.filter(l => l.kind === 'rivals').slice(0, 8),
    mentorships: club.squad.filter(p => p.mentorId && !p.retired).map(p => ({ menteeId: p.id, mentee: p.name, mentorId: p.mentorId, mentor: name(p.mentorId) })),
    requests: R.requests.filter(q => !q.answered).map(q => ({ id: q.id, playerId: q.playerId, name: q.name, kind: q.kind, text: q.text, options: q.options, weeksLeft: q.season === world.season ? Math.max(0, q.expires - world.currentWeek) : 0 })),
    answered: R.requests.filter(q => q.answered && q.answered !== 'gone').slice(-6).reverse().map(q => ({ name: q.name, kind: q.kind, answer: q.answered })),
    traits: Object.fromEntries(club.squad.concat(club.youth).filter(p => !p.retired).map(p => [p.id, traitsOf(p)])),
    facilityPromise: R.facilityPromise ? { due: R.facilityPromise.due } : null,
  };
}

module.exports = { TRAITS, traitsOf, ensure, refresh, unity, linksOf, weekly, onSold, respond, view, OPTIONS };
