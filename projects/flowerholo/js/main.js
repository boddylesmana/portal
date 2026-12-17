(() => {
const { makeFlowers, makeStars, makeGlow } = window.FlowerArt;

const TAU = Math.PI * 2;
const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const MODES = {
  flowers: {
    key: 'flowers', accent: '#ff9d8a',
    hint: 'Tunjuk dengan telunjuk untuk menanam · Buka telapak tangan untuk menebar',
    pointerHint: 'Seret untuk menanam · Klik dua kali atau tekan Tebar untuk menebar',
    plant: 'trail', spacing: 14, dwellMs: 0, sizeMin: 22, sizeMax: 54,
    breathe: 0.09, twinkle: 0, link: false, additive: false, halo: false,
    burst: 'explode', gravity: 0.12, drag: 0.985, fade: 0.012, max: 500,
  },
  stars: {
    key: 'stars', accent: '#cfe0ff',
    hint: 'Tunjuk dan tahan untuk menaruh bintang · Kepalkan tangan untuk menyalakan · Buka telapak untuk bintang jatuh',
    pointerHint: 'Klik untuk menaruh bintang · Nyalakan · Tebar untuk bintang jatuh',
    plant: 'dwell', spacing: 40, dwellMs: 300, sizeMin: 18, sizeMax: 46,
    breathe: 0.04, twinkle: 0.45, link: true, additive: true, halo: true, glowSize: 3.1,
    burst: 'shoot', gravity: 0.045, drag: 1, fade: 0.003, max: 220,
  },
};

// Sambungan antar-titik tangan (indeks landmark MediaPipe)
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]]; // [ujung, ruas tengah]

const $ = (id) => document.getElementById(id);
const stage = $('stage'), video = $('video'), canvas = $('canvas'), ctx = canvas.getContext('2d');
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

const sprites = { flowers: makeFlowers(), stars: makeStars() };
const glow = makeGlow('#fff3c4');

let mode = MODES.flowers;
let input = null;            // 'camera' | 'pointer'
let landmarker = null;
let items = [];
let hands = [];              // landmark tangan dalam koordinat layar
let anchors = [null, null];  // titik tanam terakhir per tangan
let smooth = [null, null];
let dwell = null;
let openFrames = 0;
let lastScatter = 0;
let lit = 0, litTarget = 0;  // nyala bintang 0..1
let showSkeleton = true, hideSkeletonOnce = false;
let lastVideoTime = -1, lastFrame = 0;
let captureMode = 'photo';

// ---------- gestur ----------
const fingersUp = (h) => FINGERS.filter(([tip, pip]) => h[tip].y < h[pip].y - 0.03).length;
const isOpen = (h) => FINGERS.every(([tip, pip]) => h[tip].y < h[pip].y - 0.04);
const isPointing = (h) => h[8].y < h[6].y - 0.03 && h[12].y > h[10].y && h[16].y > h[14].y && h[20].y > h[18].y;
function isFist(h) {
  if (fingersUp(h) > 0) return false;
  const palm = Math.hypot(h[9].x - h[0].x, h[9].y - h[0].y) || 0.001;
  return FINGERS.every(([tip]) => Math.hypot(h[tip].x - h[9].x, h[tip].y - h[9].y) < palm * 1.5);
}

// Koordinat video ternormalisasi -> piksel layar (video dicerminkan, object-fit: cover)
function toScreen(p) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const vw = video.videoWidth || w, vh = video.videoHeight || h;
  const s = Math.max(w / vw, h / vh);
  return { x: (w - vw * s) / 2 + (1 - p.x) * vw * s, y: (h - vh * s) / 2 + p.y * vh * s };
}

