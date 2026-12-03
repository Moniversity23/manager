// src/engine/businessEngine.js — the club as a business: investments, naming rights, affiliate
// clubs and a women's team.
//
// Investments (three levels each) cost money to build and every week to run, and each has a
// measurable effect that the other engines read (none is automatically profitable):
//   sports science (fewer training injuries, faster recovery: developmentEngine), scouting network
//   (scouts know more: scoutingEngine), megastore (+15% merchandise a level: financeEngine),
//   club TV (its own weekly income, which depends on the club's standing), commercial
//   headquarters (+6% shirt-sponsor value a level), hospitality (+8% gate receipts a level).
// Naming rights: a partner pays every week for the stadium's name, for a fixed term; the fans are
//   not keen.
// Affiliate clubs (up to two, abroad): a yearly fee; your scouts know their players well, they take
//   your players on loan and pay their wages, and their best youngster is shown to you each summer.
// Women's team: established and run on a budget (three levels); her own squad of named players with
//   contracts, a weekly league against seven other clubs' women's teams, development and ageing,
//   gate and sponsor income, prize money and a history of finishes.
// Money moves only through financeEngine.post; weekly costs are posted once per week (guarded).
// Random choices use generators seeded by the world seed, the club and the season.

const { RNG, clamp, hashString } = require('../utils');
const { poolFor } = require('../names');
const FIN = require('./financeEngine');
const EV = require('./events');

