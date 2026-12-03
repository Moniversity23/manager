// src/engine/academyEngine.js — the foreign academy network.
//
// Every club can run up to three academies abroad. An academy has a country and a city, a level
// (1–5), a development budget, a reputation and its prospects: boys found in that country who can
// be evaluated, monitored, signed on a youth contract or let go.
//
// Money: establishing, upgrading, closing and signing are posted once, when they happen; the
// running costs are posted once a week in the club's finance period (postUpkeep), guarded by the
// week they were last paid, so nothing is ever charged twice.
// Randomness: each academy draws from its own generator, seeded by the world seed, the season, the
// week and the academy, so academies never change the rest of the world (results, the market) and
// a week replays the same way.
// Prospects are complete player records (permanent id, name, nationality, look, attributes,
// potential, personality) kept with the academy until they sign. Signing registers the player in
// the world like any other, with his academy origin; he then develops, plays, signs contracts and
// can be loaned or sold like everyone else.
// Nationality never decides ability: a country changes the costs, how many boys there are, how
// well the scouts know them and the style of football they grew up with (two attributes, the same
// size of boost everywhere) — never the range of ability or potential.

const { RNG, clamp, hashString, POS_ALL, ATTR_KEYS, wageFor } = require('../utils');
const { Player, applyYouthCaps, preferredFoot } = require('../models');
const { post } = require('./financeEngine');
const { staffRating } = require('./staffEngine');
const { applyRegionalBoosts, getRegion, REGIONS } = require('./youthEngine');
const { mergeForRenderer } = require('../studio/appearanceService');
const EV = require('./events');

const MAX_ACADEMIES = 3;
const MAX_MONITORED = 3;
const MAX_YOUTH = 18;                 // youth squad size after signing (the club's own academy included)
const PROSPECT_WEEKS = 10;            // how long an unmonitored prospect waits for an answer
const MONITOR_WEEKS = 30;             // how long a monitored one stays at the academy
const HISTORY_KEEP = 15;

