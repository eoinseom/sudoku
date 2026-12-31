// 멤버 순서는 art/tube(평소), art/joy(기쁨)의 번호와 같다. color는 판에서 그 멤버 구역의 색.
window.Members = [
  { name: '두치와뿌꾸', color: '#7f97e0' },
  { name: '설레랑', color: '#ffac52' },
  { name: '차쯔키', color: '#74d39a' },
  { name: '최은뽀', color: '#ffe262' },
  { name: '하나나', color: '#ffb9d3' },
  { name: '사과몽', color: '#f0696d' },
  { name: '매지', color: '#b58a6b' },
  { name: '하루비', color: '#9bdcff' },
  { name: '차밍챠', color: '#c99bf0' },
  { name: '코이', color: '#3fbfc0' },
  { name: '라거머핀', color: '#f1e3c6' },
  { name: '표밤', color: '#a3a9b8' },
].map((m, i) => { const f = String(i + 1).padStart(2, '0') + '.webp'; return { ...m, id: i, pic: 'art/tube/' + f, joy: 'art/joy/' + f }; });

// 바다 이름. 순서는 js/puzzles.js의 zones와 같다.
window.Zones = ['얕은 바다', '산호 정원', '해초 숲', '난파선', '해저 동굴', '깊은 바다', '어인섬'];
