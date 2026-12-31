const C = window.SHIFT_CONFIG,
  $ = q => document.querySelector(q),
  K = C.storagePrefix + 'punch_',
  JST = 9 * 3600e3;
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(K + k)) ?? d;
  } catch (e) {
    return d;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(K + k, JSON.stringify(v));
    return JSON.stringify(read(k)) === JSON.stringify(v);
  } catch (e) {
    return false;
  }
};
let token = read('token', ''),
  board = read('board', null),
  skew = read('skew', 0),
  online = true,
  off = false,
  sending = false,
  today = '';
if (board && board.people.some(p => !p.rec)) board = null;
const now = () => Date.now() + skew;
const jst = t => new Date(t + JST).toISOString(),
  day = () => jst(now()).slice(0, 10),
  hmOf = t => jst(t).slice(11, 16);
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
function toMin(t) {
  if (!t) return null;
  const [a, b] = t.split(':').map(Number);
  return a * 60 + b;
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
async function rpc(name, body) {
  const ctl = new AbortController(),
    t = setTimeout(() => ctl.abort(), 8000),
    t0 = Date.now();
  try {
    const r = await fetch(C.supabaseUrl + '/rest/v1/rpc/' + name, {
      method: 'POST',
      cache: 'no-store',
      signal: ctl.signal,
      headers: {
        apikey: C.supabaseAnonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    online = true;
    if (j && j.now) {
      skew = Math.round(Date.parse(j.now) - (t0 + Date.now()) / 2);
      write('skew', skew);
    }
    return j;
  } catch (e) {
    online = false;
    throw e;
  } finally {
    clearTimeout(t);
  }
}
const isReason = x => x.kind.endsWith('_reason');
async function flush() {
  if (sending || !token) return;
  sending = true;
  try {
    for (let q; (q = read('queue', [])).length;) {
      const part = q.slice(0, 50),
        j = await rpc('punch_add', {
          p_token: token,
          p_items: part
        });
      if (j.error) {
        off = j.error === 'device';
        break;
      }
      off = false;
      const res = j.result || {},
        got = part.filter(x => res[x.eid]);
      if (!got.length) break;
      const ng = got.filter(x => res[x.eid] !== 'ok'),
        old = read('refused', []);
      if (ng.length && !write('refused', [...old.filter(x => !ng.some(y => y.eid === x.eid)), ...ng.map(x => ({
        ...x,
        why: res[x.eid]
      }))].slice(-50))) break;
      got.forEach(x => {
        const p = board && board.people.find(y => y.key === x.person),
          t = Date.parse(x.at);
        if (p && !isReason(x) && res[x.eid] === 'ok' && board.day === jst(t).slice(0, 10)) p.rec = addPunch(p.rec, x.kind, hmOf(t));
      });
      write('board', board);
      write('queue', read('queue', []).filter(x => !got.some(y => y.eid === x.eid)));
    }
  } catch (e) {} finally {
    sending = false;
  }
}
async function refresh() {
  if (!token) return draw();
  await flush();
  try {
    const j = await rpc('punch_board', {
      p_token: token
    });
    if (j.error) off = true;else {
      off = false;
      const old = board && board.day;
      board = {
        day: j.day,
        people: j.people
      };
      write('board', board);
      if (old && old !== j.day && !$('#modalBg').classList.contains('show') && !read('queue', []).length) return location.reload();
    }
  } catch (e) {}
  draw();
}
function enqueue(x) {
  return write('queue', [...read('queue', []), {
    eid: uuid(),
    ...x
  }]);
}
function addPunch(r, kind, h) {
  r = {
    ...r
  };
  if (kind === 'in') {
    if (!r.in && (!r.out || h < r.out)) r.in = h;else if (r.out && !r.in2 && h >= r.out) r.in2 = h;
  } else if (kind === 'out') {
    if (r.in2 && !r.out2 && h >= r.in2) r.out2 = h;else if (!r.out && (!r.in || h >= r.in)) r.out = h;
  }
  return r;
}
const personOf = id => board && board.people.find(p => p.key === id);
function recOf(s) {
  const p = personOf(s.id),
    d = day();
  return read('queue', []).filter(x => x.person === s.id && jst(Date.parse(x.at)).slice(0, 10) === d).reduce((r, x) => addPunch(r, x.kind, hmOf(Date.parse(x.at))), p && board.day === d ? p.rec || {} : {});
}
const PALETTE = ['#2563eb', '#16a34a', '#dc2626', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#475569', '#ca8a04', '#15803d'];
function hashId(x) {
  x = String(x);
  let h = 0;
  for (let i = 0; i < x.length; i++) h = h * 31 + x.charCodeAt(i) >>> 0;
  return h;
}
const AVATAR_PREF = {};
let STAFF = [];
function staffColor(s) {
  return AVATAR_PREF[s.id] && AVATAR_PREF[s.id].color || PALETTE[hashId(s.id) % PALETTE.length];
}
const staffImg = () => '',
  closureFor = () => null,
  adminDevice = () => false,
  applyAdminDeviceLayout = () => {};
function isWorkingRec(r) {
  return !!(r && (r.in && !r.out || r.in2 && !r.out2));
}
function avatarHTML(s) {
  const a = AVATAR_PREF[s.id] || {},
    ic = !a.icon || a.icon === 'initial' ? ccEsc(s.name.replace(/\s/g, '').slice(0, 1)) : a.icon;
  return `<div class="avatar${a.shape === 'sq' ? ' sq' : ''}" style="background:${staffColor(s)}">${ic}</div>`;
}
function refreshTodayPunchRecords() {
  today = day();
  STAFF = (board ? board.people : []).map(p => {
    AVATAR_PREF[p.key] = {
      color: /^#[0-9A-Fa-f]{6}$/.test(p.color || '') ? p.color : '',
      icon: ccEsc(p.icon),
      shape: p.shape
    };
    const s = {
      id: p.key,
      name: p.name
    };
    s.rec = recOf(s);
    return s;
  });
}
const punchList = () => STAFF.map(s => ({
  ...s,
  name: s.name
}));
function nowHM() {
  return hmOf(now());
}
function openPunch(s) {
  s = {
    ...s,
    rec: recOf(s)
  };
  const r = s.rec,
    working = !!(r.in && !r.out),
    working2 = !!(r.in2 && !r.out2),
    done1 = !!r.out,
    done2 = !!r.out2,
    canRe = done1 && !r.in2;
  const box = $('#modalBox');
  box.style.maxWidth = '';
  const statusMsg = working ? `出勤 ${r.in} / 勤務中` : working2 ? `再出勤 ${r.in2} / 勤務中（2回目）` : done2 ? '本日は2回目も退勤済みです' : done1 ? '本日は退勤済みです（中抜けで戻ったら「再出勤」）' : 'まだ出勤していません';
  box.innerHTML = `
    <button class="modalX" id="btnX" title="閉じる（打刻はされません）">✕</button>
    ${avatarHTML(s)}
    <h3>${ccEsc(s.name)}</h3>
    <div class="muted">${statusMsg}</div>
    <button class="bigbtn in" id="btnIn" ${r.in ? 'disabled' : ''}>🟢 出勤</button>
    ${canRe ? `<button class="bigbtn in" id="btnRe" style="background:#0e7490">🔁 再出勤（中抜けから戻り）</button>` : ''}
    <button class="bigbtn out" id="btnOut" ${working || working2 ? '' : 'disabled'}>🟠 退勤</button>
    <button class="linkbtn" id="btnClose">閉じる</button>`;
  $('#modalBg').classList.add('show');
  $('#btnClose').onclick = closeModal;
  $('#btnX').onclick = closeModal;
  $('#btnIn').onclick = () => punch(s, 'in', '出勤', true);
  const re = $('#btnRe');
  if (re) re.onclick = () => punch(s, 'in', '再出勤', false);
  $('#btnOut').onclick = () => punch(s, 'out', working2 ? '退勤（2回目）' : '退勤', true);
}
function punch(s, kind, word, ask) {
  const at = now(),
    h = hmOf(at);
  if (!enqueue({
    person: s.id,
    name: s.name,
    kind,
    at: new Date(at).toISOString()
  })) {
    $('#modalBox').innerHTML = '<h3>記録できませんでした</h3><div class="muted">このiPadに保存できません。管理者に伝えて、時刻を紙に書いてください。</div><button class="linkbtn" id="btnClose">閉じる</button>';
    $('#btnClose').onclick = closeModal;
    return;
  }
  flush().then(draw);
  toast(`${s.name} さん ${word}を記録しました（${h}）`);
  const fx = () => {
    draw();
    popMarble(s.id, kind);
    const y = (personOf(s.id) || {}).years;
    if (kind === 'in' && word === '出勤' && y > 0) celebrateAnniversary(s, y);
  };
  const d = ask ? punchDeviation(s, kind, h) : null;
  if (d != null && (Math.abs(d) > 30 || kind === 'in' && earlyOpLateMin(s, h) > 0)) showPunchReason(s, kind, d, at, fx);else {
    closeModal();
    fx();
  }
}
const planOf = s => board && board.day === day() && (personOf(s.id) || {}).plan || null;
function punchDeviation(s, kind, h) {
  const p = planOf(s),
    b = p && (kind === 'in' ? p.s : p.e);
  return b == null ? null : toMin(h) - b;
}
function earlyOpLateMin(s, h) {
  const p = planOf(s);
  if (!p || p.w == null) return 0;
  const late = toMin(h) - p.w;
  return late > 5 ? late : 0;
}
const CLINIC_CHANGE_LABEL = '出勤時間がクリニックの都合で変更されたため';
const TRAIN_PENDING_LABEL = '電車が遅れたため（遅延証明書をあとで送ります）';
const PUNCH_REASONS_IN = ['臨時でシフト予定外の勤務があるため', '診療以外の業務があるため'];
const PUNCH_REASONS_OUT = ['診療が延長したから', '会議など診療以外の業務があったため', '臨時でシフト予定外の勤務があるため'];
const BREAK_REASON_LABEL = '休憩';
const CC_CHOICES = ['手術の開始時刻が変更になったため', '外来の診療時間が変更になったため', '上司・院長から出勤時刻の変更を頼まれたため'];
function ccEsc(t) {
  return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}
function ccBoxHTML(pfx, cur, big, choices, ph) {
  const list = choices || CC_CHOICES;
  cur = String(cur || '');
  if (cur === '遅刻として数えません') cur = '';
  let sel = '',
    memo = cur;
  list.forEach(c => {
    if (cur === c || cur.indexOf(c + '：') === 0) {
      sel = c;
      memo = cur.slice(c.length + 1);
    }
  });
  const fs = big ? '17px' : '14px',
    pad = big ? '12px 10px' : '8px 6px';
  return `<div style="font-size:${big ? '15px' : '13px'};font-weight:700;margin:2px 0 6px">あてはまる理由を選んでください</div>` + list.map((c, i) => `<label style="display:flex;align-items:center;gap:10px;font-size:${fs};padding:${pad};border:1px solid #B2BCAC;border-radius:10px;margin-bottom:6px;background:#fff;cursor:pointer"><input type="radio" name="${pfx}Ch" value="${i}" ${sel === c ? 'checked' : ''} style="width:22px;height:22px;flex:none"> ${ccEsc(c)}</label>`).join('') + `<div style="font-size:${big ? '15px' : '13px'};font-weight:700;margin:10px 0 4px">ほかの理由・くわしい内容（選んだ理由に足すこともできます）</div>` + `<textarea id="${pfx}Text" rows="${big ? 3 : 2}" maxlength="200" placeholder="${ccEsc(ph || '例：午前の手術が早く終わり、看護師長から12時半に来るよう電話があった')}" style="width:100%;box-sizing:border-box;font-size:${big ? '16px' : '14px'};padding:${big ? '10px' : '8px'};border:1px solid #cbd5e1;border-radius:10px;font-family:inherit">${ccEsc(memo)}</textarea>`;
}
function ccValue(pfx, choices) {
  const r = document.querySelector(`input[name="${pfx}Ch"]:checked`);
  const c = r ? (choices || CC_CHOICES)[+r.value] : '';
  const t = (($('#' + pfx + 'Text') || {}).value || '').trim();
  return c && t ? c + '：' + t : c || t;
}
function showPunchReason(s, kind, diff, at, done) {
  const box = $('#modalBox');
  box.style.maxWidth = '440px';
  const _r0 = recOf(s);
  const firstOut = kind === 'out' && !_r0.in2;
  const earlyLate = kind === 'in' ? earlyOpLateMin(s, _r0.in || hmOf(now())) : 0;
  const smallOnly = earlyLate > 0 && Math.abs(diff) <= 30;
  const list = kind === 'in' ? PUNCH_REASONS_IN : PUNCH_REASONS_OUT;
  const dir = diff > 0 ? '遅い' : '早い',
    mins = Math.abs(diff);
  const key = kind === 'in' ? 'inReason' : 'outReason';
  box.innerHTML = `
    <h3 style="margin-bottom:2px">${kind === 'in' ? '🟢 出勤' : '🟠 退勤'}の理由を教えてください</h3>
    <div class="muted" style="margin-bottom:10px">${ccEsc(s.name)} さん：${smallOnly ? `勤務開始より <b style="color:#b45309">${earlyLate}分遅い</b> 出勤です（打刻は記録済み）` : `シフト予定より <b style="color:#b45309">${mins}分${dir}</b> ${kind === 'in' ? '出勤' : '退勤'}です（打刻は記録済み）`}</div>
    ${firstOut ? `<button class="bigbtn" id="prBreak" style="background:#6D7972;font-size:18px;padding:14px;margin-top:8px">☕ 休憩（このあと再出勤します）</button>` : ''}
    ${earlyLate > 0 ? `<button class="bigbtn" id="prClinicChange" style="background:#6D7972;font-size:17px;padding:14px;margin-top:8px">🏥 ${CLINIC_CHANGE_LABEL}<br><span style="font-size:13px;font-weight:400">（シフトの予定と違う時刻の出勤になりました・遅刻として数えません）</span></button>
    <div id="prCcBox" style="display:none;margin-top:10px;text-align:left;background:#F7F4F0;border:1px solid #B2BCAC;border-radius:12px;padding:12px">${ccBoxHTML('prCc', '', true)}
      <button class="bigbtn" id="prCcSave" style="background:#6D7972;font-size:17px;padding:13px;margin-top:10px">この理由で記録する（遅刻として数えません）</button></div>` : ''}
    ${kind === 'in' && (diff > 0 || earlyLate > 0) ? `<button class="bigbtn" id="prTrain" style="background:#6D7972;font-size:17px;padding:14px;margin-top:8px">🚃 電車が遅れたため<br><span style="font-size:13px;font-weight:400">（遅延証明書を事務に出してください。事務が確認すると遅刻に数えません）</span></button>` : ''}
    ${list.map((t, i) => `<button class="bigbtn" data-pr="${i}" style="background:#6D7972;font-size:16px;padding:14px;margin-top:8px">${t}</button>`).join('')}
    <button class="bigbtn" id="prOther" style="background:#6D7972;font-size:16px;padding:14px;margin-top:8px">その他（理由を入力）</button>
    ${smallOnly ? `<button class="bigbtn" id="prNone" style="background:#D3D7CF;color:#3f4840;font-size:16px;padding:12px;margin-top:8px">理由はありません（閉じる）</button>` : ''}
    <div id="prOtherBox" style="display:none;margin-top:10px;text-align:left">
      <textarea id="prText" rows="3" style="width:100%;box-sizing:border-box;font-size:16px;padding:10px;border:1px solid #cbd5e1;border-radius:10px" placeholder="理由を入力してください（キーボードのマイク🎤で音声入力もできます）"></textarea>
      <button class="bigbtn" id="prSave" style="background:#6D7972;font-size:16px;padding:12px;margin-top:8px">この理由で記録する</button>
    </div>`;
  $('#modalBg').classList.add('show');
  const eid = uuid();
  const save = (label, text) => {
    if (!enqueue({
      eid,
      person: s.id,
      name: s.name,
      kind: key === 'inReason' ? 'in_reason' : 'out_reason',
      at: new Date(at).toISOString(),
      label,
      text: text || '',
      diff
    })) {
      let e = $('#prErr');
      if (!e) {
        e = document.createElement('div');
        e.id = 'prErr';
        e.setAttribute('role', 'alert');
        e.style.cssText = 'color:#991B1B;font-weight:700;margin:8px 0';
        box.querySelector('.muted').after(e);
        const x = document.createElement('button');
        x.className = 'linkbtn';
        x.id = 'prGiveUp';
        x.textContent = '理由を残さずに閉じる';
        x.onclick = () => {
          clearTimeout(showPunchReason._t);
          window.__prPending = null;
          closeModal();
          if (done) done();
        };
        box.append(x);
      }
      e.textContent = '理由をこのiPadに保存できませんでした。書いた内容は残っています。もう一度押すか、管理者に伝えて紙に書いてください。（打刻は記録済み）';
      return;
    }
    clearTimeout(showPunchReason._t);
    window.__prPending = null;
    flush().then(() => {
      draw();
      if (read('queue', []).some(x => x.eid === eid)) toast('理由は、このiPadに保存してあります。つながったら送ります');
    });
    closeModal();
    toast('理由を記録しました：' + label + (text ? '（' + text.slice(0, 20) + (text.length > 20 ? '…' : '') + '）' : ''));
    if (done) setTimeout(() => {
      try {
        done();
      } catch (e) {}
    }, 200);
  };
  window.__prPending = save;
  box.querySelectorAll('button[data-pr]').forEach(b => {
    b.onclick = () => save(list[+b.dataset.pr], '');
  });
  const _pb = $('#prBreak');
  if (_pb) _pb.onclick = () => save(BREAK_REASON_LABEL, '');
  const _pc = $('#prClinicChange');
  if (_pc) _pc.onclick = () => {
    const b = $('#prCcBox');
    const open = b.style.display === 'none';
    b.style.display = open ? '' : 'none';
    const ob = $('#prOtherBox');
    if (ob) ob.style.display = 'none';
    if (open) setTimeout(() => {
      try {
        b.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth'
        });
      } catch (e) {}
    }, 50);
  };
  const _ptr = $('#prTrain');
  if (_ptr) _ptr.onclick = () => {
    save(TRAIN_PENDING_LABEL, '遅延証明書待ち');
  };
  const _pcs = $('#prCcSave');
  if (_pcs) _pcs.onclick = () => {
    const v = ccValue('prCc');
    if (!v) {
      toast('理由を選ぶか、書いてください');
      return;
    }
    save(CLINIC_CHANGE_LABEL, v);
  };
  const _pn = $('#prNone');
  if (_pn) _pn.onclick = () => {
    clearTimeout(showPunchReason._t);
    window.__prPending = null;
    closeModal();
    if (done) setTimeout(() => {
      try {
        done();
      } catch (e) {}
    }, 200);
  };
  $('#prOther').onclick = () => {
    $('#prOtherBox').style.display = '';
    const cb = $('#prCcBox');
    if (cb) cb.style.display = 'none';
    $('#prText').focus();
  };
  $('#prSave').onclick = () => {
    const t = ($('#prText').value || '').trim();
    if (!t) {
      toast('理由を入力してください');
      return;
    }
    save('その他', t);
  };
  clearTimeout(showPunchReason._t);
  showPunchReason._t = setTimeout(() => {
    if (window.__prPending) window.__prPending('未回答（時間切れ）', '');
  }, 90000);
}
function celebrateAnniversary(s, years) {
  if (!document.getElementById('fwStyle')) {
    const st = document.createElement('style');
    st.id = 'fwStyle';
    st.textContent = `.fwWrap{position:fixed;inset:0;pointer-events:none;z-index:6000;overflow:hidden}
      .fwP{position:absolute;width:9px;height:9px;border-radius:50%;animation:fwFly 1.5s ease-out forwards}
      @keyframes fwFly{0%{transform:translate(0,0) scale(1);opacity:1}70%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(.25);opacity:0}}
      .fwMsg{position:absolute;left:50%;top:36%;transform:translate(-50%,-50%);font-size:min(6vw,40px);font-weight:900;color:#fff;
        text-shadow:0 0 18px rgba(255,200,60,.95),0 2px 14px rgba(0,0,0,.55);animation:fwMsg 6.5s ease forwards;text-align:center;white-space:nowrap}
      @keyframes fwMsg{0%{transform:translate(-50%,-50%) scale(.3);opacity:0}12%{transform:translate(-50%,-50%) scale(1.15);opacity:1}
        20%{transform:translate(-50%,-50%) scale(1)}85%{opacity:1}100%{transform:translate(-50%,-50%) scale(1.05);opacity:0}}`;
    document.head.appendChild(st);
  }
  const wrap = document.createElement('div');
  wrap.className = 'fwWrap';
  wrap.innerHTML = `<div class="fwMsg">${ccEsc(s.name)} さん、今日で入社 ${years} 周年！<br>いつも本当にありがとうございます 🎉</div>`;
  document.body.appendChild(wrap);
  const HUES = [45, 20, 330, 200, 140, 275];
  const burst = (x, y) => {
    const hue = HUES[Math.floor(Math.random() * HUES.length)];
    for (let i = 0; i < 26; i++) {
      const p = document.createElement('div');
      p.className = 'fwP';
      const a = Math.PI * 2 * i / 26 + Math.random() * 0.3,
        r = 70 + Math.random() * 130;
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      p.style.background = `hsl(${hue + Math.random() * 30},100%,${60 + Math.random() * 25}%)`;
      p.style.boxShadow = `0 0 10px hsl(${hue},100%,70%)`;
      p.style.setProperty('--dx', Math.cos(a) * r + 'px');
      p.style.setProperty('--dy', Math.sin(a) * r + 40 + 'px');
      wrap.appendChild(p);
      setTimeout(() => {
        try {
          p.remove();
        } catch (e) {}
      }, 1600);
    }
  };
  let n = 0;
  const iv = setInterval(() => {
    n++;
    burst(window.innerWidth * (0.12 + Math.random() * 0.76), window.innerHeight * (0.10 + Math.random() * 0.5));
    if (n >= 10) {
      clearInterval(iv);
    }
  }, 420);
  burst(window.innerWidth * 0.5, window.innerHeight * 0.30);
  setTimeout(() => {
    try {
      wrap.remove();
    } catch (e) {}
  }, 7000);
}
function closeModal() {
  $('#modalBg').classList.remove('show');
}
$('#modalBg').onclick = e => {
  if (e.target.id === 'modalBg') {
    if (window.__prPending) {
      toast('理由を選んでください（打刻は記録済みです）');
      return;
    }
    closeModal();
  }
};
function draw() {
  const q = read('queue', []),
    no = read('refused', []),
    m = $('#msg'),
    add = (t, bad) => {
      const d = document.createElement('div');
      d.textContent = t;
      if (bad) d.className = 'bad';
      m.append(d);
      return d;
    };
  m.replaceChildren();
  const ok = !!token && !off;
  $('#setup').hidden = ok;
  $('#punchCard').hidden = !ok;
  if (token) {
    if (off) add('このiPadは登録から外れています。打刻はまだ届いていません。管理者に登録をしてもらってください。', true);else if (online && q.length > 0 && !sending) add('まだ送っていない記録が ' + q.length + '件あります。このiPadに保存してあり、自動で送り直します');else if (!online) add('⚠ 通信がつながっていません。打刻はできます。つながったら自動で送ります' + (q.length ? '（まだ送っていない記録 ' + q.length + '件）' : ''));
    if (no.length) {
      const c = document.createElement('button');
      c.textContent = '伝えたので消す';
      c.onclick = () => {
        write('refused', []);
        draw();
      };
      add('集計に入らなかった打刻か理由があります。管理者に伝えてください： ' + no.map(x => x.name + ' ' + jst(Date.parse(x.at)).slice(5, 10).replace('-', '/') + ' ' + hmOf(Date.parse(x.at)) + (x.kind.startsWith('in') ? ' 出勤' : ' 退勤') + (isReason(x) ? 'の理由（' + x.label + '）' : '')).join('、'), true).append(c);
    }
  }
  if (!ok) return;
  if (!window.__prPending) renderIpad();
  const e = $('.pool-empty');
  if (e) e.textContent = board ? '表示するスタッフがいません。' : online ? '読み込んでいます…' : '名簿をまだ読み込めていません。通信を確かめてください。';
}
$('#setup').onsubmit = async ev => {
  ev.preventDefault();
  const b = $('#codeBtn'),
    e = $('#codeErr');
  b.disabled = true;
  e.textContent = '';
  try {
    const j = await rpc('punch_register', {
      p_code: $('#code').value.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).trim()
    });
    if (j.token) {
      if (!write('token', j.token)) throw new Error('store');
      token = j.token;
      off = false;
      await refresh();
    } else e.textContent = j.error === 'locked' ? '何度もまちがえたので止めました。管理者の画面で、新しい番号を作ってください。' : '番号がちがうか、10分を過ぎています。';
  } catch (x) {
    e.textContent = x.message === 'store' ? 'このiPadに保存できません。プライベートブラウズを切ってください。' : '通信できませんでした。もう一度押してください。';
  }
  b.disabled = false;
};
function tickClock() {
  $('#clock').textContent = new Date(now()).toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  if (today && today !== day()) draw();
  const t = performance.now();
  if (tiltEnabled && window.__tiltLastEvt && t - window.__tiltLastEvt > 5000 && !(t - tickClock.at < 5000)) {
    tickClock.at = t;
    rearmTilt();
  }
  if (marbleRAF && window.__rafLast && t - window.__rafLast > 2000 && document.visibilityState === 'visible') {
    cancelAnimationFrame(marbleRAF);
    marbleLast = t;
    marbleRAF = requestAnimationFrame(marbleLoop);
  }
}
const ck = C.clinicKeys[0];
$('#org').textContent = C.orgName;
$('#clinic').textContent = C.clinicFullLabels[ck];
$('#trial').hidden = !C.trial;
setInterval(tickClock, 1000);
setInterval(refresh, 60000);
addEventListener('online', refresh);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
tickClock();
draw();
refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
