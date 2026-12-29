let MARBLES = [];
let marbleRAF = null,
  marbleLast = 0;
let tiltGX = 0;
let tiltTarget = 0;
const PHYS_DEFAULT = {
  buoy: 900,
  balloonScale: 1.18,
  ballScale: 1.0,
  ballGravity: 1500,
  visc: 50,
  tiltSens: 5,
  tiltRev: 0
};
let PHYS = Object.assign({}, PHYS_DEFAULT);
function balloonDrag() {
  return 1 - PHYS.visc / 100 * 0.20;
}
function ballDrag() {
  return 1 - PHYS.visc / 100 * 0.016;
}
function marbleRadius(W, H, n) {
  if (n < 1) n = 1;
  const a = W * H / n;
  return Math.max(28, Math.min(56, Math.sqrt(a / Math.PI) * 0.62));
}
function marbleStatus(s) {
  const working = isWorkingRec(s.rec);
  const done = s.rec && (s.rec.out2 || s.rec.out && !s.rec.in2);
  const cl = closureFor(s, today);
  const closed = cl && !(s.rec && s.rec.in);
  return {
    working: !!working,
    done: !!done,
    closed: !!closed
  };
}
function updateMarble(m) {
  const st = marbleStatus(m.s);
  m.working = st.working;
  m.done = st.done;
  m.closed = st.closed;
  const inflating = m.el.classList.contains('inflate');
  m.el.className = 'marble' + (m.working ? ' working' : m.done ? ' done' : m.closed ? ' closed' : ' idle') + (inflating ? ' inflate' : '');
  const ic = AVATAR_PREF[m.s.id] && AVATAR_PREF[m.s.id].icon;
  const img = staffImg(m.s);
  const emo = ic && ic !== 'initial' && !img ? `<span class="em">${ic}</span>` : '';
  m.el.innerHTML = `<div class="nm"${img ? ' style="text-shadow:-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000,0 -1px 0 #000,0 1px 0 #000,-1px 0 0 #000,1px 0 0 #000,0 2px 4px rgba(0,0,0,.55)"' : ''}>${emo}${m.s.name}</div>`;
  m.el.style.background = img ? `radial-gradient(circle at 32% 26%, rgba(255,255,255,.55), rgba(255,255,255,0) 46%), url('${img}') center/cover, ${staffColor(m.s)}` : `radial-gradient(circle at 32% 26%, rgba(255,255,255,.75), rgba(255,255,255,0) 46%), ${staffColor(m.s)}`;
  m.r = (m.baseR || 40) * (m.working ? PHYS.balloonScale : PHYS.ballScale);
  sizeMarble(m);
}
function sizeMarble(m) {
  const d = Math.round(m.r * 2);
  m.el.style.width = d + 'px';
  m.el.style.height = d + 'px';
  m.el.style.fontSize = Math.max(11, Math.min(18, Math.round(m.r * 0.42))) + 'px';
}
function createMarble(s, pool) {
  const el = document.createElement('div');
  el.className = 'marble';
  pool.appendChild(el);
  const W = pool.clientWidth || 600,
    H = pool.clientHeight || 500;
  const m = {
    s,
    el,
    x: 40 + Math.random() * (W - 80),
    y: H - 60 - Math.random() * 60,
    vx: (Math.random() - .5) * 200,
    vy: 0,
    r: 40,
    baseR: 40,
    dragging: false,
    phase: Math.random() * 6.28
  };
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    m.dragging = true;
    el.classList.add('grab');
    try {
      el.setPointerCapture(e.pointerId);
    } catch (_) {}
    m._mv = 0;
    m._t0 = performance.now();
    m._lx = e.clientX;
    m._ly = e.clientY;
  });
  el.addEventListener('pointermove', e => {
    if (!m.dragging) return;
    const rc = pool.getBoundingClientRect();
    m.x = e.clientX - rc.left;
    m.y = e.clientY - rc.top;
    m._mv += Math.abs(e.clientX - m._lx) + Math.abs(e.clientY - m._ly);
    m.vx = Math.max(-2200, Math.min(2200, (e.clientX - m._lx) * 30));
    m.vy = Math.max(-2200, Math.min(2200, (e.clientY - m._ly) * 30));
    m._lx = e.clientX;
    m._ly = e.clientY;
  });
  const endDrag = e => {
    if (!m.dragging) return;
    m.dragging = false;
    el.classList.remove('grab');
    if (m._mv < 8 && performance.now() - m._t0 < 500) openPunch(m.s);
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  return m;
}
function fitPoolHeight(pool) {
  pool = pool || $('#marblePool');
  if (!pool) return;
  const top = pool.getBoundingClientRect().top;
  const vh = window.innerHeight;
  const h = Math.max(320, Math.round(vh - top - 16));
  pool.style.height = h + 'px';
}
function renderIpad() {
  refreshTodayPunchRecords();
  if (adminDevice()) {
    applyAdminDeviceLayout();
    return;
  }
  const pool = $('#marblePool');
  if (!pool) return;
  fitPoolHeight(pool);
  const list = punchList();
  let msg = pool.querySelector('.pool-empty');
  if (!list.length) {
    MARBLES.forEach(m => m.el.remove());
    MARBLES = [];
    if (!msg) {
      msg = document.createElement('div');
      msg.className = 'pool-empty muted';
      msg.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px';
      pool.appendChild(msg);
    }
    msg.textContent = '表示するスタッフがいません。管理者 › スタッフ設定で表示する人を選んでください。';
    return;
  }
  if (msg) msg.remove();
  const ids = new Set(list.map(s => s.id));
  MARBLES = MARBLES.filter(m => {
    if (!ids.has(m.s.id)) {
      m.el.remove();
      return false;
    }
    return true;
  });
  list.forEach(s => {
    let m = MARBLES.find(m => m.s.id === s.id);
    if (!m) {
      m = createMarble(s, pool);
      MARBLES.push(m);
    } else m.s = s;
  });
  const W = pool.clientWidth || 600,
    H = pool.clientHeight || 500,
    r = marbleRadius(W, H, list.length);
  MARBLES.forEach(m => {
    m.baseR = r;
    updateMarble(m);
    m.x = Math.max(m.r, Math.min(W - m.r, m.x));
    m.y = Math.max(m.r, Math.min(H - m.r, m.y));
  });
  if (!marbleRAF) {
    marbleLast = performance.now();
    marbleRAF = requestAnimationFrame(marbleLoop);
  }
  const sb = $('#shakeBtn');
  if (sb) sb.onclick = () => {
    MARBLES.forEach(m => {
      m.vx += (Math.random() - .5) * 1600;
      m.vy -= Math.random() * 800;
    });
  };
  const rl = $('#rollL'),
    rr = $('#rollR');
  const dn = v => e => {
      e.preventDefault();
      tiltTarget = v;
    },
    up = () => {
      tiltTarget = 0;
    };
  if (rl) {
    rl.onpointerdown = dn(-0.85);
    rl.onpointerup = up;
    rl.onpointerleave = up;
    rl.onpointercancel = up;
  }
  if (rr) {
    rr.onpointerdown = dn(0.85);
    rr.onpointerup = up;
    rr.onpointerleave = up;
    rr.onpointercancel = up;
  }
}
function stepMarbles(dt) {
  const pool = $('#marblePool');
  if (!pool) return;
  const W = pool.clientWidth,
    H = pool.clientHeight,
    G = 1500;
  const t = performance.now() / 1000;
  tiltGX += (tiltTarget - tiltGX) * Math.min(1, dt * 7);
  MARBLES.forEach(m => {
    if (m.dragging) return;
    if (m.working) {
      m.vy += -PHYS.buoy * dt;
      m.vy *= balloonDrag();
      const breeze = Math.sin(t * 0.7 + m.phase) * 22 + Math.sin(t * 1.7 + m.phase * 1.7) * 8;
      m.vx += breeze * dt - tiltGX * G * 0.30 * dt;
      m.vx *= 0.93;
    } else {
      m.vy += PHYS.ballGravity * dt;
      m.vx += tiltGX * PHYS.ballGravity * dt;
      m.vx *= ballDrag();
      m.vy *= ballDrag();
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (m.x < m.r) {
      m.x = m.r;
      m.vx = -m.vx * 0.45;
    }
    if (m.x > W - m.r) {
      m.x = W - m.r;
      m.vx = -m.vx * 0.45;
    }
    if (m.y < m.r) {
      m.y = m.r;
      m.vy = -m.vy * (m.working ? 0.25 : 0.45);
    }
    if (m.y > H - m.r) {
      m.y = H - m.r;
      m.vy = -m.vy * 0.45;
      m.vx *= 0.92;
    }
  });
  for (let i = 0; i < MARBLES.length; i++) for (let j = i + 1; j < MARBLES.length; j++) {
    const a = MARBLES[i],
      b = MARBLES[j];
    let dx = b.x - a.x,
      dy = b.y - a.y;
    let d = Math.hypot(dx, dy);
    const min = a.r + b.r;
    if (d > 0 && d < min) {
      const ov = min - d,
        nx = dx / d,
        ny = dy / d,
        push = ov / 2;
      if (!a.dragging) {
        a.x -= nx * push;
        a.y -= ny * push;
      }
      if (!b.dragging) {
        b.x += nx * push;
        b.y += ny * push;
      }
      const rvx = b.vx - a.vx,
        rvy = b.vy - a.vy,
        vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const imp = -1.4 * vn / 2;
        a.vx -= imp * nx;
        a.vy -= imp * ny;
        b.vx += imp * nx;
        b.vy += imp * ny;
      }
      if (a.working !== b.working) {
        const bl = a.working ? a : b,
          ba = a.working ? b : a,
          extra = ov * 0.7;
        if (!bl.dragging) {
          bl.y -= extra;
          bl.vy -= 120;
        }
        if (!ba.dragging) {
          ba.y += extra;
        }
      }
    }
  }
}
function drawMarbles() {
  MARBLES.forEach(m => {
    m.el.style.left = m.x - m.r + 'px';
    m.el.style.top = m.y - m.r + 'px';
  });
}
function marbleLoop(ts) {
  const v = $('#view-ipad');
  if (!v || !v.classList.contains('active')) {
    marbleRAF = null;
    return;
  }
  window.__rafLast = performance.now();
  const dt = Math.min(0.032, (ts - marbleLast) / 1000 || 0.016);
  marbleLast = ts;
  stepMarbles(dt);
  drawMarbles();
  marbleRAF = requestAnimationFrame(marbleLoop);
}
function popMarble(id, kind) {
  const m = MARBLES.find(x => x.s.id === id);
  if (!m) return;
  m.el.classList.remove('pop', 'inflate');
  void m.el.offsetWidth;
  if (kind === 'in') {
    m.el.classList.add('inflate');
    setTimeout(() => m.el.classList.remove('inflate'), 1100);
    m.vy = -80;
    m.vx += (Math.random() - .5) * 40;
  } else {
    m.el.classList.add('pop');
    m.vy = 200;
  }
}
let tiltEnabled = false,
  tiltPending = false;
