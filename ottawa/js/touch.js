// Street Test - touch.js: phone and tablet controls (R65). Plain script, loaded last.
// On a touch screen (TOUCH, see core.js) or with ?touch, it adds on-screen buttons and rearranges the HUD:
//  - bottom left: ◀ ▶ steer (on foot / in the house: turn)
//  - bottom right: GAS and BRAKE (on foot: walk forward / back). Hold them, several fingers at once are fine.
//  - a row of action buttons: get out / get in / house door, camera, big map, call the car, go inside, sound
//  - drag a finger on the picture to look around when on foot; inside the house also up and down (R71)
//  - inside the home: 🚪 Go outside from any room, a clean screen with the room name on top, a welcome hint
//  - big map: tap a street to go there, drag to move, pinch to zoom
// The buttons press the same keys as a keyboard (arrow keys, E, C, M, Q, I, V), so the game itself is unchanged.
'use strict';
(function () {
  let on = false;
  const press = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
  const tap = code => { press(code, true); setTimeout(() => press(code, false), 60); };

  const css = document.createElement('style');
  css.textContent = `
  body.touch, body.touch * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
  html:has(body.touch), body.touch { touch-action: none; overscroll-behavior: none; }
  body.touch #help, body.touch #homeBtn, body.touch #soundBtn { display: none !important; }
  /* speed: small, top left */
  body.touch #stats { left: calc(10px + env(safe-area-inset-left)); top: calc(10px + env(safe-area-inset-top)); bottom: auto; transform: none;
    padding: 5px 12px 6px; min-width: 0; border-radius: 12px; }
  body.touch #stats .big { font-size: 22px; } body.touch #stats .row { font-size: 10px; }
  body.touch #mapbox { right: calc(10px + env(safe-area-inset-right)); top: calc(10px + env(safe-area-inset-top)); padding: 4px; }
  body.touch #minimap { width: 118px; height: 118px; }
  body.touch #street { top: calc(10px + env(safe-area-inset-top)); font-size: 15px; padding: 4px 14px; max-width: calc(100vw - 300px); overflow: hidden; text-overflow: ellipsis; }
  body.touch #area { top: calc(44px + env(safe-area-inset-top)); font-size: 11px; }
  body.touch #dest { top: calc(142px + env(safe-area-inset-top)); right: calc(10px + env(safe-area-inset-right)); }
  body.touch #credit { right: auto; left: 50%; transform: translateX(-50%); bottom: calc(2px + env(safe-area-inset-bottom)); font-size: 8px;
    padding: 1px 6px; max-width: 44vw; text-align: center; line-height: 1.3; opacity: .7; }
  body.touch #crash { font-size: 44px; }
  /* tall screens (phone held upright): street sign below the minimap, actions above the pedals */
  @media (max-aspect-ratio: 1/1) {
    body.touch #street { top: calc(140px + env(safe-area-inset-top)); max-width: calc(100vw - 30px); }
    body.touch #area { top: calc(174px + env(safe-area-inset-top)); }
    body.touch #dest { top: calc(200px + env(safe-area-inset-top)); }
    body.touch #tActions { bottom: calc(168px + env(safe-area-inset-bottom)); }
    body.touch #credit { bottom: calc(136px + env(safe-area-inset-bottom)); max-width: calc(100vw - 30px); }
  }
  .tBtn { position: fixed; z-index: 6; display: flex; align-items: center; justify-content: center; flex-direction: column;
    color: #f2f4f7; background: rgba(15,20,28,.55); border: 2px solid rgba(255,255,255,.35); border-radius: 18px;
    font: 800 13px system-ui, "Segoe UI", sans-serif; letter-spacing: .5px; touch-action: none; }
  .tBtn.held { background: rgba(255,201,77,.55); border-color: #ffc94d; color: #1a1200; }
  .tBtn .ar { font-size: 30px; line-height: 1; }
  #tLeft, #tRight { width: 76px; height: 76px; bottom: calc(18px + env(safe-area-inset-bottom)); }
  #tLeft { left: calc(14px + env(safe-area-inset-left)); } #tRight { left: calc(100px + env(safe-area-inset-left)); }
  #tGas { width: 78px; height: 112px; right: calc(14px + env(safe-area-inset-right)); bottom: calc(18px + env(safe-area-inset-bottom)); }
  #tBrake { width: 78px; height: 76px; right: calc(102px + env(safe-area-inset-right)); bottom: calc(18px + env(safe-area-inset-bottom)); }
  #tGas { background: rgba(30,110,50,.55); } #tBrake { background: rgba(140,30,25,.55); }
  #tActions { position: fixed; z-index: 6; left: 50%; transform: translateX(-50%); bottom: calc(26px + env(safe-area-inset-bottom));
    display: flex; gap: 8px; }
  #tActions button { width: 52px; height: 52px; border-radius: 14px; color: #f2f4f7; background: rgba(15,20,28,.62);
    border: 1px solid rgba(255,255,255,.3); font: 600 9px system-ui, "Segoe UI", sans-serif; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 2px; padding: 0; touch-action: manipulation; }
  #tActions button b { font-size: 20px; line-height: 1; font-weight: 400; }
  #tActions button:active { background: rgba(255,201,77,.55); }
  /* inside the home (R71): no map, speed or street sign; the room name sits at the top */
  body.touch.inHome #mapbox, body.touch.inHome #stats, body.touch.inHome #street, body.touch.inHome #area, body.touch.inHome #dest { display: none !important; }
  #tHint { position: fixed; z-index: 7; left: 50%; top: 42%; transform: translate(-50%, -50%); color: #fff; background: rgba(15,20,28,.72);
    border-radius: 14px; padding: 12px 18px; font: 600 15px system-ui, "Segoe UI", sans-serif; text-align: center; pointer-events: none;
    opacity: 0; transition: opacity .5s; } #tHint.show { opacity: 1; }
  #tActions button.go { width: auto; padding: 0 12px; background: rgba(30,110,50,.75); border-color: rgba(255,255,255,.55); }
  /* narrow landscape phones: smaller action buttons so they fit between the pedals */
  @media (min-aspect-ratio: 1/1) and (max-width: 720px) { #tActions { gap: 5px; } #tActions button { width: 44px; height: 46px; } #tActions button b { font-size: 17px; } }
  `;
  document.head.appendChild(css);

  function holdButton(id, html, codes) {
    const b = document.createElement('div'); b.id = id; b.className = 'tBtn'; b.innerHTML = html;
    const fingers = new Set();
    const set = down => { b.classList.toggle('held', down); for (const c of codes) press(c, down); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (!fingers.size) set(true); fingers.add(e.pointerId); try { b.setPointerCapture(e.pointerId); } catch (er) { } });
    const up = e => { if (!fingers.delete(e.pointerId)) return; if (!fingers.size) set(false); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
    document.body.appendChild(b); return b;
  }
  function action(icon, label, fn) {
    const b = document.createElement('button'); b.innerHTML = '<b>' + icon + '</b><span>' + label + '</span>';
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); fn(); });
    return b;
  }

  let acts, bDoor, bCam, bMap, bCall, bHome, bSound, hint, wasInside = false;
  function enable() {
    if (on || !document.body) return; on = true;
    document.body.classList.add('touch');
    holdButton('tLeft', '<span class="ar">◀</span>', ['ArrowLeft']);
    holdButton('tRight', '<span class="ar">▶</span>', ['ArrowRight']);
    holdButton('tGas', '<span class="ar">▲</span>GAS', ['ArrowUp']);
    holdButton('tBrake', '<span class="ar">▼</span>BRAKE', ['ArrowDown']);
    acts = document.createElement('div'); acts.id = 'tActions';
    bDoor = action('🚶', 'Get out', () => {   // inside the home: leave from any room (R71); otherwise E (get out / in / front door)
      if (window.Interior && Interior.active && Interior.leaveNow) Interior.leaveNow(); else tap('KeyE');
    });
    bCam = action('🎥', 'Camera', () => tap('KeyC'));
    bMap = action('🗺️', 'Map', () => { if (typeof bigMap !== 'undefined') bigMap.toggle(); });
    bCall = action('📍', 'Call car', () => tap('KeyQ'));
    bHome = action('🏠', 'Inside', () => tap('KeyI'));
    bSound = action('🔇', 'Sound', () => { tap('KeyV'); setTimeout(paint, 80); });
    acts.append(bDoor, bCam, bMap, bCall, bHome, bSound); document.body.appendChild(acts);
    hint = document.createElement('div'); hint.id = 'tHint'; document.body.appendChild(hint);
    if (window.Interior) Interior.touch = true;   // INTERIOR hook: no keyboard/mouse hints on phones
    setInterval(paint, 300); paint();
    // big map hint in finger words (keep game.js's hover line, it holds a reference to it)
    const hov = document.getElementById('bigMapHover');
    if (hov) {
      const bar = hov.parentNode; while (bar.firstChild !== hov) bar.removeChild(bar.firstChild);
      const y = t => '<b style="color:#ffc94d">' + t + '</b>', s = document.createElement('span');
      s.innerHTML = y('Tap') + ' a street to go there · ' + y('Drag') + ' to move · ' + y('Pinch') + ' to zoom · ' + y('✕') + ' to close';
      bar.insertBefore(s, hov);
    }
  }
  const show = (b, v) => { b.style.display = v ? '' : 'none'; };
  let hintT = 0;
  function say(text, ms) { hint.innerHTML = text; hint.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => hint.classList.remove('show'), ms); }
  function paint() {
    const IN = window.Interior, inside = !!(IN && IN.active), car = state.mode === 'car', atDoor = !!(IN && IN.nearDoor && IN.nearDoor());
    const lbl = inside ? ['🚪', 'Go outside'] : car ? ['🚶', 'Get out'] : atDoor ? ['🏠', 'Go in'] : ['🚗', 'Get in'];
    bDoor.innerHTML = '<b>' + lbl[0] + '</b><span>' + lbl[1] + '</span>';
    bDoor.classList.toggle('go', inside || atDoor);
    bCam.innerHTML = inside ? '<b>👁️</b><span>View</span>' : '<b>🎥</b><span>Camera</span>';
    show(bMap, !inside); show(bCall, !car && !inside);
    show(bHome, !inside && IN && IN.ready);
    const s = window.__sound && __sound().on;
    bSound.firstChild.textContent = s ? '🔊' : '🔇';
    document.getElementById('tGas').lastChild.textContent = car && !inside ? 'GAS' : 'WALK';
    document.getElementById('tBrake').lastChild.textContent = car && !inside ? 'BRAKE' : 'BACK';
    // inside the home: a clean screen, room name at the top, and a short welcome hint
    document.body.classList.toggle('inHome', inside);
    const hud = IN && IN.hudEl && IN.hudEl();
    if (hud) Object.assign(hud.style, inside ? { top: 'calc(12px + env(safe-area-inset-top))', bottom: 'auto', fontSize: '16px' } : { top: '', bottom: '28px', fontSize: '' });
    if (inside && !wasInside) say('Welcome home 🏠<br><small>Drag the picture to look around · ◀ ▶ turn · WALK to move<br>🚪 Go outside works from any room</small>', 4500);
    wasInside = inside;
  }

  // drag on the picture to look around (on foot and inside the house); stop the page from scrolling or zooming
  let look = null;
  const view = document.getElementById('view');
  view.addEventListener('touchstart', e => {
    e.preventDefault();
    if (e.touches.length === 1) look = { id: e.touches[0].identifier, x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: false });
  view.addEventListener('touchmove', e => {
    e.preventDefault();
    if (!look || state.mode === 'car' && !(window.Interior && Interior.active)) return;
    for (const t of e.changedTouches) if (t.identifier === look.id) {
      const dx = t.clientX - look.x, dy = t.clientY - look.y; look.x = t.clientX; look.y = t.clientY;
      if (window.Interior && Interior.active && Interior.look) Interior.look(-dx * 0.006, -dy * 0.005);   // inside: up/down too (R71)
      else state.walk.heading -= dx * 0.006;
    }
  }, { passive: false });
  view.addEventListener('touchend', () => { look = null; });

  // big map with fingers: one finger = the mouse (tap = go, drag = move); two fingers = pinch zoom (as the wheel)
  let pinch = null, mdown = false;
  const mouse = (type, t, target) => (target || t.target).dispatchEvent(new MouseEvent(type, { clientX: t.clientX, clientY: t.clientY, bubbles: true }));
  addEventListener('touchstart', e => {
    if (typeof bigMap === 'undefined' || !bigMap.open || e.target.tagName !== 'CANVAS' || e.target === view) return;
    e.preventDefault();
    if (e.touches.length === 1) { mouse('mousedown', e.touches[0]); mdown = true; pinch = null; }
    else if (e.touches.length === 2) {
      if (mdown) { dispatchEvent(new MouseEvent('mouseup', {})); mdown = false; }   // not on the map, so no "go there"
      const [a, b] = e.touches; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), cv: e.target };
    }
  }, { passive: false });
  addEventListener('touchmove', e => {
    if (typeof bigMap === 'undefined' || !bigMap.open) return;
    if (pinch && e.touches.length === 2) {
      e.preventDefault();
      const [a, b] = e.touches, d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const mid = { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 };
      const wheel = dy => pinch.cv.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: mid.clientX, clientY: mid.clientY, bubbles: true, cancelable: true }));
      while (d > pinch.d * 1.25) { wheel(-1); pinch.d *= 1.25; }
      while (d < pinch.d * 0.8) { wheel(1); pinch.d *= 0.8; }
    } else if (mdown && e.touches.length === 1) { e.preventDefault(); mouse('mousemove', e.touches[0]); }
  }, { passive: false });
  addEventListener('touchend', e => {
    if (!mdown || e.touches.length) { if (!e.touches.length) pinch = null; return; }
    mdown = false; const t = e.changedTouches[0];
    const target = document.elementFromPoint(t.clientX, t.clientY) || window;
    mouse('mouseup', t, target);
  });

  // turn on now on a phone/tablet; on a computer with a touch screen, the first touch turns it on
  if (TOUCH) enable(); else addEventListener('touchstart', enable, { once: true, passive: true });
  window.__touch = () => ({ on, buttons: document.querySelectorAll('.tBtn, #tActions button').length });   // for testing
})();
