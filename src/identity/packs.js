'use strict';
// Identity packs: a photographic face and the 3D head fitted to it, made once by
// tools/character-pipeline/identity/ and shipped under public/identities/<id>/. A pack is a set of
// assets, not a player: src/identity/index.js gives one to a player (his permanent identity record,
// kept in the save) and every view of him then uses it. Paths are relative to public/.
//
// proto-01 (Round 4 prototype): from a picture the game's owner supplied (an AI-made, fictional
// footballer; no real person, kit, crest or sponsor). The face texture is the photo projected onto
// the athlete base after the head was fitted to its landmarks; the shape is the fitted weights of the
// base's own face targets, so the same head is used at both levels of detail.
const PACKS = {
  'proto-01': {
    id: 'proto-01',
    version: 1,
    label: 'Photo prototype 01',
    source: 'AI-made picture supplied by the owner (fictional; brand marks avoided)',
    portrait: { file: 'identities/proto-01/portrait.webp', shirtMask: 'identities/proto-01/shirt-mask.png', w: 384, h: 384 },
    face: { full: 'identities/proto-01/face.webp', match: 'identities/proto-01/face-match.webp', tone: '#50392f', layout: 'athlete-skin-v1' },
    // The fitted head: weights of the athlete base's face targets (they replace the face part of the
    // recipe; build and height stay his own). The heritage, lip and nose values were held at the
    // photo's (a three-quarter view says little about depth); the rest is the fit.
    head: { base: 'models/athletes/athlete.glb', morphs: { headWide: 0.531, chinWide: 0.141, chinOut: 0.29, jawStrong: 0.539, cheekHigh: 0.245, noseWide: 0.45, noseShort: 0.489, mouthWide: 0.8, lipsFull: 0.45, eyesBig: 1.069, eyesWide: 0.451, afr: 0.6, older: 0.355 }, fitErrorPx: 6.05, fitImagePx: 768 },
    hair: { style: 'buzz', col: 0, onTexture: true },   // short curls on a fade: the cut is in the face texture, with a close crop over it
    beard: 'none',                                     // his chin beard is in the face texture
    skin: { index: 6, eyes: 0 },
    anim: { gait: null },                              // his own run (from his id), as for every player
  },
};
const LAYOUT = 'athlete-skin-v1';                     // the athlete base's skin atlas: a face texture must match it

module.exports = { PACKS, LAYOUT };