// ---------- menanam & menebar ----------
function spawn(x, y, opts = {}) {
  const stars = mode.key === 'stars';
  const it = {
    x, y,
    img: opts.img || pick(sprites[mode.key]),
    size: opts.size || rand(mode.sizeMin, mode.sizeMax),
    rot: stars ? rand(-0.25, 0.25) : rand(0, TAU),
    spin: stars ? 0 : rand(-0.02, 0.02),
    phase: rand(0, TAU), rate: rand(0.7, 1.4),
    born: performance.now(), state: 'planted',
    vx: 0, vy: 0, alpha: 1, pop: opts.pop || 0,
    prev: null, trail: null, delay: 0, gone: false,
  };
  if (mode.link) {
    for (let i = items.length - 1; i >= 0; i--) if (items[i].state === 'planted') { it.prev = items[i]; break; }
  }
  items.push(it);
  let planted = items.filter((i) => i.state === 'planted').length;
  for (let i = 0; planted > mode.max && i < items.length; i++) {
    if (items[i].state === 'planted') { items[i].gone = true; items.splice(i--, 1); planted--; }
  }
}

function plantAt(i, x, y, t) {
  if (mode.plant === 'dwell') {
    if (i > 0) return;
    if (!dwell || Math.hypot(dwell.x - x, dwell.y - y) > 26) dwell = { x, y, since: t, placed: false };
    else if (!dwell.placed && t - dwell.since >= mode.dwellMs) { spawn(dwell.x, dwell.y, { pop: 0.5 }); dwell.placed = true; }
    return;
  }
  const a = anchors[i];
  if (!a) { spawn(x, y); anchors[i] = { x, y }; return; }
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
  if (d < mode.spacing) return;
  const n = Math.min(Math.floor(d / mode.spacing), 10);
  for (let k = 1; k <= n; k++) spawn(a.x + (dx * k) / n, a.y + (dy * k) / n);
  anchors[i] = { x, y };
}

function scatter(cx, cy) {
  const now = performance.now();
  let order = 0;
  for (const it of items) {
    if (it.state !== 'planted') continue;
    it.state = 'burst';
    if (mode.burst === 'shoot') {
      it.vx = rand(7, 11); it.vy = rand(-5.5, -3.4);
      it.trail = []; it.delay = order++ * 45; it.burstAt = now;
    } else {
      const a = Math.atan2(it.y - cy, it.x - cx) + rand(-0.3, 0.3), sp = rand(6, 15);
      it.vx = Math.cos(a) * sp; it.vy = Math.sin(a) * sp - 3; it.spin = rand(-0.12, 0.12);
    }
  }
  lastScatter = now;
  anchors = [null, null]; smooth = [null, null]; dwell = null;
  litTarget = 0;
  if (mode.burst !== 'shoot') lit = 0;
  syncLightBtn();
}

function onHands(raw, t) {
  hands = raw.map((h) => h.map(toScreen));
  const anyOpen = raw.some(isOpen);
  openFrames = anyOpen ? openFrames + 1 : 0;
  if (openFrames >= 4 && t - lastScatter > 800) {
    const p = toScreen(raw.find(isOpen)[0]);
    if (items.some((i) => i.state === 'planted')) { scatter(p.x, p.y); if (mode.key === 'stars') toast('Buat permohonan ✦'); }
    return;
  }
  if (anyOpen) return;
  if (mode.twinkle && raw.some(isFist) && items.some((i) => i.state === 'planted')) lit = Math.min(1, lit + 0.035);
  for (let i = 0; i < 2; i++) {
    const h = raw[i];
    if (!h || !isPointing(h)) { anchors[i] = null; smooth[i] = null; if (i === 0) dwell = null; continue; }
    const tip = toScreen(h[8]), s = smooth[i];
    smooth[i] = s ? { x: s.x + (tip.x - s.x) * 0.7, y: s.y + (tip.y - s.y) * 0.7 } : tip;
    plantAt(i, smooth[i].x, smooth[i].y, t);
  }
}

// ---------- menggambar ----------
const easeOutBack = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);

