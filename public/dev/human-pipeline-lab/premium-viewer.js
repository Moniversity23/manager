import * as THREE from '../../vendor/three.module.min.js';
import { GLTFLoader } from '../../vendor/jsm/loaders/GLTFLoader.js';

const ALIASES = {
  idle: /^Idle$/i, walk: /^Walk$/i, jogShort: /^Run$/i, run: /^Run$/i,
  sprintRun: /^Sprint$/i, sprintFull: /^Sprint$/i, passA: /^Pass \(straight\)$/i,
  shoot: /^Shoot \(football\)$/i, receive: /^Receive ball \(inside foot\)$/i,
  tackleA: /^Standing tackle$/i, slideA: /^Slide tackle$/i,
  gkDiveL: /^Goalkeeper dive left$/i, fall: /^Fall$/i, getUp: /^Get up \(from back\)$/i,
};

export function createPremiumViewer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x111a17);
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x29392f, 1.3));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.3); key.position.set(3.5, 7, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbcd7ff, 1.2); rim.position.set(-4, 4, -3); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.1, 48), new THREE.MeshStandardMaterial({ color: 0x26362e, roughness: 0.93 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 100); camera.position.set(0, 1.6, 5.2); camera.lookAt(0, 0.95, 0);
  const loader = new GLTFLoader(); let root = null, mixer = null, clips = [], byName = new Map(), actions = new Map(), active = null, timer = 0, speed = 1, animation = 0, running = true;
  const resize = () => { const w = container.clientWidth || 720, h = container.clientHeight || 600; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);
  let yaw = 0, drag = null;
  renderer.domElement.addEventListener('pointerdown', e => { drag = { x: e.clientX, yaw }; renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener('pointermove', e => { if (drag && root) { yaw = drag.yaw + (e.clientX - drag.x) * 0.009; root.rotation.y = yaw; } });
  renderer.domElement.addEventListener('pointerup', () => { drag = null; });
  renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); camera.position.z = Math.max(1.2, Math.min(12, camera.position.z * (e.deltaY > 0 ? 1.08 : 0.92))); }, { passive: false });
  let last = performance.now();
  const draw = now => { if (!running) return; const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; if (mixer) mixer.update(dt); renderer.render(scene, camera); animation = requestAnimationFrame(draw); };
  animation = requestAnimationFrame(draw);

  async function load(source) {
    const gltf = source instanceof File ? await loader.parseAsync(await source.arrayBuffer(), '') : await loader.loadAsync(source);
    if (root) { scene.remove(root); mixer?.stopAllAction(); }
    root = gltf.scene; root.traverse(object => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; } });
    const bounds = new THREE.Box3().setFromObject(root), size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
    root.position.x -= center.x; root.position.z -= center.z; root.position.y -= bounds.min.y; root.rotation.y = yaw;
    scene.add(root); camera.position.set(size.y * 0.05, size.y * 0.62, size.y * 2.55); camera.lookAt(0, size.y * 0.53, 0);
    clips = gltf.animations || []; byName = new Map(clips.map(c => [c.name, c])); mixer = new THREE.AnimationMixer(root); actions.clear();
    for (const clip of clips) actions.set(clip.name, mixer.clipAction(clip));
    const jointNames = new Set(); let meshes = 0, triangles = 0;
    root.traverse(object => { if (object.isSkinnedMesh) { meshes++; for (const bone of object.skeleton.bones) jointNames.add(bone.name); } if (object.isMesh) { const g = object.geometry; triangles += g.index ? g.index.count / 3 : g.attributes.position.count / 3; } });
    const aliases = {};
    for (const [alias, pattern] of Object.entries(ALIASES)) aliases[alias] = clips.find(c => pattern.test(c.name))?.name || null;
    return { height: size.y, joints: jointNames.size, meshes, triangles: Math.round(triangles), drawCalls: renderer.info.render.calls, clips: clips.length, tracks: clips.reduce((sum, c) => sum + c.tracks.length, 0), clipNames: clips.map(c => c.name), aliases };
  }

  function transitionClip(name, seconds = 0.24, { loop = true } = {}) {
    const clip = byName.get(name); if (!clip || !mixer) return false;
    const next = actions.get(name), duration = Math.max(0, Math.min(1, Number(seconds) || 0)), token = ++timer;
    for (const [key2, action] of actions) { action.stopFading(); if (key2 !== name && action.enabled && action.getEffectiveWeight() > 0) action.fadeOut(duration); }
    next.enabled = true; next.reset(); next.timeScale = speed; next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1); next.clampWhenFinished = !loop; next.setEffectiveWeight(0); next.play(); next.fadeIn(duration); active = next;
    if (duration === 0) { for (const [key2, action] of actions) if (key2 !== name) { action.stop(); action.enabled = false; } next.setEffectiveWeight(1); }
    else setTimeout(() => { if (token !== timer || !root) return; for (const [key2, action] of actions) if (key2 !== name) { action.stop(); action.enabled = false; } next.setEffectiveWeight(1); }, duration * 1000 + 40);
    return true;
  }
  return {
    load, transitionClip,
    findClip(name) { return byName.has(name) ? name : null; },
    setSpeed(value) { speed = Math.max(0.1, Math.min(2, Number(value) || 1)); if (active) active.timeScale = speed; },
    focusFace() { if (!root) return; const b = new THREE.Box3().setFromObject(root), h = b.max.y - b.min.y; camera.position.set(0, h * 0.88, h * 0.45); camera.lookAt(0, h * 0.88, 0); },
    dispose() { running = false; timer++; cancelAnimationFrame(animation); removeEventListener('resize', resize); renderer.dispose(); renderer.domElement.remove(); },
  };
}

