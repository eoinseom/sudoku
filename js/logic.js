// 규칙과 논리 풀이. 게임 화면(힌트)과 tools(퍼즐 생성, 검사)가 함께 쓴다.
// 규칙: 가로줄, 세로줄, 색 구역마다 멤버 한 명. 멤버끼리는 대각선으로도 닿으면 안 된다.
(function (root) {
  'use strict';

  // 퍼즐마다 "이 칸에 멤버가 있으면 못 쓰게 되는 칸" 목록을 만든다.
  function attacks(p) {
    if (p.att) return p.att;
    const n = p.n, att = [];
    for (let c = 0; c < n * n; c++) {
      const r = (c / n) | 0, k = c % n, list = [];
      for (let d = 0; d < n * n; d++) {
        if (d === c) continue;
        const r2 = (d / n) | 0, k2 = d % n;
        if (r === r2 || k === k2 || p.reg[c] === p.reg[d] ||
            (Math.abs(r - r2) <= 1 && Math.abs(k - k2) <= 1)) list.push(d);
      }
      att.push(new Set(list));
    }
    Object.defineProperty(p, 'att', { value: att, enumerable: false });
    return att;
  }

  // 'aabb...|0314' 꼴의 문자열을 퍼즐로 푼다. 뒤쪽은 줄마다 정답 칸.
  function decode(s) {
    const [a, b] = s.split('|');
    const n = b.length;
    return { n, reg: [...a].map(ch => ch.charCodeAt(0) - 97), sol: [...b].map(ch => parseInt(ch, 36)) };
  }
  const encode = p => p.reg.map(x => String.fromCharCode(97 + x)).join('') + '|' + p.sol.map(x => x.toString(36)).join('');

  function units(p) {
    if (p.units) return p.units;
    const n = p.n, u = [];
    for (let i = 0; i < n; i++) u.push({ kind: 'reg', i, cells: [] });
    for (let i = 0; i < n; i++) u.push({ kind: 'row', i, cells: [] });
    for (let i = 0; i < n; i++) u.push({ kind: 'col', i, cells: [] });
    for (let c = 0; c < n * n; c++) {
      u[p.reg[c]].cells.push(c);
      u[n + ((c / n) | 0)].cells.push(c);
      u[2 * n + (c % n)].cells.push(c);
    }
    Object.defineProperty(p, 'units', { value: u, enumerable: false });
    return u;
  }

  const subsetCache = {};
  function subsets(m, k) {
    const key = m + ',' + k;
    if (subsetCache[key]) return subsetCache[key];
    const out = [];
    (function go(start, pick) {
      if (pick.length === k) { out.push(pick.slice()); return; }
      for (let i = start; i < m; i++) { pick.push(i); go(i + 1, pick); pick.pop(); }
    })(0, []);
    return (subsetCache[key] = out);
  }

  // 지금 상태에서 가장 쉬운 다음 한 수.
  // cand[c]: 아직 들어갈 수 있는 칸, on[c]: 이미 멤버가 있는 칸
  // 돌려주는 값: { type, level, place } 또는 { type, level, out:[지울 칸], focus:[근거 칸], ... }
  function nextStep(p, cand, on) {
    const n = p.n, att = attacks(p), us = units(p);
    const done = u => u.cells.some(c => on[c]);

    // 이미 놓은 멤버 때문에 못 쓰는 칸 (자동 X를 껐을 때만 나온다)
    for (let c = 0; c < n * n; c++) if (on[c]) {
      const out = [...att[c]].filter(d => cand[d] && !on[d]);
      if (out.length) return { type: 'seen', level: 1, out, focus: [c] };
    }
    const open = us.filter(u => !done(u)).map(u => ({ u, cs: u.cells.filter(c => cand[c]) }));

    // 남은 칸이 하나뿐
    for (const { u, cs } of open) if (cs.length === 1) return { type: 'single', level: 1, unit: u, place: cs[0], focus: cs };
    for (const { u, cs } of open) if (!cs.length) return { type: 'broken', unit: u, focus: u.cells };

    // 어느 칸에 놓아도 막히는 칸: 한 구역/줄의 후보 전부가 같은 칸을 막는다
    let best = null;
    for (const { u, cs } of open) {
      if (cs.length > n + 1) continue;
      let out = null;
      for (const c of cs) {
        out = out ? out.filter(d => att[c].has(d)) : [...att[c]].filter(d => cand[d]);
        if (!out.length) break;
      }
      if (!out || !out.length) continue;
      const sameRow = cs.every(c => ((c / n) | 0) === ((cs[0] / n) | 0));
      const sameCol = cs.every(c => c % n === cs[0] % n);
      const sameReg = cs.every(c => p.reg[c] === p.reg[cs[0]]);
      let type = 'touch', level = cs.length <= 3 ? 2 : 3;
      if (u.kind === 'reg' && (sameRow || sameCol)) { type = sameRow ? 'regInRow' : 'regInCol'; level = 2; }
      else if (u.kind !== 'reg' && sameReg) { type = 'lineInReg'; level = 2; }
      const s = { type, level, unit: u, out, focus: cs, size: cs.length, other: sameRow ? (cs[0] / n) | 0 : sameCol ? cs[0] % n : p.reg[cs[0]] };
      if (!best || s.level < best.level || (s.level === best.level && s.size < best.size)) best = s;
    }
    if (best) return best;

    // k개 구역이 k개 줄 안에 갇힘 / k개 줄이 k개 구역 안에 갇힘
    const regs = open.filter(o => o.u.kind === 'reg');
    for (const dir of ['row', 'col']) for (const o of regs) {
      o[dir] = 0;
      for (const c of o.cs) o[dir] |= 1 << (dir === 'row' ? (c / n) | 0 : c % n);
    }
    const bits = x => { let k = 0; while (x) { x &= x - 1; k++; } return k; };
    const lines = open.filter(o => o.u.kind !== 'reg');
    for (const o of lines) { o.regs = 0; for (const c of o.cs) o.regs |= 1 << p.reg[c]; }
    for (let k = 2; k <= Math.min(5, regs.length - 1); k++) {
      const level = k === 2 ? 3 : k === 3 ? 4 : 5;
      for (const dir of ['row', 'col']) {
        const lineOf = dir === 'row' ? c => (c / n) | 0 : c => c % n;
        for (const set of subsets(regs.length, k)) {
          let m = 0; for (const i of set) m |= regs[i][dir];
          if (bits(m) !== k) continue;
          const ids = set.map(i => regs[i].u.i), out = [];
          for (let c = 0; c < n * n; c++) if (cand[c] && !on[c] && (m >> lineOf(c)) & 1 && !ids.includes(p.reg[c])) out.push(c);
          if (out.length) return { type: 'regsInLines', level, dir, regs: ids, out, focus: set.flatMap(i => regs[i].cs), k };
        }
        const ls = lines.filter(o => o.u.kind === dir);
        for (const set of subsets(ls.length, k)) {
          let m = 0; for (const i of set) m |= ls[i].regs;
          if (bits(m) !== k) continue;
          const ids = set.map(i => ls[i].u.i), out = [], rs = [];
          for (let g = 0; g < n; g++) if ((m >> g) & 1) rs.push(g);
          for (let c = 0; c < n * n; c++) if (cand[c] && !on[c] && (m >> p.reg[c]) & 1 && !ids.includes(lineOf(c))) out.push(c);
          if (out.length) return { type: 'linesInRegs', level, dir, regs: rs, out, focus: set.flatMap(i => ls[i].cs), k };
        }
      }
    }
    return null;
  }

  // 찍지 않고 끝까지 풀리는지, 얼마나 어려운지 잰다.
  function rate(p) {
    const N = p.n * p.n, cand = new Array(N).fill(true), on = new Array(N).fill(false), att = attacks(p);
    let max = 0, score = 0, placed = 0, steps = 0;
    while (placed < p.n) {
      const s = nextStep(p, cand, on);
      if (!s || s.type === 'broken') return { ok: false, max, score, placed };
      max = Math.max(max, s.level); steps++;
      score += [0, 1, 3, 7, 14, 25][s.level];
      if (s.place !== undefined) {
        on[s.place] = true; placed++;
        for (const d of att[s.place]) cand[d] = false;
      } else for (const d of s.out) cand[d] = false;
    }
    return { ok: true, max, score, steps, sol: Array.from({ length: p.n }, (_, r) => on.indexOf(true, r * p.n) - r * p.n) };
  }

  // 논리 풀이와 따로, 모든 경우를 훑어 정답을 센다. limit개를 찾으면 멈춘다.
  function solutions(p, limit = 2) {
    const n = p.n, out = [], cur = [];
    const ended = new Array(n + 1).fill(0);   // ended[r]: r번째 줄에 오기 전에 이미 끝난 구역들
    for (let g = 0; g < n; g++) for (let r = ((p.reg.lastIndexOf(g) / n) | 0) + 1; r <= n; r++) ended[r] |= 1 << g;
    (function go(r, cols, regs) {
      if (ended[r] & ~regs) return;           // 아무도 못 앉은 채 지나간 구역이 있으면 가망 없음
      if (r === n) { out.push(cur.slice()); return; }
      for (let c = 0; c < n && out.length < limit; c++) {
        const g = p.reg[r * n + c];
        if ((cols >> c) & 1 || (regs >> g) & 1 || (r && Math.abs(cur[r - 1] - c) < 2)) continue;
        cur[r] = c; go(r + 1, cols | (1 << c), regs | (1 << g));
      }
      cur.length = r;
    })(0, 0, 0);
    return out;
  }

  const api = { attacks, decode, encode, units, nextStep, rate, solutions };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