// city · ISO code (flags) · cost index (land, wages, staff; 1 = baseline) · depth (how many boys play
// organised football: more prospects, not better ones) · scouting (how well the country is covered:
// how much the first report knows) · the football the staff find there.
const COUNTRIES = {
  England: { city: 'Manchester', iso: 'GB-ENG', cost: 1.5, depth: 1.1, scouting: 8, culture: 'A huge grassroots game; boys used to a fast, physical league.' },
  Spain: { city: 'Valencia', iso: 'ES', cost: 1.2, depth: 1.1, scouting: 6, culture: 'Rondos from the age of six: comfort on the ball and positional sense.' },
  Germany: { city: 'Dortmund', iso: 'DE', cost: 1.35, depth: 1.05, scouting: 8, culture: 'A national coaching structure: organised, tactically schooled teenagers.' },
  France: { city: 'Lyon', iso: 'FR', cost: 1.3, depth: 1.15, scouting: 6, culture: 'Dense suburban football and a state academy network: athletic, technical players.' },
  Italy: { city: 'Bergamo', iso: 'IT', cost: 1.25, depth: 1.0, scouting: 5, culture: 'Tactical education first: defending and reading the game.' },
  Portugal: { city: 'Lisbon', iso: 'PT', cost: 1.05, depth: 1.0, scouting: 5, culture: 'Futsal-bred dribblers and a proud development tradition.' },
  Netherlands: { city: 'Amsterdam', iso: 'NL', cost: 1.3, depth: 1.0, scouting: 7, culture: 'Total-football schooling: technique, positioning and versatility.' },
  Norway: { city: 'Bergen', iso: 'NO', cost: 1.4, depth: 0.85, scouting: 4, culture: 'Indoor halls and long winters: hard-working, physically strong players.' },
  Denmark: { city: 'Copenhagen', iso: 'DK', cost: 1.3, depth: 0.85, scouting: 5, culture: 'Small, well-run clubs known for trusting young players.' },
  Sweden: { city: 'Gothenburg', iso: 'SE', cost: 1.3, depth: 0.9, scouting: 4, culture: 'Organised youth leagues and a strong team ethic.' },
  Brazil: { city: 'São Paulo', iso: 'BR', cost: 0.8, depth: 1.25, scouting: -2, culture: 'Beach, street and futsal: flair and invention everywhere you look.' },
  Argentina: { city: 'Rosario', iso: 'AR', cost: 0.75, depth: 1.15, scouting: -1, culture: 'The potrero: competitive, inventive and fierce.' },
  Uruguay: { city: 'Montevideo', iso: 'UY', cost: 0.75, depth: 0.95, scouting: 0, culture: 'A small nation that lives for football: grit and game intelligence.' },
  Colombia: { city: 'Medellín', iso: 'CO', cost: 0.7, depth: 1.05, scouting: -3, culture: 'Quick feet and pace, from city pitches to the coast.' },
  Mexico: { city: 'Guadalajara', iso: 'MX', cost: 0.85, depth: 1.0, scouting: 0, culture: 'Strong club academies and technically neat players.' },
  USA: { city: 'Dallas', iso: 'US', cost: 1.4, depth: 0.95, scouting: 4, culture: 'Club and college pathways: athletic, well-coached teenagers.' },
  Nigeria: { city: 'Lagos', iso: 'NG', cost: 0.65, depth: 1.15, scouting: -6, culture: 'Huge numbers playing on every patch of ground: pace, power and hunger.' },
  Ghana: { city: 'Accra', iso: 'GH', cost: 0.6, depth: 1.1, scouting: -5, culture: 'Street football and colts leagues: energy, pace and resilience.' },
  Senegal: { city: 'Dakar', iso: 'SN', cost: 0.6, depth: 1.05, scouting: -5, culture: 'Neighbourhood navétanes tournaments: strong, quick and determined.' },
  'Ivory Coast': { city: 'Abidjan', iso: 'CI', cost: 0.65, depth: 1.05, scouting: -5, culture: 'Well-known private academies; technical, athletic players.' },
  Cameroon: { city: 'Yaoundé', iso: 'CM', cost: 0.6, depth: 1.0, scouting: -6, culture: 'Power and spirit, with talent spread across the whole country.' },
  Morocco: { city: 'Casablanca', iso: 'MA', cost: 0.75, depth: 1.0, scouting: -2, culture: 'A modern national academy and street technique.' },
  Japan: { city: 'Osaka', iso: 'JP', cost: 1.35, depth: 0.95, scouting: 6, culture: 'School football and club academies: disciplined, technically precise.' },
  'South Korea': { city: 'Seoul', iso: 'KR', cost: 1.2, depth: 0.95, scouting: 5, culture: 'High-school competitions: tireless work rate and discipline.' },
  Australia: { city: 'Melbourne', iso: 'AU', cost: 1.25, depth: 0.85, scouting: 3, culture: 'A sporting culture that produces athletic, competitive players.' },
};

// Level 1–5: weekly running cost (baseline country), chance of a new prospect each week, how much
// better the boys are on arrival (ability), what the coaching adds to their ceiling, the chance a
// boy is exceptional, how much the first report knows, and how many prospects the academy can hold.
const LEVELS = [null,
  { name: 'Basic', upkeep: 2_500, intake: 0.28, quality: 0, potBonus: 1, exceptional: 0.015, scouting: 55, max: 6, desc: 'Basic recruitment facilities', adds: ['Two grass pitches', 'Dormitory for twelve boys', 'Part-time coaches'] },
  { name: 'Developing', upkeep: 4_500, intake: 0.34, quality: 2, potBonus: 2, exceptional: 0.022, scouting: 63, max: 7, desc: 'Improved youth recruitment and coaching', adds: ['Floodlit artificial pitch', 'Full-time coaching staff', 'Regional scouting'] },
  { name: 'Established', upkeep: 8_000, intake: 0.41, quality: 4, potBonus: 3, exceptional: 0.03, scouting: 72, max: 8, desc: 'Better training facilities and scouting coverage', adds: ['Gym and video room', 'Boarding-school partnership', 'Nationwide scouting'] },
  { name: 'Elite', upkeep: 13_000, intake: 0.48, quality: 6, potBonus: 4, exceptional: 0.04, scouting: 82, max: 9, desc: 'Better development and more exceptional prospects', adds: ['Sports-science lab', 'Individual development plans', 'Specialist position coaches'] },
  { name: 'World class', upkeep: 20_000, intake: 0.56, quality: 8, potBonus: 5, exceptional: 0.052, scouting: 92, max: 10, desc: 'Premium international development and advanced recruitment', adds: ['Indoor dome and hybrid pitches', 'Medical and nutrition centre', 'International tournament programme'] },
];
const ESTABLISH_COST = 180_000;
const UPGRADE_COST = [0, 0, 220_000, 450_000, 900_000, 1_800_000];   // to reach level n
const BUILD_WEEKS = [0, 0, 3, 5, 7, 9];
const SALVAGE = 0.2;                                                  // closing sells the site for a fifth of what was put in
// Development budget: what the coaching and recruitment staff can spend on top of the running costs.
const BUDGETS = {
  low: { label: 'Tight', cost: 0.7, intake: 0.85, growth: 0.75, knows: -5 },
  normal: { label: 'Standard', cost: 1, intake: 1, growth: 1, knows: 0 },
  high: { label: 'Generous', cost: 1.4, intake: 1.12, growth: 1.3, knows: 5 },
};
const SPLIT = [['Facilities', 0.4], ['Coaching', 0.35], ['Recruitment', 0.25]];
// The week's running costs in whole dollars per line, adding up to exactly the total.
function splitOf(w) { const f = Math.round(w * SPLIT[0][1]), c = Math.round(w * SPLIT[1][1]); return [[SPLIT[0][0], f], [SPLIT[1][0], c], [SPLIT[2][0], w - f - c]]; }

