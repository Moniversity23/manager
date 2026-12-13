// src/attributes.js — the full football attribute profile (1–100) of every player.
//
// The engine has always stored eight core ratings per player (pace, finishing, passing, dribbling,
// defending, strength, vision, work rate); training, ageing and development move those. The
// detailed profile here (about 80 attributes in five groups) is derived from them, never stored:
//   • each attribute is a weighted blend of the core ratings that make it up;
//   • his body moves the physical and aerial ones (height and build from his permanent look);
//   • age adds experience to the mental ones and takes speed and sharpness from the physical ones;
//   • his position and personality shape the rest;
//   • and a fixed per-player offset (from his id, one per attribute) makes him himself: two players
//     with the same core passing still differ, one a long-ball specialist, the other a short passer.
// So the profile is the same in every match and season, follows his development, and old saves need
// nothing new. Values are whole numbers from 1 to 99.
//
// Used by the match engine (shooting, assists, keepers, penalties, fatigue), the 3D match view (speed,
// acceleration, first touch, shooting, keepers, tiring: see playProfile) and the player profile screen.

const { clamp, hashString, POS_COMPAT } = require('./utils');
const LOOK = require('./look');

// ── groups and their attributes (keys are stable: they seed each player's offsets) ──
const GROUPS = {
  technical: ['ballControl', 'firstTouch', 'dribbling', 'closeControl', 'shortPassing', 'longPassing', 'throughBalls', 'crossing', 'finishing', 'shotPower', 'longShots', 'volleys', 'heading', 'freeKicks', 'penalties', 'curve', 'technique', 'tackling', 'marking', 'interceptions', 'blocking'],
  physical: ['acceleration', 'sprintSpeed', 'agility', 'balance', 'strength', 'jumping', 'stamina', 'naturalFitness', 'recovery', 'paceEndurance', 'coordination', 'reactions', 'flexibility', 'injuryResistance'],
  mental: ['vision', 'decisions', 'anticipation', 'composure', 'concentration', 'positioning', 'offTheBall', 'teamwork', 'leadership', 'workRate', 'aggression', 'bravery', 'determination', 'creativity', 'flair', 'consistency', 'pressureResistance'],
  goalkeeping: ['diving', 'reflexes', 'handling', 'catching', 'aerialReach', 'oneOnOnes', 'gkPositioning', 'gkAnticipation', 'commandOfArea', 'punching', 'distribution', 'throwing', 'kicking', 'communication', 'penaltySaving'],
  personality: ['professionalism', 'ambition', 'loyalty', 'temperament', 'adaptability', 'discipline', 'confidence', 'morale', 'bigMatch'],
};
const LABEL = {
  ballControl: 'Ball control', firstTouch: 'First touch', dribbling: 'Dribbling', closeControl: 'Close control', shortPassing: 'Short passing', longPassing: 'Long passing',
  throughBalls: 'Through balls', crossing: 'Crossing', finishing: 'Finishing', shotPower: 'Shot power', longShots: 'Long shots', volleys: 'Volleys', heading: 'Heading',
  freeKicks: 'Free kicks', penalties: 'Penalties', curve: 'Curve', technique: 'Technique', tackling: 'Tackling', marking: 'Marking', interceptions: 'Interceptions', blocking: 'Blocking',
  acceleration: 'Acceleration', sprintSpeed: 'Sprint speed', agility: 'Agility', balance: 'Balance', strength: 'Strength', jumping: 'Jumping', stamina: 'Stamina',
  naturalFitness: 'Natural fitness', recovery: 'Recovery', paceEndurance: 'Pace endurance', coordination: 'Coordination', reactions: 'Reactions', flexibility: 'Flexibility',
  injuryResistance: 'Injury resistance', vision: 'Vision', decisions: 'Decisions', anticipation: 'Anticipation', composure: 'Composure', concentration: 'Concentration',
  positioning: 'Positioning', offTheBall: 'Off the ball', teamwork: 'Teamwork', leadership: 'Leadership', workRate: 'Work rate', aggression: 'Aggression', bravery: 'Bravery',
  determination: 'Determination', creativity: 'Creativity', flair: 'Flair', consistency: 'Consistency', pressureResistance: 'Pressure resistance', diving: 'Diving',
  reflexes: 'Reflexes', handling: 'Handling', catching: 'Catching', aerialReach: 'Aerial reach', oneOnOnes: 'One-on-ones', gkPositioning: 'Positioning (GK)',
  gkAnticipation: 'Anticipation (GK)', commandOfArea: 'Command of area', punching: 'Punching', distribution: 'Distribution', throwing: 'Throwing', kicking: 'Kicking',
  communication: 'Communication', penaltySaving: 'Penalty saving', professionalism: 'Professionalism', ambition: 'Ambition', loyalty: 'Loyalty', temperament: 'Temperament',
  adaptability: 'Adaptability', discipline: 'Discipline', confidence: 'Confidence', morale: 'Morale', bigMatch: 'Big-match temperament',
};
const KEYS = Object.values(GROUPS).flat();
const INDEX = Object.fromEntries(KEYS.map((k, i) => [k, i]));

