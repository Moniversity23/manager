// src/engine/businessEffects.js — what the club's investments (src/engine/businessEngine.js) change
// in the other engines. Kept apart so financeEngine, developmentEngine and scoutingEngine can read it
// without a require cycle. Each rule lives here once.

const level = (club, k) => (club && club.business && club.business.levels && club.business.levels[k]) || 0;

module.exports = {
  level,
  injuryFactor: club => 1 - 0.12 * level(club, 'sportsScience'),     // training knocks
  recoveryBonus: club => 0.5 * level(club, 'sportsScience'),         // added to the medical level for recovery
  scoutBonus: club => 5 * level(club, 'scouting'),                   // knowledge of every player
  merchFactor: club => 1 + 0.15 * level(club, 'megastore'),
  sponsorFactor: club => 1 + 0.06 * level(club, 'commercial'),
  gateFactor: club => 1 + 0.08 * level(club, 'hospitality'),
  techGrowth: club => 1 + 0.03 * level(club, 'technology'),       // development of every player
};