let TILT_REST = function () {
  try {
    const v = parseFloat(localStorage.getItem('iguchi_shift_punch_tilt'));
    const th = (isFinite(v) ? v : 0) * Math.PI / 180;
    return {
      ux: Math.sin(th),
      uy: -Math.cos(th)
    };
  } catch (e) {
    return {
      ux: 0,
      uy: -1
    };
  }
}();
let TILT_REST_SAVED = null,
  TILT_REST_SAVEAT = 0;
function tiltRestDeg() {
  return Math.atan2(TILT_REST.ux, -TILT_REST.uy) * 180 / Math.PI;
}
function tiltSetRestFromDeg(th) {
  const r = th * Math.PI / 180;
  TILT_REST.ux = Math.sin(r);
  TILT_REST.uy = -Math.cos(r);
  TILT_REST_SAVED = th;
}
function tiltHandler(ev) {
  const b = ev.beta,
    g = ev.gamma;
  if (g == null && b == null) return;
  let ang = 0;
  try {
    ang = screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : typeof window.orientation === 'number' ? window.orientation : 0;
  } catch (e) {}
  const rad = ang * Math.PI / 180,
    bR = (b || 0) * Math.PI / 180,
    gR = (g || 0) * Math.PI / 180;
  const gxd = Math.sin(gR) * Math.cos(bR),
    gyd = -Math.sin(bR);
  const sx = gxd * Math.cos(rad) - gyd * Math.sin(rad);
  const sy = gxd * Math.sin(rad) + gyd * Math.cos(rad);
  window.__tiltRaw = {
    b: +(b || 0).toFixed(1),
    g: +(g || 0).toFixed(1),
    ang,
    sx: +sx.toFixed(3),
    sy: +sy.toFixed(3)
  };
  const th0 = tiltRestDeg() * Math.PI / 180;
  let gx = sx * Math.cos(th0) + sy * Math.sin(th0);
  if (PHYS.tiltRev) gx = -gx;
  let deg = Math.asin(Math.max(-1, Math.min(1, gx))) * 180 / Math.PI;
  const _now = performance.now();
  window.__tiltLastEvt = _now;
  const _mag = Math.hypot(sx, sy);
  if (_mag > 0.35) {
    const phi = Math.atan2(sx, -sy) * 180 / Math.PI;
    const W = tiltHandler._w || (tiltHandler._w = {
      t0: _now,
      p0: phi,
      lo: 0,
      hi: 0,
      still: _now,
      done: false
    });
    const dd = (phi - W.p0 + 540) % 360 - 180;
    if (dd < W.lo) W.lo = dd;
    if (dd > W.hi) W.hi = dd;
    if (W.hi - W.lo > 2) {
      W.still = _now;
      W.done = false;
      W.t0 = _now;
      W.p0 = phi;
      W.lo = 0;
      W.hi = 0;
    } else if (_now - W.t0 > 3000) {
      W.t0 = _now;
      W.p0 = phi;
      W.lo = 0;
      W.hi = 0;
    }
    if (!W.done && _now - W.still >= 120000) {
      W.done = true;
      const _r = phi * Math.PI / 180;
      TILT_REST.ux = Math.sin(_r);
      TILT_REST.uy = -Math.cos(_r);
      if (TILT_REST_SAVED == null || Math.abs((phi - TILT_REST_SAVED + 540) % 360 - 180) > 0.5) {
        TILT_REST_SAVEAT = _now;
        TILT_REST_SAVED = phi;
        try {
          localStorage.setItem('iguchi_shift_punch_tilt', String(phi.toFixed(2)));
        } catch (e) {}
      }
    }
  } else if (tiltHandler._w) {
    tiltHandler._w.still = _now;
    tiltHandler._w.done = false;
  }
  let effDeg = deg;
  window.__tiltRaw.bias = +tiltRestDeg().toFixed(1);
  if (Math.abs(effDeg) < 2) effDeg = 0;
  const fullDeg = Math.max(8, 65 - PHYS.tiltSens * 6);
  tiltTarget = Math.max(-1, Math.min(1, effDeg / fullDeg));
  window.__tiltRaw.out = +tiltTarget.toFixed(2);
}
function enableTilt(silent) {
  if (tiltEnabled || tiltPending) return;
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    tiltPending = true;
    DeviceOrientationEvent.requestPermission().then(p => {
      tiltPending = false;
      if (p === 'granted') {
        window.addEventListener('deviceorientation', tiltHandler);
        tiltEnabled = true;
        if (!silent) toast('傾きセンサー オン：iPadを左右に傾けてみてください');
      } else if (!silent) {
        toast('傾きセンサーが許可されませんでした。ページを再読み込みして「許可」を選んでください');
      }
    }).catch(() => {
      tiltPending = false;
    });
  } else if (typeof DeviceOrientationEvent !== 'undefined') {
    window.addEventListener('deviceorientation', tiltHandler);
    tiltEnabled = true;
    if (!silent) toast('傾きセンサー オン：iPadを左右に傾けてみてください');
  } else if (!silent) {
    toast('この端末は傾きセンサーに対応していません');
  }
}
let WAKE_LOCK = null;
async function acquireWakeLock() {
  try {
    if (!('wakeLock' in navigator)) return;
    const v = $('#view-ipad');
    if (!v || !v.classList.contains('active')) return;
    if (document.visibilityState !== 'visible') return;
    if (WAKE_LOCK) return;
    WAKE_LOCK = await navigator.wakeLock.request('screen');
    WAKE_LOCK.addEventListener('release', () => {
      WAKE_LOCK = null;
    });
  } catch (e) {
    WAKE_LOCK = null;
  }
}
setInterval(acquireWakeLock, 60 * 1000);
setTimeout(acquireWakeLock, 3000);
function rearmTilt() {
  try {
    if (tiltEnabled) {
      window.removeEventListener('deviceorientation', tiltHandler);
      window.addEventListener('deviceorientation', tiltHandler);
    }
  } catch (e) {}
}
window.addEventListener('pageshow', () => {
  rearmTilt();
  acquireWakeLock();
});
window.addEventListener('focus', rearmTilt);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    rearmTilt();
    acquireWakeLock();
  }
});
(function setupAutoTilt() {
  if (typeof DeviceOrientationEvent === 'undefined') return;
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    const tryEnable = () => {
      if (tiltEnabled) {
        try {
          if (window.__tiltLastEvt && performance.now() - window.__tiltLastEvt > 5000) {
            window.removeEventListener('deviceorientation', tiltHandler);
            window.addEventListener('deviceorientation', tiltHandler);
          }
        } catch (_e) {}
        return;
      }
      enableTilt(true);
    };
    window.addEventListener('touchend', tryEnable);
    window.addEventListener('click', tryEnable);
  } else {
    enableTilt(true);
  }
})();
window.addEventListener('keydown', e => {
  const v = $('#view-ipad');
  if (!v || !v.classList.contains('active')) return;
  if (e.key === 'ArrowLeft' || e.key === 'a') {
    tiltTarget = -0.85;
    e.preventDefault();
  } else if (e.key === 'ArrowRight' || e.key === 'd') {
    tiltTarget = 0.85;
    e.preventDefault();
  }
});
window.addEventListener('keyup', e => {
  if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) tiltTarget = 0;
});
function reflowIpad() {
  const v = $('#view-ipad');
  if (v && v.classList.contains('active')) renderIpad();
}
window.addEventListener('resize', reflowIpad);
window.addEventListener('orientationchange', () => setTimeout(reflowIpad, 250));
