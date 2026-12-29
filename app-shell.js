// 아이폰 앱(Capacitor) 안에서만 켜지는 것들을 한 곳에 모은다.
//
// 왜 (2026-12-28 효성님 "맘운자로 ios 출시 준비하자").
// 맘운자로는 웹을 그대로 앱으로 감싼다(퇴사할게요와 같은 방식). 그런데 앱 안에서는
// 주소가 `https://maumjaro.minimalbreeze.com/` 이 아니라 `capacitor://localhost/` 다.
// 그대로 두면 깨지는 것이 있다 —
//   1. 친구에게 보내는 처방 링크가 capacitor://localhost/?rx=... 로 나가서 받은 친구가 못 연다
//   2. 앱 안에 없는 검색 페이지(/privacy/ · /guide/ · /tarot/ …)로 가는 링크가 빈 화면이 된다
//   3. 서비스 워커·새 버전 알림 띠·홈 화면 추가 안내는 앱에서는 뜻이 없다
// 이 파일이 그걸 앱 안에서만 바로잡는다.
//
// ⚠️ **웹에서는 아무것도 하지 않는다.** 앱이 아니면 origin()·path() 가 지금까지와 똑같은
//    location 값을 돌려주고, 그 밖에는 한 줄도 돌지 않는다.
// ⚠️ **app.js 는 손대지 않는다.** 공유 주소는 prescriptions.js · fortune.js · game.js 의
//    주소 만드는 줄에서만 이 파일을 거친다.
// ⚠️ 다른 모든 스크립트보다 **먼저** 읽혀야 한다(index.html <head> 맨 위).
(function () {
  'use strict';

  var SITE_ORIGIN = 'https://maumjaro.minimalbreeze.com';

  var isApp = false;
  try {
    isApp = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function'
      && window.Capacitor.isNativePlatform()) || location.protocol === 'capacitor:';
  } catch (e) { isApp = false; }

  // ---------- 켜고 끄는 스위치 ----------
  // 아직 정하지 않은 것들이다(2026-12-28). 앱 빌드(ios-app/scripts/build-www.mjs)가
  // window.MAUMJARO_APP_FEATURES 를 심어 바꾼다. 웹에서는 쓰이지 않는다.
  //   counseling  맘운 상담실 · 연애 속풀이 입구를 앱에서 보일지
  //   haptics     주사 순간 진동   — ⚠️ 아직 연결 안 함. 정해지면 Capacitor Haptics 를 붙인다
  //   nativeShare 공유 시트        — ⚠️ 아직 연결 안 함. 정해지면 Capacitor Share 를 붙인다
  //   ai          외부 AI 풀이     — 끄면 앱 빌드가 AI 주소를 비운다(2026-12-29, 애플 5.1.2(i) 동의 규칙)
  //   analytics   방문 통계(GA)    — 끄면 앱 빌드가 GA·Cloudflare 집계를 뺀다
  var defaults = { counseling: true, haptics: false, nativeShare: false, ai: true, analytics: true };
  var given = window.MAUMJARO_APP_FEATURES || {};
  var features = {};
  Object.keys(defaults).forEach(function (k) {
    features[k] = Object.prototype.hasOwnProperty.call(given, k) ? !!given[k] : defaults[k];
  });

  window.MaumjaroApp = {
    isApp: isApp,
    SITE_ORIGIN: SITE_ORIGIN,
    features: features,
    // 공유 링크용 주소. 웹에서는 지금까지와 똑같다.
    origin: function () { return isApp ? SITE_ORIGIN : location.origin; },
    path: function () { return isApp ? '/' : location.pathname; },
  };

  if (!isApp) return;

  var root = document.documentElement;
  root.classList.add('mj-app');

  // ---------- 상담 입구 끄기 ----------
  if (!features.counseling) {
    root.classList.add('mj-app-no-counsel');
    var st = document.createElement('style');
    st.textContent = '.mj-app-no-counsel #fortune-ai-cta-btn,.mj-app-no-counsel #love-ai-cta{display:none!important}';
    (document.head || root).appendChild(st);
  }

  // ---------- 앱 안에 없는 페이지는 밖(Safari)에서 연다 ----------
  // 앱에 들어 있는 것은 index.html 하나다. "/" · "/index.html" · "?..." · "#..." 만 앱 안이고,
  // 그 밖의 경로(/privacy/ 등)는 웹사이트의 같은 주소로 내보낸다.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#' || /^(javascript|mailto|tel|sms|kakaotalk):/i.test(href)) return;
    var u;
    try { u = new URL(href, location.href); } catch (err) { return; }
    if (u.origin !== location.origin) return;           // 바깥 주소는 Capacitor 가 알아서 밖으로 연다
    var p = u.pathname;
    if (p === '/' || p === '/index.html' || p === location.pathname) return;
    e.preventDefault();
    window.open(SITE_ORIGIN + p + u.search + u.hash, '_blank');
  }, true);
})();
