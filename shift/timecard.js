(function (root) {
  const TOL = 5;
  const NIGHT_FROM = 16 * 60;
  const MARGIN_OUT = 15,
    MARGIN_SURG = 30;
  const MARKS = {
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
    const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
    return m ? +m[1] * 60 + +m[2] : null;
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
  function calcDay(rec, isDoctor, startMin) {
    if (!rec) return null;
    const raw = toMin(rec.in),
      o1 = toMin(rec.out);
    if (raw == null || o1 == null || o1 <= raw) return null;
    let i1 = raw,
      odd = false;
    if (startMin != null && startMin !== raw) {
      if (startMin < o1) i1 = startMin;else odd = true;
    }
    const a = toMin(rec.in2),
      b = toMin(rec.out2),
      two = a != null && b != null && b > a && a >= o1;
    const first = o1 - i1,
      second = two ? b - a : 0;
    let brk = 0,
      segs = two ? [[i1, o1], [a, b]] : [[i1, o1]],
      net;
    if (isDoctor) net = first + second;else if (two) {
      brk = Math.max(a - o1, autoBreak(first + second));
      segs = [[i1, o1], [Math.min(o1 + brk, b), b]];
      net = segs.reduce((t, s) => t + Math.max(0, s[1] - s[0]), 0);
    } else {
      brk = autoBreak(first);
      net = first - brk;
    }
    return {
      net,
      brk,
      segs,
      firstIn: i1,
      lastOut: two ? b : o1,
      odd
    };
  }
  function leaveTime(slots, own, doctor) {
    if (!slots.length && !own) return null;
    const m = x => doctor ? 0 : x.surg ? MARGIN_SURG : MARGIN_OUT,
      s = own ? own[0] : Math.min(...slots.map(x => x.s - m(x))),
      e = own ? own[1] : Math.max(...slots.map(x => x.e + m(x)));
    return e > s ? e - s - (doctor ? 0 : autoBreak(e - s)) : null;
  }
  const nightMin = (w, unit, emp) => (unit === 'nurse' || unit === 'clerk') && emp === 'parttime' ? Math.min(w.net, w.segs.reduce((t, s) => t + Math.max(0, s[1] - Math.max(s[0], NIGHT_FROM)), 0)) : 0;
  function planStart(p, unit) {
    if (!p) return null;
    if (p.own && p.start != null) return p.start;
    const bySlot = p.slotStart == null ? null : p.slotStart - (unit === 'doctor' ? 0 : p.surg ? MARGIN_SURG : MARGIN_OUT);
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
  function sumPerson(person, {
    from,
    to,
    today,
    recs = {},
    plan = {},
    leave = {},
    leaveMin = {},
    leaveBase = {},
    taken = null,
    inactive = () => null,
    startsOn = () => []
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
      fix: []
    };
    for (const d of eachDay(from, to)) {
      const rec = recs[d],
        p = plan[d],
        lv = leave[d],
        mark = rec && rec.mark,
        any = !!(rec && (rec.in || rec.out || rec.in2 || rec.out2));
      if (taken) r.used += taken[d] || 0;else if (lv === 'paid') r.used += 1;else if (lv === 'paid_am' || lv === 'paid_pm') r.used += 0.5;
      const off = !!(taken && taken[d]) || /^paid/.test(lv || ''),
        offMin = !off ? 0 : rec && toMin(rec.leave) != null ? toMin(rec.leave) : leaveMin[d];
      if (off) r.usedMin += offMin || 0;
      const full = !!(rec && rec.in && rec.out);
      let others = [];
      if (full && !p) {
        others = startsOn(d, person.unit);
        if (!others.length) others = startsOn(d, null);
      }
      const w = full ? calcDay(rec, doc, payStart(rec, p, person.unit, others)) : null;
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
        offBase: off && offMin != null && !!leaveBase[d] && !(rec && toMin(rec.leave) != null)
      };
      if (w) {
        r.days++;
        r.net += w.net;
        r.brk += w.brk;
        r.ot += Math.max(0, w.net - 480);
        row.night = nightMin(w, person.unit, person.emp);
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
      if (mark === 'bereave') row.status = '忌引き';else if (d < today && any && (!full || half)) row.status = '打刻もれ';else if (w && w.odd || full && !w) row.status = '時刻を確認';else if (!any && lv) row.status = {
        paid: '有給',
        off: '休み'
      }[lv] || '半日有給';else if (!any && inactive(d)) row.status = inactive(d);else if (!any && p && d < today) {
        if (mark === 'noabs') row.status = '欠勤なし';else if (p.noSurg) row.status = '手術なし';else {
          row.status = '欠勤';
          r.absent++;
        }
      } else if (!any && p) row.status = p.noSurg ? '手術なし' : '予定';
      if (off && offMin == null && !['打刻もれ', '時刻を確認'].includes(row.status)) row.noTime = true;
      if (row.noTime || ['打刻もれ', '時刻を確認', '欠勤'].includes(row.status)) r.fix.push(row);
      if (any || p || lv || mark) r.list.push(row);
    }
    r.retired = inactive(from) === '退職';
    return r;
  }
  const taxRow = (r, clinic) => [r.person.code || '', r.person.name, clinic, r.days || '', r.absent || '', r.late || '', r.early || '', dur(r.net), dur(r.brk), dur(r.lateMin), dur(r.earlyMin), '', dur(r.ot), '', r.used || '', dur(r.usedMin), dur(r.night)];
  const hasData = r => !!(r.days || r.absent || r.used);
  const inExcel = r => hasData(r) || !r.retired;
  function workbook(X, rows, group, anes) {
    const ws = X.utils.aoa_to_sheet([HEADER, ...rows.map(r => taxRow(r, group))]),
      wb = X.utils.book_new();
    ws['!cols'] = HEADER.map((h, i) => ({
      wch: i === 0 ? 11 : i === 1 ? 12 : i === 2 ? 34 : 10
    }));
    X.utils.book_append_sheet(wb, ws, '勤務データ');
    if (anes && (anes.status || 'ok') === 'ok') {
      const ds = anes.doctors || [],
        sum = k => ds.reduce((t, d) => t + (d[k] || 0), 0);
      const a = X.utils.aoa_to_sheet([['麻酔科医 支払予定　' + anes.from + ' 〜 ' + anes.to], ['計算方法: ' + (anes.rule || '1日ごとに 全身麻酔の手技料×80% と 120,000円 の高いほう（全麻0件の日は0円）')], ['作成: ' + String(anes.madeAt || '').replace('T', ' ') + '（カルテ点検アプリ「麻酔科給与」）'], [], ['麻酔科医師名', '出勤日数', '全麻件数', '全身麻酔手技料合計(円)', '手技料×80%(円)', '支払予定額(円)'], ...ds.map(d => [d.name, d.days, d.cases, d.fee, d.fee80 != null ? d.fee80 : '', d.pay]), ['合計', '', sum('cases'), sum('fee'), sum('fee80'), sum('pay')], [], ['※支払予定額は、1日ごとに「その日の手技料×80%」と120,000円を比べた高いほうの合計です（手技料×80%の合計とは一致しないことがあります）']]);
      a['!cols'] = [18, 9, 9, 22, 16, 16].map(wch => ({
        wch
      }));
      X.utils.book_append_sheet(wb, a, '麻酔科医 支払予定');
    }
    return wb;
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
    calcDay,
    leaveTime,
    planStart,
    payStart,
    sumPerson,
    taxRow,
    hasData,
    inExcel,
    workbook,
    fileName
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = TC;else root.TC = TC;
})(typeof window !== 'undefined' ? window : globalThis);
