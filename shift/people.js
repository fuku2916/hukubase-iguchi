(function (root) {
  const UNITS = ['nurse', 'clerk', 'doctor'],
    WORD = {
      nurse: '看護師',
      clerk: '事務員',
      doctor: '医師'
    };
  const norm = x => String(x || '').normalize('NFKC').replace(/\s/g, '');
  const full = s => norm(s && (s.fullName || s.full || s.name)),
    unitOf = key => String(key).split('_')[0];
  const label = key => (WORD[unitOf(key)] || unitOf(key)) + 'のID ' + String(key).split('_').slice(1).join('_');
  const renamed = (a, b) => full(a) !== full(b) && !(!(a.fullName || a.full) && norm(a.name) === norm(b.name));
  function group(entries, links) {
    const up = {},
      root_ = k => {
        while (up[k] !== k) k = up[k];
        return k;
      },
      at = Object.fromEntries(entries.map((e, i) => [e.key, i])),
      seen = {},
      ask = [];
    entries.forEach(e => {
      up[e.key] = e.key;
    });
    const join = (a, b) => {
      const x = root_(a),
        y = root_(b);
      if (x !== y) up[at[x] < at[y] ? y : x] = at[x] < at[y] ? x : y;
    };
    const said = (a, b) => (links || []).filter(l => l.a === a && l.b === b || l.a === b && l.b === a).pop();
    entries.forEach(e => {
      if (e.code && full(e.s)) {
        const m = seen[e.code + '|' + full(e.s)] ||= {};
        if (!m[e.unit]) m[e.unit] = e.key;else if (e.gone) m[e.unit + '#' + e.key] = e.key;
      }
    });
    Object.values(seen).forEach(m => {
      const ks = Object.values(m);
      ks.slice(1).forEach(k => {
        const l = said(ks[0], k);
        if (!l || l.same) join(ks[0], k);
      });
    });
    (links || []).forEach(l => {
      const z = said(l.a, l.b);
      if (z && z.same && up[l.a] && up[l.b]) join(l.a, l.b);
    });
    const by = {};
    entries.forEach(e => {
      if (e.code) (by[e.code] ||= []).push(e);
    });
    Object.entries(by).forEach(([code, list]) => {
      const now = list.filter(e => !e.gone);
      now.forEach((x, i) => now.slice(i + 1).forEach(y => {
        if (root_(x.key) !== root_(y.key)) ask.push({
          code,
          a: x.key,
          b: y.key,
          na: x.s.fullName || x.s.name,
          nb: y.s.fullName || y.s.name,
          said: said(x.key, y.key)
        });
      }));
    });
    return {
      of: root_,
      ask
    };
  }
  const gone = (book, now) => Object.entries(book || {}).filter(([k, l]) => !now.has(k) && Array.isArray(l) && l.length).map(([key, l]) => {
    const v = l[l.length - 1];
    return {
      key,
      unit: unitOf(key),
      code: String(v.code || ''),
      gone: true,
      s: {
        id: +key.split('_')[1] || key.split('_')[1],
        name: v.name,
        fullName: v.full,
        code: v.code,
        cond: {
          emp: v.emp
        }
      }
    };
  });
  function renames(book, same) {
    const out = [];
    Object.entries(book || {}).forEach(([key, l]) => (Array.isArray(l) ? l : []).forEach((v, i) => {
      const w = l[i - 1];
      if (!w || !renamed(w, v)) return;
      const was = w.full || w.name,
        now = v.full || v.name;
      if (!((same || {}).renames || []).some(r => r.key === key && norm(r.was) === norm(was) && norm(r.now) === norm(now))) out.push({
        key,
        was,
        now,
        from: v.from
      });
    }));
    return out;
  }
  function ownsStatus(book, keys, code, from) {
    const first = Math.min(...keys.map(k => {
      const v = ((book || {})[k] || []).find(x => x.code === code);
      return v && v.from ? +v.from.replace(/-/g, '') : 0;
    }));
    if (!first || +String(from).replace(/-/g, '') >= first) return true;
    return !Object.entries(book || {}).some(([k, l]) => !keys.includes(k) && (l || []).some(v => v.code === code && (!v.from || v.from <= from)));
  }
  function ownsRow(book, unit, s, from) {
    if (!book || !s) return true;
    const me = unit + '_' + s.id,
      mine = Object.keys(book).filter(k => k === me || (book[k] || []).some(v => v && v.code === String(s.code || '') && full(v) === full(s)));
    return !mine.includes(me) && !book[me] ? true : ownsStatus(book, mine, String(s.code || ''), from || '9999-12-31');
  }
  function owners(book, code, from) {
    const has = Object.keys(book || {}).filter(k => (book[k] || []).some(v => v && v.code === String(code)));
    return has.filter(k => {
      const v = book[k].filter(x => x.code === String(code)).pop();
      return ownsRow(book, unitOf(k), {
        id: k.split('_').slice(1).join('_'),
        code,
        name: v.name,
        fullName: v.full
      }, from);
    });
  }
  const TIMES = ['in', 'out', 'in2', 'out2'],
    CORE = [...TIMES, 'mark', 'leave', 'leaveAs', 'rest'];
  const segs = r => [[r.in, r.out], [r.in2, r.out2]].filter(x => x[0] || x[1]),
    clock = r => segs(r).map(x => (x[0] || '？') + '〜' + (x[1] || '？')).join('、');
  const min = t => {
    const m = /^(\d{1,2}):([0-5]\d)(?!\d)/.exec(t || '');
    return m ? +m[1] * 60 + +m[2] : null;
  };
  const say = ([k, r]) => (WORD[unitOf(k)] || k) + ' ' + [clock(r), r.mark && '扱い ' + r.mark, r.leave && '有休 ' + r.leave, r.leaveAs && '種類 ' + r.leaveAs, r.rest && '休憩 ' + (r.rest === 'none' ? '取れなかった' : r.rest)].filter(Boolean).join('、');
  const others = (parts, key) => parts.filter(p => p[0] !== key).map(say).join(' ／ ');
  function mergeDay(all) {
    const parts = all.filter(([, r]) => r && CORE.some(k => r[k])),
      rest = all.filter(p => p[1] && !parts.includes(p));
    if (!parts.length) return {
      rec: rest.length ? rest[0][1] : undefined,
      parts
    };
    if (parts.length === 1) return {
      rec: parts[0][1],
      parts
    };
    const told = parts.find(([k, r]) => r.join && r.join === others(parts, k));
    if (told) return {
      rec: told[1],
      parts
    };
    const extra = {};
    let clash = false;
    ['mark', 'leave', 'leaveAs', 'rest'].forEach(f => {
      const v = [...new Set(parts.map(p => p[1][f]).filter(Boolean))];
      if (v.length > 1) clash = true;
      if (v.length) extra[f] = v[0];
    });
    ['memo', 'inReason', 'outReason', 'log', 'src', 'both', 'leaveOk'].forEach(f => {
      const p = parts.find(q => q[1][f]);
      if (p) extra[f] = p[1][f];
    });
    const list = [...new Map(parts.flatMap(p => segs(p[1])).map(x => [x.map(t => t || '').join('-'), x])).values()].sort((a, b) => (min(a[0]) ?? min(a[1])) - (min(b[0]) ?? min(b[1])));
    const same = new Set(parts.filter(p => segs(p[1]).length).map(p => clock(p[1]))).size <= 1;
    if (!same && (list.length > 2 || list.some(x => min(x[0]) == null || min(x[1]) == null || min(x[1]) <= min(x[0])) || list.some((x, i) => i && min(x[0]) < min(list[i - 1][1])))) clash = true;
    if (clash) return {
      rec: {
        ...(parts.find(p => segs(p[1]).length) || parts[0])[1],
        clash: parts.map(say).join(' ／ ')
      },
      parts,
      clash
    };
    const rec = {
      ...extra
    };
    list.forEach((x, i) => {
      if (x[0]) rec[i ? 'in2' : 'in'] = x[0];
      if (x[1]) rec[i ? 'out2' : 'out'] = x[1];
    });
    return {
      rec,
      parts
    };
  }
  function pairs(old, now, ok, nk) {
    const used = new Set(),
      out = [],
      hit = (o, i, f) => now.findIndex((n, j) => !used.has(j) && f(n, j)),
      K = (l, i) => l && l[i] || [];
    const got = old.map((o, i) => {
      const j = hit(o, i, (n, j) => K(ok, i).some(k => K(nk, j).includes(k)));
      if (j >= 0) used.add(j);
      return j;
    });
    const apart = (i, j) => K(ok, i).length > 0 && K(nk, j).length > 0 && !K(ok, i).some(k => K(nk, j).includes(k));
    const plain = old.map((o, i) => {
      if (got[i] >= 0) return got[i];
      const j = hit(o, i, n => (o[0] || '') === (n[0] || '') && norm(o[1]) === norm(n[1]));
      if (j >= 0) used.add(j);
      return j;
    });
    old.forEach((o, i) => {
      let j = plain[i],
        kind = 'same';
      if (j < 0 && o[0]) {
        j = hit(o, i, n => n[0] === o[0]);
        if (j >= 0) {
          used.add(j);
          kind = 'other';
        }
      }
      if (j >= 0 && kind === 'same' && apart(i, j)) kind = 'maybe';
      out.push(j < 0 ? {
        kind: 'gone',
        o
      } : {
        kind,
        o,
        n: now[j]
      });
    });
    now.forEach((n, j) => {
      if (!used.has(j)) out.push({
        kind: 'new',
        n
      });
    });
    return out;
  }
  function ledger(book, was, now, mine) {
    const U = {
        paid: 'full',
        paid_am: 'am',
        paid_pm: 'pm'
      },
      out = {
        ...(book || {})
      },
      of = (m, d, i) => U[(((m || {})[d] || {})[i] || {}).type] || '';
    for (const d of new Set([...Object.keys(was || {}), ...Object.keys(now || {})])) for (const i of new Set([...Object.keys((was || {})[d] || {}), ...Object.keys((now || {})[d] || {})])) {
      const n = of(now, d, i);
      if (of(was, d, i) === n) continue;
      const cur = out[i] || {
          granted: 0,
          history: []
        },
        kept = (cur.history || []).filter(h => h && (h.dk !== d || h.manual)),
        hand = kept.some(h => h.dk === d);
      const mineOf = (((mine || {})[i] || {}).history || []).find(h => h && h.dk === d && h.unit === n && !h.manual);
      out[i] = {
        ...cur,
        history: [...kept, ...(n && !hand ? [mineOf || {
          dk: d,
          unit: n,
          appliedAt: new Date().toISOString()
        }] : [])]
      };
    }
    return out;
  }
  const LEAVE = {
    paid: '全日の有休',
    paid_am: '午前の有休',
    paid_pm: '午後の有休',
    none: '有休ではない',
    off: '休み'
  };
  function leaveTypes(u, id) {
    const led = {};
    ((((u || {}).paidLeave || {})[id] || {}).history || []).forEach(h => {
      if (!h || !h.dk) return;
      const v = !h.unit || h.unit === 'full' ? 'paid' : 'paid_' + h.unit;
      led[h.dk] = led[h.dk] && led[h.dk] !== v ? 'paid' : v;
    });
    return d => {
      const t = ((((u || {}).tmps || {})[d] || {})[String(id)] || {}).type;
      return [led[d] || '', ['off', 'paid', 'paid_am', 'paid_pm'].includes(t) ? t : ''];
    };
  }
  const premise = m => JSON.stringify(Object.entries(m || {}).filter(([, v]) => v && (v[0] || v[1])).sort((a, b) => a[0] < b[0] ? -1 : 1));
  const split = m => Object.values(m || {}).some(([l, s]) => l && s && s !== 'off' && l !== s);
  function leavePick(rec, now) {
    if (!rec || !rec.leaveAs) return null;
    const k = rec.leaveOk;
    if (!k || !k.was || k.as !== rec.leaveAs) return {
      as: split(now) ? rec.leaveAs : '',
      state: 'old'
    };
    return premise(k.was) === premise(now) ? {
      as: rec.leaveAs,
      state: 'ok'
    } : {
      as: '',
      state: 'moved'
    };
  }
  const leaveSay = m => {
    const l = Object.entries(m || {}),
      one = ([a, b]) => '台帳は' + (LEAVE[a] || 'なし') + '、シフト表は' + (LEAVE[b] || 'なし');
    return l.length > 1 ? l.map(([k, v]) => label(k) + ' ' + one(v)).join(' ／ ') : one(l.length ? l[0][1] : ['', '']);
  };
  const SIZE = {
    paid: 1,
    paid_am: .5,
    paid_pm: .5
  };
  function leaveDay(now, rec) {
    const p = leavePick(rec, now),
      ask = (p ? p.state !== 'ok' : split(now)) || !!(rec && rec.clash);
    if (p && p.as) return {
      as: SIZE[p.as] ? p.as : '',
      ask
    };
    const l = [...new Set(Object.values(now || {}).map(([a, b]) => (SIZE[b] || 0) > (SIZE[a] || 0) ? b : a).filter(t => SIZE[t]))];
    return {
      as: l.length > 1 ? 'paid' : l[0] || '',
      ask
    };
  }
  function leaveUses(u, id, key, recs, team) {
    const types = leaveTypes(u, id),
      old = ((((u || {}).paidLeave || {})[id] || {}).history || []).filter(h => h && h.dk),
      U = {
        paid: 'full',
        paid_am: 'am',
        paid_pm: 'pm'
      },
      uses = [],
      ask = [];
    const days = [...new Set([...old.map(h => h.dk), ...Object.keys((u || {}).tmps || {}).filter(d => types(d)[1]), ...Object.keys(recs || {}), ...((team || {}).days || [])])].sort();
    for (const d of days) {
      const t = types(d),
        rec = (recs || {})[d],
        now = team ? {
          ...team.now(d)
        } : {};
      delete now[key];
      if (!team || t[0] || t[1]) now[key] = t;
      const q = leaveDay(now, rec),
        wait = q.ask || !!(team && (team.ask || []).includes(d));
      if (wait) ask.push(d);
      if (!q.as) continue;
      const l = old.filter(h => h.dk === d),
        was = l.find(h => (h.unit || 'full') === U[q.as]);
      uses.push(was ? {
        ...was,
        unit: U[q.as]
      } : {
        ...l[0],
        dk: d,
        unit: U[q.as],
        note: wait ? '確認中（月末の締めで決めるまでの、仮の日数）' : rec && rec.leaveAs ? '月末の締めで決めた種類' : l.length ? '午前と午後を合わせて1日' : Object.keys(now).some(k => k !== key) ? 'ほかの名簿の有休と合わせて数えた日' : 'シフト表の有休（台帳に記録なし）'
      });
    }
    return {
      uses,
      ask,
      days
    };
  }
  function pickRecs(picks, keys, keep) {
    const out = {},
      ks = keys || [],
      pk = picks || {};
    new Set(ks.flatMap(k => Object.keys(pk[k] || {}).filter(d => (pk[k][d] || {}).leaveAs))).forEach(d => {
      if (keep && !keep(d)) return;
      const l = ks.filter(k => (pk[k] || {})[d]).map(k => [k, pk[k][d]]),
        r = mergeDay(l).rec;
      if (r) out[d] = r;
    });
    return out;
  }
  const PP = {
    UNITS,
    LEAVE,
    leaveTypes,
    leavePick,
    leaveSay,
    leaveSplit: split,
    SIZE,
    leaveDay,
    leaveUses,
    pickRecs,
    WORD,
    CORE,
    norm,
    full,
    label,
    renamed,
    group,
    gone,
    renames,
    ownsStatus,
    ownsRow,
    owners,
    others,
    clock,
    mergeDay,
    pairs,
    ledger
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PP;else root.PP = PP;
})(typeof window !== 'undefined' ? window : globalThis);
