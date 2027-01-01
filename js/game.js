(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = () => { Sound.play('button'); fn(); }; return b; };

  // ── 그림 ───────────────────────────────────
  const pic = (src, cls) => { const e = el('img', cls); e.src = src; e.alt = ''; e.draggable = false; return e; };
  const icon = name => pic(`art/icon/${name}.webp`);
  function iconBtn(name, label, fn) { const b = btn('icon', undefined, fn); b.append(icon(name)); b.setAttribute('aria-label', label); b.title = label; return b; }

  // ── 저장 ───────────────────────────────────
  const KEY = 'eoinseom-sudoku';
  const S = { done: {}, prog: {}, daily: {}, set: { sound: true, music: true, free: false }, helped: false };
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k of ['done', 'prog', 'daily']) if (o[k] && typeof o[k] === 'object') S[k] = o[k];
    Object.assign(S.set, o.set); S.helped = !!o.helped; S.last = o.last;
    // 스테이지가 120개이던 때의 기록(s바다-번호)을 같은 퍼즐의 새 번호로 옮긴다
    const FIRST = [0, 10, 25, 40, 60, 80, 100], moved = k => { const m = /^s(\d)-(\d+)$/.exec(k || ''); return m ? 'n' + (Puzzles.was[FIRST[m[1]] + +m[2]] + 1) : k; };
    for (const b of [S.done, S.prog]) for (const k of Object.keys(b)) if (moved(k) !== k) { b[moved(k)] = b[k]; delete b[k]; }
    S.last = moved(S.last);
  } catch (e) { /* 저장이 깨졌으면 처음부터 */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 저장할 수 없는 브라우저 */ } };

  // ── 말 다듬기 ───────────────────────────────
  const josa = (w, pair) => { const [a, b] = pair.split('/'), c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  const fmt = s => `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`;
  const kst = () => new Date(Date.now() + 9 * 3600e3);
  const dayNo = () => Math.floor((Date.now() + 9 * 3600e3) / 864e5);
  const dayKey = n => new Date(n * 864e5).toISOString().slice(0, 10);

  // ── 배경: 바다마다 다른 그림. 오늘의 퍼즐은 요일마다 바뀐다
  const sea = z => { document.documentElement.dataset.sea = z; };

  // ── 구역마다 멤버 정하기 ─────────────────────────
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const dist = (a, b) => { const [x, y] = [rgb(a), rgb(b)]; return Math.sqrt(2 * (x[0] - y[0]) ** 2 + 4 * (x[1] - y[1]) ** 2 + 3 * (x[2] - y[2]) ** 2); };
  const DIST = Members.map(a => Members.map(b => dist(a.color, b.color)));
  function cast(p, key) { // 맞닿은 구역끼리 색이 헷갈리지 않는 조합을 고른다. 같은 퍼즐이면 늘 같다
    let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const rnd = () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    const n = p.n, pairs = new Set();
    for (let c = 0; c < n * n; c++) for (const d of [c % n < n - 1 ? c + 1 : c, c + n < n * n ? c + n : c])
      if (p.reg[c] !== p.reg[d]) pairs.add(Math.min(p.reg[c], p.reg[d]) * 20 + Math.max(p.reg[c], p.reg[d]));
    let best = null, bs = -1;
    for (let t = 0; t < 150; t++) {
      const a = Members.map(m => m.id);
      for (let i = 11; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
      let s = Infinity; for (const q of pairs) s = Math.min(s, DIST[a[(q / 20) | 0]][a[q % 20]]);
      if (s > bs) { bs = s; best = a.slice(0, n); }
    }
    return best.map(i => Members[i]);
  }

  // ── 게임 상태 ───────────────────────────────
  let G = null;
  const stageKey = i => 'n' + (i + 1);
  const seaOf = i => { const b = Math.floor(i / 10); return (b + 1) * 10 >= Puzzles.stages.length ? 6 : b % 7; };   // 10개마다 다음 바다로. 맨 끝은 어인섬

  function open(key, code, zone, name) {
    const p = Logic.decode(code), N = p.n * p.n, old = S.prog[key];
    G = { key, p, name, zone, mem: cast(p, key), mark: new Array(N).fill(false), on: new Array(N).fill(false), bad: new Array(N).fill(false),
      hist: [], air: 3, wrong: 0, hints: 0, t: 0, over: false, hint: null, refill: false, cur: 0, free: S.set.free };
    if (old && old.n === p.n) {
      for (const k of ['mark', 'on', 'bad']) for (const c of old[k]) if (c < N) G[k][c] = true;
      for (const k of ['air', 'wrong', 'hints', 't', 'refill']) G[k] = old[k];
      if (!S.set.free) G.on = G.on.map((v, c) => v && isSol(c));   // 산소 방식으로 바꿨다면 틀린 자리는 비운다
    }
    $('zoneName').textContent = zone; $('stageName').textContent = name;
    show('game'); build(); draw();
    note(G.free ? '틀려도 괜찮아요. 빨간 칸은 서로 부딪힌 자리예요.' : '한 번 누르면 X, 두 번 누르면 멤버가 앉아요.');
    if (!S.helped) { S.helped = true; save(); help(); }
    drown();   // 산소가 떨어진 채로 나갔다 오면 그 창부터
  }
  const openStage = i => { G = null; sea(seaOf(i)); open(stageKey(i), Puzzles.stages[i], Zones[seaOf(i)], `${i + 1}번`); G.i = i; S.last = G.key; save(); };
  function openDaily() {
    const d = dayNo(), k = dayKey(d); sea((d + 3) % 7);
    open('d' + k, Puzzles.daily[(d + 3) % Puzzles.daily.length], '오늘의 퍼즐', `${+k.slice(5, 7)}월 ${+k.slice(8)}일`); G.day = k;
  }
  const isSol = c => G.p.sol[(c / G.p.n) | 0] === c % G.p.n;
  const list = a => a.reduce((o, v, i) => (v && o.push(i), o), []);
  function keep() {
    if (!G || G.over) return;
    S.prog[G.key] = { n: G.p.n, mark: list(G.mark), on: list(G.on), bad: list(G.bad), air: G.air, wrong: G.wrong, hints: G.hints, t: G.t, refill: G.refill, at: Date.now() };
    const ks = Object.keys(S.prog);
    if (ks.length > 30) delete S.prog[ks.sort((a, b) => S.prog[a].at - S.prog[b].at)[0]];
    save();
  }
  const rivals = c => list(G.on).filter(d => d !== c && Logic.attacks(G.p)[d].has(c));

  // ── 판 그리기 ───────────────────────────────
  let cells = [];
  function build() {
    const { n, reg } = G.p, b = $('board'); b.textContent = ''; b.style.setProperty('--n', n); cells = [];
    for (let r = 0; r < n; r++) {
      const row = el('div', 'row'); row.setAttribute('role', 'row');
      for (let k = 0; k < n; k++) {
        const c = r * n + k, e = el('div', 'cell'); e.dataset.c = c; e.setAttribute('role', 'gridcell');
        e.style.setProperty('--c', G.mem[reg[c]].color);
        e.append(el('i')); row.append(e); cells.push(e);
      }
      b.append(row);
    }
    b.append(el('div', 'lines')); layout();
    const ro = $('roster'); ro.textContent = '';
    G.mem.forEach((m, g) => {
      const e = el('button', 'who'); e.type = 'button'; e.style.setProperty('--c', m.color); e.title = m.name + ' 구역';
      e.append(pic(m.pic), el('span', '', m.name));
      e.onclick = () => { cells.forEach((x, c) => { if (G.p.reg[c] === g) pop(x, 'glow'); }); };
      ro.append(e);
    });
  }
  // 칸 크기를 화면 픽셀에 딱 맞추고, 모든 칸 사이에 같은 굵기의 선을 긋는다. 구역은 색으로만 나눈다
  function layout() {
    if (!G) return;
    const { n } = G.p, b = $('board'), box = b.lastChild, d = window.devicePixelRatio || 1;
    b.style.width = b.style.height = '';
    const cell = Math.floor(b.getBoundingClientRect().width * d / n) / d, size = cell * n;
    b.style.width = b.style.height = size + 'px';
    const w = Math.max(1, Math.round(d)) / d, mid = Math.floor(w * d / 2) / d;
    b.style.setProperty('--edge', w + 'px');
    box.textContent = '';
    const line = (x, y, w, h) => { const e = el('i'); e.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; box.append(e); };
    for (let i = 1; i < n; i++) { line(i * cell - mid, 0, w, size); line(0, i * cell - mid, size, w); }
  }
  window.addEventListener('resize', layout);
  function pop(e, cls) { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); setTimeout(() => e.classList.remove(cls), 700); }

  function draw() {
    if (!G) return;
    const { p } = G, n = p.n, h = G.hint;
    $('board').classList.toggle('hinting', !!h);
    cells.forEach((e, c) => {
      const on = G.on[c], st = on ? 'on' : G.bad[c] ? 'bad' : G.mark[c] ? 'mark' : '';
      if (e.dataset.st !== st) {
        e.dataset.st = st;
        const i = e.firstChild; i.textContent = '';
        if (on) i.append(pic(G.mem[p.reg[c]].pic));
      }
      e.classList.toggle('clash', on && rivals(c).length > 0);
      e.classList.toggle('focus', !!h && h.focus.includes(c));
      e.classList.toggle('out', !!h && (h.out || []).includes(c));
      e.classList.toggle('cur', !!G.kb && G.cur === c);
      e.tabIndex = G.cur === c ? 0 : -1;
      e.setAttribute('aria-label', `${((c / n) | 0) + 1}줄 ${c % n + 1}칸, ${G.mem[p.reg[c]].name} 구역, ${{ on: '앉음', bad: '틀린 자리', mark: 'X 표시', '': '비어 있음' }[st]}`);
    });
    [...$('roster').children].forEach((e, g) => e.classList.toggle('sat', G.on.some((v, c) => v && p.reg[c] === g)));
    const air = $('air'); air.textContent = '';
    if (G.free) air.append(el('span', 'free', '산소 걱정 없이'));
    else {
      for (let i = 0; i < 3; i++) air.append(el('b', i < G.air ? 'full' : ''));
      air.setAttribute('role', 'img'); air.setAttribute('aria-label', `산소 ${G.air}개 남음`);
    }
    $('clock').textContent = fmt(G.t);
    undoBtn.disabled = !G.hist.length;
    hintBtn.lastChild.textContent = `힌트 ${hintsLeft()}`; hintBtn.classList.toggle('empty', !hintsLeft()); hintBtn.setAttribute('aria-label', `힌트, ${hintsLeft()}번 남음`);
  }

  let noteTimer;
  function note(text, cls, actions) {
    const e = $('note'); clearTimeout(noteTimer); e.className = 'note ' + (cls || ''); e.textContent = '';
    if (!text) return;
    e.append(pic(`art/shark/${{ warn: 'gasp', tip: 'point', yay: 'cheer' }[cls] || 'think'}.webp`, 'guide'), el('p', '', text));
    if (actions) { const d = el('div', 'acts'); d.append(...actions); e.append(d); }
  }

  // ── 두기 ───────────────────────────────────
  const push = () => { G.hist.push({ mark: G.mark.slice(), on: G.on.slice() }); if (G.hist.length > 200) G.hist.shift(); };
  const clearHint = () => { if (G.hint) { G.hint = null; note(''); } };
  const locked = c => G.on[c] || G.bad[c];

  function place(c) {
    if (G.over || G.on[c]) return;
    clearHint();
    if (!G.free) {
      if (G.bad[c] || G.air <= 0) return;
      if (!isSol(c)) {   // 앉은 멤버와 겹치는 자리도 똑같이 틀린 자리다
        const n = G.p.n, riv = rivals(c), d = riv[0];
        const why = !riv.length ? `여기는 ${G.mem[G.p.reg[c]].name} 자리가 아니에요`
          : `${josa(G.mem[G.p.reg[d]].name, '과/와')} ${G.p.reg[c] === G.p.reg[d] ? '같은 구역이에요' : ((c / n) | 0) === ((d / n) | 0) ? '같은 가로줄이에요' : c % n === d % n ? '같은 세로줄이에요' : '바로 닿는 자리예요'}`;
        G.air--; G.wrong++; G.bad[c] = true; G.mark[c] = false;
        Sound.play('wrong'); draw(); [c, ...riv].forEach(x => pop(cells[x], 'shake')); pop($('air'), 'shake');
        note(`${why}. 산소가 하나 줄었어요.`, 'warn'); keep();
        if (G.air <= 0) setTimeout(drown, 650);
        return;
      }
    }
    push(); G.mark[c] = false; G.on[c] = true;
    Sound.play('place'); draw(); pop(cells[c], 'plop'); keep();
    const left = G.p.n - list(G.on).length;
    if (list(G.on).every(isSol) && !left) return win();
    const hit = rivals(c)[0];
    if (hit !== undefined && left > 0) return note(`${josa(G.mem[G.p.reg[c]].name, '이/가')} ${josa(G.mem[G.p.reg[hit]].name, '과/와')} 부딪혀요. 둘 중 한 명은 자리를 옮겨야 해요.`, 'warn');
    note(left > 0 ? `${josa(G.mem[G.p.reg[c]].name, '이/가')} 앉았어요. ${left}명 남았어요.` : '다 앉았는데 부딪힌 자리가 있어요. 빨간 칸을 살펴봐요.');
  }
  function lift(c) { push(); G.on[c] = false; Sound.play('erase'); draw(); keep(); }
  function setMark(c, v) { if (locked(c) || G.mark[c] === v) return false; G.mark[c] = v; return true; }
  function undo() {
    if (!G || G.over || !G.hist.length) return;
    clearHint(); const h = G.hist.pop(); G.mark = h.mark.map((v, c) => v && !G.bad[c]); G.on = h.on; draw(); keep();
  }
  function restart() {
    if (!G) return;
    const N = G.p.n ** 2;
    for (const k of ['mark', 'on', 'bad']) G[k] = new Array(N).fill(false);
    Object.assign(G, { hist: [], air: 3, wrong: 0, hints: 0, t: 0, over: false, hint: null, asked: null, refill: false, free: S.set.free });
    delete S.prog[G.key]; save(); draw(); note('처음부터 다시 시작해요.');
  }

  // 손가락과 마우스: 한 번 X, 두 번 멤버, 끌면 X를 이어서 긋는다
  const board = $('board');
  let drag = null, last = { c: -1, t: 0 };
  board.addEventListener('contextmenu', e => e.preventDefault());
  board.addEventListener('pointerdown', e => {
    const t = e.target.closest('.cell'); if (!t || !G || G.over || !$('modal').hidden) return;
    const c = +t.dataset.c, now = performance.now(); e.preventDefault(); G.kb = false; G.cur = c;
    if (e.button === 2) { last.c = -1; return G.on[c] ? (G.free && lift(c)) : place(c); }
    if (e.button !== 0) return;
    if (last.c === c && now - last.t < 380) { // 두 번 누름: 첫 번째에 그은 X를 물리고 앉힌다
      const back = last.undo; last = { c: -1, t: 0 }; drag = null;
      if (back) { const h = G.hist.pop(); if (h) G.mark = h.mark; }
      if (!last.lifted && !G.on[c]) place(c);
      return;
    }
    clearHint();
    if (G.on[c]) {
      if (G.free) { lift(c); last = { c: -1, t: 0 }; } else { pop(cells[c], 'plop'); last = { c: -1, t: 0 }; }
      return;
    }
    const v = !G.mark[c]; push();
    const did = setMark(c, v);
    if (!did) G.hist.pop();
    drag = { v, c, pushed: did, id: e.pointerId, x: e.clientX, y: e.clientY }; last = { c, t: now, undo: did };
    if (did) Sound.play(v ? 'mark' : 'erase');
    draw();
  });
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || !G) return;
    // 빠르게 끌어도 칸을 건너뛰지 않게 지나온 길을 촘촘히 훑는다
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, step = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 10));
    for (let i = 1; i <= step && drag; i++) paint(drag.x + dx * i / step, drag.y + dy * i / step);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  function paint(x, y) {
    const t = document.elementFromPoint(x, y), k = t && t.closest && t.closest('.cell'); if (!k) return;
    const c = +k.dataset.c; if (c === drag.c) return;
    drag.c = c; last.c = -1;
    if (!drag.pushed) { push(); drag.pushed = true; if (!setMark(c, drag.v)) { G.hist.pop(); drag.pushed = false; return; } }
    else if (!setMark(c, drag.v)) return;
    Sound.play(drag.v ? 'mark' : 'erase'); draw();
  }
  const drop = () => { if (drag) { drag = null; keep(); } };
  window.addEventListener('pointerup', drop); window.addEventListener('pointercancel', drop);

  window.addEventListener('keydown', e => {
    if (!$('modal').hidden) { if (e.key === 'Escape' && !$('mClose').hidden) closeModal(); return; }
    if ($('game').hidden || !G || G.over || e.altKey) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); return undo(); }
    if (e.ctrlKey || e.metaKey) return;
    const n = G.p.n, r = (G.cur / n) | 0, k = G.cur % n, mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (mv) { G.cur = Math.min(n - 1, Math.max(0, r + mv[0])) * n + Math.min(n - 1, Math.max(0, k + mv[1])); G.kb = true; draw(); cells[G.cur].focus({ preventScroll: true }); e.preventDefault(); return; }
    if (e.code === 'KeyZ') return undo();
    if (e.code === 'KeyH') return hint();
    if (e.target.closest('button')) return;
    if (e.code === 'KeyX' || e.key === ' ') { e.preventDefault(); clearHint(); push(); if (!setMark(G.cur, !G.mark[G.cur])) G.hist.pop(); else Sound.play('mark'); draw(); keep(); }
    if (e.key === 'Enter') { e.preventDefault(); if (G.on[G.cur]) { if (G.free) lift(G.cur); } else place(G.cur); }
  });

  // ── 힌트: 정답 대신 "왜 그런지"를 알려 준다 ─────────────
  const lineName = (dir, i) => `${dir === 'row' ? '위' : '왼쪽'}에서 ${i + 1}번째 ${dir === 'row' ? '가로줄' : '세로줄'}`;
  const unitName = u => u.kind === 'reg' ? `${G.mem[u.i].name} 구역` : lineName(u.kind, u.i);
  function explain(s) {
    const out = '빨갛게 표시한 칸';
    switch (s.type) {
      case 'single': return `${unitName(s.unit)}에는 앉을 수 있는 칸이 하나만 남았어요.`;
      case 'regInRow': return `${josa(G.mem[s.unit.i].name, '은/는')} ${lineName('row', s.other)}에만 앉을 수 있어요. 그래서 ${out}은 비워 둬야 해요.`;
      case 'regInCol': return `${josa(G.mem[s.unit.i].name, '은/는')} ${lineName('col', s.other)}에만 앉을 수 있어요. 그래서 ${out}은 비워 둬야 해요.`;
      case 'lineInReg': return `${lineName(s.unit.kind, s.unit.i)}에 남은 칸은 모두 ${G.mem[s.other].name} 구역이에요. 이 구역의 다른 칸에는 앉을 수 없어요.`;
      case 'touch': return `${unitName(s.unit)}에서는 노란 테두리 중 한 곳에 꼭 앉아야 해요. 어디에 앉아도 ${out}과 부딪혀요.`;
      case 'regsInLines': return `${s.regs.map(g => G.mem[g].name).join(', ')} ${s.k}명은 같은 ${s.dir === 'row' ? '가로줄' : '세로줄'} ${s.k}개 안에만 앉을 수 있어요. 이 줄에 다른 멤버는 못 앉아요.`;
      case 'linesInRegs': return `노란 테두리가 있는 ${s.dir === 'row' ? '가로줄' : '세로줄'} ${s.k}개는 ${s.regs.map(g => G.mem[g].name).join(', ')}만 채울 수 있어요. 그러니 이 멤버들은 다른 ${s.dir === 'row' ? '가로줄' : '세로줄'}에 앉을 수 없어요.`;
    }
  }
  function findHint() {
    const N = G.p.n ** 2, bad = list(G.mark).filter(isSol), wrong = list(G.on).filter(c => !isSol(c));
    if (wrong.length) return { focus: [wrong[0]], text: `${josa(G.mem[G.p.reg[wrong[0]]].name, '이/가')} 앉은 자리가 맞지 않아요.`, act: '일으키기', run: () => { G.on[wrong[0]] = false; } };
    if (bad.length) return { focus: [bad[0]], text: '이 칸의 X는 잘못 그었어요. 다시 살펴봐요.', act: 'X 지우기', run: () => { G.mark[bad[0]] = false; } };
    const cand = Array.from({ length: N }, (_, c) => !G.on[c] && !G.mark[c] && !G.bad[c] && !rivals(c).length);   // 이미 앉은 멤버와 부딪히는 칸은 뻔하니 힌트로 쓰지 않는다
    const s = Logic.nextStep(G.p, cand, G.on);
    if (!s || s.type === 'broken') { const c = G.p.sol.map((k, r) => r * G.p.n + k).find(c => !G.on[c]); return { focus: [c], text: `${josa(G.mem[G.p.reg[c]].name, '은/는')} 여기에 앉아요.`, act: '앉히기', cell: c }; }
    if (s.place !== undefined) return { focus: [s.place], text: explain(s), act: '앉히기', cell: s.place };
    return { focus: s.focus, out: s.out, text: explain(s), act: 'X 긋기', run: () => { s.out.forEach(c => { G.mark[c] = true; }); } };
  }
  const HINTS = 3;   // 한 판에 쓸 수 있는 힌트. '다시'를 누르면 산소와 함께 다시 채워진다
  const hintsLeft = () => Math.max(0, HINTS - G.hints);
  function hint() {
    if (!G || G.over || G.hint) return;
    const now = JSON.stringify([G.mark, G.on, G.bad]), again = G.asked === now;   // 판이 그대로면 같은 힌트이므로 횟수를 쓰지 않는다
    if (!again && !hintsLeft()) { note(`이 판의 힌트 ${HINTS}번을 모두 썼어요. 이제 직접 찾아봐요!`); return; }
    G.hint = findHint(); G.asked = now; if (!again) G.hints++; Sound.play('hint'); draw(); keep();
    const h = G.hint;
    note(h.text, 'tip', [
      btn('btn gold small', h.act, () => { G.hint = null; if (h.cell !== undefined) place(h.cell); else { push(); h.run(); note('좋아요. 이어서 찾아봐요.'); draw(); keep(); } }),
      btn('btn cream small', '직접 할게요', () => { clearHint(); draw(); }),
    ]);
  }

  // ── 끝 ────────────────────────────────────
  const starsOf = g => g.free || g.refill ? 1 : g.wrong + g.hints === 0 ? 3 : g.wrong + g.hints <= 2 ? 2 : 1;
  const starRow = n => { const e = el('div', 'stars'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', `별 ${n}개`); for (let i = 0; i < 3; i++) e.append(el('b', i < n ? 'full' : '')); return e; };

  function streak() { let n = dayNo(), k = 0; if (!S.daily[dayKey(n)]) n--; while (S.daily[dayKey(n)]) { k++; n--; } return k; }
  const nextOpen = () => { // 마지막으로 하던 스테이지부터 찾고, 끝까지 없으면 처음으로 돌아간다
    const n = Puzzles.stages.length, at = Math.max(0, (parseInt((S.last || '').slice(1), 10) || 1) - 1);
    for (let k = 0; k < n; k++) if (!S.done[stageKey((at + k) % n)]) return (at + k) % n;
    return null;
  };
  // 앞 스테이지를 깨야 다음이 열린다. 전에 골라서 하던 판은 이어서 할 수 있게 열어 둔다
  const unlocked = i => i === 0 || !!S.done[stageKey(i)] || !!S.done[stageKey(i - 1)] || !!S.prog[stageKey(i)] || i === nextOpen();

  function win() {
    const g = G; g.over = true; clearHint();
    const star = starsOf(g), book = g.day ? S.daily : S.done, k = g.day || g.key, old = book[k];
    const best = !old || g.t < old.t;
    book[k] = { star: Math.max(star, old ? old.star : 0), t: best ? g.t : old.t };
    delete S.prog[g.key]; save();
    note('모두 제자리에 앉았어요!', 'yay'); Sound.play('win');
    list(g.on).forEach((c, i) => setTimeout(() => { if (G !== g) return; cells[c].querySelector('img').src = g.mem[g.p.reg[c]].joy; pop(cells[c], 'plop'); }, i * 90));
    setTimeout(() => {
      if (G !== g) return;
      const d = el('div', 'win'), row = el('div', 'party');
      g.mem.forEach((m, i) => { const im = pic(m.joy); im.alt = m.name; im.style.animationDelay = `${i * 0.09}s`; row.append(im); });
      d.append(row, starRow(star));
      const line = [`걸린 시간 ${fmt(g.t)}`]; if (old) line.push(best ? '가장 빠른 기록이에요!' : `최고 기록 ${fmt(old.t)}`);
      d.append(el('p', 'lead', line.join(' · ')));
      if (star < 3) d.append(el('p', 'dim', g.free ? '산소 걱정 없이 하면 별은 하나예요.' : g.refill ? '산소를 채우고 이어서 했으면 별은 하나예요.' : '실수와 힌트가 없으면 별 셋이에요.'));
      const acts = el('div', 'acts');
      if (g.day) {
        d.append(el('p', 'dim', `오늘의 퍼즐 ${streak()}일 연속`));
        acts.append(btn('btn gold', '결과 복사하기', async () => {
          const text = `어인섬 스도쿠 ${g.name}\n${'★'.repeat(star)}${'☆'.repeat(3 - star)} ${fmt(g.t)} · ${streak()}일 연속`;
          let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { const a = el('textarea'); a.value = text; document.body.append(a); a.select(); ok = document.execCommand('copy'); a.remove(); }
          acts.firstChild.textContent = ok ? '복사했어요' : '복사하지 못했어요';
        }), btn('btn wood', '첫 화면으로', home));
      } else {
        const nx = g.i + 1;
        if (nx < Puzzles.stages.length) acts.append(btn('btn gold', seaOf(nx) === seaOf(g.i) ? '다음 스테이지' : `다음 바다: ${Zones[seaOf(nx)]}`, () => { onClose = null; closeModal(); openStage(nx); }));
        else acts.append(btn('btn gold', '첫 화면으로', home));
        acts.append(btn('btn wood', '다시 하기', () => { onClose = null; closeModal(); openStage(g.i); }));
      }
      d.append(acts); modal(g.day ? '오늘도 모두 만났어요' : '모두 제자리에!', d, home);
    }, 900 + g.p.n * 60);
  }
  function drown() {
    if (!G || G.over || G.free || G.air > 0) return;
    const d = el('div', 'win'), acts = el('div', 'acts');
    d.append(pic('art/shark/gasp.webp', 'shark'), el('p', 'lead', '산소를 다 썼어요.'), el('p', '', '물 위에서 숨을 고르고 이어서 하거나, 처음부터 다시 할 수 있어요.'));
    acts.append(btn('btn gold', '산소 채우고 이어서', () => { G.air = 3; G.refill = true; closeModal(); draw(); keep(); note('산소를 채웠어요. 빨간 X는 틀린 자리예요.'); }),
      btn('btn wood', '처음부터 다시', () => { closeModal(); restart(); }));
    d.append(acts, el('p', 'dim', '이어서 하면 별은 하나만 받아요.'));
    modal('숨이 찼어요', d, null);
  }

  // ── 창 ────────────────────────────────────
  let onClose = null, before = null;
  function modal(title, body, close) { // close가 null이면 닫기 단추가 없다
    if ($('modal').hidden) before = document.activeElement;
    $('mTitle').textContent = title; $('mBody').textContent = ''; $('mBody').append(body); $('mBody').scrollTop = 0;
    onClose = close || null; $('mClose').hidden = close === null; $('modal').hidden = false;
    ($('mBody').querySelector('.btn') || $('mClose')).focus({ preventScroll: true });
  }
  function closeModal() { $('modal').hidden = true; const f = onClose; onClose = null; if (f) f(); if (before && before.isConnected) before.focus({ preventScroll: true }); }
  $('mClose').onclick = () => { Sound.play('button'); closeModal(); };
  $('modal').addEventListener('pointerdown', e => { if (e.target === $('modal') && !$('mClose').hidden) closeModal(); });
  $('modal').addEventListener('keydown', e => { // 초점이 창 밖으로 나가지 않게
    if (e.key !== 'Tab') return;
    const f = [...$('modal').querySelectorAll('button, input')].filter(x => !x.hidden && !x.disabled), i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  });

  function map(tab) { // 100개씩 나눠 보여 주고, 10개 묶음마다 한 단락
    const d = el('div', 'map'), nx = nextOpen(), all = Puzzles.stages, now = typeof tab === 'number' ? tab : Math.floor((nx === null ? 0 : nx) / 100);
    const tabs = el('div', 'tabs');
    for (let t = 0; t * 100 < all.length; t++) {
      const b = btn('tab', `${t * 100 + 1}~${Math.min(all.length, t * 100 + 100)}`, () => map(t)); b.setAttribute('aria-pressed', t === now); tabs.append(b);
    }
    d.append(tabs, el('p', 'dim', '한 스테이지를 깨면 다음 스테이지가 열려요. 깬 스테이지는 다시 할 수 있어요.'));
    for (let a = now * 100; a < Math.min(all.length, now * 100 + 100); a += 10) {
      const ids = all.slice(a, a + 10).map((_, k) => a + k), size = ids.map(i => all[i].split('|')[1].length);
      const h = el('h3'); h.append(el('span', '', Zones[seaOf(a)]), el('small', '', `멤버 ${Math.min(...size)}~${Math.max(...size)}명`), el('em', '', `${ids.filter(i => S.done[stageKey(i)]).length} / ${ids.length}`));
      const g = el('div', 'grid');
      for (const i of ids) {
        const k = stageKey(i), r = S.done[k], b = btn('stage' + (r ? ' done' : '') + (nx === i ? ' next' : ''), String(i + 1), () => { onClose = null; closeModal(); openStage(i); });
        b.setAttribute('aria-label', `${i + 1}번${r ? `, 별 ${r.star}개` : S.prog[k] ? ', 하는 중' : unlocked(i) ? '' : ', 아직 잠김'}`); b.disabled = !unlocked(i);
        b.append(r ? starRow(r.star) : el('small', '', S.prog[k] ? '하는 중' : '')); g.append(b);
      }
      d.append(h, g);
    }
    modal('스테이지 보기', d, undefined);
    const t = d.querySelector('.next') || tabs.children[now]; if (typeof tab === 'number') tabs.children[now].focus({ preventScroll: true }); else { t.scrollIntoView({ block: 'center' }); t.focus({ preventScroll: true }); }
  }

  function mini(n, reg, marks) { // 설명용 작은 판
    const col = { a: 1, b: 9, c: 3, d: 4 }, b = el('div', 'mini'); b.style.setProperty('--n', n);
    [...reg].forEach((g, c) => { const e = el('span'); e.style.background = Members[col[g]].color; const m = marks[c]; if (m === 'o') e.append(pic(Members[col[g]].pic)); else if (m === 'x') e.className = 'no'; b.append(e); });
    return b;
  }
  function help() {
    const d = el('div', 'help');
    const add = (pic, t, s) => { const r = el('div', 'rule'), w = el('div'); w.append(el('b', '', t), el('p', '', s)); r.append(pic, w); d.append(r); };
    add(mini(4, 'aabbaabbccddccdd', { 4: 'x', 5: 'o', 6: 'x', 7: 'x', 1: 'x', 9: 'x', 13: 'x' }), '한 줄에 한 명', '가로줄과 세로줄마다 멤버가 딱 한 명씩 앉아요.');
    add(mini(4, 'aaabacbbccbdcddd', { 0: 'x', 1: 'o', 2: 'x', 4: 'x' }), '한 색에 한 명', '색 구역마다 주인이 정해져 있어요. 자기 구역에 한 명만 앉아요.');
    add(mini(4, 'aabbaabbccddccdd', { 0: 'x', 1: 'x', 2: 'x', 4: 'x', 5: 'o', 6: 'x', 8: 'x', 9: 'x', 10: 'x' }), '서로 닿지 않게', '옆자리는 물론 대각선으로도 붙어 앉을 수 없어요.');
    const ul = el('ul');
    ['한 번 누르기: 못 앉는 칸에 X 긋기', '두 번 누르기(또는 오른쪽 단추): 멤버 앉히기', '누른 채 끌기: X 여러 칸 긋기', '틀린 자리에 앉히거나 다른 멤버와 겹치면 산소가 하나 줄어요. 산소는 세 개예요.', '모든 퍼즐은 찍지 않고 풀 수 있어요. 막히면 힌트가 이유를 알려 줘요. 힌트는 한 판에 세 번이에요.'].forEach(t => ul.append(el('li', '', t)));
    d.append(ul); const a = el('div', 'acts'); a.append(btn('btn gold', '알겠어요', closeModal)); d.append(a);
    modal('하는 법', d, undefined);
  }

  function settings() {
    const d = el('div', 'set');
    const sw = (k, t, s, after) => { const l = el('label'), i = el('input'), w = el('span'); i.type = 'checkbox'; i.checked = S.set[k]; w.append(el('b', '', t), el('small', '', s)); l.append(w, i, el('i')); i.onchange = () => { S.set[k] = i.checked; if (after) after(); save(); Sound.play('button'); draw(); }; d.append(l); };
    sw('sound', '효과음', '누를 때와 앉힐 때 소리가 나요', syncSound);
    sw('music', '배경음악', '느긋한 음악이 계속 흘러요', syncSound);
    sw('free', '산소 걱정 없이', '틀려도 산소가 줄지 않아요. 별은 하나만 받고, 다음 판부터 바뀌어요');
    const a = el('div', 'acts'); a.append(btn('btn wood', '하는 법', help)); 
    const wipe = btn('btn cream', '기록 지우기', () => {
      if (!wipe.dataset.sure) { wipe.dataset.sure = 1; wipe.textContent = '정말 모두 지울까요?'; return; }
      S.done = {}; S.prog = {}; S.daily = {}; S.last = undefined; save(); if (G) { G.over = true; } onClose = null; closeModal(); home();
    });
    a.append(wipe); d.append(a, el('p', 'dim', '어인섬을 좋아하는 마음으로 만든 비공식 팬게임이에요. 기록은 지금 쓰는 브라우저에만 저장돼요.'));
    modal('설정', d, undefined);
  }

  // ── 화면 바꾸기 ───────────────────────────────
  function show(id) { $('home').hidden = id !== 'home'; $('game').hidden = id !== 'game'; document.documentElement.dataset.screen = id; }
  function home() {
    keep(); G = null; onClose = null; $('modal').hidden = true; sea('home'); show('home');
    const nx = nextOpen(), k = dayKey(dayNo()), dd = S.daily[k], p = $('goPlay'), q = $('goDaily');
    p.textContent = ''; q.textContent = '';
    p.append(el('b', '', nx !== null && S.last ? '이어서 하기' : nx !== null ? '시작하기' : '처음부터 다시 보기'), el('small', '', nx !== null ? `${Zones[seaOf(nx)]} ${nx + 1}번` : '모든 스테이지를 끝냈어요'));
    p.onclick = () => { Sound.play('button'); if (nx !== null) openStage(nx); else map(); };
    const w = el('span'); w.append(el('b', '', '오늘의 퍼즐'), el('small', '', dd ? `오늘 완료 ${fmt(dd.t)} · ${streak()}일 연속` : `${+k.slice(5, 7)}월 ${+k.slice(8)}일${streak() ? ` · ${streak()}일 연속` : ''}`));
    q.append(icon(dd ? 'check' : 'cal'), w);
    q.onclick = () => { Sound.play('button'); openDaily(); };
  }
  const soundBtns = [];
  const loud = () => S.set.sound || S.set.music;
  function syncSound() {
    Sound.on = S.set.sound; Sound.music = S.set.music; Sound.sync();
    soundBtns.forEach(b => { b.replaceChildren(icon(loud() ? 'sound' : 'mute')); const t = loud() ? '소리 끄기' : '소리 켜기'; b.setAttribute('aria-label', t); b.title = t; });
  }
  for (const id of ['homeNav', 'gameNav']) { // 소리 단추는 효과음과 음악을 함께 켜고 끈다. 따로 고르는 것은 설정에서
    const s = iconBtn('sound', '소리', () => { S.set.sound = S.set.music = !loud(); syncSound(); save(); Sound.play('button'); }); soundBtns.push(s);
    $(id).append(iconBtn('help', '하는 법', help), s, iconBtn('gear', '설정', settings));
  }
  syncSound();
  $('back').append(icon('back')); $('back').onclick = () => { Sound.play('button'); home(); };
  $('goMap').onclick = () => { Sound.play('button'); map(); };
  const tool = (ic, t, fn) => { const b = btn('btn tool', undefined, fn); b.append(icon(ic), el('span', '', t)); $('tools').append(b); return b; };
  const undoBtn = tool('undo', '되돌리기', undo);
  const hintBtn = tool('bulb', '힌트', hint); hintBtn.classList.add('gold');
  tool('reset', '다시', () => {
    if (!G || G.over) return;
    const d = el('div', 'win'), a = el('div', 'acts'); d.append(el('p', '', '지금까지 놓은 것을 모두 치우고 처음부터 해요.'));
    a.append(btn('btn gold', '다시 하기', () => { closeModal(); restart(); }), btn('btn wood', '그만두기', closeModal)); d.append(a); modal('처음부터 다시 할까요?', d, undefined);
  });

  Members.forEach((m, i) => {
    const b = el('button', 'mate'); b.type = 'button'; b.setAttribute('aria-label', m.name); b.style.setProperty('--i', i);
    const im = pic(m.pic); let back; b.append(im, el('span', '', m.name));
    b.onclick = () => { Sound.play('place'); im.src = m.joy; pop(b, 'hop'); clearTimeout(back); back = setTimeout(() => { im.src = m.pic; }, 1100); }; $('crew').append(b);
    new Image().src = m.joy;
  });

  setInterval(() => { if (G && !G.over && !document.hidden && $('modal').hidden && !$('game').hidden) { G.t++; $('clock').textContent = fmt(G.t); if (G.t % 10 === 0) keep(); } }, 1000);
  window.addEventListener('pagehide', keep);
  home();
})();
