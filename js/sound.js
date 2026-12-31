// 효과음은 모두 코드로 낸다. 배경음악은 js/music.js에 들어 있고, 처음 틀 때 불러온다.
window.Sound = (function () {
  let ac = null;
  const api = { on: true, music: true };
  function tone(f, at, len, vol, type, to) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
  }
  const S = {
    mark: () => tone(520, 0, 0.05, 0.05, 'square'),
    erase: () => tone(340, 0, 0.05, 0.04, 'square'),
    place: () => { tone(380, 0, 0.13, 0.16, 'sine', 900); tone(784, 0.09, 0.2, 0.09); },
    wrong: () => { tone(260, 0, 0.16, 0.14, 'sine', 120); tone(200, 0.15, 0.24, 0.14, 'sine', 80); },
    hint: () => { tone(880, 0, 0.12, 0.07); tone(1175, 0.09, 0.2, 0.07); },
    button: () => tone(600, 0, 0.06, 0.06),
    win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.3, 0.1)),
  };
  const wake = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running' && !document.hidden) ac.resume(); };
  api.play = name => { if (api.on) try { wake(); S[name](); } catch (e) { /* 소리가 안 나도 게임은 된다 */ } };

  // 배경음악. 앞뒤로 1초씩 덧댄 소리의 안쪽만 되풀이해서 이음새가 들리지 않는다
  let tune = null, vol = null, load = null, touched = false;
  const LEVEL = 0.32;
  const fetchTune = () => load = load || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/music.js'; s.onload = ok; s.onerror = no; document.head.append(s); })
    .then(() => { const b = Uint8Array.from(atob(MusicData.data), c => c.charCodeAt(0)); return new Promise((ok, no) => ac.decodeAudioData(b.buffer, ok, no)); });
  api.sync = () => { // 설정에 맞춰 음악을 켜거나 끈다. 브라우저 규칙 때문에 첫 누름 뒤에만 소리가 난다
    if (!touched) return;
    try {
      if (api.music) wake();
      if (vol) vol.gain.setTargetAtTime(api.music ? LEVEL : 0, ac.currentTime, 0.15);
      if (!api.music || tune) return;
      fetchTune().then(buf => {
        if (tune) return;
        tune = ac.createBufferSource(); vol = ac.createGain(); vol.gain.value = 0;
        tune.buffer = buf; tune.loop = true; tune.loopStart = 1; tune.loopEnd = 1 + MusicData.len;
        tune.connect(vol).connect(ac.destination); tune.start(0, 1); vol.gain.setTargetAtTime(api.music ? LEVEL : 0, ac.currentTime, 0.6);
      }).catch(() => { load = null; });
    } catch (e) { /* 음악이 없어도 게임은 된다 */ }
  };
  const first = () => { touched = true; api.sync(); };
  for (const t of ['pointerup', 'keydown']) window.addEventListener(t, first, { once: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
  api.state = () => ({ ac: ac && ac.state, playing: !!tune, level: vol ? vol.gain.value : 0, len: tune ? tune.buffer.duration : 0 });
  return api;
})();
