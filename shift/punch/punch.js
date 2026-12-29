// iPad の打刻画面。押した記録は、まず端末に保存してから送る。送れたと返事が来るまで消さない
(() => {
  const C = window.SHIFT_CONFIG, $ = id => document.getElementById(id), K = C.storagePrefix + 'punch_', JST = 9 * 3600e3;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(K + k)) ?? d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); return JSON.stringify(read(k)) === JSON.stringify(v); } catch (e) { return false; } };
  let token = read('token', ''), board = read('board', null), skew = read('skew', 0), all = false, online = true, off = false, sending = false, timer = 0;
  const now = () => Date.now() + skew;                                  // 端末の時計がずれていても、サーバーの時計に合わせる
  const jst = t => new Date(t + JST).toISOString(), day = () => jst(now()).slice(0, 10), hm = t => { const s = jst(t); return +s.slice(11, 13) + ':' + s.slice(14, 16); };
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
  const UNITS = { nurse: '看護師', clerk: '事務', doctor: '医師' }, LABEL = { '': '', in: '出勤中', out: '退勤しました', in2: '出勤中', done: '退勤しました' };

  async function rpc(name, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000), t0 = Date.now();
    try {
      const r = await fetch(C.supabaseUrl + '/rest/v1/rpc/' + name, { method: 'POST', cache: 'no-store', signal: ctl.signal, headers: { apikey: C.supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json(); online = true;
      if (j && j.now) { skew = Math.round(Date.parse(j.now) - (t0 + Date.now()) / 2); write('skew', skew); }
      return j;
    } catch (e) { online = false; throw e; } finally { clearTimeout(t); }
  }
  // 送る：返事が来た記録だけを端末から消す
  async function flush() {
    if (sending || !token) return; sending = true;
    try {
      for (let q; (q = read('queue', [])).length;) {
        const part = q.slice(0, 50), j = await rpc('punch_add', { p_token: token, p_items: part });
        if (j.error) { off = j.error === 'device'; break; }
        off = false; const res = j.result || {}, got = part.filter(x => res[x.eid]); if (!got.length) break;
        const ng = got.filter(x => res[x.eid] !== 'ok'); if (ng.length) write('refused', [...read('refused', []), ...ng.map(x => ({ ...x, why: res[x.eid] }))].slice(-50));
        got.forEach(x => { const p = board && board.people.find(y => y.key === x.person); if (p && res[x.eid] === 'ok' && board.day === jst(Date.parse(x.at)).slice(0, 10)) p.state = step(p.state, x.kind); });
        write('board', board); write('queue', read('queue', []).filter(x => !got.some(y => y.eid === x.eid)));
      }
    } catch (e) { /* つながったら、また送る */ } finally { sending = false; }
  }
  async function refresh() {
    if (!token) return;
    await flush();
    try {
      const j = await rpc('punch_board', { p_token: token });
      if (j.error) off = true; else {
        off = false; const old = board && board.day; board = { day: j.day, people: j.people }; write('board', board);
        if (old && old !== j.day && !$('pop').firstChild && !read('queue', []).length) return location.reload(); // 日が変わったら開き直す（新しい版も入る）
      }
    } catch (e) { /* 前に読んだ名簿のまま使う */ }
    draw();
  }
  const step = (s, k) => k === 'in' ? (s === 'out' ? 'in2' : s || 'in') : s === 'in2' ? 'done' : s === 'done' ? 'done' : 'out';
  const stateOf = p => read('queue', []).filter(x => x.person === p.key && jst(Date.parse(x.at)).slice(0, 10) === day()).reduce((s, x) => step(s, x.kind), board.day === day() ? p.state : '');

  function punch(p, kind) {
    const at = now(), q = read('queue', []);
    if (!write('queue', [...q, { eid: uuid(), person: p.key, name: p.name, kind, at: new Date(at).toISOString() }])) return pop(b => { b.append(el('h1', '', '記録できませんでした'), el('p', '', 'このiPadに保存できません。管理者に伝えて、時刻を紙に書いてください。'), closeBtn()); });
    pop(b => { b.append(el('h1', '', p.name + ' さん'), el('div', 'done', hm(at)), el('p', '', (kind === 'in' ? '出勤' : '退勤') + 'を記録しました')); }, 2500);
    draw(); flush().then(draw);
  }
  function pop(fill, ms) {
    clearTimeout(timer); const bg = el('div', 'bg'), b = el('div', 'box'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); fill(b); bg.append(b);
    bg.onclick = e => { if (e.target === bg) shut(); }; $('pop').replaceChildren(bg); const f = b.querySelector('button'); if (f) f.focus({ preventScroll: true });
    timer = setTimeout(shut, ms || 20000);                              // 開いたまま離れても、次の人が使えるように閉じる
  }
  const shut = () => { clearTimeout(timer); $('pop').replaceChildren(); };
  const closeBtn = () => { const c = el('button', 'big close', '閉じる'); c.onclick = shut; return c; };
  function choose(p) {
    const s = stateOf(p), btn = (k, t) => { const b = el('button', 'big ' + k, t); b.onclick = () => { b.disabled = true; punch(p, k); }; return b; };
    pop(b => {
      b.append(el('h1', '', p.name + ' さん'));
      b.append(el('p', '', s === '' ? 'どちらかを押してください' : s === 'done' ? 'きょうの打刻は終わっています。直すときは管理者に伝えてください。' : s === 'out' ? '退勤の記録があります。休憩から戻ったときは「もう一度 出勤」を押してください。' : '出勤の記録があります。'));
      if (s === '') b.append(btn('in', '出勤'), btn('out', '退勤')); else if (s === 'out') b.append(btn('in', 'もう一度 出勤')); else if (s !== 'done') b.append(btn('out', '退勤'));
      b.append(closeBtn());
    });
  }
  function draw() {
    const m = $('msg'), q = read('queue', []), no = read('refused', []); m.replaceChildren(); $('seg').hidden = !token || !board;
    if (token) {
      if (off) m.append(el('div', 'bad', 'このiPadは登録から外れています。打刻はまだ届いていません。管理者に登録をしてもらってください。'));
      else if (!online) m.append(el('div', '', '通信がつながっていません。打刻はできます。つながったら自動で送ります。'));
      if (q.length) m.append(el('div', '', 'まだ送っていない打刻が ' + q.length + '件あります。'));
      if (no.length) { const d = el('div', 'bad', '集計に入らなかった打刻があります。管理者に伝えてください： ' + no.map(x => x.name + ' ' + jst(Date.parse(x.at)).slice(5, 10).replace('-', '/') + ' ' + hm(Date.parse(x.at)) + (x.kind === 'in' ? ' 出勤' : ' 退勤')).join('、') + '　'), c = el('button', '', '伝えたので消す'); c.onclick = () => { write('refused', []); draw(); }; d.append(c); m.append(d); }
    }
    if (!token || off) return setup(off);
    if (!board) return $('main').replaceChildren(el('p', '', online ? '読み込んでいます…' : '名簿をまだ読み込めていません。通信を確かめてください。'));
    const fresh = board.day === day(), some = fresh && board.people.some(p => p.planned), every = all || !some;
    $('tToday').setAttribute('aria-pressed', String(!every)); $('tAll').setAttribute('aria-pressed', String(every));
    const out = []; if (!some && !all) out.push(el('p', '', 'きょうのシフトが見つからないので、全員を出しています。'));
    Object.keys(UNITS).forEach(u => {
      const list = board.people.filter(p => p.unit === u && (every || p.planned || stateOf(p))); if (!list.length) return;
      const g = el('div', 'grid'); list.forEach(p => { const s = stateOf(p), b = el('button', 'p' + (s === 'in' || s === 'in2' ? ' on' : s ? ' end' : '')); b.append(el('b', '', p.name), el('span', '', LABEL[s] || 'まだ')); b.onclick = () => choose(p); g.append(b); });
      out.push(el('h2', '', UNITS[u]), g);
    });
    $('main').replaceChildren(...out);
  }
  function setup() {
    if ($('main').querySelector('form')) return;
    const f = el('form'), i = el('input'), e = el('p'), b = el('button', 'big in', '登録する');
    e.setAttribute('role', 'alert'); e.style.color = '#991B1B'; i.inputMode = 'numeric'; i.maxLength = 8; i.autocomplete = 'off'; i.setAttribute('aria-label', '8桁の番号');
    f.append(el('h2', '', 'このiPadを打刻用に登録します'), el('p', '', '管理者の画面の「設定」→「打刻するiPad」で出した、8桁の番号を入れてください。'), i, e, b);
    f.onsubmit = async ev => {
      ev.preventDefault(); b.disabled = true; e.textContent = '';
      try {
        const j = await rpc('punch_register', { p_code: i.value.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).trim() });
        if (j.token) { if (!write('token', j.token)) throw new Error('store'); token = j.token; off = false; $('main').replaceChildren(); draw(); return refresh(); }
        e.textContent = j.error === 'locked' ? '何度もまちがえたので止めました。管理者の画面で、新しい番号を作ってください。' : '番号がちがうか、10分を過ぎています。';
      } catch (x) { e.textContent = x.message === 'store' ? 'このiPadに保存できません。プライベートブラウズを切ってください。' : '通信できませんでした。もう一度押してください。'; }
      b.disabled = false;
    };
    $('main').replaceChildren(f);
  }
  function tick() { const s = jst(now()); $('clock').textContent = hm(now()); $('date').textContent = +s.slice(5, 7) + '月' + +s.slice(8, 10) + '日（' + '日月火水木金土'[new Date(now() + JST).getUTCDay()] + '）'; }
  const ck = C.clinicKeys[0]; $('band').textContent = C.clinicOfficialNames[ck]; if (C.trial) $('band').append(el('b', '', '　【練習用・本番ではありません】'));
  $('tToday').onclick = () => { all = false; draw(); }; $('tAll').onclick = () => { all = true; draw(); };
  setInterval(tick, 1000); setInterval(refresh, 60000); addEventListener('online', refresh); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  tick(); draw(); refresh();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
