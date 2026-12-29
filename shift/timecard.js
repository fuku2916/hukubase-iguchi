(function (root) {
  const TOL = 5;
  const NIGHT_FROM = 16 * 60;
  const MARGIN_OUT = 15;
  const MARKS = {
    train: '電車の遅延（遅刻に数えない）',
    noearly: '早退に数えない',
    bereave: '忌引き',
    noabs: '欠勤に数えない（手術なし・交代など）'
  };
  const HEADER = ['スタッフコード', '姓 名', '所属グループ名', '実働日数', '欠勤回数', '遅刻回数', '早退回数', '実労働時間', '休憩時間', '遅刻時間', '早退時間', '実シフト外労働時間', '実残業時間', '実深夜時間', '有休日数', '月末有休残', '有休時間', '夜診察勤務'];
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
  const nightMin = (w, unit, emp) => (unit === 'nurse' || unit === 'clerk') && emp === 'parttime' ? Math.min(w.net, w.segs.reduce((t, s) => t + Math.max(0, s[1] - Math.max(s[0], NIGHT_FROM)), 0)) : 0;
  function planStart(p, unit) {
    if (!p) return null;
    if (p.own && p.start != null) return p.start;
    const bySlot = p.slotStart == null ? null : p.slotStart - (unit === 'doctor' || p.surg ? 0 : MARGIN_OUT);
    if (bySlot == null) return p.start;
    return p.start != null && p.start > bySlot ? p.start : bySlot;
  }
  function payStart(rec, p, unit, others) {
    const at = toMin(rec && rec.in);
    if (at == null) return null;
    let s = planStart(p, unit);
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
    usedAll = 0,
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
      remain: person.granted == null ? null : person.granted - usedAll,
      list: [],
      fix: []
    };
    for (const d of eachDay(from, to)) {
      const rec = recs[d],
        p = plan[d],
        lv = leave[d],
        mark = rec && rec.mark,
        any = !!(rec && (rec.in || rec.out || rec.in2 || rec.out2));
      if (lv === 'paid') r.used += 1;else if (lv === 'paid_am' || lv === 'paid_pm') r.used += 0.5;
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
        early: 0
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
          if (late > TOL && mark !== 'train') {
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
      }[lv] || '半日有給';else if (!any && p && d < today) {
        if (mark === 'noabs') row.status = '欠勤なし';else {
          row.status = '欠勤';
          r.absent++;
        }
      } else if (!any && p) row.status = '予定';
      if (['打刻もれ', '時刻を確認', '欠勤'].includes(row.status)) r.fix.push(row);
      if (any || p || lv || mark) r.list.push(row);
    }
    return r;
  }
  const taxRow = (r, clinic) => [r.person.code || '', r.person.name, clinic, r.days || '', r.absent || '', r.late || '', r.early || '', dur(r.net), dur(r.brk), dur(r.lateMin), dur(r.earlyMin), '', dur(r.ot), '', r.used || '', r.remain == null ? '' : r.remain, '', dur(r.night)];
  const hasData = r => !!(r.days || r.absent || r.used);
  const TC = {
    TOL,
    NIGHT_FROM,
    MARKS,
    HEADER,
    ymd,
    toMin,
    hm,
    dur,
    rowId,
    period,
    eachDay,
    calcDay,
    planStart,
    payStart,
    sumPerson,
    taxRow,
    hasData
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = TC;else root.TC = TC;
})(typeof window !== 'undefined' ? window : globalThis);
