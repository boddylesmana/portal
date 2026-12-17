// Tombol kembali ke halaman utama portal, dipakai di semua halaman project.
// Posisi bawaan kiri bawah; bisa diganti lewat data-pos="top:12px;right:12px" pada tag script.
(() => {
  const me = document.currentScript, home = new URL("../index.html", me.src).href;
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;z-index:45;" + (me.dataset.pos || "left:16px;bottom:16px");
  // Shadow DOM: gaya project tidak memengaruhi tombol ini, dan sebaliknya
  box.attachShadow({ mode: "open" }).innerHTML = `<style>
    a{display:flex;align-items:center;gap:8px;min-height:44px;box-sizing:border-box;padding:0 16px 0 12px;border-radius:10px;background:#0b0f1ee6;color:#f3f5fc;border:1px solid #5a6690;font:600 15px/1 Figtree,system-ui,sans-serif;text-decoration:none;white-space:nowrap;-webkit-tap-highlight-color:transparent}
    a:hover{background:#ff8a5c;border-color:#ff8a5c;color:#1a0d07}
    a:focus-visible{outline:3px solid #ff8a5c;outline-offset:3px}
    svg{width:20px;height:20px}
    @media print{a{display:none}}
  </style><a title="Kembali ke halaman utama"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>Beranda</a>`;
  box.shadowRoot.querySelector("a").href = home;
  // Jangan sampai klik atau Enter/Spasi di tombol ini ikut terbaca sebagai kontrol game
  for (const t of ["pointerdown", "mousedown", "touchstart", "click", "keydown"]) box.addEventListener(t, (e) => e.stopPropagation());
  document.body.append(box);
})();