const INVESTMENTS = {
  sportsScience: { name: 'Sports science centre', cost: [600_000, 1_200_000, 2_400_000], upkeep: [4_000, 7_000, 11_000], effect: l => `${l * 12}% fewer training injuries, faster recovery` },
  scouting: { name: 'Scouting network', cost: [300_000, 700_000, 1_500_000], upkeep: [3_000, 5_000, 8_000], effect: l => `Scouts know ${l * 5} points more about every player` },
  megastore: { name: 'Club megastore', cost: [400_000, 900_000, 1_800_000], upkeep: [2_000, 4_000, 6_000], effect: l => `+${l * 15}% merchandise income` },
  clubTv: { name: 'Club TV', cost: [500_000, 1_000_000, 2_000_000], upkeep: [5_000, 8_000, 12_000], effect: l => `Subscriptions and rights: about $${l} × prestige × 220 a week` },
  commercial: { name: 'Commercial headquarters', cost: [500_000, 1_100_000, 2_200_000], upkeep: [3_000, 5_000, 8_000], effect: l => `+${l * 6}% shirt-sponsor value` },
  hospitality: { name: 'Hospitality suites', cost: [450_000, 1_000_000, 2_000_000], upkeep: [3_000, 5_000, 8_000], effect: l => `+${l * 8}% gate receipts` },
  technology: { name: 'Football technology (performance analysis)', cost: [500_000, 1_100_000, 2_300_000], upkeep: [3_000, 6_000, 9_000], effect: l => `+${l * 3}% faster development for every player` },
};
const MAX_AFFILIATES = 2;
const WOMEN = { establish: 300_000, upkeep: [6_000, 11_000, 18_000], upgrade: [0, 400_000, 900_000], quality: [0, 52, 60, 68], gate: [1_500, 3_000, 5_000], sponsor: [800, 2_000, 4_000] };
// First names for the women's squads (surnames come from the men's pools of the same country).
const FEMALE = {
  England: ['Amelia', 'Chloe', 'Ella', 'Freya', 'Grace', 'Hannah', 'Isla', 'Jess', 'Katie', 'Lauren', 'Lucy', 'Millie', 'Nikita', 'Poppy', 'Rachel', 'Sophie'],
  Spain: ['Alba', 'Ainhoa', 'Carla', 'Claudia', 'Elena', 'Irene', 'Laia', 'Lucía', 'María', 'Nerea', 'Olga', 'Paula', 'Sara', 'Teresa', 'Vega', 'Leire'],
  Germany: ['Anna', 'Clara', 'Emma', 'Franziska', 'Greta', 'Hanna', 'Jule', 'Klara', 'Lea', 'Lena', 'Mara', 'Nele', 'Paula', 'Sophie', 'Svenja', 'Tabea'],
  Brazil: ['Ana', 'Beatriz', 'Bruna', 'Camila', 'Daniela', 'Fernanda', 'Gabriela', 'Isabela', 'Júlia', 'Larissa', 'Letícia', 'Mariana', 'Natália', 'Rafaela', 'Tainá', 'Yasmin'],
  Argentina: ['Agustina', 'Antonella', 'Camila', 'Florencia', 'Julieta', 'Lucía', 'Malena', 'Martina', 'Milagros', 'Paloma', 'Rocío', 'Sofía', 'Valentina', 'Victoria', 'Yamila', 'Abril'],
  USA: ['Abby', 'Ashley', 'Brooke', 'Carli', 'Emily', 'Hailey', 'Jordan', 'Kelsey', 'Madison', 'Morgan', 'Paige', 'Riley', 'Savannah', 'Sydney', 'Taylor', 'Tierna'],
  Nigeria: ['Adaeze', 'Amarachi', 'Chiamaka', 'Chinwe', 'Esther', 'Folake', 'Halimat', 'Ifeoma', 'Ngozi', 'Nkechi', 'Oluchi', 'Rasheedat', 'Sade', 'Tobiloba', 'Uchenna', 'Yetunde'],
  Ghana: ['Abena', 'Adwoa', 'Afua', 'Akosua', 'Ama', 'Comfort', 'Efua', 'Elizabeth', 'Esi', 'Gifty', 'Grace', 'Mavis', 'Portia', 'Princess', 'Sandra', 'Yaa'],
  Japan: ['Aoi', 'Asuka', 'Hana', 'Hikari', 'Hina', 'Kana', 'Mana', 'Miho', 'Misaki', 'Moeka', 'Nao', 'Riko', 'Saki', 'Sakura', 'Yui', 'Yuka'],
  Australia: ['Alanna', 'Ashleigh', 'Caitlin', 'Charlotte', 'Courtney', 'Ellie', 'Emily', 'Georgia', 'Hayley', 'Jada', 'Kyah', 'Mackenzie', 'Matilda', 'Sam', 'Teagan', 'Tameka'],
};
const FALLBACK_F = ['Alex', 'Ana', 'Emma', 'Grace', 'Lena', 'Maria', 'Nina', 'Sara', 'Sofia', 'Zoe', 'Mia', 'Eva', 'Lara', 'Rosa', 'Ines', 'Julia'];
const W_POS = ['GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'ST', 'CM', 'CB', 'LW'];

const econ = world => world.econ || 1;
const k1 = v => Math.round(v / 1000) * 1000;
function ensure(club) { return club.business || (club.business = { levels: {}, building: null, namingRights: null, paid: null, offers: null }); }
const level = (club, key) => (club.business && club.business.levels[key]) || 0;

// ── investments ──────────────────────────────────────────────────────
function invest(world, club, key) {
  const def = INVESTMENTS[key]; if (!def) return { ok: false, error: 'Unknown investment' };
  const B = ensure(club), lv = B.levels[key] || 0;
  if (lv >= 3) return { ok: false, error: 'Already at the top level' };
  const cost = k1(def.cost[lv] * econ(world));
  if (club.finance.balance < cost) return { ok: false, error: `It costs $${Math.round(cost / 1000)}K` };
  if (club.finance.administration) return { ok: false, error: 'The club is in administration' };
  FIN.post(club, 'Investments', -cost, `${def.name}: level ${lv + 1}`);
  B.levels[key] = lv + 1;
  B.spent = (B.spent || 0) + cost;
  EV.emit(world, 'InvestmentMade', { clubId: club.id, key, level: lv + 1, cost });
  return { ok: true, key, name: def.name, level: lv + 1, cost, effect: def.effect(lv + 1) };
}

// What the ground is known for: its size, its hospitality, the crowd's mood and the noise of derby days.
function stadiumReputation(club) {
  const seats = club.facilities.stadium || 2000;
  const derbyWins = club.supporters ? (club.supporters.derbies || []).filter(d => d.res === 'w').length : 0;
  return Math.max(1, Math.min(100, Math.round(15 + Math.min(35, seats / 1500) + level(club, 'hospitality') * 8 + (club.fanMood || 50) / 5 + Math.min(10, derbyWins * 2))));
}
function clubTvIncome(world, club) { const l = level(club, 'clubTv'); return l ? Math.round(l * (club.prestige || 30) * 220 * econ(world)) : 0; }

// ── naming rights ─────────────────────────────────────────────────────
const PARTNERS = ['Northgate', 'Apex', 'Meridian', 'Vantage', 'Crestline', 'Halcyon', 'Ironbridge', 'Lumen', 'Orbit', 'Summit', 'Tidewater', 'Zenith'];
function namingOffer(world, club) {
  const r = new RNG(hashString(`naming:${world.seed}:${club.id}:${world.season}`));
  const seats = club.facilities.stadium || 2000;
  const value = k1(seats * (club.prestige || 30) / 40 * 9 * econ(world) * r.float(0.85, 1.15) * (0.8 + stadiumReputation(club) / 250));
  const partner = r.pick(PARTNERS);
  return { partner, name: `${partner} ${r.pick(['Arena', 'Stadium', 'Park', 'Ground'])}`, perSeason: value, years: r.int(3, 5) };
}
function acceptNaming(world, club) {
  const B = ensure(club);
  if (B.namingRights && B.namingRights.yearsLeft > 0) return { ok: false, error: 'The stadium already carries a partner\'s name' };
  const o = namingOffer(world, club);
  B.namingRights = { ...o, yearsLeft: o.years, from: world.season };
  if (club.supporters) club.supporters.f.loyalty = clamp(club.supporters.f.loyalty - 10, 0, 100);
  club.fanMood = clamp(club.fanMood - 3, 0, 100);
  EV.emit(world, 'InvestmentMade', { clubId: club.id, key: 'namingRights', partner: o.partner, perSeason: o.perSeason });
  return { ok: true, ...o };
}

// ── affiliates ────────────────────────────────────────────────────────
function affiliateFee(world, other) { return k1((50_000 + (other.prestige || 20) * 2_000) * econ(world)); }
function affiliateOptions(world, club) {
  const have = new Set((club.affiliates || []).map(a => a.clubId));
  return world.clubs.filter(c => c.country !== club.country && !have.has(c.id) && c.id !== world.manager.ownedClubId && c.prestige < club.prestige + 10 && c.division >= 1)
    .sort((a, b) => (a.division - b.division) || (b.prestige - a.prestige) || a.id - b.id)
    .filter((c, i, arr) => arr.findIndex(x => x.country === c.country) === i || i < 40)
    .slice(0, 16).map(c => ({ clubId: c.id, name: c.name, country: c.country, division: c.division, prestige: c.prestige, fee: affiliateFee(world, c) }));
}
function addAffiliate(world, club, otherId) {
  const other = world.clubById(Number(otherId));
  if (!other || other.country === club.country) return { ok: false, error: 'Choose a club abroad' };
  const list = club.affiliates || (club.affiliates = []);
  if (list.length >= MAX_AFFILIATES) return { ok: false, error: `At most ${MAX_AFFILIATES} affiliate clubs` };
  if (list.some(a => a.clubId === other.id)) return { ok: false, error: 'Already an affiliate' };
  const fee = affiliateFee(world, other);
  if (club.finance.balance < fee) return { ok: false, error: `The partnership costs $${Math.round(fee / 1000)}K a season` };
  FIN.post(club, 'Affiliates', -fee, `Partnership with ${other.name}: first season`);
  FIN.post(other, 'Affiliates', fee, `Partnership with ${club.name}`);
  list.push({ clubId: other.id, since: world.season, paidSeason: world.season, fee, loans: 0 });
  EV.emit(world, 'AffiliateSigned', { clubId: club.id, affiliateId: other.id, fee });
  return { ok: true, name: other.name, fee };
}
function endAffiliate(world, club, otherId) {
  const list = club.affiliates || [];
  const i = list.findIndex(a => a.clubId === Number(otherId));
  if (i < 0) return { ok: false, error: 'Not an affiliate' };
  const [a] = list.splice(i, 1);
  return { ok: true, name: world.clubById(a.clubId)?.name || '?' };
}
const isAffiliate = (club, otherId) => !!(club && club.affiliates && club.affiliates.some(a => a.clubId === otherId));

// ── women's team ──────────────────────────────────────────────────────
function womanName(r, country) { const f = FEMALE[country] || FALLBACK_F; return `${r.pick(f)} ${r.pick(poolFor(country).last)}`; }
function makeWoman(r, country, quality, id) {
  const age = r.int(17, 31);
  const rating = clamp(Math.round(quality + r.int(-9, 7) - (age < 20 ? 4 : 0)), 30, 88);
  return { id, name: womanName(r, r.chance(0.85) ? country : r.pick(Object.keys(FEMALE))), age, pos: null, rating, pot: clamp(rating + (age <= 22 ? r.int(3, 14) : r.int(0, 4)), rating, 92), years: r.int(1, 3), wage: Math.round(rating * rating * 0.08 / 10) * 10 };
}
function establishWomen(world, club) {
  if (club.womensTeam) return { ok: false, error: 'The club already has a women\'s team' };
  const cost = k1(WOMEN.establish * econ(world));
  if (club.finance.balance < cost) return { ok: false, error: `Establishing it costs $${Math.round(cost / 1000)}K` };
  FIN.post(club, "Women's team", -cost, "Women's team founded: staff, kit, pitches");
  const r = new RNG(hashString(`women:${world.seed}:${club.id}:${world.season}`));
  const W = { name: `${club.name} Women`, level: 1, founded: world.season, seq: 0, players: [], table: null, history: [], results: [], paid: null };
  W_POS.forEach(pos => { const p = makeWoman(r, club.country, WOMEN.quality[1], ++W.seq); p.pos = pos; W.players.push(p); });
  club.womensTeam = W;
  startWomenSeason(world, club);
  EV.emit(world, 'InvestmentMade', { clubId: club.id, key: 'womensTeam', cost });
  return { ok: true, name: W.name, cost };
}
function upgradeWomen(world, club) {
  const W = club.womensTeam; if (!W) return { ok: false, error: 'No women\'s team yet' };
  if (W.level >= 3) return { ok: false, error: 'Already at the top level' };
  const cost = k1(WOMEN.upgrade[W.level] * econ(world));
  if (club.finance.balance < cost) return { ok: false, error: `It costs $${Math.round(cost / 1000)}K` };
  FIN.post(club, "Women's team", -cost, `Women's team: level ${W.level + 1} (coaching, scouting, wages)`);
  W.level++;
  return { ok: true, level: W.level, cost };
}
function strength(W) { const best = W.players.slice().sort((a, b) => b.rating - a.rating).slice(0, 11); return best.length ? best.reduce((t, p) => t + p.rating, 0) / best.length : 40; }
// The league: the club's team and seven others named after clubs of the same country.
function startWomenSeason(world, club) {
  const W = club.womensTeam;
  const r = new RNG(hashString(`wleague:${world.seed}:${club.id}:${world.season}`));
  const others = world.clubs.filter(c => c.country === club.country && c.id !== club.id).sort((a, b) => a.division - b.division || b.prestige - a.prestige || a.id - b.id).slice(0, 7);
  W.table = [{ id: 0, name: W.name, mine: true, s: null, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }, ...others.map(c => ({ id: c.id, name: `${c.name} Women`, s: clamp(Math.round(48 + (4 - c.division) * 4 + c.prestige / 10 + r.int(-4, 4)), 40, 80), p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }))];
  W.round = 0; W.results = [];
}
// A double round robin of 8 teams: 14 rounds, played on odd weeks.
function womenRound(W, round) {
  const n = W.table.length, ids = W.table.map((t, i) => i), fixed = ids[0], rest = ids.slice(1);
  const k = round % (n - 1), rot = rest.slice(k).concat(rest.slice(0, k)), arr = [fixed, ...rot], pairs = [];
  for (let i = 0; i < n / 2; i++) { const a = arr[i], b = arr[n - 1 - i], flip = (round >= n - 1) !== (i === 0 && k % 2 === 1); pairs.push(flip ? [b, a] : [a, b]); }
  return pairs;
}
function poisson(r, l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= r.next(); } while (p > L && k < 10); return k - 1; }
function womenWeek(world, club) {
  const W = club.womensTeam; if (!W || !W.table) return null;
  if (world.currentWeek % 2 === 0 || W.round >= 14) return null;
  const r = new RNG(hashString(`wweek:${world.seed}:${club.id}:${world.season}:${world.currentWeek}`));
  const s = i => (W.table[i].mine ? strength(W) + W.level * 1.5 : W.table[i].s);
  let mine = null;
  for (const [h, a] of womenRound(W, W.round)) {
    const d = (s(h) + 3 - s(a)) / 18;
    const hg = poisson(r, clamp(1.35 + d, 0.2, 3.5)), ag = poisson(r, clamp(1.1 - d, 0.2, 3.5));
    for (const [i, gf, ga] of [[h, hg, ag], [a, ag, hg]]) { const t = W.table[i]; t.p++; t.gf += gf; t.ga += ga; if (gf > ga) { t.w++; t.pts += 3; } else if (gf === ga) { t.d++; t.pts++; } else t.l++; }
    if (W.table[h].mine || W.table[a].mine) { mine = { round: W.round + 1, home: W.table[h].name, away: W.table[a].name, hg, ag, mineHome: !!W.table[h].mine }; W.results.unshift(mine); W.results.length = Math.min(W.results.length, 14); }
  }
  W.round++;
  return mine;
}
function womenSeasonEnd(world, club) {
  const W = club.womensTeam; if (!W) return null;
  const rows = W.table.slice().sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
  const pos = rows.findIndex(t => t.mine) + 1;
  FIN.post(club, "Women's team", k1((9 - pos) * 15_000 * econ(world)), `Women's league prize money: finished ${pos} of ${rows.length}`);
  W.history.unshift({ season: world.season, pos, of: rows.length, pts: rows[pos - 1].pts, champion: pos === 1 });
  W.history.length = Math.min(W.history.length, 15);
  // Development, ageing, contracts: who stays, who leaves, who is signed.
  const r = new RNG(hashString(`wsummer:${world.seed}:${club.id}:${world.season}`));
  const left = [];
  for (const p of W.players) {
    p.age++;
    p.rating = clamp(Math.round(p.rating + (p.age <= 23 ? r.int(0, 4) + Math.min(3, Math.round((p.pot - p.rating) / 6)) : p.age >= 31 ? -r.int(1, 4) : r.int(-1, 2)) + (W.level - 1)), 30, Math.max(p.pot, p.rating));
    p.years--;
    if (p.years <= 0) { if (p.age <= 32 && p.rating >= WOMEN.quality[W.level] - 6 && r.chance(0.8)) { p.years = r.int(1, 3); p.wage = Math.round(p.rating * p.rating * 0.08 / 10) * 10; } else left.push(p); }
    else if (p.age >= 35) left.push(p);
  }
  W.players = W.players.filter(p => !left.includes(p));
  const signed = [];
  while (W.players.length < W_POS.length) { const need = W_POS.find(pos => W.players.filter(p => p.pos === pos).length < W_POS.filter(x => x === pos).length) || 'CM'; const p = makeWoman(r, club.country, WOMEN.quality[W.level], ++W.seq); p.pos = need; p.age = Math.min(p.age, 27); W.players.push(p); signed.push(p); }
  startWomenSeason(world, club);
  return { pos, left: left.map(p => p.name), signed: signed.map(p => p.name), champion: pos === 1 };
}