function render(now) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const dt = lastFrame ? Math.max(0, Math.min(3, (now - lastFrame) / 16.667)) : 1;
  lastFrame = now;
  if (input === 'pointer' && lit < litTarget) lit = Math.min(litTarget, lit + 0.035 * dt);
  ctx.clearRect(0, 0, w, h);

  if (mode.link) {
    ctx.strokeStyle = 'rgba(207, 224, 255, 0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const it of items) {
      const p = it.prev;
      if (p && !p.gone && it.state === 'planted' && p.state === 'planted') { ctx.moveTo(p.x, p.y); ctx.lineTo(it.x, it.y); }
    }
    ctx.stroke();
  }

  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    let scale = 1, alpha = it.alpha, halo = 0;
    if (it.state === 'planted') {
      scale = easeOutBack(Math.min(1, (now - it.born) / 260)) * (1 + Math.sin(now / 620 + it.phase) * mode.breathe);
      if (it.pop > 0.001) { scale *= 1 + it.pop; it.pop *= Math.pow(0.86, dt); }
      it.rot += it.spin * 0.15 * dt;
      if (mode.twinkle && lit > 0.01) {
        const tw = 0.5 + 0.5 * Math.sin((now / 380) * it.rate + it.phase);
        alpha = 1 - mode.twinkle * tw * lit;
        halo = (0.35 + 0.65 * (1 - tw)) * lit;
      }
    } else if (mode.burst === 'shoot') {
      if (now - it.burstAt < it.delay) halo = lit;
      else {
        it.trail.push({ x: it.x, y: it.y });
        if (it.trail.length > 26) it.trail.shift();
        it.x += it.vx * dt; it.y += it.vy * dt; it.vy += mode.gravity * dt;
        it.alpha -= mode.fade * dt;
        alpha = halo = it.alpha;
        if (it.alpha <= 0 || it.x - it.size > w || it.y - it.size > h) { it.gone = true; items.splice(i, 1); continue; }
      }
    } else {
      it.x += it.vx * dt; it.y += it.vy * dt; it.vy += mode.gravity * dt;
      it.vx *= Math.pow(mode.drag, dt); it.vy *= Math.pow(mode.drag, dt);
      it.rot += it.spin * dt;
      it.alpha -= mode.fade * dt;
      alpha = it.alpha;
      scale = 1 + (1 - it.alpha) * 0.5;
      if (it.alpha <= 0) { it.gone = true; items.splice(i, 1); continue; }
    }
    alpha = Math.max(0, Math.min(1, alpha));
    const size = it.size * scale;

    if (it.trail && it.trail.length > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fff3c4';
      for (let k = 1; k < it.trail.length; k++) {
        const f = k / it.trail.length;
        ctx.globalAlpha = 0.55 * f * alpha;
        ctx.lineWidth = 0.22 * size * f;
        ctx.beginPath();
        ctx.moveTo(it.trail[k - 1].x, it.trail[k - 1].y);
        ctx.lineTo(it.trail[k].x, it.trail[k].y);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (mode.halo && halo > 0.01) {
      const g = size * mode.glowSize;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, 0.9 * halo) * alpha;
      ctx.drawImage(glow, it.x - g / 2, it.y - g / 2, g, g);
      ctx.restore();
    }
    ctx.save();
    if (mode.additive) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    ctx.drawImage(it.img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  if (!items.some((i) => i.state === 'planted' || (i.state === 'burst' && mode.burst === 'shoot'))) lit = Math.min(lit, litTarget);

  if (showSkeleton && !hideSkeletonOnce) {
    ctx.lineWidth = 2;
    for (const h2 of hands) {
      ctx.strokeStyle = 'rgba(244, 239, 228, 0.45)';
      ctx.beginPath();
      for (const [a, b] of BONES) { ctx.moveTo(h2[a].x, h2[a].y); ctx.lineTo(h2[b].x, h2[b].y); }
      ctx.stroke();
      h2.forEach((p, k) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, k === 8 ? 7 : 3, 0, TAU);
        ctx.fillStyle = k === 8 ? mode.accent : 'rgba(244, 239, 228, 0.8)';
        ctx.fill();
      });
    }
  }
}

