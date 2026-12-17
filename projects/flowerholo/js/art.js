(() => {
// Seni prosedural: semua bunga dan bintang digambar dengan kode ke kanvas
// (tidak ada berkas gambar). Ubah MOTIFS / PALETTES untuk motif lain.

const TAU = Math.PI * 2;
const S = 192; // ukuran sprite (px); digambar ulang lebih kecil di layar

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
function sprite(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.translate(S / 2, S / 2);
  draw(ctx);
  return c;
}

// ---------- Bunga ----------

const PALETTES = [
  { heart: '#ffe3a8', base: '#ff8f7a', deep: '#d9475a', core: '#7a2a3a', pollen: '#ffd45e' }, // koral
  { heart: '#f4d9ff', base: '#a987f2', deep: '#6a3fc4', core: '#3a2466', pollen: '#ffe08a' }, // ungu
  { heart: '#fff6c2', base: '#ffc93c', deep: '#f08a1c', core: '#6b3a12', pollen: '#fff1a6' }, // kuning
  { heart: '#ffffff', base: '#8fd0ff', deep: '#3f7fe0', core: '#1f3f7a', pollen: '#ffe9a0' }, // biru
  { heart: '#fff7d6', base: '#fffaf2', deep: '#f3c9d4', core: '#e0a21a', pollen: '#fff3b0' }, // putih
  { heart: '#ffd0e6', base: '#f0569b', deep: '#a81f6a', core: '#4f0f38', pollen: '#ffd76a' }, // magenta
  { heart: '#f2fff0', base: '#8fe3b4', deep: '#2fa07a', core: '#17543f', pollen: '#fff0a0' }, // mint
  { heart: '#fff0df', base: '#ffb88a', deep: '#ef7f5a', core: '#7c3520', pollen: '#ffe59a' }, // persik
  { heart: '#ffb199', base: '#e5383b', deep: '#8f1326', core: '#2e0a12', pollen: '#ffcf5a' }, // merah
];

// Tiap motif: lapisan kelopak (dari luar ke dalam) + bagian tengah.
// tone 0..1 = seberapa gelap lapisan itu.
const MOTIFS = [
  // kamboja: 5 kelopak memutar
  { layers: [{ n: 5, type: 'swirl', L: 76, W: 34 }], center: { r: 6 } },
  // aster: banyak kelopak tipis, dua lapis
  { layers: [{ n: 18, type: 'thin', L: 80, W: 8 }, { n: 18, type: 'thin', L: 62, W: 7, rot: TAU / 36, tone: 0.3 }], center: { r: 16, dots: 10 } },
  // teratai: tiga lapis kelopak runcing
  { layers: [{ n: 8, type: 'point', L: 80, W: 26, tone: 0.35 }, { n: 8, type: 'point', L: 58, W: 22, rot: TAU / 16, tone: 0.15 }, { n: 6, type: 'point', L: 36, W: 16 }], center: { r: 9, dots: 6 } },
  // kelopak hati dengan benang sari
  { layers: [{ n: 5, type: 'heart', L: 74, W: 34 }], center: { r: 7, stamens: 9 } },
  // kosmos: ujung kelopak bergerigi
  { layers: [{ n: 8, type: 'fringe', L: 78, W: 24 }], center: { r: 13, dots: 8 } },
  // mawar: roset berlapis
  { layers: [{ n: 7, type: 'round', L: 78, W: 36 }, { n: 6, type: 'round', L: 60, W: 30, rot: 0.4, tone: 0.3 }, { n: 5, type: 'round', L: 42, W: 24, rot: 0.9, tone: 0.6 }, { n: 3, type: 'round', L: 24, W: 16, rot: 1.3, tone: 0.9 }], center: null },
  // bunga bintang: 6 runcing + 6 bulat di sela
  { layers: [{ n: 6, type: 'point', L: 80, W: 18, tone: 0.4 }, { n: 6, type: 'round', L: 46, W: 20, rot: TAU / 12 }], center: { r: 8, dots: 5 } },
  // kincir: 8 kelopak melengkung
  { layers: [{ n: 8, type: 'swirl', L: 76, W: 22, tone: 0.15 }], center: { r: 12, dots: 7 } },
  // anemon: kelopak lebar, tengah gelap besar
  { layers: [{ n: 6, type: 'round', L: 74, W: 40 }], center: { r: 18, dots: 12, stamens: 14 } },
];

function petal(ctx, type, L, W) {
  ctx.beginPath();
  if (type === 'thin') {
    ctx.ellipse(0, -L * 0.55, W, L * 0.45, 0, 0, TAU);
    return;
  }
  ctx.moveTo(0, 0);
  if (type === 'round') {
    ctx.bezierCurveTo(W, -L * 0.25, W, -L, 0, -L);
    ctx.bezierCurveTo(-W, -L, -W, -L * 0.25, 0, 0);
  } else if (type === 'point') {
    ctx.quadraticCurveTo(W, -L * 0.45, 0, -L);
    ctx.quadraticCurveTo(-W, -L * 0.45, 0, 0);
  } else if (type === 'heart') {
    ctx.bezierCurveTo(W * 1.1, -L * 0.3, W, -L * 1.05, W * 0.28, -L * 0.98);
    ctx.lineTo(0, -L * 0.82);
    ctx.lineTo(-W * 0.28, -L * 0.98);
    ctx.bezierCurveTo(-W, -L * 1.05, -W * 1.1, -L * 0.3, 0, 0);
  } else if (type === 'swirl') {
    ctx.bezierCurveTo(W * 1.4, -L * 0.2, W * 1.2, -L * 0.95, -W * 0.2, -L);
    ctx.bezierCurveTo(W * 0.2, -L * 0.6, -W * 0.1, -L * 0.3, 0, 0);
  } else if (type === 'fringe') {
    ctx.bezierCurveTo(W * 0.5, -L * 0.3, W, -L * 0.7, W * 0.8, -L * 0.92);
    ctx.lineTo(W * 0.4, -L * 0.84);
    ctx.lineTo(0, -L);
    ctx.lineTo(-W * 0.4, -L * 0.84);
    ctx.lineTo(-W * 0.8, -L * 0.92);
    ctx.bezierCurveTo(-W, -L * 0.7, -W * 0.5, -L * 0.3, 0, 0);
  }
  ctx.closePath();
}

function drawLayer(ctx, layer, pal) {
  const { n, type, L, W, rot = 0, tone = 0 } = layer;
  const grad = ctx.createLinearGradient(0, 0, 0, -L);
  grad.addColorStop(0, mix(pal.heart, pal.deep, tone));
  grad.addColorStop(1, mix(pal.base, pal.deep, tone));
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.rotate(rot + (i * TAU) / n);
    petal(ctx, type, L, W);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 20, 30, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (type !== 'thin' && L > 40) {
      ctx.beginPath();
      ctx.moveTo(0, -L * 0.14);
      ctx.lineTo(0, -L * 0.6);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCenter(ctx, center, pal) {
  const { r, dots = 0, stamens = 0 } = center;
  for (let i = 0; i < stamens; i++) {
    const a = (i * TAU) / stamens + 0.2;
    const len = r * 2.1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.strokeStyle = pal.pollen;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.cos(a) * len, Math.sin(a) * len, 2.4, 0, TAU);
    ctx.fillStyle = pal.pollen;
    ctx.fill();
  }
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, mix(pal.core, pal.pollen, 0.45));
  g.addColorStop(1, pal.core);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  for (let i = 0; i < dots; i++) {
    const a = (i * TAU) / dots;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, Math.max(1.3, r * 0.13), 0, TAU);
    ctx.fillStyle = pal.pollen;
    ctx.fill();
  }
}

function makeFlowers() {
  const out = [];
  MOTIFS.forEach((motif, m) => {
    for (let k = 0; k < 3; k++) {
      const pal = PALETTES[(m + k * 3) % PALETTES.length];
      out.push(
        sprite((ctx) => {
          motif.layers.forEach((layer) => drawLayer(ctx, layer, pal));
          if (motif.center) drawCenter(ctx, motif.center, pal);
        })
      );
    }
  });
  return out; // 27 bunga
}

// ---------- Bintang ----------

const STARS = [
  { points: 4, inner: 0.16, color: '#ffffff' },
  { points: 4, inner: 0.28, color: '#cfe4ff', diag: true },
  { points: 5, inner: 0.45, color: '#fff2b8' },
  { points: 6, inner: 0.3, color: '#ffffff' },
  { points: 8, inner: 0.34, color: '#d9d2ff' },
  { points: 4, inner: 0.2, color: '#ffd9ec', diag: true },
  { points: 5, inner: 0.52, color: '#cfe4ff' },
  { points: 8, inner: 0.2, color: '#fff2b8' },
  { points: 6, inner: 0.42, color: '#ffe1c4' },
];

function starPath(ctx, points, inner, R) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 ? R * inner : R;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

function makeStars() {
  return STARS.map((s) =>
    sprite((ctx) => {
      const R = 70;
      const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
      halo.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(-S / 2, -S / 2, S, S);
      if (s.diag) {
        ctx.save();
        ctx.rotate(Math.PI / 4);
        starPath(ctx, 4, 0.2, R * 0.5);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = 0.8;
        ctx.fill();
        ctx.restore();
      }
      starPath(ctx, s.points, s.inner, R);
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.16, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    })
  );
}

function makeGlow(hex) {
  const [r, g, b] = rgb(hex);
  return sprite((ctx) => {
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, S / 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.85)`);
    grad.addColorStop(0.35, `rgba(${r},${g},${b},0.3)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(-S / 2, -S / 2, S, S);
  });
}

window.FlowerArt = { makeFlowers, makeStars, makeGlow };
})();