const econ = world => world.econ || 1;
const round1k = v => Math.round(v / 1000) * 1000;
const countryOf = name => COUNTRIES[name] || null;
const list = club => (club.academies || (club.academies = []));
const blankSeason = () => ({ intake: 0, potSum: 0, signed: 0, promoted: 0, sold: 0, revenue: 0, spent: 0, debuts: 0 });

function establishCost(world, country) { const c = countryOf(country); return c ? round1k(ESTABLISH_COST * c.cost * econ(world)) : null; }
function upgradeCost(world, a) { const c = countryOf(a.country); return a.level >= 5 || !c ? null : round1k(UPGRADE_COST[a.level + 1] * c.cost * econ(world)); }
function upkeepWeek(world, a) {
  const c = countryOf(a.country), b = BUDGETS[a.budget] || BUDGETS.normal;
  return c ? Math.round(LEVELS[a.level].upkeep * c.cost * b.cost * econ(world) / 10) * 10 : 0;
}
// What the academy is known for: its level and what it has produced (graduates who reached the
// first team, debuts, sales).
function reputation(a) {
  const t = a.totals || {};
  return clamp(Math.round(6 + a.level * 13 + Math.min(30, (t.promoted || 0) * 4 + (t.debuts || 0) * 2 + (t.sold || 0) * 2)), 1, 100);
}
function knowledge(world, club, a, weeksWatched = 0) {
  const c = countryOf(a.country), b = BUDGETS[a.budget] || BUDGETS.normal;
  return clamp(Math.round(LEVELS[a.level].scouting + (c ? c.scouting : 0) + b.knows + (staffRating(club, 'scout') - 10) * 0.6 + weeksWatched * 4), 30, 100);
}
function intakeChance(world, a) {
  const c = countryOf(a.country), b = BUDGETS[a.budget] || BUDGETS.normal;
  return clamp(LEVELS[a.level].intake * (c ? c.depth : 1) * b.intake * (1 + reputation(a) / 400), 0, 0.85);
}
function youthWage(p) { return Math.max(150, Math.round(wageFor(p.currentAbility) * 0.3 / 10) * 10); }
function rngFor(world, a, tag) { return new RNG(hashString(`acad:${world.seed}:${world.season}:${world.currentWeek}:${a.id}:${tag}`)); }

// A range [lo, hi] of the given width that holds v, placed by a fixed per-player offset (the same
// rule as the scouting fog: it never jitters between screens).
function rangeAround(v, width, id, tag) {
  if (width <= 0) return [v, v];
  const below = Math.floor(width * ((hashString(`${tag}:${id}`) % 1000) / 1000));
  return [Math.max(1, v - below), Math.min(99, v - below + width)];
}

