// src/engine/events.js — the world's event log.
//
// A system announces something that happened once (PlayerSold, AcademyIntakeGenerated,
// TrophyWon…); the listeners registered here update their own records (academy reports, club
// records, legends, rivalries, news), so one event never writes the same thing twice and no system
// has to know about the others. The last events are kept in the save (world.eventLog) for the
// interface and for tests; they are a record, not a second source of truth.

const TYPES = [
  'PlayerSigned', 'PlayerSold', 'PlayerLoaned', 'PlayerReleased', 'PlayerRetired', 'PlayerPromoted', 'PlayerDebut', 'PlayerInjured',
  'ContractRenewed', 'AcademyEstablished', 'AcademyUpgraded', 'AcademyClosed', 'AcademyIntakeGenerated', 'AcademyPlayerSigned',
  'ManagerAppointed', 'ManagerDismissed', 'TrophyWon', 'StadiumExpanded', 'FacilityUpgraded', 'BoardRequest', 'OwnershipChange',
  'LegendInducted', 'RivalryChanged', 'InvestmentMade', 'AffiliateSigned', 'SeasonEnded',
];
const KEEP = 300;
const LISTENERS = {};

function on(type, fn) { (LISTENERS[type] || (LISTENERS[type] = [])).push(fn); }

// quiet: listeners still hear it, but it is not written to the log (the busy AI-to-AI market).
function emit(world, type, data = {}, { quiet = false } = {}) {
  const e = { type, season: world.season, week: world.currentWeek, ...data };
  if (!quiet) {
    const log = world.eventLog || (world.eventLog = []);
    log.push(e);
    if (log.length > KEEP) log.splice(0, log.length - KEEP);
  }
  for (const fn of LISTENERS[type] || []) fn(world, e);
  for (const fn of LISTENERS['*'] || []) fn(world, e);
  return e;
}

function recent(world, filter = null, n = 50) {
  const log = world.eventLog || [];
  const out = [];
  for (let i = log.length - 1; i >= 0 && out.length < n; i--) if (!filter || filter(log[i])) out.push(log[i]);
  return out;
}

module.exports = { TYPES, on, emit, recent };
