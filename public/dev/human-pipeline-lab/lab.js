import { athleteLab, createStudioView, LAB_SQUAD } from '../../match3d.js';
import { appearanceFor } from './appearance.js';
import { HumanAnimationController } from './controller.js';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const params = new URLSearchParams(location.search);
let view = null, controller = null, squadLab = null, mode = params.get('mode') === '22' ? 'squad' : 'prototype', lookIndex = 1;
let frameSamples = [], previousFrame = 0, animationFrame = 0;
const clipLabel = key => key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());

function sampleFrame(now) {
  if (previousFrame) {
    frameSamples.push(now - previousFrame);
    if (frameSamples.length > 90) frameSamples.shift();
  }
  previousFrame = now;
  if (frameSamples.length > 8) {
    const sum = frameSamples.reduce((a, b) => a + b, 0);
    const sorted = frameSamples.slice().sort((a, b) => a - b);
    $('fps').textContent = `${(frameSamples.length * 1000 / sum).toFixed(0)} avg`;
    $('frame-time').textContent = `${sorted[Math.floor(sorted.length * 0.95)].toFixed(1)} ms p95`;
  }
  animationFrame = requestAnimationFrame(sampleFrame);
}

function updateRendererInfo() {
  try {
    if (mode === 'prototype' && view) {
      const q = view.info();
      $('players').textContent = '1'; $('triangles').textContent = q.triangles.toLocaleString();
      $('calls').textContent = q.drawCalls; $('clip-state').textContent = controller?.current || 'idle';
      $('rig-state').textContent = q.bones;
      $('body-status').textContent = view.body ? `${view.body.label} · ${Math.round(view.body.bytes / 1024)} KB` : 'loading athlete';
    } else if (mode === 'squad' && squadLab) {
      const q = squadLab.info();
      $('players').textContent = '22'; $('triangles').textContent = q.triangles.toLocaleString(); $('calls').textContent = q.calls;
      $('clip-state').textContent = $('squad-clip').selectedOptions[0]?.textContent || 'jog'; $('rig-state').textContent = '66 bones';
    }
  } catch (error) { $('status').textContent = `Renderer metrics unavailable: ${error.message}`; }
  setTimeout(updateRendererInfo, 900);
}

function create22Looks() {
  const styles = ['crop', 'afro', 'fade', 'curly', 'swept', 'twists', 'buzz', 'long', 'mohawk', 'bald'];
  const beards = ['none', 'stubble', 'goatee', 'full', 'moustache', 'chin strap'];
  return Array.from({ length: 22 }, (_, i) => {
    const base = LAB_SQUAD[i % LAB_SQUAD.length];
    const look = appearanceFor(`matchday-squad-${i + 1}`);
    look.skin = (i * 3 + base.look.skin) % 8;
    look.hairStyle = styles[(i * 7 + 2) % styles.length];
    look.beardStyle = beards[(i * 5 + 1) % beards.length];
    look.heightCm = 169 + ((i * 11) % 25); look.build = 4 + ((i * 7) % 10);
    return { name: `Prototype ${String(i + 1).padStart(2, '0')}`, gk: i === 0 || i === 11, look };
  });
}

async function load22() {
  if (squadLab) { squadLab.dispose(); squadLab = null; }
  if (view) { view.dispose(); view = null; controller = null; }
  $('loading').classList.remove('hidden'); $('loading').textContent = 'Loading 22 match-level athletes…';
  $('scene-label').textContent = '22 PLAYERS · MATCH DETAIL';
  try {
    squadLab = await athleteLab(viewport, { view: 'match', classic: false, clip: $('squad-clip').value, squad: create22Looks(), lod: 'match', timeoutMs: 180000 });
    $('status').textContent = '22 skinned athletes loaded; renderer counters are live.';
    $('loading').classList.add('hidden'); updateRendererInfo();
    const footSpeed = Number(params.get('feet'));
    if ([1, 2.5, 4, 6.5].includes(footSpeed)) { $('foot-speed').value = String(footSpeed); setTimeout(measureFeet, 100); }
  } catch (error) {
    $('loading').classList.add('hidden'); $('status').innerHTML = `<span class="error">Could not load squad: ${error.message}</span>`;
    console.error(error);
  }
}

