// The Gaffer — 3D match view (three.js, vendored in /vendor so it works offline).
// Renders the same match state as the 2D view (players and ball on a 0–1 pitch, ball height z)
// in a daylight stadium. Players are jointed figures (hips, knees, shoulders, elbows) with shirt
// numbers, driven by a small pose system: stride-matched running, kicking, slide tackles, keeper
// dives, goal celebrations and dejection. Effects: ball trail, turf spray, confetti, camera
// flashes in the crowd, scrolling LED boards, net bulge, goal camera shake. Four cameras.
// createView() throws if WebGL is unavailable; the caller falls back to 2D.
import * as THREE from './vendor/three.module.min.js';

const L = 105, W = 68;                  // pitch size in metres
const PX = 120, PZ = 80;                // grass area incl. run-off
const S = 1.2;                          // players are drawn a little larger than life so they read on a phone
const BALL_R = 0.19;   // about 1.7× a real ball (0.11 m): it reads at match distance; the outline and glow do the rest
const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;

// s: canvas pixels per metre. The TV camera's long lens shows the grass larger than the old
// pitch-side camera did, so the high-quality pitch is drawn at 14 px/m (9 on phones).
function pitchTexture(s = 9) {
  const cw = PX * s, ch = PZ * s;
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  const bands = 18;
  for (let i = 0; i < bands; i++) { g.fillStyle = i % 2 ? '#3fa34d' : '#368f43'; g.fillRect(i * cw / bands, 0, cw / bands + 1, ch); }
  // Cross-cut mowing and grass grain
  for (let j = 0; j < 10; j++) { if (j % 2) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, j * ch / 10, cw, ch / 10); } }
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const k = s / 9;
  for (let i = 0; i < 9000 * k * k; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,40,0,.10)' : 'rgba(210,255,190,.07)'; g.fillRect(rnd() * cw, rnd() * ch, (2 + rnd() * 3) * k, 2 * k); }
  const x0 = (PX - L) / 2 * s, z0 = (PZ - W) / 2 * s, m = v => v * s;
  // Worn turf in the goal mouths and the centre spot
  for (const wx of [x0 + m(3), x0 + m(L - 3), x0 + m(L / 2)]) { const gr = g.createRadialGradient(wx, z0 + m(W / 2), 0, wx, z0 + m(W / 2), m(6)); gr.addColorStop(0, 'rgba(120,110,60,.22)'); gr.addColorStop(1, 'rgba(120,110,60,0)'); g.fillStyle = gr; g.fillRect(wx - m(6), z0 + m(W / 2 - 6), m(12), m(12)); }
  g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 0.16 * s; g.fillStyle = 'rgba(255,255,255,.95)';
  g.strokeRect(x0, z0, m(L), m(W));
  g.beginPath(); g.moveTo(x0 + m(L / 2), z0); g.lineTo(x0 + m(L / 2), z0 + m(W)); g.stroke();
  g.beginPath(); g.arc(x0 + m(L / 2), z0 + m(W / 2), m(9.15), 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(x0 + m(L / 2), z0 + m(W / 2), m(0.3), 0, Math.PI * 2); g.fill();
  for (const side of [0, 1]) {
    const gx = side ? x0 + m(L) : x0, dir = side ? -1 : 1;
    const box = (d, w) => g.strokeRect(side ? gx - m(d) : gx, z0 + m(W / 2 - w / 2), m(d), m(w));
    box(16.5, 40.3); box(5.5, 18.32);
    g.beginPath(); g.arc(gx + dir * m(11), z0 + m(W / 2), m(0.3), 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(gx + dir * m(11), z0 + m(W / 2), m(9.15), side ? Math.PI - 0.93 : -0.93, side ? Math.PI + 0.93 : 0.93); g.stroke();
  }
  for (const [cx, cz] of [[x0, z0], [x0 + m(L), z0], [x0, z0 + m(W)], [x0 + m(L), z0 + m(W)]]) { g.beginPath(); g.arc(cx, cz, m(1), 0, Math.PI * 2); g.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Grass detail for the high-quality pitch: a small tiling texture of blades and clumps (mean 0.5),
// multiplied over the pitch so it never looks like a flat painted sheet, whatever the zoom.
function grassDetailTexture() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, n, n);
  let seed = 29; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Soft clumps, wrapped at the edges so the tile repeats without seams
  for (let i = 0; i < 70; i++) {
    const x = rnd() * n, y = rnd() * n, r = 10 + rnd() * 26, v = rnd() < 0.5 ? 0 : 255, a = 0.05 + rnd() * 0.07;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(${v},${v},${v},${a})`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  // Blades: short strokes, lighter tips and darker roots
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * n, y = rnd() * n, len = 2 + rnd() * 5, ang = -Math.PI / 2 + (rnd() - 0.5) * 0.9, v = rnd() < 0.5 ? 70 : 190;
    g.strokeStyle = `rgba(${v},${v},${v},${0.18 + rnd() * 0.2})`; g.lineWidth = 0.7 + rnd() * 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// The high-quality pitch material: physically based grass (rough, no shine) with the detail above at
// two scales, and mowing stripes that brighten or darken with the camera's direction along the
// cut, as real stripes do: each band is mown from touchline to touchline, the next one back, so the
// blades lean towards or away from the main-stand camera and the stripes read strongest on TV.
function pitchMaterial(map) {
  const detail = grassDetailTexture();
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.94, metalness: 0 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDetail = { value: detail };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrassW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGrassW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nvarying vec3 vGrassW;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float gd = texture2D(uDetail, vGrassW.xz * 0.45).r * 0.65 + texture2D(uDetail, vGrassW.xz * 0.061).r * 0.35;
        diffuseColor.rgb *= 0.78 + 0.44 * gd;
        float band = mod(floor((vGrassW.x + ${(PX / 2).toFixed(1)}) / ${(PX / 18).toFixed(4)}), 2.0) * 2.0 - 1.0;
        vec3 toCam = normalize(cameraPosition - vGrassW);
        diffuseColor.rgb *= 1.0 + 0.07 * band * toCam.z;`);
  };
  mat.customProgramCacheKey = () => 'pitch-grass';
  return mat;
}

function netTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2;
  for (let i = 0; i <= 64; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 4);
  return t;
}

// The sky dome: its colour from the zenith down to a hazy horizon, with clouds (tufts of fair-weather
// cumulus on a clear day, a low grey deck in rain or snow, long streaks in the wind), the sun's
// glow where the sun is, and stars on a clear night. Drawn once per match (a few milliseconds).
function skyTexture(night, weather = 'clear', sunDir = null, seed = 1) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rain = weather === 'rain', snow = weather === 'snow', wind = weather === 'wind', grey = rain || snow;
  const gr = g.createLinearGradient(0, 0, 0, H / 2);
  if (night) { gr.addColorStop(0, '#02040a'); gr.addColorStop(0.7, '#0a1730'); gr.addColorStop(1, grey ? '#2a3546' : '#1a2c4a'); }
  else if (rain) { gr.addColorStop(0, '#5d6874'); gr.addColorStop(0.7, '#86929e'); gr.addColorStop(1, '#9aa7b4'); }
  else if (snow) { gr.addColorStop(0, '#9aa4b0'); gr.addColorStop(0.7, '#c4ccd6'); gr.addColorStop(1, '#d9e0e8'); }
  else { gr.addColorStop(0, '#1d58bd'); gr.addColorStop(0.55, '#4a8fe2'); gr.addColorStop(0.86, '#93c4f3'); gr.addColorStop(1, '#bfe0fb'); }
  g.fillStyle = gr; g.fillRect(0, 0, W, H / 2);
  g.fillStyle = night ? (grey ? '#2a3546' : '#1a2c4a') : rain ? '#9aa7b4' : snow ? '#d9e0e8' : '#bfe0fb'; g.fillRect(0, H / 2, W, H / 2);
  // Value noise, tiled around the dome (its x wraps), summed over octaves.
  let sd = (seed * 9301 + 49297) % 233280 || 1;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const N = 128, lat = new Float32Array(N * 64); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
  const sm = t => t * t * (3 - 2 * t);
  const noise = (x, y, P = 64) => {                    // (x wraps every P cells: P × the octave's scale = one turn of the dome)
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi), x0 = ((xi % P) + P) % P, x1 = (x0 + 1) % P;
    const a = lat[((yi & 63) * N) + x0], b = lat[((yi & 63) * N) + x1], c2 = lat[(((yi + 1) & 63) * N) + x0], d = lat[(((yi + 1) & 63) * N) + x1];
    return a + (b - a) * xf + (c2 - a) * yf + (a - b - c2 + d) * xf * yf;
  };
  const img = g.getImageData(0, 0, W, H / 2), px = img.data;
  const cells = wind ? 8 : 16, sy = 16 / H * (wind ? 3.2 : 1.6);              // lattice cells once round the dome (first octave)
  const cover = grey ? 0.25 : wind ? 0.5 : 0.56, soft = grey ? 0.5 : 0.16;
  const sun = !night && !grey && sunDir ? sunDir : null;
  const cloudLit = night ? [52, 62, 84] : grey ? [176, 182, 190] : [255, 255, 255], cloudDark = night ? [16, 22, 36] : grey ? [96, 104, 114] : [178, 192, 212];
  for (let y = 0; y < H / 2; y++) {
    const el = 1 - y / (H / 2);                          // 1 at the zenith, 0 at the horizon
    const persp = 1 + (1 - el) * 2.2;                   // clouds bunch up towards the horizon
    for (let x = 0; x < W; x++) {
      const u = x / W * cells, v = y * sy * persp;
      let n = 0, amp = 0.5, f = 1;
      for (let o = 0; o < 4; o++) { n += amp * noise(u * f + o * 5, v * f + o * 9.1, cells * f); amp *= 0.5; f *= 2; }
      let dens = Math.max(0, Math.min(1, (n - cover) / soft));
      dens *= Math.min(1, el * 6) * (grey ? 1 : 0.92);     // thinning into the haze at the horizon
      const i = (y * W + x) * 4;
      // Lit tops, darker bases: the noise a little higher up decides how much cloud lies above.
      const above = noise(u + 3, (v - 0.35) + 1.7, cells), shade = Math.max(0, Math.min(1, 0.55 + (n - above) * 1.4));
      const cr = cloudDark[0] + (cloudLit[0] - cloudDark[0]) * shade, cg = cloudDark[1] + (cloudLit[1] - cloudDark[1]) * shade, cb = cloudDark[2] + (cloudLit[2] - cloudDark[2]) * shade;
      px[i] += (cr - px[i]) * dens; px[i + 1] += (cg - px[i + 1]) * dens; px[i + 2] += (cb - px[i + 2]) * dens;
      if (night && !grey && dens < 0.2 && rnd() > 0.9985) { const b2 = 150 + rnd() * 105; px[i] = px[i + 1] = px[i + 2] = b2; }   // stars
    }
  }
  g.putImageData(img, 0, 0);
  if (sun) {
    // The sun's glow (the disc itself is off camera above the stands).
    const phi = Math.atan2(sun.z, -sun.x), sx2 = ((phi / (Math.PI * 2)) % 1 + 1) % 1 * W;
    const elv = Math.atan2(sun.y, Math.hypot(sun.x, sun.z)), sy2 = (0.5 - elv / Math.PI) * H;
    for (const ox of [-W, 0, W]) {
      const rg = g.createRadialGradient(sx2 + ox, sy2, 2, sx2 + ox, sy2, 170);
      rg.addColorStop(0, 'rgba(255,250,232,0.95)'); rg.addColorStop(0.08, 'rgba(255,244,214,0.6)'); rg.addColorStop(1, 'rgba(255,236,200,0)');
      g.fillStyle = rg; g.fillRect(sx2 + ox - 170, sy2 - 170, 340, 340);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function ballTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#14171c';
  const patch = (x, y, rx, ry) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; const px = x + Math.cos(a) * rx, py = y + Math.sin(a) * ry; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); g.fill(); };
  for (let i = 0; i < 5; i++) patch(26 + i * 51, 64, 13, 13);
  for (let i = 0; i < 4; i++) { patch(32 + i * 64, 28, 20, 10); patch(i * 64, 100, 20, 10); }
  patch(256, 100, 20, 10);
  g.fillRect(0, 0, 256, 5); g.fillRect(0, 123, 256, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Shirt texture wrapped round the chest: front at u = 0.25, back (with the number) at u = 0.75.
function shirtTexture(hue, pattern, number, keeper) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  const main = keeper || `hsl(${hue},78%,48%)`, dark = keeper ? 'rgba(0,0,0,.25)' : `hsl(${hue},80%,30%)`;
  g.fillStyle = main; g.fillRect(0, 0, 128, 64);
  if (!keeper) {
    if (pattern === 1) { g.fillStyle = '#f4f4f4'; for (let x = 0; x < 128; x += 16) g.fillRect(x + 4, 0, 8, 64); }
    else if (pattern === 2) { g.fillStyle = dark; for (let y = 10; y < 64; y += 18) g.fillRect(0, y, 128, 8); }
    else if (pattern === 3) { g.fillStyle = dark; g.fillRect(0, 0, 128, 14); g.fillStyle = '#f4f4f4'; g.fillRect(0, 14, 128, 3); }
  }
  g.fillStyle = dark; g.fillRect(0, 60, 128, 4);
  g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 0, 128, 3);            // collar
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (number != null) {
    g.font = 'bold 34px Arial, sans-serif'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = '#fff';
    g.strokeText(String(number), 96, 34); g.fillText(String(number), 96, 34);
    g.font = 'bold 13px Arial, sans-serif'; g.lineWidth = 3;
    g.strokeText(String(number), 42, 20); g.fillText(String(number), 42, 20);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(20, 30, 24, 4);       // sponsor bar on the chest
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildGoal(scene, side) {
  const x = side * L / 2, gw = 7.32, gh = 2.44, depth = 2.2;
  const post = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const cyl = (len) => new THREE.CylinderGeometry(0.07, 0.07, len, 10);
  for (const z of [-gw / 2, gw / 2]) { const m = new THREE.Mesh(cyl(gh), post); m.position.set(x, gh / 2, z); m.castShadow = true; scene.add(m); }
  const bar = new THREE.Mesh(cyl(gw), post); bar.rotation.x = Math.PI / 2; bar.position.set(x, gh, 0); bar.castShadow = true; scene.add(bar);
  // The net hangs from a group anchored on the goal line, so scaling the group stretches it backwards.
  const net = new THREE.Group(); net.position.set(x, 0, 0); scene.add(net);
  const netMat = new THREE.MeshBasicMaterial({ map: netTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), netMat); back.position.set(side * depth, gh / 2, 0); back.rotation.y = Math.PI / 2; net.add(back);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(depth, gw), netMat); top.rotation.x = Math.PI / 2; top.position.set(side * depth / 2, gh, 0); net.add(top);
  for (const z of [-gw / 2, gw / 2]) { const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, gh), netMat); sideNet.position.set(side * depth / 2, gh / 2, z); net.add(sideNet); }
  return net;
}

// The ground: its size follows the club's capacity — a small ground has low terraces and open
// ends, a mid-sized one covered stands, a big one a second tier — and the crowd fills it to the
// expected attendance. The design (roof colour) is fixed per club by its name.
function groundDesign(ground = {}) {
  const cap = ground.capacity || 20000;
  const size = cap < 9000 ? 'small' : cap < 32000 ? 'mid' : 'big';
  let h = 7; for (const c of String(ground.name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { size, fill: Math.max(0.15, Math.min(1, (ground.attendance || cap * 0.7) / cap)), roof: [0xdfe6ee, 0x3a4250, 0x9aa6b4][h % 3], seed: (h % 1000) + 7 };
}
// One spectator, seated: shoulders and torso (tinted per fan by the instance colour) and a head (skin,
// chosen per fan in the shader). aPart marks the head's vertices.
function fanGeometry() {
  const torso = new THREE.BoxGeometry(0.5, 0.58, 0.3).toNonIndexed(); torso.translate(0, -0.11, 0);
  const head = new THREE.IcosahedronGeometry(0.135, 0); head.translate(0, 0.33, 0.02);
  const parts = [[torso, 0], [head, 1]];
  const n = parts.reduce((a, [g]) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), part = new Float32Array(n);
  let o = 0;
  for (const [g, k] of parts) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nrm.set(g.attributes.normal.array, o * 3); part.fill(k, o, o + c);
    o += c; g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  return geo;
}
// The stand's outer wall: vertical cladding panels with a glazed band and a club-coloured stripe,
// one tile per 12 m (u), the whole height in v.
function facadeTexture(hue) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#7a8594'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) { g.fillStyle = x % 32 ? '#808b9a' : '#737e8d'; g.fillRect(x, 0, 15, 256); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 15, 0, 1, 256); }
  g.fillStyle = `hsl(${hue},55%,34%)`; g.fillRect(0, 14, 256, 18);             // the club's stripe under the roofline
  g.fillStyle = '#26303d'; g.fillRect(0, 60, 256, 36);                           // the glazed concourse band
  for (let x = 0; x < 256; x += 32) { g.fillStyle = 'rgba(150,190,230,.35)'; g.fillRect(x + 3, 63, 26, 30); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 4, 64, 10, 28); }
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 230, 256, 26);                 // grime at the foot
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}
// What lies beyond the ground: a ring of trees and a town's rooftops and towers, in silhouette,
// fading into the haze (the fog does the rest).
function skylineTexture(night, seed = 1) {
  const W = 2048, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  let sd = seed % 2147483646 + 1; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const far = night ? '#1d2a40' : '#8ea3b8', mid = night ? '#141d2c' : '#6d7f8e', tree = night ? '#0d1410' : '#3f5a3c';
  // Distant towers.
  for (let x = 0; x < W;) { const w = 18 + r() * 50, h = 40 + r() * (r() > 0.85 ? 150 : 70); g.fillStyle = far; g.fillRect(x, H - h, w, h);
    if (night) for (let wy = H - h + 6; wy < H - 30; wy += 9) for (let wx = x + 4; wx < x + w - 4; wx += 7) if (r() > 0.72) { g.fillStyle = 'rgba(255,214,140,.55)'; g.fillRect(wx, wy, 3, 4); }
    x += w + r() * 30; }
  // Nearer roofs.
  for (let x = 0; x < W;) { const w = 30 + r() * 70, h = 26 + r() * 40; g.fillStyle = mid; g.fillRect(x, H - h, w, h);
    g.beginPath(); g.moveTo(x - 4, H - h); g.lineTo(x + w / 2, H - h - 10 - r() * 10); g.lineTo(x + w + 4, H - h); g.fill(); x += w + r() * 12; }
  // A line of trees in front.
  g.fillStyle = tree;
  for (let x = -20; x < W + 20; x += 9 + r() * 10) { const rr = 10 + r() * 14; g.beginPath(); g.arc(x, H - 14 - r() * 10, rr, 0, Math.PI * 2); g.fill(); }
  g.fillRect(0, H - 18, W, 18);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}
// The land round the ground, seen from the cameras up in the stands: rough grass with clumps of
// trees, streets and rooftops further out, car parks by the ground. 1 px = 1.2 m.
function landTexture(night, snow, seed = 1) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  let sd = seed % 2147483646 + 1; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const tone = (d, l) => snow ? `hsl(210,8%,${Math.min(96, 80 + l)}%)` : night ? `hsl(${d},18%,${Math.max(4, l * 0.22)}%)` : `hsl(${d},28%,${l}%)`;
  g.fillStyle = tone(95, 34); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { g.fillStyle = tone(80 + r() * 30, 28 + r() * 12); g.globalAlpha = 0.35; g.beginPath(); g.arc(r() * S, r() * S, 8 + r() * 40, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
  const mid = S / 2, keep = (x, y) => Math.abs(x - mid) < 120 && Math.abs(y - mid) < 110;      // the ground itself
  // Streets in a loose grid, with blocks of houses between them beyond the park.
  g.strokeStyle = snow ? '#c9cfd6' : night ? '#202326' : '#8f8f8a'; g.lineWidth = 5;
  for (let k = 0; k < 9; k++) { const y = 40 + k * 118 + r() * 30; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (r() - 0.5) * 60); g.stroke(); const x = 40 + k * 118 + r() * 30; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 60, S); g.stroke(); }
  for (let i = 0; i < 1400; i++) {
    const x = r() * S, y = r() * S, d = Math.hypot(x - mid, y - mid); if (d < 230 || keep(x, y)) continue;
    const w = 6 + r() * 12, h = 6 + r() * 10, roof = [night ? '#2a2420' : '#9b5a43', night ? '#26292e' : '#6d7380', night ? '#2e2b27' : '#b7a58c'][(r() * 3) | 0];
    g.fillStyle = snow ? '#eef1f4' : roof; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + w, y + 2, 2, h);
  }
  // Car parks by the ground.
  for (const [x, y] of [[mid - 200, mid - 150], [mid + 140, mid + 120]]) { g.fillStyle = snow ? '#dfe3e8' : night ? '#1a1c1f' : '#77797a'; g.fillRect(x, y, 70, 46); for (let k = 0; k < 40; k++) { g.fillStyle = `hsl(${r() * 360},40%,${night ? 12 : 30 + r() * 40}%)`; g.fillRect(x + 4 + (k % 10) * 6.6, y + 4 + ((k / 10) | 0) * 11, 4, 7); } }
  // Tree clumps.
  for (let i = 0; i < 260; i++) {
    const cx = r() * S, cy = r() * S; if (keep(cx, cy)) continue;
    for (let j = 0; j < 6; j++) { g.fillStyle = snow ? `hsl(150,10%,${60 + r() * 20}%)` : tone(110 + r() * 20, 18 + r() * 10); g.beginPath(); g.arc(cx + (r() - 0.5) * 22, cy + (r() - 0.5) * 22, 3 + r() * 6, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// Roof sheeting: ribs running front to back.
function roofTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const g = c.getContext('2d');
  for (let x = 0; x < 64; x++) { const k = 0.82 + 0.18 * Math.cos(x / 64 * Math.PI * 8); g.fillStyle = `rgb(${255 * k | 0},${255 * k | 0},${255 * k | 0})`; g.fillRect(x, 0, 1, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Plastic seats for the stands' rows: one seat per tile (the geometry's u runs in seats).
function seatTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#3c3f44'; g.fillRect(0, 0, 64, 64);                       // the concrete between and behind the seats
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(7, 6, 50, 34, 9); g.fill();   // seat back
  g.fillStyle = '#d9d9d9'; g.fillRect(9, 40, 46, 12);                     // the seat
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(9, 52, 46, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
// A row of seats as a box whose texture repeats once per seat along it.
function rowGeometry(w, h, d, seatW) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / seatW);
  return g;
}
function buildStands(scene, homeHue, awayHue, low, ground, pbr = false) {
  const design = groundDesign(ground);
  // Physically based on high quality (they take the stadium's sky light), plain lit colours on phones.
  const M = o => (pbr ? new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, ...o }) : new THREE.MeshLambertMaterial(o));
  const concrete = M({ color: 0x55606f });
  const seatCol = new THREE.Color().setHSL(homeHue / 360, 0.5, pbr ? 0.34 : 0.27);
  const seatMat = pbr ? M({ color: seatCol, map: seatTexture(), roughness: 0.5 }) : M({ color: seatCol });   // rows of seats in the club's colour
  const wall = M({ color: new THREE.Color().setHSL(homeHue / 360, 0.6, 0.32) });
  const roofTex = roofTexture(); roofTex.repeat.set(30, 1);
  const roofMat = pbr ? M({ color: design.roof, map: roofTex, roughness: 0.55, metalness: 0.25 }) : M({ color: design.roof, map: roofTex });
  const fasciaMat = M({ color: 0x1b2230 });
  const facadeTex = facadeTexture(homeHue), facadeFor = w => { const t = facadeTex.clone(); t.repeat.set(Math.max(1, Math.round(w / 12)), 1); t.needsUpdate = true; return M({ color: 0xffffff, map: t }); };
  const tiersFor = (end) => design.size === 'small' ? (end ? 3 : 5) : design.size === 'mid' ? (end ? 6 : 8) : 9;
  const stands = [
    { cx: 0, cz: -(PZ / 2 + 9), w: PX + 10, rot: 0 }, { cx: 0, cz: PZ / 2 + 9, w: PX + 10, rot: Math.PI },
    { cx: -(PX / 2 + 9), cz: 0, w: PZ, rot: Math.PI / 2 }, { cx: PX / 2 + 9, cz: 0, w: PZ, rot: -Math.PI / 2 },
  ];
  const seats = [];
  // High quality: every tier is two rows of seats 0.62 m apart (a real stand's spacing), so a full
  // ground is a wall of people; otherwise one coarse row per tier with fans further apart.
  const fine = !low, gap = fine ? 0.62 : low ? 1.5 : 1.1, rows = fine ? 2 : 1;
  for (const st of stands) {
    const grp = new THREE.Group(); grp.position.set(st.cx, 0, st.cz); grp.rotation.y = st.rot; scene.add(grp);
    const front = new THREE.Mesh(new THREE.BoxGeometry(st.w, 1.3, 0.3), wall); front.position.set(0, 0.65, 8.1); grp.add(front);
    const end = Math.abs(st.rot) === Math.PI / 2, tiers = tiersFor(end);
    const rowGeo = rowGeometry(st.w, 1.2 / rows, 2 / rows, 0.62);
    for (let tier = 0; tier < tiers; tier++) {
      for (let r = 0; r < rows; r++) {
        const h = 1.2 / rows, d = 2 / rows, y = tier * 1.2 + r * h, z = 8 - tier * 2 - r * d;
        const step = new THREE.Mesh(rowGeo, tier % 4 === 3 && rows === 1 ? concrete : seatMat);   // (coarse rows: a gangway every fourth)
        step.position.set(0, y + h / 2, z - d / 2);
        grp.add(step);
        for (let i = -st.w / 2 + 1; i < st.w / 2 - 1; i += gap) seats.push({ grp, x: i, y: y + h + 0.4, z: z - d * 0.55 });
      }
    }
    const top = 0.6 + tiers * 1.2;
    const back = new THREE.Mesh(new THREE.BoxGeometry(st.w, top + 2.6, 0.5), [concrete, concrete, concrete, concrete, concrete, facadeFor(st.w)]); back.position.set(0, (top + 2.6) / 2, 7 - tiers * 2 - 1.2); grp.add(back);   // (its outer face, -z, is the facade)
    // A big ground has an upper tier above the side stands.
    if (design.size === 'big' && !end) {
      const upGeo = rowGeometry(st.w, 1.3 / rows, 2 / rows, 0.62);
      for (let tier = 0; tier < 5; tier++) {
        for (let r = 0; r < rows; r++) {
          const h = 1.3 / rows, d = 2 / rows, y = top + 2.6 + tier * 1.3 + r * h, z = -7 - tier * 2 - r * d;
          const step = new THREE.Mesh(upGeo, seatMat);
          step.position.set(0, y + h / 2, z - d / 2);
          grp.add(step);
          if (!low) for (let i = -st.w / 2 + 1; i < st.w / 2 - 1; i += gap * 1.15) seats.push({ grp, x: i, y: y + h + 0.4, z: z - d * 0.55 });
        }
      }
    }
    // Roofs: none over a small ground's ends; the main stand (where the TV camera sits) has none in
    // shot. A roof sits high enough for the TV gantry to see the back rows under it, and has a
    // dark fascia along its front edge.
    const roofY = design.size === 'big' && !end ? top + 11.5 : top + 3.6;
    if ((st.cz <= 0 || st.rot !== Math.PI) && !(design.size === 'small' && end)) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(st.w, 0.4, 17), roofMat); roof.position.set(0, roofY, -2 - (design.size === 'big' && !end ? 6 : 0)); roof.rotation.x = 0.06; grp.add(roof);
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(st.w, 1.2, 0.3), fasciaMat); fascia.position.set(0, -0.35, 8.45); roof.add(fascia);
    }
  }
  // The corners between the stands: closed in, clad like the stands' outer walls, so the ground
  // reads as one bowl rather than four stands with gaps.
  {
    const ts = tiersFor(false), te = tiersFor(true);
    const sideBack = PZ / 2 + 9 - 7 + ts * 2 + 1.45, endBack = PX / 2 + 9 - 7 + te * 2 + 1.45;
    const x0 = PX / 2 + 5, z0 = PZ / 2 - 0.5, w = endBack - x0, d = sideBack - z0, h = 0.6 + Math.min(ts, te) * 1.2 + 2.6;
    if (w > 0.5 && d > 0.5) {
      const clad = facadeFor(Math.max(w, d));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [clad, clad, concrete, concrete, clad, clad]);
        blk.position.set(sx * (x0 + w / 2), h / 2, sz * (z0 + d / 2)); scene.add(blk);
      }
    }
  }
  // Fill to the expected attendance (the same seats stay empty for the whole match).
  { let sd = design.seed; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; for (let i = seats.length - 1; i >= 0; i--) if (r() > design.fill) seats.splice(i, 1); }
  // Crowd: two instanced meshes (alternate fans) so they can bounce out of step.
  // Every fan has a team (home, away or neutral), a rhythm and an energy level; the shader below
  // moves each one: home fans jump with their arms up when their team scores, the other side's
  // fans slump, everyone rises as a chance builds, and now and then a wave goes round the ground.
  const fan = fanGeometry();
  const crowdU = { uTime: { value: 0 }, uMood: { value: new THREE.Vector2(0, 0) }, uTension: { value: 0 }, uWave: { value: -1 } };
  const fanMat = pbr ? new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 }) : new THREE.MeshLambertMaterial();
  fanMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, crowdU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFan;\nattribute float aPart;\nvarying float vPart;\nvarying vec3 vSkin;\nuniform float uTime;\nuniform vec2 uMood;\nuniform float uTension;\nuniform float uWave;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPart = aPart;
        float skr = fract(aFan.x * 7.31 + aFan.z * 3.7);
        vSkin = skr < 0.3 ? vec3(0.74, 0.5, 0.36) : skr < 0.55 ? vec3(0.45, 0.27, 0.16) : skr < 0.82 ? vec3(0.2, 0.11, 0.065) : vec3(0.1, 0.055, 0.035);
        float mood = aFan.y < 0.25 ? uMood.x : aFan.y > 0.75 ? uMood.y : 0.25 * (uMood.x + uMood.y);
        float joy = max(mood, 0.0) * aFan.z, gloom = max(-mood, 0.0);
        float hop = max(0.0, sin(uTime * (3.0 + 4.5 * joy) + aFan.x * 6.2832));
        float waveAmt = 0.0;
        #ifdef USE_INSTANCING
        if (uWave >= 0.0) {
          float ang = atan(instanceMatrix[3].z, instanceMatrix[3].x);
          float front = mod(uWave * 1.4, 6.2832) - 3.1416;
          float d = abs(mod(ang - front + 3.1416, 6.2832) - 3.1416);
          waveAmt = smoothstep(0.55, 0.0, d);
        }
        #endif
        transformed.y *= 1.0 + 0.35 * joy + 0.3 * waveAmt;
        transformed.y += hop * (0.02 + 0.09 * uTension * aFan.z + 0.45 * joy) + 0.28 * waveAmt - 0.13 * gloom;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart;\nvarying vec3 vSkin;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vPart > 0.5) diffuseColor.rgb = vSkin;');
  };
  fanMat.customProgramCacheKey = () => 'crowd-fan';
  const half = [Math.max(1, Math.ceil(seats.length / 2)), Math.max(1, Math.floor(seats.length / 2))];
  const crowds = [new THREE.InstancedMesh(fan, fanMat, half[0]), new THREE.InstancedMesh(fan.clone(), fanMat, half[1])];
  const fanAttr = [new Float32Array(half[0] * 3), new Float32Array(half[1] * 3)];
  const m = new THREE.Matrix4(), col = new THREE.Color(), v = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0);
  // A real crowd reads dark with patches of the club's colours: shirts and scarves, jackets, a
  // few white tops. The physically based stands get the muted mix; the phone crowd stays brighter.
  const palette = [new THREE.Color().setHSL(homeHue / 360, 0.75, 0.5), new THREE.Color().setHSL(awayHue / 360, 0.75, 0.48), new THREE.Color(0xe6e6e6), new THREE.Color(0x3a4050), new THREE.Color(0x8a6a4c), new THREE.Color(0x1c2028)];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const flashSpots = [];
  seats.forEach((s, i) => {
    s.grp.updateMatrixWorld(true);
    v.set(s.x + (rnd() - 0.5) * 0.3, s.y, s.z).applyMatrix4(s.grp.matrixWorld);
    q.setFromAxisAngle(yAxis, s.grp.rotation.y + (rnd() - 0.5) * 0.5);    // facing the pitch, give or take
    const size = 0.92 + rnd() * 0.16; sc.set(size, size, size);
    m.compose(v, q, sc);
    crowds[i % 2].setMatrixAt(i >> 1, m);
    const r = rnd(), dark = pbr && rnd() < 0.42;
    col.copy(palette[dark ? (rnd() < 0.6 ? 5 : 3) : r < 0.45 ? 0 : r < 0.6 ? 1 : r < 0.8 ? 2 : r < 0.93 ? 3 : 4]).multiplyScalar(pbr ? 0.5 + rnd() * 0.38 : 0.75 + rnd() * 0.4);
    crowds[i % 2].setColorAt(i >> 1, col);
    const fa = fanAttr[i % 2], j = (i >> 1) * 3;
    fa[j] = rnd(); fa[j + 1] = r < 0.45 ? 0 : r < 0.6 ? 1 : 0.5; fa[j + 2] = 0.55 + rnd() * 0.45;   // rhythm, team, energy
    if (i % 7 === 0) flashSpots.push(v.x, v.y + 0.7, v.z);
  });
  crowds.forEach((c, k) => { c.geometry.setAttribute('aFan', new THREE.InstancedBufferAttribute(fanAttr[k], 3)); c.instanceMatrix.needsUpdate = true; c.frustumCulled = false; scene.add(c); });
  return { crowds, flashSpots, crowdU };
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.18, 'rgba(255,248,215,.75)'); gr.addColorStop(0.45, 'rgba(255,240,190,.18)'); gr.addColorStop(1, 'rgba(255,240,190,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Four floodlight towers. At night each one lights the pitch (and casts its own shadow under every
// player, the X of shadows you see at a floodlit match) and wears a glowing halo.
const TOWERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * (PX / 2 + 16), 36, z * (PZ / 2 + 16)]);
function buildFloodlights(scene, night) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xb9c2ce });
  const lamp = new THREE.MeshBasicMaterial({ color: night ? 0xffffff : 0xfffbe8 });
  const glow = night ? new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff6dc, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }) : null;
  for (const [px, py, pz] of TOWERS) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 36, 8), mat); pole.position.set(px, 18, pz); scene.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(6, 3.4, 0.6), lamp); head.position.set(px, py, pz); head.lookAt(0, 0, 0); scene.add(head);
    if (glow) {
      const sp = new THREE.Sprite(glow); sp.scale.set(34, 34, 1); sp.position.set(px * 0.985, py, pz * 0.985); scene.add(sp);
      const l = new THREE.DirectionalLight(0xfff4e0, 0.62); l.position.set(px, py + 6, pz); scene.add(l);
    }
  }
}

function boardTexture(words) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 64;
  const g = c.getContext('2d');
  const cols = ['#0b3d91', '#b3122a', '#0c7a43', '#5a2ea6', '#101418', '#c77800'];
  const n = 8, w = c.width / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[i % cols.length]; g.fillRect(i * w, 0, w, 64);
    g.fillStyle = '#fff'; g.font = 'bold 32px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(words[i % words.length] || '').toUpperCase().slice(0, 16), i * w + w / 2, 34, w - 16);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
  return t;
}

// LED advertising boards around the pitch (they scroll): the shirt sponsor and both clubs.
function buildBoards(scene, words) {
  const mat = new THREE.MeshBasicMaterial({ map: boardTexture(words) });
  const far = new THREE.Mesh(new THREE.PlaneGeometry(L + 6, 1.15), mat); far.position.set(0, 0.58, -(W / 2 + 4)); scene.add(far);
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W / 2 - 8, 1.15), mat);
      m.position.set(side * (L / 2 + 4.5), 0.58, z * (W / 4 + 3)); m.rotation.y = -side * Math.PI / 2; scene.add(m);
    }
  }
  return mat;
}

function buildCornerFlags(scene) {
  const pole = new THREE.MeshLambertMaterial({ color: 0xffffff }), cloth = new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide });
  const flags = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 6), pole); p.position.set(x * L / 2, 0.8, z * W / 2); scene.add(p);
    const fg = new THREE.PlaneGeometry(0.5, 0.34); fg.translate(0.25, 0, 0);
    const f = new THREE.Mesh(fg, cloth); f.position.set(x * L / 2, 1.42, z * W / 2); scene.add(f); flags.push(f);
  }
  return flags;
}

// Face painted on the head sphere (the front of the head is at u = 0.5).
// Palettes shared with the portraits in index.html (keep them in step).
const SKIN_PAL = ['#f6d7c3', '#ecc0a0', '#dca67f', '#c98d62', '#ad724a', '#8d5636', '#6c3f26', '#4a2a19'];
const HAIR_PAL = ['#16110d', '#3a2618', '#5c3b22', '#8a6237', '#d8b46a', '#a8481f'];
const EYE_PAL = ['#3b2416', '#5a3a1e', '#3f6f8f', '#4f7a45'];
const greyed = (hex, g) => new THREE.Color(hex).lerp(new THREE.Color('#b9b4ad'), Math.min(1, g || 0));

// Face painted on the head sphere (the front of the head is at u = 0.5).
// ── Faces and bodies ──────────────────────────────────────────────────────────────────────────────
// Every player has a face of his own: skull proportions, jaw, chin, cheekbones, brow, nose, eyes,
// lips and ears; and a body of his own: shoulders, chest, waist, arms, legs and muscle. A Player
// Studio profile sets them (public/appearance.js); otherwise they come from a hash of his player id
// — the same face every match, never random.
const FACE_SHAPE = { oval: [0.97, 1.18, 0.86], round: [1.0, 1.1, 0.94], square: [0.99, 1.13, 0.92], long: [0.95, 1.25, 0.83], diamond: [0.96, 1.18, 0.85], heart: [0.96, 1.15, 0.88] };
// Where the features sit (unit sphere, y up): the eyes at mid-height, as on an adult face. The 3D
// features and the painted face both use these, so they always line up.
const FY = { brow: 0.25, eye: 0.08, bridge: 0.14, nostril: -0.2, tip: -0.15, lipUp: -0.41, mouth: -0.455, lipLow: -0.5 };
const texY = y => 128 * Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI;      // unit height → row of the face texture
const LEGACY_SHAPE = ['oval', 'long', 'square', 'diamond'];
function hash32(n) { let h = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489909) >>> 0; return (h ^ (h >>> 16)) >>> 0; }
function faceOf(lk) {
  const seed = lk ? (lk.faceSeed ?? ((lk.skin || 0) * 131 + (lk.head || 0) * 37 + (lk.eyes || 0) * 11 + (lk.brows || 0) * 7 + (lk.build || 0) * 3 + (lk.heightCm || 180))) : 1;
  let h = hash32(seed + 7); const r = () => { h = hash32(h + 1); return h / 4294967296; };
  const f = { shape: LEGACY_SHAPE[(lk && lk.head) || 0] || 'oval', jaw: 0.3 + r() * 0.5, chin: 0.3 + r() * 0.45, cheek: 0.3 + r() * 0.5, brow: 0.35 + r() * 0.4,
    nose: 0.3 + r() * 0.5, ear: 0.4 + r() * 0.3, lip: 0.35 + r() * 0.4, eye: 0.4 + r() * 0.3, hairline: 0.4 + r() * 0.3 };
  return lk && lk.face ? { ...f, ...lk.face } : f;
}
function bodyOf(lk) {
  const b = lk ? (lk.build ?? 7) / 15 : 0.5;
  const base = { shoulders: 0.35 + b * 0.35, chest: 0.4 + b * 0.25, waist: 0.45 + b * 0.15, arms: 0.5, legs: 0.5, muscle: 0.3 + b * 0.45 };
  return lk && lk.body ? { ...base, ...lk.body } : base;
}
const q10 = v => (typeof v === 'number' ? Math.round(v * 10) : v);