// ── the weekly money (once per week) and the effects other engines read ──
function weekly(world, club) {
  const B = club.business, W = club.womensTeam;
  if (!B && !W && !(club.affiliates || []).length) return null;
  const key = `${world.season}:${world.currentWeek + 1}`;
  const out = {};
  if (B && B.paid !== key) {
    for (const [k, def] of Object.entries(INVESTMENTS)) { const l = B.levels[k] || 0; if (l) FIN.post(club, 'Investments', -def.upkeep[l - 1] * econ(world), `${def.name}: running costs`); }
    const tv = clubTvIncome(world, club); if (tv) FIN.post(club, 'Club TV', tv, 'Subscriptions and broadcast rights');
    if (B.namingRights && B.namingRights.yearsLeft > 0) FIN.post(club, 'Naming rights', B.namingRights.perSeason / FIN.WEEKS, `${B.namingRights.name}`);
    B.paid = key;
  }
  if (W && W.paid !== key) {
    const wages = W.players.reduce((t, p) => t + p.wage, 0);
    FIN.post(club, "Women's team", -(WOMEN.upkeep[W.level - 1] * econ(world) + wages), 'Wages, staff and travel');
    FIN.post(club, "Women's team", (WOMEN.gate[W.level - 1] + WOMEN.sponsor[W.level - 1]) * econ(world) * clamp((club.fanMood || 50) / 60, 0.6, 1.4), 'Gates and sponsors');
    W.paid = key;
    out.women = womenWeek(world, club);
  }
  return out;
}
// Season end: naming deals run down, affiliate fees fall due, the women's season is settled.
function seasonEnd(world, club) {
  const out = { affiliates: [], women: null };
  const B = club.business;
  if (B && B.namingRights && B.namingRights.yearsLeft > 0) { B.namingRights.yearsLeft--; if (!B.namingRights.yearsLeft) out.namingEnded = B.namingRights.name; }
  for (const a of club.affiliates || []) {
    const other = world.clubById(a.clubId);
    if (!other) continue;
    a.fee = affiliateFee(world, other);
    FIN.post(club, 'Affiliates', -a.fee, `Partnership with ${other.name}: new season`);
    FIN.post(other, 'Affiliates', a.fee, `Partnership with ${club.name}`);
    a.paidSeason = world.season + 1;
    // Their best youngster, shown to you (your scouts know him fully).
    const best = other.squad.concat(other.youth).filter(p => !p.retired && p.age <= 21).sort((x, y) => y.hiddenPotential - x.hiddenPotential)[0];
    if (best) { world.knowledge = world.knowledge || {}; world.knowledge[best.id] = 100; a.prospect = { playerId: best.id, name: best.name, season: world.season }; out.affiliates.push({ club: other.name, player: best.name, playerId: best.id }); }
  }
  (club.affiliates || []).splice(0, (club.affiliates || []).length, ...(club.affiliates || []).filter(a => world.clubById(a.clubId)));
  if (club.womensTeam) out.women = womenSeasonEnd(world, club);
  return out;
}