// ── prospects ─────────────────────────────────────────────────────────
function makeProspect(world, club, a, rng) {
  const L = LEVELS[a.level];
  const ctx = { rng, nextPlayerId: () => world.ids.pid++, season: world.season };
  const age = rng.pick([15, 15, 16, 16, 16, 17]);
  const p = new Player(ctx, { age, nation: a.country, clubId: null, position: rng.pick(POS_ALL), ability: [22 + L.quality, 40 + L.quality] });
  applyRegionalBoosts(rng, p, a.country);
  p.refreshAbility();
  let exceptional = false;
  p.hiddenPotential = clamp(p.hiddenPotential + Math.round(L.potBonus + (staffRating(club, 'youth') - 10) * 0.3) + rng.int(-3, 3), 1, 90);
  if (rng.chance(L.exceptional)) { p.hiddenPotential = clamp(p.hiddenPotential + rng.int(7, 15), 62, 93); exceptional = true; }
  applyYouthCaps(p);
  p.hiddenPotential = Math.max(p.hiddenPotential, p.currentAbility + 3);
  p.weeklyWage = youthWage(p);
  p.contractYears = 3;
  p.lastFee = 0;
  p.history.clubs = [];
  p.origin = { kind: 'academy', clubId: club.id, academyId: a.id, country: a.country, city: a.city, season: world.season };
  return { data: p.toData(), arrived: [world.season, world.currentWeek + 1], weeksLeft: PROSPECT_WEEKS, watched: 0, monitored: false, exceptional };
}

// The prospect as the manager sees him: ranges where his staff are not sure.
function prospectView(world, club, a, pr) {
  const d = pr.data, k = knowledge(world, club, a, pr.watched);
  const ovrW = Math.round((100 - k) / 100 * 14), potW = Math.round((100 - k) / 100 * 28);
  const [ovrLo, ovrHi] = rangeAround(Math.round(d.currentAbility), ovrW, d.id, 'acad-o');
  const [potLo, potHi] = rangeAround(Math.round(d.hiddenPotential), potW, d.id, 'acad-p');
  const est = Math.round((potLo + potHi) / 2);
  const p = Player.fromData(d);
  const step = k >= 85 ? 1 : k >= 65 ? 3 : 5;
  const attrs = Object.fromEntries(ATTR_KEYS.map(x => [x, Math.round(d.attributes[x] / step) * step]));
  const look = mergeForRenderer(p);
  return {
    id: d.id, name: d.name, age: d.age, nation: d.nation, position: d.position, personality: d.personality,
    look, heightCm: look.heightCm, foot: preferredFoot(d), region: d.region, style: REGIONS[getRegion(d.nation)]?.label || null,
    known: k, ovr: Math.round((ovrLo + ovrHi) / 2), ovrLo, ovrHi, potLo, potHi, attrs, fog: k < 100,
    hint: k < 45 ? 'Too early to tell' : est >= 80 ? 'Outstanding prospect' : est >= 70 ? 'Strong prospect' : est >= 60 ? 'Promising' : 'Squad player at best',
    standout: k >= 70 && pr.exceptional,
    arrived: pr.arrived, weeksLeft: pr.weeksLeft, monitored: !!pr.monitored, watched: pr.watched || 0,
    signFee: signFee(world, a, est), wage: youthWage(p), academyId: a.id,
  };
}
function signFee(world, a, potEstimate) {
  const c = countryOf(a.country);
  return round1k((3_000 + potEstimate * potEstimate * 3) * (c ? c.cost : 1) * econ(world));
}

// ── the manager's decisions ────────────────────────────────────────────
function find(club, id) { return list(club).find(a => a.id === id) || null; }

function options(world, club) {
  const own = new Set(list(club).map(a => a.country));
  return Object.entries(COUNTRIES).filter(([name]) => name !== club.country).map(([name, c]) => ({
    country: name, iso: c.iso, city: c.city, culture: c.culture, cost: establishCost(world, name), upkeep: Math.round(LEVELS[1].upkeep * c.cost * econ(world) / 10) * 10,
    style: REGIONS[getRegion(name)]?.label || null, depth: c.depth, open: own.has(name),
  })).sort((x, y) => x.country.localeCompare(y.country));
}

function establish(world, club, country) {
  const c = countryOf(country);
  if (!c) return { ok: false, error: 'Choose a country' };
  if (country === club.country) return { ok: false, error: 'A foreign academy must be abroad' };
  if (list(club).length >= MAX_ACADEMIES) return { ok: false, error: `A club can run at most ${MAX_ACADEMIES} foreign academies` };
  if (list(club).some(a => a.country === country)) return { ok: false, error: `You already have an academy in ${country}` };
  const cost = establishCost(world, country);
  if (club.finance.balance < cost) return { ok: false, error: `Establishing it costs $${Math.round(cost / 1000)}K` };
  if (club.finance.administration) return { ok: false, error: 'The club is in administration' };
  post(club, 'Foreign academies', -cost, `Academy established in ${c.city}, ${country}`);
  const a = { id: `A${club.id}-${hashString(`${country}:${world.season}:${world.currentWeek}`).toString(36)}`, country, city: c.city, level: 1, budget: 'normal',
    founded: [world.season, world.currentWeek], building: null, prospects: [], season: blankSeason(), history: [], totals: { spent: cost, revenue: 0, signed: 0, promoted: 0, sold: 0, debuts: 0, intake: 0 }, paid: null };
  a.season.spent += cost;
  list(club).push(a);
  EV.emit(world, 'AcademyEstablished', { clubId: club.id, academyId: a.id, country, cost });
  return { ok: true, academy: a.id, country, city: c.city, cost };
}