// The skull: a sphere sculpted into a head — taller than wide, the lower face narrowing to the jaw,
// a chin, cheekbones, a brow ridge and eye sockets. Cached per shape (a squad shares a handful).
const HEAD_CACHE = new Map();
function headGeometry(face) {
  const key = [face.shape, face.jaw, face.chin, face.cheek, face.brow].map(q10).join('|');
  let g = HEAD_CACHE.get(key); if (g) return g;
  g = new THREE.SphereGeometry(0.115, 30, 24);
  const sc = FACE_SHAPE[face.shape] || FACE_SHAPE.oval, P = g.attributes.position, v = new THREE.Vector3();
  const jawW = 0.68 + face.jaw * 0.24;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).divideScalar(0.115);
    let { x, y, z } = v;
    if (y < 0) {                                                                                  // cheeks → jawline → chin
      const d = -y, w = d < 0.45 ? 1 - 0.07 * (d / 0.45) : d < 0.85 ? 0.93 + (jawW - 0.93) * ((d - 0.45) / 0.4) : jawW + (0.45 - jawW) * Math.min(1, (d - 0.85) / 0.15);
      z *= w; if (x > 0) z *= 1 - 0.08 * Math.min(1, d) * x; y *= 1.06;
    }
    if (y < -0.5 && x > 0.2) { const t = Math.min(1, (-y - 0.5) / 0.45) * (x - 0.2) / 0.8; x += t * (0.05 + face.chin * 0.1); y -= t * 0.04 * face.chin; }   // chin
    { const t = Math.exp(-((y + 0.06) ** 2) / 0.02) * Math.max(0, x); z *= 1 + t * (face.cheek - 0.4) * 0.12; }                 // cheekbones
    if (x > 0.55 && y > 0.1 && y < 0.4) { const t = Math.exp(-((y - 0.22) ** 2) / 0.005) * (x - 0.55) / 0.45; x += t * (0.025 + face.brow * 0.035); }   // brow
    { const dz = Math.abs(z) - 0.3, dy = y - 0.08; const t = Math.exp(-(dz * dz + dy * dy) / 0.01) * Math.max(0, x - 0.6) / 0.4; x -= t * 0.045; }   // eye sockets
    if (y > 0.05 && y < 0.35 && x > 0.4) { const t = Math.exp(-(z * z) / 0.002) * Math.exp(-((y - 0.16) ** 2) / 0.008); x += t * 0.015; }   // bridge of the nose
    if (x < -0.1 && y > -0.2) x *= 1.04;                                                                                         // back of the skull
    if (y < -0.9) y = -0.9 + (y + 0.9) * 0.5;
    P.setXYZ(i, x * 0.115 * sc[0], y * 0.115 * sc[1], z * 0.115 * sc[2]);
  }
  g.computeVertexNormals();
  HEAD_CACHE.set(key, g);
  return g;
}
// Where a feature sits on the skull: unit coordinates (x forward, y up, z side) → head units.
function onHead(face, x, y, z) { const sc = FACE_SHAPE[face.shape] || FACE_SHAPE.oval; return new THREE.Vector3(x * 0.115 * sc[0], y * 0.115 * sc[1], z * 0.115 * sc[2]); }

// A nose: a narrow bridge running down to a rounded tip, the wings wider and forward at the bottom.
// Origin at the top of the bridge, +X forward, about 4.5 cm long.
function noseGeometry() {
  const g = new THREE.SphereGeometry(0.0125, 16, 12), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) / 0.0125, y = P.getY(i) / 0.0125, z = P.getZ(i) / 0.0125;
    const t = (1 - y) / 2;                                   // 0 at the bridge, 1 at the tip
    const nx = x * (0.32 + 0.6 * t) + t * t * 1.25 - 0.1;    // the tip stands out, the bridge sits flat
    const ny = y * 1.8;
    const nz = z * (0.42 + 0.7 * t);
    P.setXYZ(i, nx * 0.0125, ny * 0.0125 - 0.0225, nz * 0.0125);
  }
  g.computeVertexNormals();
  return g;
}

// Hair with strands (a tiling texture) instead of a plastic shell.
const HAIR_TEX = new Map();
function hairTexture(hex) {
  let t = HAIR_TEX.get(hex); if (t) return t;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'), base = new THREE.Color(hex);
  g.fillStyle = `#${base.getHexString()}`; g.fillRect(0, 0, 64, 64);
  let sd = 0; for (const ch of hex) sd = (sd * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < 260; i++) {
    const k = 0.7 + r() * 0.6, col = base.clone().multiplyScalar(k);
    g.strokeStyle = `#${col.getHexString()}`; g.globalAlpha = 0.55; g.lineWidth = 0.6 + r() * 0.8;
    const x = r() * 64, y = r() * 64; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + 6 + r() * 8); g.stroke();
  }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  HAIR_TEX.set(hex, t);
  return t;
}

// The face painted on the skull: skin with light and shade, eye sockets, lashes, brows drawn hair by
// hair, the nose's shading and nostrils, lips, and stubble or beard. Painted eyes are kept for when
// the 3D eyes are hidden at a distance. k = 2 draws it at double resolution for close-ups.
function faceTexture(skin, eye = EYE_PAL[0], brows = 1, beard = 'none', beardHex = '#16110d', o = {}) {
  const k = o.k || 1, lip = o.lip ?? 0.5;
  const c = document.createElement('canvas'); c.width = 256 * k; c.height = 128 * k;
  const g = c.getContext('2d'); g.scale(k, k);
  const base = new THREE.Color(skin), dark = base.clone().multiplyScalar(0.62), mid = base.clone().multiplyScalar(0.82), lite = base.clone().lerp(new THREE.Color(0xffffff), 0.16);
  const hx = col => `#${col.getHexString()}`;
  const lum = base.r * 0.3 + base.g * 0.59 + base.b * 0.11;
  g.fillStyle = hx(base); g.fillRect(0, 0, 256, 128);
  // Light on the forehead, nose and cheeks; a little shade under the jaw.
  const gr = g.createRadialGradient(128, 52, 6, 128, 62, 54); gr.addColorStop(0, hx(lite)); gr.addColorStop(1, hx(base));
  g.fillStyle = gr; g.fillRect(70, 8, 116, 112);
  // Warmth in the cheeks (stronger on lighter skin).
  for (const dx of [-30, 30]) { const sg = g.createRadialGradient(128 + dx, 72, 2, 128 + dx, 72, 17); sg.addColorStop(0, `rgba(190,80,70,${(0.16 * lum).toFixed(3)})`); sg.addColorStop(1, 'rgba(190,80,70,0)'); g.fillStyle = sg; g.fillRect(100 + dx, 52, 56, 40); }
  // Skin texture: fine, deterministic speckle.
  let sd = Math.round(lum * 1e6) + 17; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${0.025 + rnd() * 0.03})` : `rgba(255,255,255,${0.02 + rnd() * 0.025})`; g.fillRect(70 + rnd() * 116, 20 + rnd() * 100, 0.8, 0.8); }
  const EY = texY(FY.eye), BY = texY(FY.brow), NY = texY(FY.nostril), TY = texY(FY.tip), UY = texY(FY.lipUp), MY = texY(FY.mouth), LY = texY(FY.lipLow);
  // Eye sockets and painted eyes (seen from afar), lash line and lid crease.
  for (const dx of [-12.5, 12.5]) {
    const so = g.createRadialGradient(128 + dx, EY, 2, 128 + dx, EY, 11); so.addColorStop(0, `${hx(dark)}88`); so.addColorStop(1, `${hx(dark)}00`); g.fillStyle = so; g.fillRect(112 + dx, EY - 13, 32, 26);
    g.fillStyle = '#e2dace'; g.beginPath(); g.ellipse(128 + dx, EY, 5.2, 2.3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = eye; g.beginPath(); g.arc(128 + dx, EY, 2.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0d0a08'; g.beginPath(); g.arc(128 + dx, EY, 1, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1a1210'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(128 + dx, EY + 0.3, 5.6, 2.6, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();   // lashes
    g.strokeStyle = `${hx(dark)}aa`; g.lineWidth = 0.8; g.beginPath(); g.ellipse(128 + dx, EY - 1.4, 6, 3, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke();   // crease
  }
  // Brows, hair by hair.
  for (const dx of [-12.5, 12.5]) {
    const sgn = Math.sign(dx);
    for (let i = 0; i < 26 + brows * 10; i++) {
      const u = rnd(), x = 128 + dx - sgn * 7.5 + sgn * u * 16, y = BY + 0.5 - Math.sin(u * Math.PI) * 2.2 + (rnd() - 0.5) * (1.4 + brows * 0.45);
      g.strokeStyle = beardHex; g.globalAlpha = 0.55 + rnd() * 0.35; g.lineWidth = 0.55 + brows * 0.12;
      g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + sgn * (1.6 + rnd()), y - 0.5); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // Nose: shade along the sides of the bridge, nostrils, a highlight on the tip.
  for (const dx of [-4.5, 4.5]) { const ns = g.createLinearGradient(128 + dx * 1.6, 0, 128 + dx * 0.4, 0); ns.addColorStop(0, `${hx(mid)}00`); ns.addColorStop(1, `${hx(mid)}88`); g.fillStyle = ns; g.fillRect(Math.min(128 + dx * 1.6, 128 + dx * 0.4), EY + 2, Math.abs(dx * 1.2), NY - EY - 2); }
  g.fillStyle = hx(dark); for (const dx of [-4, 4]) { g.beginPath(); g.ellipse(128 + dx, NY, 2, 1.1, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = `${hx(lite)}88`; g.beginPath(); g.ellipse(128, TY, 2.4, 1.7, 0, 0, Math.PI * 2); g.fill();
  // Beard, moustache or stubble (painted before the lips, which stay visible through a beard).
  if (beard !== 'none') {
    g.fillStyle = beardHex;
    const jawPath = () => { g.beginPath(); g.moveTo(94, EY + 8); g.quadraticCurveTo(98, 116, 128, 120); g.quadraticCurveTo(158, 116, 162, EY + 8); };
    if (beard === 'full') { jawPath(); g.quadraticCurveTo(146, NY + 4, 128, NY + 4); g.quadraticCurveTo(110, NY + 4, 94, EY + 8); g.globalAlpha = 0.85; g.fill(); }
    else if (beard === 'chin strap') { jawPath(); g.quadraticCurveTo(154, 108, 128, 112); g.quadraticCurveTo(102, 108, 94, EY + 8); g.globalAlpha = 0.85; g.fill(); }
    else if (beard === 'goatee') { g.beginPath(); g.moveTo(116, LY + 1); g.quadraticCurveTo(116, 116, 128, 118); g.quadraticCurveTo(140, 116, 140, LY + 1); g.quadraticCurveTo(128, LY + 4, 116, LY + 1); g.globalAlpha = 0.85; g.fill(); }
    else if (beard === 'stubble') { jawPath(); g.quadraticCurveTo(146, NY + 4, 128, NY + 4); g.quadraticCurveTo(110, NY + 4, 94, EY + 8); g.globalAlpha = 0.2; g.fill(); }
    if (beard !== 'moustache') for (let i = 0; i < (beard === 'stubble' ? 700 : 380); i++) {
      const x = 96 + rnd() * 64, y = EY + 10 + rnd() * (118 - EY - 10);
      if (beard === 'goatee' && (Math.abs(x - 128) > 12 || y < LY)) continue;
      g.globalAlpha = beard === 'stubble' ? 0.32 : 0.5; g.fillRect(x, y, 0.7, beard === 'stubble' ? 0.7 : 1.6);
    }
    if (beard === 'full' || beard === 'goatee' || beard === 'moustache') { g.globalAlpha = 0.9; g.beginPath(); g.ellipse(128, (NY + UY) / 2 + 0.5, beard === 'moustache' ? 9 : 10, 2.1, 0, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  }
  // Philtrum and lips.
  { const ph = g.createLinearGradient(125.5, 0, 130.5, 0); ph.addColorStop(0, `${hx(mid)}00`); ph.addColorStop(0.5, `${hx(mid)}55`); ph.addColorStop(1, `${hx(mid)}00`); g.fillStyle = ph; g.fillRect(125.5, NY + 1.5, 5, UY - NY - 1.5); }
  const lipCol = base.clone().lerp(new THREE.Color(0xa24f58), 0.24 + 0.1 * lum).multiplyScalar(0.95), lw = 7 + lip * 3.2, lh = 1.5 + lip * 1.2;
  g.fillStyle = hx(lipCol.clone().multiplyScalar(0.9));
  g.beginPath(); g.moveTo(128 - lw, MY); g.quadraticCurveTo(124, UY - lh * 0.5, 128, UY + 0.6); g.quadraticCurveTo(132, UY - lh * 0.5, 128 + lw, MY); g.quadraticCurveTo(128, MY + 0.8, 128 - lw, MY); g.fill();   // upper lip
  g.fillStyle = hx(lipCol); g.beginPath(); g.ellipse(128, MY + 0.6, lw * 0.86, Math.max(lh, LY - MY), 0, 0, Math.PI); g.fill();                     // lower lip
  g.strokeStyle = hx(lipCol.clone().multiplyScalar(0.55)); g.lineWidth = 0.85; g.beginPath(); g.moveTo(128 - lw, MY); g.quadraticCurveTo(128, MY + 1, 128 + lw, MY); g.stroke();   // mouth line
  // Shade under the lower lip and along the jaw.
  const jaw = g.createLinearGradient(0, LY + 2, 0, 124); jaw.addColorStop(0, `${hx(base)}00`); jaw.addColorStop(1, `${hx(mid)}bb`);
  g.fillStyle = jaw; g.fillRect(84, LY + 2, 88, 124 - LY);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Materials for a player's looks — skin, face, hair, lips, eyes — cached per look. hq uses lit
// (PBR) skin and a sharper face for close-ups; low quality keeps the cheaper flat shading.
function lookKit(hq) {
  const geo = playerGeometry();
  const mat = (opts) => (hq ? new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, ...opts }) : new THREE.MeshLambertMaterial(opts));
  const skins = SKIN_PAL.map(c => mat({ color: new THREE.Color(c) }));
  const faces = SKIN_PAL.map(c => mat({ map: faceTexture(c, EYE_PAL[0], 1, 'none', '#16110d', { k: hq ? 2 : 1 }) }));
  const hairs = HAIR_PAL.map(c => new THREE.MeshLambertMaterial({ color: new THREE.Color(c) }));
  const eyeWhite = new THREE.MeshLambertMaterial({ color: 0xddd4c8 });
  const pupil = new THREE.MeshBasicMaterial({ color: 0x080606 });
  const irises = EYE_PAL.map(c => new THREE.MeshLambertMaterial({ color: new THREE.Color(c) }));
  const cache = new Map();
  function matsFor(lk) {
    if (!lk) return { skin: skins[2], face: faces[2], hair: hairs[0], hairSoft: hairs[0], eyeWhite, pupil, iris: irises[0], lip: skins[3] };
    const face = faceOf(lk), lipQ = Math.round((face.lip ?? 0.5) * 4) / 4;
    const key = `${lk.skin}.${lk.eyes}.${lk.brows}.${lk.beardStyle}.${lk.hairCol}.${lk.grey}.${lipQ}`;
    let m = cache.get(key);
    if (!m) {
      const sk = SKIN_PAL[lk.skin] || SKIN_PAL[2];
      const hc = greyed(HAIR_PAL[lk.hairCol] || HAIR_PAL[0], lk.grey), bc = greyed(HAIR_PAL[lk.hairCol] || HAIR_PAL[0], (lk.grey || 0) * 1.3);
      const skinCol = new THREE.Color(sk), lum = skinCol.r * 0.3 + skinCol.g * 0.59 + skinCol.b * 0.11;
      m = { skin: skins[lk.skin] || skins[2],
        face: mat({ map: faceTexture(sk, EYE_PAL[lk.eyes] || EYE_PAL[0], lk.brows, lk.beardStyle, `#${bc.getHexString()}`, { k: hq ? 2 : 1, lip: lipQ }) }),
        hair: new THREE.MeshLambertMaterial({ color: 0xffffff, map: hairTexture(`#${hc.getHexString()}`) }),
        hairSoft: new THREE.MeshLambertMaterial({ color: 0xffffff, map: hairTexture(`#${hc.clone().lerp(skinCol, 0.18).multiplyScalar(0.85).getHexString()}`) }), beard: new THREE.MeshLambertMaterial({ color: bc }),
        eyeWhite, pupil, iris: irises[lk.eyes] || irises[0],
        lip: mat({ color: skinCol.clone().lerp(new THREE.Color(0xa24f58), 0.24 + 0.1 * lum).multiplyScalar(0.95) }),
        noseMat: mat({ color: skinCol.clone().multiplyScalar(0.97) }), lidMat: mat({ color: skinCol.clone().multiplyScalar(0.86) }) };
      cache.set(key, m);
    }
    return m;
  }
  return { geo, skins, faces, hairs, matsFor, hq };
}

// Shared body geometry. Forward is +X, up is +Y; a positive rotation about Z swings a limb forward.
// Limbs taper (thigh to knee, calf to ankle, upper arm to wrist) and the chest is a lathed profile
// with a waist and shoulders, so the silhouette reads as a person rather than a stack of capsules.
function playerGeometry() {
  const cyl = (rt, rb, len, y, seg = 10) => { const g = new THREE.CylinderGeometry(rt, rb, len, seg); g.translate(0, y, 0); return g; };
  const chest = new THREE.LatheGeometry([[0.128, 0], [0.15, 0.07], [0.146, 0.2], [0.168, 0.36], [0.19, 0.47], [0.172, 0.54], [0.085, 0.585], [0.058, 0.61]].map(([r, y]) => new THREE.Vector2(r, y)), 16);
  const boot = new THREE.SphereGeometry(0.062, 10, 8); boot.scale(2.25, 0.8, 0.95); boot.translate(0.075, -0.035, 0);
  const hand = new THREE.SphereGeometry(0.045, 8, 6); hand.scale(0.8, 1.25, 0.6);
  return {
    chest, pelvis: cyl(0.148, 0.17, 0.2, 0, 12),
    neck: new THREE.CylinderGeometry(0.048, 0.058, 0.11, 8), head: new THREE.SphereGeometry(0.115, 18, 14),
    ear: new THREE.SphereGeometry(0.026, 10, 8), nose: new THREE.BoxGeometry(0.03, 0.035, 0.03), noseCone: noseGeometry(), nostril: new THREE.SphereGeometry(0.0072, 8, 6),
    eyeball: new THREE.SphereGeometry(0.0118, 12, 10), iris: new THREE.CircleGeometry(0.0056, 16), pupilDisc: new THREE.CircleGeometry(0.0024, 12),
    lid: new THREE.SphereGeometry(0.0128, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.36), lowLid: new THREE.SphereGeometry(0.0126, 16, 8, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), lip: new THREE.SphereGeometry(0.012, 12, 8),
    hairCap: new THREE.SphereGeometry(0.123, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), hairAfro: new THREE.SphereGeometry(0.152, 12, 10), hairTop: (() => { const g = new THREE.SphereGeometry(0.1, 12, 8); g.scale(1.05, 0.42, 0.85); return g; })(),
    thigh: cyl(0.086, 0.06, 0.42, -0.21), shortsLeg: cyl(0.098, 0.108, 0.25, -0.1), knee: new THREE.SphereGeometry(0.061, 8, 6),
    shin: cyl(0.057, 0.04, 0.4, -0.2, 8), sock: cyl(0.062, 0.047, 0.3, -0.24, 8), boot,
    shoulder: new THREE.SphereGeometry(0.07, 8, 6), upper: cyl(0.055, 0.045, 0.27, -0.135, 8), sleeve: cyl(0.066, 0.062, 0.15, -0.07, 8),
    fore: cyl(0.044, 0.034, 0.25, -0.125, 8), hand,
    blob: new THREE.PlaneGeometry(1.5, 1.5), streak: new THREE.PlaneGeometry(2.4, 0.62),
    curl: new THREE.SphereGeometry(0.042, 8, 6), strip: new THREE.BoxGeometry(0.2, 0.07, 0.045), twist: cyl(0.02, 0.016, 0.13, -0.065, 6),
    longBack: (() => { const g = new THREE.SphereGeometry(0.13, 12, 10); g.scale(0.8, 1.5, 1.05); g.translate(-0.05, -0.1, 0); return g; })(),
    beard: new THREE.SphereGeometry(0.118, 18, 8, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.72, Math.PI * 0.2),
    calf: (() => { const g = new THREE.SphereGeometry(0.06, 8, 6); g.scale(1, 1.9, 1); g.translate(-0.012, -0.13, 0); return g; })(),
    card: new THREE.PlaneGeometry(0.09, 0.12), flag: (() => { const g = new THREE.PlaneGeometry(0.34, 0.26); g.translate(0.17, 0.13, 0); return g; })(),
    pole: cyl(0.012, 0.012, 0.6, 0.3, 5), board: new THREE.BoxGeometry(0.62, 0.42, 0.05), number: new THREE.PlaneGeometry(0.2, 0.2), sponsor: new THREE.PlaneGeometry(0.24, 0.08), crest: new THREE.PlaneGeometry(0.055, 0.065),
  };
}

// The head: sculpted skull with his face, ears, nose, eyes, lips, hair and beard (origin at the centre
// of the skull, +X forward). The small features (eyes, lids, lips, nostrils) are a detail group the
// match view hides when the camera is far away; m.detail = false leaves them out (low quality).
function buildHead(geo, m, lk) {
  const mesh = (ge, ma, shadow) => { const x = new THREE.Mesh(ge, ma); x.castShadow = !!shadow; return x; };
  const head = new THREE.Group();
  const face = faceOf(lk);
  const shape = FACE_SHAPE[face.shape] || FACE_SHAPE.oval;
  const skull = mesh(headGeometry(face), m.face || m.skin, true); head.add(skull);
  // Ears: flat ovals, angled back, sized by the profile.
  const ek = 0.85 + (face.ear ?? 0.5) * 0.3;
  for (const sgn of [-1, 1]) { const e = mesh(geo.ear, m.skin); e.scale.set(0.42 * ek, 1.18 * ek, 0.34 * ek); e.position.copy(onHead(face, -0.06, 0.02, sgn * 0.93)); e.rotation.y = sgn * 0.3; head.add(e); }
  // Nose: bridge between the eyes, tip forward; width from the profile.
  const nose = new THREE.Group(), nw = 0.85 + (face.nose ?? 0.5) * 0.4;
  const cone = mesh(geo.noseCone, m.noseMat || m.skin); cone.scale.set(1.15, 1.12, nw); nose.add(cone);
  nose.position.copy(onHead(face, 0.95, FY.bridge, 0)); head.add(nose);
  const detail = new THREE.Group(); head.add(detail); head.userData.detail = detail;
  if (m.detail !== false && m.eyeWhite) {
    for (const sgn of [-1, 1]) { const n = mesh(geo.nostril, m.noseMat || m.skin); n.position.set(0.01, -0.045, sgn * 0.0088 * nw); n.scale.set(0.85, 0.5, 0.9); nose.add(n); }
    // Eyes: set into the sockets, upper and lower lids leaving a natural opening.
    const es = 0.82 + (face.eye ?? 0.5) * 0.18, open = 0.3 - (face.eye ?? 0.5) * 0.12;
    for (const sgn of [-1, 1]) {
      const at = onHead(face, 0.8, FY.eye, sgn * 0.3);
      const ball = mesh(geo.eyeball, m.eyeWhite); ball.position.copy(at); ball.scale.setScalar(es); detail.add(ball);
      const iris = mesh(geo.iris, m.iris); iris.position.set(at.x + 0.0115 * es, at.y, at.z); iris.rotation.y = Math.PI / 2; iris.scale.setScalar(es * 0.92); detail.add(iris);
      const pupil = mesh(geo.pupilDisc, m.pupil); pupil.position.set(at.x + 0.0117 * es, at.y, at.z); pupil.rotation.y = Math.PI / 2; pupil.scale.setScalar(es * 0.92); detail.add(pupil);
      const lid = mesh(geo.lid, m.lidMat || m.skin); lid.position.copy(at); lid.scale.setScalar(es * 1.06); lid.rotation.z = -open; detail.add(lid);            // upper lid
      const low = mesh(geo.lowLid, m.lidMat || m.skin); low.position.copy(at); low.scale.setScalar(es * 1.05); low.rotation.z = 0.2; detail.add(low);        // lower lid
    }
    const lw = 0.8 + (face.lip ?? 0.5) * 0.35;
    const upper = mesh(geo.lip, m.lip || m.skin); upper.scale.set(0.3, 0.2, 1.0 * lw); upper.position.copy(onHead(face, 0.87, FY.lipUp, 0)); detail.add(upper);
    const lower = mesh(geo.lip, m.lip || m.skin); lower.scale.set(0.33, 0.25, 0.9 * lw); lower.position.copy(onHead(face, 0.855, FY.lipLow + 0.02, 0)); detail.add(lower);
  }
  // Hair (the hairline moves with the profile).
  const style = lk ? lk.hairStyle : ['crop', 'afro', 'fade', 'bald'][m.hairStyle || 0];
  const line = ((face.hairline ?? 0.5) - 0.5) * 0.3;
  const cap = (sc = 1, op, tilt = 0.55) => { const h = mesh(geo.hairCap, op ? m.hairSoft : m.hair); h.scale.set(shape[0] * sc * 1.05, shape[1] * 0.98 * sc, shape[2] * sc * 1.0); h.position.set(-0.004, 0.006, 0); h.rotation.z = tilt + line; head.add(h); return h; };
  if (style === 'crop' || style === 'swept' || style === 'curly' || style === 'long' || style === 'twists') cap(1.03, false, style === 'curly' || style === 'twists' ? 0.45 : 0.38);
  if (style === 'buzz' || style === 'fade' || style === 'mohawk') cap(1.0, true, 0.45);
  if (style === 'receding') { const h = cap(1.0, true); h.position.x = -0.03; h.rotation.z = 0.25 + line; }
  if (style === 'afro') { const h = mesh(geo.hairAfro, m.hair); h.scale.set(0.92 * shape[0], 0.95, shape[2] * 1.08); h.position.set(-0.036, 0.085, 0); head.add(h); }
  if (style === 'fade') { const t2 = mesh(geo.hairCap, m.hair); t2.scale.set(shape[0] * 0.99, shape[1] * 0.7, shape[2] * 0.93); t2.position.set(-0.012, 0.04, 0); t2.rotation.z = 0.5 + line; head.add(t2); }
  if (style === 'swept') { const t2 = mesh(geo.hairCap, m.hair); t2.scale.set(shape[0] * 0.9, shape[1] * 0.45, shape[2] * 0.85); t2.position.set(0.012, 0.075, 0.012); t2.rotation.set(0.12, 0, 0.35); head.add(t2); }   // a quiff swept to one side
  if (style === 'mohawk') { const t2 = mesh(geo.strip, m.hair); t2.position.set(-0.01, 0.15, 0); head.add(t2); }
  if (style === 'curly') for (let k = 0; k < 9; k++) { const c = mesh(geo.curl, m.hair); const a = (k / 9) * Math.PI * 2; c.position.set(Math.cos(a) * 0.07 - 0.01, 0.13 + Math.sin(k * 1.7) * 0.012, Math.sin(a) * 0.07); head.add(c); }
  if (style === 'twists') for (let k = 0; k < 10; k++) { const c = mesh(geo.twist, m.hair); const a = (k / 10) * Math.PI * 2; c.position.set(Math.cos(a) * 0.1 - 0.02, 0.1, Math.sin(a) * 0.1); c.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); head.add(c); }
  if (style === 'long') { const b = mesh(geo.longBack, m.hair); head.add(b); }
  const beard = lk ? lk.beardStyle : 'none';
  if (beard === 'full' || beard === 'goatee') { const b = mesh(geo.beard, m.beard || m.hair); b.scale.set(shape[0] * 1.04, shape[1] * (beard === 'goatee' ? 0.95 : 1.04), shape[2] * (beard === 'goatee' ? 0.45 : 1.06)); head.add(b); }
  return head;
}

// Soft blob shadow under a figure, plus one streak per floodlight at night.
function addGroundShadows(g, geo, m) {
  const blob = new THREE.Mesh(geo.blob, m.blob); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.renderOrder = 1; g.add(blob);
  let shadows = null;
  if (m.streak) {
    shadows = new THREE.Group(); g.add(shadows);
    for (const [tx, , tz] of TOWERS) {
      const len = Math.hypot(tx, tz), dx = -tx / len, dz = -tz / len;
      const st = new THREE.Mesh(geo.streak, m.streak);
      st.rotation.set(-Math.PI / 2, 0, Math.atan2(-dz, dx)); st.position.set(dx * 1.05, 0.025, dz * 1.05); st.renderOrder = 1; shadows.add(st);
    }
  }
  return { blob, shadows };
}

function makePlayer(geo, m) {
  const g = new THREE.Group();
  const rig = new THREE.Group(); g.add(rig);
  const lk = m.look || null;
  const hs = lk ? lk.heightCm / 181 : (m.build ? m.build.h : 1);
  const bw = lk ? 0.94 + lk.build / 15 * 0.13 : (m.build ? m.build.w : 1);       // broader players fill out the frame
  rig.scale.set(S * hs * bw, S * hs, S * hs * bw);
  const limb = lk ? 0.92 + lk.build / 15 * 0.2 : 1;                              // and carry thicker limbs
  const mesh = (ge, ma, shadow) => { const x = new THREE.Mesh(ge, ma); x.castShadow = !!shadow; return x; };
  const hips = new THREE.Group(); hips.position.y = 0.94; rig.add(hips);
  const pelvis = mesh(geo.pelvis, m.shorts, true); pelvis.scale.set(0.72, 1, 1.08); hips.add(pelvis);
  const torso = new THREE.Group(); torso.position.y = 0.04; hips.add(torso);
  const chest = mesh(geo.chest, m.shirt, true); chest.scale.set(0.66 * (0.96 + (bw - 1)), 1, 1.12); torso.add(chest);
  const neck = mesh(geo.neck, m.skin); neck.position.y = 0.63; neck.scale.set(limb, 1, limb); torso.add(neck);
  const head = buildHead(geo, m, lk); head.position.y = 0.78; torso.add(head);
  const leg = z => {
    const hip = new THREE.Group(); hip.position.set(0, -0.03, z); hips.add(hip);
    const th = mesh(geo.thigh, m.skin, true); th.scale.set(limb, 1, limb);
    hip.add(th, mesh(geo.shortsLeg, m.shorts));
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee);
    const calf = mesh(geo.calf, m.skin); calf.scale.set(limb, 1, limb);
    knee.add(mesh(geo.knee, m.skin), mesh(geo.shin, m.skin), calf, mesh(geo.sock, m.sock, true));
    const ankle = new THREE.Group(); ankle.position.y = -0.41; knee.add(ankle);
    ankle.add(mesh(geo.boot, m.boot, true));
    return { hip, knee, ankle };
  };
  const arm = z => {
    const sh = new THREE.Group(); sh.position.set(0, 0.5, z); torso.add(sh);
    const up = mesh(geo.upper, m.skin, true); up.scale.set(limb, 1, limb);
    sh.add(mesh(geo.shoulder, m.sleeve), up, mesh(geo.sleeve, m.sleeve));
    const el = new THREE.Group(); el.position.y = -0.27; sh.add(el);
    el.add(mesh(geo.fore, m.skin));
    const hand = mesh(geo.hand, m.glove || m.skin); hand.position.y = -0.285; el.add(hand);
    return { sh, el, hand };
  };
  const { blob, shadows } = addGroundShadows(g, geo, m);
  g.userData = { rig, hips, torso, chest, head, blob, shadows, legL: leg(0.096), legR: leg(-0.096), armL: arm(0.245), armR: arm(-0.245), sy: S * hs, cel: lk ? lk.cel : 0,
    face: 0, ph: Math.random() * 6, spd: 0, mv: 0, lx: null, lz: 0, bank: 0, acc: 0, look: 0, lastSpd: 0, fwd: 1, side: 0 };
  return g;
}

// Sets every joint of one figure for this frame. `a` describes what he is doing:
//   speed (m/s), rel (direction of travel relative to where he faces), turn (rad/s), look (angle
//   to the ball relative to his body), plus at most one action (dive, slide, strike, cel, hold, ready).
function pose(u, a, dt, t, i) {
  const k10 = Math.min(1, dt * 10);
  u.spd += (a.speed - u.spd) * k10;
  u.acc += ((u.spd - u.lastSpd) / dt - u.acc) * Math.min(1, dt * 6); u.lastSpd = u.spd;
  const run = Math.min(1, u.spd / 7.5);
  u.mv += ((u.spd > 0.45 ? 1 : 0) - u.mv) * Math.min(1, dt * 9);
  // Moving forwards, backwards or sideways relative to the way he faces (jockeying defenders back-pedal and side-step).
  const rel = a.rel || 0;
  u.fwd += (Math.cos(rel) - u.fwd) * k10; u.side += (Math.sin(rel) - u.side) * k10;
  const back = u.fwd < -0.25;
  u.ph += dt * (4.2 + u.spd * 1.3) * u.mv * (back ? -1 : 1);
  const A = (0.22 + 0.78 * run) * u.mv, s = Math.sin(u.ph), c = Math.cos(u.ph);
  const stride = A * Math.max(0.35, Math.abs(u.fwd));
  const flex = ph => -(0.07 + u.mv * (0.32 + run * 1.3) * Math.max(0, Math.cos(ph + 0.6)));
  let hipL = s * stride * 0.95, hipR = -s * stride * 0.95, kneeL = flex(u.ph), kneeR = flex(u.ph + Math.PI);
  let spreadL = 0.03 + u.side * s * 0.38 * u.mv, spreadR = -0.03 + u.side * s * 0.38 * u.mv;      // side-steps open the legs
  const idle = 1 - u.mv, sway = Math.sin(t * 1.3 + i) * 0.045 * idle;
  let shL = -s * A * 0.9 + sway, shR = s * A * 0.9 - sway;
  // The arm coming forward bends more than the one going back.
  let elL = 0.2 + u.mv * (0.5 + run * 0.75) + Math.max(0, -s) * 0.35 * A, elR = 0.2 + u.mv * (0.5 + run * 0.75) + Math.max(0, s) * 0.35 * A;
  let abL = -0.1 - idle * 0.03, abR = 0.1 + idle * 0.03;
  let lean = -(0.03 + run * 0.25) * u.mv * Math.max(0, u.fwd) + (back ? 0.07 * u.mv : 0) - Math.max(-0.14, Math.min(0.14, u.acc * 0.016));
  let twist = s * 0.17 * A, y = (0.5 - 0.5 * Math.cos(u.ph * 2)) * 0.065 * A, roll = 0, pitch = 0, headZ = 0, drop = 0, sideLean = u.side * 0.08 * u.mv;
  // Leaning into a turn at speed.
  u.bank += (Math.max(-0.26, Math.min(0.26, (a.turn || 0) * u.spd * 0.016)) - u.bank) * Math.min(1, dt * 7);
  roll = -u.bank;
  let free = true;                                 // the head is free to follow the ball
  if (a.dribble) { abL -= 0.22; abR += 0.22; lean -= 0.05; }

  if (a.injured != null) {                        // down injured: on his back, knee up, hands on the shin
    const w = clamp01(a.injured / 0.5);
    pitch = -1.45 * w; y = lerp(y, 0.16, w); hipL = lerp(hipL, 1.2, w); kneeL = lerp(kneeL, -1.9, w); hipR = lerp(hipR, 0.2, w); kneeR = lerp(kneeR, -0.3, w);
    shL = shR = lerp(shL, 1.6, w); elL = elR = 1.2; lean = 0; twist = 0; roll = Math.sin(t * 3) * 0.08 * w; free = false;
  } else if (a.header) {                          // jump and head it: neck forward, arms out for balance
    const k = Math.sin(Math.PI * clamp01(a.header));
    y = 0.42 * k; kneeL = kneeR = -0.7 * k; hipL = hipR = 0.3 * k; abL = -1.1 * k; abR = 1.1 * k; shL = shR = 0.5 * k; lean = 0.35 * k; headZ = -0.45 * k; free = false;
  } else if (a.touch != null) {                   // first touch: cushion the ball with the inside of the foot
    const k = Math.sin(Math.PI * clamp01(a.touch / 0.35));
    hipR = lerp(hipR, 0.5, k); kneeR = lerp(kneeR, -0.55, k); spreadR -= 0.25 * k; hipL = lerp(hipL, 0.05, k); kneeL = lerp(kneeL, -0.3, k); lean = lerp(lean, 0.05, k); headZ = -0.35 * k; abL -= 0.3 * k; abR += 0.3 * k;
  } else if (a.catchBall) {                       // keeper takes it cleanly into his chest
    const k = clamp01(a.catchBall / 0.2);
    shL = shR = lerp(shL, 1.35, k); elL = elR = lerp(elL, 1.15, k); abL = 0.15; abR = -0.15; kneeL = kneeR = -0.35 * k; drop = 0.05 * k; lean = 0.12 * k; free = false;
  } else if (a.punch) {                           // keeper punches it clear
    const k = Math.sin(Math.PI * clamp01(a.punch / 0.5));
    y = 0.45 * k; shR = lerp(shR, 3.0, k); elR = 0.05; shL = lerp(shL, 1.2, k); elL = 0.8; kneeL = -0.9 * k; hipL = 0.6 * k; free = false;
  } else if (a.block != null) {                   // throws a leg across the shot, arms behind his back
    const k = Math.sin(Math.PI * clamp01(a.block / 0.6)) ** 0.7;
    spreadR -= 0.9 * k; kneeR = lerp(kneeR, -0.1, k); hipR = lerp(hipR, 0.4, k); kneeL = lerp(kneeL, -0.6, k); shL = shR = lerp(shL, -0.7, k); elL = elR = 0.9; roll = 0.25 * k; lean = -0.1 * k; y *= 1 - k;
  } else if (a.card || a.flagUp) {                // referee shows a card / assistant raises his flag: arm straight up
    shR = 3.05; elR = 0.05; abR = 0.1; shL = -0.2; elL = 0.6; lean = -0.04; headZ = 0.1;
  } else if (a.boardUp) {                         // fourth official holds up the board
    shL = shR = 2.5; elL = elR = 0.9; abL = -0.25; abR = 0.25;
  } else if (a.flag) {                            // assistant referee: flag in the right hand
    shR = Math.max(shR, 0.25); elR = 0.4;
  }
  if (a.injured != null || a.header || a.touch != null || a.catchBall || a.punch || a.block != null || a.card || a.flagUp || a.boardUp) { /* action set above */ }
  else if (a.dive) {                              // keeper throws himself across the goal
    const w = clamp01(a.dive.age / 0.2), far = Math.min(1, Math.abs(a.dive.reach) * 9);
    roll = a.dive.sign * 1.35 * w * far; y = 0.55 * w * far + 0.1 * w;
    shL = shR = lerp(shL, 2.95, w); elL = elR = 0.1; hipL = 0.25 * w; hipR = -0.2 * w; kneeL = kneeR = -0.35 * w; lean = 0; twist = 0; free = false;
  } else if (a.slide != null) {                   // slide tackle
    const w = Math.sin(Math.PI * clamp01(a.slide / 0.6)) ** 0.6;
    pitch = 1.12 * w; hipR = lerp(hipR, 1.25, w); kneeR = lerp(kneeR, 0, w); hipL = lerp(hipL, 0.5, w); kneeL = lerp(kneeL, -1.6, w);
    shL = lerp(shL, -0.9, w); shR = lerp(shR, -0.6, w); elL = elR = 0.3; lean = lerp(lean, 0.2, w); y *= 1 - w; roll *= 1 - w;
  } else if (a.strike != null) {                  // pass or shot: plant, wind up, strike, follow through
    const q = a.strike, p = a.power, w = q < 0.4 ? 1 : clamp01((0.55 - q) / 0.15);
    let hip, knee;
    if (q < 0.12) { const k = q / 0.12; hip = -0.95 * k * p; knee = -1.55 * k * p; }
    else if (q < 0.22) { const k = (q - 0.12) / 0.1; hip = lerp(-0.95, 1.2, k) * p; knee = -1.55 * (1 - k) * p; }
    else { const k = clamp01((q - 0.22) / 0.3); hip = 1.2 * (1 - k) * p; knee = -0.25 * k; }
    hipR = lerp(hipR, hip, w); kneeR = lerp(kneeR, knee, w); hipL = lerp(hipL, -0.12, w); kneeL = lerp(kneeL, -0.24, w);
    shL = lerp(shL, 0.75 * p, w); shR = lerp(shR, -0.8 * p, w); abL = lerp(abL, -0.55, w); abR = lerp(abR, 0.4, w);
    lean = lerp(lean, q < 0.2 ? -0.12 : 0.14 * p, w); twist = lerp(twist, q < 0.2 ? -0.3 * p : 0.35 * p, w); y *= 1 - w; headZ = -0.25 * w;
  } else if (a.cel === 'scorer') {
    // Every player has his own celebration (part of his look): jump and punch the air, a knee
    // slide, pointing to the sky, or the aeroplane.
    if (u.spd > 1.6) { abL = -1.45; abR = 1.45; shL = shR = 0; elL = elR = 0.08; lean -= 0.05; headZ = 0.15; }          // arms out, wheeling away
    else if (u.cel === 1) { kneeL = kneeR = -2.1; hipL = hipR = 0.75; drop = 0.42; lean = -0.35; shL = shR = 2.6; elL = elR = 0.25; headZ = 0.45; }
    else if (u.cel === 2) { shR = 3.0; elR = 0.05; shL = 0.3; elL = 0.5; headZ = 0.55; lean = -0.12; y += Math.abs(Math.sin(t * 3)) * 0.06; }
    else if (u.cel === 3) { abL = -1.5; abR = 1.5; shL = shR = 0; elL = elR = 0.05; roll = Math.sin(t * 2.4) * 0.3; headZ = 0.2; }
    else { const k = Math.abs(Math.sin(t * 5.5)); y += k * 0.5; shL = 2.75 + Math.sin(t * 11) * 0.25; shR = 2.75 - Math.sin(t * 11) * 0.25; elL = elR = 0.35; kneeL = kneeR = -0.5 * (1 - k); headZ = 0.2; }
    free = false;
  } else if (a.cel === 'mate') {
    if (u.spd > 1.6) { shR = 2.4; elR = 0.3; }
    else { const k = Math.abs(Math.sin(t * 6 + i)); y += k * 0.42; shL = shR = 2.6 + Math.sin(t * 9 + i) * 0.3; elL = elR = 0.25; kneeL = kneeR = -0.45 * (1 - k); }
  } else if (a.cel === 'sad') {                   // hands on hips, head down
    lean = Math.min(lean, -0.2); headZ = -0.5; abL = -0.5; abR = 0.5; shL = shR = -0.25; elL = elR = 1.35; free = false;
  } else if (a.hold) { shL = shR = 1.15; elL = elR = 0.9; abL = 0.12; abR = -0.12; }                       // keeper with the ball in his hands
  else if (a.ready) { kneeL = Math.min(kneeL, -0.42); kneeR = Math.min(kneeR, -0.42); hipL += 0.22; hipR += 0.22; lean -= 0.14; abL = -0.6; abR = 0.6; elL = elR = 0.5; drop = 0.05; spreadL += 0.12; spreadR -= 0.12; }  // keeper set for a shot

  u.legL.hip.rotation.set(spreadL, 0, hipL); u.legR.hip.rotation.set(spreadR, 0, hipR); u.legL.knee.rotation.z = kneeL; u.legR.knee.rotation.z = kneeR;
  // Feet stay close to level on the ground and point down as the leg trails.
  u.legL.ankle.rotation.z = Math.max(-0.7, Math.min(0.5, -(hipL + kneeL) * 0.7)); u.legR.ankle.rotation.z = Math.max(-0.7, Math.min(0.5, -(hipR + kneeR) * 0.7));
  u.armL.sh.rotation.set(abL, 0, shL); u.armR.sh.rotation.set(abR, 0, shR); u.armL.el.rotation.z = elL; u.armR.el.rotation.z = elR;
  u.torso.rotation.set(sideLean, twist, lean); u.hips.rotation.y = -twist * 0.55;
  u.chest.scale.y = 1 + Math.sin(t * 2.1 + i * 1.7) * 0.012 * (0.4 + idle);          // breathing
  // Eyes on the ball: the head turns towards it (within what a neck allows) and tips down when it is close.
  const want = free ? Math.max(-1.15, Math.min(1.15, (a.look || 0) - twist)) : 0;
  u.look += (want - u.look) * Math.min(1, dt * 6);
  u.head.rotation.set(0, u.look, headZ + (free && a.near ? -0.22 : 0) - lean * 0.6);
  u.rig.rotation.set(roll, 0, pitch); u.rig.position.y = (y - drop) * u.sy;
  u.blob.scale.setScalar(1 - Math.min(0.6, y * 0.9));
}


