(function (root) {
  const TOL = 5;
  const NIGHT_FROM = 16 * 60;
  const MARGIN_OUT = 15,
    MARGIN_SURG = 30;
  const leadOf = x => x.lead != null ? x.lead : x.surg ? MARGIN_SURG : MARGIN_OUT;
  const MARKS = {
    absent: '欠勤で確定（半日有休の残り半日が欠勤のときも）',
    train: '電車の遅延（遅刻に数えない）',
    gap: '予定と出勤の時刻がずれた（遅刻に数えない）',
    noearly: '早退に数えない',
    bereave: '忌引き',
    noabs: '欠勤に数えない（手術なし・交代など）'
  };
  const CLINIC_CHANGE = '出勤時間がクリニックの都合で変更されたため';
  const EXCUSES = [CLINIC_CHANGE, '予定シフトと実際の出勤時刻がずれたため', '手術の開始が早まり、急に早く来るよう頼まれたため'];
  const lateOk = rec => !!rec && (rec.mark === 'train' || rec.mark === 'gap' || EXCUSES.some(x => String((rec.inReason || {}).label || '').includes(x)));
  const reasonText = rec => [['inReason', '出勤'], ['outReason', '退勤']].map(([k, w]) => {
    const r = rec && rec[k];
    return r && r.label ? w + 'の理由：' + r.label + (r.text ? '（' + r.text + '）' : '') : '';
  }).filter(Boolean);
  const HEADER = ['スタッフコード', '姓 名', '所属グループ名', '実働日数', '欠勤回数', '遅刻回数', '早退回数', '実労働時間', '休憩時間', '遅刻時間', '早退時間', '実シフト外労働時間', '実残業時間', '実深夜時間', '有休日数', '有休時間', '（内訳）夜勤務'];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const toMin = t => {
    const m = /^(\d{1,2}):([0-5]\d)(?!\d)/.exec(t || ''),
      v = m ? +m[1] * 60 + +m[2] : null;
    return v != null && v <= 1440 ? v : null;
  };
  const hm = m => m == null ? '' : Math.floor(m / 60) + ':' + pad(m % 60);
  const dur = m => m > 0 ? hm(m) : '';
  const rowId = (date, unit, id) => 'day_' + date + '_' + unit + '_' + id;
  const autoBreak = g => g > 480 ? 60 : g > 360 ? 45 : 0;
  function period(today, offset) {
    const [y, m, d] = today.split('-').map(Number),
      k = m - 1 - (d <= 10 ? 1 : 0) + (offset || 0);
    return {
      from: ymd(new Date(y, k, 11)),
      to: ymd(new Date(y, k + 1, 10))
    };
  }
  function eachDay(from, to) {
    const out = [],
      [y, m, d] = from.split('-').map(Number);
    for (let i = 0;; i++) {
      const s = ymd(new Date(y, m - 1, d + i));
      if (s > to) return out;
      out.push(s);
    }
  }
  function order(rec) {
    const W = {
        in: '出勤',
        out: '退勤',
        in2: '中抜けのあとの出勤',
        out2: '中抜けのあとの退勤'
      },
      v = {};
    for (const k of Object.keys(W)) {
      const t = String((rec || {})[k] || '');
      if (!t) continue;
      const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
      if (!m || +m[1] > 23) return W[k] + 'の時刻「' + t + '」が正しくありません';
      v[k] = +m[1] * 60 + +m[2];
    }
    if (v.in != null && v.out != null && v.out <= v.in) return '退勤が、出勤より前か同じ時刻です';
    if (v.in2 != null && v.out != null && v.in2 < v.out) return '中抜けのあとの出勤が、1回目の退勤より前です';
    if (v.in2 != null && v.out2 != null && v.out2 <= v.in2) return '中抜けのあとの退勤が、出勤より前か同じ時刻です';
    return '';
  }
  function ownLeave(text, auto) {
    const t = String(text || '').trim();
    if (!t) return null;
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(t),
      v = m ? +m[1] * 60 + +m[2] : null;
    if (v == null) return {
      bad: '有休の時間「' + t + '」が正しくありません。8:00 のように入れてください'
    };
    if (v === 0) return {
      bad: '有休の時間が0分です。自動で計算するなら空に、有休でなければ有休を取り消してください'
    };
    if (v > 1440) return {
      bad: '有休の時間「' + t + '」が、1日（24時間）をこえています'
    };
    const top = auto != null ? auto : 480;
    return v > top ? {
      min: v,
      over: '有休の時間 ' + hm(v) + ' が、' + (auto != null ? 'その日の予定から計算した ' + hm(auto) : '8:00') + ' より長いです'
    } : {
      min: v
    };
  }
  function calcDay(rec, isDoctor, startMin, byRule) {
    if (!rec) return null;
    const raw = toMin(rec.in),
      o1 = toMin(rec.out);
    if (raw == null || o1 == null || order(rec)) return null;
    let i1 = raw,
      odd = false;
    if (startMin != null && startMin !== raw) {
      if (startMin < o1) i1 = startMin;else odd = true;
    }
    const a = toMin(rec.in2),
      b = toMin(rec.out2),
      two = a != null && b != null;
    let segs = two ? [[i1, o1], [a, b]] : [[i1, o1]],
      brk = isDoctor || !two ? 0 : a - o1,
      bad = '';
    const told = !isDoctor && !!rec.rest,
      rule = byRule && !isDoctor && !rec.in2 && !rec.out2;
    if (told && rec.rest !== 'none') {
      const z = restSpan(rec.rest),
        at = z ? segs.findIndex(g => g[0] <= z[0] && z[1] <= g[1]) : -1;
      if (at < 0) bad = z ? '確かめた休憩 ' + rec.rest + ' が、働いた時間の中にありません' : '確かめた休憩の時刻が正しくありません';else {
        brk += z[1] - z[0];
        segs.splice(at, 1, [segs[at][0], z[0]], [z[1], segs[at][1]]);
      }
    }
    const cut = rule && !told ? autoBreak(o1 - i1) : 0;
    brk += cut;
    const net = segs.reduce((t, g) => t + g[1] - g[0], 0) - cut;
    if (!bad && net <= 0) bad = NO_WORK;
    const need = rule ? 0 : isDoctor ? 0 : net > 480 ? 60 : net > 360 ? 45 : 0;
    return {
      net,
      brk,
      segs,
      need,
      bad,
      cut,
      firstIn: i1,
      lastOut: two ? b : o1,
      odd
    };
  }
  const NO_WORK = '休憩を引くと、働いた時間がなくなります。働いた日なら休憩の時刻を直し、働いていない日なら打刻を消して、この日の扱いか有休を選んでください';
  const restText = t => t === 'none' ? '取れなかった' : t;
  function restSpan(t) {
    const m = /^(\d{1,2}:\d\d)-(\d{1,2}:\d\d)$/.exec(t || ''),
      z = m && [toMin(m[1]), toMin(m[2])];
    return z && z[0] != null && z[1] != null && z[1] > z[0] && z[1] <= 1440 ? z : null;
  }
  function leaveSpan(slots, own, doctor) {
    if (!slots.length && !own) return null;
    const m = x => doctor ? 0 : leadOf(x),
      s = own ? own[0] : Math.min(...slots.map(x => x.s - m(x))),
      e = own ? own[1] : Math.max(...slots.map(x => x.e + m(x)));
    return e > s ? [s, e] : null;
  }
  const spanMin = (z, doctor) => z ? z[1] - z[0] - (doctor ? 0 : autoBreak(z[1] - z[0])) : null;
  const leaveTime = (slots, own, doctor) => spanMin(leaveSpan(slots, own, doctor), doctor);
  function leaveJoin(parts) {
    const p = parts.filter(x => x.span);
    if (!p.length) return {
      min: null
    };
    if (new Set(p.map(x => x.span.join() + !!x.doctor)).size === 1) return {
      min: spanMin(p[0].span, p[0].doctor)
    };
    const u = [];
    p.map(x => [...x.span]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(z => {
      const l = u[u.length - 1];
      if (l && z[0] <= l[1]) l[1] = Math.max(l[1], z[1]);else u.push(z);
    });
    const g = u.reduce((t, z) => t + z[1] - z[0], 0),
      min = g - (p.every(x => x.doctor) ? 0 : autoBreak(g));
    return {
      min,
      mix: p.map(x => ({
        nurse: '看護師',
        clerk: '事務員',
        doctor: '医師'
      }[x.unit] || x.unit) + ' ' + hm(spanMin(x.span, x.doctor))).sort().join('、') + '。重なりを除いて合わせると ' + hm(min)
    };
  }
  const nightMin = (w, unit, emp, from = NIGHT_FROM, segs = w.segs) => from != null && (unit === 'nurse' || unit === 'clerk') && emp === 'parttime' ? Math.min(w.net, segs.reduce((t, s) => t + Math.max(0, s[1] - Math.max(s[0], from)), 0)) : 0;
  function planStart(p, unit) {
    if (!p) return null;
    if (p.own && p.start != null) return p.start;
    const bySlot = p.slotStart == null ? null : p.slotStart - (unit === 'doctor' ? 0 : leadOf(p));
    if (bySlot == null) return p.start;
    return p.start != null && p.start > bySlot ? p.start : bySlot;
  }
  function payStart(rec, p, unit, others) {
    const at = toMin(rec && rec.in);
    if (at == null) return null;
    let s = planStart(p, unit);
    if (p && p.amStart != null && at < 720) s = p.amStart;
    if (s == null) {
      s = others.filter(v => v >= at).sort((a, b) => a - b)[0];
      if (s == null) return at;
    }
    return at <= s ? s : at;
  }
  const bothSig = (rec, lv, autoMin, p, unit) => ['in', 'out', 'in2', 'out2'].map(k => rec && rec[k] || '－').join(' ') + '、有休 ' + (lv || 'paid') + ' ' + (rec && rec.leave || hm(autoMin) || '時間なし') + (rec && rec.rest ? '、休憩 ' + restText(rec.rest) : '') + '、予定 ' + (p ? hm(planStart(p, unit)) + '〜' + hm(p.end) : 'なし');
  function sumPerson(person, {
    from,
    to,
    today,
    recs = {},
    plan = {},
    leave = {},
    leaveMin = {},
    leaveBase = {},
    leaveMix = {},
    leaveAsk = {},
    taken = null,
    inactive = () => null,
    startsOn = () => [],
    skipOn = () => null,
    conflict = {},
    nightFrom = () => NIGHT_FROM
  }) {
    const doc = person.unit === 'doctor';
    const r = {
      person,
      days: 0,
      net: 0,
      brk: 0,
      ot: 0,
      night: 0,
      late: 0,
      lateMin: 0,
      early: 0,
      earlyMin: 0,
      absent: 0,
      used: 0,
      usedMin: 0,
      remain: taken ? (person.granted || 0) - Object.values(taken).reduce((t, v) => t + v, 0) : null,
      list: [],
      fix: [],
      outDays: 0,
      allDays: 0
    };
    for (const d of eachDay(from, to)) {
      r.allDays++;
      const sk = skipOn(d);
      if (sk === 'sheet') {
        r.outDays++;
        continue;
      }
      const rec = recs[d],
        p = plan[d],
        lv = leave[d],
        mark = rec && rec.mark,
        any = !!(rec && (rec.in || rec.out || rec.in2 || rec.out2));
      if (taken) r.used += taken[d] || 0;else if (lv === 'paid') r.used += 1;else if (lv === 'paid_am' || lv === 'paid_pm') r.used += 0.5;
      const off = !!(taken && taken[d]) || /^paid/.test(lv || ''),
        hand = off ? ownLeave(rec && rec.leave, leaveMix[d] ? null : leaveMin[d]) : null,
        offMin = !off ? 0 : hand ? hand.min : leaveMin[d];
      if (off) r.usedMin += offMin || 0;
      const full = !!(rec && rec.in && rec.out);
      let others = [];
      if (full && !p) {
        others = startsOn(d, person.unit);
        if (!others.length) others = startsOn(d, null);
      }
      const w = full ? calcDay(rec, doc, payStart(rec, p, person.unit, others), person.unit === 'clerk' && person.emp === 'fulltime' && !person.empNo) : null;
      const row = {
        d,
        rec,
        plan: p,
        planStart: planStart(p, person.unit),
        leave: lv,
        w,
        status: '',
        late: 0,
        early: 0,
        off,
        offMin,
        lv: off ? lv || 'paid' : '',
        autoMin: leaveMin[d],
        offBase: off && offMin != null && !!leaveBase[d] && !hand
      };
      if (w) {
        r.days++;
        r.net += w.net;
        r.brk += w.brk;
        r.ot += Math.max(0, w.net - 480);
        row.night = nightMin(w, person.unit, person.emp, nightFrom(d));
        r.night += row.night;
        if (p && !person.noJudge) {
          const late = row.planStart == null ? 0 : w.firstIn - row.planStart;
          if (late > TOL && !lateOk(rec)) {
            row.late = late;
            r.late++;
            r.lateMin += late;
          }
          const early = p.end == null ? 0 : p.end - w.lastOut;
          if (person.emp === 'fulltime' && early > TOL && mark !== 'noearly') {
            row.early = early;
            r.early++;
            r.earlyMin += early;
          }
        }
      }
      const half = !!(rec && (rec.in2 && !rec.out2 || !rec.in2 && rec.out2));
      const wrong = any ? order(rec) : '';
      if (wrong) row.status = '時刻を確認';else if (d < today && any && (!full || half)) row.status = '打刻もれ';else if (mark === 'bereave') row.status = '忌引き';else if (w && w.odd || full && !w) row.status = '時刻を確認';else if (!any && lv) {
        row.status = {
          paid: '有給',
          off: '休み'
        }[lv] || '半日有給';
        if (/^paid_/.test(lv) && p && !p.noSurg && d < today && sk !== 'punch') {
          if (mark === 'absent') {
            row.status = '半日有給、残りは欠勤';
            r.absent++;
          } else if (mark !== 'noabs') row.half = lv;
        }
      } else if (!any && inactive(d)) row.status = inactive(d);else if (!any && p && d < today) {
        if (sk === 'punch') row.status = '打刻不要';else if (mark === 'noabs') row.status = '欠勤なし';else if (p.noSurg) row.status = '手術なし';else if (p.surgUnknown && mark !== 'absent') {
          row.status = '手術の記録なし';
          row.noCal = true;
        } else {
          row.status = '欠勤';
          row.sure = mark === 'absent';
          r.absent++;
        }
      } else if (!any && p) row.status = p.noSurg ? '手術なし' : '予定';
      if (off && offMin == null && !hand && !['打刻もれ', '時刻を確認'].includes(row.status)) row.noTime = true;
      const f = [],
        may = [],
        both = rec && rec.both,
        lone = mark === 'bereave' && row.status === '打刻もれ';
      if (rec && rec.clash) f.push('2つの名簿の打刻が合いません（' + rec.clash + '）。正しい時刻を入れてください');
      if (row.status === '打刻もれ') (lone ? may : f).push((lone ? '忌引きの日ですが、' : '') + (rec.in && !rec.out ? '退勤がありません' : rec.in2 && !rec.out2 ? '中抜けのあとの退勤がありません' : !rec.in2 && rec.out2 && rec.in ? '中抜けのあとの出勤がありません' : '出勤がありません'));
      if (row.status === '時刻を確認') f.push('時刻を確認してください' + (wrong ? '（' + wrong + '）' : ''));
      if (row.status === '欠勤' && !row.sure) f.push('打刻がありません');
      if (row.half) f.push((row.half === 'paid_am' ? '午後' : '午前') + 'の打刻がありません（半日有休の日）');
      if (leaveAsk[d]) f.push(leaveAsk[d]);else if (conflict[d] && !(rec && rec.leaveAs)) f.push('有休の種類が、台帳とシフト表でちがいます');
      if (row.noCal) f.push('手術カレンダーの記録がありません。手術があったかを確かめ、「この日の扱い」を選んでください');
      if (row.noTime) f.push('有休の時間を入れてください');
      if (hand && hand.bad) f.push(hand.bad);
      if (hand && hand.over) may.push(hand.over);
      if (off && leaveMix[d] && !hand) f.push('有休の時間が、名簿ごとにちがいます（' + leaveMix[d] + '）。この日の有休の時間を入れてください');
      if (off && lv === 'paid' && p && !p.noSurg && !any && d < today) may.push('全日の有休ですが、ほかの名簿に勤務の予定があります');
      if (w && w.bad) f.push(w.bad === NO_WORK ? NO_WORK : w.bad + '。もう一度確かめて、入れ直してください');else if (w && person.empNo && person.unit === 'clerk' && !rec.rest && !rec.in2 && w.need) f.push('常勤かパートかが名簿に入っていないので、休憩の数え方を決められません。スタッフの画面で選んでください');else if (w && w.brk < w.need && w.brk >= w.need - 5) row.near = '休憩' + w.brk + '分（必要な' + w.need + '分に少し足りない）';else if (w && w.brk < w.need) may.push((w.brk ? '休憩が' + w.brk + '分しかありません' : '休憩の打刻がありません') + '（働いた時間 ' + hm(w.net) + '、必要な休憩 ' + w.need + '分）。本人に確かめてください');
      if (off && any && !/^paid_/.test(lv || '')) row.both = true;
      const sig = bothSig(rec, lv, leaveMin[d], p, person.unit) + (may.length ? '、確かめた点 ' + may.join('、') : '');
      row.may = may;
      row.sig = sig;
      row.okd = !!(both && String(both.why || '').trim() && both.sig === sig);
      const again = both ? '（確かめたあとに、中身が変わりました）' : '';
      if (row.both && !row.okd) f.push('全日の有休の日に、打刻があります' + again);
      if (!row.okd) may.forEach(x => f.push(x + again));
      row.soft = f.length > 0 && f.length === (row.okd ? 0 : may.length + (row.both ? 1 : 0));
      row.fixes = f;
      if (conflict[d]) row.conflict = conflict[d];
      if (leaveAsk[d]) row.leaveAsk = leaveAsk[d];
      if (w && !w.bad && rec.rest && rec.rest !== 'none' && w.brk > w.net) row.longRest = '休憩 ' + hm(w.brk) + '、実働 ' + hm(w.net);
      if (f.length) r.fix.push(row);
      if (any || p || lv || mark || leaveAsk[d]) r.list.push(row);
    }
    r.retired = inactive(from) === '退職';
    return r;
  }
  const taxRow = (r, clinic) => [r.person.code || '', r.person.name, clinic, r.days || '', r.absent || '', r.late || '', r.early || '', dur(r.net), dur(r.brk), dur(r.lateMin), dur(r.earlyMin), '', dur(r.ot), '', r.used || '', dur(r.usedMin), dur(r.night)];
  const hasData = r => !!(r.days || r.absent || r.used);
  const inExcel = r => r.outDays < r.allDays && (hasData(r) || !r.retired);
  const ANES = [['days', '出勤日数'], ['cases', '全麻件数'], ['fee', '全身麻酔手技料'], ['fee80', '手技料×80%'], ['pay', '支払予定額']];
  function amount(v) {
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
    const t = typeof v === 'string' ? v.trim() : '';
    return /^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(t) ? +t.replace(/,/g, '') : null;
  }
  function anesRead(anes) {
    if (!anes) return {
      anes,
      bad: []
    };
    const bad = [];
    const doctors = (Array.isArray(anes.doctors) ? anes.doctors : []).map((d, i) => {
      const o = {
          ...d
        },
        who = String((d || {}).name || '').trim() || i + 1 + '行目（名前なし）';
      if (!String((d || {}).name || '').trim()) bad.push(who + ' の医師名がありません');
      ANES.forEach(([k, l]) => {
        const v = (d || {})[k],
          n = amount(v),
          none = v == null || v === '';
        if (n != null) o[k] = n;else if (!(none && k === 'fee80')) bad.push(who + ' の' + l + 'が' + (none ? '空です' : '数字ではありません（' + String(v).slice(0, 20) + '）'));
      });
      return o;
    });
    return {
      anes: {
        ...anes,
        doctors
      },
      bad
    };
  }
  const anesSum = (ds, k) => ds.some(d => amount(d[k]) == null && !(k === 'fee80' && (d[k] == null || d[k] === ''))) ? '' : ds.reduce((t, d) => t + (amount(d[k]) || 0), 0);
  const workbook = (X, rows, group, anes) => sheetBook(X, {
    header: HEADER,
    rows: rows.map(r => taxRow(r, group)),
    anes
  });
  function sheetBook(X, {
    header,
    rows,
    anes
  }) {
    const ws = X.utils.aoa_to_sheet([header, ...rows]),
      wb = X.utils.book_new();
    ws['!cols'] = header.map((h, i) => ({
      wch: i === 0 ? 11 : i === 1 ? 12 : i === 2 ? 34 : 10
    }));
    X.utils.book_append_sheet(wb, ws, '勤務データ');
    if (anes && (anes.status || 'ok') === 'ok') {
      const ds = anesRead(anes).anes.doctors,
        sum = k => anesSum(ds, k);
      const a = X.utils.aoa_to_sheet([['麻酔科医 支払予定　' + anes.from + ' 〜 ' + anes.to], ['計算方法: ' + (anes.rule || '1日ごとに 全身麻酔の手技料×80% と 120,000円 の高いほう（全麻0件の日は0円）')], ['作成: ' + String(anes.madeAt || '').replace('T', ' ') + '（カルテ点検アプリ「麻酔科給与」）'], [], ['麻酔科医師名', '出勤日数', '全麻件数', '全身麻酔手技料合計(円)', '手技料×80%(円)', '支払予定額(円)'], ...ds.map(d => [d.name, ...ANES.map(([k]) => d[k] != null ? d[k] : '')]), ['合計', '', sum('cases'), sum('fee'), sum('fee80'), sum('pay')], [], ['※支払予定額は、1日ごとに「その日の手技料×80%」と120,000円を比べた高いほうの合計です（手技料×80%の合計とは一致しないことがあります）']]);
      a['!cols'] = [18, 9, 9, 22, 16, 16].map(wch => ({
        wch
      }));
      X.utils.book_append_sheet(wb, a, '麻酔科医 支払予定');
    }
    return wb;
  }
  function anesDiff(old, now) {
    if (old) old = anesRead(old).anes;
    if (now) now = anesRead(now).anes;
    if (old === undefined) return ['麻酔科医の支払予定：締めたときの内容が残っていないので、比べられません'];
    const on = x => !!x && (x.status || 'ok') === 'ok',
      yen = v => v == null || v === '' ? 'なし' : typeof v === 'number' ? v.toLocaleString('ja-JP') : String(v),
      F = [['days', '出勤日数', '日'], ['cases', '全麻件数', '件'], ['fee', '全身麻酔手技料', '円'], ['fee80', '手技料×80%', '円'], ['pay', '支払予定額', '円']],
      T = '麻酔科医の支払予定：';
    if (!on(old) && !on(now)) return [];
    if (!on(now)) return [T + '2枚目のシートがなくなりました（締めたときは' + (old.doctors || []).length + '人）'];
    if (!on(old)) return [T + '2枚目のシートが増えました（' + (now.doctors || []).length + '人）'];
    const out = [],
      line = d => F.map(([k, l, u]) => l + ' ' + yen(d[k]) + u).join('、'),
      names = [...new Set([...(old.doctors || []), ...(now.doctors || [])].map(d => String(d.name || '')))];
    if (old.from !== now.from || old.to !== now.to) out.push(T + '期間 ' + old.from + '〜' + old.to + ' → ' + now.from + '〜' + now.to);
    if ((old.rule || '') !== (now.rule || '')) out.push(T + '計算方法の説明が変わりました');
    for (const nm of names) {
      const pick = x => (x.doctors || []).filter(d => String(d.name || '') === nm).sort((a, b) => line(a) < line(b) ? -1 : 1),
        A = pick(old),
        B = pick(now);
      for (let i = 0; i < Math.max(A.length, B.length); i++) {
        const a = A[i],
          b = B[i];
        if (!b) out.push(T + nm + '：なくなりました（' + line(a) + '）');else if (!a) out.push(T + nm + '：増えました（' + line(b) + '）');else F.forEach(([k, l, u]) => {
          if (yen(a[k]) !== yen(b[k])) out.push(T + nm + '：' + l + ' ' + yen(a[k]) + u + ' → ' + yen(b[k]) + u);
        });
      }
    }
    const sum = (x, k) => anesSum(x.doctors || [], k);
    F.slice(1).forEach(([k, l, u]) => {
      if (sum(old, k) !== sum(now, k)) out.push(T + '合計の' + l + ' ' + yen(sum(old, k)) + u + ' → ' + yen(sum(now, k)) + u);
    });
    return out;
  }
  const fileName = (from, to, clinic) => '勤務データ_打刻集計_' + from + '_' + to + '_' + clinic + '.xlsx';
  const TC = {
    TOL,
    NIGHT_FROM,
    MARKS,
    lateOk,
    reasonText,
    HEADER,
    ymd,
    toMin,
    hm,
    dur,
    rowId,
    period,
    eachDay,
    order,
    ownLeave,
    restSpan,
    restText,
    calcDay,
    leaveTime,
    leaveSpan,
    leaveJoin,
    anesRead,
    planStart,
    payStart,
    bothSig,
    sumPerson,
    taxRow,
    hasData,
    inExcel,
    workbook,
    sheetBook,
    anesDiff,
    fileName
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = TC;else root.TC = TC;
})(typeof window !== 'undefined' ? window : globalThis);