function upgrade(world, club, id) {
  const a = find(club, id); if (!a) return { ok: false, error: 'No such academy' };
  if (a.building) return { ok: false, error: `Already building level ${a.building.to} (${a.building.weeksLeft} wk left)` };
  const cost = upgradeCost(world, a); if (cost == null) return { ok: false, error: 'Already at the top level' };
  if (club.finance.balance < cost) return { ok: false, error: `The upgrade costs $${Math.round(cost / 1000)}K` };
  post(club, 'Foreign academies', -cost, `${a.country} academy: building level ${a.level + 1}`);
  a.building = { to: a.level + 1, weeksLeft: BUILD_WEEKS[a.level + 1] };
  a.season.spent += cost; a.totals.spent += cost;
  return { ok: true, academy: a.id, to: a.level + 1, weeks: a.building.weeksLeft, cost };
}

function setBudget(world, club, id, budget) {
  const a = find(club, id); if (!a) return { ok: false, error: 'No such academy' };
  if (!BUDGETS[budget]) return { ok: false, error: 'Unknown budget' };
  a.budget = budget;
  return { ok: true, academy: a.id, budget, upkeep: upkeepWeek(world, a) };
}

function close(world, club, id) {
  const a = find(club, id); if (!a) return { ok: false, error: 'No such academy' };
  const back = round1k((a.totals.spent || 0) * SALVAGE);
  if (back > 0) post(club, 'Foreign academies', back, `${a.country} academy closed: site and equipment sold`);
  club.academies = list(club).filter(x => x !== a);
  (club.academyArchive || (club.academyArchive = [])).push({ id: a.id, country: a.country, city: a.city, founded: a.founded, closed: [world.season, world.currentWeek], level: a.level, totals: a.totals });
  EV.emit(world, 'AcademyClosed', { clubId: club.id, academyId: a.id, country: a.country });
  return { ok: true, country: a.country, recovered: back, prospectsLeft: a.prospects.length };
}

function monitor(world, club, id, playerId) {
  const a = find(club, id); if (!a) return { ok: false, error: 'No such academy' };
  const pr = a.prospects.find(x => x.data.id === playerId); if (!pr) return { ok: false, error: 'He is no longer at the academy' };
  if (!pr.monitored && a.prospects.filter(x => x.monitored).length >= MAX_MONITORED) return { ok: false, error: `Each academy can monitor ${MAX_MONITORED} boys at a time` };
  pr.monitored = !pr.monitored;
  pr.weeksLeft = pr.monitored ? MONITOR_WEEKS : Math.min(pr.weeksLeft, PROSPECT_WEEKS);
  return { ok: true, monitored: pr.monitored, name: pr.data.name };
}

function reject(world, club, id, playerId) {
  const a = find(club, id); if (!a) return { ok: false, error: 'No such academy' };
  const pr = a.prospects.find(x => x.data.id === playerId); if (!pr) return { ok: false, error: 'He is no longer at the academy' };
  a.prospects = a.prospects.filter(x => x !== pr);
  return { ok: true, name: pr.data.name };
}

