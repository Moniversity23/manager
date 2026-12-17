'use strict';
// Player identity records (Round 4): a player can carry a photographic identity — a portrait, a face
// texture and the 3D head fitted to it — kept in the save as a small reference (`player.identity`)
// to a pack of assets (src/identity/packs.js, files under public/identities/). The record is
// permanent: it follows him through transfers, seasons and saves, and every view of him (cards,
// profile, market, scouting, academy, Player Studio, the 3D match) gets it through his look
// (src/studio/appearanceService.js), so they all show the same man.
//
// Nothing here uses the world's random numbers or changes a player's football: choosing who wears
// the prototype is a pure function of the squad, and the identity is only ever drawn. A record whose
// pack is unknown (an older or newer build) is ignored and he is drawn from his own look.
const { PACKS, LAYOUT } = require('./packs');

const SCHEMA = 1;
const FORWARDS = new Set(['ST', 'CF', 'LW', 'RW', 'AM', 'CAM']);

function packFor(id) { return (typeof id === 'string' && Object.prototype.hasOwnProperty.call(PACKS, id)) ? PACKS[id] : null; }
function validRef(ref) { return !!(ref && typeof ref === 'object' && ref.v === SCHEMA && packFor(ref.pack)); }

// The full identity record of a player (null without one): what each part of him is drawn from.
function record(player) {
  if (!player || !validRef(player.identity)) return null;
  const P = packFor(player.identity.pack);
  return {
    schema: SCHEMA, playerId: player.id, pack: P.id, packVersion: P.version, since: player.identity.since ?? null,
    portrait: P.portrait.file,
    faceTexture: { full: P.face.full, match: P.face.match, layout: P.face.layout },
    head: { base: P.head.base, morphs: { ...P.head.morphs } },
    body: { base: P.head.base, heightCm: null, build: null, note: 'his own height and build (from his look)' },
    hair: { ...P.hair },
    beard: P.beard,
    skinMaterial: { texture: P.face.full, tint: '#ffffff', tone: P.face.tone, eyes: P.skin.eyes },
    anim: { gait: P.anim.gait || 'own', seed: player.id },
  };
}

// The fields his look takes from the identity (src/studio/appearanceService.js applies them last).
function lookFields(player) {
  if (!player || !validRef(player.identity)) return null;
  const P = packFor(player.identity.pack);
  return {
    skin: P.skin.index, eyes: P.skin.eyes, hairStyle: P.hair.style, hairCol: P.hair.col, hairColour: 'black', beardStyle: P.beard, grey: 0,
    identity: { pack: P.id, v: P.version, portrait: P.portrait.file, shirtMask: P.portrait.shirtMask, face: { full: P.face.full, match: P.face.match }, tone: P.face.tone, morphs: { ...P.head.morphs }, hairOnTexture: !!P.hair.onTexture },
  };
}

// Give a player a pack (or take it away with pack = null). Returns the new reference or null.
function assign(world, player, pack) {
  if (!player) return null;
  if (pack == null) { delete player.identity; return null; }
  if (!packFor(pack)) return null;
  player.identity = { v: SCHEMA, pack, since: world ? world.season : null };
  return player.identity;
}

// The Round 4 prototype: one player of the manager's squad wears proto-01 — his best forward with a
// dark skin tone like the photo's, else his best forward, else his best outfield player. Chosen once
// per career (flags.identityProto) and never moved: a career that already has it is left alone.
function ensurePrototype(world) {
  if (!world || !world.flags || world.flags.identityProto != null) return null;
  const club = typeof world.club === 'function' ? world.club() : null;
  if (!club || !Array.isArray(club.squad) || !club.squad.length) return null;
  const LOOK = require('../look');
  const skinOf = p => { try { return LOOK.describe(p.look ?? LOOK.makeLook(p.id, p.nation, p.position), p.age).skin; } catch { return 0; } };
  const rank = list => list.slice().sort((a, b) => (b.currentAbility - a.currentAbility) || (a.id - b.id))[0] || null;
  const out = club.squad.filter(p => p.position !== 'GK' && !(p.identity && p.identity.pack));
  const fw = out.filter(p => FORWARDS.has(p.position));
  const pick = rank(fw.filter(p => skinOf(p) >= 5)) || rank(fw) || rank(out);
  if (!pick) return null;
  assign(world, pick, 'proto-01');
  world.flags.identityProto = pick.id;
  return pick.id;
}

module.exports = { SCHEMA, LAYOUT, PACKS, packFor, validRef, record, lookFields, assign, ensurePrototype };
