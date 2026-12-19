// Vignette (versi Indonesia): tombol kembali yang aman, kartu "Pasang", dan service worker.
(() => {
  'use strict';
  // Di dalam claude.ai (artifact, dalam bingkai) claude.ai sendiri yang mengurus tombol kembali dan penyimpanan
  const FRAMED = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  if (FRAMED || window.claude) return;
  const NAME = 'Vignette';
  const $ = s => document.querySelector(s);
  const visible = e => !!(e && !e.hidden && e.offsetParent !== null && !e.closest('[hidden]'));

  // ---------- gaya kecil untuk pop up dan kartu ----------
  const css = document.createElement('style');
  css.textContent = `
#vg-exit{position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:20px;animation:vgIn .18s ease-out}
#vg-exit .bx{width:min(360px,100%);background:#1c1c1c;border:1px solid #383838;border-radius:18px;padding:22px;color:#ececec;font:14px/1.5 Inter,system-ui,sans-serif;box-shadow:0 30px 80px rgba(0,0,0,.6)}
#vg-exit h3{margin:0 0 6px;font-size:18px;font-weight:600}
#vg-exit p{margin:0 0 16px;color:#a9a9a9}
#vg-exit .r{display:flex;gap:10px}
#vg-exit button{flex:1;height:46px;border-radius:12px;font:600 15px Inter,system-ui,sans-serif;cursor:pointer;transition:transform .12s}
#vg-exit button:active{transform:scale(.97)}
#vg-exit .no{background:transparent;color:#ececec;border:1px solid #4a4a4a}
#vg-exit .yes{background:#e9e9e9;color:#0c0c0c;border:0}
#vg-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:210;background:#f0f0f0;color:#0c0c0c;font:500 13px Inter,system-ui,sans-serif;padding:9px 14px;border-radius:10px;max-width:calc(100% - 32px);text-align:center;pointer-events:none}
#vg-install{position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:150;width:min(460px,calc(100% - 24px));display:flex;gap:12px;align-items:center;background:#1c1c1c;border:1px solid #383838;border-radius:16px;padding:12px 12px 12px 14px;color:#ececec;font:13px/1.4 Inter,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.55);animation:vgIn .25s ease-out}
#vg-install img{width:44px;height:44px;border-radius:11px;flex:none}
#vg-install .t{flex:1;min-width:0}#vg-install b{display:block;font-size:14px}#vg-install span{color:#a9a9a9}
#vg-install .go{height:40px;padding:0 16px;border:0;border-radius:10px;background:#e9e9e9;color:#0c0c0c;font:600 14px Inter,system-ui,sans-serif;cursor:pointer}
#vg-install .x{width:36px;height:36px;border:0;background:transparent;color:#a9a9a9;font-size:20px;cursor:pointer}
@keyframes vgIn{from{opacity:0;transform:translateY(8px)}}
#vg-install{animation-name:vgInC}@keyframes vgInC{from{opacity:0;transform:translate(-50%,10px)}}
@media (prefers-reduced-motion:reduce){#vg-exit,#vg-install{animation:none}}
html,body{touch-action:pan-x pan-y}
`;
  document.head.appendChild(css);

  let toastT = 0;
  function showToast(t, ms) {
    let e = $('#vg-toast'); if (!e) { e = document.createElement('div'); e.id = 'vg-toast'; e.setAttribute('role', 'status'); document.body.appendChild(e); }
    e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, ms || 2600);
  }

  // ---------- pop up keluar ----------
  const editing = () => { const inv = $('#invite'); return !(inv && !inv.hidden && !inv.classList.contains('gone')); };
  function exitShown() { return !!$('#vg-exit'); }
  function hideExit() { const e = $('#vg-exit'); if (e) e.remove(); }
  function showExit() {
    if (exitShown()) return;
    const d = document.createElement('div'); d.id = 'vg-exit'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    const bx = document.createElement('div'); bx.className = 'bx';
    const h = document.createElement('h3'); h.textContent = 'Keluar dari ' + NAME + '?';
    const p = document.createElement('p'); p.textContent = editing() ? 'Hasil edit sudah tersimpan otomatis di perangkat ini. Kamu bisa lanjut kapan saja.' : 'Foto dan edit kamu tetap tersimpan di perangkat ini.';
    const r = document.createElement('div'); r.className = 'r';
    const no = document.createElement('button'); no.type = 'button'; no.className = 'no'; no.textContent = 'Batal';
    const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'yes'; yes.textContent = 'Keluar';
    no.onclick = hideExit; yes.onclick = exitApp;
    d.addEventListener('pointerdown', e => { if (e.target === d) hideExit(); });
    r.append(no, yes); bx.append(h, p, r); d.appendChild(bx); document.body.appendChild(d); no.focus();
  }

  // ada lapisan milik aplikasi yang sedang terbuka? Tutup dulu yang itu.
  function appLayer() {
    if ($('.dlg, #pal, .pal-bg, #cmpv, .cmpv, #reward')) return true;
    const m = $('#menu'); if (visible(m)) return true;
    const lib = $('#lib'); if (lib && !lib.hidden) return true;
    const ask = $('#ask'); if (visible(ask)) return true;
    const app = $('#app'); if (app && app.classList.contains('cull')) return true;
    if (app && app.dataset.tool && app.dataset.tool !== 'view') return true;
    return false;
  }
  let synth = false;
  function closeAppLayer() {
    const m = $('#menu'); if (visible(m)) { m.remove ? m.remove() : (m.hidden = true); return; }
    const ask = $('#ask');
    if (visible(ask) && !$('.dlg')) { const bc = $('#b-claude'); if (bc && bc.getAttribute('aria-expanded') === 'true') { bc.click(); return; } }
    synth = true;
    try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); } finally { synth = false; }
    const lib = $('#lib'); if (lib && !lib.hidden && !$('.dlg')) { const b = $('#b-lib'); if (b) b.click(); }
  }
  function onBack() {
    if (exitShown()) { hideExit(); return; }
    if (appLayer()) { closeAppLayer(); return; }
    showExit();
  }

  // ---------- penangkap tombol kembali (dua lapis) ----------
  const BACK_ID = Math.random().toString(36).slice(2);
  let cw = null, exiting = false, guardActive = false;
  const STANDALONE = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const USE_HISTORY = !('CloseWatcher' in window) || !STANDALONE;
  const guardN = () => history.state && history.state.guard === BACK_ID ? history.state.n : 0;
  function armWatcher() {
    if (exiting || cw || !('CloseWatcher' in window)) return;
    try { cw = new CloseWatcher(); cw.onclose = () => { cw = null; armWatcher(); onBack(); }; } catch (e) { cw = null; }
  }
  function armHistory(withAct) {
    if (exiting || !USE_HISTORY) return;
    if (!guardN()) { history.pushState({ guard: BACK_ID, n: 1 }, ''); guardActive = !!withAct; return; }
    if (withAct && !guardActive) { history.pushState({ guard: BACK_ID, n: guardN() + 1 }, ''); guardActive = true; }
  }
  function armBack(withAct) { armWatcher(); armHistory(withAct); }
  addEventListener('popstate', () => { if (exiting) return; guardActive = false; armBack(false); onBack(); });
  ['click', 'pointerup', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, () => { if (!exiting) armBack(true); }, true));
  // Escape: kalau aplikasi punya lapisan terbuka, biarkan aplikasi menutupnya sendiri
  addEventListener('keydown', e => {
    if (synth || e.key !== 'Escape') return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (exitShown()) { e.preventDefault(); e.stopImmediatePropagation(); hideExit(); return; }
    if (appLayer()) return;
    e.preventDefault(); e.stopImmediatePropagation(); showExit();
  }, true);
  armBack(false);

  function exitApp() {
    hideExit(); exiting = true;
    if (cw) { cw.destroy(); cw = null; }
    const n = guardN();
    try { window.close(); } catch (e) {}
    setTimeout(() => { if (!document.hidden && n) history.go(-(n + 1)); }, 150);
    setTimeout(() => {
      if (document.hidden) return;
      if (guardN()) history.go(-guardN());
      showToast('Tekan tombol kembali sekali lagi untuk keluar', 3500);
      setTimeout(() => { exiting = false; armBack(false); }, 4000);
    }, 700);
  }

  // ---------- kartu "Pasang di layar utama" ----------
  let deferred = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferred = e;
    try { if (localStorage.getItem('vg.installSeen')) return; } catch (x) {}
    setTimeout(showInstall, 2500);
  });
  function showInstall() {
    if (!deferred || STANDALONE || $('#vg-install')) return;
    try { localStorage.setItem('vg.installSeen', '1'); } catch (x) {}
    const c = document.createElement('div'); c.id = 'vg-install'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', 'Pasang ' + NAME);
    const im = document.createElement('img'); im.src = 'icon-192.png'; im.alt = '';
    const t = document.createElement('div'); t.className = 't';
    const b = document.createElement('b'); b.textContent = 'Pasang ' + NAME + ' di layar utama';
    const s = document.createElement('span'); s.textContent = 'Buka seperti aplikasi biasa, layar penuh, tetap jalan tanpa internet.';
    t.append(b, s);
    const go = document.createElement('button'); go.type = 'button'; go.className = 'go'; go.textContent = 'Pasang';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.setAttribute('aria-label', 'Tutup'); x.textContent = '×';
    go.onclick = async () => { c.remove(); try { deferred.prompt(); await deferred.userChoice; } catch (e) {} deferred = null; };
    x.onclick = () => c.remove();
    c.append(im, t, go, x); document.body.appendChild(c);
  }
  addEventListener('appinstalled', () => { const c = $('#vg-install'); if (c) c.remove(); showToast(NAME + ' sudah terpasang'); });

  // ---------- service worker: network-first, update otomatis di Beranda ----------
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let reloading = false, waitingReload = false;
    const tryReload = () => { if (reloading) return; if (!editing() && !appLayer()) { reloading = true; location.reload(); } else waitingReload = true; };
    addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
        setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
      }).catch(() => {});
    });
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) tryReload(); hadController = true; });
    setInterval(() => { if (waitingReload) { waitingReload = false; tryReload(); } }, 5000);
  }
})();
