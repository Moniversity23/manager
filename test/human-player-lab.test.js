import { describe, expect, it, vi } from 'vitest';
import { appearanceFor } from '../public/dev/human-pipeline-lab/appearance.js';
import { HumanAnimationController } from '../public/dev/human-pipeline-lab/controller.js';

describe('isolated human player lab', () => {
  it('creates stable appearance identities with supported player look fields', () => {
    const first = appearanceFor('player-17');
    expect(appearanceFor('player-17')).toEqual(first);
    expect(appearanceFor('player-18')).not.toEqual(first);
    expect(first.heightCm).toBeGreaterThanOrEqual(170);
    expect(first.heightCm).toBeLessThan(193);
    expect(first.face.shape).toMatch(/^(square|round|diamond|heart|long|oval)$/);
  });

  it('selects available gaits, scales clip speed and crossfades one-shot actions', () => {
    const view = {
      clips: ['idle', 'walk', 'jogShort', 'run', 'sprintRun', 'sprintFull', 'passA'],
      transitionClip: vi.fn(), setSpeed: vi.fn(),
    };
    const controller = new HumanAnimationController(view);
    expect(controller.setLocomotion(0).clip).toBe('idle');
    expect(controller.setLocomotion(2).clip).toBe('jogShort');
    expect(view.transitionClip).toHaveBeenLastCalledWith('jogShort', 0.24);
    expect(controller.setFatigue(0.5).clip).toBe('jogShort');
    expect(controller.playAction('passA')).toBe(true);
    expect(view.transitionClip).toHaveBeenLastCalledWith('passA', 0.24, { loop: false });
    expect(controller.playAction('dribble')).toBe(false);
  });
});
