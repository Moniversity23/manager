import { createPremiumViewer } from './premium-viewer.js';

const $ = id => document.getElementById(id);
const viewer = createPremiumViewer($('viewport'));
let timing = [], prev = 0;
function frame(now) {
  if (prev) { timing.push(now - prev); if (timing.length > 90) timing.shift(); }
  prev = now;
  if (timing.length > 8) {
    const ordered = timing.slice().sort((a, b) => a - b);
    $('fps').textContent = (timing.length * 1000 / timing.reduce((a, b) => a + b, 0)).toFixed(1);
    $('frame-time').textContent = `${ordered[Math.floor(ordered.length * 0.95)].toFixed(1)} ms`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

async function openModel(source) {
  $('status').textContent = 'Reading the 32 MB GLB, skeleton and embedded animations…';
  try {
    const report = await viewer.load(source);
    $('rig').textContent = `${report.joints} joints`;
    $('triangles').textContent = report.triangles.toLocaleString();
    $('calls').textContent = report.drawCalls;
    $('tracks').textContent = `${report.clips} clips · ${report.tracks.toLocaleString()} tracks`;
    $('clip').replaceChildren(...report.clipNames.map(name => new Option(name, name)));
    $('clip').disabled = false; $('play').disabled = false; $('face').disabled = false; $('speed').disabled = false;
    for (const button of document.querySelectorAll('[data-clip]')) button.disabled = false;
    $('status').textContent = `${report.height.toFixed(2)} m model loaded. ${report.clips} source clips retained; no animation retargeting applied.`;
    const requested = new URLSearchParams(location.search).get('clip');
    const start = requested && (report.aliases[requested] || report.clipNames.find(name => name.toLowerCase() === requested.toLowerCase()));
    const initial = start || report.aliases.idle || report.clipNames[0];
    $('animation-label').textContent = `Animation · ${initial}`;
    viewer.transitionClip(initial, 0, { loop: !/(shoot|pass|tackle|dive|receive|recover)/i.test(initial) });
  } catch (error) {
    $('status').textContent = `Candidate could not be loaded: ${error.message}`;
    console.error(error);
  }
}

$('load-local').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', event => { const file = event.target.files?.[0]; if (file) openModel(file); });
$('play').addEventListener('click', () => { viewer.transitionClip($('clip').value, 0.25, { loop: false }); $('animation-label').textContent = `Animation · ${$('clip').value}`; });
$('face').addEventListener('click', () => viewer.focusFace());
$('speed').addEventListener('input', event => { const speed = Number(event.target.value); viewer.setSpeed(speed); $('rate').textContent = `${speed.toFixed(2)}×`; });
document.querySelectorAll('[data-clip]').forEach(button => button.addEventListener('click', () => {
  const target = viewer.findClip(button.dataset.clip);
  if (!target) { $('status').textContent = `No exact source clip named “${button.dataset.clip}”. Choose the closest available clip from the full list.`; return; }
  $('clip').value = target; viewer.transitionClip(target, 0.25, { loop: !/(Shoot|Pass|tackle|dive|Receive|recover)/i.test(target) });
  $('animation-label').textContent = `Animation · ${target}`;
}));

const params = new URLSearchParams(location.search);
if (params.get('local') === '1') openModel('/dev/human-pipeline-lab/local-assets/Kofi_Mensah.glb');
window.addEventListener('pagehide', () => viewer.dispose());

