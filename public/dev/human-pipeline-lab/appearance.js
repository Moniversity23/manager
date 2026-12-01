// Deterministic experiment-only appearance presets. These are deliberately separate from saved
// careers and Player Studio profiles; the same identity key always produces the same look.
const HAIR = ['crop', 'buzz', 'afro', 'curly', 'swept', 'long', 'mohawk', 'bald', 'fade', 'twists'];
const BEARD = ['none', 'stubble', 'goatee', 'full', 'moustache', 'chin strap'];
const SHAPE = ['square', 'round', 'diamond', 'heart', 'long', 'oval'];

function seedNumber(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function appearanceFor(identity = 'human-lab-01') {
  let h = seedNumber(identity) || 1;
  const random = () => {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
  const unit = () => +random().toFixed(3);
  const seed = seedNumber(`face:${identity}`);
  return {
    skin: Math.floor(random() * 8), hairStyle: HAIR[Math.floor(random() * HAIR.length)],
    hairCol: Math.floor(random() * 6), beardStyle: BEARD[Math.floor(random() * BEARD.length)],
    head: Math.floor(random() * 4), eyes: Math.floor(random() * 4), brows: Math.floor(random() * 4),
    heightCm: 170 + Math.floor(random() * 23), build: 4 + Math.floor(random() * 9), age: 19 + Math.floor(random() * 17),
    faceSeed: seed, grey: 0,
    face: { shape: SHAPE[Math.floor(random() * SHAPE.length)], jaw: unit(), chin: unit(), cheek: unit(), brow: unit(), nose: unit(), noseLen: unit(), lip: unit(), eye: unit(), ear: unit(), muscle: 0.38 + unit() * 0.3 },
  };
}