// ── Motion-captured footballers ─────────────────────────────────────
// A CC0 skinned mannequin (Mesh2Motion) with CC0 clips, prepared by scripts/anim/build-footballer.js:
// public/models/footballer.glb (mesh split into kit regions) and footballer-anims.json. Each player
// is a clone of the mannequin wearing his club's colours, with his own head (face, hair, beard from
// his permanent look) on the head bone and his number on his back. An AnimationMixer per player
// blends idle / walk / jog / sprint / backwards / strafe by his real speed and direction, with
// stride speed matched to ground speed, and plays one-shot actions on match events: kicks timed
// so the foot meets the ball when it leaves, slide tackles, headers, keeper dives and saves,
// celebrations, disappointment, appeals, falls and getting up. If the files cannot be loaded the
// view falls back to the procedural figures above.
let FOOTBALLER = null, FOOTBALLER_P = null;
// One shared download: the match screen starts it when you press Play, the 3D view waits for it.
export function loadFootballer(base) { if (!FOOTBALLER_P) FOOTBALLER_P = fetchFootballer(base).catch(e => { FOOTBALLER_P = null; throw e; }); return FOOTBALLER_P; }
async function fetchFootballer(base = new URL('./models/', import.meta.url).href) {
  if (FOOTBALLER) return FOOTBALLER;
  const [{ GLTFLoader }, SU] = await Promise.all([import('./vendor/jsm/loaders/GLTFLoader.js'), import('./vendor/jsm/utils/SkeletonUtils.js')]);
  const [gltf, anims] = await Promise.all([new GLTFLoader().loadAsync(base + 'footballer.glb'), fetch(base + 'footballer-anims.json').then(r => { if (!r.ok) throw new Error('animations ' + r.status); return r.json(); })]);
  const clips = {};
  for (const [k, c] of Object.entries(anims.clips)) clips[k] = { clip: THREE.AnimationClip.parse({ name: k, duration: c.duration, tracks: c.tracks, uuid: THREE.MathUtils.generateUUID() }), loop: c.loop, contact: c.contact, foot: c.foot, turn: c.turn };
  for (const [k, [src, amt]] of Object.entries(STRIDE_WARP)) if (clips[src]) clips[k] = { clip: warpClip(clips[src].clip, k, amt), loop: true };
  // Model height (bind pose) for scaling players to their real heights.
  const box = new THREE.Box3().setFromObject(gltf.scene);
  FOOTBALLER = { scene: gltf.scene, clips, height: box.max.y - box.min.y || 1.83, clone: SU.clone };
  return FOOTBALLER;
}

const LOCO = ['idle', 'walk', 'jogShort', 'run', 'jog', 'sprintRun', 'sprintFull', 'sprint', 'back', 'strafeL', 'strafeR', 'ready', 'gkReady', 'tired', 'injuredWalk'];
// ── Football locomotion ──
// The motion-captured jog and sprint have long, bounding strides (about 3 m a step at their natural
// pace). At a footballer's usual 2-4 m/s they either slid over the grass or played in slow motion at
// under 60 steps a minute. Shorter-striding gaits are made from them by bringing each limb's swing
// towards its mean pose (the share of the swing kept is the second number), so a jog takes the
// quick, short steps of a real one and a sprint the fast ones of a footballer at full speed.
// Chosen so each gait's stride per cycle matches real footballers at its speed: about 1.9 m jogging
// at 2.5 m/s (160 steps a minute), 2.9 m running at 4, 3.6 m at 5.5 and 4.3 m sprinting at 7.5 (210).
// The athletes' legs are a little shorter for their height than the mannequin's (MakeHuman
// proportions), so their versions keep more of the swing (the A clips, used under the same names).
const STRIDE_WARP = { jogShort: ['jog', 0.32], run: ['jog', 0.42], sprintRun: ['sprint', 0.66], sprintFull: ['sprint', 0.74],
  jogShortA: ['jog', 0.38], runA: ['jog', 0.49], sprintRunA: ['sprint', 0.69], sprintFullA: ['sprint', 0.79] };
const WARP_BONES = /^(thigh|calf|foot|ball|upperarm|lowerarm|hand|clavicle)_[lr]$/;
function warpClip(src, name, k) {
  const tracks = src.tracks.map(tr => {
    const bone = tr.name.split('.')[0];
    if (tr.name.endsWith('.quaternion') && (WARP_BONES.test(bone) || bone === 'pelvis')) {
      const v = tr.values, n = v.length / 4, kk = bone === 'pelvis' ? (1 + k) / 2 : k;
      const m = new THREE.Quaternion(0, 0, 0, 0), q = new THREE.Quaternion(), q0 = new THREE.Quaternion().fromArray(v, 0);
      for (let i = 0; i < n; i++) { q.fromArray(v, i * 4); if (q.dot(q0) < 0) q.set(-q.x, -q.y, -q.z, -q.w); m.x += q.x; m.y += q.y; m.z += q.z; m.w += q.w; }
      m.normalize();
      const out = new Float32Array(v.length);
      for (let i = 0; i < n; i++) { q.fromArray(v, i * 4); if (q.dot(m) < 0) q.set(-q.x, -q.y, -q.z, -q.w); m.clone().slerp(q, kk).toArray(out, i * 4); }
      return new THREE.QuaternionKeyframeTrack(tr.name, Array.from(tr.times), Array.from(out));
    }
    if (bone === 'pelvis' && tr.name.endsWith('.position')) {
      // The bounce of the hips (their height, the axis with the largest mean) shrinks with the stride.
      const v = tr.values, n = v.length / 3, mean = [0, 0, 0];
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) mean[c] += v[i * 3 + c] / n;
      const up = mean.map(Math.abs).indexOf(Math.max(...mean.map(Math.abs))), out = Array.from(v);
      for (let i = 0; i < n; i++) out[i * 3 + up] = mean[up] + (v[i * 3 + up] - mean[up]) * k;
      return new THREE.VectorKeyframeTrack(tr.name, Array.from(tr.times), out);
    }
    return tr.clone();
  });
  return new THREE.AnimationClip(name, src.duration, tracks);
}
// The forward gaits, slowest first, each with the speed (m/s per unit of the player's height scale)
// at which it is used alone; between two, both are blended.
const GAIT_STEPS = [['walk', 1.3], ['jogShort', 2.5], ['run', 4.0], ['sprintRun', 5.5], ['sprintFull', 7.5]];
// Each gait's natural speed (its planted foot does not slide over the grass) and where in its cycle
// the left foot lands, measured on the figures in the athlete lab (gait2). One shared phase drives
// every forward gait, so blended gaits put their feet down together.
const GAIT_DATA = {
  athlete: { walk: [0.83, 0.076], jogShort: [1.78, 0.891], run: [2.5, 0.891], sprintRun: [3.8, 0.896], sprintFull: [5.47, 0.896] },
  mannequin: { walk: [0.915, 0.092], jogShort: [1.6, 0.876], run: [2.5, 0.883], sprintRun: [4.52, 0.89], sprintFull: [5.49, 0.891] },
};
// How far the trunk is brought back towards a footballer's lean in each gait (radians; the clips lean
// 13-42 degrees, real players about 4 walking, 9-11 jogging and running and 15-18 sprinting).
const LEAN_BACK = {
  athlete: { walk: 0.16, jogShort: 0.45, run: 0.42, sprintRun: 0.6, sprintFull: 0.55 },
  mannequin: { walk: 0.07, jogShort: 0.32, run: 0.3, sprintRun: 0.48, sprintFull: 0.43 },
};
function trunkPosture(u, dt) {
  const B = u.bones; if (!B) return;
  const L = LEAN_BACK[u.athlete ? 'athlete' : 'mannequin'];
  let back = 0; for (const k in L) back += (u.w[k] || 0) * L[k];
  // Accelerating, a player leans into it; slowing down, he straightens (smoothed over ~0.3 s).
  const acc = u.prevSpd == null ? 0 : (u.spd - u.prevSpd) / Math.max(1e-3, dt); u.prevSpd = u.spd;
  u.accLean = (u.accLean || 0) + (Math.max(-0.1, Math.min(0.22, acc * 0.045)) - (u.accLean || 0)) * Math.min(1, dt * 3.5);
  const ang = back - u.accLean;
  if (Math.abs(ang) < 0.003) return;
  const f = u.face; _side.set(Math.sin(f), 0, Math.cos(f));
  turnBone(B.s1, _side, ang * 0.4); turnBone(B.s2, _side, ang * 0.3); turnBone(B.s3, _side, ang * 0.3);
}
// A dribbling touch: the leg that plays the ball reaches forward to it, from 0.2 s before contact
// (in view seconds) to just after, on top of the running stride (hip forward, knee straightening, toes
// down: the laces or the inside of the boot on the ball). The view then closes the last few
// centimetres between that boot and the ball at contact (dribbleContact).
const DRIB_EARLY = 0.06, DRIB_IN = 0.2, DRIB_OUT = 0.14;
function dribbleWeight(u, D) {
  // The foot: the one his stride lined up, or (walking or standing, with no stride to line up) the
  // one the dribble planned.
  const due = u.dribFoot || D.foot;
  if (D.t0 !== u.dribT0) { if (u.dribT0 != null) u.touchFoot = u.lastDue || D.lastFoot; u.dribT0 = D.t0; }   // a touch has just been made
  if (D.eta != null && D.eta >= 0 && D.eta < DRIB_IN) { u.lastDue = due; return { w: 1 - (D.eta / DRIB_IN) ** 2, foot: due }; }
  if (D.since != null && D.since >= 0 && D.since < DRIB_OUT) return { w: 1 - (D.since / DRIB_OUT) ** 2, foot: u.touchFoot || D.lastFoot || due };
  return null;
}
function dribbleReach(u, D) {
  const r = dribbleWeight(u, D), B = u.bones; if (!r || !r.foot || r.w <= 0) return;
  u.reach = r;
  const f = u.face; _side.set(Math.sin(f), 0, Math.cos(f));
  const L = r.foot < 0;
  turnBone(L ? B.thl : B.thr, _side, 0.18 * r.w);
  turnBone(L ? B.cal : B.car, _side, 0.14 * r.w);
  turnBone(L ? B.ftl : B.ftr, _side, -0.1 * r.w);
}
// Where the dribbler's boot meets the ball now, and how much of the ball's place it should take
// (null outside a touch): just ahead of the toe joint of whichever boot is nearer the ball (the
// touching foot, or the other when the stride and the touch disagree), on the grass.
function dribbleContact(u, D, bx, bz) {
  const r = D && dribbleWeight(u, D), B = u.bones; if (!r || !r.foot || !B || !B.toel || !B.toer) return null;
  const f = u.face, at = b => { const p = b.getWorldPosition(new THREE.Vector3()); return [p.x + Math.cos(f) * BALL_R, p.z - Math.sin(f) * BALL_R]; };
  const L = at(B.toel), R = at(B.toer), d = q => Math.hypot(q[0] - bx, q[1] - bz), q = d(L) < d(R) ? L : R;
  return { x: q[0], z: q[1], w: Math.min(1, r.w * 1.25), f, why: D.since != null && D.since >= 0 && D.since < DRIB_OUT ? D.why : 'before' };
}
// Turning while running: a runner turns about the foot he is standing on, not about his middle, so
// that foot stays put on the grass instead of being dragged sideways as his body swings round. The
// figure is moved so the planted foot (u.support, found after the last frame's pose) stays where it
// is; the small offset this gives settles back onto his place in the simulation, quickly while
// neither foot is down and slowly while one is, and never exceeds 35 cm. Off (pivot false), the
// offset only settles. Sets p.position from the simulation's (px, pz).
const DUTY = { walk: 0.62, jogShort: 0.42, run: 0.38, sprintRun: 0.33, sprintFull: 0.3 };   // share of a stride each foot is down
const _sup = new THREE.Vector3();
function pivotStep(u, p, px, pz, turned, dt, pivot = true) {
  let ox = u.offX || 0, oz = u.offZ || 0;
  if (pivot && u.support && Math.abs(turned) > 1e-5) {
    const rx = px + ox - u.support.x, rz = pz + oz - u.support.z, c = Math.cos(turned), sn = Math.sin(turned);
    ox += rx * c + rz * sn - rx; oz += -rx * sn + rz * c - rz;
  }
  if (ox || oz) {
    const keep = Math.exp(-dt * (pivot && u.support ? 1.5 : 10)); ox *= keep; oz *= keep;
    const m = Math.hypot(ox, oz); if (m > 0.35) { ox *= 0.35 / m; oz *= 0.35 / m; } else if (m < 1e-4) { ox = 0; oz = 0; }
  }
  u.offX = ox; u.offZ = oz;
  p.position.x = px + ox; p.position.z = pz + oz;
}
// The foot he is standing on now (forward gaits): the left from its landing (phase 0) for its share
// of the stride, the right from 0.5; none in the air. For pivotStep on the next frame. Not at a
// sprint (5 m/s and over): his feet are mostly in the air there, and turning about the brief
// footfalls measured worse than turning about his middle.
function findSupport(u, gw) {
  u.support = null;
  if (!(gw > 0.5) || u.one || !u.bones || !u.bones.toel || !u.bones.toer || u.spd / (u.sy / S) >= 5) return;
  let duty = 0, dw = 0; for (const key in DUTY) { const wt = u.w[key] || 0; duty += wt * DUTY[key]; dw += wt; }
  duty = dw > 0 ? duty / dw : 0.4;
  const ph = (((u.phase || 0) % 1) + 1) % 1, side = ph < duty ? -1 : ph >= 0.5 && ph < 0.5 + duty ? 1 : 0;
  if (!side) return;
  (side < 0 ? u.bones.toel : u.bones.toer).getWorldPosition(_sup);
  u.support = { x: _sup.x, z: _sup.z };
}
const CEL = ['celFist', 'celVictory', 'celJump', 'celFlip', 'celDab'];
// Ground speed (m/s at our figure scale) at which each locomotion clip's feet don't slide.
// Taller players take longer strides: the clips play a little slower for them (from the packed height,
// 0 = 165 cm, or the height in centimetres).
const gaitOf = lk => 1 + (((lk && (lk.height ?? (lk.heightCm ? lk.heightCm - 165 : null))) ?? 20) - 20) * 0.004;
const STRIDE = { back: 1.16, strafeL: 1.4, strafeR: 1.4, injuredWalk: 0.9 };

// Keeps an object upright in the figure's frame while it rides on a bone (head, shirt number…).
// worldOffset is in the figure's frame (+X forward, +Y up); worldScale is the size the object should
// have in the world (the bone's own scale is cancelled). The object's own rotation is kept.
function attachToBone(fig, bone, obj, worldOffset, worldScale = 1) {
  fig.updateMatrixWorld(true);
  const qb = new THREE.Quaternion(), qf = new THREE.Quaternion(), pb = new THREE.Vector3(), sb = new THREE.Vector3();
  bone.matrixWorld.decompose(pb, qb, sb);
  fig.getWorldQuaternion(qf);
  const own = obj.quaternion.clone();
  obj.quaternion.copy(qb.clone().invert().multiply(qf).multiply(own));
  const want = pb.clone().add(worldOffset.clone().applyQuaternion(qf));
  bone.add(obj);
  obj.position.copy(bone.worldToLocal(want));
  obj.scale.set(worldScale / sb.x, worldScale / sb.y, worldScale / sb.z);
}

// The front of the shirt: the sponsor's name across the chest and the club crest on the left.
const BADGE_TEX = new Map();
function sponsorTexture(text, light) {
  const key = `s|${text}|${light}`; let t = BADGE_TEX.get(key); if (t) return t;
  const c = document.createElement('canvas'); c.width = 256; c.height = 86;
  const g = c.getContext('2d'), nm = String(text).toUpperCase().slice(0, 18);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${nm.length > 11 ? 30 : 38}px Arial, sans-serif`;
  g.fillStyle = light ? '#ffffff' : '#111111'; g.fillText(nm, 128, 45, 248);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; BADGE_TEX.set(key, t); return t;
}
function crestTexture(initials, c1, c2) {
  const key = `c|${initials}|${c1}|${c2}`; let t = BADGE_TEX.get(key); if (t) return t;
  const c = document.createElement('canvas'); c.width = 96; c.height = 112;
  const g = c.getContext('2d');
  g.beginPath(); g.moveTo(8, 8); g.lineTo(88, 8); g.lineTo(88, 60); g.quadraticCurveTo(88, 96, 48, 108); g.quadraticCurveTo(8, 96, 8, 60); g.closePath();
  g.fillStyle = c1; g.fill(); g.lineWidth = 7; g.strokeStyle = c2; g.stroke();
  g.fillStyle = c2; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 34px Arial, sans-serif'; g.fillText(String(initials).slice(0, 3), 48, 54, 74);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; BADGE_TEX.set(key, t); return t;
}

// The back of the shirt: his surname across the shoulders and his number below it.
function numberTexture(n, light, name) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.strokeStyle = light ? 'rgba(0,0,0,.8)' : 'rgba(255,255,255,.9)'; g.fillStyle = light ? '#fff' : '#111';
  if (name) {
    const nm = String(name).toUpperCase().slice(0, 12);
    g.font = `bold ${nm.length > 8 ? 17 : 21}px Arial, sans-serif`; g.lineWidth = 4;
    g.strokeText(nm, 64, 22, 124); g.fillText(nm, 64, 22, 124);
  }
  g.font = 'bold 76px Arial, sans-serif'; g.lineWidth = 9;
  g.strokeText(String(n), 64, name ? 80 : 68); g.fillText(String(n), 64, name ? 80 : 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFootballer(F, geo, m) {
  const g = new THREE.Group();
  const lk = m.look || null;
  const hs = (lk ? lk.heightCm / 100 : 1.8) / F.height;
  const bw = lk ? 0.95 + lk.build / 15 * 0.11 : 1;
  const holder = new THREE.Group(); holder.scale.set(S * hs * bw, S * hs, S * hs * bw); g.add(holder);
  const model = F.clone(F.scene);
  model.rotation.y = Math.PI / 2;                               // the mannequin faces +Z; our figures face +X
  holder.add(model);
  const kit = { shirt: m.shirt3d || m.sleeve, shorts: m.shorts, socks: m.sock, boots: m.boot, skin: m.skin, hands: m.glove || m.skin };
  model.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false; o.castShadow = true;
    const region = o.material && o.material.name;
    if (region === 'head') { o.visible = false; return; }
    o.material = kit[region] || m.skin;
  });
  const bone = name => model.getObjectByName(name);
  const headBone = bone('head'), spine = bone('spine_03'), handR = bone('hand_r');
  const bones = { s1: bone('spine_01'), s2: bone('spine_02'), s3: bone('spine_03'), ual: bone('upperarm_l'), uar: bone('upperarm_r'), neck: bone('neck_01'),
    thl: bone('thigh_l'), thr: bone('thigh_r'), cal: bone('calf_l'), car: bone('calf_r'), ftl: bone('foot_l'), ftr: bone('foot_r'), toel: bone('ball_l'), toer: bone('ball_r') };
  shapeBody(model, bone, lk);
  // His own head: face, ears, nose, hair and beard from his permanent look.
  const head = buildHead(geo, m, lk);
  const headScale = S * (lk ? lk.heightCm : 181) / 181;
  if (headBone) attachToBone(g, headBone, head, new THREE.Vector3(0.012 * headScale, 0.085 * headScale, 0), headScale);
  // Shirt number on his back
  if (spine && m.number != null) {
    const plate = new THREE.Mesh(geo.number, new THREE.MeshBasicMaterial({ map: numberTexture(m.number, m.lightNumber !== false, m.shirtName), transparent: true, depthWrite: false }));
    plate.rotation.y = -Math.PI / 2;
    attachToBone(g, spine, plate, new THREE.Vector3(-0.15 * headScale * bw, 0.02, 0), headScale);
  }
  // Sponsor across the chest and the club crest on the left breast.
  if (spine && m.sponsor) {
    const plate = new THREE.Mesh(geo.sponsor, new THREE.MeshBasicMaterial({ map: sponsorTexture(m.sponsor, m.lightNumber !== false), transparent: true, depthWrite: false }));
    plate.rotation.y = Math.PI / 2;
    attachToBone(g, spine, plate, new THREE.Vector3(0.152 * headScale * bw, -0.025 * headScale, 0), headScale);
  }
  if (spine && m.crest) {
    const plate = new THREE.Mesh(geo.crest, new THREE.MeshBasicMaterial({ map: crestTexture(m.crest.initials, m.crest.c1, m.crest.c2), transparent: true, depthWrite: false }));
    plate.rotation.y = Math.PI / 2;
    attachToBone(g, spine, plate, new THREE.Vector3(0.146 * headScale * bw, 0.06 * headScale, -0.07 * headScale), headScale);
  }
  const { blob, shadows } = addGroundShadows(g, geo, m);
  const mixer = new THREE.AnimationMixer(model);
  const act = {};
  for (const [k, c] of Object.entries(F.clips)) {
    const a = mixer.clipAction(c.clip);
    if (c.loop) { a.setLoop(THREE.LoopRepeat, Infinity); } else { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    a.enabled = false; act[k] = a;
  }
  for (const k of LOCO) if (act[k]) { act[k].enabled = true; act[k].setEffectiveWeight(k === 'idle' ? 1 : 0); act[k].time = Math.random() * act[k].getClip().duration; act[k].play(); }
  g.userData = { mixer, act, model, holder, head, blob, shadows, sy: S * hs, cel: lk ? lk.cel : 0, mocap: true, F, bones: bones.s2 && bones.s3 ? bones : null,
    armR: { hand: handR || head }, face: 0, spd: 0, lx: null, lz: 0, one: null, w: Object.fromEntries(LOCO.map(k => [k, k === 'idle' ? 1 : 0])), gait: gaitOf(lk) };
  return g;
}

// His body: limb lengths move the joints along the bones (no stretching of the mesh), muscle
// thickens limbs across them; longer legs lift the hips so his feet stay on the grass. Used for
// the Mesh2Motion figure and the close-up body alike (both are on the same skeleton).
function shapeBody(model, bone, lk) {
  const body = bodyOf(lk), K = (v, amt) => 1 + ((v ?? 0.5) - 0.5) * amt;
  for (const sd of ['l', 'r']) {
    for (const n of ['calf_', 'foot_']) { const b = bone(n + sd); if (b) b.position.y *= K(body.legs, 0.14); }
    for (const n of ['lowerarm_', 'hand_']) { const b = bone(n + sd); if (b) b.position.y *= K(body.arms, 0.16); }
    const ua = bone('upperarm_' + sd); if (ua) { ua.position.y *= K(body.shoulders, 0.55); ua.scale.set(K(body.muscle, 0.26), 1, K(body.muscle, 0.26)); }
    const th = bone('thigh_' + sd); if (th) th.scale.set(K(body.muscle, 0.22), 1, K(body.muscle, 0.22));
  }
  const s3 = bone('spine_03'); if (s3) s3.scale.set(K(body.chest, 0.16), 1, K(body.chest, 0.12));
  { const s1 = bone('spine_01'); if (s1) s1.scale.set(K(body.waist, 0.12), 1, K(body.waist, 0.12)); }
  model.position.y += (K(body.legs, 0.14) - 1) * 0.84;
}

// ── Athletes ────────────────────────────────────────────────────────────────────
// The footballers: one base athlete (public/models/athletes, built by tools/character-pipeline/
// athletes from Ara 3D Gen and MakeHuman; MIT and CC0) with 37 shape targets (28 face features,
// 3 heritages, build and age), beard and goalkeeper-glove layers, and one small file per hairstyle
// (MakeHuman's modelled hair). A player's look sets the targets' weights (athleteRecipe), so every
// player has a face, build, hairstyle and beard of his own, the same in every match. The weights
// are baked into his own copy of the positions and normals once, when he is built: nothing morphs
// per frame, and everything else (indices, texture coordinates, skinning, textures) is shared by
// the whole squad. His hairstyle follows the shape of his head through _SKINREF (each hair vertex
// moves with the scalp vertex under it). Any failure falls back to the mannequin with his own look.
// Two levels of detail share the targets: 'match' (about 9,000 triangles with hair, a 512 px skin;
// 22 on the pitch) and 'full' (about 20,000, for the Player Studio and award ceremonies).
const ATH_URL = new URL('./models/athletes/', import.meta.url).href;
const ATH_WAIT_MS = 6000;                                      // the longest a close-up waits for him
const ATH_P = {}, ATH_HAIR = new Map(); let ATH_INDEX = null;
// Skin tones for the athletes (the classic figures' palette is paler; under the stadium lights these
// read as the same eight tones from very light to very dark).
const ATH_SKIN = ['#e8c0a3', '#dcae8e', '#cb9673', '#b67f59', '#99643f', '#7b4b2d', '#5f3921', '#432716'];
function athleteIndex() {
  if (!ATH_INDEX) ATH_INDEX = fetch(ATH_URL + 'index.json').then(r => { if (!r.ok) throw new Error('athletes ' + r.status); return r.json(); }).catch(e => { ATH_INDEX = null; throw e; });
  return ATH_INDEX;
}
async function gltfLoad(url) { const { GLTFLoader } = await import('./vendor/jsm/loaders/GLTFLoader.js'); return new GLTFLoader().loadAsync(url); }
// A stored integer → its value (normalised attributes are already read as values).
function unq(a) { const arr = a.isInterleavedBufferAttribute ? a.data.array : a.array; return a.normalized ? 1 : arr instanceof Int8Array ? 1 / 127 : arr instanceof Int16Array ? 1 / 32767 : 1; }
const compact = (a, n = a.itemSize) => { const out = new Float32Array(a.count * n), get = [i => a.getX(i), i => a.getY(i), i => a.getZ(i)]; for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = get[c](i); return out; };
// A target as the vertices it moves and their deltas (metres, or normal change), or null.
function packTarget(a, k) {
  const idx = [], val = [];
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); if (x || y || z) { idx.push(i); val.push(x * k, y * k, z * k); } }
  return idx.length ? { idx: Uint32Array.from(idx), val: Float32Array.from(val) } : null;
}
// A geometry sharing a base's attributes, without shape targets (nothing morphs on the GPU).
function sharedGeometry(src, pos, nrm) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) if (k !== '_skinref') g.setAttribute(k, a);
  if (pos) g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (nrm) g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setIndex(src.index);
  return g;
}
// Small holes in the skin round the base of his neck: the source model's skin was cut away under its
// clothes a little beyond our kit's neckline, so specks of the shirt's inside showed above the
// collar. Each such hole (a short loop of open edges, between the collarbones and the jaw, found by
// position so the texture seams do not count) is closed with a fan of triangles over its own vertices:
// no new vertices, so his shape targets and skinning are untouched.
function closeNeckHoles(gm) {
  const P = gm.attributes.position, I = gm.index; if (!P || !I) return 0;
  const weld = new Int32Array(P.count), seen = new Map();
  for (let i = 0; i < P.count; i++) { const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`; if (!seen.has(k)) seen.set(k, i); weld[i] = seen.get(k); }
  const ix = I.array, count = new Map(), dir = [];
  for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = weld[ix[t + e]], b = weld[ix[t + (e + 1) % 3]], k = a < b ? a * 1e6 + b : b * 1e6 + a;
    count.set(k, (count.get(k) || 0) + 1); dir.push([a, b, k]);
  }
  const next = new Map();
  for (const [a, b, k] of dir) if (count.get(k) === 1) next.set(b, a);             // walked the other way: the fill faces out
  const add = [], done = new Set();
  for (const s0 of next.keys()) {
    if (done.has(s0)) continue;
    const loop = []; let v = s0;
    while (v != null && !done.has(v) && loop.length < 80) { done.add(v); loop.push(v); v = next.get(v); }
    if (v !== s0 || loop.length < 3 || loop.length >= 80) continue;
    let per = 0, cy = 0;
    for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; per += Math.hypot(P.getX(a) - P.getX(b), P.getY(a) - P.getY(b), P.getZ(a) - P.getZ(b)); cy += P.getY(a); }
    cy /= loop.length;
    if (per > 0.3 || cy < 1.25 || cy > 1.5) continue;                              // only the small ones round the base of the neck
    for (let i = 1; i < loop.length - 1; i++) add.push(loop[0], loop[i], loop[i + 1]);
  }
  if (!add.length) return 0;
  const out = new (ix.constructor === Uint16Array && P.count < 65536 ? Uint16Array : Uint32Array)(ix.length + add.length);
  out.set(ix); out.set(add, ix.length);
  gm.setIndex(new THREE.BufferAttribute(out, 1));
  return add.length / 3;
}
function athleteBase(lod = 'full') {
  if (!ATH_P[lod]) ATH_P[lod] = (async () => {
    const t0 = performance.now();
    const all = await athleteIndex(), index = lod === 'match' && all.lods && all.lods.match ? { ...all, ...all.lods.match } : all;
    const [gltf, SU] = await Promise.all([gltfLoad(ATH_URL + index.base), import('./vendor/jsm/utils/SkeletonUtils.js')]);
    const parts = {}, scale = index.targetScale || {};
    gltf.scene.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const nm = o.material.name, part = nm.startsWith('beard-') ? (o.geometry.userData.part || nm) : nm;
      o.userData.part = part; parts[part] = o;
      if (part === 'skin') closeNeckHoles(o.geometry);
      const gm = o.geometry, mp = gm.morphAttributes.position || [], mn = gm.morphAttributes.normal || [];
      gm.userData.base = { pos: compact(gm.attributes.position), nrm: compact(gm.attributes.normal) };
      gm.userData.targets = index.targets.map((id, t) => {
        const p = mp[t] ? packTarget(mp[t], unq(mp[t]) * (scale[id] || 1)) : null;
        const n = mn[t] && mn[t] !== gm.attributes.normal ? packTarget(mn[t], unq(mn[t])) : null;   // (three.js lists the base normal for targets without one)
        return p || n ? { p, n } : null;
      });
      gm.userData.plain = sharedGeometry(gm);
      gm.morphAttributes = {};
    });
    if (!parts.skin || !parts.kit) throw new Error('athlete parts missing');
    // The centre of his head (for fuller hairstyles) and the base's skeleton (to bind hair to).
    const sp = parts.skin.geometry.userData.base.pos, head = new THREE.Vector3(); let n = 0;
    for (let i = 0; i < sp.length; i += 3) if (sp[i + 1] > 1.52) { head.x += sp[i]; head.y += sp[i + 1]; head.z += sp[i + 2]; n++; }
    head.divideScalar(Math.max(1, n));
    let headR = 0; for (let i = 0; i < sp.length; i += 3) if (sp[i + 1] > 1.52) headR = Math.max(headR, Math.hypot(sp[i] - head.x, sp[i + 1] - head.y, sp[i + 2] - head.z));
    const sk = parts.skin.skeleton;
    return { lod, index, skins: index.skins || {}, skinTex: {}, scene: gltf.scene, parts, clone: SU.clone, height: index.heightM || 1.7, skin: index.skin || '#c5a28c', chest: index.chest || { front: 0.15, back: -0.05 }, head, headR,
      bones: sk.bones.map(b => b.name), inv: sk.boneInverses, bytes: index.bytes, triangles: index.triangles, loadMs: Math.round(performance.now() - t0) };
  })().catch(e => { delete ATH_P[lod]; throw e; });
  return ATH_P[lod];
}
function athleteHair(A, style) {
  const key = A.lod + ':' + style;
  if (!ATH_HAIR.has(key)) ATH_HAIR.set(key, (async () => {
    const e = A.index.hair && A.index.hair[style]; if (!e) throw new Error('no hairstyle ' + style);
    const gltf = await gltfLoad(ATH_URL + e.file);
    const meshes = [];
    gltf.scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    const near = (a, b) => a.elements.every((v, k) => Math.abs(v - b.elements[k]) < 1e-4);
    for (const o of meshes) {
      const names = o.skeleton.bones.map(b => b.name), gm = o.geometry;
      o.userData.names = names;
      o.userData.same = names.length === A.bones.length && names.every((nm, i) => nm === A.bones[i]) && o.skeleton.boneInverses.every((m, i) => near(m, A.inv[i]));
      gm.userData.base = { pos: compact(gm.attributes.position) };
      if (gm.attributes._skinref) { const r = gm.attributes._skinref, ref = new Uint32Array(r.count); for (let i = 0; i < r.count; i++) ref[i] = r.getX(i); gm.userData.ref = ref; }
      gm.userData.plain = sharedGeometry(gm);
    }
    return { style, meshes, bytes: e.bytes, triangles: e.triangles };
  })().catch(err => { ATH_HAIR.delete(key); throw err; }));
  return ATH_HAIR.get(key);
}

// His identity on the athlete: weights from his face (the Studio's sliders, or the hash of his look
// as for every other part of his face), his heritage and skin, his build and his age; his hairstyle
// (with a variant per player where a style has two) and beard.
const ATH_HAIRSTYLE = { crop: ['short01', 'buzz'], swept: ['short01', 'short02'], fade: ['buzz'], curly: ['afro01'], afro: ['afro01'], long: ['long01', 'ponytail01'], twists: ['cornrows', 'braid01'], mohawk: ['mohawk'], buzz: ['buzz'], receding: ['buzz'], bald: [],
  waves: ['buzz'], dreads: ['buzz'], curls: ['afro01'], lowFade: ['buzz'], highFade: ['buzz'] };