function sign(world, club, id, playerId) {
  const a = find(club, id); if (!a) return { ok: false, error: 'No such academy' };
  const pr = a.prospects.find(x => x.data.id === playerId); if (!pr) return { ok: false, error: 'He is no longer at the academy' };
  if (world.players.has(pr.data.id)) return { ok: false, error: 'He has already signed' };
  if (club.youth.filter(p => !p.retired).length >= MAX_YOUTH) return { ok: false, error: `The youth squad is full (${MAX_YOUTH}): promote or release someone first` };
  const view = prospectView(world, club, a, pr);
  if (club.finance.balance < view.signFee) return { ok: false, error: `Signing him costs $${Math.round(view.signFee / 1000)}K` };
  const p = Player.fromData(pr.data);
  p.clubId = club.id;
  p.homegrownClubId = club.id;                 // trained by the club's own academy network
  p.contractYears = 3;
  p.weeklyWage = youthWage(p);
  p.history.clubs = [{ clubId: club.id, season: world.season }];
  if (view.signFee > 0) post(club, 'Foreign academies', -view.signFee, `Youth contract: ${p.name} (${a.country} academy)`);
  world.registerPlayer(p);
  club.youth.push(p);
  a.prospects = a.prospects.filter(x => x !== pr);
  a.season.signed++; a.totals.signed++; a.season.spent += view.signFee; a.totals.spent += view.signFee;
  EV.emit(world, 'AcademyPlayerSigned', { clubId: club.id, academyId: a.id, playerId: p.id, country: a.country, fee: view.signFee });
  return { ok: true, player: p.name, id: p.id, fee: view.signFee, wage: p.weeklyWage };
}

// ── the calendar ─────────────────────────────────────────────────────
// Once a week, for every club with academies: building work goes on, the running costs are paid,
// and (manager's club) prospects grow, are watched, leave when nobody answers, and new boys arrive.
function weekly(world) {
  const found = [];
  for (const club of world.clubs) {
    if (!club.academies || !club.academies.length) continue;
    const mine = club.id === world.manager.clubId;
    for (const a of club.academies) {
      if (a.building && --a.building.weeksLeft <= 0) {
        a.level = a.building.to; a.building = null;
        EV.emit(world, 'AcademyUpgraded', { clubId: club.id, academyId: a.id, country: a.country, level: a.level });
        if (mine) world.notify('youth', `🏗 ${a.country} academy: level ${a.level} (${LEVELS[a.level].name}) is open — ${LEVELS[a.level].desc.toLowerCase()}.`);
      }
      if (!mine) continue;
      const b = BUDGETS[a.budget] || BUDGETS.normal;
      for (const pr of a.prospects) {
        const d = pr.data;
        pr.weeksLeft--;
        if (pr.monitored) pr.watched = Math.min(12, (pr.watched || 0) + 1);
        // A little growth while he trains there: more with better coaching and a bigger budget.
        const room = d.hiddenPotential - d.currentAbility;
        if (room > 0) {
          const rng = rngFor(world, a, `g${d.id}`);
          const gain = room * 0.004 * (1 + a.level * 0.15) * b.growth;
          for (const k of ATTR_KEYS) if (rng.chance(0.5)) d.attributes[k] = Math.min(95, d.attributes[k] + gain * 2 * rng.next());
          d.currentAbility = Math.round(ATTR_KEYS.reduce((s, k) => s + d.attributes[k], 0) / ATTR_KEYS.length);
        }
      }
      const gone = a.prospects.filter(pr => pr.weeksLeft <= 0);
      if (gone.length) {
        a.prospects = a.prospects.filter(pr => pr.weeksLeft > 0);
        world.notify('youth', `🌍 ${a.country} academy: ${gone.map(pr => pr.data.name).join(', ')} ${gone.length > 1 ? 'have' : 'has'} signed for local clubs after waiting for an answer.`);
      }
      const rng = rngFor(world, a, 'intake');
      if (!rng.chance(intakeChance(world, a))) continue;
      const max = LEVELS[a.level].max;
      if (a.prospects.length >= max) {
        const out = a.prospects.filter(pr => !pr.monitored).sort((x, y) => x.data.hiddenPotential - y.data.hiddenPotential)[0];
        if (!out) continue;
        a.prospects = a.prospects.filter(pr => pr !== out);
      }
      const pr = makeProspect(world, club, a, rng);
      a.prospects.push(pr);
      a.season.intake++; a.season.potSum += pr.data.hiddenPotential; a.totals.intake = (a.totals.intake || 0) + 1;
      const v = prospectView(world, club, a, pr);
      found.push({ club, academy: a, prospect: v });
      EV.emit(world, 'AcademyIntakeGenerated', { clubId: club.id, academyId: a.id, playerId: pr.data.id, country: a.country });
      world.notify('youth', `🌍 ${a.country} academy: new prospect ${v.name} (${v.position}, ${v.age})${v.potLo != null ? ` — potential ${v.potLo}–${v.potHi}` : ''}${v.standout ? '. The staff think he is something special.' : '.'}`, { academyId: a.id });
    }
  }
  return found;
}