// Effects read by other engines (kept here so each investment's rule is in one place).
const effects = require('./businessEffects');

function view(world, club) {
  const B = ensure(club), W = club.womensTeam;
  const offer = (!B.namingRights || B.namingRights.yearsLeft <= 0) ? namingOffer(world, club) : null;
  return {
    investments: Object.entries(INVESTMENTS).map(([k, d]) => { const l = B.levels[k] || 0; return { key: k, name: d.name, level: l, effect: l ? d.effect(l) : null, next: l < 3 ? { cost: k1(d.cost[l] * econ(world)), upkeep: Math.round(d.upkeep[l] * econ(world)), effect: d.effect(l + 1) } : null, upkeep: l ? Math.round(d.upkeep[l - 1] * econ(world)) : 0 }; }),
    clubTv: clubTvIncome(world, club), namingRights: B.namingRights && B.namingRights.yearsLeft > 0 ? B.namingRights : null, namingOffer: offer,
    stadiumName: B.namingRights && B.namingRights.yearsLeft > 0 ? B.namingRights.name : null,
    affiliates: (club.affiliates || []).map(a => { const c = world.clubById(a.clubId); return { clubId: a.clubId, name: c ? c.name : '?', country: c ? c.country : '', division: c ? c.division : null, fee: a.fee, since: a.since, prospect: a.prospect || null }; }),
    affiliateOptions: (club.affiliates || []).length < MAX_AFFILIATES ? affiliateOptions(world, club) : [], maxAffiliates: MAX_AFFILIATES,
    women: W ? { name: W.name, level: W.level, founded: W.founded, strength: Math.round(strength(W)), players: W.players.slice().sort((a, b) => b.rating - a.rating), table: W.table.slice().sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga)), results: W.results, history: W.history, wages: W.players.reduce((t, p) => t + p.wage, 0), upkeep: Math.round(WOMEN.upkeep[W.level - 1] * econ(world)), upgradeCost: W.level < 3 ? k1(WOMEN.upgrade[W.level] * econ(world)) : null }
      : { cost: k1(WOMEN.establish * econ(world)), upkeep: Math.round(WOMEN.upkeep[0] * econ(world)) },
    spent: B.spent || 0, stadiumReputation: stadiumReputation(club), seats: club.facilities.stadium || 0,
  };
}

module.exports = { stadiumReputation, INVESTMENTS, MAX_AFFILIATES, ensure, level, invest, clubTvIncome, namingOffer, acceptNaming, affiliateOptions, addAffiliate, endAffiliate, isAffiliate,
  establishWomen, upgradeWomen, womenWeek, womenSeasonEnd, weekly, seasonEnd, effects, view, strength };
