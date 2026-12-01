// Small, isolated state driver for the human-pipeline lab. The production match continues to use
// its existing simulation-driven animation controller.
const GAITS = [
  { min: 0.15, max: 1.25, key: 'walk', pace: 1.0 },
  { min: 1.25, max: 2.35, key: 'jogShort', pace: 1.8 },
  { min: 2.35, max: 3.55, key: 'run', pace: 2.8 },
  { min: 3.55, max: 5.35, key: 'sprintRun', pace: 4.1 },
  { min: 5.35, max: Infinity, key: 'sprintFull', pace: 5.5 },
];

export class HumanAnimationController {
  constructor(view, { crossfade = 0.24 } = {}) {
    this.view = view;
    this.clips = new Set(view.clips || []);
    this.crossfade = crossfade;
    this.fatigue = 0;
    this.speed = 0;
    this.current = null;
  }

  has(clip) { return this.clips.has(clip); }

  setLocomotion(speed) {
    this.speed = Math.max(0, Number(speed) || 0);
    const gait = this.speed < 0.15 ? { key: 'idle', pace: 1 } : GAITS.find(g => this.speed < g.max) || GAITS[GAITS.length - 1];
    const key = this.has(gait.key) ? gait.key : this.has(gait.key === 'idle' ? 'idle2' : 'jog') ? (gait.key === 'idle' ? 'idle2' : 'jog') : 'idle';
    if (key !== this.current) {
      this.view.transitionClip(key, this.crossfade);
      this.current = key;
    }
    const fatigueScale = 1 - this.fatigue * 0.12;
    this.view.setSpeed(this.speed < 0.15 ? 1 : Math.min(1.65, Math.max(0.72, this.speed / gait.pace)) * fatigueScale);
    return { clip: key, speed: this.speed, fatigue: this.fatigue };
  }

  setFatigue(value) {
    this.fatigue = Math.max(0, Math.min(1, Number(value) || 0));
    return this.setLocomotion(this.speed);
  }

  playAction(key) {
    if (!this.has(key)) return false;
    this.view.transitionClip(key, this.crossfade, { loop: false });
    this.current = key;
    return true;
  }

  reset() {
    this.current = null;
    return this.setLocomotion(0);
  }
}