// (short03 and short04 stay in the files but are no longer picked: the first falls
// over one eye, the second reads as a bowl cut once a fade cuts its sides away.)
// The scalp under (or instead of) the hair: how much of it is covered in his hair colour, and how far
// down the sides and back that reaches (heights relative to his head's centre, in head radii: the
// cover fades out between lo and hi). A fade is cut short on the sides; waves and a buzz cut are all
// scalp; dreadlocks grow from a covered scalp.
const ATH_SCALP = {
  crop: { amt: 0.6, lo: -0.55, hi: -0.25 }, swept: { amt: 0.6, lo: -0.55, hi: -0.25 }, curly: { amt: 0.65, lo: -0.55, hi: -0.25 }, afro: { amt: 0.7, lo: -0.6, hi: -0.3 },
  long: { amt: 0.55, lo: -0.6, hi: -0.3 }, twists: { amt: 0.7, lo: -0.6, hi: -0.3 }, mohawk: { amt: 0.3, lo: -0.6, hi: -0.3 }, buzz: { amt: 0.72, lo: -0.75, hi: -0.45 }, receding: { amt: 0.55, lo: -0.7, hi: -0.4 },
  lowFade: { amt: 0.85, lo: -0.5, hi: -0.12, fade: [-0.42, -0.08] }, highFade: { amt: 0.85, lo: -0.08, hi: 0.32, fade: [0.0, 0.36] },
  waves: { amt: 0.95, lo: -0.62, hi: -0.3, waves: 1 }, dreads: { amt: 0.9, lo: -0.7, hi: -0.4 }, curls: { amt: 0.85, lo: -0.45, hi: -0.1, fade: [-0.36, -0.02] },
};
const ATH_BEARD = { stubble: 'stubble', goatee: 'goatee', full: 'full', moustache: 'mustache', 'chin strap': 'short' };
const ATH_BODY_TARGETS = new Set(['muscular', 'lean', 'heavy', 'slim']);
export function athleteRecipe(lk) {
  const f = faceOf(lk), b = bodyOf(lk), W = {};
  const seed = lk ? (lk.faceSeed ?? ((lk.skin || 0) * 131 + (lk.head || 0) * 37 + (lk.eyes || 0) * 11 + (lk.brows || 0) * 7 + (lk.build || 0) * 3 + (lk.heightCm || 180))) : 1;
  let h = hash32(seed * 7 + 101); const R = Array.from({ length: 10 }, () => { h = hash32(h + 1); return h / 4294967296; });
  const add = (k, v) => { if (v > 0.02) W[k] = (W[k] || 0) + v; };
  const side = (v, more, less, k) => { const d = (v - 0.5) * k; if (d > 0) add(more, d); else add(less, -d); };
  const shape = { square: [['headSquare', 1]], round: [['headRound', 1]], diamond: [['headVJaw', 0.6], ['cheekHigh', 0.6]], heart: [['headVJaw', 1]], long: [['headNarrow', 0.6], ['foreheadTall', 0.7]], oval: [['headVJaw', 0.3]] }[f.shape] || [];
  for (const [k, v] of shape) add(k, v);
  side(R[0], 'headWide', 'headNarrow', 1.4);
  side(f.jaw, 'jawStrong', 'chinNarrow', 2.4); if (f.jaw > 0.55) add('chinWide', (f.jaw - 0.55) * 2.2);
  side(f.chin, 'chinOut', 'chinIn', 2.2);
  if (f.cheek > 0.5) add('cheekHigh', (f.cheek - 0.5) * 2.4);
  side(f.brow, 'browLow', 'foreheadTall', 1.8);
  side(f.nose, 'noseWide', 'noseNarrow', 2.6);
  side(f.noseLen != null ? f.noseLen : R[1], 'noseLong', 'noseShort', 2);
  if (R[2] < 0.35) add('noseHump', 0.4 + R[3] * 0.7);
  side(f.lip, 'lipsFull', 'lipsThin', 2.6);
  side(R[4], 'mouthWide', 'mouthNarrow', 1.6);
  add('eyesBig', 0.45);
  side(f.eye, 'eyesBig', 'eyesSmall', 2.6);
  side(R[5], 'eyesWide', 'eyesClose', 1.6);
  side(f.ear, 'earsBig', 'earsSmall', 2.6);
  // Heritage: East Asian from his nationality; otherwise leaning with his skin tone.
  const sk = lk && lk.skin != null ? lk.skin : 2;
  if ((lk && lk.heritage === 'east-asian') || (lk && lk.baseBody === 'm-asian')) add('asi', 0.85);
  else if (sk >= 5) add('afr', 0.5 + (sk - 5) * 0.15 + R[6] * 0.25);
  else if (sk <= 1) add('cau', 0.55 + (1 - sk) * 0.15 + R[6] * 0.25);
  else { add('afr', 0.1 + (sk - 2) * 0.12 + R[6] * 0.2); add('cau', 0.35 - (sk - 2) * 0.1 + R[7] * 0.2); }
  // Build: muscle from his build, a heavier or slighter frame at the ends of the range.
  side(b.muscle, 'muscular', 'lean', 2.8);
  const bw = lk ? (lk.build ?? 7) / 15 : 0.5;
  if (bw > 0.68) add('heavy', (bw - 0.68) * 2.4); else if (bw < 0.3) add('slim', (0.3 - bw) * 2.6);
  // Age: the face of a teenager or of a veteran.
  const age = lk && lk.age;
  if (age > 25) add('older', Math.min(1, (age - 25) / 12) * 0.9);
  if (age && age < 21) add('younger', Math.min(1, (21 - age) / 4) * 0.8);
  // A photographic identity (src/identity): the head fitted to his photo replaces the face part (his
  // build stays his own).
  const idm = lk && lk.identity && lk.identity.morphs;
  if (idm && typeof idm === 'object') { for (const k in W) if (!ATH_BODY_TARGETS.has(k)) delete W[k]; for (const k in idm) if (typeof idm[k] === 'number' && idm[k] > 0) W[k] = Math.min(1.35, idm[k]); }
  for (const k in W) W[k] = Math.min(1.35, +W[k].toFixed(3));
  const style = lk ? lk.hairStyle : 'crop';
  const styles = ATH_HAIRSTYLE[style] || ATH_HAIRSTYLE.crop;
  // Hair length beyond the scalp: a fuller afro, a shorter mohawk, tight curls on top.
  const len = { afro: 1.35, mohawk: 0.4, curls: 0.72, lowFade: 0.85, highFade: 0.85 }[style] || 1;
  // A fade is a low or a high one (fixed per player, like the rest of his face).
  const scalpKey = style === 'fade' ? (R[9] < 0.5 ? 'lowFade' : 'highFade') : style;
  const onTex = !!(idm && lk.identity.hairOnTexture);                       // his cut is in his face texture: no painted scalp over it
  return { w: W, hair: onTex ? null : styles.length ? styles[Math.floor(R[8] * styles.length)] : null, beard: ATH_BEARD[lk && lk.beardStyle] || null, len, scalp: ATH_SCALP[scalpKey] || null, paintScalp: !onTex, dreads: style === 'dreads', style: scalpKey, identity: idm ? lk.identity.pack : null };
}
// His own positions and normals: the base's plus each target's deltas times his weight (null when
// none of his targets moves this part).
function bakeAthlete(gm, w) {
  const T = gm.userData.targets; let any = false;
  for (let t = 0; t < w.length; t++) if (w[t] && T[t]) { any = true; break; }
  if (!any) return null;
  const pos = gm.userData.base.pos.slice(), nrm = gm.userData.base.nrm.slice();
  for (let t = 0; t < w.length; t++) {
    const k = w[t], tg = T[t]; if (!k || !tg) continue;
    if (tg.p) { const { idx, val } = tg.p; for (let j = 0; j < idx.length; j++) { const o = idx[j] * 3; pos[o] += val[j * 3] * k; pos[o + 1] += val[j * 3 + 1] * k; pos[o + 2] += val[j * 3 + 2] * k; } }
    if (tg.n) { const { idx, val } = tg.n; for (let j = 0; j < idx.length; j++) { const o = idx[j] * 3; nrm[o] += val[j * 3] * k; nrm[o + 1] += val[j * 3 + 1] * k; nrm[o + 2] += val[j * 3 + 2] * k; } }
  }
  for (let o = 0; o < nrm.length; o += 3) { const l = Math.hypot(nrm[o], nrm[o + 1], nrm[o + 2]) || 1; nrm[o] /= l; nrm[o + 1] /= l; nrm[o + 2] /= l; }
  return { pos, geo: sharedGeometry(gm, pos, nrm) };
}
// Skin: a photographic MakeHuman skin of his heritage and age (European, African or East Asian;
// young, or middle-aged from 31), multiplied from that skin's own average to his exact tone. The
// eyes share the texture (its bottom strip holds four, one per eye colour of the looks).
function athleteSkinGroup(lk) {
  const id = lk && lk.identity;
  if (id && id.pack && id.face && !ATH_ID_FAILED.has(id.pack)) return 'id:' + id.pack;
  return athleteStockGroup(lk);
}
// A photographic identity's face texture (the athlete's skin atlas, already his tone: not tinted). If
// it cannot load he is drawn with the stock skin of his look instead.
const ATH_ID_FAILED = new Set();
function athleteIdentitySkin(A, lk) {
  const id = lk && lk.identity; if (!id || !id.face) return;
  const g = 'id:' + id.pack; if (A.skins[g]) return;
  const file = (A.lod === 'match' ? id.face.match : id.face.full) || id.face.full;
  A.skins[g] = { url: new URL('../../' + file, ATH_URL).href, avg: id.tone || '#5f3921', identity: id.pack };
}
function athleteStockGroup(lk) {
  const sk = lk && lk.skin != null ? lk.skin : 2;
  const her = lk && (lk.heritage === 'east-asian' || lk.baseBody === 'm-asian') ? 'asian' : sk >= 4 ? 'african' : 'caucasian';
  return `${lk && lk.age >= 31 ? 'middleage' : 'young'}_${her}`;
}
const ATH_SKINS = new Map();
function athleteSkinTexture(A, group) {
  const e = A.skins[group]; if (!e) return Promise.resolve(null);
  const key = A.lod + ':' + group;
  if (!ATH_SKINS.has(key)) ATH_SKINS.set(key, new THREE.TextureLoader().loadAsync(e.url || ATH_URL + e.file).then(t => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; A.skinTex[group] = t; return t; })
    .catch(err => { ATH_SKINS.delete(key); if (e.identity) ATH_ID_FAILED.add(e.identity); console.warn('Skin unavailable:', group, err && err.message); return null; }));
  return ATH_SKINS.get(key);
}
// The depth of his skin: occlusion baked in Blender from the base mesh (tools/character-pipeline/blender):
// red the fine creases (eyelids, nostrils, lips, ears), green the broad shading (eye sockets, under
// the jaw). The full figures only (close-ups and portraits); the match figures are too small to show it.
const ATH_DETAIL = new Map();
let ATH_BLANK = null;
function athleteBlank() { if (!ATH_BLANK) { ATH_BLANK = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); ATH_BLANK.needsUpdate = true; } return ATH_BLANK; }
function athleteDetailTexture(A) {
  const e = A.index.detail; if (!e) return Promise.resolve(null);
  if (!ATH_DETAIL.has(A.lod)) ATH_DETAIL.set(A.lod, new THREE.TextureLoader().loadAsync(ATH_URL + e.file).then(t => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; A.detailTex = t; return t; })
    .catch(err => { ATH_DETAIL.delete(A.lod); console.warn('Skin detail unavailable:', err && err.message); return null; }));
  return ATH_DETAIL.get(A.lod);
}
function athleteSkinTint(A, skinIndex, group) {
  if (group && group.startsWith('id:')) return new THREE.Color(1, 1, 1);
  const want = new THREE.Color(ATH_SKIN[skinIndex] || ATH_SKIN[2]), have = new THREE.Color((group && A.skins[group] && A.skinTex[group] && A.skins[group].avg) || A.skin);
  const r = (a, b) => Math.max(0.12, Math.min(3, a / Math.max(0.005, b)));
  return new THREE.Color(r(want.r, have.r), r(want.g, have.g), r(want.b, have.b));
}
// The skin shader: the eye strip picks his eye colour's cell, is not tinted, and is glossy (wet
// eyes catch the light); the skin itself is a little rough, never plastic.
// Also painted on the skin, from his bind-pose position (so it moves with him): his scalp in his hair
// colour where his hairstyle covers it (a fade's gradient down the sides, the grain of cropped hair,
// the ripples of 360 waves), and long sleeves or gloves on cold days. `extra` (all optional):
// { head, headR, scalpCol, scalp: { amt, lo, hi, waves }, arms: [L0, L1, R0, R1], sleeve, glove }.
function athleteSkinMaterial(src, tint, map, eyeCell = 0, extra = null, detail = null) {
  const mat = src.clone();
  if (map) mat.map = map;
  mat.color.copy(tint); mat.roughness = 0.52; mat.metalness = 0;
  const eye = { value: eyeCell * 0.25 };
  mat.userData.eye = eye;
  const x = extra || {}, sc = x.scalp || null, v3 = a => (a ? new THREE.Vector3().copy(a) : new THREE.Vector3());
  const U = {
    uHead: { value: v3(x.head) }, uHeadR: { value: x.headR || 0.12 }, uScalpCol: { value: new THREE.Color(x.scalpCol || '#1a120c') },
    uScalp: { value: new THREE.Vector4(sc ? sc.amt : 0, sc ? sc.lo : -0.5, sc ? sc.hi : -0.2, sc && sc.waves ? 1 : 0) },
    uArmL0: { value: v3(x.arms && x.arms[0]) }, uArmL1: { value: v3(x.arms && x.arms[1]) }, uArmR0: { value: v3(x.arms && x.arms[2]) }, uArmR1: { value: v3(x.arms && x.arms[3]) },
    uSleeve: { value: x.sleeve ? new THREE.Vector4(...new THREE.Color(x.sleeve).toArray(), 1) : new THREE.Vector4(0, 0, 0, 0) },   // (w = 0: none; a bare Vector4 has w = 1)
    uGlove: { value: x.glove ? new THREE.Vector4(...new THREE.Color(x.glove).toArray(), 1) : new THREE.Vector4(0, 0, 0, 0) },
    uDetail: { value: detail || athleteBlank() }, uDetailAmt: { value: detail ? 1 : 0 },
  };
  mat.userData.skinU = U;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uEyeCell = eye;
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAthPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAthPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uEyeCell; varying vec3 vAthPos;
        uniform vec3 uHead; uniform float uHeadR; uniform vec3 uScalpCol; uniform vec4 uScalp;
        uniform vec3 uArmL0, uArmL1, uArmR0, uArmR1; uniform vec4 uSleeve, uGlove;
        uniform sampler2D uDetail; uniform float uDetailAmt; float athCav = 1.0, athBroad = 1.0;
        float athSeg(vec3 p, vec3 a, vec3 b, out float t) { vec3 ab = b - a; t = clamp(dot(p - a, ab) / max(1e-6, dot(ab, ab)), 0.0, 1.0); return length(p - (a + ab * t)); }`)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        vec2 athUv = vMapUv; bool athEye = athUv.y > 0.8;
        if (athEye) athUv.x += uEyeCell;
        vec4 sampledDiffuseColor = texture2D( map, athUv );
        diffuseColor *= sampledDiffuseColor;
        if (athEye) diffuseColor.rgb = sampledDiffuseColor.rgb;
        else if (uDetailAmt > 0.0) {
          vec3 dt = mix(vec3(1.0), texture2D(uDetail, vMapUv).rgb, smoothstep(1.5, 1.56, vAthPos.y));   // the head only: the bake smears below the jaw (dark blotches on the throat)
          athCav = mix(1.0, smoothstep(0.2, 1.0, dt.r), 0.85 * uDetailAmt);              // the fine creases
          athBroad = mix(1.0, dt.g, 0.65 * uDetailAmt);                                    // the broad shading
          diffuseColor.rgb *= athCav * mix(1.0, athBroad, 0.5);
          // A little warmth where the light reaches deep (lips, the folds of the eyes, ears).
          diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 0.97, 0.95), (1.0 - athCav) * uDetailAmt);
        }
      #endif
      if (uScalp.x > 0.0) {
        vec3 q = (vAthPos - uHead) / uHeadR;
        float r = length(q);
        if (r > 0.55 && r < 1.4 && q.y > -0.8) {
          float face = smoothstep(0.12, 0.42, q.z) * (1.0 - smoothstep(0.36, 0.6, q.y));                     // the face, below the hairline
          float ear = smoothstep(0.84, 0.98, abs(q.x)) * smoothstep(-0.58, -0.38, q.y) * (1.0 - smoothstep(0.08, 0.28, q.y));
          float jaw = smoothstep(-0.35, -0.05, q.z) * (1.0 - smoothstep(-0.3, -0.05, q.y));   // the jaw and under the chin are never scalp
          float cover = max(smoothstep(uScalp.y, uScalp.z, q.y), smoothstep(0.22, 0.42, q.y)) * (1.0 - face) * (1.0 - ear) * (1.0 - jaw);
          float grain = 0.72 + 0.28 * fract(sin(dot(floor(vAthPos * 700.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float wave = uScalp.w > 0.5 ? 0.7 + 0.3 * sin(length(q.xz - vec2(0.0, -0.32)) * 24.0 + q.y * 5.0) : 1.0;
          diffuseColor.rgb = mix(diffuseColor.rgb, uScalpCol * grain * wave, clamp(cover * uScalp.x, 0.0, 0.96));
        }
      }
      if (uSleeve.w > 0.0 || uGlove.w > 0.0) {
        float tL, tR, gL, gR;
        float dL = athSeg(vAthPos, uArmL0, uArmL1, tL), dR = athSeg(vAthPos, uArmR0, uArmR1, tR);
        float d = min(dL, dR), t = dL < dR ? tL : tR;
        if (uSleeve.w > 0.0 && d < 0.09 && t > 0.04 && t < 0.97) diffuseColor.rgb = uSleeve.rgb;
        if (uGlove.w > 0.0) {
          vec3 eL = uArmL1 + normalize(uArmL1 - uArmL0) * 0.21, eR = uArmR1 + normalize(uArmR1 - uArmR0) * 0.21;
          float hL = athSeg(vAthPos, uArmL1, eL, gL), hR = athSeg(vAthPos, uArmR1, eR, gR);
          if (min(hL, hR) < 0.075 && (hL < hR ? gL : gR) > 0.02) diffuseColor.rgb = uGlove.rgb;
        }
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef USE_MAP
        if (vMapUv.y > 0.8) roughnessFactor = 0.1;
        else {
          // Pores: a faint, fine variation of the shine (bind-pose position, so it moves with him); the
          // creases are less shiny than the cheeks, nose and brow, which catch the light.
          float pore = fract(sin(dot(floor(vAthPos * 900.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          roughnessFactor = clamp(roughnessFactor + (pore - 0.5) * 0.12 + (1.0 - athCav) * 0.35, 0.3, 0.95);
        }
        #endif`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= athBroad; reflectedLight.indirectSpecular *= athCav * athBroad;');
  };
  mat.customProgramCacheKey = () => 'athlete-skin5';
  return mat;
}
// Image-based light: what the players' skin, hair and kit reflect besides the direct lights. A
// stadium under an open sky for matches (bright above, grass below), a studio room for close-ups.
const ENV_CACHE = new WeakMap();
async function environmentFor(renderer, kind) {
  let byKind = ENV_CACHE.get(renderer); if (!byKind) ENV_CACHE.set(renderer, byKind = {});
  if (byKind[kind]) return byKind[kind];
  const pm = new THREE.PMREMGenerator(renderer);
  let tex;
  if (kind === 'room') { const { RoomEnvironment } = await import('./vendor/jsm/environments/RoomEnvironment.js'); const room = new RoomEnvironment(); tex = pm.fromScene(room, 0.04).texture; }
  else {
    const sc = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 16), c = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      const y = g.attributes.position.getY(i) / 50, col = y > 0.25 ? new THREE.Color(0x9cc4ec).lerp(new THREE.Color(0x4f86c6), (y - 0.25) / 0.75) : y > -0.05 ? new THREE.Color(0xd8dde2).lerp(new THREE.Color(0x9cc4ec), (y + 0.05) / 0.3) : new THREE.Color(0x3f6a35).lerp(new THREE.Color(0x2d4f27), Math.min(1, -y));
      c.set([col.r, col.g, col.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    tex = pm.fromScene(sc, 0.02).texture;
    g.dispose();
  }
  pm.dispose();
  return (byKind[kind] = tex);
}
const ATH_MATS = new Map();
function athleteFlat(key, make) { if (!ATH_MATS.has(key)) ATH_MATS.set(key, make()); return ATH_MATS.get(key); }
// A beard: a little fuller in the middle than built, so pale skin does not show through it in
// patches, still fading at its edges (the vertex alpha); a black beard is lifted a little towards a
// dark brown so its strands catch the light instead of reading as a flat black mask. Shared by
// every player with the same beard colour. Stubble stays as built.
function athleteBeardMaterial(src, col, stubble) {
  const key = `beard:${col.getHexString()}:${stubble ? 1 : 0}`;
  return athleteFlat(key, () => {
    const m = src.clone(), c = col.clone(), hsl = {}; c.getHSL(hsl);
    if (hsl.l < 0.12) c.lerp(new THREE.Color('#2a1f19'), 0.3);           // black hair: a near-black beard, never grey
    m.color.copy(c); m.depthWrite = false; m.roughness = 0.78; m.envMapIntensity = 0.6;
    // Hair, not paint: each fine cell of the beard a little thicker or thinner, lighter or darker, and
    // stubble thin enough for the skin to show through.
    const k = stubble ? 0.85 : 1.25;
    m.onBeforeCompile = sh => {
      // The lips stay clear: the beard thins out over the mouth (bind pose, model metres), so it
      // reads as a moustache and a chin beard around his lips, not a dark patch over them.
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBeardP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBeardP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBeardP;').replace('#include <map_fragment>', `#include <map_fragment>
        { float lipE = length(vec2(vBeardP.x / 0.028, (vBeardP.y - 1.535) / 0.0115)); diffuseColor.a *= mix(1.0, smoothstep(0.7, 1.3, lipE), step(0.12, vBeardP.z)); }
        #ifdef USE_MAP
        float bh = fract(sin(dot(floor(vMapUv * 900.0), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= 0.78 + 0.4 * bh;
        diffuseColor.a = min(1.0, diffuseColor.a * ${k.toFixed(2)} * (0.55 + 0.6 * bh));
        #else
        diffuseColor.a = min(1.0, diffuseColor.a * ${k.toFixed(2)});
        #endif`);
    };
    m.customProgramCacheKey = () => 'athlete-beard3-' + k;
    return m;
  });
}

// Bind-pose joint positions of the athlete (model metres), from the skeleton's inverse bind matrices.
function athleteJoints(A) {
  if (A.joints) return A.joints;
  const out = {}, mtx = new THREE.Matrix4();
  A.bones.forEach((nm, i) => { if (A.inv[i]) out[nm] = new THREE.Vector3().setFromMatrixPosition(mtx.copy(A.inv[i]).invert()); });
  return (A.joints = out);
}
// A rigid attachment skinned to one bone of his skeleton (a lock of hair, an armband): built in his
// bind pose, so it sits where it should whatever his size and moves with that bone.
function boneSkinned(geo, mat, skel, skinMesh, boneName) {
  const bi = Math.max(0, skel.bones.findIndex(b => b.name === boneName)), n = geo.attributes.position.count;
  const idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { idx[i * 4] = bi; wt[i * 4] = 1; }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.frustumCulled = false;
  skinMesh.parent.add(mesh); mesh.bind(skel, skinMesh.bindMatrix);
  return mesh;
}
// His own head from his baked skin, for hair built around it: the centre, the largest radius (to the
// chin and nose), and the skull's half-extents — a head is about half as wide as it is deep, so hair
// that hugs it follows an ellipsoid (rx across, ry to the crown, rzb to the back, rzf to the front).
function headOf(A, skinPos) {
  const sp = skinPos || A.parts.skin.geometry.userData.base.pos;
  const c = new THREE.Vector3(); let n = 0, r = 0, rx = 0, ry = 0, rzb = 0, rzf = 0;
  for (let i = 0; i < sp.length; i += 3) if (sp[i + 1] > 1.52 && Math.abs(sp[i]) < 0.2) { c.x += sp[i]; c.y += sp[i + 1]; c.z += sp[i + 2]; n++; }
  if (!n) return { c: A.head.clone(), r: A.headR, rx: A.headR * 0.55, ry: A.headR * 0.85, rzb: A.headR * 0.9, rzf: A.headR * 0.9 };
  c.divideScalar(n);
  for (let i = 0; i < sp.length; i += 3) {
    if (sp[i + 1] <= 1.52 || Math.abs(sp[i]) >= 0.2) continue;
    const dx = sp[i] - c.x, dy = sp[i + 1] - c.y, dz = sp[i + 2] - c.z;
    r = Math.max(r, Math.hypot(dx, dy, dz));
    if (dy > -0.02) { rx = Math.max(rx, Math.abs(dx)); rzb = Math.max(rzb, -dz); rzf = Math.max(rzf, dz); }   // above the ear line: the skull, not the jaw
    ry = Math.max(ry, dy);
  }
  return { c, r, rx, ry, rzb, rzf };
}
// Dreadlocks: about a hundred and sixty locks spread evenly over his whole scalp (crown, hairline, sides and
// back; none over the face), so no scalp shows between them. Each lies along the curve of his head
// (just off the scalp, the later ones layered on top) round to the back or side, below the ears, and
// then hangs under its own weight to about the collar; locks from the hairline are swept back over
// the top. Each lock carries its own shade (vertex colour) and a twisted rope (its uv: along, around).
// Skinned to his head bone. Lengths and the spread are fixed per player.
const DREAD_GEO = new Map();
function dreadsGeometry(head, seed) {
  const key = `${seed}|${head.c.x.toFixed(3)}|${head.c.y.toFixed(3)}|${head.rx.toFixed(3)}|${head.ry.toFixed(3)}|${head.rzb.toFixed(3)}`;
  if (DREAD_GEO.has(key)) return DREAD_GEO.get(key);
  let h = hash32(seed * 31 + 7); const rnd = () => { h = hash32(h + 1); return h / 4294967296; };
  const dirOf = (phi, th) => new THREE.Vector3(Math.sin(phi) * Math.sin(th), Math.cos(phi), Math.sin(phi) * Math.cos(th));
  // A point just off his skull in direction d (unit): the ellipsoid of his own head, lifted by `lift`.
  const onSkull = (d, lift) => new THREE.Vector3(c.x + d.x * (head.rx + lift), c.y + d.y * (d.y > 0 ? head.ry + lift : head.ry * 0.85 + lift), c.z + d.z * (d.z < 0 ? head.rzb + lift : head.rzf * 0.75 + lift));
  const c = head.c, pos = [], nrm = [], uvs = [], col = [], ind = [];
  const N = 230, roots = [];
  for (let k = 0; k < N; k++) {                                                    // an even spread (a Fibonacci sphere)
    const y = 1 - (k + 0.5) / N * 2, phi = Math.acos(y), th = k * 2.39996323 + rnd() * 0.25;
    if (phi > 1.6) continue;                                                        // only the scalp, down to about the ear line
    const n = dirOf(phi, th);
    if (n.z > 0.5 && n.y < 0.55) continue;                                          // the face and forehead stay clear
    roots.push([phi, th]);
  }
  roots.forEach(([phi0, th0], k) => {
    // Where it leaves the head: below the ear line. Hairline locks go straight back over the crown
    // (a negative polar angle is the far side of the head), so there is no parting; locks from the
    // temples sweep back towards the sides; the rest fall the way they grow.
    const s = Math.sin(th0) >= 0 ? 1 : -1, front = Math.cos(th0);
    const over = front > 0.55 && phi0 < 1.15;
    const thT = over ? th0 + (rnd() - 0.5) * 0.5 : th0 + s * Math.max(0, front) * (1.1 + rnd() * 0.3);
    const phiT = over ? -(1.62 + rnd() * 0.25) : Math.max(phi0 + 0.2, 1.72 + rnd() * 0.22);
    const lift = 0.006 + (k / roots.length) * 0.008 + rnd() * 0.002;               // later locks lie on top of earlier ones
    const pts = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8;
      pts.push(onSkull(dirOf(phi0 + (phiT - phi0) * t, th0 + (thT - th0) * t), lift + 0.006 * Math.sin(t * Math.PI) - (j === 0 ? 0.012 : 0)));   // the root buried in the scalp, not a blunt end
    }
    const last = pts[pts.length - 1], hang = 0.07 + rnd() * 0.11, out = last.clone().sub(c); out.y = 0; out.normalize();
    pts.push(last.clone().addScaledVector(out, 0.008).add(new THREE.Vector3(0, -hang * 0.5, -0.004)));
    pts.push(last.clone().addScaledVector(out, 0.013).add(new THREE.Vector3((rnd() - 0.5) * 0.01, -hang, -0.01)));
    const r = 0.0062 + rnd() * 0.003;
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, r, 5, false);
    const base = pos.length / 3, shade = 0.78 + rnd() * 0.36, twist = rnd();
    pos.push(...tube.attributes.position.array); nrm.push(...tube.attributes.normal.array);
    const uv = tube.attributes.uv.array;
    for (let i = 0; i < uv.length; i += 2) { uvs.push(uv[i] * 26 + twist, uv[i + 1]); col.push(shade, shade, shade); }
    for (const i of tube.index.array) ind.push(i + base);
    tube.dispose();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('dreadUv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ind);
  DREAD_GEO.set(key, g);
  return g;
}
// The dreadlocks' material: each lock in its own shade of his hair colour, a rope of twisted hair
// (diagonal grooves round it, darker in the grooves) with a little fuzz, soft and matte.
function dreadsMaterial(hairCol) {
  return athleteFlat('dreads2:' + hairCol.getHexString(), () => {
    const c = hairCol.clone(), hsl = {}; c.getHSL(hsl);
    if (hsl.l < 0.1) c.lerp(new THREE.Color('#2a1e16'), 0.3);
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0, vertexColors: true, envMapIntensity: 0.3 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 dreadUv; varying vec2 vDreadUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDreadUv = dreadUv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vDreadUv; float dHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { float tw = sin((vDreadUv.x + vDreadUv.y * 2.0) * 6.2832);            // a twisted rope
            float fuzz = dHash(floor(vDreadUv * vec2(40.0, 24.0)));
            diffuseColor.rgb *= (0.7 + 0.3 * smoothstep(-0.6, 0.8, tw)) * (0.9 + 0.2 * fuzz); }`);
    };
    m.customProgramCacheKey = () => 'athlete-dreads';
    return m;
  });
}
// The captain's armband: a band round his left upper arm, fitted to his own arm's thickness.
function armbandGeometry(A, skinPos, colour) {
  const J = athleteJoints(A), a = J.upperarm_l, b = J.lowerarm_l;
  if (!a || !b) return null;
  const axis = b.clone().sub(a).normalize(), c = a.clone().lerp(b, 0.42);
  const sp = skinPos || A.parts.skin.geometry.userData.base.pos, t = new THREE.Vector3();
  let r = 0;
  for (let i = 0; i < sp.length; i += 3) {
    t.set(sp[i] - c.x, sp[i + 1] - c.y, sp[i + 2] - c.z);
    const along = t.dot(axis); if (Math.abs(along) > 0.025) continue;
    const d = t.addScaledVector(axis, -along).length(); if (d < 0.1) r = Math.max(r, d);
  }
  const g = new THREE.CylinderGeometry(r + 0.004, r + 0.004, 0.058, 18, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)); g.translate(c.x, c.y, c.z);
  return g;
}
// Boots: his own colour (from the Player Studio), or one fixed per player from a boot-room palette.
const BOOT_PAL = ['#14171c', '#14171c', '#f4f4f4', '#f4f4f4', '#ff5a1f', '#2b7bff', '#ffd400', '#ff3d7f', '#21d07a', '#d8261d', '#9fe03c', '#7a4dff'];
const bootColourFor = lk => BOOT_PAL[hash32((lk && lk.faceSeed != null ? lk.faceSeed : 3) * 13 + 5) % BOOT_PAL.length];
// His hair, read as hair and not a moulded helmet: fine strands that run from his crown down and
// round his head (bind pose, so they move with him), each a little lighter or darker, darker at the
// roots, and a soft satin sheen in place of plastic gloss. Black hair is lifted a touch towards a
// very dark brown so the strands catch the light. With a fade, the sides and back are cut away below
// the fade line (the front stays).
function athleteHairMaterial(mat, head, fade) {
  const U = { uHead: { value: head.c.clone() }, uHeadR: { value: head.r }, uFade: { value: fade ? new THREE.Vector3(fade[0], fade[1], 1) : new THREE.Vector3(0, 0, 0) } };
  const hsl = {}; mat.color.getHSL(hsl);
  if (hsl.l < 0.1) mat.color.lerp(new THREE.Color('#241a14'), 0.2);
  mat.roughness = 0.78; mat.metalness = 0; mat.envMapIntensity = hsl.l < 0.1 ? 0.22 : 0.4;   // dark hair: no grey sheen
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHairPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHairPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vHairPos; uniform vec3 uHead; uniform float uHeadR; uniform vec3 uFade; float hairStrand = 0.5;
        float hHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float hNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hHash(i), hHash(i + vec2(1, 0)), f.x), mix(hHash(i + vec2(0, 1)), hHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 hq = (vHairPos - uHead) / uHeadR; float r = length(hq);
          vec3 d = hq / max(r, 1e-4);
          float az = atan(d.x, d.z), el = acos(clamp(d.y, -1.0, 1.0));
          // strands: fine across (azimuth), long along (from crown down), in two layers
          hairStrand = hNoise(vec2(az * 70.0, el * 5.0)) * 0.65 + hNoise(vec2(az * 190.0 + 3.1, el * 11.0)) * 0.35;
          float clump = hNoise(vec2(az * 9.0, el * 2.5));
          float root = smoothstep(0.8, 0.98, r);                       // close to the scalp: darker
          diffuseColor.rgb *= mix(0.62, 1.0, root) * (0.72 + 0.5 * hairStrand) * (0.9 + 0.2 * clump);
          if (uFade.z > 0.5) diffuseColor.a *= max(smoothstep(uFade.x, uFade.y, hq.y), smoothstep(0.25, 0.5, hq.z) * smoothstep(0.1, 0.3, hq.y)); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (0.5 - hairStrand) * 0.3, 0.45, 0.95);`);
  };
  mat.customProgramCacheKey = () => 'athlete-hair' + (fade ? '-fade' : '');
  if (fade) mat.transparent = mat.transparent || mat.alphaTest === 0;
  return mat;
}

function makeAthlete(F, A, hairSet, geo, m) {
  const g = new THREE.Group();
  const lk = m.look || null, rec = athleteRecipe(lk);
  const w = new Float32Array(A.index.targets.length); A.index.targets.forEach((id, t) => { w[t] = rec.w[id] || 0; });
  const hs = (lk ? lk.heightCm / 100 : 1.8) / A.height;
  const bw = lk ? 0.98 + lk.build / 15 * 0.04 : 1;                  // the build is in his shape; this only broadens him a little
  const holder = new THREE.Group(); holder.scale.set(S * hs * bw, S * hs, S * hs * bw); g.add(holder);
  const model = A.clone(A.scene);
  model.rotation.y = Math.PI / 2;                                    // the athlete faces +Z; our figures face +X
  holder.add(model);
  const kc = m.kitColours || { shirt: '#c62828', second: '#ffffff', shorts: '#ffffff', socks: '#c62828', pattern: 0 };
  const hairCol = new THREE.Color(HAIR_PAL[lk ? lk.hairCol : 0] || HAIR_PAL[0]).lerp(new THREE.Color('#b8b4ae'), lk ? lk.grey || 0 : 0);
  athleteIdentitySkin(A, lk);
  const group = athleteSkinGroup(lk), tint = athleteSkinTint(A, lk ? lk.skin : 2, group), eyeCell = lk ? Math.max(0, Math.min(3, lk.eyes || 0)) : 0;
  const meshes = []; model.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  let skel = null, skinMesh = null, skinPos = null, kitMat = null;
  // On his skin: the scalp his hairstyle covers, and long sleeves or gloves (see athleteSkinMaterial).
  const J = athleteJoints(A);
  const skinExtra = { head: A.head, headR: A.headR, scalpCol: hairCol.clone().multiplyScalar(0.8), scalp: rec.paintScalp === false ? null : rec.scalp, arms: [J.upperarm_l, J.hand_l, J.upperarm_r, J.hand_r], sleeve: m.sleeves || null, glove: m.handGloves || null };
  for (const o of meshes) {
    const part = o.userData.part;
    if ((part.startsWith('beard-') && part !== 'beard-' + rec.beard) || (part === 'gloves' && !m.gk)) { o.removeFromParent(); continue; }
    if (!skel) skel = o.skeleton; else o.bind(skel, o.bindMatrix);  // one skeleton for all his parts
    const src = A.parts[part].geometry, baked = bakeAthlete(src, w);
    o.geometry = baked ? baked.geo : src.userData.plain;
    o.frustumCulled = false; o.castShadow = true;
    if (part === 'skin') {
      skinMesh = o; skinPos = baked ? baked.pos : null;
      const photo = !!rec.identity;                                      // a photographic face has its own depth: no baked shading over it
      o.material = athleteSkinMaterial(o.material, tint, A.skinTex[group], eyeCell, skinExtra, photo ? null : A.detailTex || null);
      if (photo) { o.material.roughness = 0.74; o.material.envMapIntensity = 0.55; }   // the photo has its own highlights: less sheen over them
      if (!photo && !A.detailTex && A.index.detail) { const mat = o.material; athleteDetailTexture(A).then(t => { if (t) { mat.userData.skinU.uDetail.value = t; mat.userData.skinU.uDetailAmt.value = 1; } }); }
      // His own skin, as soon as it has loaded (the base's own skin is used until then).
      if (!A.skinTex[group] && A.skins[group]) {
        const mat = o.material;
        if (group.startsWith('id:')) { const sg = athleteStockGroup(lk); if (A.skinTex[sg]) mat.map = A.skinTex[sg]; mat.color.copy(athleteSkinTint(A, lk ? lk.skin : 2, sg)); }   // his stock skin until his own face arrives
        athleteSkinTexture(A, group).then(t => {
          if (t) { mat.map = t; mat.color.copy(athleteSkinTint(A, lk ? lk.skin : 2, group)); return; }
          if (!group.startsWith('id:')) return;
          const sg = athleteStockGroup(lk);                              // the identity's face is missing: his stock skin
          athleteSkinTexture(A, sg).then(t2 => { if (t2) mat.map = t2; mat.color.copy(athleteSkinTint(A, lk ? lk.skin : 2, sg)); });
        });
      }
    }
    else if (part.startsWith('beard-')) { o.material = athleteBeardMaterial(o.material, hairCol, part === 'beard-stubble'); o.renderOrder = 2; o.castShadow = false; }
    else if (part === 'hair') { o.material = o.material.clone(); o.material.color.copy(hairCol); if (o.material.transparent) { o.material.depthWrite = false; o.renderOrder = 2; o.castShadow = false; } }
    else if (part === 'kit') o.material = kitMat || (kitMat = bodyKitMaterial(o.material, kc, A.height));
    else if (part === 'gloves') o.material = athleteFlat('gloves:' + (m.gloveColour || '#f2f2f2'), () => new THREE.MeshStandardMaterial({ color: m.gloveColour || '#f2f2f2', roughness: 0.75 }));
    else if (part === 'boots') { const c = m.bootColour || bootColourFor(lk), src2 = o.material; o.material = athleteFlat('boots:' + c, () => { const b = src2.clone(); b.color.set(c); return b; }); }
  }
  // His hairstyle, bound to his own skeleton, following his head's shape (its length beyond the scalp
  // changed for some styles: what lies within the scalp's reach stays, so the hairline does not move).
  const addHair = H => {
    if (!H || !skinMesh || g.userData.hairStyle === H.style) return;
    for (const hm of H.meshes) {
      const src = hm.geometry, ref = src.userData.ref, base = src.userData.base.pos, sb = A.parts.skin.geometry.userData.base.pos;
      let gm2 = src.userData.plain;
      if (ref && (skinPos || rec.len !== 1)) {
        const pos = base.slice(), c = A.head, k = rec.len, R0 = A.headR * 0.92;
        for (let i = 0; i < ref.length; i++) {
          const o = i * 3, s = ref[i] * 3;
          if (k !== 1) { const dx = pos[o] - c.x, dy = pos[o + 1] - c.y, dz = pos[o + 2] - c.z, d = Math.hypot(dx, dy, dz); if (d > R0) { const f = (R0 + (d - R0) * k) / d; pos[o] = c.x + dx * f; pos[o + 1] = c.y + dy * f; pos[o + 2] = c.z + dz * f; } }
          if (skinPos) { pos[o] += skinPos[s] - sb[s]; pos[o + 1] += skinPos[s + 1] - sb[s + 1]; pos[o + 2] += skinPos[s + 2] - sb[s + 2]; }
        }
        gm2 = sharedGeometry(src, pos, null);
      }
      const mat = hm.material.clone(); mat.color.copy(hairCol);
      if (mat.alphaTest > 0) mat.alphaToCoverage = true;
      athleteHairMaterial(mat, headOf(A, skinPos), rec.scalp && rec.scalp.fade);    // strands, roots and a satin sheen; a fade cut away down the sides
      const mesh = new THREE.SkinnedMesh(gm2, mat);
      mesh.frustumCulled = false; mesh.castShadow = !mat.transparent; mesh.userData.part = 'hairstyle';
      if (mat.transparent) { mat.depthWrite = false; mesh.renderOrder = 2; }
      skinMesh.parent.add(mesh);
      if (hm.userData.same) mesh.bind(skel, hm.bindMatrix);
      else { const by = {}; for (const b of skel.bones) by[b.name] = b; mesh.bind(new THREE.Skeleton(hm.userData.names.map(nm => by[nm] || skel.bones[0]), hm.skeleton.boneInverses), hm.bindMatrix); }
    }
    g.userData.hairStyle = H.style;
  };
  // Dreadlocks (built, not loaded) and the captain's armband, both skinned to his own skeleton.
  if (rec.dreads && skinMesh) {
    const dm = boneSkinned(dreadsGeometry(headOf(A, skinPos), lk && lk.faceSeed != null ? lk.faceSeed : 1).clone(), dreadsMaterial(hairCol), skel, skinMesh, 'head');
    dm.castShadow = true; dm.userData.part = 'dreads';
  }
  if (m.captain && skinMesh) {
    const ag = armbandGeometry(A, skinPos);
    if (ag) { const am = boneSkinned(ag, athleteFlat('armband:' + (m.armband || '#ffd23f'), () => new THREE.MeshStandardMaterial({ color: m.armband || '#ffd23f', roughness: 0.6, side: THREE.DoubleSide })), skel, skinMesh, 'upperarm_l'); am.userData.part = 'armband'; }
  }
  const bone = name => model.getObjectByName(name);
  const spine = bone('spine_03'), handR = bone('hand_r');
  const bones = { s1: bone('spine_01'), s2: bone('spine_02'), s3: bone('spine_03'), ual: bone('upperarm_l'), uar: bone('upperarm_r'), neck: bone('neck_01'),
    thl: bone('thigh_l'), thr: bone('thigh_r'), cal: bone('calf_l'), car: bone('calf_r'), ftl: bone('foot_l'), ftr: bone('foot_r'), toel: bone('ball_l'), toer: bone('ball_r') };
  // Limb lengths from his body (muscle is in his shape already, so the bones thicken him less).
  const bd = bodyOf(lk);
  shapeBody(model, bone, lk ? { ...lk, body: { ...bd, muscle: 0.5 + (bd.muscle - 0.5) * 0.35 } } : lk);
  // Number, sponsor and crest on the shirt.
  const k = S * hs, ch = A.chest, plateScale = k * 0.92;
  if (spine && m.number != null) {
    const plate = new THREE.Mesh(geo.number, new THREE.MeshBasicMaterial({ map: numberTexture(m.number, m.lightNumber !== false, m.shirtName), transparent: true, depthWrite: false }));
    plate.rotation.y = -Math.PI / 2;
    attachToBone(g, spine, plate, new THREE.Vector3((ch.back - 0.008) * k * bw, 0.02 * k, 0), plateScale);
  }
  if (spine && m.sponsor) {
    const plate = new THREE.Mesh(geo.sponsor, new THREE.MeshBasicMaterial({ map: sponsorTexture(m.sponsor, m.lightNumber !== false), transparent: true, depthWrite: false }));
    plate.rotation.y = Math.PI / 2;
    attachToBone(g, spine, plate, new THREE.Vector3((ch.front + 0.004) * k * bw, -0.05 * k, 0), plateScale);
  }
  if (spine && m.crest) {
    const plate = new THREE.Mesh(geo.crest, new THREE.MeshBasicMaterial({ map: crestTexture(m.crest.initials, m.crest.c1, m.crest.c2), transparent: true, depthWrite: false }));
    plate.rotation.y = Math.PI / 2;
    attachToBone(g, spine, plate, new THREE.Vector3((ch.front - 0.012) * k * bw, 0.05 * k, -0.075 * k), plateScale);
  }
  const { blob, shadows } = addGroundShadows(g, geo, m);
  const mixer = new THREE.AnimationMixer(model);
  const act = {};
  for (const [key, c] of Object.entries(F.clips)) {
    const a = mixer.clipAction(c.clip);
    if (c.loop) { a.setLoop(THREE.LoopRepeat, Infinity); } else { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    a.enabled = false; act[key] = a;
  }
  for (const key of ['jogShort', 'run', 'sprintRun', 'sprintFull']) if (act[key + 'A']) act[key] = act[key + 'A'];   // his own stride lengths
  for (const key of LOCO) if (act[key]) { act[key].enabled = true; act[key].setEffectiveWeight(key === 'idle' ? 1 : 0); act[key].time = Math.random() * act[key].getClip().duration; act[key].play(); }
  g.userData = { mixer, act, model, holder, head: null, blob, shadows, sy: S * hs, cel: lk ? lk.cel : 0, mocap: true, F, body: 'athlete', athlete: rec, bones: bones.s2 && bones.s3 ? bones : null, bakeKit: () => bakeBodyKit(model, kc, A.height),
    armR: { hand: handR }, face: 0, spd: 0, lx: null, lz: 0, one: null, w: Object.fromEntries(LOCO.map(key => [key, key === 'idle' ? 1 : 0])), gait: gaitOf(lk), hairStyle: null };
  // The hairstyle now if it is loaded, otherwise as soon as it arrives.
  if (rec.hair) {
    const H = hairSet && hairSet[rec.hair];
    if (H) addHair(H); else athleteHair(A, rec.hair).then(addHair).catch(e => console.warn('Hairstyle unavailable:', rec.hair, e && e.message));
  }
  return g;
}
// The athlete and the hairstyles a set of looks needs: { A, hair } or null when the base cannot load
// in time (the match then uses the mannequins; loading carries on and is cached). A hairstyle that
// fails leaves only its wearers without hair.
export async function loadAthleteSet(looks = [], timeoutMs = 15000, lod = 'full') {
  try {
    const run = (async () => {
      const A = await athleteBase(lod);
      const styles = [...new Set(looks.map(lk => athleteRecipe(lk).hair).filter(Boolean))];
      for (const lk of looks) athleteIdentitySkin(A, lk);
      const groups = [...new Set((looks.length ? looks : [null]).flatMap(lk => { const g = athleteSkinGroup(lk); return g.startsWith('id:') ? [g, athleteStockGroup(lk)] : [g]; }))];
      const [got] = await Promise.all([Promise.allSettled(styles.map(s => athleteHair(A, s))), Promise.allSettled(groups.map(g => athleteSkinTexture(A, g))), athleteDetailTexture(A)]);
      const hair = {}; for (const r of got) if (r.status === 'fulfilled') hair[r.value.style] = r.value;
      return { A, hair };
    })();
    run.catch(() => {});                                       // a late failure after the timeout is not an error
    return await Promise.race([run, new Promise(r => setTimeout(() => r(null), timeoutMs))]);
  } catch (e) { console.warn('Athletes unavailable, using the mannequins:', e && e.message); return null; }
}
// The athlete for one look (Player Studio, award ceremonies), or null for the classic figure.
export async function athleteFor(look) {
  if (look && (look.baseBody === 'classic' || look.baseBody === 'procedural')) return null;
  return loadAthleteSet([look], 30000);
}
export function preloadAthletes(lod = 'match') { return athleteBase(lod).then(() => true, () => false); }

// Kit on the athlete: one white fabric material; the part (shirt, collar and cuffs, shorts,
// stitching, socks, sock bands, drawstring) is in the vertex colour and painted in club colours here,
// with stripes, hoops or a yoke on the shirt from the bind-pose position (as on the match kit).
function bodyKitMaterial(src, kc, height) {
  const mat = src.clone();
  mat.vertexColors = true;
  const col = c => new THREE.Color(c);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uShirt: { value: col(kc.shirt) }, uSecond: { value: col(kc.second) }, uShorts: { value: col(kc.shorts) }, uSocks: { value: col(kc.socks) }, uPat: { value: kc.pattern || 0 }, uH: { value: height || 1.67 } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKitPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKitPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKitPos;\nuniform vec3 uShirt, uSecond, uShorts, uSocks;\nuniform float uPat, uH;')
      .replace('#include <color_fragment>', `
        vec3 rc = vColor.rgb, kc = uShirt;
        if (rc.r > 0.75 && rc.g > 0.75 && rc.b > 0.75) kc = vec3(0.92);
        else if (rc.r > 0.75 && rc.g > 0.75) kc = uSecond;
        else if (rc.r > 0.75) {
          float kitH = vKitPos.y / uH, kitM = 0.0;
          if (uPat > 0.5 && uPat < 1.5) kitM = step(0.5, fract(vKitPos.x / uH * 14.0));
          else if (uPat > 1.5 && uPat < 2.5) kitM = step(0.62, fract(kitH * 16.0));
          else if (uPat > 2.5) kitM = step(0.77, kitH);
          kc = mix(uShirt, uSecond, kitM);
        }
        else if (rc.g > 0.75 && rc.b > 0.75) kc = uSecond;
        else if (rc.g > 0.75) kc = uShorts;
        else if (rc.g > 0.25) kc = uShorts * 0.82;
        else if (rc.b > 0.75) kc = uSocks;
        diffuseColor.rgb *= kc;`);
  };
  mat.customProgramCacheKey = () => 'body-kit';
  return mat;
}
// For the Studio's .glb export: the kit's club colours and pattern (painted by the shader above)
// baked into its vertex colours, so the file looks the same in any glTF viewer. The kit mesh gets
// its own geometry and a plain material meanwhile; the returned function puts the originals back.
function bakeBodyKit(model, kc, height) {
  const undo = [], col = c => new THREE.Color(c);
  const C = { shirt: col(kc.shirt), second: col(kc.second), shorts: col(kc.shorts), socks: col(kc.socks) };
  const pat = kc.pattern || 0, H = height || 1.67, fract = v => v - Math.floor(v);
  model.traverse(o => {
    if (!o.isMesh || !o.material || !o.material.customProgramCacheKey || o.material.customProgramCacheKey() !== 'body-kit') return;
    const geo = o.geometry, P = geo.attributes.position, R = geo.attributes.color;
    if (!R) return;
    const out = new Float32Array(R.count * 3), c = new THREE.Color();
    for (let i = 0; i < R.count; i++) {
      const r = R.getX(i), g = R.getY(i), b = R.getZ(i);
      if (r > 0.75 && g > 0.75 && b > 0.75) c.setScalar(0.92);
      else if (r > 0.75 && g > 0.75) c.copy(C.second);
      else if (r > 0.75) {
        const x = P.getX(i), kitH = P.getY(i) / H;
        const m = pat === 1 ? +(fract(x / H * 14) >= 0.5) : pat === 2 ? +(fract(kitH * 16) >= 0.62) : pat > 2 ? +(kitH >= 0.77) : 0;
        c.copy(C.shirt).lerp(C.second, m);
      }
      else if (g > 0.75 && b > 0.75) c.copy(C.second);
      else if (g > 0.75) c.copy(C.shorts);
      else if (g > 0.25) c.copy(C.shorts).multiplyScalar(0.82);
      else if (b > 0.75) c.copy(C.socks);
      else c.copy(C.shirt);
      out[i * 3] = c.r; out[i * 3 + 1] = c.g; out[i * 3 + 2] = c.b;
    }
    const baked = geo.clone(); baked.setAttribute('color', new THREE.BufferAttribute(out, 3));
    const plain = o.material.clone();                     // a clone drops the shader hook: a plain fabric material
    plain.vertexColors = true;
    undo.push([o, geo, o.material, baked, plain]);
    o.geometry = baked; o.material = plain;
  });
  return () => { for (const [o, geo, mat, baked, plain] of undo) { o.geometry = geo; o.material = mat; baked.dispose(); plain.dispose(); } };
}
// Club shirt for the motion-captured model. The model has no texture coordinates, so the pattern
// (1 stripes, 2 hoops, 3 dark yoke) is painted in the shader from each vertex's bind-pose position,
// which moves with the cloth as the skeleton animates.
const KIT_PATTERN = { plain: 0, 'vertical-stripes': 1, stripes: 1, 'horizontal-stripes': 2, hoops: 2, yoke: 3, sash: 3 };
function kitShirtMaterial(color, pattern, second, height) {
  const mat = new THREE.MeshLambertMaterial({ color });
  if (!pattern) return mat;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uKit2 = { value: new THREE.Color(second) };
    sh.uniforms.uPat = { value: pattern };
    sh.uniforms.uH = { value: height || 1.8 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKitPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKitPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKitPos;\nuniform vec3 uKit2;\nuniform float uPat;\nuniform float uH;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float kitH = vKitPos.y / uH, kitM = 0.0;
        if (uPat < 1.5) kitM = step(0.5, fract(vKitPos.x / uH * 14.0));
        else if (uPat < 2.5) kitM = step(0.62, fract(kitH * 16.0));
        else kitM = step(0.77, kitH);
        diffuseColor.rgb = mix(diffuseColor.rgb, uKit2, kitM);`);
  };
  mat.customProgramCacheKey = () => 'kit-shirt';
  return mat;
}

// Starts a one-shot clip (fades out locomotion) unless the same one is already running.
// A turn on the spot's facing curve at clip time t (radians, + = to his left): the build moved the
// turn out of the clip's hips into this curve (scripts/anim/retarget.js stripTurn), so it is added to
// the player's facing while the clip plays and his feet step round instead of spinning.
function turnAt(turn, t) {
  const T = turn.times, Y = turn.yaw;
  let i = 0; while (i < T.length - 1 && T[i + 1] <= t) i++;
  const j = Math.min(i + 1, T.length - 1), k = j === i || T[j] === T[i] ? 0 : Math.max(0, Math.min(1, (t - T[i]) / (T[j] - T[i])));
  return Y[i] + (Y[j] - Y[i]) * k;
}
const TURN_KEYS = ['turnL45', 'turnL90', 'turnR45', 'turnR90'];
function oneShot(u, key, { at = 0, speed = 1, hold = 0, fade = 0.12 } = {}) {
  const a = u.act[key]; if (!a) return;
  if (u.one && u.one.key === key && !u.one.done) return;
  if (u.one && u.one.a !== a) u.one.a.fadeOut(fade);
  a.enabled = true; a.reset(); a.time = Math.max(0, at); a.timeScale = speed; a.setEffectiveWeight(1); a.fadeIn(fade); a.play();
  u.one = { key, a, until: (a.getClip().duration - a.time) / Math.max(0.1, speed) + hold, age: 0, done: false };
  const L = globalThis.__animLog; if (L) L[key] = (L[key] || 0) + 1;   // test hook: which actions played
}

// Procedural layer on top of the motion-captured clips, for actions no free clip covers:
// shielding the ball (lean in, arm out, a look over the shoulder), chest control (lean back,
// arms out) and twisting the upper body into a turn with the ball. Bones are turned about world
// axes (the figure's forward, side and up), so it does not depend on each bone's local axes.
const _qa = new THREE.Quaternion(), _qp = new THREE.Quaternion();
const _fwd = new THREE.Vector3(), _side = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function turnBone(b, axis, angle) {
  if (!b || !b.parent || Math.abs(angle) < 1e-4) return;
  b.parent.updateWorldMatrix(true, false);
  b.parent.getWorldQuaternion(_qp);
  _qa.setFromAxisAngle(axis, angle);
  b.quaternion.premultiply(_qp).premultiply(_qa).premultiply(_qp.invert());
}
function layerPose(u, a, dt) {
  const B = u.bones, k = Math.min(1, dt * 8);
  u.wShield = (u.wShield || 0) + ((a.shield ? 1 : 0) - (u.wShield || 0)) * k;
  if (a.shield) u.shieldSide = a.shield;
  u.wChest = (u.wChest || 0) + ((a.chest != null ? Math.sin(Math.PI * Math.min(1, a.chest / 0.5)) : 0) - (u.wChest || 0)) * Math.min(1, dt * 16);
  u.wTwist = (u.wTwist || 0) + ((a.dribble ? Math.max(-0.35, Math.min(0.35, (a.turn || 0) * 0.05)) : 0) - (u.wTwist || 0)) * k;
  // Running with the ball: a little over it, arms out for balance, and the head down to the ball at
  // each touch and up between (he looks at the play), less of it all when he knocks it on at a sprint.
  const run = u.spd / (u.sy / S), dribbling = a.dribble && run > 0.8 && !u.one;
  u.wDrib = (u.wDrib || 0) + ((dribbling ? Math.max(0.35, Math.min(1, 1 - (run - 5) / 3)) : 0) - (u.wDrib || 0)) * Math.min(1, dt * 5);
  const D = a.drib, near = D ? Math.max(0, 1 - Math.min(D.eta != null && D.eta >= 0 ? D.eta : 9, D.since != null && D.since >= 0 ? D.since : 9) / 0.35) : 0;
  u.wLook = (u.wLook || 0) + ((dribbling ? 0.35 + 0.65 * near : 0) - (u.wLook || 0)) * Math.min(1, dt * 9);
  if (u.wShield < 0.01 && u.wChest < 0.01 && Math.abs(u.wTwist) < 0.01 && u.wDrib < 0.01) return;
  const f = u.face;
  _fwd.set(Math.cos(f), 0, -Math.sin(f)); _side.set(Math.sin(f), 0, Math.cos(f));
  if (u.wShield > 0.01) {
    const s = u.shieldSide || 1, w = u.wShield;                       // s = +1: the defender is on his left
    turnBone(B.s2, _side, -0.16 * w);                                 // a little lower, over the ball
    turnBone(B.s3, _fwd, -s * 0.13 * w);                              // lean into the defender
    turnBone(s > 0 ? B.ual : B.uar, _fwd, s * 0.8 * w);               // the arm on his side holds him off
    turnBone(B.neck, _up, s * 0.55 * w);                              // and a look over that shoulder
  }
  if (u.wChest > 0.01) {
    const w = u.wChest;
    turnBone(B.s2, _side, 0.3 * w);                                   // lean back to cushion it
    turnBone(B.ual, _fwd, 0.55 * w); turnBone(B.uar, _fwd, -0.55 * w); // arms out for balance
  }
  if (Math.abs(u.wTwist) > 0.01) turnBone(B.s3, _up, u.wTwist);
  if (u.wDrib > 0.01) {
    const w = u.wDrib;
    turnBone(B.s2, _side, -0.1 * w);                                  // over the ball
    turnBone(B.ual, _fwd, 0.24 * w); turnBone(B.uar, _fwd, -0.24 * w); // arms out for balance
    turnBone(B.neck, _side, -0.3 * u.wLook * w);                      // eyes on the ball at the touch, up between
  }
}

// Called every frame instead of pose() for a mocap figure. `a` is the same action description.
function animateFootballer(u, a, dt, t, simRate) {
  u.spd += (a.speed - u.spd) * Math.min(1, dt * 8);
  const F = u.F, sp = u.spd / (u.sy / S), k = simRate || 1;              // speed in model metres
  // ── one-shot actions from match events ──
  let want = null, opts = {};
  // Keeper and football clips from Ara 3D Gen (retargeted) where the build has them; the
  // Mesh2Motion stand-ins otherwise. Each is started so its contact frame (hands, foot or head
  // on the ball) lands when the ball does: `eta` is the time until the ball arrives.
  const C = F.clips, has = key => !!C[key];
  const meet = (key, eta, speed) => ({ at: Math.max(0, Math.min(C[key].contact || 0, (C[key].contact || 0) - Math.max(0, eta) * speed)), speed });
  if (a.injured != null) { want = a.injured < 2.4 ? 'fall' : 'getUp'; opts = { hold: 0.6 }; }
  else if (a.dive) {
    if (has('gkDiveL')) { want = a.dive.sign > 0 ? (a.dive.low ? 'gkLowL' : 'gkDiveL') : (a.dive.low ? 'gkLowR' : 'gkDiveR'); opts = meet(want, a.dive.eta ?? 0.3, 1.25 * k); }
    else { want = a.dive.sign > 0 ? 'diveL' : 'diveR'; opts = { speed: 1.6 * k }; }
  }
  else if (a.catchBall != null) { want = has('gkCatch') ? 'gkCatch' : 'block'; opts = has('gkCatch') ? meet('gkCatch', a.eta ?? 0.3, 1.2 * k) : { speed: 1.4 * k }; }
  else if (a.punch != null) { want = has('gkPunch') ? 'gkPunch' : 'block'; opts = has('gkPunch') ? meet('gkPunch', a.eta ?? 0.3, 1.2 * k) : { speed: 1.4 * k }; }
  else if (a.slide != null) { want = has('slideA') ? 'slideA' : 'slide'; opts = has('slideA') ? { at: 0.12, speed: 1.4 * k } : { at: 0.15, speed: 1.5 * k }; }
  else if (a.poke != null && a.poke < 0.3) { want = has('tackleA') ? 'tackleA' : 'kickSide'; opts = { at: has('tackleA') ? 0.1 : 0.08, speed: 1.4 * k }; }   // standing tackle: a foot in
  else if (a.gkDist && has('gkThrow')) { want = a.gkDist.kind === 'roll' ? 'gkRoll' : 'gkThrow'; opts = { at: Math.max(0, Math.min(C[want].contact - 0.1, a.gkDist.age)), speed: k }; }
  else if (a.strike != null && a.strike < 0.3 && a.headerShot && has('headerA')) {
    // A header at goal: the forehead meets the ball as it leaves.
    want = a.headerHigh && has('headerJump') ? 'headerJump' : 'headerA';
    opts = { at: Math.max(0, (C[want].contact || 0.3) - (0.11 - a.strike) - dt * k), speed: k };
  }
  else if (a.throwIn != null && has('throwIn')) { want = 'throwIn'; opts = { at: Math.max(0, Math.min(0.7, a.throwIn)), speed: k }; }
  else if (a.strike != null && a.strike < 0.3) {
    // Time the kick so the foot meets the ball as it leaves (the ball leaves 0.11 s of match time after the strike starts).
    // A shot is struck with the laces; a long or driven pass straight through the ball; a short one with the inside of the foot.
    const p = a.power || 0.6;
    const key = has('shoot') ? (p >= 0.95 ? 'shoot' : p >= 0.85 ? 'passA' : 'passIn') : p >= 0.85 ? 'kickFront' : 'kickSide', c = C[key];
    // The mixer advances by this frame's dt straight after the kick starts, hence the - dt * k.
    want = key; opts = { at: Math.max(0, (c.contact || 0.3) - (0.11 - a.strike) - dt * k), speed: k };
  }
  else if (a.header) { const jump = a.headerHigh && has('headerJump'); want = has('headerA') ? (jump ? 'headerJump' : 'headerA') : 'header'; opts = has('headerA') ? { at: jump ? 0.3 : 0.18, speed: 1.3 * k } : { at: 0.25, speed: 1.3 * k }; }
  else if (a.receive != null && a.receive < 0.7 && has('receive')) { want = a.receiveChest && has('chestCtl') ? 'chestCtl' : 'receive'; opts = { at: Math.max(0, Math.min(0.35, a.receive * k)), speed: k }; }
  else if (a.block != null) { want = 'block'; opts = { speed: 1.2 * k }; }
  // Robbed of the ball at speed: he trips over the challenge and runs on (Ara's stumble, in place).
  else if (a.stumble != null && a.stumble < 0.25 && has('stumble')) { want = 'stumble'; opts = { at: Math.min(0.15, a.stumble * k), speed: k, fade: 0.1 }; }
  else if (a.cel === 'scorer' && u.spd < 1.6) want = CEL[u.cel % CEL.length];
  else if (a.cel === 'mate' && u.spd < 1.6) want = u.cel % 2 ? 'clap' : 'celPower';
  else if (a.card || a.flagUp) want = 'call';
  else if (a.boardUp) want = 'block';
  else if (a.appeal) want = u.cel % 2 ? 'angry' : 'reject';
  // Standing, and asked to face 35° or more another way (the view sets turnStep): he turns with real
  // steps, 45° or 90° to his left or right, the lowest-priority action of all.
  else if (a.turnStep != null && !u.one && has('turnL45')) { const e = a.turnStep, big = Math.abs(e) > 1.05; want = e > 0 ? (big ? 'turnL90' : 'turnL45') : (big ? 'turnR90' : 'turnR45'); opts = { speed: k, fade: 0.15 }; }
  if (want && F.clips[want]) oneShot(u, want, opts);
  // A turn on the spot has begun: from now his facing follows its curve (the view reads u.turnCl).
  if (want && F.clips[want] && F.clips[want].turn && u.one && u.one.key === want && u.one.age === 0) u.turnCl = { key: want, a: u.one.a, face0: u.face, turn: F.clips[want].turn };
  // A finished one-shot hands back to locomotion (held poses stay while their trigger lasts). A turn on
  // the spot also gives way the moment he moves off, so his feet never step in place while he travels.
  if (u.one) {
    u.one.age += dt;
    const holding = (want === u.one.key) && (a.injured != null || a.boardUp || a.card || a.flagUp || a.cel);
    const off = TURN_KEYS.includes(u.one.key) && sp > 1.1 * Math.max(1, k);
    if ((!holding && u.one.age >= u.one.until) || off) {
      { const TL = globalThis.__turnLog; if (TL && TURN_KEYS.includes(u.one.key)) TL.push({ end: u.one.key, why: off ? 'moved' : 'ended', age: +u.one.age.toFixed(3), time: +u.one.a.time.toFixed(3), ts: +u.one.a.timeScale.toFixed(3), until: +u.one.until.toFixed(3), sp: +sp.toFixed(2) }); }   // test hook
      u.one.a.fadeOut(off ? 0.15 : 0.2); u.one.done = true; u.one = null;
    }
  }
  // ── locomotion blend by speed and direction ──
  const active = u.one ? 0 : 1;
  const sad = a.cel === 'sad', fwd = Math.cos(a.rel || 0), side = Math.sin(a.rel || 0);
  const w = { idle: 0, walk: 0, jogShort: 0, run: 0, jog: 0, sprintRun: 0, sprintFull: 0, sprint: 0, back: 0, strafeL: 0, strafeR: 0, ready: 0, gkReady: 0, tired: 0, injuredWalk: 0 };
  if (sad && sp < 1) w.tired = 1;
  else if (a.ready && sp < 2) { if (u.gk && u.act.gkReady) w.gkReady = 1; else w.ready = 1; }
  else if (sp < 0.35) { const tw = a.tired && u.act.tired ? Math.min(0.85, (a.tired - 0.5) * 2.4) : 0; w.tired = tw; w.idle = 1 - tw; }
  else if (fwd < -0.35 && sp < 4.5) { w.back = 1; }
  else if (Math.abs(side) > 0.7 && sp < 4) { w[side > 0 ? 'strafeL' : 'strafeR'] = 1; }
  else if (sp < GAIT_STEPS[0][1]) { const x = (sp - 0.35) / (GAIT_STEPS[0][1] - 0.35); w.idle = 1 - x; w.walk = x; }
  else { let i = 0; while (i < GAIT_STEPS.length - 2 && sp > GAIT_STEPS[i + 1][1]) i++; const [a0, v0] = GAIT_STEPS[i], [a1, v1] = GAIT_STEPS[i + 1], x = Math.max(0, Math.min(1, (sp - v0) / (v1 - v0))); if (u.act[a0] && u.act[a1]) { w[a0] = 1 - x; w[a1] = x; } else w.walk = 1; }
  const G = GAIT_DATA[u.athlete ? 'athlete' : 'mannequin'];
  let cyc = 0, gw = 0;
  for (const key of LOCO) {
    const ac = u.act[key]; if (!ac) continue;
    u.w[key] += ((w[key] || 0) * active - u.w[key]) * Math.min(1, dt * 7);
    const wt = u.w[key];
    ac.enabled = wt > 0.003;
    ac.setEffectiveWeight(wt);
    if (G[key]) { cyc += wt * G[key][0] * ac.getClip().duration; gw += wt; }
    else if (STRIDE[key]) ac.timeScale = Math.max(0.55, Math.min(1.7, sp / STRIDE[key] / u.gait));
  }
  // One phase for every forward gait: it advances by the ground covered over the blended gaits'
  // stride per cycle, so the planted foot stays put; each clip is placed at that phase.
  u.dribFoot = null;
  if (gw > 0.01) {
    let rate = Math.max(0, sp) / (cyc / gw) / u.gait;                      // stride cycles a second
    // Dribbling: his stride is lined up with the next touch so a foot swings through just as he
    // gets to the ball (the left foot lands at phase 0, the right at 0.5; the touch comes just
    // before). The foot that needs the smaller change is used, and the cadence changes by 15% at most.
    const D = a.drib;
    if (D && D.eta > 0.05 && D.eta < 2.5 && rate > 0.3) {
      const at = (u.phase || 0) + rate * D.eta, err = c => { let e = (c - at) % 1; if (e > 0.5) e -= 1; if (e < -0.5) e += 1; return e; };
      const eL = err(1 - DRIB_EARLY), eR = err(0.5 - DRIB_EARLY);
      u.dribFoot = Math.abs(eL) <= Math.abs(eR) ? -1 : 1;
      rate = Math.max(rate * 0.85, Math.min(rate * 1.15, rate + (u.dribFoot < 0 ? eL : eR) / D.eta));
    }
    u.phase = ((u.phase || 0) + dt * rate) % 1;
  }
  for (const key in G) { const ac = u.act[key]; if (ac && ac.enabled) { ac.timeScale = 0; ac.time = (((u.phase || 0) + G[key][1]) % 1) * ac.getClip().duration; } }
  u.mixer.update(dt);
  trunkPosture(u, dt);
  if (u.bones) layerPose(u, u.one && u.one.key === 'chestCtl' ? { ...a, chest: null } : a, dt);
  if (u.bones && a.drib && !u.one) dribbleReach(u, a.drib);
  findSupport(u, gw);
  { const L = globalThis.__animLog; if (L) { if (a.shield) L.shield = (L.shield || 0) + 1; if (a.chest != null) L.chest = (L.chest || 0) + 1; } }   // test hook
  // Test hook: how far the kicking foot is from its contact frame when the ball leaves.
  if (globalThis.__animLog && a.strike != null && u.one && /^(kick|shoot|pass)/.test(u.one.key) && !u.one.logged && a.strike >= 0.11) { u.one.logged = true; const c = F.clips[u.one.key]; (globalThis.__animLog.kickSync = globalThis.__animLog.kickSync || []).push(+(u.one.a.time - c.contact - (a.strike - 0.11) * k).toFixed(3)); }
  // Lean into turns at speed, and keeper dives fly sideways off the ground.
  u.bank = (u.bank || 0) + ((Math.max(-0.22, Math.min(0.22, (a.turn || 0) * u.spd * 0.014))) - (u.bank || 0)) * Math.min(1, dt * 6);
  let roll = -u.bank, lift = 0;
  if (a.dive && !F.clips.gkDiveL) { const wv = Math.min(1, a.dive.age / 0.2), far = Math.min(1, Math.abs(a.dive.reach) * 9); roll = a.dive.sign * 1.25 * wv * far; lift = 0.5 * wv * far; }
  if (a.header) lift = Math.max(lift, Math.sin(Math.PI * Math.min(1, a.header)) * 0.35);
  u.holder.rotation.set(roll, 0, 0);
  u.holder.position.y = lift * u.sy;
  u.blob.scale.setScalar(1 - Math.min(0.6, lift));
}

// One WebGL renderer for every match of the session. Compiling the players' and stadium's shaders
// is what made the start of a half wait (seconds on some GPUs); the renderer keeps its compiled
// programs, so only the first match of a session compiles them, and prepare() does that before
// the first frame (asynchronously where the browser can compile in parallel).
// ── Post-processing: the broadcast look ──
// The scene is drawn into a multisampled HDR buffer; bloom (high tier only) lets the floodlights,
// the sky and sunlit white kits glow a little; OutputPass applies the filmic tone curve and sRGB;
// the grade then works on the finished picture as a TV vision mixer would: a gentle S-curve, a touch
// more colour, warm highlights and cool shadows, and a soft vignette.
const GRADE_SHADER = {
  uniforms: { tDiffuse: { value: null }, uCon: { value: 0.18 }, uSat: { value: 1.08 }, uWarm: { value: 1 }, uVig: { value: 0.3 } },
  vertexShader: 'varying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uCon, uSat, uWarm, uVig; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), uCon);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c += uWarm * (vec3(0.022, 0.008, -0.02) * smoothstep(0.4, 1.0, l) + vec3(-0.008, 0.0, 0.016) * (1.0 - smoothstep(0.0, 0.35, l)));
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVig * dot(q, q) * 1.9;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};
async function makePost(renderer, scene, camera, { night = false, bloom = true, pixelRatio = 1 } = {}) {
  const jsm = './vendor/jsm/postprocessing/';
  const [{ EffectComposer }, { RenderPass }, { OutputPass }, { ShaderPass }, B] = await Promise.all([
    import(jsm + 'EffectComposer.js'), import(jsm + 'RenderPass.js'), import(jsm + 'OutputPass.js'), import(jsm + 'ShaderPass.js'), bloom ? import(jsm + 'UnrealBloomPass.js') : null]);
  const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  // Only the buffer the scene is drawn into needs multisampling: the passes swap buffers twice a
  // frame (OutputPass, the grade), so every frame starts drawing into the same, multisampled one.
  composer.renderTarget2.samples = 0;
  composer.addPass(new RenderPass(scene, camera));
  const glow = B ? new B.UnrealBloomPass(new THREE.Vector2(256, 256), night ? 0.55 : 0.2, night ? 0.6 : 0.45, night ? 0.82 : 1.0) : null;
  if (glow) composer.addPass(glow);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE_SHADER);
  Object.assign(grade.uniforms.uCon, { value: night ? 0.22 : 0.18 }); grade.uniforms.uWarm.value = night ? 0.45 : 1; grade.uniforms.uVig.value = night ? 0.4 : 0.3; grade.uniforms.uSat.value = night ? 1.04 : 1.08;
  composer.addPass(grade);
  let w = 0, h = 0, scale = 1;
  const fit = () => {
    // At most about 2 megapixels in the HDR buffers (a 1080p picture): a high-DPI laptop or a 4K
    // screen would otherwise need hundreds of MB for them; the grade upscales to the canvas.
    composer.setPixelRatio(Math.min(pixelRatio * scale, Math.sqrt(2.1e6 / Math.max(1, w * h)))); composer.setSize(w, h);
  };
  return {
    on: true, glow,
    setSize(cw, ch) { if (cw === w && ch === h) return; w = cw; h = ch; fit(); },
    setScale(k) { if (k === scale) return; scale = k; if (w && h) fit(); },
    render() { composer.render(); },
    dropBloom() { if (glow && glow.enabled) { glow.enabled = false; return true; } return false; },
    dispose() { try { composer.dispose(); if (glow) glow.dispose(); grade.material.dispose(); } catch { /* already gone */ } },
  };
}

const RENDERERS = {};
function matchRenderer(antialias) {
  const k = antialias ? 'aa' : 'plain';
  let r = RENDERERS[k];
  if (!r || r.__lost) {
    r = RENDERERS[k] = new THREE.WebGLRenderer({ antialias, powerPreference: 'high-performance' });
    r.domElement.addEventListener('webglcontextlost', () => { r.__lost = true; });
  }
  r.shadowMap.needsUpdate = true;
  return r;
}

// Compiles the shaders a match needs while the week is being simulated (advance() calls this
// before the match view exists), using a small stand-in scene: a keeper and an outfield player per
// side in an empty stadium. Their programs stay with the shared renderer for the real match.
let WARMED = null;
export function warmUp({ night = false, quality = 'auto' } = {}) {
  const key = `${night}|${quality}`;
  if (WARMED && WARMED.key === key) return WARMED.p;
  const p = (async () => {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-4000px;top:0;width:320px;height:180px;';
    document.body.appendChild(host);
    try {
      const view = await createView(host, { night, quality });
      const lu = side => [{ playerId: side === 'home' ? -1 : -3, slot: 'GK' }, { playerId: side === 'home' ? -2 : -4, slot: 'CM' }];
      const dots = side => lu(side).map((x, i) => ({ id: x.playerId, name: 'Warm Up', x: side === 'home' ? 0.1 + i * 0.3 : 0.9 - i * 0.3, y: 0.5, off: false }));
      const v = { m: { lineups: { home: lu('home'), away: lu('away'), looks: {} } }, dots: { home: dots('home'), away: dots('away') }, ball: { x: 0.5, y: 0.5, z: 0 }, sim: { t: 0, phase: 'play' }, minute: 0, score: { home: 0, away: 0 } };
      await view.prepare(v, { textures: false });   // only the shaders: the textures belong to each match
      view.dispose();
    } catch (e) { console.warn('3D warm-up skipped:', e && e.message); }
    host.remove();
  })();
  WARMED = { key, p };
  return p;
}

export async function createView(container, opts = {}) {
  const t0 = performance.now();
  if (opts.bodies && !opts.athletes) opts = { ...opts, athletes: await loadAthleteSet(opts.looks || [], 12000, 'match') };   // the athletes (cached after the first match)
  const view = await buildView(container, opts);
  if (globalThis.__m3dDebug) console.log('prepare createView', Math.round(performance.now() - t0), 'ms');
  return view;
}
async function buildView(container, { homeHue = 210, awayHue = 0, cam = () => 'tv', boards = ['THE GAFFER'], night = false, quality = 'auto', models = 'mocap', venue = {}, weather = 'clear', kits = null, badges = null, athletes = null, postFx = true } = {}) {
  let F = null;
  if (models !== 'classic') {
    try { F = await Promise.race([loadFootballer(), new Promise((_, no) => setTimeout(() => no(new Error('timed out')), 30000))]); }
    catch (e) { console.warn('Motion-captured players unavailable, using classic figures:', e.message); }
  }
  if (!container) throw new Error('no container');
  // Graphics quality: 'low' for older phones, 'high' for strong devices, 'auto' decides from the device.
  const weak = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || (navigator.deviceMemory && navigator.deviceMemory <= 4) || window.innerWidth < 720;
  const low = quality === 'low' || (quality === 'auto' && weak);
  // A phone with 8 GB or more (Chrome reports at most 8) is a recent mid-range or flagship: on
  // "auto" it keeps the phone settings (no shadows, lighter crowd) but gets the physically based
  // stadium and the broadcast grade. Every other phone keeps the light path.
  const strongPhone = quality === 'auto' && weak && (navigator.deviceMemory || 0) >= 8 && Math.min(screen.width || 0, screen.height || 0) >= 360;
  const pbr = !low || strongPhone;
  const fx = quality === 'low' || postFx === false ? 'none' : !low ? 'full' : strongPhone ? 'grade' : 'none';
  const renderer = matchRenderer(quality !== 'low');
  // The renderer is shared (the warm-up, a match, highlights): the view that draws claims it,
  // puts the canvas in its own container and sets its own size, pixel ratio and shadows.
  const self = {}, pixelRatio = Math.min(quality === 'low' ? 1 : low ? 1.75 : 2, window.devicePixelRatio || 1), shadows = !low && !night;
  renderer.__owner = self;
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  if (quality !== 'low' || pbr) { try { scene.environment = await environmentFor(renderer, 'stadium'); scene.environmentIntensity = night ? 0.18 : 0.42; } catch (e) { /* the direct lights alone */ } }
  const rain = weather === 'rain', snow = weather === 'snow', windy = weather === 'wind';
  const fogCol = night ? (snow ? 0x2a3546 : 0x16243b) : rain ? 0x9aa7b4 : snow ? 0xd9e0e8 : 0xbfe0fb;
  scene.background = new THREE.Color(fogCol);
  scene.fog = new THREE.Fog(fogCol, rain || snow ? 140 : night ? 220 : 300, rain || snow ? 420 : night ? 560 : 820);
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 900);
  camera.position.set(0, 17, 40);
  // Post-processing: the broadcast grade, and bloom on the high tier (see makePost).
  let post = null;
  if (fx !== 'none') { try { post = await makePost(renderer, scene, camera, { night, bloom: fx === 'full', pixelRatio }); } catch (e) { console.warn('Post-processing unavailable, drawing directly:', e && e.message); } }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.MeshBasicMaterial({ map: skyTexture(night, weather, pbr ? new THREE.Vector3(-58, 62, 42) : new THREE.Vector3(-45, 85, 40), (homeHue * 31 + awayHue) | 0), side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(sky);

  // Daylight: an afternoon sun from the left of the TV camera, low enough for long shadows. The
  // physically based stadium also takes the sky's image-based light, so its ambient light is lower.
  scene.add(new THREE.HemisphereLight(night ? 0x9fb4d8 : 0xdcecff, night ? 0x1d3a22 : 0x3d6b3a, night ? 0.7 : pbr ? 0.95 : 1.25));
  const sun = new THREE.DirectionalLight(pbr ? 0xffe9cc : 0xfff1d6, night ? 0 : pbr ? 2.5 : 2.1);
  sun.position.set(...(pbr ? [-58, 62, 42] : [-45, 85, 40]));
  sun.castShadow = !low && !night;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 50, bottom: -50, near: 10, far: 240 });
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe0ff, night ? 0.2 : 0.55); fill.position.set(50, 60, -40); scene.add(fill);

  // The pitch: physically based grass with blade detail on the better tiers (a sharper texture for
  // the TV camera's long lens), the plain lit texture on phones.
  let pitchMat;
  if (pbr) { const map = pitchTexture(14); map.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy()); pitchMat = pitchMaterial(map); }
  else pitchMat = new THREE.MeshLambertMaterial({ map: pitchTexture() });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PX, PZ), pitchMat);
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; scene.add(pitch);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(PX + 110, PZ + 110), pbr ? new THREE.MeshStandardMaterial({ color: 0x7c807e, roughness: 0.95 }) : new THREE.MeshLambertMaterial({ color: 0x7c807e }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; scene.add(ground);
  // Beyond the ground: parkland, then the town's skyline all round, hazed by the fog.
  {
    const land = new THREE.Mesh(new THREE.PlaneGeometry(1230, 1230), pbr ? new THREE.MeshStandardMaterial({ map: landTexture(night, snow, (homeHue * 17 + 3) | 0), roughness: 1 }) : new THREE.MeshLambertMaterial({ map: landTexture(night, snow, (homeHue * 17 + 3) | 0) }));
    land.rotation.x = -Math.PI / 2; land.position.y = -0.06; scene.add(land);
    const ringTex = skylineTexture(night, (homeHue * 131 + awayHue * 7) | 0); ringTex.repeat.set(2, 1);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(330, 330, 70, 64, 1, true), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, alphaTest: 0.02, side: THREE.BackSide, depthWrite: false }));
    ring.position.y = 34; ring.renderOrder = -1; scene.add(ring);
  }
  const nets = { '-1': buildGoal(scene, -1), '1': buildGoal(scene, 1) };
  const { crowds, flashSpots, crowdU } = buildStands(scene, homeHue, awayHue, low, venue, pbr);
  let waveT = -1, lastWave = 0;
  // Rain: streaks falling through the floodlights, recycled around the pitch.
  let rainDrops = null;
  if (rain || snow) {
    const n = (low ? 700 : 1800) * (snow ? 0.8 : 1) | 0, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 150; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * 110; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rainDrops = new THREE.Points(g, new THREE.PointsMaterial({ color: snow ? 0xffffff : 0xd8e2ee, size: snow ? 0.32 : 0.45, transparent: true, opacity: snow ? 0.85 : 0.5, depthWrite: false }));
    rainDrops.frustumCulled = false; scene.add(rainDrops);
  }
  buildFloodlights(scene, night);
  const boardMat = buildBoards(scene, boards);
  const flags = buildCornerFlags(scene);

  // ── Players ──
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const blobTex = blobTexture();
  // Skin, face, hair and eye materials per look (lit skin and close-up faces unless on low quality).
  const { geo, skins, faces, hairs, matsFor } = lookKit(!low);
  const boots = [0x15181d, 0xf2f2f2, 0xff5a1f, 0x21d07a, 0x2aa7ff].map(lam);
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: night ? 0.55 : 1 });
  const streakMat = night ? new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.4 }) : null;
  const kitCol = h => new THREE.Color().setHSL(h / 360, 0.78, 0.48);
  const team = {
    home: { hue: homeHue, pattern: Math.round(homeHue / 7) % 4, sleeve: lam(kitCol(homeHue)), shorts: lam(0xf4f4f4), sock: lam(kitCol(homeHue)) },
    away: { hue: awayHue, pattern: Math.round(awayHue / 11) % 4, sleeve: lam(kitCol(awayHue)), shorts: lam(0x1d2330), sock: lam(0x1d2330) },
  };
  // The same club pattern as the classic figures' shirts, on the motion-captured model.
  for (const t of Object.values(team)) t.shirt3d = kitShirtMaterial(kitCol(t.hue), t.pattern, t.pattern === 1 ? 0xf4f4f4 : new THREE.Color().setHSL(t.hue / 360, 0.8, 0.3), F ? F.height : 1.8);
  const gkKit = { home: ['#f2d21f', 0xf2d21f], away: ['#31d17c', 0x31d17c] };
  // Club kits chosen in the Player Studio's kit workshop (colours, pattern, goalkeeper kit).
  for (const side of ['home', 'away']) {
    const k = kits && kits[side]; if (!k || !k.shirt) continue;
    const t = team[side], shirt = new THREE.Color(k.shirt), hsl = {}; shirt.getHSL(hsl);
    t.hue = Math.round(hsl.h * 360); t.pattern = KIT_PATTERN[k.pattern] ?? 0;
    t.sleeve = lam(shirt); t.shorts = lam(new THREE.Color(k.shorts || '#f4f4f4')); t.sock = lam(new THREE.Color(k.socks || k.shirt));
    t.shirt3d = kitShirtMaterial(shirt, t.pattern, new THREE.Color(k.second || '#ffffff'), F ? F.height : 1.8);
    if (k.gk) gkKit[side] = [k.gk, new THREE.Color(k.gk).getHex()];
  }
  // Kit colours for the realistic bodies (their kit is coded by part and painted in these colours).
  const hex = c => '#' + new THREE.Color(c).getHexString();
  for (const side of ['home', 'away']) {
    const t = team[side], k = kits && kits[side];
    t.kc = k && k.shirt ? { shirt: k.shirt, second: k.second || '#ffffff', shorts: k.shorts || '#f4f4f4', socks: k.socks || k.shirt, pattern: t.pattern }
      : { shirt: hex(kitCol(t.hue)), second: t.pattern === 1 ? '#f4f4f4' : hex(new THREE.Color().setHSL(t.hue / 360, 0.8, 0.3)), shorts: hex(t.shorts.color), socks: hex(t.sock.color), pattern: t.pattern };
  }
  const gloves = lam(0xffffff);
  const players = { home: [], away: [] };
  const refMats = { shirt: new THREE.MeshLambertMaterial({ map: shirtTexture(0, 0, null, '#16181c') }), sleeve: lam(0x16181c), shorts: lam(0x16181c), sock: lam(0x16181c), skin: skins[1], face: faces[1], hair: hairs[0], hairSoft: hairs[0], hairStyle: 0, boot: boots[0], blob: blobMat };
  const official = (lkSkin, style) => {
    const mats = { ...refMats, skin: skins[lkSkin], face: faces[lkSkin], hairStyle: style };
    return F ? makeFootballer(F, geo, mats) : makePlayer(geo, mats);
  };
  const referee = official(1, 0); referee.position.set(-6, 0, 8); scene.add(referee);
  // Cards in the referee's hand
  const cardY = new THREE.Mesh(geo.card, new THREE.MeshBasicMaterial({ color: 0xffd400, side: THREE.DoubleSide }));
  const cardR = new THREE.Mesh(geo.card, new THREE.MeshBasicMaterial({ color: 0xe0161f, side: THREE.DoubleSide }));
  for (const cd of [cardY, cardR]) { cd.visible = false; if (referee.userData.mocap) attachToBone(referee, referee.userData.armR.hand, cd, new THREE.Vector3(0.04, 0.12, 0), S); else { cd.position.set(0.02, -0.11, 0); referee.userData.armR.hand.add(cd); } }
  // Two assistant referees on the touchlines, each covering a half, with a flag
  const flagMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide });
  const assistants = [{ fig: official(4, 2), side: 1, z: -(W / 2 + 1.2), x: 20 }, { fig: official(6, 1), side: -1, z: W / 2 + 1.2, x: -20 }];
  for (const as of assistants) {
    const pole = new THREE.Mesh(geo.pole, refMats.sleeve), fl = new THREE.Mesh(geo.flag, flagMat);
    pole.rotation.z = -Math.PI / 2; fl.position.set(0, 0.6, 0); pole.add(fl);
    if (as.fig.userData.mocap) { pole.rotation.set(0, 0, 0.35); attachToBone(as.fig, as.fig.userData.armR.hand, pole, new THREE.Vector3(0.05, -0.02, 0), S); } else { pole.position.set(0, -0.05, 0); as.fig.userData.armR.hand.add(pole); }
    as.fig.position.set(as.x, 0, as.z); scene.add(as.fig);
  }
  // Fourth official at halfway with the substitution board
  const fourth = official(3, 3); fourth.position.set(0, 0, W / 2 + 3.2); fourth.userData.face = -Math.PI / 2; fourth.rotation.y = -Math.PI / 2; scene.add(fourth);
  const boardCanvas = document.createElement('canvas'); boardCanvas.width = 128; boardCanvas.height = 88;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  const subBoard = new THREE.Mesh(geo.board, [refMats.sleeve, refMats.sleeve, refMats.sleeve, refMats.sleeve, new THREE.MeshBasicMaterial({ map: boardTex }), new THREE.MeshBasicMaterial({ map: boardTex })]);
  subBoard.visible = false; scene.add(subBoard);
  let boardShown = null;
  function drawBoard(outN, inN) {
    const g = boardCanvas.getContext('2d');
    g.fillStyle = '#05070a'; g.fillRect(0, 0, 128, 88);
    g.font = 'bold 36px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ff2b2b'; g.fillText(String(outN).padStart(2, '0'), 64, 24);
    g.fillStyle = '#2bff6a'; g.fillText(String(inN).padStart(2, '0'), 64, 66);
    boardTex.needsUpdate = true;
  }

  // The ball: already drawn about twice real size so it reads at match distance; a slight glow keeps
  // it white under floodlights and a thin dark outline separates it from white lines, kits and sky.
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 20, 16), pbr ? new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.42, metalness: 0, emissive: 0x303030 }) : new THREE.MeshLambertMaterial({ map: ballTexture(), emissive: 0x3a3a3a }));
  ball.castShadow = true; scene.add(ball);
  const ballEdge = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 1.13, 16, 12), new THREE.MeshBasicMaterial({ color: 0x0a0f18, side: THREE.BackSide, transparent: true, opacity: 0.7 }));
  ball.add(ballEdge);
  const ballBlob = new THREE.Mesh(geo.blob, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); ballBlob.rotation.x = -Math.PI / 2; ballBlob.position.y = 0.035; ballBlob.renderOrder = 1; scene.add(ballBlob);
  // Trail behind a fast ball
  const TRAIL = 7, trailGeo = new THREE.SphereGeometry(BALL_R * 0.85, 8, 6), trail = [], hist = [];
  for (let i = 0; i < TRAIL; i++) { const tm = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); tm.visible = false; scene.add(tm); trail.push(tm); }
  // Marker for the player on the ball: a ring at his feet and a pointer over his head
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 28), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.renderOrder = 2; scene.add(ring);
  const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 4), new THREE.MeshBasicMaterial({ color: 0xffe14d })); pointer.rotation.x = Math.PI; scene.add(pointer);

  // ── Particles: turf spray on a kick, confetti on a goal ──
  const PN = low ? 160 : 300;
  const pPos = new Float32Array(PN * 3).fill(-999), pCol = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3), pLife = new Float32Array(PN), pGrav = new Float32Array(PN);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.42, vertexColors: true, transparent: true, depthWrite: false }));
  points.frustumCulled = false; scene.add(points);
  let pNext = 0;
  const tmpCol = new THREE.Color();
  function emit(x, y, z, vx, vy, vz, color, life, grav) {
    const i = pNext; pNext = (pNext + 1) % PN;
    pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z; pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
    tmpCol.set(color); pCol[i * 3] = tmpCol.r; pCol[i * 3 + 1] = tmpCol.g; pCol[i * 3 + 2] = tmpCol.b; pLife[i] = life; pGrav[i] = grav;
  }
  // Camera flashes in the stands
  const FN = 40, fPos = new Float32Array(FN * 3).fill(-999), fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const flashes = new THREE.Points(fGeo, new THREE.PointsMaterial({ size: 2.2, color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  flashes.frustumCulled = false; flashes.visible = false; scene.add(flashes);

  const look = new THREE.Vector3(0, 0, 0), camTarget = new THREE.Vector3(), tmp = new THREE.Vector3(), prevBall = new THREE.Vector3();
  const label = container.querySelector('#mvLabel');
  let viewW = 640, viewH = 360;
  function resize() {
    const w = container.clientWidth || 640, h = container.clientHeight || 360;
    viewW = w; viewH = h;
    if (renderer.__owner === self) renderer.setSize(w, h, false);
    if (post) post.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function own() {
    if (renderer.__owner === self && renderer.domElement.parentNode === container) return;
    renderer.__owner = self;
    if (renderer.domElement.parentNode !== container) container.prepend(renderer.domElement);
    renderer.setPixelRatio(pixelRatio * gov.scale); renderer.shadowMap.enabled = shadows; renderer.shadowMap.needsUpdate = true;
    resize();
  }
  resize();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(container);

  const subsOn = { home: 0, away: 0 };
  function buildFigure(v, side, i, d, number) {
    const lineup = (v.m.lineups && v.m.lineups[side]) || [];
    const entry = lineup.find(x => x.playerId === d.id) || lineup[i];
    const lk = (entry && entry.playerId === d.id && entry.look) || ((v.m.lineups || {}).looks || {})[d.id] || null;
    const gk = !!(entry && entry.slot === 'GK' && entry.playerId === d.id) || (lk && lk.gk);
    const tm = team[side];
    const kit = gk
      ? { shirt: new THREE.MeshLambertMaterial({ map: shirtTexture(0, 0, number, gkKit[side][0]) }), sleeve: lam(gkKit[side][1]), shorts: lam(0x20242c), sock: lam(gkKit[side][1]), glove: gloves }
      : { shirt: new THREE.MeshLambertMaterial({ map: shirtTexture(tm.hue, tm.pattern, number) }), shirt3d: tm.shirt3d, sleeve: tm.sleeve, shorts: tm.shorts, sock: tm.sock };
    const n = Math.abs(Number(d.id) || i * 7 + 3);
    const bd = badges && badges[side];
    const mats = { ...kit, ...matsFor(lk), look: lk, hairStyle: (n >> 4) % 4, boot: boots[(n >> 1) % boots.length], blob: blobMat, streak: streakMat, number, lightNumber: !gk, shirtName: String(d.name || '').split(' ').slice(-1)[0], detail: !low,
      sponsor: !gk && bd ? bd.sponsor : null, crest: bd && bd.crest ? bd.crest : null };
    // The captain's armband; long sleeves (most keepers; many players on a cold or wet night, a few on
    // any night) and gloves in the snow or a wet night — fixed per player for the match.
    const hh = hash32(n * 17 + 11) % 100, cold = weather === 'snow' || (weather === 'rain' && night);
    mats.captain = !!(entry && entry.cap && entry.playerId === d.id);
    mats.sleeves = gk ? (hh < 70 ? gkKit[side][0] : null) : (cold ? hh < 65 : night ? hh < 14 : hh < 5) ? team[side].kc.shirt : null;
    mats.handGloves = !gk && (weather === 'snow' ? hh % 7 < 4 : cold ? hh % 7 < 2 : false) ? (hh % 2 ? '#15171c' : team[side].kc.shirt) : null;
    // The athlete when it is loaded (unless his Studio profile asks for the classic figure).
    const ath = F && athletes && !(lk && (lk.baseBody === 'classic' || lk.baseBody === 'procedural'));
    if (ath) Object.assign(mats, { gk, gloveColour: gk ? '#f4f4f4' : null, kitColours: gk ? { shirt: gkKit[side][0], second: '#20242c', shorts: '#20242c', socks: gkKit[side][0], pattern: 0 } : team[side].kc });
    const p = ath ? makeAthlete(F, athletes.A, athletes.hair, geo, mats) : F ? makeFootballer(F, geo, mats) : makePlayer(geo, mats);
    p.userData.gk = gk; p.userData.pid = d.id; p.userData.number = number;
    p.userData.face = side === 'home' ? 0 : Math.PI;
    scene.add(p);
    return p;
  }
  function ensurePlayers(v) {
    for (const side of ['home', 'away']) {
      if (!players[side].length) {
        let num = 1;
        const lineup = (v.m.lineups && v.m.lineups[side]) || [];
        v.dots[side].forEach((d, i) => { const gk = lineup[i] && lineup[i].slot === 'GK'; players[side].push(buildFigure(v, side, i, d, gk ? 1 : ++num)); });
        continue;
      }
      // A substitute coming on gets his own face and build (and a squad number from 12 up).
      v.dots[side].forEach((d, i) => {
        const old = players[side][i];
        if (!old || old.userData.pid === d.id || d.id == null) return;
        const outN = old.userData.number, inN = 12 + subsOn[side]++;
        const fresh = buildFigure(v, side, i, d, inN);
        fresh.position.copy(old.position); fresh.userData.face = old.userData.face; fresh.userData.lx = old.userData.lx; fresh.userData.lz = old.userData.lz;
        scene.remove(old);
        players[side][i] = fresh;
        drawBoard(outN, inN); boardShown = { until: performance.now() + 4200 };
      });
    }
  }

  const wrap = d => { while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  const turn = (u, want, k) => { const step = wrap(want - u.face) * Math.min(1, k); u.face += step; return step; };
  let lastNow = 0, lastStrike = null, lastCel = null, lastSimT = null;
  const refPos = { x: -6, z: 8 };
  // Frame-time governor ("auto" quality): holds the frame rate (60 on a computer, 30 on a phone) by
  // drawing fewer pixels when the graphics cannot keep up, and more again when they can. Step by
  // step: resolution to three quarters, then no bloom, then resolution to the floor, then (still
  // over 50 ms a frame) no post-processing. A frame whose main-thread work alone takes most of it is
  // not helped by fewer pixels, so nothing changes then. ema: frame interval, cpu: main-thread time.
  const gov = { on: quality === 'auto', scale: 1, ema: 0, cpu: 0, n: 0, at: 0, steps: [], target: weak ? 1000 / 30 : 1000 / 58, min: weak ? 0.6 : 0.65 };
  function setScale(k) {
    gov.scale = Math.round(k * 1000) / 1000;
    renderer.setPixelRatio(pixelRatio * gov.scale);
    if (post && post.setScale) post.setScale(gov.scale);
  }
  function govern(now) {
    // Decide on at least 2 s and 20 frames since the last change (a slow device still gets there soon).
    if (!gov.on || gov.n < 20 || now - gov.at < 2000) return;
    const slow = gov.ema > gov.target * 1.18, fast = gov.ema < gov.target * 0.72, cpuBound = gov.cpu > gov.ema * 0.7;
    let did = null;
    if (slow && !cpuBound) {
      if (gov.scale > 0.76) { setScale(Math.max(0.75, gov.scale * 0.87)); did = 'scale ' + gov.scale; }
      else if (post && post.on && post.glow && post.glow.enabled) { post.dropBloom(); did = 'bloom off'; }
      else if (gov.scale > gov.min + 0.005) { setScale(Math.max(gov.min, gov.scale * 0.87)); did = 'scale ' + gov.scale; }
      // Last resort, under 20 fps at the floor: drawing straight to the screen recompiles every shader
      // once (a hitch of a second or more), so only when the frame rate is that poor.
      else if (post && post.on && gov.ema > 50) { post.on = false; did = 'post off'; }
    } else if (fast && gov.scale < 1 && now - gov.at > 5000) { setScale(Math.min(1, gov.scale * 1.1)); did = 'scale ' + gov.scale; }
    if (did) { gov.steps.push(did); gov.at = now; gov.n = 0; gov.ema = 0; gov.cpu = 0; if (globalThis.__m3dDebug) console.log('frame governor:', did); }
  }

  return {
    render(v, now) {
      own();
      ensurePlayers(v);
      const t = now / 1000, sim = v.sim || {};
      const lensK = (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(18))) ** 2;   // a long lens makes far players look near
      // (a gap of over 1.5 s is the tab in the background or a pause, not drawing)
      if (lastNow) { const ms = now - lastNow; if (ms > 0 && ms < 1500) { gov.ema = gov.ema ? gov.ema * 0.94 + ms * 0.06 : ms; gov.n++; } }
      govern(now);
      renderer.info.autoReset = false; renderer.info.reset();          // count the whole frame (scene and post passes)
      const dt = lastNow ? Math.min(0.1, Math.max(0.001, (now - lastNow) / 1000)) : 0.016; lastNow = now;
      const simRate = lastSimT == null ? 1 : Math.max(0.3, Math.min(3, (sim.t - lastSimT) / dt));
      const frozen = sim.t === lastSimT; lastSimT = sim.t;                 // paused: hold the pose
      const cel = sim.phase === 'celebrate' ? sim.celebrate : null;
      const bx = (v.ball.x - 0.5) * L, bz = (v.ball.y - 0.5) * W, by = BALL_R + (v.ball.z || 0) * 6;
      const strikeAge = sim.strike ? sim.t - sim.strike.t0 : 9, tackleAge = sim.tackle ? sim.t - sim.tackle.t0 : 9;
      let ballFix = null;
      const threat = !!sim.attack && sim.phase === 'play';

      for (const side of ['home', 'away']) {
        v.dots[side].forEach((d, i) => {
          const p = players[side][i]; if (!p) return;
          p.visible = !d.off;
          if (d.off) return;
          const u = p.userData;
          const px = (d.x - 0.5) * L, pz = (d.y - 0.5) * W;
          const mvx = u.lx == null ? 0 : px - u.lx, mvz = u.lx == null ? 0 : pz - u.lz;
          const speed = frozen ? 0 : Math.hypot(mvx, mvz) / dt;
          u.lx = px; u.lz = pz;
          p.position.x = px + (u.offX || 0); p.position.z = pz + (u.offZ || 0);   // (with the turning offset, pivotStep; held while paused)
          { const hd = p.userData.head, det = hd && hd.userData.detail; if (det) det.visible = camera.position.distanceToSquared(p.position) * lensK < 324; }   // eyes and lips only when he is as large as at 18 m with the standard lens
          if (frozen) return;
          const a = { speed: Math.min(speed, 11), power: 1 };
          const isHolder = sim.poss === side && sim.holder === i;
          const ballNear = Math.hypot(bx - px, bz - pz);
          if (sim.injured && sim.injured.side === side && sim.injured.idx === i && sim.t - sim.injured.t0 < 3.2) a.injured = sim.t - sim.injured.t0;
          else if (cel) a.cel = side !== cel.side ? 'sad' : i === cel.scorer ? 'scorer' : u.gk ? null : 'mate';
          else if (sim.dive && sim.dive.side === side && sim.dive.idx === i && sim.phase === 'shot') {
            const age = sim.t - sim.dive.t0;
            const eta = sim.shot ? sim.shot.t0 + sim.shot.dur - sim.t : 0.2;
            a.eta = eta;
            if (sim.dive.kind === 'catch') a.catchBall = age; else if (sim.dive.kind === 'punch') a.punch = age;
            else if (sim.dive.kind !== 'watch') {
              // The side he dives to is decided when the shot is struck and kept for the whole dive.
              if (u.diveT0 !== sim.dive.t0) { u.diveT0 = sim.dive.t0; u.diveSign = (Math.sign(sim.dive.y - d.y) || 1) * (Math.cos(u.face) >= 0 ? 1 : -1); }
              a.dive = { age, eta, low: (sim.dive.z ?? 0.2) < 0.1, reach: sim.dive.y - d.y, sign: u.diveSign };
            }
          }
          else if (sim.claim && sim.claim.side === side && sim.claim.idx === i && sim.t > sim.claim.at - 0.5 && sim.t < sim.claim.at + 0.7) { a.catchBall = sim.t - (sim.claim.at - 0.5); a.eta = sim.claim.at - sim.t; }   // comes for a corner and claims it
          else if (sim.block && sim.block.side === side && sim.block.idx === i && sim.t - sim.block.t0 < 0.7) a.block = sim.t - sim.block.t0;
          else if (!u.gk && by > 1.5 && by < 3 && ballNear < 1.3 && (sim.pass || sim.phase === 'shot')) { u.hd = (u.hd || 0) + dt * 2.2; a.header = Math.min(1, u.hd); a.headerHigh = by > 2.3; }
          else if (sim.throwIn && sim.throwIn.side === side && sim.throwIn.idx === i && sim.t >= sim.throwIn.at - 0.8 && sim.t < sim.throwIn.at + 0.6) a.throwIn = sim.t - (sim.throwIn.at - 0.8);
          else if (sim.gkBall && sim.gkBall.side === side && sim.poss === side && sim.gkBall.idx === i && sim.t >= sim.gkBall.at - (sim.gkBall.kind === 'roll' ? 0.72 : 0.62) && sim.t < sim.gkBall.at + 0.6) a.gkDist = { kind: sim.gkBall.kind, age: sim.t - (sim.gkBall.at - (sim.gkBall.kind === 'roll' ? 0.72 : 0.62)) };
          else if (sim.receiving && sim.receiving.side === side && sim.receiving.idx === i && sim.t - sim.receiving.t0 < 0.8) { a.receive = sim.t - sim.receiving.t0; a.receiveChest = !!sim.receiving.chest; }
          else if (sim.touch && sim.touch.chest && sim.touch.side === side && sim.touch.idx === i && sim.t - sim.touch.t0 < 0.5) a.chest = sim.t - sim.touch.t0;
          else if (sim.touch && sim.touch.side === side && sim.touch.idx === i && sim.t - sim.touch.t0 < 0.35) a.touch = sim.t - sim.touch.t0;
          else if (sim.tackle && sim.tackle.side === side && sim.tackle.idx === i && tackleAge < 0.6) { if (sim.tackle.kind === 'standing') a.poke = tackleAge; else a.slide = tackleAge; }
          else if (sim.strike && sim.strike.side === side && sim.strike.idx === i && strikeAge < 0.55) { a.strike = strikeAge; a.power = sim.strike.power || 0.7; a.headerShot = !!sim.strike.header; a.headerHigh = (sim.strike.z0 || 0) > 0.38; }
          else if (sim.phase === 'held' && !sim.goalKick && isHolder && u.gk) a.hold = true;
          if (sim.tackle && sim.tackle.lost === i && sim.tackle.side !== side && tackleAge < 0.25 && a.injured == null && speed > 2.2 * Math.max(1, simRate)) a.stumble = tackleAge;   // robbed at speed
          else if (u.gk && threat && sim.attack.side !== side) a.ready = true;
          // Tired legs (the view's fatigue from his stamina and the minutes played): standing well away
          // from the ball late on, he stoops to get his breath back.
          if (d.tired > 0.5 && !u.gk && !cel && !threat && a.strike == null && ballNear > 16) a.tired = d.tired;
          // Where he looks: the man on the ball and anyone sprinting face the way they run; everyone
          // else keeps his body towards the ball and back-pedals or side-steps (as real players do).
          const moveAng = Math.atan2(-mvz, mvx), ballAng = Math.atan2(-(bz - pz), bx - px), ballDist = Math.hypot(bx - px, bz - pz);
          const dribble = isHolder && sim.phase === 'play' && !sim.pass;
          // The dribble's timing in view seconds: until the next touch, and since the last one.
          // Only real touches count (not the moment he takes over the ball), and only with the ball at his feet.
          if (dribble && sim.drib && sim.drib.side === side && sim.drib.idx === i && ballNear < 2.5) {
            const tc = sim.touch && sim.touch.side === side && sim.touch.idx === i && !sim.touch.chest ? sim.touch : null;
            a.drib = { eta: (sim.drib.next - sim.t) / simRate, since: tc ? (sim.t - tc.t0) / simRate : null, t0: tc ? tc.t0 : null, foot: sim.drib.nextFoot || 1, lastFoot: tc ? tc.foot : null, why: tc ? tc.why : null };
          }
          const jockey = !dribble && !cel && speed < 3.6 && ballDist > 1.5;
          let want = speed < 0.9 || jockey || a.dive || a.ready || a.hold ? ballAng : moveAng;
          if (a.strike != null && sim.strike.dir) want = Math.atan2(-sim.strike.dir[1] * W, sim.strike.dir[0] * L);
          if (a.cel === 'sad' && speed < 0.9) want = u.face;
          // Standing still, he turns with steps instead of spinning on the spot: a turn of 35° or more
          // starts a recorded turn (animateFootballer, from a.turnStep) and, while it plays, his facing
          // follows its curve; smaller corrections turn him slowly. Anything else turns him as before.
          let turned;
          const tc = u.turnCl;
          if (tc && u.one && u.one.a === tc.a && !u.one.done) { const f = tc.face0 + turnAt(tc.turn, tc.a.time); turned = wrap(f - u.face); u.face = f; }
          else {
            if (tc) { const TL = globalThis.__turnLog; if (TL) TL.push({ key: tc.key, turned: +(THREE.MathUtils.radToDeg(wrap(u.face - tc.face0))).toFixed(1), at: +tc.a.time.toFixed(2), cut: tc.a.time < tc.a.getClip().duration - 0.05 }); u.turnCl = null; }   // done, or cut short: he faces where the turn left him (a test hook logs it)
            const still = u.mocap && u.F && u.F.clips.turnL45 && !u.one && !dribble && speed < 0.45 * Math.max(1, simRate) && (u.spd || 0) < 0.6 * Math.max(1, simRate) && a.strike == null && a.dive == null && a.catchBall == null && a.punch == null
              && a.injured == null && !a.cel && !a.ready && !a.hold && a.receive == null && a.chest == null && a.throwIn == null && a.gkDist == null && a.block == null && !a.header && !a.card && !a.appeal && !a.boardUp && a.stumble == null;
            const err = wrap(want - u.face);
            if (still && Math.abs(err) > 0.6) { a.turnStep = err; turned = 0; }
            else turned = turn(u, want, dt * (still ? 1.5 : a.strike != null ? 22 : 9));
          }
          pivotStep(u, p, px, pz, turned, dt, !dribble);
          p.rotation.y = u.face;
          if (u.shadows) u.shadows.rotation.y = -u.face;
          a.turn = turned / dt; a.rel = speed > 0.5 ? wrap(moveAng - u.face) : 0; a.look = wrap(ballAng - u.face); a.near = ballDist < 7 && by < 1.2; a.dribble = dribble;
          // Shielding: the man on the ball with an opponent tight beside or behind him.
          if (dribble && u.bones) {
            let best = 2.4, lzB = 0;
            for (const od of v.dots[side === 'home' ? 'away' : 'home']) {
              if (od.off) continue;
              const dx = (od.x - 0.5) * L - px, dz = (od.y - 0.5) * W - pz, dd = Math.hypot(dx, dz);
              if (dd >= best) continue;
              const lx = dx * Math.cos(u.face) - dz * Math.sin(u.face);
              if (lx > 1.0) continue;                                  // in front of him: not shielding, taking him on
              best = dd; lzB = dx * Math.sin(u.face) + dz * Math.cos(u.face);
            }
            if (best < 2.4) a.shield = lzB < 0 ? 1 : -1;
          }
          if (!a.header) u.hd = 0;
          if (sim.card && sim.t - sim.card.t0 < 2.5 && sim.card.side === side && i !== sim.card.idx && !cel) { const bk = (v.dots[side] || [])[sim.card.idx]; if (bk && Math.hypot(bk.x - d.x, (bk.y - d.y) * 0.65) < 0.08) a.appeal = true; }
          if (u.mocap) animateFootballer(u, a, dt, t, simRate); else pose(u, a, dt, t, i);
          if (a.drib && u.mocap) { const c = dribbleContact(u, a.drib, bx, bz); if (c) ballFix = c; const st = globalThis.__dribStat; if (st) { st.drib = (st.drib || 0) + 1; if (c) st.reach = (st.reach || 0) + 1; } }   // (a test hook counts)
        });
      }

      // Referee keeps up with play, a few metres off the ball; for a card he goes to the player.
      const card = sim.card && sim.t - sim.card.t0 < 3 ? sim.card : null;
      const booked = card ? (v.dots[card.side] || [])[card.idx] : null;
      cardY.visible = cardR.visible = false;
      if (!frozen) {
        let rx = Math.max(-L / 2 + 4, Math.min(L / 2 - 4, bx - 7)), rz = Math.max(-W / 2 + 4, Math.min(W / 2 - 4, bz + (bz > 0 ? -9 : 9)));
        if (booked) { rx = (booked.x - 0.5) * L - 1.6; rz = (booked.y - 0.5) * W + 0.4; }
        const dx = rx - refPos.x, dz = rz - refPos.z, dist = Math.hypot(dx, dz), u = referee.userData;
        const stepLen = Math.min(dist, (dist > 4 ? 6.5 : dist > 1.5 ? 2.5 : 0) * dt);
        if (dist > 0.01) { refPos.x += dx / dist * stepLen; refPos.z += dz / dist * stepLen; }
        referee.position.set(refPos.x, 0, refPos.z);
        const refTurn = turn(u, stepLen / dt > 0.9 ? Math.atan2(-dz, dx) : Math.atan2(-(bz - refPos.z), bx - refPos.x), dt * 8);
        referee.rotation.y = u.face;
        const showing = booked && dist < 2.2;
        if (showing) (card.color === 'red' ? cardR : cardY).visible = true;
        const refA = { speed: stepLen / dt, power: 1, turn: refTurn / dt, rel: 0, look: wrap(Math.atan2(-(bz - refPos.z), bx - refPos.x) - u.face), card: showing };
        if (u.mocap) animateFootballer(u, refA, dt, t, simRate); else pose(u, refA, dt, t, 30);
        // Assistants run the line, level with play in their half
        for (const as of assistants) {
          const ux = as.fig.userData;
          const target = as.side > 0 ? Math.max(4, Math.min(L / 2 - 2, bx + 3)) : Math.min(-4, Math.max(-L / 2 + 2, bx - 3));
          const offs = sim.offside && sim.t - sim.offside.t0 < 2.4 && Math.sign(sim.offside.x - 0.5) === as.side ? sim.offside : null;   // offside in his half: he stops, flag up
          const dx2 = target - as.x, st2 = offs ? 0 : Math.sign(dx2) * Math.min(Math.abs(dx2), (Math.abs(dx2) > 6 ? 6.5 : Math.abs(dx2) > 1 ? 2.2 : 0) * dt);
          as.x += st2; as.fig.position.x = as.x;
          const faceIn = as.z < 0 ? -Math.PI / 2 : Math.PI / 2;
          turn(ux, faceIn, dt * 6); as.fig.rotation.y = ux.face;
          const asA = { speed: Math.abs(st2) / dt, rel: Math.sign(st2) * (as.z < 0 ? 1 : -1) * Math.PI / 2, power: 1, look: wrap(Math.atan2(-(bz - as.fig.position.z), bx - as.x) - ux.face), flag: true, flagUp: !!offs };
          if (ux.mocap) animateFootballer(ux, asA, dt, t, simRate); else pose(ux, asA, dt, t, 40 + as.side);
        }
        const boardUp = boardShown && now < boardShown.until;
        subBoard.visible = !!boardUp;
        if (boardUp) subBoard.position.set(0.5, 2.55 * S, W / 2 + 3.2);
        const fA = { speed: 0, power: 1, rel: 0, look: wrap(Math.atan2(-(bz - W / 2 - 3.2), bx) - fourth.userData.face), boardUp };
        if (fourth.userData.mocap) animateFootballer(fourth.userData, fA, dt, t, simRate); else pose(fourth.userData, fA, dt, t, 50);
      }

      // Ball: position, spin from its movement, shadow, trail. At a dribbling touch the ball is drawn
      // at the boot that plays it (a correction of at most 45 cm, faded in and out over the 0.3 s
      // around the contact), so the foot is seen to meet it.
      let rbx = bx, rbz = bz;
      if (ballFix && by < BALL_R + 0.3) {
        const dx = ballFix.x - bx, dz = ballFix.z - bz, dd = Math.hypot(dx, dz);
        if (dd < 0.8) { const k = ballFix.w * Math.min(1, 0.45 / Math.max(1e-6, dd)); rbx += dx * k; rbz += dz * k; }
        const D = globalThis.__dribLog; if (D && ballFix.w > 0.7) D.push([+dd.toFixed(3), +ballFix.w.toFixed(2), +(-(dx * Math.cos(ballFix.f) - dz * Math.sin(ballFix.f))).toFixed(3), +(-(dx * Math.sin(ballFix.f) + dz * Math.cos(ballFix.f))).toFixed(3), ballFix.why || (ballFix.eta ? 'before' : '?')]);    // test hook: the boot-to-ball gap near contact (before the correction), how near, and the ball's offset from the boot: ahead (+) and to his right (+)
      }
      ballFix = null;
      ball.position.set(rbx, by, rbz);
      tmp.copy(ball.position).sub(prevBall); prevBall.copy(ball.position);
      const moved = tmp.length(), ballSpeed = moved / dt;
      // Spin: on the ground it rolls with its movement; a lofted pass carries backspin, a curling
      // ball spins about its upright axis (the side it bends to), a driven ball topspin.
      if (moved > 0.001 && moved < 20) {
        const air = by > BALL_R + 0.25, pl = sim.pass && sim.pass.plan, sp = sim.phase === 'shot' && sim.shot && sim.shot.plan;
        const back = air && pl && pl.lofted ? -0.6 : 1;
        ball.rotation.z -= back * tmp.x / BALL_R; ball.rotation.x += back * tmp.z / BALL_R;
        const curl = (sp && sp.curl) || (pl && pl.curl) || 0;
        if (air || sp) ball.rotation.y += Math.sign(curl) * Math.min(1, Math.abs(curl) / 3) * dt * 14;
      }
      ballBlob.position.x = rbx; ballBlob.position.z = rbz;
      const bh = Math.min(1, (by - BALL_R) / 6);
      ballBlob.scale.setScalar(0.5 + bh * 0.9); ballBlob.material.opacity = 0.9 - bh * 0.6;
      if (!frozen) { hist.unshift([rbx, by, rbz]); if (hist.length > TRAIL + 1) hist.pop(); }
      const fast = !frozen && ((ballSpeed > 17 && ballSpeed < 200) || sim.phase === 'shot');
      trail.forEach((tm, i) => {
        const h = hist[i + 1];
        const target = fast && h ? 0.34 * (1 - i / TRAIL) : 0;
        tm.material.opacity += (target - tm.material.opacity) * 0.4;
        tm.visible = tm.material.opacity > 0.02 && !!h;
        if (h) { tm.position.set(h[0], h[1], h[2]); tm.scale.setScalar(1 - i * 0.09); }
      });

      // Turf spray when the ball is struck; confetti and flashes when a goal goes in
      if (sim.strike && sim.strike !== lastStrike) {
        lastStrike = sim.strike;
        const n = sim.strike.power > 0.9 ? 12 : 5;
        for (let i = 0; i < n; i++) emit(bx, 0.1, bz, (Math.random() - 0.5) * 5, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 5, Math.random() < 0.7 ? 0x4fb85a : 0xe9ffe0, 0.5 + Math.random() * 0.3, -12);
      }
      if (cel && cel !== lastCel) {
        const cols = [kitCol(team[cel.side].hue).getHex(), 0xffffff, 0xffd23f];
        const sc = v.dots[cel.side][cel.scorer], cx = (sc.x - 0.5) * L, cz = (sc.y - 0.5) * W;
        for (let i = 0; i < PN - 20; i++) emit(cx + (Math.random() - 0.5) * 44, 2.5 + Math.random() * 11, cz * 0.7 + (Math.random() - 0.5) * 34, (Math.random() - 0.5) * 3, -1 - Math.random() * 2, (Math.random() - 0.5) * 3, cols[i % 3], 4 + Math.random() * 2.5, -1.2);
      }
      lastCel = cel;
      if (!frozen) {
        for (let i = 0; i < PN; i++) {
          if (pLife[i] <= 0) continue;
          pLife[i] -= dt;
          if (pLife[i] <= 0 || pPos[i * 3 + 1] < 0) { pLife[i] = 0; pPos[i * 3 + 1] = -999; continue; }
          pVel[i * 3 + 1] += pGrav[i] * dt;
          if (pGrav[i] > -5) { pVel[i * 3] += Math.sin(t * 5 + i) * dt * 4; pVel[i * 3 + 1] = Math.max(pVel[i * 3 + 1], -3.2); }   // confetti flutters
          pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        }
        pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
      }
      flashes.visible = !!cel;
      if (cel && !frozen) {
        for (let i = 0; i < FN; i++) {
          if (Math.random() < 0.35) { const k = Math.floor(Math.random() * (flashSpots.length / 3)) * 3; fPos[i * 3] = flashSpots[k]; fPos[i * 3 + 1] = flashSpots[k + 1]; fPos[i * 3 + 2] = flashSpots[k + 2]; }
          else fPos[i * 3 + 1] = -999;
        }
        fGeo.attributes.position.needsUpdate = true;
      }

      // Net bulges when the ball hits it
      for (const k of ['-1', '1']) nets[k].scale.x = 1;
      if (sim.net) { const age = sim.t - sim.net.t0; const n = nets[sim.net.side === 'home' ? '1' : '-1']; if (age < 1.2) n.scale.x = 1 + Math.sin(Math.min(1, age / 0.5) * Math.PI) * 0.55; }
      // Crowd: gentle sway, a bigger bounce as a chance builds, jumping on a goal
      {
        // The crowd: moods follow the goals, tension follows the chance, and a wave in quiet spells.
        const ease = Math.min(1, dt * 3), mood = crowdU.uMood.value;
        const target = cel ? (cel.side === 'home' ? [1, -1] : [-1, 1]) : [0, 0];
        mood.x += (target[0] - mood.x) * ease; mood.y += (target[1] - mood.y) * ease;
        crowdU.uTension.value += ((threat ? 1 : 0) - crowdU.uTension.value) * Math.min(1, dt * 2);
        crowdU.uTime.value = t;
        if (waveT < 0 && !threat && !cel && t - lastWave > 120 && Math.random() < dt * 0.03) { waveT = 0; lastWave = t; }
        if (waveT >= 0) { waveT += dt; if (waveT > 9 || threat || cel) waveT = -1; }
        crowdU.uWave.value = waveT;
        crowds[0].position.y = 0; crowds[1].position.y = 0;
      }
      if (rainDrops) {
        // Rain falls straight and fast; snow drifts down slowly, swaying.
        const a = rainDrops.geometry.attributes.position, arr = a.array, st = Math.min(0.1, dt), fall = st * (snow ? 3.2 : 26);
        for (let i = 1; i < arr.length; i += 3) { arr[i] -= fall; if (snow) arr[i - 1] += Math.sin(t * 0.8 + i) * st * 0.9; if (arr[i] < 0) arr[i] += 40; }
        a.needsUpdate = true;
      }
      boardMat.map.offset.x = t * 0.012;
      flags.forEach((f, i) => { f.rotation.y = windy ? 0.9 + Math.sin(t * 9 + i) * 0.35 : Math.sin(t * 3 + i) * 0.5; });   // wind: flags stream out and snap

      // Marker and name tag for the player on the ball
      const hd = sim.poss && (sim.phase === 'play' || sim.phase === 'held' || sim.phase === 'corner') && !sim.pass ? v.dots[sim.poss][sim.holder] : cel ? v.dots[cel.side][cel.scorer] : null;
      const showMark = !!hd && !hd.off;
      ring.visible = pointer.visible = showMark;
      if (showMark) {
        const hx = (hd.x - 0.5) * L, hz = (hd.y - 0.5) * W, up = cel ? 0.6 : 0;
        ring.position.x = hx; ring.position.z = hz; ring.scale.setScalar(1 + Math.sin(t * 6) * 0.06);
        pointer.position.set(hx, 2.75 + up + Math.sin(t * 5) * 0.08, hz); pointer.rotation.y = t * 2.5;
        if (label) {
          tmp.set(hx, 3.25 + up, hz).project(camera);
          label.style.display = tmp.z < 1 && !cel && v.introT == null ? 'block' : 'none';      // the GOAL banner already names the scorer
          label.style.left = `${(tmp.x * 0.5 + 0.5) * 100}%`; label.style.top = `${(-tmp.y * 0.5 + 0.5) * 100}%`;
          const nm = (hd.name || '').split(' ').slice(-1)[0] + (hd.rt ? ` · ${hd.rt}` : ''); if (label.textContent !== nm) label.textContent = nm;   // his rating where he is playing
        }
      } else if (label) label.style.display = 'none';

      // Cameras (smoothing is frame-rate independent). Every camera but the TV gantry uses the
      // standard 36° lens; the gantry sets its own (a long lens) and the lens eases between them.
      const mode = cam(), ease = r => 1 - Math.exp(-dt * r);
      const near = Math.max(0.78, Math.min(1, viewW / 760));      // small screens sit closer to the action
      let wantFov = 36;
      if (v.introT != null) {                       // pre-match: sweep round the stadium and settle behind the centre circle
        const k = v.introT, ang = -2.4 + k * 2.1, r = lerp(95, 40, k * k), h = lerp(46, 13, k);
        camera.position.set(Math.sin(ang) * r, h, Math.cos(ang) * r); look.set(0, lerp(4, 0.5, k), 0);
      } else if (v.replay) {                        // replay: low, beside the goal it went into
        const gs = v.replay.side, cx = gs * (L / 2 - 9), cz = bz > 0 ? bz - 15 : bz + 15;
        if (v.replay.angle === 'behind') camTarget.set(gs * (L / 2 + 7), 4.2, bz * 0.35);   // second angle: from behind the goal
        else camTarget.set(cx, 3.2, cz);
        tmp.set(bx, Math.max(0.6, by * 0.7), bz); look.lerp(tmp, ease(9));
        camera.position.lerp(camTarget, ease(v.replay.cut ? 60 : 4)); v.replay.cut = false;
      } else if (cel) {                                   // close-up on the scorer
        const sc = v.dots[cel.side][cel.scorer]; const sx = (sc.x - 0.5) * L, sz = (sc.y - 0.5) * W;
        camTarget.set(sx * 0.86, 4.6, sz + (sz > 0 ? -13 : 13)); tmp.set(sx, 1.5, sz); look.lerp(tmp, ease(6));
        camera.position.lerp(camTarget, ease(2.6));
      } else {
        // The ball's smoothed velocity: the TV and pitch-side cameras lead the play a little.
        const cs = v.camS || (v.camS = { px: bx, pz: bz, vx: 0, vz: 0, zoom: 1 });
        if (dt > 0 && dt < 0.2) {
          const k = ease(2.5), vx = Math.max(-35, Math.min(35, (bx - cs.px) / dt)), vz = Math.max(-35, Math.min(35, (bz - cs.pz) / dt));
          cs.vx += (vx - cs.vx) * k; cs.vz += (vz - cs.vz) * k;
        }
        cs.px = bx; cs.pz = bz;
        const sp = Math.hypot(cs.vx, cs.vz), inBox = Math.abs(bx) > L / 2 - 20;
        const fast = Math.max(0, Math.min(1, (sp - 7) / 14));
        if (mode === 'high') { camTarget.set(bx * 0.25, 88, 36); tmp.set(bx * 0.3, 0, 0); look.lerp(tmp, ease(5)); }
        else if (mode === 'wide') { camTarget.set(bx * 0.55, 30, 64); tmp.set(bx * 0.7, 0, bz * 0.25); look.lerp(tmp, ease(4)); }
        else if (mode === 'goal') { const s = bx >= 0 ? 1 : -1; camTarget.set(s * (L / 2 + 15), 10, bz * 0.25); tmp.set(bx - s * 6, 1, bz * 0.6); look.lerp(tmp, ease(5)); }
        else if (mode === 'close') { camTarget.set(bx * 0.93, 8.5, bz + 23); tmp.set(bx, 1.1, bz * 0.92); look.lerp(tmp, ease(6)); }
        else if (mode === 'std' || mode === 'wide2') { const zoom = (Math.abs(bx) > 30 ? 0.92 : 1) * near; camTarget.set(bx * 0.88, 12 * zoom, 28 * zoom + bz * 0.42); tmp.set(bx * 0.95, 0.6, bz * 0.66); look.lerp(tmp, ease(4.5)); }
        else if (mode === 'pitch') {
          // Pitch-side (the earlier default): close and low beside play, leading the ball a little
          // in the direction it travels, widening gently for a long ball and tightening near goal.
          // The zoom changes slowly, so it never pumps.
          const want = (inBox ? 0.88 : 1) * (1 + 0.24 * fast) * (by > 4 ? 1.08 : 1) * near;
          cs.zoom += (want - cs.zoom) * ease(1.1);
          const z = cs.zoom, lx = bx + Math.max(-8, Math.min(8, cs.vx * 0.4)), lz = bz + Math.max(-5, Math.min(5, cs.vz * 0.3));
          camTarget.set(lx * 0.9, 8 * z, 21 * z + lz * 0.5);
          tmp.set(lx * 0.97 + (inBox ? Math.sign(bx) * 2.5 : 0), 0.8, lz * 0.72); look.lerp(tmp, ease(4.5));
        }
        else {
          // Broadcast (default): the TV gantry high in the main stand, as at a real match. The
          // camera slides along the gantry with play (half of the ball's distance from
          // halfway) and a long lens frames about 32 m of pitch around the ball (less on a small
          // screen, more for a fast break or a high ball, a little less in the box), so the picture
          // is the flat, wide television picture rather than a camera running beside the players.
          const small = Math.min(viewW, viewH) < 520 ? 0.86 : 1;
          const want = (inBox ? 0.9 : 1) * (1 + 0.22 * fast) * (by > 4 ? 1.08 : 1) * small;
          cs.zoom += (want - cs.zoom) * ease(1.1);
          const lx = bx + Math.max(-9, Math.min(9, cs.vx * 0.45)), lz = bz + Math.max(-5, Math.min(5, cs.vz * 0.3));
          camTarget.set(lx * 0.5, 21, W / 2 + 31);
          tmp.set(Math.max(-(L / 2 - 9), Math.min(L / 2 - 9, lx)), 0.7, lz * 0.85); look.lerp(tmp, ease(4.5));   // never centred beyond the box: the goal stays in frame, the end stand mostly out of it
          const d = Math.max(12, camera.position.distanceTo(look)), span = 32 * cs.zoom;
          const hf = 2 * Math.atan(span / 2 / d), vf = 2 * Math.atan(Math.tan(hf / 2) / Math.max(0.5, camera.aspect));
          wantFov = Math.max(9, Math.min(34, THREE.MathUtils.radToDeg(vf)));
        }
        camera.position.lerp(camTarget, ease(3));
      }
      if (Math.abs(camera.fov - wantFov) > 0.01) { camera.fov += (wantFov - camera.fov) * ease(3); camera.updateProjectionMatrix(); }
      if (globalThis.__m3dDebug) globalThis.__m3dCam = { mode, fov: +camera.fov.toFixed(2), want: +wantFov.toFixed(2), aspect: +camera.aspect.toFixed(3), pos: camera.position.toArray().map(x => +x.toFixed(1)), look: look.toArray().map(x => +x.toFixed(1)), dt: +dt.toFixed(3) };   // (a test hook reads the camera)
      // (A test hook frames one player close up: the evidence that his match model is his own.)
      if (globalThis.__m3dFocus != null || v.focusHid) {
        const all = [...players.home, ...players.away].filter(Boolean), id = globalThis.__m3dFocus;
        for (const p of all) p.visible = id == null || p.userData.pid === id;     // only him in the shot
        v.focusHid = id != null;
      }
      if (globalThis.__m3dFocus != null) {
        const f = [...players.home, ...players.away].find(p => p && p.userData.pid === globalThis.__m3dFocus), hb = f && f.userData.model && f.userData.model.getObjectByName('head');
        if (hb) { const h = hb.getWorldPosition(new THREE.Vector3()), fw = new THREE.Vector3(0, 0, 1).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion())); fw.y = 0; fw.normalize(); fw.applyAxisAngle(new THREE.Vector3(0, 1, 0), globalThis.__m3dFocusYaw || 0);
          look.copy(h).add(new THREE.Vector3(0, -0.12, 0)); camera.position.copy(h).addScaledVector(fw, 2.4).add(new THREE.Vector3(0, 0.15, 0)); camera.fov = 24; camera.updateProjectionMatrix(); }
      }
      camera.lookAt(look);
      if (sim.net && v.introT == null) { const age = sim.t - sim.net.t0; if (age < 0.55) { const k = (1 - age / 0.55) * 0.3; camera.position.y += Math.sin(age * 46) * k; camera.position.x += Math.cos(age * 39) * k * 0.6; } }
      if (!globalThis.__noDraw) { if (post && post.on) post.render(); else renderer.render(scene, camera); }   // (a test hook skips the drawing, keeping everything else)
      const cpu = performance.now() - now;                              // this frame's main-thread work so far (rAF time to here)
      if (cpu > 0 && cpu < 1500) gov.cpu = gov.cpu ? gov.cpu * 0.94 + cpu * 0.06 : cpu;
    },
    // The frame monitor: frame interval and main-thread time (ms, smoothed), the resolution scale the
    // governor has chosen, what post-processing is on, and the last frame's draw calls and triangles.
    stats() {
      return { fps: gov.ema ? Math.round(1000 / gov.ema) : 0, ms: +gov.ema.toFixed(1), cpu: +gov.cpu.toFixed(1), scale: gov.scale, px: +(pixelRatio * gov.scale).toFixed(2),
        post: !post ? 'none' : !post.on ? 'off' : post.glow && post.glow.enabled ? 'bloom + grade' : 'grade', calls: renderer.info.render.calls, tris: renderer.info.render.triangles, steps: gov.steps.slice(), auto: gov.on };
    },
    // Builds the players and compiles every shader before the first frame is shown.
    async prepare(v, { textures = true } = {}) {
      own();
      ensurePlayers(v);
      const hidden = [];
      scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });   // eyes, lips and effects that appear later
      const t0 = performance.now(), p0 = renderer.info.programs ? renderer.info.programs.length : 0;
      try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); }
      catch (e) { console.warn('shader warm-up skipped', e); }
      const t1 = performance.now();
      // Textures (pitch, crowd, kits, faces) go to the GPU now too, not on the first frame.
      if (textures) scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k of ['map', 'normalMap', 'roughnessMap', 'alphaMap', 'emissiveMap']) if (m[k] && m[k].isTexture) renderer.initTexture(m[k]); });
      if (post && post.on && !globalThis.__noDraw) { try { post.render(); } catch (e) { console.warn('post-processing failed, drawing directly:', e && e.message); post.on = false; } }   // its shaders too
      for (const o of hidden) o.visible = false;
      if (globalThis.__m3dDebug) console.log('prepare', 'programs', p0, '→', renderer.info.programs.length, 'compile', Math.round(t1 - t0), 'ms', 'textures', Math.round(performance.now() - t1), 'ms');
    },
    // Moves the view into a new page element (the second half reuses the first half's view).
    attach(host) {
      if (!host || host === container) return;
      if (ro) ro.disconnect();
      container = host;
      if (ro) ro.observe(host);
      renderer.__owner = null; own();
    },
    // A new half: the same figures follow the players to their new places in the line-up, players
    // who came on at half-time get theirs, and nothing carries over from the last frame.
    rebind(v) {
      for (const side of ['home', 'away']) {
        const old = players[side].slice(), next = [];
        v.dots[side].forEach((d, i) => { const k = old.findIndex(p => p && p.userData.pid === d.id); if (k >= 0) { next[i] = old[k]; old[k] = null; } });
        v.dots[side].forEach((d, i) => { if (!next[i]) next[i] = buildFigure(v, side, i, d, 12 + subsOn[side]++); });
        for (const p of old) if (p) scene.remove(p);
        for (const p of next) { p.userData.lx = null; p.userData.lz = null; }
        players[side] = next;
      }
      lastNow = 0; lastSimT = null; lastStrike = null; lastCel = null;
    },
    info() { return { programs: renderer.info.programs ? renderer.info.programs.length : null, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; },
    dispose() {
      if (ro) ro.disconnect();
      if (post) post.dispose();
      // Geometry and textures are freed; materials are left to the garbage collector so their
      // compiled shader programs stay with the shared renderer for the next match.
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m.map) m.map.dispose(); }); } });
      renderer.renderLists.dispose();
      if (renderer.__owner === self) { renderer.__owner = null; if (renderer.domElement.parentNode === container) renderer.domElement.remove(); }
    },
  };
}

// ── Animation lab (public/dev/anim-lab.html): every clip on its own footballer, for checking
// orientation, foot contact and distortion without playing a match.
export async function animLab(container, { keys = null, cols = 6 } = {}) {
  const F = await loadFootballer();
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x203040);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x335533, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(5, 10, 8); scene.add(sun);
  const geo = playerGeometry();
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const list = keys || Object.keys(F.clips);
  const rows = Math.ceil(list.length / cols), gap = 2.6;
  const grid = new THREE.GridHelper(cols * gap + 4, (cols * gap + 4) * 2, 0x88aa88, 0x446644); grid.position.set(((cols - 1) * gap) / 2, 0, ((rows - 1) * gap) / 2); scene.add(grid);
  const figs = [];
  list.forEach((key, i) => {
    const look = { heightCm: 178 + (i % 5) * 4, build: 7, skin: i % 8, hairStyle: ['crop', 'afro', 'swept', 'fade', 'curly', 'long', 'buzz'][i % 7], hairCol: i % 6, beardStyle: ['none', 'stubble', 'full', 'goatee'][i % 4], head: i % 4, eyes: 0, brows: 1, grey: 0, cel: i % 4 };
    const blob = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
    const m = { shirt: lam(0xc0392b), sleeve: lam(0xc0392b), shorts: lam(0xf4f4f4), sock: lam(0xc0392b), boot: lam(0x111111), skin: lam(new THREE.Color(SKIN_PAL[look.skin])), face: new THREE.MeshLambertMaterial({ map: faceTexture(SKIN_PAL[look.skin]) }), hair: lam(new THREE.Color(HAIR_PAL[look.hairCol])), hairSoft: lam(new THREE.Color(HAIR_PAL[look.hairCol])), look, blob, number: i + 2 };
    const f = makeFootballer(F, geo, m);
    f.position.set((i % cols) * gap, 0, Math.floor(i / cols) * gap);
    f.rotation.y = -Math.PI / 2;                                       // face the camera (+Z)
    const u = f.userData;
    for (const k of Object.keys(u.w)) { u.w[k] = 0; u.act[k] && u.act[k].setEffectiveWeight(0); }
    const a = u.act[key]; a.enabled = true; a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; a.setEffectiveWeight(1); a.play();
    scene.add(f); figs.push({ f, key });
  });
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const cx = ((cols - 1) * gap) / 2, cz = ((rows - 1) * gap) / 2;
  camera.position.set(cx, 4.5 + rows * 0.8, cz + rows * gap + 6); camera.lookAt(cx, 0.9, cz);
  const resize = () => { const w = container.clientWidth, h = container.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  resize();
  let last = performance.now();
  const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; for (const { f } of figs) f.userData.mixer.update(dt); renderer.render(scene, camera); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  return { objs: figs, figs: figs.map(x => x.key), camera, project: (i) => { camera.updateMatrixWorld(); const v = new THREE.Vector3(); figs[i].f.getWorldPosition(v); v.y = 2.3; v.project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; },
    setTime: (sec) => { for (const { f, key } of figs) { const ac = f.userData.act[key]; ac.time = (sec % ac.getClip().duration); f.userData.mixer.update(0); } renderer.render(scene, camera); } };
}

// ── Athlete lab (public/dev/athletes.html): a squad of athletes side by side — eleven outfield
// players and two goalkeepers with different skin tones, faces, hairstyles, beards, builds, ages and
// kits — from the front, the side, the match camera, or as a grid of faces. With classic: true the
// same players are drawn as the mannequins, for a before-and-after comparison.
export const LAB_SQUAD = [
  { name: 'Okafor', look: { skin: 7, hairStyle: 'afro', hairCol: 0, beardStyle: 'full', head: 1, eyes: 0, brows: 3, heightCm: 186, build: 11, age: 29, faceSeed: 101 } },
  { name: 'Lindqvist', look: { skin: 0, hairStyle: 'crop', hairCol: 4, beardStyle: 'none', head: 2, eyes: 2, brows: 1, heightCm: 189, build: 8, age: 23, faceSeed: 202 } },
  { name: 'Moreno', look: { skin: 3, hairStyle: 'fade', hairCol: 1, beardStyle: 'goatee', head: 3, eyes: 1, brows: 2, heightCm: 174, build: 6, age: 26, faceSeed: 303, face: { shape: 'diamond' } } },
  { name: 'Mensah', look: { skin: 5, hairStyle: 'twists', hairCol: 0, beardStyle: 'stubble', head: 0, eyes: 0, brows: 1, heightCm: 180, build: 9, age: 24, faceSeed: 404 } },
  { name: 'Haddad', look: { skin: 2, hairStyle: 'long', hairCol: 1, beardStyle: 'moustache', head: 0, eyes: 1, brows: 3, heightCm: 178, build: 7, age: 31, faceSeed: 505, face: { shape: 'long' } } },
  { name: 'Tanaka', look: { skin: 1, hairStyle: 'swept', hairCol: 0, beardStyle: 'none', head: 1, eyes: 0, brows: 0, heightCm: 172, build: 5, age: 19, faceSeed: 606, heritage: 'east-asian' } },
  { name: 'Diallo', look: { skin: 6, hairStyle: 'buzz', hairCol: 0, beardStyle: 'chin strap', head: 2, eyes: 0, brows: 2, heightCm: 192, build: 14, age: 33, faceSeed: 707, face: { shape: 'square' } } },
  { name: 'Silva', look: { skin: 4, hairStyle: 'mohawk', hairCol: 0, beardStyle: 'none', head: 3, eyes: 1, brows: 1, heightCm: 176, build: 6, age: 21, faceSeed: 808 } },
  { name: 'Murphy', look: { skin: 0, hairStyle: 'curly', hairCol: 5, beardStyle: 'full', head: 1, eyes: 3, brows: 2, heightCm: 183, build: 10, age: 27, faceSeed: 909, face: { shape: 'round' } } },
  { name: 'Traoré', look: { skin: 7, hairStyle: 'bald', hairCol: 0, beardStyle: 'goatee', head: 0, eyes: 0, brows: 3, heightCm: 185, build: 12, age: 35, grey: 0.3, faceSeed: 1010, face: { shape: 'heart' } } },
  { name: 'Novak', look: { skin: 1, hairStyle: 'receding', hairCol: 2, beardStyle: 'stubble', head: 2, eyes: 2, brows: 1, heightCm: 181, build: 8, age: 36, grey: 0.55, faceSeed: 1111 } },
  { name: 'Keller', gk: true, look: { skin: 1, hairStyle: 'crop', hairCol: 3, beardStyle: 'stubble', head: 2, eyes: 2, brows: 1, heightCm: 194, build: 10, age: 28, faceSeed: 1212 } },
  { name: 'Adeyemi', gk: true, look: { skin: 6, hairStyle: 'fade', hairCol: 0, beardStyle: 'none', head: 1, eyes: 0, brows: 2, heightCm: 191, build: 9, age: 25, faceSeed: 1313 } },
];
export async function athleteLab(container, { view = 'front', classic = false, clip = 'idle', squad = LAB_SQUAD, lod = 'full', timeoutMs = 60000 } = {}) {
  const F = await loadFootballer();
  const set = classic ? null : await loadAthleteSet(squad.map(x => x.look), timeoutMs, lod);   // (22 athletes on a slow machine can need longer: the human-pipeline lab passes 3 minutes)
  if (!classic && !set) throw new Error('the athletes did not load');
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fb4d8);
  try { scene.environment = await environmentFor(renderer, 'stadium'); scene.environmentIntensity = 0.42; } catch (e) { /* direct lights only */ }
  if (globalThis.__m3dDebug !== false) globalThis.__labScene = scene;          // for checks from the DevTools protocol
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x3a5a2a, 1.2));
  const sun = new THREE.DirectionalLight(0xfff1e0, 2.2); sun.position.set(8, 16, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbcd7ff, 0.9); rim.position.set(-6, 5, -8); scene.add(rim);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.MeshLambertMaterial({ map: pitchTexture() }));
  grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; scene.add(grass);
  const looks = lookKit(true), lam = c => new THREE.MeshLambertMaterial({ color: c });
  const KITS = [{ shirt: '#c62828', second: '#ffffff', shorts: '#ffffff', socks: '#c62828', pattern: 'vertical-stripes', sponsor: 'GAFFER', crest: { initials: 'RF', c1: '#c62828', c2: '#ffffff' } },
    { shirt: '#1e4fa3', second: '#9fd0ff', shorts: '#0f2a5a', socks: '#1e4fa3', pattern: 'hoops', sponsor: 'ATLAS', crest: { initials: 'BU', c1: '#1e4fa3', c2: '#ffd400' } }];
  const GK = ['#f2d21f', '#2bb673'];
  const figs = [], n = squad.length, blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
  squad.forEach((pl, i) => {
    const gk = !!pl.gk, team = gk ? squad.slice(0, i).filter(x => x.gk).length : i % 2, kit = KITS[team];
    const shirt = new THREE.Color(gk ? GK[team] : kit.shirt), pattern = gk ? 0 : (KIT_PATTERN[kit.pattern] ?? 0);
    const lk = pl.look;
    const m = { ...looks.matsFor(lk), look: lk, detail: true, boot: lam(0x15181d), blob: blobMat,
      sleeve: lam(shirt), shirt3d: kitShirtMaterial(shirt, pattern, new THREE.Color(kit.second), F.height), shorts: lam(new THREE.Color(gk ? '#20242c' : kit.shorts)), sock: lam(new THREE.Color(gk ? GK[team] : kit.socks)),
      glove: gk ? lam(0xffffff) : null, number: gk ? 1 : i + 2, shirtName: pl.name, lightNumber: !gk && shirt.getHSL({}).l < 0.62, sponsor: gk ? null : kit.sponsor, crest: kit.crest, gk, gloveColour: gk ? '#f4f4f4' : null,
      kitColours: { shirt: '#' + shirt.getHexString(), second: kit.second, shorts: gk ? '#20242c' : kit.shorts, socks: gk ? GK[team] : kit.socks, pattern },
      captain: !!pl.captain, sleeves: pl.sleeves ? '#' + shirt.getHexString() : null, handGloves: pl.handGloves || null };
    const f = set ? makeAthlete(F, set.A, set.hair, looks.geo, m) : makeFootballer(F, looks.geo, m);
    const u = f.userData;
    for (const k of Object.keys(u.w)) { u.w[k] = 0; if (u.act[k]) u.act[k].setEffectiveWeight(0); }
    const a = u.act[clip] || u.act.idle; for (const x of Object.values(u.act)) { x.stop(); x.enabled = false; }
    a.enabled = true; a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.setEffectiveWeight(1); a.play();
    f.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(f); figs.push({ f, name: pl.name, gk, look: lk });
  });
  // Placement per view: a row facing the camera (front), the same row turned side-on (side), or
  // spread over a patch of pitch under the broadcast camera (match).
  const gap = 1.25, cx = (n - 1) * gap / 2;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  const place = v => {
    view = v;
    figs.forEach(({ f }, i) => {
      if (v === 'match') { const r = Math.floor(i / 5), c = i % 5; f.position.set((c - 2) * 5 + (r % 2) * 2.5, 0, (r - 1) * 5); f.rotation.y = -Math.PI / 2 + (i % 3 - 1) * 0.5; }
      else { f.position.set(i * gap - cx, 0, 0); f.rotation.y = v === 'side' ? 0 : v === 'three' ? -Math.PI / 2 + 0.62 : -Math.PI / 2; }
      f.userData.labFace = f.rotation.y;
    });
    if (v === 'match') { camera.fov = 24; camera.position.set(0, 13, 30); camera.lookAt(0, 0.5, 0); }
    else { camera.fov = 22; camera.position.set(0, 1.35, cx * 2.6 + 6); camera.lookAt(0, 1.15, 0); }
    camera.updateProjectionMatrix();
  };
  place(view);
  const heads = () => figs.map(({ f }) => { const b = f.userData.model.getObjectByName('head'); const p = new THREE.Vector3(); (b || f).getWorldPosition(p); return p; });
  const resize = () => { const w = container.clientWidth || 1280, h = container.clientHeight || 720; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);
  const faceCam = new THREE.PerspectiveCamera(24, 1, 0.05, 50);
  // The faces view: one small viewport per player, the camera in front of his head (or at his side).
  function drawFaces(side, three) {
    const w = renderer.domElement.width / renderer.getPixelRatio(), h = renderer.domElement.height / renderer.getPixelRatio();
    const cols = Math.ceil(Math.sqrt(n * w / h)), rows = Math.ceil(n / cols), cw = w / cols, chh = h / rows;
    renderer.setScissorTest(true);
    renderer.setClearColor(0x1a2430); renderer.clear();
    heads().forEach((p, i) => {
      const x = (i % cols) * cw, y = h - (Math.floor(i / cols) + 1) * chh;
      renderer.setViewport(x, y, cw, chh); renderer.setScissor(x, y, cw, chh);
      faceCam.aspect = cw / chh; faceCam.updateProjectionMatrix();
      const fwd = three ? new THREE.Vector3(-Math.sin(0.62), 0, Math.cos(0.62)) : new THREE.Vector3(side ? -1 : 0, 0, side ? 0 : 1);   // in front, at his right, or three-quarter
      faceCam.position.copy(p).addScaledVector(fwd, 0.95).add(new THREE.Vector3(0, 0.08, 0)); faceCam.lookAt(p.x, p.y + 0.06, p.z);
      renderer.render(scene, faceCam);
    });
    renderer.setScissorTest(false); const sz = new THREE.Vector2(); renderer.getSize(sz); renderer.setViewport(0, 0, sz.x, sz.y);
  }
  const draw = () => { if (view === 'faces' || view === 'faces-side' || view === 'faces-three') { figs.forEach(({ f }, i) => { f.position.set(i * gap * 3 - cx * 3, 0, 0); f.rotation.y = -Math.PI / 2; }); drawFaces(view === 'faces-side', view === 'faces-three'); } else renderer.render(scene, camera); };
  let last = performance.now(), running = true, frozen = null;
  // A turn on the spot turns the whole player by its curve (as in the match), from the view's facing.
  const labTurn = f => { const u = f.userData, c = u.labClip && u.F.clips[u.labClip], a2 = c && c.turn && u.act[u.labClip]; if (a2) f.rotation.y = (u.labFace ?? f.rotation.y) + turnAt(c.turn, a2.time); };
  const loop = now => { if (!running) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; if (frozen == null) for (const { f } of figs) { f.userData.mixer.update(dt); labTurn(f); } draw(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  let tris = 0, calls = 0;
  return {
    figs: figs.map(x => ({ name: x.name, gk: x.gk, recipe: x.f.userData.athlete || null, hair: x.f.userData.hairStyle || null })),
    objects: () => figs.map(x => x.f),                                     // (for checks in the browser)
    setView(v) { if (!/^faces/.test(v)) place(v); else view = v; draw(); },
    setClip(k) { for (const { f } of figs) { const u = f.userData, a2 = u.act[k] || u.act.idle; for (const x of Object.values(u.act)) { x.stop(); x.enabled = false; } a2.enabled = true; a2.reset(); a2.setLoop(THREE.LoopRepeat, Infinity); a2.setEffectiveWeight(1); a2.play(); u.labClip = u.act[k] ? k : 'idle'; if (u.labFace != null) f.rotation.y = u.labFace; labTurn(f); } draw(); },
    // Every player in his bind pose (no animation), to tell the model from the clips.
    restPose() { for (const { f } of figs) { const u = f.userData; for (const x of Object.values(u.act)) { x.stop(); x.enabled = false; } f.traverse(o => { if (o.isSkinnedMesh) o.skeleton.pose(); }); } draw(); },
    // A clip's gait, measured on the figures in place: how fast the planted foot moves back under the
    // body (the speed at which the clip does not slide, per unit of his height scale), when each foot
    // lands (as a share of the cycle), and how much of the cycle each foot is planted.
    gait(k) {
      const out = [];
      for (const { f } of figs) {
        const u = f.userData, ac = u.act[k]; if (!ac) continue;
        const T = ac.getClip().duration, N = 72, dt = T / N, hs = u.sy / S;
        const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
        const at = n => { const b = u.model.getObjectByName(n), v = new THREE.Vector3(); b.getWorldPosition(v); return v; };
        const L = [], R = [];
        for (let i = 0; i <= N; i++) { this.setTimeOne(f, k, i * dt); const pel = at('pelvis'); for (const [arr, n] of [[L, 'ball_l'], [R, 'ball_r']]) { const v = at(n); arr.push({ x: v.clone().sub(pel).dot(fwd), y: v.y }); } }
        const stance = arr => { const lo = Math.min(...arr.map(q => q.y)); const on = arr.map(q => q.y < lo + 0.025); let back = 0, n = 0; for (let i = 0; i < N; i++) if (on[i] && on[i + 1]) { back += (arr[i].x - arr[i + 1].x) / dt; n++; } const land = on.findIndex((x, i) => x && !on[(i + N - 1) % N]); return { v: n ? back / n / hs : 0, land: land < 0 ? 0 : land / N, duty: on.slice(0, N).filter(Boolean).length / N }; };
        const l = stance(L), r = stance(R);
        out.push({ v: (l.v + r.v) / 2, landL: l.land, landR: r.land, duty: (l.duty + r.duty) / 2, T });
      }
      const m = key => +(out.reduce((a2, o) => a2 + o[key], 0) / Math.max(1, out.length)).toFixed(3);
      return { clip: k, naturalSpeed: m('v'), landL: m('landL'), landR: m('landR'), duty: m('duty'), cycle: m('T') };
    },
    // A cleaner measure: the lower foot is the planted one; its backward speed under the pelvis while
    // it is within 2 cm of the lowest point gives the clip's natural speed. Also its stride length
    // and the phase (0..1) at which the left foot becomes the planted one.
    gait2(k) {
      const out = [];
      for (const { f } of figs) {
        const u = f.userData, ac = u.act[k]; if (!ac) continue;
        const T = ac.getClip().duration, N = 120, dt = T / N, hs = u.sy / S;
        const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
        const at = n => { const b = u.model.getObjectByName(n), v = new THREE.Vector3(); b.getWorldPosition(v); return v; };
        const fr = [];
        for (let i = 0; i <= N; i++) { this.setTimeOne(f, k, i * dt); const pel = at('pelvis'), l = at('ball_l'), r = at('ball_r'); fr.push({ l: { x: l.clone().sub(pel).dot(fwd), y: l.y }, r: { x: r.clone().sub(pel).dot(fwd), y: r.y } }); }
        const lo = Math.min(...fr.map(q => Math.min(q.l.y, q.r.y)));
        let v = 0, n = 0, landL = null;
        for (let i = 0; i < N; i++) { const side = fr[i].l.y <= fr[i].r.y ? 'l' : 'r', q = fr[i][side]; if (q.y < lo + 0.02) { v += (q.x - fr[i + 1][side].x) / dt; n++; } if (landL == null && i > 0 && side === 'l' && (fr[i - 1].l.y > fr[i - 1].r.y)) landL = i / N; }
        out.push({ v: n ? v / n / hs : 0, share: n / N, landL: landL ?? 0, T });
      }
      const m = key => +(out.reduce((a2, o) => a2 + o[key], 0) / Math.max(1, out.length)).toFixed(3);
      return { clip: k, naturalSpeed: m('v'), plantedShare: m('share'), landL: m('landL'), cycle: m('T') };
    },
    // A stride-scaled version of a clip, made now and measured (for tuning STRIDE_WARP).
    tryWarp(src, k) { const name = 'tmp_' + src + '_' + k; for (const { f } of figs) { const u = f.userData; if (!u.act[name]) { const c = warpClip(u.F.clips[src].clip, name, k); const a2 = u.mixer.clipAction(c); a2.setLoop(THREE.LoopRepeat, Infinity); u.act[name] = a2; } } const g = this.gait2(name); g.D = +(g.naturalSpeed * g.cycle).toFixed(3); return g; },
    setTimeOne(f, k, sec) { const u = f.userData; for (const a2 of Object.values(u.act)) { if (a2 !== u.act[k]) { a2.enabled = false; continue; } a2.enabled = true; a2.setEffectiveWeight(1); a2.play(); a2.time = sec % a2.getClip().duration; } u.mixer.update(0); f.updateMatrixWorld(true); },
    // Runs every player forward at a steady speed (m/s) through the game's own animation driver and
    // measures foot sliding: the speed of the planted foot over the grass (the lower foot, while it is
    // within 3 cm of the ground), the steps per minute, and the trunk's lean.
    runTest(speed, secs = 4, dt = 1 / 60) {
      // A foot is planted when its toe joint is within 2.5 cm of the lowest it gets over the run (the
      // grass); its speed over the ground then is the slide. Steps: changes of the lower foot.
      const rows = [];
      for (const { f, name } of figs) {
        const position0 = f.position.clone(), rotation0 = f.rotation.clone();
        const u = f.userData; u.one = null; f.position.set(0, 0, 0); f.rotation.y = 0; u.face = 0; u.spd = speed; u.prevSpd = speed;
        for (const a2 of Object.values(u.act)) a2.stop();
        for (const k of LOCO) if (u.act[k]) { u.act[k].enabled = true; u.act[k].play(); u.w[k] = 0; }
        const at = n => { const b = u.model.getObjectByName(n), v = new THREE.Vector3(); b.getWorldPosition(v); return v; };
        const fr = []; let lean = 0, ln = 0;
        for (let i = 0; i < secs / dt; i++) {
          f.position.x += speed * dt; f.rotation.y = 0; u.face = 0;
          animateFootballer(u, { speed, rel: 0, turn: 0, look: 0 }, dt, i * dt, 1);
          f.updateMatrixWorld(true);
          if (i * dt > 1) { const l = at('ball_l'), r = at('ball_r'); fr.push({ l: [l.x, l.y, l.z], r: [r.x, r.y, r.z] }); const pel = at('pelvis'), neck = at('neck_01'); lean += Math.atan2(neck.x - pel.x, neck.y - pel.y) * 180 / Math.PI; ln++; }
        }
        const floor = Math.min(...fr.map(q => Math.min(q.l[1], q.r[1])));
        let slide = 0, back = 0, n = 0, steps = 0, planted = 0;
        for (let i = 1; i < fr.length; i++) {
          const low = fr[i].l[1] <= fr[i].r[1] ? 'l' : 'r', lowPrev = fr[i - 1].l[1] <= fr[i - 1].r[1] ? 'l' : 'r';
          if (low !== lowPrev) steps++;
          for (const side of ['l', 'r']) { const q = fr[i][side], o = fr[i - 1][side]; if (q[1] < floor + 0.025 && o[1] < floor + 0.025) { slide += Math.hypot(q[0] - o[0], q[2] - o[2]) / dt; back += (q[0] - o[0]) / dt; n++; planted++; } }
        }
        rows.push({ name, slide: slide / Math.max(1, n), drift: back / Math.max(1, n), planted: planted / fr.length, cadence: steps / (secs - 1) * 60, lean: lean / Math.max(1, ln) });
        f.position.copy(position0); f.rotation.copy(rotation0); f.updateMatrixWorld(true);
      }
      const m = k => +(rows.reduce((a2, r) => a2 + r[k], 0) / rows.length).toFixed(2);
      return { speed, slideMs: m('slide'), driftMs: m('drift'), plantedShare: m('planted'), stepsPerMin: m('cadence'), leanDeg: m('lean') };
    },
    // The match's own locomotion (blended gaits, phase-locked strides, the trunk's posture), run in
    // place for a while at a speed in m/s and then held: what a player looks like walking, jogging or
    // sprinting in a match, for screenshots. Each player stops at the same share of his stride.
    // extra: more of the action (e.g. { dribble: true, drib: { eta: 0.05 } } for a player on the ball just before a touch).
    locomote(speed, secs = 2, share = null, dt = 1 / 60, extra = {}) {
      frozen = -1;
      for (const { f } of figs) {
        const u = f.userData, p0 = f.position.clone(), r0 = f.rotation.y;
        u.one = null; u.spd = speed; u.prevSpd = speed; u.phase = 0;
        for (const a2 of Object.values(u.act)) a2.stop();
        for (const k of LOCO) if (u.act[k]) { u.act[k].enabled = true; u.act[k].play(); u.w[k] = 0; }
        for (let i = 0; i < secs / dt; i++) animateFootballer(u, { speed, rel: 0, turn: 0, look: 0, ...extra }, dt, i * dt, 1);
        if (share != null && u.phase != null) { let n = 0; while (Math.abs(((u.phase % 1) + 1) % 1 - share) > dt * 1.5 && n++ < 400) animateFootballer(u, { speed, rel: 0, turn: 0, look: 0, ...extra }, dt / 2, secs, 1); }
        f.position.copy(p0); f.rotation.y = r0; f.updateMatrixWorld(true);
      }
      draw(); return true;
    },
    // Running round a curve at `speed` m/s, turning `rate` rad/s to his left, with the match's own
    // locomotion: how fast a planted toe is dragged across the grass (median and 90th percentile,
    // m/s), with the view's turning about the planted foot (pivot) or about his middle.
    curveTest(speed, rate = 1.5, secs = 4, pivot = true, dt = 1 / 60) {
      const rows = [];
      for (const { f, name } of figs) {
        const p0 = f.position.clone(), r0 = f.rotation.clone(), u = f.userData;
        u.one = null; u.spd = speed; u.prevSpd = speed; u.offX = 0; u.offZ = 0; u.support = null; u.face = 0; u.phase = 0;
        for (const a2 of Object.values(u.act)) a2.stop();
        for (const k of LOCO) if (u.act[k]) { u.act[k].enabled = true; u.act[k].play(); u.w[k] = 0; }
        const at = n => { const b = u.model.getObjectByName(n), v = new THREE.Vector3(); b.getWorldPosition(v); return v; };
        const R = speed / rate, fr = [];
        for (let i = 0; i < secs / dt; i++) {
          const t = i * dt, th = rate * t, px = R * Math.sin(th), pz = -R * (1 - Math.cos(th)), turned = i ? rate * dt : 0;
          u.face = th;
          pivotStep(u, f, px, pz, turned, dt, pivot);
          f.rotation.y = u.face;
          animateFootballer(u, { speed, rel: 0, turn: turned / dt, look: 0 }, dt, t, 1);
          f.updateMatrixWorld(true);
          if (t > 1) { const l = at('ball_l'), r = at('ball_r'); fr.push({ l: [l.x, l.y, l.z], r: [r.x, r.y, r.z] }); }
        }
        const floor = Math.min(...fr.map(q => Math.min(q.l[1], q.r[1]))), slip = [];
        for (let i = 1; i < fr.length; i++) for (const sd of ['l', 'r']) { const q = fr[i][sd], o = fr[i - 1][sd]; if (q[1] < floor + 0.025 && o[1] < floor + 0.025) slip.push(Math.hypot(q[0] - o[0], q[2] - o[2]) / dt); }
        slip.sort((a2, b2) => a2 - b2);
        rows.push({ name, median: slip[slip.length >> 1] || 0, p90: slip[Math.floor((slip.length - 1) * 0.9)] || 0, n: slip.length });
        f.position.copy(p0); f.rotation.copy(r0); u.offX = 0; u.offZ = 0; u.support = null; f.updateMatrixWorld(true);
      }
      const m = k => +(rows.reduce((a2, r) => a2 + r[k], 0) / rows.length).toFixed(3);
      return { speed, rate, pivot, slipMedian: m('median'), slipP90: m('p90'), samples: m('n') };
    },
    clipLength(k) { const a2 = figs[0].f.userData.act[k]; return a2 ? a2.getClip().duration : 0; },
    // Posture of each player now: the trunk's lean (pelvis to neck, degrees forward of vertical, in
    // his facing direction), the head over the feet (metres, + forward), and how far each foot is
    // above the grass (centimetres, its lowest point: the toe or heel joint).
    posture() {
      return figs.map(({ f, name }) => {
        f.updateMatrixWorld(true);
        const at = n => { const b = f.userData.model.getObjectByName(n), v = new THREE.Vector3(); if (b) b.getWorldPosition(v); return v; };
        const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
        const pel = at('pelvis'), neck = at('neck_01'), head = at('head'), s3 = at('spine_03'), fl = at('foot_l'), fr = at('foot_r'), bl = at('ball_l'), br = at('ball_r');
        const ang = (a, b) => { const d = b.clone().sub(a); return +(Math.atan2(d.dot(fwd), d.y) * 180 / Math.PI).toFixed(1); };
        const feet = fl.clone().add(fr).multiplyScalar(0.5);
        // The lowest point of his boots (skinned vertices, sampled): on the grass it is about 0.
        let sole = 9; const v = new THREE.Vector3();
        f.traverse(o => { if (!o.isSkinnedMesh || !o.visible) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); if (v.y < sole) sole = v.y; } });
        return { name, trunk: ang(pel, neck), upper: ang(s3, head), headOverFeet: +head.clone().sub(feet).dot(fwd).toFixed(3), feetCm: [Math.min(fl.y, bl.y), Math.min(fr.y, br.y)].map(y => +(y * 100).toFixed(1)), soleCm: +(sole * 100).toFixed(1) };
      });
    },
    // Holds every player at one moment of his clip (for screenshots that match from run to run).
    setTime(sec) { frozen = sec; for (const { f } of figs) { const u = f.userData; for (const a of Object.values(u.act)) if (a.enabled) a.time = sec % a.getClip().duration; u.mixer.update(0); labTurn(f); } draw(); },
    project(i) { camera.updateMatrixWorld(); const v = new THREE.Vector3(); figs[i].f.getWorldPosition(v); v.y = 2.45; v.project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; },
    info() { renderer.info.reset(); renderer.info.autoReset = false; draw(); tris = renderer.info.render.triangles; calls = renderer.info.render.calls; renderer.info.autoReset = true; return { triangles: tris, calls, programs: renderer.info.programs.length, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, athlete: set ? { bytes: set.A.bytes, loadMs: set.A.loadMs, hair: Object.keys(set.hair) } : null }; },
    dispose() { running = false; removeEventListener('resize', resize); renderer.dispose(); renderer.domElement.remove(); },
  };
}

// ── Player Studio preview ───────────────────────────────────────────────────────────────────────
// One footballer, built by exactly the same code as the match players (what the Studio shows is what
// you see on the pitch), on a lit turntable. setLook() and setKit() rebuild him, playClip() runs any
// clip from the shared animation set, exportGLB() writes him out as a .glb with his profile inside.
export async function createStudioView(container, { quality = 'high', bodies = true } = {}) {
  const F = await loadFootballer();
  let AS = null, athToken = 0;                                     // the athlete, once loaded
  const hq = quality !== 'low';
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x101722);
  environmentFor(renderer, 'room').then(t => { scene.environment = t; scene.environmentIntensity = 0.5; }).catch(() => {});
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x2a3442, 1.35));
  const key = new THREE.DirectionalLight(0xfff1e0, 1.9); key.position.set(3, 6, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbcd7ff, 1.1); rim.position.set(-4, 3, -3); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshStandardMaterial({ color: 0x1a2735, roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  const looks = lookKit(hq), lam = c => new THREE.MeshLambertMaterial({ color: c });
  const boot = lam(0x15181d), gloves = lam(0xffffff);
  let fig = null, look = null, clip = 'idle', clipSpeed = 1;
  let kit = { shirt: '#c62828', second: '#ffffff', shorts: '#ffffff', socks: '#c62828', pattern: 'plain', number: 9, name: '', gk: false, sponsor: '', crest: null, showNumber: true };
  const cam = { yaw: 0.35, dist: 5.2, height: 1.25 };
  function build() {
    if (fig) { fig.removeFromParent(); fig.traverse(o => { if (o.isMesh && o.material && o.material.map && o.material.map.isCanvasTexture && !o.material.map.userData.shared) { /* shared textures are cached */ } }); }
    const lk = look || { skin: 2, hairStyle: 'crop', hairCol: 0, beardStyle: 'none', head: 0, eyes: 0, brows: 1, heightCm: 182, build: 8, grey: 0 };
    const shirt = new THREE.Color(kit.gk ? (kit.gkColour || '#f2d21f') : kit.shirt);
    const pattern = kit.gk ? 0 : (KIT_PATTERN[kit.pattern] ?? 0);
    const m = { ...looks.matsFor(lk), look: lk, detail: true, boot, blob: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
      sleeve: lam(shirt), shirt3d: kitShirtMaterial(shirt, pattern, new THREE.Color(kit.second || '#ffffff'), F.height),
      shorts: lam(new THREE.Color(kit.gk ? '#20242c' : kit.shorts)), sock: lam(new THREE.Color(kit.gk ? (kit.gkColour || '#f2d21f') : kit.socks)), glove: kit.gk ? gloves : null,
      number: kit.showNumber === false ? null : kit.number, shirtName: kit.showNumber === false ? '' : kit.name, lightNumber: !kit.gk && shirt.getHSL({}).l < 0.62,
      sponsor: kit.gk ? null : kit.sponsor || null, crest: kit.crest || null,
      kitColours: { shirt: kit.gk ? (kit.gkColour || '#f2d21f') : kit.shirt, second: kit.second || '#ffffff', shorts: kit.gk ? '#20242c' : kit.shorts, socks: kit.gk ? (kit.gkColour || '#f2d21f') : kit.socks, pattern } };
    fig = athleteOn() ? makeAthlete(F, AS.A, AS.hair, looks.geo, { ...m, gk: !!kit.gk, gloveColour: kit.gk ? '#f4f4f4' : null }) : makeFootballer(F, looks.geo, m);
    fig.rotation.y = -Math.PI / 2;                                      // facing the camera
    fig.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    const u = fig.userData;
    for (const k2 of Object.keys(u.w)) { u.w[k2] = 0; if (u.act[k2]) u.act[k2].setEffectiveWeight(0); }
    scene.add(fig);
    playClip(clip);
  }
  let clipTransition = 0;
  function playClip(k2) {
    if (!fig) return;
    clipTransition++;
    const u = fig.userData, a = u.act[k2] || u.act.idle;
    clip = u.act[k2] ? k2 : 'idle';
    for (const x of Object.values(u.act)) { x.stop(); x.enabled = false; }
    a.enabled = true; a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; a.setEffectiveWeight(1); a.timeScale = clipSpeed; a.play();
  }
  function transitionClip(k2, seconds = 0.24, { loop = true } = {}) {
    if (!fig) return false;
    const u = fig.userData, key2 = u.act[k2] ? k2 : 'idle', next = u.act[key2];
    if (key2 === clip) return true;
    const duration = Math.max(0, Math.min(1, Number(seconds) || 0));
    const token = ++clipTransition;
    for (const [name, action] of Object.entries(u.act)) {
      action.stopFading();
      if (action === next) continue;
      if (action.enabled && action.getEffectiveWeight() > 0) action.fadeOut(duration);
    }
    next.enabled = true; next.reset(); next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1); next.clampWhenFinished = !loop;
    next.timeScale = clipSpeed; next.setEffectiveWeight(0); next.play(); next.fadeIn(duration);
    clip = key2;
    if (duration === 0) {
      for (const action of Object.values(u.act)) if (action !== next) { action.stop(); action.enabled = false; }
      next.setEffectiveWeight(1);
    } else setTimeout(() => {
      if (token !== clipTransition || fig.userData !== u) return;
      for (const action of Object.values(u.act)) if (action !== next) { action.stop(); action.enabled = false; }
      next.setEffectiveWeight(1);
    }, duration * 1000 + 40);
    return true;
  }
  function placeCamera() {
    const h = (look ? look.heightCm : 182) / 182;
    const target = new THREE.Vector3(0, cam.height * h, 0);
    camera.position.set(Math.sin(cam.yaw) * cam.dist, target.y + 0.25, Math.cos(cam.yaw) * cam.dist);
    camera.lookAt(target);
  }
  const resize = () => { const w = container.clientWidth || 640, h = container.clientHeight || 480; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);
  // Drag to turn, wheel or pinch to zoom.
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, height: cam.height }; renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener('pointermove', e => { if (!drag) return; cam.yaw = drag.yaw - (e.clientX - drag.x) * 0.01; cam.height = Math.max(0.3, Math.min(2.1, drag.height + (e.clientY - drag.y) * 0.004)); });
  renderer.domElement.addEventListener('pointerup', () => { drag = null; });
  renderer.domElement.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(1.1, Math.min(9, cam.dist * (e.deltaY > 0 ? 1.08 : 0.92))); }, { passive: false });
  let last = performance.now(), running = true;
  // A turn on the spot turns the whole player by its curve, as in the match (he faces the camera before it).
  const studioTurn = () => { const u = fig.userData, c = u.F.clips[clip], a2 = c && c.turn && u.act[clip]; fig.rotation.y = -Math.PI / 2 + (a2 ? turnAt(c.turn, a2.time) : 0); };
  const loop = now => { if (!running) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; if (fig) { fig.userData.mixer.update(dt); studioTurn(); } placeCamera(); renderer.render(scene, camera); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  // The athlete (loaded once, then cached; his hairstyle as he needs it); the classic figure meanwhile,
  // on failure and when his profile asks for it. Nothing is fetched until the Studio sets a look.
  const athleteOn = () => !!(AS && bodies && !(look && (look.baseBody === 'classic' || look.baseBody === 'procedural')));
  async function useBody() {
    if (!bodies || !look || AS) return;
    const token = ++athToken, set = await athleteFor(look);
    if (token !== athToken || !set) return;
    AS = set; build(); container.dispatchEvent(new CustomEvent('gaffer-body', { detail: 'athlete' }));
  }
  build(); useBody();
  return {
    clips: Object.keys(F.clips),
    get body() { return athleteOn() ? { id: 'athlete', label: 'Athlete', triangles: AS.A.triangles, bytes: AS.A.bytes, loadMs: AS.A.loadMs, hair: fig && fig.userData.hairStyle } : null; },
    setLook(lk) { look = lk; build(); useBody(); },
    setBodies(on) { bodies = !!on; build(); if (bodies) useBody(); },
    setKit(k2) { kit = { ...kit, ...k2 }; build(); },
    playClip(k2) { playClip(k2); },
    transitionClip(k2, seconds) { return transitionClip(k2, seconds); },
    setSpeed(v) { clipSpeed = Math.max(0.1, Math.min(2, Number(v) || 1)); if (fig) for (const a of Object.values(fig.userData.act)) a.timeScale = clipSpeed; },
    rotate(d) { cam.yaw += d; },
    zoom(f) { cam.dist = Math.max(1.1, Math.min(9, cam.dist * f)); },
    focus(part) { if (part === 'face') { cam.dist = 1.35; cam.height = 2.05; cam.yaw = 0; } else { cam.dist = 5.2; cam.height = 1.25; } },
    setBackground(c) { scene.background = new THREE.Color(c); },
    info() { let meshes = 0, tris = 0; fig.traverse(o => { if (o.isMesh) { meshes++; const gm = o.geometry; tris += gm.index ? gm.index.count / 3 : gm.attributes.position.count / 3; } }); return { meshes, triangles: Math.round(tris), drawCalls: renderer.info.render.calls, renderedTriangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, clip, heightCm: look ? look.heightCm : 182, bones: fig.userData.model ? fig.userData.model.getObjectByName('pelvis') ? 'ok' : 'missing' : 'none' }; },
    snapshot() { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); },
    async exportGLB(profile) {
      const { GLTFExporter } = await import('./vendor/jsm/exporters/GLTFExporter.js');
      const group = fig.userData.model;
      const prev = group.userData; group.userData = { ...prev, gafferProfile: profile || null, generator: 'The Gaffer Player Studio' };
      const clips = Object.values(F.clips).map(c => c.clip);
      const unbake = fig.userData.bakeKit ? fig.userData.bakeKit() : null;   // realistic body: club colours into the file
      try {
        return await new Promise((ok, no) => new GLTFExporter().parse(group, ok, no, { binary: true, animations: clips, onlyVisible: true }));
      } finally { group.userData = prev; if (unbake) unbake(); }
    },
    dispose() { running = false; clipTransition++; removeEventListener('resize', resize); renderer.dispose(); renderer.domElement.remove(); },
  };
}

// Reads the Player Studio profile back out of a .glb exported by the Studio (or null).
export async function readStudioGLB(arrayBuffer) {
  const { GLTFLoader } = await import('./vendor/jsm/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().parseAsync(arrayBuffer, '');
  let profile = null;
  gltf.scene.traverse(o => { if (!profile && o.userData && o.userData.gafferProfile) profile = o.userData.gafferProfile; });
  return { profile, meshes: (() => { let n = 0; gltf.scene.traverse(o => { if (o.isMesh || o.isSkinnedMesh) n++; }); return n; })(), animations: gltf.animations.length };
}


// ── Award ceremony ──────────────────────────────────────────────────────────────────────────────
// The winner on a podium under a spotlight — man of the match, player of the season, Golden Ball —
// holding his trophy and celebrating, with confetti. Built by the match renderer: his own look, his
// club's kit and badges.
export async function createAwardView(container, { look = null, kit = {}, gk = false, badge = null, trophy = 'cup', quality = 'auto', bodies = true } = {}) {
  // The athlete if he is ready within a few seconds; on a slow connection the ceremony goes ahead with
  // the classic figure, and the athlete (still downloading) is cached for the next one.
  const [F, AS] = await Promise.all([loadFootballer(), bodies ? Promise.race([athleteFor(look), new Promise(r => setTimeout(() => r(null), ATH_WAIT_MS))]) : null]);
  const weak = (navigator.hardwareConcurrency || 4) <= 4 && /Mobi|Android/i.test(navigator.userAgent || '');
  const hq = quality === 'high' || (quality === 'auto' && !weak);
  const renderer = new THREE.WebGLRenderer({ antialias: hq });
  renderer.setPixelRatio(Math.min(hq ? 2 : 1, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  container.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1220);
  environmentFor(renderer, 'room').then(t => { scene.environment = t; scene.environmentIntensity = 0.4; }).catch(() => {});
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x1a1f2a, 1.0));
  const spot = new THREE.SpotLight(0xfff2d8, 90, 30, 0.42, 0.55, 1.3); spot.position.set(0.5, 9, 4.5); spot.target.position.set(0, 1.2, 0); scene.add(spot, spot.target);
  const rim = new THREE.DirectionalLight(0x9ec5ff, 1.3); rim.position.set(-3, 3, -4); scene.add(rim);
  const front = new THREE.DirectionalLight(0xffffff, 0.6); front.position.set(0, 2, 6); scene.add(front);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.45, 0.5, 40), new THREE.MeshStandardMaterial({ color: 0x1c2b3d, roughness: 0.5, metalness: 0.3 }));
  pod.position.y = 0.25; scene.add(pod);
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.03, 8, 64), new THREE.MeshBasicMaterial({ color: 0xd4a017 }));
  band.rotation.x = Math.PI / 2; band.position.y = 0.5; scene.add(band);
  const looks = lookKit(hq), lam = c => new THREE.MeshLambertMaterial({ color: c });
  const shirt = new THREE.Color(gk ? (kit.gk || '#f2d21f') : (kit.shirt || '#c62828'));
  const m = { ...looks.matsFor(look), look, detail: true, boot: lam(0x15181d), blob: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
    sleeve: lam(shirt), shirt3d: kitShirtMaterial(shirt, gk ? 0 : (KIT_PATTERN[kit.pattern] ?? 0), new THREE.Color(kit.second || '#ffffff'), F.height),
    shorts: lam(new THREE.Color(gk ? '#20242c' : (kit.shorts || '#f4f4f4'))), sock: lam(new THREE.Color(gk ? (kit.gk || '#f2d21f') : (kit.socks || kit.shirt || '#c62828'))),
    glove: gk ? lam(0xffffff) : null, sponsor: badge && !gk ? badge.sponsor : null, crest: badge ? badge.crest : null, number: null,
    kitColours: { shirt: '#' + shirt.getHexString(), second: kit.second || '#ffffff', shorts: gk ? '#20242c' : (kit.shorts || '#f4f4f4'), socks: gk ? (kit.gk || '#f2d21f') : (kit.socks || kit.shirt || '#c62828'), pattern: gk ? 0 : (KIT_PATTERN[kit.pattern] ?? 0) } };
  const fig = AS ? makeAthlete(F, AS.A, AS.hair, looks.geo, { ...m, gk, gloveColour: gk ? '#f4f4f4' : null }) : makeFootballer(F, looks.geo, m);
  fig.position.y = 0.5; fig.rotation.y = -Math.PI / 2; scene.add(fig);
  const u = fig.userData;
  for (const k of Object.keys(u.w)) { u.w[k] = 0; if (u.act[k]) u.act[k].setEffectiveWeight(0); }
  const play = k => { const a = u.act[k] || u.act.idle; for (const x of Object.values(u.act)) { x.stop(); x.enabled = false; } a.enabled = true; a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; a.setEffectiveWeight(1); a.play(); };
  play(u.act.celFist ? 'celFist' : 'idle');                 // a fist pump with the trophy, feet on the podium
  // The trophy in his hand: a cup, or the golden ball on its stand.
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a821, metalness: 0.92, roughness: 0.22 });
  const prize = new THREE.Group();
  if (trophy === 'ball') {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.09, 16), gold); stand.position.y = 0.045; prize.add(stand);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 28, 20), gold); ball.position.y = 0.17; prize.add(ball);
  } else {
    const pts = [[0, 0], [0.065, 0], [0.065, 0.016], [0.022, 0.032], [0.016, 0.1], [0.032, 0.112], [0.075, 0.17], [0.08, 0.24], [0.072, 0.245], [0, 0.245]].map(([x, y]) => new THREE.Vector2(x, y));
    prize.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), gold));
    for (const sd of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 8, 20, Math.PI), gold); h.position.set(0, 0.19, sd * 0.08); h.rotation.set(0, sd > 0 ? 0 : Math.PI, Math.PI / 2); prize.add(h); }
  }
  if (u.armR && u.armR.hand) attachToBone(fig, u.armR.hand, prize, new THREE.Vector3(0.02, 0.05, 0), S * 2.4);
  // Confetti in gold and the club's colours.
  const N = hq ? 500 : 220, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), cols = [new THREE.Color(0xd4a017), shirt, new THREE.Color(kit.second || '#ffffff')];
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 7; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 4; const c = cols[i % 3]; col.set([c.r, c.g, c.b], i * 3); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); cg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const confetti = new THREE.Points(cg, new THREE.PointsMaterial({ size: 0.07, vertexColors: true })); scene.add(confetti);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const resize = () => { const w = container.clientWidth || 600, h = container.clientHeight || 260; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);
  let last = performance.now(), running = true, t = 0;
  const loop = now => {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    u.mixer.update(dt);
    const a = confetti.geometry.attributes.position, arr = a.array;
    for (let i = 1; i < arr.length; i += 3) { arr[i] -= dt * (0.6 + (i % 7) * 0.08); arr[i - 1] += Math.sin(t * 2 + i) * dt * 0.15; if (arr[i] < 0.5) arr[i] += 6; }
    a.needsUpdate = true;
    const ang = Math.sin(t * 0.35) * 0.35;
    const far = camera.aspect > 1.8 ? 8.4 : 6.8;                         // wide, short stages need the camera further back
    camera.position.set(Math.sin(ang) * far, 2.2, Math.cos(ang) * far); camera.lookAt(0, 1.75, 0);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return { dispose() { running = false; removeEventListener('resize', resize); renderer.dispose(); renderer.domElement.remove(); } };
}

// ── Portraits: the player himself, head and shoulders ──
// His athlete (the face, skin, eyes, hair and beard he has on the pitch and in the Player Studio) in
// his club's shirt, from a three-quarter angle in soft studio light against a quiet backdrop tinted
// by his club, rendered once into a small image (public/portraits.js caches it by look and kit). One
// renderer serves every portrait and lets its GPU memory go when portraits have not been needed for
// a while. Resolves null when the athletes cannot be had (the drawn portrait stays).
let PSTAGE = null, PSTAGE_IDLE = 0;
async function portraitStage() {
  if (PSTAGE) return PSTAGE;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x18202a);
  try { scene.environment = await environmentFor(renderer, 'room'); scene.environmentIntensity = 0.55; } catch (e) { /* direct lights only */ }
  scene.add(new THREE.HemisphereLight(0xe4ecff, 0x2a2622, 0.42));
  // Studio headshot lighting: a large warm key from the camera's left and above, a soft cool fill,
  // and a strong rim behind him that lifts his hair and shoulders off the backdrop.
  const key = new THREE.DirectionalLight(0xfff0de, 2.3), fill = new THREE.DirectionalLight(0xd6e4ff, 0.75), rim = new THREE.DirectionalLight(0xdfe9ff, 2.0);
  scene.add(key, key.target, fill, fill.target, rim, rim.target);
  // The backdrop: a lit studio wall, a little of his club's colour, darker towards the edges.
  const bc = document.createElement('canvas'); bc.width = bc.height = 256;
  const out = document.createElement('canvas');
  const backTex = new THREE.CanvasTexture(bc); backTex.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: backTex, toneMapped: false, depthWrite: false }));
  scene.add(back);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
  const F = await loadFootballer();
  PSTAGE = { renderer, scene, camera, key, fill, rim, back, bc, backTex, F, looks: lookKit(true), canvas, out };
  return PSTAGE;
}
function releasePortraitStage() {
  const P = PSTAGE; PSTAGE = null; if (!P) return;
  try { P.renderer.dispose(); P.renderer.forceContextLoss(); } catch (e) { /* gone already */ }
}
// A softer skin for the close-up: a little sheen at the edges (light through skin), less of the
// plastic shine, and eye whites that are not paper-white. Portrait only; match players keep theirs.
function portraitSkin(fig) {
  fig.traverse(o => {
    if (!o.isMesh) return;
    const swap = m => {
      if (!m || !m.userData || !m.userData.eye || m.userData.portrait || !m.isMeshStandardMaterial || !m.customProgramCacheKey || !/^athlete-skin\d/.test(m.customProgramCacheKey())) return m;
      // Everything of the original (maps, transparency, depth and offset settings of the face-detail
      // layer) is kept; only the finish changes.
      const pm = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(pm, m);
      pm.defines = { STANDARD: '', PHYSICAL: '' };
      pm.roughness = Math.min(m.roughness, 0.58); pm.sheen = 0.45; pm.sheenRoughness = 0.6; pm.sheenColor = new THREE.Color(0.95, 0.52, 0.42); pm.specularIntensity = 0.55; pm.envMapIntensity = 0.8;
      pm.userData = { eye: m.userData.eye, portrait: true };
      const base = m.onBeforeCompile;
      pm.onBeforeCompile = (sh, r) => {
        base.call(m, sh, r);
        sh.fragmentShader = sh.fragmentShader.replace('if (athEye) diffuseColor.rgb = sampledDiffuseColor.rgb;', 'if (athEye) diffuseColor.rgb = sampledDiffuseColor.rgb * vec3(0.86, 0.84, 0.82);')
          // A few triangles of the neck join two islands of the skin atlas, so they smear the whole
          // texture across the throat (dark blotches in a close-up). Where the texture coordinates jump
          // that far between neighbouring pixels, take plain skin from the base of the neck instead.
          .replace('vec4 sampledDiffuseColor = texture2D( map, athUv );', 'vec4 sampledDiffuseColor = texture2D( map, athUv ); if (!athEye && max(fwidth(vMapUv.x), fwidth(vMapUv.y)) > 0.012) sampledDiffuseColor = texture2D( map, vec2(0.37, 0.075) );');
      };
      pm.customProgramCacheKey = () => 'athlete-skin-portrait2';
      return pm;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
}
// One portrait at a time: they share one stage, so a call made while another is being drawn waits
// for it (two figures in the scene at once would end up in one picture).
let PLOCK = Promise.resolve();
export function renderPortrait(look, opts = {}) { const run = PLOCK.then(() => renderPortraitNow(look, opts)); PLOCK = run.catch(() => null); return run; }
async function renderPortraitNow(look, { kit = {}, gk = false, size = 256, type = 'image/webp', yaw = -0.3, style = 'studio' } = {}) {
  if (!look || look.baseBody === 'classic' || look.baseBody === 'procedural') return null;
  const AS = await athleteFor(look); if (!AS) return null;
  const P = await portraitStage(), { renderer, scene, camera, F, looks } = P;
  clearTimeout(PSTAGE_IDLE);
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const shirt = new THREE.Color(gk ? (kit.gk || '#f2d21f') : (kit.shirt || '#c62828'));
  const m = { ...looks.matsFor(look), look, detail: true, boot: lam(0x15181d), blob: new THREE.MeshBasicMaterial({ visible: false }),
    sleeve: lam(shirt), shirt3d: kitShirtMaterial(shirt, gk ? 0 : (KIT_PATTERN[kit.pattern] ?? 0), new THREE.Color(kit.second || '#ffffff'), F.height),
    shorts: lam(new THREE.Color('#f4f4f4')), sock: lam(shirt), glove: null, sponsor: null, crest: null, number: null,
    kitColours: { shirt: '#' + shirt.getHexString(), second: kit.second || '#ffffff', shorts: gk ? '#20242c' : (kit.shorts || '#f4f4f4'), socks: '#' + shirt.getHexString(), pattern: gk ? 0 : (KIT_PATTERN[kit.pattern] ?? 0) } };
  const fig = makeAthlete(F, AS.A, AS.hair, looks.geo, { ...m, gk, gloveColour: null });
  fig.rotation.y = -Math.PI / 2;                              // facing the camera's side (+Z), as on the podium
  portraitSkin(fig);
  // The inside of his shirt shows through the neckline (no backdrop through the collar).
  fig.traverse(o => { if (o.isMesh && (o.geometry.userData.part || (o.material && o.material.name)) === 'kit') for (const x of (Array.isArray(o.material) ? o.material : [o.material])) if (x) x.side = THREE.DoubleSide; });
  scene.add(fig);
  try {
    // A relaxed standing pose, the same frame for everyone.
    const u = fig.userData, idle = u.act.idle;
    for (const a of Object.values(u.act)) { a.stop(); a.enabled = false; }
    if (idle) { idle.enabled = true; idle.reset(); idle.setEffectiveWeight(1); idle.play(); idle.time = 0.6; }
    u.mixer.update(0); fig.updateMatrixWorld(true);
    const at = n => { const b = u.model.getObjectByName(n); return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
    const head = at('head'), top = at('head_leaf') || head.clone().add(new THREE.Vector3(0, 0.2, 0)), neck = at('neck_01') || head;
    const hh = Math.max(0.12, top.y - neck.y);                // neck to the crown: his head's size in the scene
    const yTop = top.y + hh * 0.12, yLow = neck.y - hh * 0.38, cy = (yTop + yLow) / 2, H = yTop - yLow;   // a headshot: crown to the top of his shoulders
    const dir = new THREE.Vector3(Math.sin(yaw), 0.03, Math.cos(yaw)).normalize();
    const dist = (H / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const aim = new THREE.Vector3(head.x, cy, head.z);
    camera.position.copy(aim).addScaledVector(dir, dist); camera.lookAt(aim);
    camera.aspect = 1; camera.updateProjectionMatrix();
    // Light from the camera's left and above, a cool fill from the right, a rim from behind.
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    P.key.position.copy(aim).addScaledVector(dir, 2).addScaledVector(side, 1.6).add(new THREE.Vector3(0, 1.7, 0)); P.key.target.position.copy(aim);
    P.fill.position.copy(aim).addScaledVector(dir, 2).addScaledVector(side, -2.2).add(new THREE.Vector3(0, 0.3, 0)); P.fill.target.position.copy(aim);
    P.rim.position.copy(aim).addScaledVector(dir, -2).addScaledVector(side, -1).add(new THREE.Vector3(0, 1.2, 0)); P.rim.target.position.copy(aim);
    // The backdrop behind him, filling the frame.
    const g = P.bc.getContext('2d'), light = style === 'light';
    const c1 = light ? new THREE.Color(0xc9ced3).lerp(shirt, 0.05) : new THREE.Color(0x283039).lerp(shirt, 0.07);
    const c0 = c1.clone().multiplyScalar(light ? 1.12 : 1.55), c2 = c1.clone().multiplyScalar(light ? 0.78 : 0.42);
    const grad = g.createRadialGradient(118, 92, 10, 128, 120, 190);
    grad.addColorStop(0, '#' + c0.getHexString()); grad.addColorStop(0.55, '#' + c1.getHexString()); grad.addColorStop(1, '#' + c2.getHexString());
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    if (!light) { const glow = g.createRadialGradient(200, 40, 4, 200, 40, 120); glow.addColorStop(0, `rgba(${Math.round(shirt.r * 255)},${Math.round(shirt.g * 255)},${Math.round(shirt.b * 255)},0.22)`); glow.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = glow; g.fillRect(0, 0, 256, 256); }
    P.backTex.needsUpdate = true;
    P.back.position.copy(aim).addScaledVector(dir, -0.9); P.back.lookAt(camera.position);
    const span = 2 * (dist + 0.9) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.15; P.back.scale.set(span, span, 1);
    // Rendered at twice the size and scaled down: smooth hair and edges.
    renderer.setSize(size * 2, size * 2, false);
    renderer.render(scene, camera);
    P.out.width = P.out.height = size;
    { const o = P.out.getContext('2d'); o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high'; o.drawImage(P.canvas, 0, 0, size, size);
      // A photograph's finish: a gentle lens vignette, a touch of warmth in the light and fine film
      // grain (seeded by his look, so the same player always gets the same picture).
      const vg = o.createRadialGradient(size * 0.5, size * 0.42, size * 0.3, size * 0.5, size * 0.5, size * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, light ? 'rgba(20,24,30,0.22)' : 'rgba(0,0,0,0.38)');
      o.fillStyle = vg; o.fillRect(0, 0, size, size);
      o.globalCompositeOperation = 'soft-light'; o.fillStyle = 'rgba(255,214,170,0.10)'; o.fillRect(0, 0, size, size); o.globalCompositeOperation = 'source-over';
      const id = o.getImageData(0, 0, size, size), px = id.data; let sd = 0; for (const ch of JSON.stringify(look)) sd = (Math.imul(sd, 31) + ch.charCodeAt(0)) | 0;
      for (let i = 0; i < px.length; i += 4) { sd = (Math.imul(sd, 1664525) + 1013904223) | 0; const n = ((sd >>> 24) - 128) * 0.045; px[i] += n; px[i + 1] += n; px[i + 2] += n; }
      o.putImageData(id, 0, 0); }
    if (globalThis.__m3dDebug !== false) globalThis.__portraitDebug = { head: head.toArray(), top: top.toArray(), neck: neck.toArray(), aim: aim.toArray(), cam: camera.position.toArray(), H, fig: fig.position.toArray(), face: new THREE.Vector3(0, 0, 1).applyQuaternion(fig.getWorldQuaternion(new THREE.Quaternion())).toArray() };
    return await new Promise(res => { try { P.out.toBlob(b => res(b), type, 0.88); } catch (e) { res(null); } });
  } finally {
    scene.remove(fig);
    fig.traverse(o => { if (o.isMesh) { if (o.geometry) o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const x of ms) if (x && ![...ATH_MATS.values()].includes(x)) x.dispose(); } });
    for (const x of [m.boot, m.sleeve, m.shorts, m.sock, m.shirt3d, m.blob]) try { x.dispose(); } catch (e) { /* shared */ }
    PSTAGE_IDLE = setTimeout(releasePortraitStage, 45000);   // the GPU memory goes back when portraits are not being made
  }
}
