// The football clips taken from Ara 3D Gen are retargeted onto the Gaffer's skeleton
// (scripts/anim/retarget.js). These tests prove the transfer on the clips that actually ship.
import { describe, it, expect } from 'vitest';
const THREE = require('three');
const path = require('path');
const RT = require('../scripts/anim/retarget.js');
const { readGLB } = require('../scripts/anim/glb.js');
const SRC = require('../assets/animations/source/ara3dgen/football-clips.json');
const SHIPPED = require('../public/models/footballer-anims.json');

let target = null;
const rig = async () => target || (target = RT.restFromGLB((await readGLB(path.join(__dirname, '..', 'assets', 'animations', 'source', 'mesh2motion', 'model.glb'))).json));

describe('Ara 3D Gen clips on the Gaffer skeleton', () => {
  it('every source joint has a counterpart in the Gaffer skeleton', async () => {
    const tgt = await rig();
    const missing = Object.keys(SRC.rest).filter(n => !RT.MIXAMO_TO_M2M[n] || !tgt[RT.MIXAMO_TO_M2M[n]]);
    expect(missing).toEqual([]);
    expect(Object.keys(SRC.rest)).toHaveLength(65);
  });

  it('every shipped clip only animates joints of the Gaffer skeleton', async () => {
    const tgt = await rig();
    const ara = Object.values(SHIPPED.clips).filter(c => c.src === 'ara');
    expect(ara.length).toBe(Object.keys(SRC.clips).length);
    for (const c of ara) for (const t of c.tracks) expect(tgt[t.name.split('.')[0]], `${c.name}: ${t.name}`).toBeTruthy();
  });

  it('each shipped clip moves every limb within 1° of the source animation, frame by frame', async () => {
    const tgt = await rig();
    for (const [key, c] of Object.entries(SRC.clips)) {
      const r = RT.checkClip(SRC.rest, c, tgt, SHIPPED.clips[key]);
      expect(r.worst, key).toBeLessThan(1);
    }
  });

  it('kicks reach the ball in front of the body at their contact time', async () => {
    const tgt = await rig();
    for (const key of ['shoot', 'passA', 'passIn', 'tackleA']) {
      const json = SHIPPED.clips[key];
      expect(json.contact, key).toBeGreaterThan(0);
      const bones = {}, order = [];
      const seen = new Set(), visit = n => { if (seen.has(n)) return; if (tgt[n].parent) visit(tgt[n].parent); seen.add(n); order.push(n); };
      Object.keys(tgt).forEach(visit);
      for (const n of order) { const b = new THREE.Bone(); b.name = n; b.position.fromArray(tgt[n].t); b.quaternion.fromArray(tgt[n].r); bones[n] = b; if (tgt[n].parent) bones[tgt[n].parent].add(b); }
      const root = new THREE.Group(); root.add(bones.root);
      const mixer = new THREE.AnimationMixer(root);
      const act = mixer.clipAction(THREE.AnimationClip.parse(json)); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
      mixer.setTime(json.contact); root.updateMatrixWorld(true);
      const foot = new THREE.Vector3().setFromMatrixPosition(bones.ball_r.matrixWorld), hips = new THREE.Vector3().setFromMatrixPosition(bones.pelvis.matrixWorld);
      expect(foot.z - hips.z, `${key}: kicking foot ahead of the hips`).toBeGreaterThan(0.05);
      expect(foot.y, `${key}: kicking foot near the ground`).toBeLessThan(0.45);
    }
  });

  // The turns on the spot: the build takes the turn out of the hips (RT.stripTurn) and ships it as a
  // curve the game adds to the player's facing. Replayed that way, every limb follows the recording
  // (the test above runs checkClip with the curve on the whole player); here, the angles are right,
  // the hips no longer turn inside the figure, the feet are on the grass, and he steps round: a
  // planted toe barely moves. The first and last 0.12 s blend from and back to a standing pose, in
  // the source too (both feet shift there), so the slip is measured in the steps between.
  it('turns on the spot: the turn is on the whole player, at its named angle, and he steps round on planted feet', async () => {
    const tgt = await rig();
    const order = []; const seen = new Set(), visit = n => { if (seen.has(n)) return; if (tgt[n].parent) visit(tgt[n].parent); seen.add(n); order.push(n); };
    Object.keys(tgt).forEach(visit);
    const idleFloor = RT.toeFloor(SHIPPED.clips.idle, tgt);
    for (const [key, deg] of [['turnL45', 45], ['turnL90', 90], ['turnR45', -45], ['turnR90', -90]]) {
      const json = SHIPPED.clips[key];
      expect(json && json.turn, key).toBeTruthy();
      expect(json.turn.deg).toBe(deg);
      expect(Math.abs(THREE.MathUtils.radToDeg(json.turn.yaw.at(-1)) - deg), key).toBeLessThan(1);
      expect(json.turn.yaw[0]).toBe(0);
      expect(Math.abs(RT.toeFloor(json, tgt) - idleFloor), `${key}: feet as low as standing`).toBeLessThan(0.005);
      const bones = {};
      for (const n of order) { const b = new THREE.Bone(); b.name = n; b.position.fromArray(tgt[n].t); b.quaternion.fromArray(tgt[n].r); bones[n] = b; if (tgt[n].parent) bones[tgt[n].parent].add(b); }
      const root = new THREE.Group(); root.add(bones.root);
      const mixer = new THREE.AnimationMixer(root);
      const act = mixer.clipAction(THREE.AnimationClip.parse(json)); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
      const fwd = () => { const v = new THREE.Vector3(0, 0, 1).applyQuaternion(bones.pelvis.getWorldQuaternion(new THREE.Quaternion())); return Math.atan2(v.x, v.z); };
      let hipsTurn = 0, yaw0 = null; const F = [], N = 120;
      for (let f = 0; f <= N; f++) {
        const t = json.duration * f / N;
        mixer.setTime(t);
        root.quaternion.identity(); root.updateMatrixWorld(true);
        const a = fwd(); if (yaw0 == null) yaw0 = a;
        hipsTurn = Math.max(hipsTurn, Math.abs(THREE.MathUtils.radToDeg(Math.atan2(Math.sin(a - yaw0), Math.cos(a - yaw0)))));
        root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), RT.turnAt(json.turn, t)); root.updateMatrixWorld(true);
        F.push({ t, feet: ['ball_l', 'ball_r'].map(n => new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld)) });
      }
      const lo = [0, 1].map(s => Math.min(...F.map(x => x.feet[s].y))), slip = []; let stepping = 0, plantedSteps = 0;
      for (let i = 1; i < F.length; i++) {
        if (F[i].t <= 0.12 || F[i].t >= json.duration - 0.12) continue;
        stepping++; let any = false;
        for (let s = 0; s < 2; s++) {
          if (F[i].feet[s].y > lo[s] + 0.02 || F[i - 1].feet[s].y > lo[s] + 0.02) continue;
          any = true; slip.push(Math.hypot(F[i].feet[s].x - F[i - 1].feet[s].x, F[i].feet[s].z - F[i - 1].feet[s].z) / (F[i].t - F[i - 1].t));
        }
        if (any) plantedSteps++;
      }
      slip.sort((a, b) => a - b);
      expect(hipsTurn, `${key}: the hips turn inside the figure by at most a few degrees`).toBeLessThan(12);
      expect(plantedSteps / stepping, `${key}: a foot is on the grass through the turn`).toBeGreaterThan(0.95);
      expect(slip[Math.floor(slip.length / 2)], `${key}: a planted toe, median speed`).toBeLessThan(0.25);
      expect(slip[Math.floor((slip.length - 1) * 0.9)], `${key}: a planted toe, 90th percentile`).toBeLessThan(0.5);
    }
  });

  it('the build keeps the original Mesh2Motion clips and adds the new ones under their own names', () => {
    for (const k of ['idle', 'walk', 'jog', 'sprint', 'kickFront', 'kickSide', 'diveL', 'diveR', 'celFist']) expect(SHIPPED.clips[k], k).toBeTruthy();
    for (const k of ['shoot', 'passIn', 'receive', 'chestCtl', 'headerA', 'tackleA', 'gkCatch', 'gkPunch', 'gkDiveL', 'gkLowR', 'throwIn', 'celJump']) {
      expect(SHIPPED.clips[k], k).toBeTruthy();
      expect(SHIPPED.clips[k].src).toBe('ara');
    }
    expect(SHIPPED.source).toMatch(/Ara 3D Gen/);
  });
});