function loop(now) {
  requestAnimationFrame(loop);
  if (input === 'camera' && landmarker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    onHands(landmarker.detectForVideo(video, now).landmarks || [], now);
  }
  render(now);
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * dpr;
  canvas.height = canvas.clientHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// ---------- antarmuka ----------
let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 1300);
}
function syncLightBtn() {
  $('lightBtn').hidden = !(input === 'pointer' && mode.key === 'stars');
  $('lightBtn').setAttribute('aria-pressed', String(litTarget > 0));
}
function setMode(key) {
  mode = MODES[key] || MODES.flowers;
  items = []; anchors = [null, null]; smooth = [null, null]; dwell = null; lit = litTarget = 0;
  stage.style.setProperty('--accent', mode.accent);
  document.querySelectorAll('.wand').forEach((b) => {
    const on = b.dataset.mode === mode.key;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('hud').textContent = input === 'pointer' ? mode.pointerHint : mode.hint;
  syncLightBtn();
  history.replaceState(null, '', mode.key === 'flowers' ? location.pathname + location.search : '#' + mode.key);
}

function enter(kind) {
  input = kind;
  $('start').hidden = true;
  $('ui').hidden = false;
  stage.classList.toggle('pointer', kind === 'pointer');
  $('pointerTools').hidden = kind !== 'pointer';
  $('skeletonToggle').hidden = kind !== 'camera';
  resize();
  setMode(location.hash.slice(1));
}

async function startCamera() {
  const btn = $('startCamera'), err = $('error');
  err.hidden = true;
  btn.disabled = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Kamera hanya tersedia lewat https:// atau http://localhost.');
    btn.textContent = 'Memuat pelacak tangan…';
    const { FilesetResolver, HandLandmarker } = await import(`${VISION}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
    landmarker = await HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: HAND_MODEL, delegate: 'GPU' },
      runningMode: 'VIDEO', numHands: 2,
    });
    btn.textContent = 'Menyalakan kamera…';
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 } }, audio: false });
    await video.play();
    enter('camera');
  } catch (e) {
    err.textContent = e?.name === 'NotAllowedError'
      ? 'Izin kamera ditolak. Izinkan akses kamera lalu coba lagi.'
      : `Gagal memulai kamera: ${e?.message || e}`;
    err.hidden = false;
  }
  btn.disabled = false;
  btn.textContent = 'Mulai kamera';
}

// Mode tanpa kamera: mouse / sentuhan
let pointerDown = false;
const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
canvas.addEventListener('pointerdown', (e) => {
  if (input !== 'pointer') return;
  pointerDown = true;
  canvas.setPointerCapture(e.pointerId);
  const p = local(e);
  if (mode.plant === 'dwell') spawn(p.x, p.y, { pop: 0.5 });
  else plantAt(0, p.x, p.y, performance.now());
});
canvas.addEventListener('pointermove', (e) => {
  if (input !== 'pointer' || !pointerDown || mode.plant === 'dwell') return;
  const p = local(e);
  plantAt(0, p.x, p.y, performance.now());
});
const release = () => { pointerDown = false; anchors[0] = null; };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('dblclick', (e) => { if (input === 'pointer') { const p = local(e); scatter(p.x, p.y); } });

$('scatterBtn').addEventListener('click', () => scatter(canvas.clientWidth / 2, canvas.clientHeight / 2));
$('lightBtn').addEventListener('click', () => { litTarget = litTarget > 0 ? 0 : 1; if (!litTarget) lit = 0; syncLightBtn(); });
$('startCamera').addEventListener('click', startCamera);
$('startPointer').addEventListener('click', () => enter('pointer'));
document.querySelectorAll('.wand').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

function toggleSkeleton() {
  showSkeleton = !showSkeleton;
  $('skeletonToggle').setAttribute('aria-pressed', String(showSkeleton));
}
$('skeletonToggle').addEventListener('click', toggleSkeleton);
window.addEventListener('keydown', (e) => { if (e.key === 's' || e.key === 'S') toggleSkeleton(); });
window.addEventListener('resize', resize);

// ---------- foto & video ----------
function composite(c, w, h) {
  c.fillStyle = '#0c0f14';
  c.fillRect(0, 0, w, h);
  if (input === 'camera' && video.videoWidth) {
    const s = Math.max(w / video.videoWidth, h / video.videoHeight);
    const dw = video.videoWidth * s, dh = video.videoHeight * s;
    c.save();
    c.translate(w, 0); c.scale(-1, 1);
    c.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
    c.restore();
  }
  c.drawImage(canvas, 0, 0, w, h);
}

async function save(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch { /* dibatalkan: unduh saja */ }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

async function takePhoto() {
  const flash = $('flash');
  flash.hidden = false;
  setTimeout(() => (flash.hidden = true), 200);
  hideSkeletonOnce = true;
  await nextFrame();
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
  const out = document.createElement('canvas');
  out.width = w * dpr; out.height = h * dpr;
  const c = out.getContext('2d');
  c.scale(dpr, dpr);
  composite(c, w, h);
  hideSkeletonOnce = false;
  const blob = await new Promise((r) => out.toBlob(r, 'image/png'));
  if (blob) await save(blob, `flowerholo-${mode.key}.png`);
}

const rec = { recorder: null, chunks: [], raf: 0, timer: 0 };
function startRecording() {
  if (!window.MediaRecorder) { toast('Perekaman video tidak didukung di peramban ini'); return; }
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const out = document.createElement('canvas');
  out.width = 2 * Math.floor(w / 2); out.height = 2 * Math.floor(h / 2);
  const c = out.getContext('2d');
  const draw = () => { rec.raf = requestAnimationFrame(draw); composite(c, out.width, out.height); };
  draw();
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
  rec.chunks = [];
  rec.recorder = new MediaRecorder(out.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 4e6 } : undefined);
  rec.recorder.ondataavailable = (e) => e.data.size && rec.chunks.push(e.data);
  rec.recorder.onstop = () => {
    cancelAnimationFrame(rec.raf);
    clearInterval(rec.timer);
    const type = mime || 'video/webm';
    save(new Blob(rec.chunks, { type }), `flowerholo-${mode.key}.${type.includes('mp4') ? 'mp4' : 'webm'}`);
    rec.recorder = null;
    hideSkeletonOnce = false;
    setRecordingUi(false);
  };
  rec.recorder.start();
  hideSkeletonOnce = true;
  const t0 = Date.now();
  $('recTime').textContent = '00:00';
  rec.timer = setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    $('recTime').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }, 250);
  setRecordingUi(true);
}
function setRecordingUi(on) {
  $('rec').hidden = !on;
  $('shutter').classList.toggle('recording', on);
  $('shutter').setAttribute('aria-label', on ? 'Hentikan rekaman' : captureMode === 'photo' ? 'Ambil foto' : 'Mulai merekam');
  document.querySelectorAll('.capture-modes button').forEach((b) => (b.disabled = on));
}
document.querySelectorAll('.capture-modes button').forEach((b) =>
  b.addEventListener('click', () => {
    captureMode = b.dataset.capture;
    document.querySelectorAll('.capture-modes button').forEach((o) => {
      o.classList.toggle('on', o === b);
      o.setAttribute('aria-selected', String(o === b));
    });
    $('shutter').className = `shutter ${captureMode}`;
    setRecordingUi(false);
  })
);
$('shutter').addEventListener('click', () => {
  if (captureMode === 'photo') takePhoto();
  else if (rec.recorder) rec.recorder.stop();
  else startRecording();
});

// ---------- mulai ----------
// Buket kecil di layar awal: contoh lima bunga
[0, 7, 16, 11, 22].forEach((i) => {
  const c = document.createElement('canvas');
  c.width = c.height = 192;
  c.getContext('2d').drawImage(sprites.flowers[i], 0, 0);
  $('bouquet').appendChild(c);
});

// ?preview : tampilkan semua motif bunga sekaligus (untuk memeriksa gambar)
if (new URLSearchParams(location.search).has('preview')) {
  enter('pointer');
  const cols = 9, cell = Math.min(canvas.clientWidth / (cols + 1), 110);
  sprites.flowers.forEach((img, i) => {
    // kolom = motif, baris = palet warna
    const x = cell * (0.5 + ((i / 3) | 0)) + (canvas.clientWidth - cell * cols) / 2;
    spawn(x, 150 + (i % 3) * cell * 1.1, { img, size: cell * 0.85 });
  });
}

requestAnimationFrame(loop);

})();