// Personality types (src/models.js) → their mark on the personality and mental attributes.
const PERS = {
  Professional: { professionalism: 22, discipline: 18, consistency: 10, determination: 6, temperament: 10, ambition: 2 },
  'Model Pro': { professionalism: 30, discipline: 24, consistency: 14, determination: 12, temperament: 16, leadership: 8, ambition: 10 },
  Ambitious: { ambition: 28, determination: 8, loyalty: -16, bigMatch: 6 },
  Lazy: { professionalism: -26, determination: -20, workRate: -4, discipline: -10, stamina: -3 },
  Leader: { leadership: 28, communication: 14, bigMatch: 10, determination: 8, temperament: 6, loyalty: 8 },
  Temperamental: { temperament: -30, discipline: -22, aggression: 12, consistency: -14, pressureResistance: -8 },
  Balanced: { temperament: 12, consistency: 6, adaptability: 6 },
  Determined: { determination: 26, bravery: 8, ambition: 10, professionalism: 6, bigMatch: 4 },
};
// How far each attribute strays from its blend for one player (± this many points): specialist
// skills vary most, the plain blends least.
const SPREAD = { freeKicks: 14, penalties: 10, flair: 12, curve: 10, longShots: 8, volleys: 9, leadership: 14, loyalty: 18, ambition: 10, adaptability: 14, penaltySaving: 10, throwing: 8, naturalFitness: 10, communication: 10, bigMatch: 12 };
const BASE_SPREAD = 6;

