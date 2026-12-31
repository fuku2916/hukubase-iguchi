(function (root) {
  const UNITS = ['doctor', 'nurse', 'clerk'],
    FULL = '０１２３４５６７８９',
    DAYS = [1, 2, 3, 4, 5, 6, 0];
  const isSurg = name => String(name || '').includes('手術');
  const min = t => {
    const m = /(\d{1,2})\s*[:時]\s*(\d{2})?/.exec(String(t || '').replace(/[０-９]/g, c => FULL.indexOf(c)).replace(/：/g, ':'));
    return m ? +m[1] * 60 + +(m[2] || 0) : null;
  };
  const hm = m => m == null ? '' : Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  const range = time => {
    const p = String(time || '').split(/[-－‐–—~〜～∼ー]/);
    return [min(p[0]), min(p[1])];
  };
  const nameOf = label => String(label || '').replace(/[\s　]*(?:[１-９1-9]診|[⑴-⑼])$/, '').trim();
  const asc = a => (Array.isArray(a) ? a : []).filter(v => v && v.effectiveFrom).slice().sort((x, y) => x.effectiveFrom < y.effectiveFrom ? -1 : 1);
  const last = (list, d) => {
    let hit = null;
    for (const v of asc(list)) if (v.effectiveFrom <= d) hit = v;
    return hit;
  };
  const lead = sl => sl && sl.lead != null ? +sl.lead : sl && (sl.type === 'surg' || isSurg(sl.label0 || sl.label)) ? 30 : 15;
  const cal = sl => !!sl && (sl.cal != null ? !!sl.cal : sl.type === 'surg');
  const thru = sl => !!sl && (!sl.frame || !!sl.thru);
  const slotsAt = (u, d) => (last(((u || {}).slotSchedule || []).filter(v => v && v.slots), d) || {}).slots || (u || {}).slots || {};
  const DEFAULT_RULES = {
    rooms: 2,
    nightOn: !!(root.SHIFT_CONFIG || {}).nightDefault,
    nightFrom: '16:00'
  };
  const rules = (all, d) => {
    const {
      effectiveFrom,
      ...r
    } = last(((all || {}).shared || {}).clinicRules, d) || {};
    return {
      ...DEFAULT_RULES,
      ...r
    };
  };
  const nightFrom = all => d => {
    const r = rules(all, d);
    return r.nightOn ? min(r.nightFrom) : null;
  };
  const dates = all => [...new Set([...UNITS.flatMap(u => asc(((all || {})[u] || {}).slotSchedule).map(v => v.effectiveFrom)), ...asc(((all || {}).shared || {}).clinicRules).map(v => v.effectiveFrom)])].sort();
  const nextDate = (all, d) => dates(all).find(x => x > d) || null;
  const surgSlot = sl => !!sl && (sl.type ? sl.type === 'surg' : isSurg(sl.label0 || sl.label));
  const surgOf = f => f.surg != null ? !!f.surg : isSurg(f.name);
  const rename = (f, name) => {
    if (f.was || !f.auto) return {
      ...f,
      name
    };
    const b = isSurg(name);
    return b === isSurg(f.name) ? {
      ...f,
      name
    } : {
      ...f,
      name,
      lead: b ? 30 : 15,
      cal: b,
      rooms: b ? 0 : 1
    };
  };
  const words = f => [hm(f.s) + '〜' + hm(f.e), '看護師' + f.nurse + '人', '事務員' + f.clerk + '人', surgOf(f) ? '' : f.rooms ? '診察室' + f.rooms + 'つ' : '診察室なし', '出勤は' + f.lead + '分前', f.cal ? '手術カレンダーに合わせる' : '時刻は毎回同じ'];
  function read(all, d) {
    const r = rules(all, d),
      days = {},
      mixed = [],
      base = {};
    for (const w of DAYS) {
      const frames = days[w] = [];
      base[w] = {};
      for (const u of UNITS) {
        const unit = (all || {})[u] || {},
          groups = [];
        base[w][u] = slotsAt(unit, d)[w] || [];
        for (const sl of base[w][u]) {
          const [s, e] = range(sl.time),
            name = nameOf(sl.label),
            g = groups.find(x => x.name === name && x.s === s && x.e === e);
          if (g) g.slots.push(sl);else groups.push({
            name,
            s,
            e,
            slots: [sl]
          });
        }
        for (const g of groups) {
          g.slots.sort((a, b) => (a.roomNo || 1) - (b.roomNo || 1));
          let f = frames.find(x => !x.ids[u] && x.name === g.name && x.s === g.s && x.e === g.e) || frames.find(x => !x.ids[u] && x.name === g.name);
          const first = g.slots[0];
          if (!f) {
            f = {
              name: g.name,
              s: g.s,
              e: g.e,
              rooms: first.roomNo ? g.slots.length : +first.rooms || 0,
              nurse: 0,
              clerk: 0,
              lead: lead(first),
              cal: cal(first),
              surg: surgSlot(first),
              ids: {},
              old: {}
            };
            f.was = {
              name: f.name,
              s: f.s,
              e: f.e,
              rooms: f.rooms,
              lead: f.lead,
              cal: f.cal
            };
            frames.push(f);
          } else if (f.s !== g.s || f.e !== g.e) mixed.push({
            w,
            name: g.name,
            unit: u,
            was: hm(g.s) + '〜' + hm(g.e)
          });
          f.ids[u] = g.slots.map(x => x.id);
          f.old[u] = g.slots;
          if (u !== 'doctor') f[u] = first.need != null ? +first.need : +(((unit.weeklyReq || {})[w] || {})[first.id] ?? 1);
        }
      }
      for (const f of frames) f.was = {
        ...f.was,
        all: words(f).join() + f.name,
        body: words(f).join()
      };
      frames.sort((a, b) => (a.s ?? 9999) - (b.s ?? 9999));
    }
    return {
      rooms: Math.max(+r.rooms || 1, ...DAYS.flatMap(w => days[w].map(f => f.rooms))),
      nightOn: !!r.nightOn,
      nightFrom: r.nightFrom,
      days,
      mixed,
      base
    };
  }
  function problems(t) {
    const out = [],
      D = '日月火水木金土';
    for (const w of DAYS) {
      const seen = new Set();
      for (const f of t.days[w] || []) {
        const at = D[w] + '曜 ' + (f.name || '（名前なし）') + '：';
        if (!String(f.name || '').trim()) out.push(at + '枠の名前を入れてください');
        if (f.s == null || f.e == null) out.push(at + '始まりと終わりの時刻を入れてください');else if (f.e <= f.s) out.push(at + '終わりは、始まりより後にしてください');
        if (!surgOf(f) && f.rooms > t.rooms) out.push(at + '使う診察室が、診察室の数（' + t.rooms + '）より多くなっています');
        const k = String(f.name || '').trim();
        if (k && seen.has(k)) out.push(at + '同じ曜日に、同じ名前の枠があります。名前を変えてください（例　手術①、手術②）');
        seen.add(k);
      }
    }
    if (t.nightOn && min(t.nightFrom) == null) out.push('夜診察勤務として数える時刻を入れてください');
    return out;
  }
  const colorOf = f => surgOf(f) ? 'pink' : f.name.includes('夜') || f.s >= 960 ? 'pm' : /昼|午後/.test(f.name) || f.s >= 720 ? 'noon' : 'am';
  const same = f => !!f.was && f.was.all === words(f).join() + f.name.trim();
  function build(f, u, from, w, taken) {
    const name = f.name.trim(),
      had = (f.old || {})[u] || [],
      was = f.was || {},
      surg = surgOf(f),
      sameTime = f.s === was.s && f.e === was.e;
    if (same(f)) return had.map(x => ({
      ...x
    }));
    if (f.was && had.length && f.was.body === words(f).join()) return had.map(x => ({
      ...x,
      label: name + String(x.label || '').trim().slice(nameOf(x.label).length),
      label0: x.label0 || x.label,
      lead: lead(x)
    }));
    if (u !== 'doctor' && !f[u] && !had.length) return [];
    const n = u === 'clerk' || surg ? 0 : had.length && f.rooms === was.rooms ? had[0].roomNo ? had.length : 0 : +f.rooms || 0;
    let base = had[0] && (had[0].baseSlotId || had[0].id);
    if (!base) {
      let i = 1;
      const root = 'f' + from.replace(/-/g, '') + '_' + w + '_';
      while (taken.has(root + i)) i++;
      base = root + i;
      taken.add(base);
    }
    const one = k => {
      const o = had.find(x => (x.roomNo || 1) === (k || 1)),
        keep = sameTime && (o || had[0]),
        time = keep ? keep.time : hm(f.s) + '-' + hm(f.e);
      const sl = {
        id: o ? o.id : base + '_r' + k,
        label: name + (k ? ' ' + FULL[k] + '診' : ''),
        time,
        type: had[0] && had[0].type || (surg ? 'surg' : 'out'),
        h: keep && keep.h != null ? keep.h : (f.e - f.s) / 60,
        colorId: o && nameOf(o.label) === name && o.colorId ? o.colorId : colorOf(f),
        lead: had[0] && f.lead === was.lead ? lead(had[0]) : +f.lead,
        cal: had[0] && f.cal === was.cal ? cal(had[0]) : !!f.cal,
        frame: true
      };
      const src = o || had[0];
      if (src && (src.label0 || nameOf(src.label) !== name)) sl.label0 = src.label0 || src.label;
      if (!o && !k) sl.id = base;
      if (keep && surg && thru(keep)) sl.thru = true;
      if (k) {
        sl.roomNo = k;
        sl.baseSlotId = o && o.baseSlotId || base;
      } else if (o && o.baseSlotId) sl.baseSlotId = o.baseSlotId;
      if (u !== 'doctor') sl.need = k > 1 ? 0 : +f[u] || 0;
      if (u === 'clerk' && f.rooms && !surg) sl.rooms = +f.rooms;
      return sl;
    };
    return n ? Array.from({
      length: n
    }, (_, i) => one(i + 1)) : [one(0)];
  }
  function write(all, from, t) {
    const out = {
        ...all,
        shared: {
          ...((all || {}).shared || {})
        }
      },
      taken = new Set(UNITS.flatMap(u => [(all[u] || {}).slots, ...asc((all[u] || {}).slotSchedule).map(v => v.slots)]).flatMap(s => Object.values(s || {}).flat().flatMap(x => x ? [x.id, x.baseSlotId] : [])));
    for (const u of UNITS) for (const m of Object.values((all[u] || {}).asgn || {})) for (const id of Object.keys(m || {})) {
      taken.add(id);
      taken.add(id.replace(/_r\d+$/, ''));
    }
    const made = {};
    for (const u of UNITS) made[u] = {};
    for (const w of DAYS) {
      const list = [...(t.days[w] || [])].sort((a, b) => a.s - b.s);
      const b = (t.base || {})[w],
        keep = b && list.every(same) && UNITS.every(u => b[u].length === list.reduce((n, f) => n + ((f.old || {})[u] || []).length, 0));
      for (const u of UNITS) made[u][w] = keep ? b[u].map(x => ({
        ...x
      })) : list.flatMap(f => build(f, u, from, w, taken));
    }
    for (const u of UNITS) {
      const unit = all[u] || {},
        sc = asc(unit.slotSchedule),
        before = sc.length ? sc : [{
          effectiveFrom: '2000-01-01',
          slots: unit.slots || {}
        }];
      out[u] = {
        ...unit,
        slotSchedule: asc([...before.filter(v => v.effectiveFrom !== from), {
          effectiveFrom: from,
          slots: made[u]
        }])
      };
    }
    const rs = asc(out.shared.clinicRules),
      rb = rs.length ? rs : [{
        effectiveFrom: '2000-01-01',
        ...DEFAULT_RULES
      }];
    out.shared.clinicRules = asc([...rb.filter(v => v.effectiveFrom !== from), {
      effectiveFrom: from,
      rooms: +t.rooms,
      nightOn: !!t.nightOn,
      nightFrom: t.nightFrom
    }]);
    return out;
  }
  function remove(all, from) {
    const out = {
        ...all,
        shared: {
          ...((all || {}).shared || {})
        }
      },
      cut = a => asc(a).filter(v => v.effectiveFrom !== from);
    for (const u of UNITS) if (all[u] && all[u].slotSchedule) out[u] = {
      ...all[u],
      slotSchedule: cut(all[u].slotSchedule)
    };
    if (out.shared.clinicRules) out.shared.clinicRules = cut(out.shared.clinicRules);
    return out;
  }
  function diff(a, b) {
    const out = [],
      D = '日月火水木金土',
      key = f => JSON.stringify(f.ids || {});
    for (const w of DAYS) {
      const A = a.days[w] || [],
        B = b.days[w] || [],
        used = new Set();
      for (const f of A) {
        const g = B.find(x => key(x) !== '{}' && key(x) === key(f));
        if (!g) {
          out.push({
            w,
            name: D[w] + '曜 ' + f.name,
            was: hm(f.s) + '〜' + hm(f.e),
            now: 'なくなる'
          });
          continue;
        }
        used.add(g);
        const p = words(f),
          q = words(g),
          n = p.map((x, i) => x !== q[i] ? i : -1).filter(i => i >= 0),
          re = f.name !== g.name.trim();
        if (n.length || re) out.push({
          w,
          name: D[w] + '曜 ' + f.name,
          was: [re && f.name, ...n.map(i => p[i])].filter(Boolean).join('、'),
          now: [re && g.name.trim(), ...n.map(i => q[i])].filter(Boolean).join('、')
        });
      }
      for (const g of B) if (!used.has(g)) out.push({
        w,
        name: D[w] + '曜 ' + g.name.trim(),
        was: 'なし',
        now: words(g).slice(0, 4).filter(Boolean).join('、')
      });
    }
    if (+a.rooms !== +b.rooms) out.push({
      name: '診察室の数',
      was: String(a.rooms),
      now: String(b.rooms)
    });
    const nt = t => t.nightOn ? t.nightFrom + 'から' : '使わない';
    if (nt(a) !== nt(b)) out.push({
      name: '夜診察勤務（割増の対象）',
      was: nt(a),
      now: nt(b)
    });
    return out;
  }
  function dropped(all, next, from) {
    const to = nextDate(next, from),
      out = [];
    for (const u of UNITS) {
      const unit = all[u] || {},
        who = Object.fromEntries((unit.staff || []).map(s => [s.id, s.name]));
      for (const [d, m] of Object.entries(unit.asgn || {}).sort()) {
        if (d < from || to && d >= to) continue;
        const w = new Date(d + 'T00:00').getDay(),
          was = slotsAt(unit, d)[w] || [],
          now = new Set((slotsAt(next[u], d)[w] || []).map(x => x.id));
        for (const sl of was) if (!now.has(sl.id)) for (const id of (m || {})[sl.id] || []) if (!(((unit.manualExclusions || {})[d] || {})[sl.id] || []).includes(id)) out.push({
          unit: u,
          d,
          slot: nameOf(sl.label),
          id,
          name: who[id] || String(id)
        });
      }
    }
    return out;
  }
  const impact = (all, next, from) => JSON.stringify([dropped(all, next, from), dropped(next, all, from)]);
  const stamp = all => JSON.stringify([...UNITS.map(u => ((all || {})[u] || {}).slotSchedule || null), ((all || {}).shared || {}).clinicRules || null]);
  const TT = {
    stamp,
    UNITS,
    DAYS,
    min,
    hm,
    range,
    nameOf,
    isSurg,
    surgOf,
    rename,
    lead,
    cal,
    thru,
    slotsAt,
    rules,
    nightFrom,
    dates,
    nextDate,
    read,
    problems,
    write,
    remove,
    diff,
    dropped,
    impact
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = TT;else root.TT = TT;
})(typeof window !== 'undefined' ? window : globalThis);