// The running costs: once per club per week, whatever path the week took.
function postUpkeep(world, club) {
  if (!club.academies || !club.academies.length) return 0;
  const key = `${world.season}:${world.currentWeek + 1}`;
  let total = 0;
  for (const a of club.academies) {
    if (a.paid === key) continue;
    const w = upkeepWeek(world, a);
    if (!w) { a.paid = key; continue; }
    for (const [label, amount] of splitOf(w)) post(club, 'Foreign academies', -amount, `${a.country} academy: ${label.toLowerCase()}`);
    a.paid = key;
    a.season.spent += w; a.totals.spent += w;
    total += w;
  }
  return total;
}

// Season end: the season's record goes into each academy's history, prospects age (at 18 they are
// too old to wait) and the AI clubs run their own networks: their academies send boys straight to
// their youth squads, and rich clubs open or upgrade academies.
function seasonEnd(world, rng) {
  const report = [];
  for (const club of world.clubs) {
    if (!club.academies || !club.academies.length) continue;
    const mine = club.id === world.manager.clubId;
    for (const a of club.academies) {
      const s = a.season;
      a.history.unshift({ season: world.season, level: a.level, intake: s.intake, avgPot: s.intake ? Math.round(s.potSum / s.intake) : null, signed: s.signed, promoted: s.promoted, sold: s.sold, revenue: s.revenue, spent: s.spent, debuts: s.debuts, reputation: reputation(a) });
      a.history.length = Math.min(a.history.length, HISTORY_KEEP);
      a.season = blankSeason();
      for (const pr of a.prospects) pr.data.age++;
      const old = a.prospects.filter(pr => pr.data.age >= 18);
      a.prospects = a.prospects.filter(pr => pr.data.age < 18);
      if (mine && old.length) report.push(`${a.country}: ${old.map(pr => pr.data.name).join(', ')} turned 18 and moved on`);
      if (!mine) aiIntake(world, club, a);
    }
  }
  return { report, opened: aiNetwork(world, rng) };
}

function aiIntake(world, club, a) {
  const rng = rngFor(world, a, 'ai-intake');
  const n = (rng.chance(0.55 + a.level * 0.08) ? 1 : 0) + (rng.chance(0.08 * a.level) ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const pr = makeProspect(world, club, a, rng);
    const p = Player.fromData(pr.data);
    p.clubId = club.id; p.homegrownClubId = club.id;
    p.history.clubs = [{ clubId: club.id, season: world.season }];
    world.registerPlayer(p);
    club.youth.push(p);
    a.totals.signed++; a.totals.intake = (a.totals.intake || 0) + 1;
    EV.emit(world, 'AcademyPlayerSigned', { clubId: club.id, academyId: a.id, playerId: p.id, country: a.country, fee: 0, ai: true });
  }
}

// Rich AI clubs open academies abroad (cheaper countries more often when money is tighter) and
// upgrade the ones they have. Never the manager's clubs.
function aiNetwork(world, rng) {
  const opened = [];
  const mineIds = new Set([world.manager.clubId, world.manager.ownedClubId]);
  for (const club of world.clubs) {
    if (mineIds.has(club.id) || club.division > 2) continue;
    const have = list(club);
    const rich = club.finance.balance;
    for (const a of have) {
      const cost = upgradeCost(world, a);
      if (cost != null && !a.building && rich > cost * 6 && rng.chance(0.2)) upgrade(world, club, a.id);
    }
    // A few a season across the world: the richest clubs, and youth-minded ones more often.
    if (have.length >= 2 || rich < 4_000_000 * econ(world) || !rng.chance(club.identity === 'youth' ? 0.1 : 0.03)) continue;
    const opts = Object.keys(COUNTRIES).filter(n => n !== club.country && !have.some(a => a.country === n));
    const pickFrom = rich > 8_000_000 * econ(world) ? opts : opts.filter(n => COUNTRIES[n].cost <= 1);
    const country = rng.pick(pickFrom.length ? pickFrom : opts);
    if (country && establish(world, club, country).ok) opened.push({ club: club.name, clubId: club.id, country, city: COUNTRIES[country].city });
  }
  return opened;
}