async function loadPrototype() {
  if (squadLab) { squadLab.dispose(); squadLab = null; }
  viewport.replaceChildren();
  $('loading').classList.remove('hidden'); $('loading').textContent = 'Loading the human prototype…';
  $('scene-label').textContent = 'SINGLE PLAYER · FULL DETAIL';
  try {
    if (!view) view = await createStudioView(viewport, { quality: 'high', bodies: true });
    controller = new HumanAnimationController(view);
    const identity = `prototype-${String(lookIndex).padStart(2, '0')}`;
    view.setLook(appearanceFor(identity));
    controller.reset();
    const actions = view.clips.filter(key => /pass|shoot|kick|tackle|slide|header|jump|receive|chest|dive|catch|punch|pick|throw|fall|getUp|call|cel|turn|stumble/i.test(key));
    $('action').replaceChildren(...actions.map(key => new Option(clipLabel(key), key)));
    $('status').textContent = `${view.clips.length} source and derived clips · appearance ${identity} is deterministic.`;
    $('loading').classList.add('hidden'); updateRendererInfo();
  } catch (error) {
    $('loading').classList.add('hidden'); $('status').innerHTML = `<span class="error">Could not load prototype: ${error.message}</span>`;
    console.error(error);
  }
}

function selectMode(next) {
  if (mode === next && (next === 'prototype' ? !!view : !!squadLab)) return;
  mode = next;
  $('tab-prototype').classList.toggle('active', next === 'prototype');
  $('tab-squad').classList.toggle('active', next === 'squad');
  $('prototype-controls').classList.toggle('hidden', next !== 'prototype');
  $('squad-controls').classList.toggle('hidden', next !== 'squad');
  if (next === 'prototype') loadPrototype(); else load22();
}

$('tab-prototype').addEventListener('click', () => selectMode('prototype'));
$('tab-squad').addEventListener('click', () => selectMode('squad'));
$('new-look').addEventListener('click', () => {
  lookIndex = lookIndex >= 99 ? 1 : lookIndex + 1;
  const identity = `prototype-${String(lookIndex).padStart(2, '0')}`;
  $('identity-label').textContent = identity;
  view?.setLook(appearanceFor(identity));
});
$('face-focus').addEventListener('click', () => view?.focus('face'));
$('speed').addEventListener('input', event => {
  const speed = Number(event.target.value);
  $('speed-value').textContent = speed.toFixed(1);
  const state = controller?.setLocomotion(speed);
  if (state) $('clip-state').textContent = state.clip;
});
$('fatigue').addEventListener('input', event => {
  const fatigue = Number(event.target.value);
  $('fatigue-value').textContent = String(fatigue);
  controller?.setFatigue(fatigue / 100);
});
$('play-action').addEventListener('click', () => {
  const key = $('action').value;
  if (controller?.playAction(key)) $('clip-state').textContent = key;
});
$('reset-motion').addEventListener('click', () => {
  $('speed').value = '0'; $('speed-value').textContent = '0.0'; controller?.reset();
});
$('export').addEventListener('click', async () => {
  if (!view) return;
  $('status').textContent = 'Preparing the skinned GLB and animation clips…';
  try {
    const buffer = await view.exportGLB({ schemaVersion: 1, source: 'human-pipeline-lab', identity: $('identity-label').textContent });
    const url = URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${$('identity-label').textContent}-gaffer-athlete.glb` });
    a.click(); URL.revokeObjectURL(url);
    $('status').textContent = 'Prototype GLB exported to the browser downloads folder.';
  } catch (error) { $('status').textContent = `GLB export failed: ${error.message}`; console.error(error); }
});
$('load-squad').addEventListener('click', load22);
$('apply-squad-clip').addEventListener('click', () => {
  if (!squadLab) return;
  squadLab.setClip($('squad-clip').value);
  $('clip-state').textContent = $('squad-clip').value;
});
function measureFeet() {
  if (!squadLab) return;
  const speed = Number($('foot-speed').value);
  $('foot-report').textContent = 'Sampling planted boots through the match locomotion driver…';
  setTimeout(() => {
    try {
      const result = squadLab.runTest(speed, 2, 1 / 60);
      $('foot-report').textContent = `Mean of 22 players @ ${speed} m/s\nPlanted-foot speed: ${result.slideMs.toFixed(3)} m/s\nForward drift: ${result.driftMs.toFixed(3)} m/s\nPlanted share: ${(result.plantedShare * 100).toFixed(1)}%\nCadence: ${result.stepsPerMin.toFixed(1)} steps/min\nLean: ${result.leanDeg.toFixed(1)}°\nMethod: game animation driver; in-place sample; first second excluded.`;
    } catch (error) { $('foot-report').textContent = `Diagnostic failed: ${error.message}`; }
  }, 40);
}
$('measure-feet').addEventListener('click', measureFeet);

requestAnimationFrame(sampleFrame);
if (mode === 'squad') {
  $('tab-prototype').classList.remove('active'); $('tab-squad').classList.add('active');
  $('prototype-controls').classList.add('hidden'); $('squad-controls').classList.remove('hidden');
  load22();
} else loadPrototype();
window.addEventListener('pagehide', () => {
  cancelAnimationFrame(animationFrame);
  if (view) view.dispose(); if (squadLab) squadLab.dispose();
});