// Fixed offset in [-1, 1] for player seed s and attribute index i (integer hash: no RNG, no state).
function offset(s, i) {
  let h = Math.imul((s ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16;
  return (h / 4294967296) * 2 - 1;
}

const CORE_DEFAULT = { pace: 50, finishing: 50, passing: 50, dribbling: 50, defending: 50, strength: 50, vision: 50, workRate: 50 };
const CORE_KEYS = Object.keys(CORE_DEFAULT);
// What never changes for a player (his look and his offsets' seed), kept by id.
const STATIC = new Map();
function staticOf(p) {
  const key = p.id ?? p;
  let s = STATIC.get(key);
  if (!s || s.look !== p.look) {
    const lk = LOOK.unpack(p.look ?? LOOK.makeLook(p.id, p.nation, p.position));
    s = { look: p.look, h: lk.heightCm - 181, build: (lk.build ?? 7) - 7, seed: hashString(`attrs:${p.id}`) };
    STATIC.set(key, s);
  }
  return s;
}
// Everything the formulas need about one player, worked out once (into `into` when given, so the
// cache can rebuild without allocating).
function contextOf(p, into = {}) {
  const st = staticOf(p), age = p.age || 25, a = p.attributes;
  let c = a; if (!a || CORE_KEYS.some(k => a[k] === undefined)) c = { ...CORE_DEFAULT, ...a };
  into.c = c; into.cOut = null; into.age = age; into.pos = p.position || 'CM'; into.gk = p.position === 'GK';
  into.h = st.h;                                   // height against an average footballer's (cm)
  into.build = st.build;                           // −7 slight … +8 heavy
  into.exp = clamp((age - 21) / 9, -0.4, 1);       // experience: −0.4 at 17, 1 from 30
  into.dec = Math.max(0, age - 29);                // years past the physical peak
  into.pers = PERS[p.personality] || {};
  into.seed = st.seed;
  into.injuryRisk = p.injuryRisk ?? 8; into.morale = p.morale ?? 65;
  into.form = Array.isArray(p.ratings) && p.ratings.length ? p.ratings.reduce((x, y) => x + y, 0) / p.ratings.length : 6.6;
  into.homegrown = p.homegrownClubId != null && p.homegrownClubId === p.clubId;
  return into;
}

const WIDE = new Set(['LB', 'RB', 'LW', 'RW']);
// The blend for each attribute (before his personal offset). x = context, c = core ratings.
const F = {
  // technical
  ballControl: (x, c) => 0.55 * c.dribbling + 0.25 * c.passing + 0.2 * c.vision,
  firstTouch: (x, c) => 0.5 * c.dribbling + 0.3 * c.passing + 0.2 * c.vision + 2 * x.exp,
  dribbling: (x, c) => c.dribbling,
  closeControl: (x, c) => 0.75 * c.dribbling + 0.25 * c.vision - 0.15 * x.h,
  shortPassing: (x, c) => 0.8 * c.passing + 0.2 * c.vision,
  longPassing: (x, c) => 0.6 * c.passing + 0.3 * c.vision + 0.1 * c.strength,
  throughBalls: (x, c) => 0.45 * c.passing + 0.55 * c.vision,
  crossing: (x, c) => 0.6 * c.passing + 0.25 * c.dribbling + 0.15 * c.pace + (WIDE.has(x.pos) ? 6 : 0),
  finishing: (x, c) => c.finishing,
  shotPower: (x, c) => 0.45 * c.finishing + 0.4 * c.strength + 0.15 * c.pace + 0.6 * x.build,
  longShots: (x, c) => 0.55 * c.finishing + 0.25 * c.passing + 0.2 * c.strength,
  volleys: (x, c) => 0.65 * c.finishing + 0.35 * c.dribbling,
  heading: (x, c) => 0.4 * c.finishing + 0.3 * c.defending + 0.3 * c.strength + 0.9 * x.h,
  freeKicks: (x, c) => 0.5 * c.passing + 0.3 * c.finishing + 0.2 * c.vision,
  penalties: (x, c) => 0.7 * c.finishing + 0.3 * c.vision + 3 * x.exp,
  curve: (x, c) => 0.5 * c.passing + 0.3 * c.dribbling + 0.2 * c.finishing,
  technique: (x, c) => 0.4 * c.dribbling + 0.35 * c.passing + 0.25 * c.finishing,
  tackling: (x, c) => 0.8 * c.defending + 0.2 * c.strength,
  marking: (x, c) => 0.75 * c.defending + 0.25 * c.workRate + 2 * x.exp,
  interceptions: (x, c) => 0.6 * c.defending + 0.25 * c.vision + 0.15 * c.workRate,
  blocking: (x, c) => 0.6 * c.defending + 0.25 * c.strength + 0.15 * c.workRate,
  // physical (pace already falls with age in development; acceleration, agility and the rest fall a little more)
  acceleration: (x, c) => 0.85 * c.pace + 0.15 * c.dribbling - 0.35 * x.h - 0.4 * x.build - 1.0 * x.dec,
  sprintSpeed: (x, c) => c.pace + 0.1 * x.h,
  agility: (x, c) => 0.55 * c.pace + 0.45 * c.dribbling - 0.45 * x.h - 0.8 * x.build - 1.1 * x.dec,
  balance: (x, c) => 0.4 * c.dribbling + 0.3 * c.strength + 0.3 * c.pace - 0.3 * x.h + 0.3 * x.build,
  strength: (x, c) => c.strength + 1.0 * x.build + 0.2 * x.h,
  jumping: (x, c) => 0.5 * c.strength + 0.3 * c.pace + 0.2 * c.workRate + 0.25 * x.h - 0.6 * x.dec,
  stamina: (x, c) => 0.75 * c.workRate + 0.25 * c.strength - 1.0 * Math.max(0, x.age - 31) + (x.pers.stamina || 0),
  naturalFitness: (x, c) => 0.5 * c.workRate + 0.3 * c.strength + 0.2 * c.pace - 1.2 * x.dec,
  recovery: (x, c) => 0.6 * c.workRate + 0.4 * c.pace - 1.2 * x.dec,
  paceEndurance: (x, c) => 0.55 * c.pace + 0.45 * c.workRate,
  coordination: (x, c) => 0.5 * c.dribbling + 0.3 * c.passing + 0.2 * c.pace,
  reactions: (x, c) => (x.gk ? 0.35 * c.vision + 0.35 * c.defending + 0.3 * c.workRate : 0.4 * c.vision + 0.3 * c.pace + 0.15 * c.finishing + 0.15 * c.defending) + 3 * x.exp,
  flexibility: (x, c) => 0.5 * c.dribbling + 0.3 * c.pace + 0.2 * c.strength - 1.4 * x.dec,
  injuryResistance: x => 96 - x.injuryRisk * 4.2,
  // mental
  vision: (x, c) => c.vision,
  decisions: (x, c) => 0.5 * c.vision + 0.3 * c.passing + 0.2 * c.workRate + 6 * x.exp,
  anticipation: (x, c) => 0.45 * c.vision + 0.35 * c.defending + 0.2 * c.workRate + 5 * x.exp,
  composure: (x, c) => 0.45 * c.vision + 0.35 * c.finishing + 0.2 * c.dribbling + 6 * x.exp + (x.pers.temperament || 0) * 0.15,
  concentration: (x, c) => 0.4 * c.workRate + 0.35 * c.defending + 0.25 * c.vision + 5 * x.exp + (x.pers.consistency || 0) * 0.3,
  positioning: (x, c) => 0.7 * c.defending + 0.3 * c.vision + 5 * x.exp,
  offTheBall: (x, c) => 0.45 * c.finishing + 0.3 * c.vision + 0.25 * c.pace + 2 * x.exp,
  teamwork: (x, c) => 0.6 * c.workRate + 0.4 * c.passing,
  leadership: (x, c) => 34 + 0.2 * c.vision + 0.1 * c.workRate + 14 * x.exp + (x.gk || x.pos === 'CB' ? 5 : 0),
  workRate: (x, c) => c.workRate,
  aggression: (x, c) => 0.4 * c.strength + 0.4 * c.defending + 0.2 * c.workRate + 0.4 * x.build,
  bravery: (x, c) => 0.5 * c.strength + 0.3 * c.defending + 0.2 * c.workRate,
  determination: (x, c) => 0.6 * c.workRate + 18 + 2 * x.exp,
  creativity: (x, c) => 0.6 * c.vision + 0.4 * c.dribbling,
  flair: (x, c) => 0.6 * c.dribbling + 0.4 * c.vision - 2 * x.exp,
  consistency: (x, c) => 40 + 0.25 * (c.vision + c.workRate) / 2 + 12 * x.exp,
  pressureResistance: (x, c) => 0.4 * c.vision + 0.3 * c.finishing + 0.3 * c.workRate + 7 * x.exp,
  // goalkeeping: a keeper's from the four core ratings this game has always rated keepers on
  // (strength, vision, work rate, defending: src/utils.js POS_ATTRS.GK); an outfield player's are low
  diving: (x, c) => 0.35 * c.defending + 0.25 * c.strength + 0.2 * c.workRate + 0.2 * c.pace,
  reflexes: (x, c) => 0.35 * c.defending + 0.3 * c.vision + 0.2 * c.workRate + 0.15 * c.pace,
  handling: (x, c) => 0.35 * c.defending + 0.35 * c.strength + 0.3 * c.vision + 2 * x.exp,
  catching: (x, c) => 0.35 * c.defending + 0.4 * c.strength + 0.25 * c.workRate,
  aerialReach: (x, c) => 0.45 * c.strength + 0.25 * c.defending + 0.3 * c.workRate + 1.2 * x.h,
  oneOnOnes: (x, c) => 0.35 * c.defending + 0.35 * c.vision + 0.3 * c.workRate,
  gkPositioning: (x, c) => 0.4 * c.vision + 0.35 * c.defending + 0.25 * c.workRate + 4 * x.exp,
  gkAnticipation: (x, c) => 0.45 * c.vision + 0.35 * c.defending + 0.2 * c.workRate + 4 * x.exp,
  commandOfArea: (x, c) => 0.45 * c.strength + 0.3 * c.vision + 0.25 * c.defending + 0.7 * x.h + 3 * x.exp,
  punching: (x, c) => 0.6 * c.strength + 0.4 * c.defending,
  distribution: (x, c) => 0.6 * c.passing + 0.4 * c.vision,
  throwing: (x, c) => 0.5 * c.strength + 0.3 * c.passing + 0.2 * c.vision,
  kicking: (x, c) => 0.5 * c.strength + 0.5 * c.passing,
  communication: (x, c) => 0.6 * c.vision + 0.4 * c.workRate + 8 * x.exp,
  penaltySaving: (x, c) => 0.4 * c.defending + 0.35 * c.vision + 0.25 * c.workRate,
  // personality (50 is neutral; his type moves it)
  professionalism: x => 58 + 4 * x.exp,
  ambition: x => 58 - 4 * x.exp,
  loyalty: x => 52 + 6 * x.exp + (x.homegrown ? 14 : 0),
  temperament: x => 58 + 5 * x.exp,
  adaptability: x => 62 - 6 * x.exp,
  discipline: x => 60 + 3 * x.exp,
  confidence: x => 36 + 0.3 * x.morale + 5 * (x.form - 6.5),
  morale: x => x.morale,
  bigMatch: (x, c) => 0.3 * c.vision + 0.3 * c.finishing * 0.5 + 0.3 * c.workRate * 0.5 + 18 + 10 * x.exp,
};
const GK_KEYS = new Set(GROUPS.goalkeeping);
// A keeper's core "defending" is his goalkeeping, not tackling or marking: the outfield defending
// attributes take only about half of it for him.
const GK_OUTFIELD = new Set(['tackling', 'marking', 'interceptions', 'blocking', 'heading', 'positioning', 'aggression']);

function value(x, key) {
  let v;
  if (key === 'morale') v = x.morale;                                  // live, not a trait
  else {
    v = F[key](x, x.gk && GK_OUTFIELD.has(key) ? (x.cOut || (x.cOut = { ...x.c, defending: x.c.defending * 0.55 })) : x.c);
    if (GK_KEYS.has(key) && !x.gk) v = 8 + v * 0.16;                  // an outfield player in goal
    v += (x.pers[key] || 0) + offset(x.seed, INDEX[key]) * (SPREAD[key] || BASE_SPREAD);
  }
  return clamp(Math.round(v), 1, 99);
}

// One attribute (the engine's per-event calls). The match engine asks hundreds of thousands of times a
// week, so each player's context and values are cached and worked out again only when something they
// depend on changes (his core ratings, age, position, personality, look, injury proneness, morale or
// club): the comparison is a few number checks, far cheaper than rebuilding.
// The cache is a Map by player id (the player objects are left alone, so their shape — and the speed
// of the engine code that reads them — never changes). Its signature folds the numbers the cached
// values depend on into one (distinct weights, so any real change moves it); position, personality and
// club are compared as they are. Morale and confidence change every match and are never cached.
const CACHE = new Map();
// Training moves the core ratings by fractions of a point every week; the signature uses them to the
// whole point (as they are shown), so a player's profile is worked out again when one of them moves a
// whole point, not every week.
const r = v => ((v || 0) + 0.5) | 0;
function signature(p, a) {
  return r(a.pace) + r(a.finishing) * 3.1 + r(a.passing) * 7.3 + r(a.dribbling) * 13.7 + r(a.defending) * 29.3 + r(a.strength) * 53.9 + r(a.vision) * 97.1
    + r(a.workRate) * 193.7 + (p.age || 0) * 389.3 + (p.injuryRisk || 0) * 769.9 + (Number(p.look) || 0) * 1.7e-6;
}
function cached(p) {
  const a = p.attributes || CORE_DEFAULT, sig = signature(p, a), key = p.id ?? p;
  let e = CACHE.get(key);
  if (e && e.sig === sig && e.pos === p.position && e.pers === p.personality && e.club === p.clubId && e.home === p.homegrownClubId) return e;
  if (!e) { e = { x: {}, vals: new Float64Array(KEYS.length) }; CACHE.set(key, e); }
  e.sig = sig; e.pos = p.position; e.pers = p.personality; e.club = p.clubId; e.home = p.homegrownClubId;
  contextOf(p, e.x); e.vals.fill(NaN);
  return e;
}
function get(p, key) {
  if (!F[key]) return (p.attributes && p.attributes[key]) || 50;
  if (key === 'confidence' || key === 'morale') return value(contextOf(p), key);   // they follow his form and morale, which change every match
  const e = cached(p), i = INDEX[key];
  let v = e.vals[i];
  if (v !== v) v = e.vals[i] = value(e.x, key);                          // (NaN: not worked out yet)
  return v;
}

// The whole profile: { technical: { ballControl: 71, … }, physical: { … }, … }.
function profile(p) {
  const x = contextOf(p), out = {};
  for (const [g, keys] of Object.entries(GROUPS)) { out[g] = {}; for (const k of keys) out[g][k] = value(x, k); }
  return out;
}
function flat(prof) { return Object.assign({}, ...Object.values(prof)); }

// ── position-specific overall ratings ──
// Each position weighs the attributes that matter there (the weights add up to 1).
const POS_WEIGHTS = {
  GK: { diving: 0.16, reflexes: 0.17, handling: 0.13, gkPositioning: 0.13, oneOnOnes: 0.08, aerialReach: 0.07, commandOfArea: 0.06, kicking: 0.05, distribution: 0.05, reactions: 0.1 },
  CB: { tackling: 0.15, marking: 0.15, heading: 0.11, strength: 0.1, interceptions: 0.1, positioning: 0.1, blocking: 0.06, jumping: 0.06, composure: 0.05, shortPassing: 0.05, sprintSpeed: 0.04, aggression: 0.03 },
  FB: { tackling: 0.12, marking: 0.1, sprintSpeed: 0.11, acceleration: 0.08, stamina: 0.1, crossing: 0.1, interceptions: 0.08, positioning: 0.07, shortPassing: 0.08, ballControl: 0.06, workRate: 0.05, agility: 0.05 },
  CDM: { tackling: 0.12, interceptions: 0.13, positioning: 0.1, shortPassing: 0.12, longPassing: 0.08, stamina: 0.08, strength: 0.08, marking: 0.07, decisions: 0.08, composure: 0.06, vision: 0.04, workRate: 0.04 },
  CM: { shortPassing: 0.16, longPassing: 0.1, vision: 0.12, ballControl: 0.1, decisions: 0.1, stamina: 0.08, firstTouch: 0.07, teamwork: 0.06, interceptions: 0.05, longShots: 0.05, workRate: 0.05, composure: 0.06 },
  CAM: { vision: 0.14, shortPassing: 0.12, throughBalls: 0.1, ballControl: 0.12, dribbling: 0.1, creativity: 0.08, longShots: 0.07, finishing: 0.07, agility: 0.06, firstTouch: 0.07, composure: 0.07 },
  W: { dribbling: 0.14, sprintSpeed: 0.12, acceleration: 0.12, crossing: 0.1, ballControl: 0.1, agility: 0.08, finishing: 0.07, shortPassing: 0.07, flair: 0.05, offTheBall: 0.07, balance: 0.04, stamina: 0.04 },
  ST: { finishing: 0.2, offTheBall: 0.12, shotPower: 0.1, heading: 0.08, composure: 0.09, ballControl: 0.08, sprintSpeed: 0.06, acceleration: 0.07, strength: 0.06, reactions: 0.08, longShots: 0.03, firstTouch: 0.03 },
  CF: { finishing: 0.15, ballControl: 0.12, vision: 0.1, shortPassing: 0.1, firstTouch: 0.08, offTheBall: 0.1, dribbling: 0.08, composure: 0.09, longShots: 0.06, creativity: 0.06, agility: 0.06 },
};
const POS_GROUP = { GK: 'GK', CB: 'CB', LB: 'FB', RB: 'FB', CDM: 'CDM', CM: 'CM', CAM: 'CAM', LW: 'W', RW: 'W', ST: 'ST', CF: 'CF' };
// (+2.5: the weighted mean of a position's attributes runs about 2.5 below the core average the game
// has always shown as his overall rating, measured over a 13,789-player world; this lines them up.)
const RATING_BIAS = 2.5;
function ratingFrom(all, pos) {
  const w = POS_WEIGHTS[POS_GROUP[pos] || 'CM'];
  let s = RATING_BIAS; for (const k in w) s += w[k] * (all[k] ?? 50);
  return clamp(Math.round(s), 1, 99);
}
// A keeper is a keeper: outfield, he carries the same 30-point penalty the game has always given him
// there (src/utils.js positionAbility). (An outfield player's goalkeeping is low on its own.)
const KEEPER_OUTFIELD = 30;
// { GK: 21, CB: 64, LB: 61, … } for every position.
function positionRatings(p, all = flat(profile(p))) {
  return Object.fromEntries(Object.keys(POS_GROUP).map(pos => [pos, p.position === 'GK' && pos !== 'GK' ? clamp(ratingFrom(all, pos) - KEEPER_OUTFIELD, 1, 99) : ratingFrom(all, pos)]));
}
function positionRating(p, pos) {
  const w = POS_WEIGHTS[POS_GROUP[pos] || 'CM'];
  let s = RATING_BIAS; for (const k in w) s += w[k] * get(p, k);
  if (p.position === 'GK' && pos !== 'GK') s -= KEEPER_OUTFIELD;
  return clamp(Math.round(s), 1, 99);
}
// Other positions he can play: within 4 of his best rating (a keeper only in goal, nobody else there).
function secondaryPositions(p, ratings = positionRatings(p)) {
  if (p.position === 'GK') return [];
  const best = Math.max(...Object.entries(ratings).filter(([k]) => k !== 'GK').map(([, v]) => v));
  const compat = new Set([...(POS_COMPAT[p.position] || [])]);
  return Object.entries(ratings).filter(([k, v]) => k !== 'GK' && k !== p.position && v >= best - 4 && (compat.has(k) || v >= best - 1)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
}

// ── body ──
// Weight from height and build (a footballer's body-mass index runs about 20–26), body type and fat.
function body(p) {
  const lk = LOOK.unpack(p.look ?? LOOK.makeLook(p.id, p.nation, p.position));
  const age = p.age || 25, cm = LOOK.heightAt(lk.heightCm, age), b = lk.build ?? 7;
  const bmi = 22.6 + (b - 7) * 0.38 + Math.max(0, age - 30) * 0.12 - (age < 19 ? (19 - age) * 0.4 : 0);
  const kg = Math.round(bmi * (cm / 100) ** 2);
  const type = b <= 2 ? 'Slim' : b <= 5 ? 'Lean' : b <= 8 ? 'Athletic' : b <= 11 ? (cm < 178 ? 'Stocky' : 'Muscular') : b <= 13 ? 'Stocky' : 'Heavy';
  const fat = Math.round((8.5 + (b - 7) * 0.45 + Math.max(0, age - 29) * 0.25 + (p.personality === 'Lazy' ? 1.5 : 0)) * 10) / 10;
  return { heightCm: cm, weightKg: kg, bodyType: type, bodyFat: fat };
}

// Weak foot, 1–5 stars: his technique and a fixed per-player lean; two-footed players get 4–5.
function weakFoot(p, foot) {
  const x = contextOf(p), t = value(x, 'technique');
  if (foot === 'Both') return t > 70 ? 5 : 4;
  return clamp(Math.round(2.5 + (t - 50) / 25 + offset(x.seed, 97) * 1.1), 1, 5);
}

// ── what the 3D match view needs (sent with the line-ups) ──
// Ten numbers per player, so the view can make a quick winger quicker, a poor first touch poorer,
// a powerful shot faster, a good keeper's dive sharper, and a tiring player slower late on.
function playProfile(p) {
  const x = contextOf(p), g = k => value(x, k);
  return { spd: g('sprintSpeed'), acc: g('acceleration'), agi: g('agility'), ft: g('firstTouch'), ctl: g('ballControl'), pow: g('shotPower'), crv: g('curve'),
    sta: g('stamina'), pe: g('paceEndurance'), jmp: g('jumping'), ...(x.gk ? { div: g('diving'), ref: g('reflexes') } : {}) };
}

// Fogged view of the profile for a player the manager has not fully scouted (src/engine/scoutingEngine.js
// knowledge 0–100): nothing below 30, rounded more coarsely the less he is known, personality from 50.
function fogged(prof, k) {
  if (k >= 100) return prof;
  if (k < 30) return null;
  const step = k >= 80 ? 2 : k >= 55 ? 4 : 6, out = {};
  for (const [g, vals] of Object.entries(prof)) {
    if (g === 'personality' && k < 50) continue;
    out[g] = Object.fromEntries(Object.entries(vals).map(([key, v]) => [key, clamp(Math.round(v / step) * step, 1, 99)]));
  }
  return out;
}

module.exports = { GROUPS, LABEL, KEYS, get, profile, flat, positionRatings, positionRating, secondaryPositions, body, weakFoot, playProfile, fogged, POS_WEIGHTS };