// ── reports for the interface ─────────────────────────────────────────
function view(world, club) {
  const academies = list(club).map(a => {
    const s = a.season, c = countryOf(a.country) || {};
    const up = upkeepWeek(world, a);
    return {
      id: a.id, country: a.country, iso: c.iso || '', city: a.city, culture: c.culture || '', style: REGIONS[getRegion(a.country)]?.label || null,
      level: a.level, levelName: LEVELS[a.level].name, levelDesc: LEVELS[a.level].desc,
      facilities: LEVELS.slice(1, a.level + 1).flatMap(L => L.adds),
      next: a.level < 5 ? { level: a.level + 1, name: LEVELS[a.level + 1].name, desc: LEVELS[a.level + 1].desc, cost: upgradeCost(world, a), weeks: BUILD_WEEKS[a.level + 1], adds: LEVELS[a.level + 1].adds } : null,
      building: a.building, budget: a.budget || 'normal', reputation: reputation(a), founded: a.founded,
      upkeepWeek: up, upkeepSplit: splitOf(up), intakeChance: Math.round(intakeChance(world, a) * 100),
      capacity: LEVELS[a.level].max, knows: knowledge(world, club, a),
      season: { intake: s.intake, avgPot: s.intake ? Math.round(s.potSum / s.intake) : null, signed: s.signed, promoted: s.promoted, sold: s.sold, revenue: s.revenue, spent: s.spent, debuts: s.debuts },
      totals: a.totals, history: a.history,
      prospects: a.prospects.map(pr => prospectView(world, club, a, pr)).sort((x, y) => (y.monitored - x.monitored) || (y.potHi - x.potHi)),
      graduates: [...club.squad, ...club.youth].filter(p => p.origin && p.origin.academyId === a.id && !p.retired).map(p => ({ id: p.id, name: p.name, age: p.age, position: p.position, ovr: Math.round(p.currentAbility), first: club.squad.includes(p) })),
    };
  });
  return {
    max: MAX_ACADEMIES, owned: academies.length, maxMonitored: MAX_MONITORED, maxYouth: MAX_YOUTH,
    upkeepWeek: academies.reduce((s, a) => s + a.upkeepWeek, 0),
    perWeek: Math.round(academies.reduce((s, a) => s + a.intakeChance, 0)) / 100,
    waiting: academies.reduce((s, a) => s + a.prospects.length, 0),
    levels: LEVELS.slice(1).map((L, i) => ({ level: i + 1, name: L.name, desc: L.desc, adds: L.adds, scouting: L.scouting, capacity: L.max })),
    budgets: Object.entries(BUDGETS).map(([k, b]) => ({ key: k, label: b.label, cost: b.cost })),
    options: academies.length < MAX_ACADEMIES ? options(world, club) : [],
    academies, closed: club.academyArchive || [],
  };
}

// ── shared bookkeeping (events) ───────────────────────────────────────
function academyOf(world, p) {
  if (!p || !p.origin || p.origin.kind !== 'academy') return null;
  const club = world.clubById(p.origin.clubId);
  return club ? find(club, p.origin.academyId) : null;
}
EV.on('PlayerSold', (world, e) => {
  const p = world.players.get(e.playerId), a = academyOf(world, p);
  if (!a || e.fromClubId !== p.origin.clubId) return;
  a.season.sold++; a.totals.sold++; a.season.revenue += e.fee || 0; a.totals.revenue += e.fee || 0;
});
EV.on('PlayerPromoted', (world, e) => {
  const p = world.players.get(e.playerId), a = academyOf(world, p);
  if (!a || e.clubId !== p.origin.clubId) return;
  a.season.promoted++; a.totals.promoted++;
});
EV.on('PlayerDebut', (world, e) => {
  const p = world.players.get(e.playerId), a = academyOf(world, p);
  if (!a || e.clubId !== p.origin.clubId) return;
  a.season.debuts++; a.totals.debuts = (a.totals.debuts || 0) + 1;
});

// The highest player id any academy holds (prospects are not in world.players until they sign).
function maxProspectId(world) {
  let m = 0;
  for (const c of world.clubs) for (const a of c.academies || []) for (const pr of a.prospects || []) m = Math.max(m, pr.data.id);
  return m;
}

module.exports = {
  COUNTRIES, LEVELS, BUDGETS, MAX_ACADEMIES, MAX_MONITORED, MAX_YOUTH, ESTABLISH_COST, UPGRADE_COST, BUILD_WEEKS,
  establish, upgrade, setBudget, close, monitor, reject, sign, weekly, postUpkeep, seasonEnd, view, options,
  establishCost, upgradeCost, upkeepWeek, reputation, knowledge, intakeChance, prospectView, maxProspectId, academyOf,
  __makeProspect: makeProspect,   // for tests: the generator behind the weekly intake
};
