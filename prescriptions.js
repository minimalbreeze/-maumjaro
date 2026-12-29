(() => {
  'use strict';

  const Core = window.MaumjaroCore;
  const { RX_CATEGORIES, PRESCRIPTIONS_SEED, CUSTOM_TEMPLATES } = window.MAUMJARO_RX_DATA;

  // 처방을 친구에게 보낼 때 운세 기능으로도 자연스럽게 유입되도록 붙이는 후킹 문구.
  // 처방을 받은 사람이 앱의 다른 무료 기능까지 알게 하는 유입 문구.
  // 링크 미리보기와 함께 잘리지 않도록 한 줄로 짧게 유지한다.
  const FORTUNE_HOOK_LINE = '\n\n🔮 오늘의 운세 · 🌙 타로도 전부 무료로 볼 수 있어요!';

  // ---------- DOM refs (다른 모든 코드보다 먼저 선언 — TDZ 방지) ----------
  const appEl = document.getElementById('app');
  const actionBtn = document.getElementById('action-btn');
  const syringeSvg = document.getElementById('syringe-svg');
  const plungerRod = document.getElementById('plunger-rod');
  const plungerHead = document.getElementById('plunger-head');
  const liquid = document.getElementById('liquid');
  const droplet = document.getElementById('droplet');

  const todayRxCard = document.getElementById('today-rx-card');
  const todayRxEmoji = document.getElementById('today-rx-emoji');
  const todayRxTitle = document.getElementById('today-rx-title');
  const todayRxDiagnosis = document.getElementById('today-rx-diagnosis');
  const todayRxBtn = document.getElementById('today-rx-btn');

  const doseTag = document.getElementById('dose-tag');
  const doseTagMg = document.getElementById('dose-tag-mg');
  const doseTagLabel = document.getElementById('dose-tag-label');
  const doseCaption = document.getElementById('dose-caption');

  const rxResultOverlay = document.getElementById('rx-result-overlay');
  const rxResultEmoji = document.getElementById('rx-result-emoji');
  const rxResultTitle = document.getElementById('rx-result-title');
  const rxResultDiagnosis = document.getElementById('rx-result-diagnosis');
  const rxStat1Label = document.getElementById('rx-stat1-label');
  const rxStat1Fill = document.getElementById('rx-stat1-fill');
  const rxStat1Value = document.getElementById('rx-stat1-value');
  const rxStat2Label = document.getElementById('rx-stat2-label');
  const rxStat2Fill = document.getElementById('rx-stat2-fill');
  const rxStat2Value = document.getElementById('rx-stat2-value');
  const rxResultSideeffect = document.getElementById('rx-result-sideeffect');
  const rxCtaSlip = document.getElementById('rx-cta-slip');
  const rxCtaFriend = document.getElementById('rx-cta-friend');
  const rxCtaAnother = document.getElementById('rx-cta-another');

  const rxSlipOverlay = document.getElementById('rx-slip-overlay');
  const rxSlipPatient = document.getElementById('rx-slip-patient');
  const rxSlipDiagnosis = document.getElementById('rx-slip-diagnosis');
  const rxSlipPrescription = document.getElementById('rx-slip-prescription');
  const rxSlipWarning = document.getElementById('rx-slip-warning');
  const rxSlipDate = document.getElementById('rx-slip-date');
  const rxSlipContent = document.getElementById('rx-slip-content');
  const rxSlipSaveBtn = document.getElementById('rx-slip-save');
  const rxSlipCloseBtn = document.getElementById('rx-slip-close');
  const rxSlipBannerEmoji = document.getElementById('rx-slip-banner-emoji');
  const rxSlipBannerDiagnosis = document.getElementById('rx-slip-banner-diagnosis');
  const rxSlipPhotoImg = document.getElementById('rx-slip-photo-img');
  const rxSlipPhotoBtn = document.getElementById('rx-slip-photo-btn');
  const rxSlipPhotoInput = document.getElementById('rx-slip-photo-input');
  const rxSlipNoteInput = document.getElementById('rx-slip-note-input');

  const rxImageOverlay = document.getElementById('rx-image-overlay');
  const rxImageOverlayEmoji = document.getElementById('rx-image-overlay-emoji');

  const rxFriendOverlay = document.getElementById('rx-friend-overlay');
  const rxFriendResult = document.getElementById('rx-friend-result');
  const rxFriendShareText = document.getElementById('rx-friend-share-text');
  const rxFriendLink = document.getElementById('rx-friend-link');
  const rxFriendCloseBtn = document.getElementById('rx-friend-close');
  const rxFriendShareBtn = document.getElementById('rx-friend-share-btn');
  const rxFriendCapture = document.getElementById('rx-friend-capture');
  const rxFriendBannerEmoji = document.getElementById('rx-friend-banner-emoji');
  const rxFriendBannerDiagnosis = document.getElementById('rx-friend-banner-diagnosis');
  const rxFriendPhotoImg = document.getElementById('rx-friend-photo-img');
  const rxFriendPhotoBtn = document.getElementById('rx-friend-photo-btn');
  const rxFriendPhotoInput = document.getElementById('rx-friend-photo-input');
  const rxFriendVideoPreview = document.getElementById('rx-friend-video-preview');
  const rxFriendVideoBtn = document.getElementById('rx-friend-video-btn');
  const rxFriendVideoInput = document.getElementById('rx-friend-video-input');
  const rxFriendNoteInput = document.getElementById('rx-friend-note-input');
  const rxFriendRecipientInput = document.getElementById('rx-friend-recipient-input');

  const rxSentHistoryOverlay = document.getElementById('rx-sent-history-overlay');
  const rxSentHistoryList = document.getElementById('rx-sent-history-list');
  const rxSentHistoryCloseBtn = document.getElementById('rx-sent-history-close');

  const customIncomingCard = document.getElementById('custom-incoming-card');
  const customIncomingTitle = document.getElementById('custom-incoming-title');
  const customIncomingBtn = document.getElementById('custom-incoming-btn');
  const customIncomingEyebrow = document.getElementById('custom-incoming-eyebrow');

  // 공유 이미지 하단 훅에 타로 카드 뒷면 세 장을 채운다.
  // tarot-data.js가 이 파일보다 먼저 로드되므로 그대로 읽어 쓴다(없으면 훅은 텍스트만 남는다).
  (function fillHookCards() {
    const box = document.getElementById('rx-hook-cards');
    const svg = window.MAUMJARO_TAROT_DATA && window.MAUMJARO_TAROT_DATA.TAROT_BACK_SVG;
    if (!box || !svg) return;
    box.innerHTML = [0, 1, 2].map(() => `<div class="tarot-card-back">${svg}</div>`).join('');
  })();

  const rxRevealOverlay = document.getElementById('rx-custom-reveal-overlay');
  const rxRevealDiagnosis = document.getElementById('rx-reveal-diagnosis');
  const rxRevealPatient = document.getElementById('rx-reveal-patient');
  const rxRevealPrescription = document.getElementById('rx-reveal-prescription');
  const rxRevealWarning = document.getElementById('rx-reveal-warning');
  const rxRevealDoctor = document.getElementById('rx-reveal-doctor');
  const rxRevealMakeBtn = document.getElementById('rx-reveal-make-btn');
  const rxRevealCloseBtn = document.getElementById('rx-reveal-close');

  const rxStoryCapture = document.getElementById('rx-story-capture');
  const rxStoryBadge = document.getElementById('rx-story-badge');
  const rxStoryBannerEmoji = document.getElementById('rx-story-banner-emoji');
  const rxStoryDiagnosis = document.getElementById('rx-story-diagnosis');
  const rxStoryPatient = document.getElementById('rx-story-patient');
  const rxStorySymptomBlock = document.getElementById('rx-story-symptom-block');
  const rxStorySymptom = document.getElementById('rx-story-symptom');
  const rxStoryPrescription = document.getElementById('rx-story-prescription');
  const rxStorySideBlock = document.getElementById('rx-story-side-block');
  const rxStorySide = document.getElementById('rx-story-side');
  const rxStoryWarning = document.getElementById('rx-story-warning');
  const rxStoryDoctor = document.getElementById('rx-story-doctor');
  const rxStoryFooter = document.getElementById('rx-story-footer');

  const RX_LS_KEY = 'maumjaro:rxRecords';
  const RX_SCHEMA_KEY = 'maumjaro:rxSchemaVersion';
  if (!localStorage.getItem(RX_SCHEMA_KEY)) localStorage.setItem(RX_SCHEMA_KEY, '1');

  // ---------- rx record storage (separate key, never touches maumjaro:records) ----------
  function loadRxRecords() {
    try {
      const raw = localStorage.getItem(RX_LS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }
  function recordRx({ prescriptionId, category, ts }) {
    const list = loadRxRecords();
    list.push({ id: `rx_${ts}_${Math.random().toString(36).slice(2, 8)}`, prescriptionId, category, ts });
    localStorage.setItem(RX_LS_KEY, JSON.stringify(list));
  }

  // ---------- 친구에게 보낸 처방 기록 (별도 키) ----------
  const FRIEND_SENT_LS_KEY = 'maumjaro:friendSentRecords';
  function loadFriendSentRecords() {
    try {
      const raw = localStorage.getItem(FRIEND_SENT_LS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }
  function recordFriendSend({ recipient, prescriptionId, category, title, emoji, ts }) {
    const list = loadFriendSentRecords();
    list.push({
      id: `fs_${ts}_${Math.random().toString(36).slice(2, 8)}`,
      recipient: recipient || '친구',
      prescriptionId, category, title, emoji, ts,
    });
    localStorage.setItem(FRIEND_SENT_LS_KEY, JSON.stringify(list));
  }
  // 감정 처방은 app.js가 기존 방식대로 completeInjection()에서 처리하고,
  // 완료 시 이 이벤트만 추가로 쏴준다 (app.js 로직 자체는 무변경).
  document.addEventListener('maumjaro:emotion-injected', (e) => {
    const { key, ts } = e.detail || {};
    if (!key) return;
    recordRx({ prescriptionId: `emotion-${key}`, category: 'emotion', ts });
  });

  // ---------- emotion -> Prescription 어댑터 (SYMPTOMS 원본은 건드리지 않음) ----------
  function buildEmotionPrescriptions() {
    return Object.entries(Core.SYMPTOMS).map(([key, s]) => ({
      id: `emotion-${key}`,
      category: 'emotion',
      title: `${s.label} 처방`,
      diagnosis: `${s.label} ${s.mg}`,
      symptom: s.caption,
      // 예전에는 messages[0]만 썼다. 주사 흐름(app.js)은 같은 배열을 무작위로 돌려쓰는데
      // 처방 카드만 첫 문장에 고정돼 있어서, 감정 처방은 몇 번을 받아도 늘 같은 말이었다.
      // 가방에서 하루에 하나씩 꺼내 쓴다 — 열흘에 걸쳐 열 문장이 전부 한 번씩 나온다.
      // dailyBagPick·personalSalt는 아래에 선언돼 있지만 함수 선언이라 여기서 부를 수 있다.
      prescription: s.messages[dailyBagPick(`emotion:${key}:${personalSalt()}`, s.messages.length)],
      sideEffect: '개인차가 있을 수 있어요',
      warning: '실제 의약품이 아닙니다',
      emoji: s.emoji,
      color: s.color,
      rarity: 'common',
      shareText: `오늘 ${s.label} 처방 받았어요 ${s.emoji}`,
      isPremium: false,
      _legacyKey: key,
    }));
  }

  const ALL_PRESCRIPTIONS = [...buildEmotionPrescriptions(), ...PRESCRIPTIONS_SEED];

  function getCategoryMeta(id) {
    return RX_CATEGORIES.find((c) => c.id === id) || null;
  }

  // ---------- 처방 결과 화면: 카테고리별 스탯 문구 + id 기반 결정론적 % ----------
  const STAT_TEMPLATES = {
    emotion: ['마음 안정도', '오늘 하루 컨디션'],
    work: ['업무 의욕', '퇴근까지 생존 확률'],
    love: ['마음 진정도', '오늘의 평온함'],
    money: ['지출 자제력', '통장 회복력'],
    food: ['식욕 만족도', '참을성 게이지'],
    daily: ['움직일 힘', '오늘 하루 완주율'],
    travel: ['탈출 욕구 해소도', '설렘 지수'],
    default: ['회복도', '오늘의 컨디션'],
  };
  function statPercent(id, salt) {
    return 40 + (hashStr(`${id}:${salt}`) % 41); // 40~80%
  }

  // ---------- 처방 결과 화면 렌더 ----------
  // ---------- 감정 처방 결과 공유 ----------
  // 오버레이는 열 때마다 다시 그려지지 않으므로, 리스너는 한 번만 걸고
  // 무엇을 공유할지(현재 처방)만 바꿔 끼운다. 매번 걸면 클릭 한 번에 여러 번 열린다.
  let resultShareP = null;
  let resultThreadsBtn = null;
  function resultShareSpec(p) {
    return {
      badge: '맘운자로 · 오늘의 처방',
      emoji: p.emoji,
      headline: p.title,
      subhead: p.diagnosis,
      lead: p.symptom,
      rows: [{ k: '오늘의 부작용', v: p.sideEffect }],
      note: '재미로 보는 콘텐츠예요',
    };
  }
  function wireResultShare(p) {
    resultShareP = p;
    const btn = document.getElementById('rx-result-share-btn');
    if (!btn) return;
    // 이미지는 굽는 데 시간이 걸린다. 결과가 뜨는 순간 미리 시작해 둔다(iOS 제스처 유지).
    if (window.MaumjaroShare) window.MaumjaroShare.prepare(resultShareSpec(p));
    if (!btn.dataset.wired) {
      btn.dataset.wired = '1';
      btn.addEventListener('click', () => {
        const cur = resultShareP;
        if (!cur) return;
        const text = `오늘 내 처방은 "${cur.title}"\n${cur.diagnosis}`;
        const S = window.MaumjaroShare;
        if (S) {
          S.share({
            spec: resultShareSpec(cur), filename: '맘운자로_오늘의처방.png',
            text, url: SITE_URL, title: '오늘의 처방', btn, medium: 'result',
          });
          return;
        }
        shareOrCopy(text, SITE_URL, 'result');
      });
    }
    if (window.MaumjaroThreads) {
      if (resultThreadsBtn) resultThreadsBtn.setFact(`${p.title} · ${p.diagnosis}`);
      else {
        resultThreadsBtn = window.MaumjaroThreads.mountButton({
          after: btn, kind: 'result', fact: `${p.title} · ${p.diagnosis}`,
        });
      }
    }
  }

  function showResultScreen(p, ts) {
    const [stat1Label, stat2Label] = STAT_TEMPLATES[p.category] || STAT_TEMPLATES.default;
    const stat1 = statPercent(p.id, 1);
    const stat2 = statPercent(p.id, 2);

    rxResultEmoji.textContent = p.emoji;
    rxResultTitle.textContent = p.title;
    rxResultDiagnosis.textContent = p.diagnosis;
    rxStat1Label.textContent = stat1Label;
    rxStat1Value.textContent = `${stat1}%`;
    rxStat2Label.textContent = stat2Label;
    rxStat2Value.textContent = `${stat2}%`;
    rxResultSideeffect.textContent = `오늘의 부작용: ${p.sideEffect}`;

    // 주사 직후가 이 앱에서 가장 기분이 좋은 순간이다. 그 자리에서 바로 공유할 수
    // 있어야 한다 — 처방전까지 두 번 더 눌러 들어가야 하면 대부분 그냥 닫는다.
    wireResultShare(p);

    rxResultOverlay.classList.add('show');
    // 바 애니메이션을 위해 한 프레임 뒤에 width를 채운다 (0% -> 실제값 트랜지션)
    rxStat1Fill.style.width = '0%';
    rxStat2Fill.style.width = '0%';
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        rxStat1Fill.style.width = `${stat1}%`;
        rxStat2Fill.style.width = `${stat2}%`;
      });
    });

    rxCtaSlip.onclick = () => {
      closeResultScreen();
      showSlipScreen(p, ts);
    };
    rxCtaFriend.onclick = () => {
      closeResultScreen();
      openFriendShareOverlay(p);
    };
    rxCtaAnother.onclick = () => {
      closeResultScreen();
      runRandomPrescription();
    };
  }
  function closeResultScreen() {
    rxResultOverlay.classList.remove('show');
  }
  rxResultOverlay.addEventListener('click', (e) => {
    if (e.target === rxResultOverlay) closeResultScreen();
  });

  // ---------- 처방 완료 순간, 그 처방을 상징하는 큰 이미지가 떴다가 페이드아웃 ----------
  function showRxImageFade(p, onDone) {
    if (localStorage.getItem('maumjaro:imageFadeOn') === 'off') {
      if (onDone) onDone();
      return;
    }
    rxImageOverlayEmoji.textContent = p.emoji;
    document.body.style.setProperty('--dose-color', p.color || '');
    rxImageOverlay.classList.remove('fade-out');
    rxImageOverlay.classList.add('show');
    setTimeout(() => {
      rxImageOverlay.classList.add('fade-out');
      setTimeout(() => {
        rxImageOverlay.classList.remove('show', 'fade-out');
        if (onDone) onDone();
      }, 2600);
    }, 1400);
  }

  // ---------- 처방전 (공유 슬립) ----------
  function formatSlipDate(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }
  function formatSentDateTime(ts) {
    const d = new Date(ts);
    const h = d.getHours();
    const ampm = h < 12 ? '오전' : '오후';
    let h12 = h % 12; if (h12 === 0) h12 = 12;
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${formatSlipDate(ts)} ${ampm} ${h12}:${m}`;
  }
  function getPatientName() {
    const name = (localStorage.getItem('maumjaro:username') || '').trim();
    return name ? `${name}님` : '오늘의 나';
  }
  function showSlipScreen(p, ts) {
    document.body.style.setProperty('--dose-color', p.color || '');
    rxSlipBannerEmoji.textContent = p.emoji || '💊';
    rxSlipBannerDiagnosis.textContent = p.diagnosis;
    rxSlipPatient.textContent = getPatientName();
    rxSlipDiagnosis.textContent = p.diagnosis;
    rxSlipPrescription.textContent = p.prescription;
    rxSlipWarning.textContent = p.warning;
    rxSlipDate.textContent = formatSlipDate(ts || Date.now());

    // 첨부 사진/한마디는 처방마다 새로 시작한다 (이전 처방 내용이 남지 않도록)
    rxSlipPhotoImg.style.backgroundImage = '';
    rxSlipPhotoImg.hidden = true;
    rxSlipPhotoBtn.textContent = '📷 사진 추가';
    rxSlipPhotoInput.value = '';
    rxSlipNoteInput.textContent = '';

    rxSlipOverlay.classList.add('show');
    wireSlipShare(p);
  }

  // ---------- 처방전 공유 ----------
  // 기존 "🖼️ 이미지로 저장"은 파일만 넘긴다(본문·링크 없음). 저장한 뒤 앨범을 열어
  // 다시 올리는 사람은 거의 없고, 올리더라도 링크가 없어 아무도 앱으로 오지 않는다.
  // 그래서 "이미지 + 문구 + 링크"를 한 번에 넘기는 공유를 따로 둔다.
  let slipShareP = null;
  let slipThreadsBtn = null;
  async function captureSlipBlob() {
    if (typeof window.html2canvas !== 'function' && window.MaumjaroLib) {
      await window.MaumjaroLib.html2canvas();
    }
    if (typeof window.html2canvas !== 'function') return null;
    try {
      const canvas = await window.html2canvas(rxSlipContent, { backgroundColor: '#fffdf9', scale: 2 });
      return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    } catch (e) {
      return null;
    }
  }
  async function shareSlipAsImage(btn) {
    const p = slipShareP;
    if (!p) return;
    const text = `오늘 내 처방전\n"${p.diagnosis}"`;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '준비 중...';
    try {
      const blob = await captureSlipBlob();
      const url = window.MaumjaroUtm ? window.MaumjaroUtm.tag(SITE_URL, 'slip') : SITE_URL;
      if (!blob) { shareOrCopy(text, SITE_URL, 'slip'); return; }
      const file = new File([blob], '맘운자로_처방전.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: `${text}\n${url}`, title: '맘운자로 처방전' });
        return;
      }
      shareOrCopy(text, SITE_URL, 'slip');
    } catch (e) {
      if (e && e.name === 'AbortError') return; // 사용자가 취소함
      shareOrCopy(text, SITE_URL, 'slip');
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }
  function wireSlipShare(p) {
    slipShareP = p;
    const btn = document.getElementById('rx-slip-share-btn');
    if (!btn) return;
    if (!btn.dataset.wired) {
      btn.dataset.wired = '1';
      btn.addEventListener('click', () => shareSlipAsImage(btn));
    }
    if (window.MaumjaroThreads) {
      const fact = `${p.diagnosis} · ${p.prescription}`;
      if (slipThreadsBtn) slipThreadsBtn.setFact(fact);
      else slipThreadsBtn = window.MaumjaroThreads.mountButton({ after: btn, kind: 'slip', fact });
    }
  }
  function closeSlipScreen() {
    rxSlipOverlay.classList.remove('show');
  }
  rxSlipOverlay.addEventListener('click', (e) => {
    if (e.target === rxSlipOverlay) closeSlipScreen();
  });
  rxSlipCloseBtn.addEventListener('click', closeSlipScreen);

  rxSlipPhotoBtn.addEventListener('click', () => rxSlipPhotoInput.click());
  rxSlipPhotoInput.addEventListener('change', () => {
    const file = rxSlipPhotoInput.files && rxSlipPhotoInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      rxSlipPhotoImg.style.backgroundImage = `url(${reader.result})`;
      rxSlipPhotoImg.hidden = false;
      rxSlipPhotoBtn.textContent = '📷 사진 변경';
    };
    reader.onerror = () => Core.showToast('사진을 불러오지 못했어요');
    reader.readAsDataURL(file);
  });

  async function saveSlipAsImage() {
    if (typeof window.html2canvas !== 'function') {
      Core.showToast('이미지 저장을 사용할 수 없어요. 화면을 캡처해주세요');
      return;
    }
    rxSlipSaveBtn.disabled = true;
    const originalLabel = rxSlipSaveBtn.textContent;
    rxSlipSaveBtn.textContent = '저장 중...';
    const filename = `맘운자로_처방전_${formatSlipDate(Date.now())}.png`;
    try {
      const canvas = await window.html2canvas(rxSlipContent, { backgroundColor: '#fffdf9', scale: 2 });
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('canvas.toBlob returned null');

      // iOS Safari 등은 <a download>가 사실상 동작하지 않으므로,
      // 파일 공유가 가능하면(주로 모바일) 공유 시트를 통해 저장하도록 우선 시도한다.
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: '맘운자로 처방전' });
        Core.showToast('공유 시트에서 "저장"을 선택해보세요 🖼️');
        return;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = filename;
      link.href = url;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      Core.showToast('처방전 이미지를 저장했어요 (안 보이면 화면을 캡처해주세요) 🖼️');
    } catch (e) {
      if (e && e.name === 'AbortError') return; // 사용자가 공유 시트를 취소함
      Core.showToast('이미지 저장에 실패했어요. 화면을 캡처해주세요');
    } finally {
      rxSlipSaveBtn.disabled = false;
      rxSlipSaveBtn.textContent = originalLabel;
    }
  }
  rxSlipSaveBtn.addEventListener('click', saveSlipAsImage);

  // ---------- 친구에게 처방하기 ----------
  function buildShareUrl(prescriptionId) {
    // 앱 안에서는 웹 주소로 내보낸다(app-shell.js). 웹에서는 지금과 같은 값이다.
    const base = `${(window.MaumjaroApp ? window.MaumjaroApp.origin() : location.origin)}${(window.MaumjaroApp ? window.MaumjaroApp.path() : location.pathname)}?rx=${encodeURIComponent(prescriptionId)}`;
    // 받는 사람 화면에 "OO님이 보냈어요"를 띄우기 위해 보낸 사람 이름을 같이 실어보낸다.
    // 설정에서 이름을 넣지 않았다면 파라미터 자체를 붙이지 않는다(기존 링크 형태 그대로).
    let sender = '';
    try {
      sender = (localStorage.getItem('maumjaro:username') || '').trim().slice(0, 12);
    } catch (e) {
      sender = '';
    }
    return sender ? `${base}&from=${encodeURIComponent(sender)}` : base;
  }

  // ---------- 커스텀 처방전 링크 인코딩/디코딩 (서버 없이 URL에 압축 저장) ----------
  function buildCustomShareUrl(payload) {
    const json = JSON.stringify(payload);
    const encoded = window.LZString
      ? window.LZString.compressToEncodedURIComponent(json)
      : encodeURIComponent(json);
    return `${(window.MaumjaroApp ? window.MaumjaroApp.origin() : location.origin)}${(window.MaumjaroApp ? window.MaumjaroApp.path() : location.pathname)}?custom=${encoded}`;
  }
  function decodeCustomPayload(raw) {
    if (!raw || !window.LZString) return null;
    try {
      const json = window.LZString.decompressFromEncodedURIComponent(raw);
      if (!json) return null;
      const payload = JSON.parse(json);
      if (!payload || typeof payload !== 'object' || !payload.d || !payload.rx) return null;
      return payload;
    } catch (e) {
      return null;
    }
  }

  // ---------- 공유(Web Share API 우선, 실패 시 클립보드 폴백) ----------
  let pickedShareText = '';
  let pickedShareUrl = '';
  let pickedPrescription = null;
  // medium: 어느 화면의 공유인지(rx / fortune / tarot ...). 안 넘기면 'sns'.
  // 링크에 표를 붙이는 이유는 share-utm.js 주석 참고.
  async function shareOrCopy(text, rawUrl, medium) {
    const url = window.MaumjaroUtm ? window.MaumjaroUtm.tag(rawUrl, medium) : rawUrl;
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // 사용자가 공유 시트를 취소함
        // 그 외 실패는 클립보드 폴백으로 계속 진행
      }
    }
    const fullText = `${text}\n${url}`;
    try {
      await navigator.clipboard.writeText(fullText);
      Core.showToast('링크를 복사했어요 📋');
    } catch (e) {
      Core.showToast('복사에 실패했어요. 직접 선택해서 복사해주세요');
    }
  }
  let pickedVideoFile = null;
  function resetFriendAttachments() {
    rxFriendPhotoImg.style.backgroundImage = '';
    rxFriendPhotoImg.hidden = true;
    rxFriendPhotoBtn.textContent = '📷 사진 추가';
    rxFriendPhotoInput.value = '';
    rxFriendNoteInput.textContent = '';
    rxFriendRecipientInput.value = '';
    pickedVideoFile = null;
    if (rxFriendVideoPreview.src) URL.revokeObjectURL(rxFriendVideoPreview.src);
    rxFriendVideoPreview.src = '';
    rxFriendVideoPreview.hidden = true;
    rxFriendVideoBtn.textContent = '🎥 동영상 추가';
    rxFriendVideoInput.value = '';
  }
  rxFriendPhotoBtn.addEventListener('click', () => rxFriendPhotoInput.click());
  rxFriendPhotoInput.addEventListener('change', () => {
    const file = rxFriendPhotoInput.files && rxFriendPhotoInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      rxFriendPhotoImg.style.backgroundImage = `url(${reader.result})`;
      rxFriendPhotoImg.hidden = false;
      rxFriendPhotoBtn.textContent = '📷 사진 변경';
    };
    reader.onerror = () => Core.showToast('사진을 불러오지 못했어요');
    reader.readAsDataURL(file);
  });

  const FRIEND_VIDEO_MAX_BYTES = 50 * 1024 * 1024; // 카톡 등으로 공유하기에 무리 없는 상한선
  rxFriendVideoBtn.addEventListener('click', () => rxFriendVideoInput.click());
  rxFriendVideoInput.addEventListener('change', () => {
    const file = rxFriendVideoInput.files && rxFriendVideoInput.files[0];
    if (!file) return;
    if (file.size > FRIEND_VIDEO_MAX_BYTES) {
      Core.showToast('동영상 용량이 너무 커요 (50MB 이하로 선택해주세요)');
      rxFriendVideoInput.value = '';
      return;
    }
    pickedVideoFile = file;
    if (rxFriendVideoPreview.src) URL.revokeObjectURL(rxFriendVideoPreview.src);
    rxFriendVideoPreview.src = URL.createObjectURL(file);
    rxFriendVideoPreview.hidden = false;
    rxFriendVideoBtn.textContent = '🎥 동영상 변경';
  });

  // 동영상은 캔버스로 합성할 수 없으니, 파일 그대로 공유 시트에 실어 보낸다.
  // 카카오톡 등 파일 공유를 지원하는 앱으로 보내면 링크를 누르지 않아도 바로 재생 미리보기가 뜬다.
  async function shareVideoFile(file, text, url) {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: `${text}\n${url}`, title: '맘운자로 처방' });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        // 공유 실패 시 아래 다운로드 폴백으로 이어간다.
      }
    }
    const objUrl = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.download = file.name || '맘운자로_친구처방.mp4';
    link.href = objUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      Core.showToast('동영상 저장 + 링크 복사 완료 🎥');
    } catch (e) {
      Core.showToast('동영상을 저장했어요. 링크도 함께 보내주세요 🎥');
    }
  }

  // 사진/동영상/메모 중 하나라도 추가했으면 파일로(이미지는 캡처, 동영상은 원본 그대로) 공유하고,
  // 아무것도 없으면 기존처럼 텍스트+링크로 보낸다.
  async function sendFriendPrescription() {
    if (pickedPrescription) {
      recordFriendSend({
        recipient: rxFriendRecipientInput.value.trim(),
        prescriptionId: pickedPrescription.id,
        category: pickedPrescription.category,
        title: pickedPrescription.title,
        emoji: pickedPrescription.emoji,
        ts: Date.now(),
      });
    }
    const hasPhoto = !rxFriendPhotoImg.hidden;
    const hasNote = rxFriendNoteInput.textContent.trim().length > 0;
    const hasVideo = !!pickedVideoFile;

    // 예전에는 사진·메모·영상 중 아무것도 안 붙이면 텍스트+링크만 나갔다.
    // 그러면 화면에서 본 처방전 카드가 상대에게는 안 보여서, 링크를 누르기 전까지
    // 무엇을 받았는지 알 수 없었다. 이제는 첨부가 없어도 카드 이미지를 같이 보낸다
    // (메모 입력칸의 안내 문구는 아래에서 캡처 순간만 숨긴다).
    // 동영상만 있고 사진/메모가 없으면 슬립 이미지를 합성할 필요 없이 영상 파일 자체를 바로 공유한다.
    if (hasVideo && !hasPhoto && !hasNote) {
      rxFriendShareBtn.disabled = true;
      const label = rxFriendShareBtn.textContent;
      rxFriendShareBtn.textContent = '준비 중...';
      try {
        await shareVideoFile(pickedVideoFile, pickedShareText, pickedShareUrl);
      } finally {
        rxFriendShareBtn.disabled = false;
        rxFriendShareBtn.textContent = label;
      }
      return;
    }
    if (typeof window.html2canvas !== 'function') {
      Core.showToast('사진 포함 공유를 사용할 수 없어요. 텍스트로 보낼게요');
      shareOrCopy(pickedShareText, pickedShareUrl);
      return;
    }
    rxFriendShareBtn.disabled = true;
    const originalLabel = rxFriendShareBtn.textContent;
    rxFriendShareBtn.textContent = '준비 중...';
    // 메모를 안 썼으면 안내용 placeholder 문구("친구에게 하고 싶은 말을...")가
    // 그대로 이미지에 박혀버리므로, 캡처 순간에만 잠깐 숨겼다가 되돌린다.
    if (!hasNote) rxFriendNoteInput.style.display = 'none';
    try {
      const canvas = await window.html2canvas(rxFriendCapture, { backgroundColor: '#fffdf9', scale: 2 });
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('canvas.toBlob returned null');
      const imgFile = new File([blob], '맘운자로_친구처방.png', { type: 'image/png' });
      const filesToShare = hasVideo ? [imgFile, pickedVideoFile] : [imgFile];
      if (navigator.canShare && navigator.canShare({ files: filesToShare })) {
        await navigator.share({ files: filesToShare, text: `${pickedShareText}\n${pickedShareUrl}`, title: '맘운자로 처방' });
        return;
      }
      if (hasVideo) {
        // 이미지+동영상 동시 공유가 안 되는 환경: 이미지는 캡처 경로로, 동영상은 별도 경로로 보낸다.
        await shareVideoFile(pickedVideoFile, pickedShareText, pickedShareUrl);
      }
      // 파일 공유 미지원 환경: 이미지 다운로드 + 텍스트는 클립보드로 폴백
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = '맘운자로_친구처방.png';
      link.href = url;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      try {
        await navigator.clipboard.writeText(`${pickedShareText}\n${pickedShareUrl}`);
        Core.showToast('이미지 저장 + 링크 복사 완료 🖼️');
      } catch (e) {
        Core.showToast('이미지를 저장했어요. 링크도 함께 보내주세요 🖼️');
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      Core.showToast('전송 준비에 실패했어요. 텍스트로 보낼게요');
      shareOrCopy(pickedShareText, pickedShareUrl);
    } finally {
      if (!hasNote) rxFriendNoteInput.style.display = '';
      rxFriendShareBtn.disabled = false;
      rxFriendShareBtn.textContent = originalLabel;
    }
  }
  rxFriendShareBtn.addEventListener('click', sendFriendPrescription);

  // 카테고리를 따로 고르게 하지 않고, 지금 보고 있는(또는 방금 받은) 처방 p를 그대로
  // 친구에게 보내기 결과 화면으로 바로 연다. 처방 목록 -> 상세("처방받기") 흐름 안에서
  // "친구에게 보내기" 버튼을 누르는 순간 호출된다.
  function openFriendShareOverlay(p) {
    pickedPrescription = p;
    pickedShareText = p.shareText + FORTUNE_HOOK_LINE;
    pickedShareUrl = buildShareUrl(p.id);
    document.body.style.setProperty('--dose-color', p.color || '');
    rxFriendBannerEmoji.textContent = p.emoji || '💊';
    rxFriendBannerDiagnosis.textContent = p.diagnosis;
    // 이미지 안에는 처방 문구만 넣는다. 유입 훅은 아래 카드 그림 띠가 시각적으로 담당하고,
    // 텍스트 훅은 카톡 메시지 본문(pickedShareText)으로 나가므로 이미지에서 중복시키지 않는다.
    rxFriendShareText.textContent = p.shareText;
    rxFriendLink.textContent = pickedShareUrl;
    resetFriendAttachments();
    rxFriendResult.hidden = false;
    rxFriendOverlay.classList.add('show');
  }
  function closeFriendPicker() {
    rxFriendOverlay.classList.remove('show');
  }
  rxFriendOverlay.addEventListener('click', (e) => {
    if (e.target === rxFriendOverlay) closeFriendPicker();
  });
  rxFriendCloseBtn.addEventListener('click', closeFriendPicker);

  // ---------- 보낸 처방 기록 보기 ----------
  let sentHistoryFilter = 'all'; // all | library | custom
  function renderSentHistoryList() {
    const all = loadFriendSentRecords().slice().sort((a, b) => b.ts - a.ts);
    const list = all.filter((rec) => {
      if (sentHistoryFilter === 'library') return rec.category !== 'custom';
      if (sentHistoryFilter === 'custom') return rec.category === 'custom';
      return true;
    });
    if (!list.length) {
      rxSentHistoryList.innerHTML = '<p class="rx-empty-msg">아직 보낸 처방이 없어요</p>';
      return;
    }
    rxSentHistoryList.innerHTML = list.map((rec) => {
      const isCustom = rec.category === 'custom';
      return `
        <div class="rx-sent-item">
          <span class="rx-sent-emoji">${rec.emoji || '💌'}</span>
          <div class="rx-sent-body">
            <div class="rx-sent-title">${rec.title || '처방'} → <strong>${rec.recipient}</strong>님</div>
            <div class="rx-sent-date">${formatSentDateTime(rec.ts)}</div>
          </div>
          <span class="rx-sent-tag${isCustom ? ' custom' : ''}">${isCustom ? '커스텀' : '라이브러리'}</span>
        </div>`;
    }).join('');
  }
  function openSentHistory() {
    sentHistoryFilter = 'all';
    rxSentHistoryOverlay.querySelectorAll('.rx-sent-filter-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === 'all');
    });
    renderSentHistoryList();
    rxSentHistoryOverlay.classList.add('show');
  }
  function closeSentHistory() {
    rxSentHistoryOverlay.classList.remove('show');
  }
  rxSentHistoryOverlay.addEventListener('click', (e) => {
    if (e.target === rxSentHistoryOverlay) closeSentHistory();
  });
  rxSentHistoryCloseBtn.addEventListener('click', closeSentHistory);
  rxSentHistoryOverlay.querySelectorAll('.rx-sent-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sentHistoryFilter = btn.dataset.filter;
      rxSentHistoryOverlay.querySelectorAll('.rx-sent-filter-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderSentHistoryList();
    });
  });

  // ---------- 오늘의 처방: 날짜 시드 결정론적 선택 ----------
  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }
  // 문자열을 고르게 흩뜨리는 해시(FNV-1a + 마무리 섞기).
  //
  // 예전에는 h = h * 31 + charCode 였다. 31의 거듭제곱은 5·6·10·15·30으로 나누면
  // 전부 나머지가 1이라, 그 크기로 %를 하면 결과가 "글자 코드의 합"과 똑같아진다.
  // 날짜 문자열은 하루에 한두 글자만 바뀌므로 합도 조금씩만 움직이고, 고르게
  // 흩어져야 할 자리에서 몇 개 값으로 뭉쳤다(풀 10개에서 14일간 3종만 나왔다).
  // 마지막 xor-shift가 그 구조를 끊는다.
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    return h >>> 0;
  }

  // 하루 단위 일련번호. 로컬 날짜만 쓰므로 표준시가 달라도 흔들리지 않는다.
  function dayNumberOf(d) {
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }

  // seed로 고정된 0..n-1 순열(Fisher-Yates). 같은 seed면 언제 불러도 같은 순서다.
  function shuffledBag(n, seed) {
    const bag = [];
    for (let i = 0; i < n; i++) bag.push(i);
    let x = hashStr(seed) || 1;
    for (let i = n - 1; i > 0; i--) {
      x = hashStr(`${seed}#${x}`);
      const j = x % (i + 1);
      const t = bag[i]; bag[i] = bag[j]; bag[j] = t;
    }
    return bag;
  }

  // "하루에 하나씩 꺼내는 가방". length일을 한 블록으로 묶어 그 안에서 전부 한 번씩
  // 나오게 하므로, 같은 것이 다시 나오려면 최소 length일이 걸린다. 날짜마다 해시로
  // 뽑으면 고르게 흩어져도 어제와 같은 칸이 1/length 확률로 계속 나오는데, 매일 보는
  // 화면에서는 그 한 번이 "또 똑같네"로 기억되므로 확률에 맡기지 않는다.
  // fortune.js의 dailyPickIndex와 같은 방식이다.
  function dailyBagPick(seed, length) {
    if (length < 2) return 0;
    const dayNum = dayNumberOf(new Date());
    const block = Math.floor(dayNum / length);
    const pos = dayNum - block * length;
    const bag = shuffledBag(length, `${seed}:${block}`);
    const prev = shuffledBag(length, `${seed}:${block - 1}`);
    // 블록 경계에서 하루~이틀 만에 같은 것이 돌아오지 않도록 앞쪽 두 자리만 보정한다.
    const guard = Math.min(2, length - 1);
    for (let i = 0; i < guard; i++) {
      const forbidden = prev.slice(length - (guard - i));
      if (forbidden.indexOf(bag[i]) < 0) continue;
      for (let j = i + 1; j < length; j++) {
        if (forbidden.indexOf(bag[j]) < 0) {
          const t = bag[i]; bag[i] = bag[j]; bag[j] = t;
          break;
        }
      }
    }
    return bag[pos];
  }
  // 예전에는 날짜만으로 골랐다 — 그러면 같은 날 모든 사용자가 똑같은 처방을 받는다.
  // "월요일이라 다 같은 처방"이면 오늘의 처방이라는 말이 무색해지므로 사람마다 다르게 만든다.
  //
  // 개인 시드는 생년월일(+양/음력)에서 뽑는다. 별자리도 띠도 결국 이 값의 함수라
  // 이 하나로 "내 별자리·띠에 맞춘 처방"이 자동으로 따라온다.
  // 사주 프로필이 아직 없는 사람은 기기마다 한 번 만들어 저장한 무작위 시드를 쓴다.
  const DEVICE_SEED_KEY = 'maumjaro:deviceSeed';
  function personalSalt() {
    try {
      const raw = localStorage.getItem('maumjaro:sajuProfile');
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.birthDate) return `${p.calendarType || 'solar'}:${p.birthDate}`;
      }
    } catch (e) { /* 프로필이 깨져 있으면 기기 시드로 넘어간다 */ }
    let s = null;
    try {
      s = localStorage.getItem(DEVICE_SEED_KEY);
      if (!s) {
        s = Math.random().toString(36).slice(2, 10);
        localStorage.setItem(DEVICE_SEED_KEY, s);
      }
    } catch (e) { s = 'guest'; } // 저장이 막힌 브라우저(시크릿 모드 등)에서도 죽지 않게
    return s;
  }
  // 최근에 받은 처방은 건너뛴다.
  //
  // 날짜+사람 해시는 고르게 흩어지지만 "최근에 본 것"은 피하지 못한다. 실측하면
  // 풀이 53개일 때 재등장 간격의 17%가 7일 이내였고, 풀을 120개로 늘려도 12%까지만
  // 줄었다 — 풀 크기로는 해결되지 않는 문제다. 최근 21일치를 기억하고 그 안에 있으면
  // 다음 칸으로 밀면 같은 조건에서 7일 이내 재등장이 0%가 된다(최단 간격 1일 → 22일).
  //
  // 기록은 이 기기에만 남는다. 처방은 원래 개인적인 것이라 기기별로 충분하다.
  const RX_RECENT_KEY = 'maumjaro:rxRecent';
  const RX_RECENT_DAYS = 21;
  function pickTodaysPrescription() {
    const today = todayKey();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(RX_RECENT_KEY) || 'null'); } catch (e) { /* 깨졌으면 새로 뽑는다 */ }

    // 같은 날 다시 열면 같은 처방이어야 한다("오늘의 처방"이 볼 때마다 바뀌면 말이 안 된다).
    if (saved && saved.date === today && saved.id) {
      const kept = ALL_PRESCRIPTIONS.find((p) => p.id === saved.id);
      if (kept) return kept;
    }

    const recent = (saved && Array.isArray(saved.recent)) ? saved.recent : [];
    let idx = hashStr(`${today}|${personalSalt()}`) % ALL_PRESCRIPTIONS.length;
    let tries = 0;
    while (recent.indexOf(ALL_PRESCRIPTIONS[idx].id) >= 0 && tries < ALL_PRESCRIPTIONS.length) {
      idx = (idx + 1) % ALL_PRESCRIPTIONS.length;
      tries++;
    }
    const picked = ALL_PRESCRIPTIONS[idx];
    try {
      localStorage.setItem(RX_RECENT_KEY, JSON.stringify({
        date: today,
        id: picked.id,
        recent: recent.concat([picked.id]).slice(-RX_RECENT_DAYS),
      }));
    } catch (e) { /* 저장이 막혀도 처방은 나가야 한다 — 그 경우 예전처럼 해시대로만 나온다 */ }
    return picked;
  }

  // ---------- syringe geometry (index.html의 SVG와 동일한 값, app.js와 독립적으로 유지) ----------
  const HEAD_Y_IDLE = 104;
  const HEAD_Y_READY = 246;
  const HEAD_H = 16;
  const LIQUID_TOP = 106;
  const ROD_BOTTOM = 336;

  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeInCubic(t) { return t * t * t; }

  function tween(duration, easingFn, onUpdate, onDone) {
    const start = performance.now();
    function frame(now) {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      onUpdate(easingFn(t));
      if (t < 1) requestAnimationFrame(frame);
      else if (onDone) onDone();
    }
    requestAnimationFrame(frame);
  }

  function setSyringeByHeadY(headY) {
    const liquidHeight = Math.max(0, headY - LIQUID_TOP);
    plungerHead.setAttribute('y', headY);
    liquid.setAttribute('y', LIQUID_TOP);
    liquid.setAttribute('height', liquidHeight);
    plungerRod.setAttribute('y', headY + HEAD_H);
    plungerRod.setAttribute('height', Math.max(0, ROD_BOTTOM - (headY + HEAD_H)));
  }

  // ---------- 다른 플로우와의 상호 배제 ----------
  function appHasOtherFlowActive() {
    return appEl.classList.contains('state-preparing')
      || appEl.classList.contains('state-ready')
      || appEl.classList.contains('state-injecting');
  }

  let genericState = 'idle'; // idle | preparing | ready | injecting
  let currentGeneric = null;
  let currentOnComplete = null; // 준비/주사 애니메이션이 끝났을 때 호출할 완료 콜백 (기본: completeGenericInjection)
  // null = 어떤 버튼도 "일반 처방 플로우"를 소유하고 있지 않음(감정 플로우 중이거나 완전 유휴).
  // 일반 플로우를 시작시킨 버튼만 이 값을 가지며, 그 버튼의 disabled/텍스트는
  // startGenericPrepare/Inject/complete가 직접 관리한다(관찰자와의 레이스 방지).
  let activeTriggerBtn = null;

  // "activeTriggerBtn이 아닌" 트리거 버튼만 동기화한다.
  function syncOtherTriggerButtons() {
    const blocked = genericState !== 'idle' || appHasOtherFlowActive();
    if (todayRxBtn !== activeTriggerBtn) todayRxBtn.disabled = blocked;
    const detailBtn = document.getElementById('rx-detail-action-btn');
    if (detailBtn && detailBtn !== activeTriggerBtn) detailBtn.disabled = blocked;
  }
  new MutationObserver(syncOtherTriggerButtons).observe(appEl, { attributes: true, attributeFilter: ['class'] });

  // ---------- 일반(비감정) 처방 실행 ----------
  // app.js가 소유한 홈 화면 요소들. 감정 플로우에서 쓰는 것과 같은 팔 그림/상태 문구를
  // 처방·타로·맘운 등 일반 플로우에서도 재사용해, 동작 인식 없이 탭으로도 주사를 놓게 한다.
  const genericArmTarget = document.getElementById('arm-target');
  const genericStatusText = document.getElementById('status-text');
  if (genericArmTarget) {
    // app.js에도 같은 요소의 클릭 리스너가 있지만 그쪽은 자기 state('ready')만 검사하므로
    // 두 리스너는 서로 배타적으로 동작한다(감정 플로우 / 일반 플로우 동시 진행 불가).
    genericArmTarget.addEventListener('click', () => {
      if (genericState === 'ready') startGenericInject();
    });
  }

  function startGenericPrepare(prescription, triggerBtn, onComplete) {
    if (genericState !== 'idle' || appHasOtherFlowActive()) return;
    activeTriggerBtn = triggerBtn || todayRxBtn;
    currentGeneric = prescription;
    currentOnComplete = onComplete || completeGenericInjection;
    genericState = 'preparing';
    actionBtn.disabled = true;
    activeTriggerBtn.disabled = true;
    activeTriggerBtn.textContent = '준비 중...';
    appEl.classList.add('rx-preparing');
    syncOtherTriggerButtons();

    // 처방 카테고리 색으로 주사약/뱃지를 물들인다 (기존 감정 플로우의 dose-tag/--dose-color 재사용)
    document.body.style.setProperty('--dose-color', prescription.color || '');
    liquid.style.fill = prescription.color || '';
    doseTagMg.textContent = prescription.emoji;
    doseTagLabel.textContent = `${prescription.title}`;
    doseCaption.textContent = prescription.diagnosis;
    doseTag.hidden = false;
    doseCaption.hidden = false;
    Core.playPrepareSound(1300);

    tween(1300, easeInOutCubic, (t) => {
      setSyringeByHeadY(HEAD_Y_IDLE + (HEAD_Y_READY - HEAD_Y_IDLE) * t);
    }, () => {
      genericState = 'ready';
      appEl.classList.remove('rx-preparing');
      appEl.classList.add('rx-ready');
      activeTriggerBtn.disabled = false;
      activeTriggerBtn.textContent = '주사 놓기';
      // 준비가 끝나면 홈 화면에 팔 그림(탭 영역)과 안내 문구를 띄운다.
      // 이게 없으면 처방센터/타로/맘운처럼 다른 탭에서 시작한 주사는, 홈 탭으로 옮겨진 뒤
      // 정작 누를 대상이 없어져(트리거 버튼은 숨겨진 탭에 있고 홈 버튼은 비활성) 동작 인식
      // 외에는 주사를 놓을 방법이 없었다.
      if (genericArmTarget) genericArmTarget.hidden = false;
      if (genericStatusText) genericStatusText.textContent = '준비되었어요. 팔을 눌러도 되고, 폰을 콕 찌르듯 움직여도 돼요';
      Core.playReadyChime();
    });
  }

  function startGenericInject() {
    if (genericState !== 'ready') return;
    genericState = 'injecting';
    appEl.classList.remove('rx-ready');
    appEl.classList.add('rx-injecting');
    activeTriggerBtn.disabled = true;
    activeTriggerBtn.textContent = '주사 중...';
    if (genericArmTarget) genericArmTarget.hidden = true;
    if (genericStatusText) genericStatusText.textContent = '마음에 천천히 전달되고 있어요';
    Core.playInjectPress();

    let dropletTriggered = false;
    tween(1100, easeInCubic, (t) => {
      setSyringeByHeadY(HEAD_Y_READY + (HEAD_Y_IDLE - HEAD_Y_READY) * t);
      if (t > 0.75 && !dropletTriggered) {
        dropletTriggered = true;
        droplet.setAttribute('r', 4.5);
        droplet.style.opacity = '1';
      }
    }, () => {
      appEl.classList.remove('rx-injecting');
      setTimeout(() => {
        droplet.setAttribute('r', 0);
        droplet.style.opacity = '0';
      }, 250);
      Core.playHealingChime();
      currentOnComplete();
    });
  }

  function resetGenericFlowState(triggerLabel) {
    genericState = 'idle';
    currentGeneric = null;
    actionBtn.disabled = false;
    // 흐름이 끝나거나 중단되어도 팔 그림과 안내 문구가 남아있지 않게 한다.
    if (genericArmTarget) genericArmTarget.hidden = true;
    Core.refreshSummary(); // 상태 문구를 평상시("오늘 마음 주사를 맞았어요")로 되돌린다
    if (activeTriggerBtn) {
      activeTriggerBtn.disabled = appHasOtherFlowActive();
      activeTriggerBtn.textContent = triggerLabel;
    }
    activeTriggerBtn = null;
    syncOtherTriggerButtons();
  }

  function completeGenericInjection() {
    const p = currentGeneric;
    const now = Date.now();
    recordRx({ prescriptionId: p.id, category: p.category, ts: now });
    // 게임 레이어(game.js)가 출석을 붙일 수 있도록 알린다.
    // app.js가 감정 처방 완료 때 쏘는 'maumjaro:emotion-injected'와 같은 역할이다.
    document.dispatchEvent(new CustomEvent('maumjaro:rx-injected', {
      detail: { prescriptionId: p.id, category: p.category, ts: now },
    }));

    doseTag.hidden = true;
    doseCaption.hidden = true;
    liquid.style.fill = '';

    showRxImageFade(p, () => showResultScreen(p, now));

    resetGenericFlowState('처방받기');
  }

  // ---------- 일반 처방용 모션 제스처 (app.js의 감정 플로우와 독립적인 리스너) ----------
  // 기준값과 계산 방식은 app.js의 감정 플로우와 반드시 같아야 한다.
  // 한쪽만 고치면 "홈에서는 되는데 타로에서는 안 된다" 같은 증상이 생긴다.
  const GENERIC_MOTION_THRESHOLD = 14;
  const GENERIC_MOTION_COOLDOWN_MS = 1500;
  const GENERIC_GRAVITY = 9.81;
  let lastGenericMotionTs = 0;
  window.addEventListener('devicemotion', (e) => {
    if (localStorage.getItem('maumjaro:motionOn') === 'off') return;
    if (genericState !== 'ready') return;
    // acceleration은 중력 제외, accelerationIncludingGravity는 중력 포함이라
    // 같은 기준값으로 비교하면 기기마다 필요한 세기가 달라진다. 중력을 뺀 크기로 통일한다.
    const mag = (() => {
      const a = e.acceleration;
      const m = (v) => Math.sqrt((v.x || 0) ** 2 + (v.y || 0) ** 2 + (v.z || 0) ** 2);
      if (a && a.x !== null && a.x !== undefined) return m(a);
      const g = e.accelerationIncludingGravity;
      if (!g || g.x === null || g.x === undefined) return null;
      return Math.abs(m(g) - GENERIC_GRAVITY);
    })();
    if (mag === null) return;
    const now = performance.now();
    if (mag > GENERIC_MOTION_THRESHOLD && now - lastGenericMotionTs > GENERIC_MOTION_COOLDOWN_MS) {
      lastGenericMotionTs = now;
      if (navigator.vibrate) navigator.vibrate(40);
      startGenericInject();
    }
  });

  // ---------- 트리거 버튼 공용 배선 (오늘의 카드 / 처방센터 상세에서 공유) ----------
  function switchToHomeTab() {
    const homeTabBtn = document.querySelector('.tab-btn[data-view="home"]');
    if (homeTabBtn) homeTabBtn.click();
  }

  function wireGenericTrigger(btnEl, p) {
    btnEl.onclick = () => {
      // 이 버튼이 이미 자기 자신의 "준비 완료" 상태를 소유하고 있으면
      // 아래의 "다른 처방 진행 중" 가드보다 먼저 주사를 놓는다.
      if (p.category !== 'emotion' && activeTriggerBtn === btnEl && genericState === 'ready') {
        startGenericInject();
        return;
      }
      if (genericState !== 'idle' || appHasOtherFlowActive()) {
        Core.showToast('지금 다른 처방이 진행 중이에요');
        return;
      }
      // 처방센터/랜덤 등 어디서 눌렀든, 주사는 항상 눈에 보이는 홈(주사기) 화면에서 진행한다.
      switchToHomeTab();
      Core.requestMotionPermission();
      if (p.category === 'emotion') {
        Core.launchEmotionFlow(p._legacyKey);
      } else {
        startGenericPrepare(p, btnEl);
      }
    };
  }

  // ---------- 커스텀 처방전 수신(공개) 화면 ----------
  function openCustomReveal(payload) {
    document.body.style.setProperty('--dose-color', '#b779ef');
    rxRevealDiagnosis.textContent = payload.d;
    rxRevealPatient.textContent = payload.p || '누군가';
    rxRevealPrescription.textContent = payload.rx;
    rxRevealWarning.textContent = payload.w || '개인차가 있을 수 있어요';
    rxRevealDoctor.textContent = payload.dr || '맘운자로';
    rxRevealOverlay.classList.add('show');
  }
  function closeCustomReveal() {
    rxRevealOverlay.classList.remove('show');
  }
  rxRevealOverlay.addEventListener('click', (e) => {
    if (e.target === rxRevealOverlay) closeCustomReveal();
  });
  rxRevealCloseBtn.addEventListener('click', closeCustomReveal);
  rxRevealMakeBtn.addEventListener('click', () => {
    closeCustomReveal();
    const rxTabBtn = document.querySelector('.tab-btn[data-view="rx"]');
    if (rxTabBtn) rxTabBtn.click();
    renderCustomForm();
  });

  // ---------- 커스텀 처방전 수신자 플로우: 주사를 놓아야 내용이 공개된다 ----------
  // 받는 사람 쪽엔 감정/카테고리 개념이 없으므로 recordRx는 절대 호출하지 않는다
  // (조회만으로는 기록이 남지 않는다는 기존 ?rx= 딥링크 원칙과 동일).
  function wireCustomIncomingTrigger(payload) {
    const syntheticP = {
      id: 'custom-incoming',
      category: 'custom',
      title: '저격 처방전',
      diagnosis: payload.p ? `${payload.p}님을 위한 처방` : '누군가를 위한 처방',
      emoji: '🎯',
      color: '#b779ef',
    };
    customIncomingEyebrow.textContent = '긴급 처방전 도착';
    customIncomingTitle.textContent = payload.p ? `${payload.p}님을 위한 처방전` : '나를 위한 처방전';
    customIncomingCard.hidden = false;

    function completeCustomReception() {
      doseTag.hidden = true;
      doseCaption.hidden = true;
      liquid.style.fill = '';
      customIncomingCard.hidden = true;
      showRxImageFade(syntheticP, () => openCustomReveal(payload));
      resetGenericFlowState('처방받기');
    }

    customIncomingBtn.onclick = () => {
      if (activeTriggerBtn === customIncomingBtn && genericState === 'ready') {
        startGenericInject();
        return;
      }
      if (genericState !== 'idle' || appHasOtherFlowActive()) {
        Core.showToast('지금 다른 처방이 진행 중이에요');
        return;
      }
      switchToHomeTab();
      Core.requestMotionPermission();
      startGenericPrepare(syntheticP, customIncomingBtn, completeCustomReception);
    };
  }

  // ---------- 외부 모듈(fortune.js 등)이 기존 주사 인터랙션을 재사용하기 위한 공용 배선 ----------
  // wireGenericTrigger/wireCustomIncomingTrigger와 완전히 동일한 준비→주사 로직이며,
  // 사주 계산 엔진 등 다른 기능이 이 UI를 대체하지 않고 그대로 재사용할 수 있도록 노출한다.
  function wireExternalTrigger(btnEl, syntheticPrescription, onComplete) {
    btnEl.onclick = () => {
      if (activeTriggerBtn === btnEl && genericState === 'ready') {
        startGenericInject();
        return;
      }
      if (genericState !== 'idle' || appHasOtherFlowActive()) {
        Core.showToast('지금 다른 처방이 진행 중이에요');
        return;
      }
      switchToHomeTab();
      Core.requestMotionPermission();
      startGenericPrepare(syntheticPrescription, btnEl, onComplete);
    };
  }

  // ---------- 감정에 맞춘 오늘의 처방 ----------
  // 왜 필요한가: pickTodaysPrescription()은 날짜 해시로만 뽑는다. 사용자가 홈에서
  // "외로움"을 골라도 오늘의 처방은 전혀 다른 것이 떠 있었다. 브랜드 원칙이
  // 운 → 마음 → 처방 → 주사인데 마음과 처방 사이가 끊겨 있던 셈이다.
  // 감정별 카테고리 대응표는 emotion-rx.js가 들고 있고, 여기서는 "그 카테고리에서
  // 오늘 치를 하나 골라 카드에 박아 준다"만 한다.
  //
  // 같은 날 같은 감정이면 같은 처방이 나와야 한다 — "오늘의 처방"이 볼 때마다
  // 바뀌면 그 이름이 거짓말이 된다. 그래서 날짜와 감정을 같이 해시한다.
  function setTodayPrescriptionFor(catId, seedKey) {
    // 주사가 진행 중일 때 카드를 갈아끼우면 눌린 버튼과 다른 처방이 들어간다.
    if (genericState !== 'idle') return null;
    const pool = ALL_PRESCRIPTIONS.filter((p) => p.category === catId);
    if (!pool.length) return null;
    const today = todayKey();
    const picked = pool[hashStr(`${today}|${seedKey || catId}|${personalSalt()}`) % pool.length];

    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(RX_RECENT_KEY) || 'null'); } catch (e) { /* 깨졌으면 새로 쓴다 */ }
    const recent = (saved && Array.isArray(saved.recent)) ? saved.recent : [];
    try {
      // pickTodaysPrescription()과 같은 규격으로 저장한다 — 새로고침해도 이 처방이 남는다.
      localStorage.setItem(RX_RECENT_KEY, JSON.stringify({
        date: today,
        id: picked.id,
        recent: recent.concat([picked.id]).slice(-RX_RECENT_DAYS),
      }));
    } catch (e) { /* 저장이 막혀도 화면에는 떠야 한다 */ }

    todayRxEmoji.textContent = picked.emoji;
    todayRxTitle.textContent = picked.title;
    todayRxDiagnosis.textContent = picked.diagnosis;
    todayRxCard.hidden = false;
    wireGenericTrigger(todayRxBtn, picked);
    return picked;
  }

  // ---------- 오늘의 처방 카드 렌더 ----------
  function renderTodayCard() {
    const p = pickTodaysPrescription();
    todayRxEmoji.textContent = p.emoji;
    todayRxTitle.textContent = p.title;
    todayRxDiagnosis.textContent = p.diagnosis;
    todayRxCard.hidden = false;
    wireGenericTrigger(todayRxBtn, p);
  }

  renderTodayCard();

  // ---------- 통합 기록(기존 감정 기록 + 새 처방 기록, 일/월/년) ----------
  // app.js의 renderHistory/renderDayView 등은 무변경으로 그대로 두고,
  // 기록 탭이 열릴 때/세그먼트를 바꿀 때 이 렌더러가 #history-content를 덮어써서 통합 화면을 보여준다.
  const historyContentEl = document.getElementById('history-content');
  const DOW_KR = ['일', '월', '화', '수', '목', '금', '토'];
  let unifiedPeriod = 'day';
  let unifiedMonthCursor = uStartOfMonth(new Date());
  let unifiedYearCursor = new Date().getFullYear();
  let unifiedSelectedDayKey = null;

  function uDateKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function uStartOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function uFormatDayLabel(d) {
    const today = new Date();
    const yest = new Date(); yest.setDate(today.getDate() - 1);
    if (Core.sameDay(d, today)) return `오늘 · ${d.getMonth() + 1}월 ${d.getDate()}일`;
    if (Core.sameDay(d, yest)) return `어제 · ${d.getMonth() + 1}월 ${d.getDate()}일`;
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW_KR[d.getDay()]})`;
  }
  function uFormatTime(d) {
    let h = d.getHours();
    const ampm = h < 12 ? '오전' : '오후';
    let h12 = h % 12; if (h12 === 0) h12 = 12;
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${ampm} ${h12}:${m}`;
  }
  function uBuildBarChart(items, opts) {
    const compact = opts && opts.compact;
    const max = Math.max(1, ...items.map((it) => it.count));
    const barsHtml = items.map((it) => {
      const h = it.count === 0 ? 3 : Math.max(6, Math.round((it.count / max) * (compact ? 100 : 140)));
      return `
        <div class="year-bar-col${it.count === 0 ? ' zero' : ''}${it.highlight ? ' highlight' : ''}">
          <span class="year-bar-count">${it.count > 0 ? it.count : ''}</span>
          <div class="year-bar" style="height:${h}px"></div>
          <span class="year-bar-label">${it.label}</span>
        </div>`;
    }).join('');
    return `<div class="year-bars${compact ? ' compact' : ''}">${barsHtml}</div>`;
  }

  function getUnifiedRecords() {
    const rx = loadRxRecords();
    const rxTsSet = new Set(rx.map((r) => r.ts));
    // maumjaro:records엔 있지만 rxRecords엔 없는 것 = 처방 시스템 도입 이전의 예전 감정 기록.
    // 어떤 감정이었는지는 알 수 없으므로 일반 "감정 처방"으로 표시한다.
    const legacy = Core.loadRecords()
      .filter((ts) => !rxTsSet.has(ts))
      .map((ts) => ({ id: `legacy_${ts}`, prescriptionId: null, category: 'emotion', ts }));
    return [...rx, ...legacy];
  }
  function resolveRecordDisplay(rec) {
    const p = rec.prescriptionId ? ALL_PRESCRIPTIONS.find((x) => x.id === rec.prescriptionId) : null;
    if (p) return { emoji: p.emoji, title: p.title };
    if (rec.category === 'emotion') return { emoji: '💉', title: '감정 처방' };
    return { emoji: '💊', title: '처방' };
  }

  function renderUnifiedHistory() {
    const records = getUnifiedRecords();
    if (unifiedPeriod === 'day') renderUnifiedDayView(records);
    else if (unifiedPeriod === 'month') renderUnifiedMonthView(records);
    else renderUnifiedYearView(records);
  }

  function renderUnifiedDayView(records) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const last14 = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      last14.push(d);
    }
    const countMap = new Map();
    records.forEach((r) => {
      const k = uDateKey(new Date(r.ts));
      countMap.set(k, (countMap.get(k) || 0) + 1);
    });
    const chartItems = last14.map((d) => ({
      label: String(d.getDate()),
      count: countMap.get(uDateKey(d)) || 0,
      highlight: Core.sameDay(d, today),
    }));
    const chartTotal = chartItems.reduce((a, b) => a + b.count, 0);
    const chartHtml = `
      <div class="chart-section">
        <div class="chart-title">최근 14일 <strong>${chartTotal}</strong>번</div>
        ${uBuildBarChart(chartItems)}
      </div>`;

    if (records.length === 0) {
      historyContentEl.innerHTML = chartHtml + '<p class="empty-msg">아직 기록이 없어요.<br/>첫 처방을 받아보세요.</p>';
      return;
    }
    const groups = new Map();
    records.forEach((r) => {
      const key = uDateKey(new Date(r.ts));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    });
    const keys = Array.from(groups.keys()).sort().reverse();
    let html = '';
    keys.forEach((key) => {
      const list = groups.get(key).slice().sort((a, b) => a.ts - b.ts);
      const label = uFormatDayLabel(new Date(list[0].ts));
      const chips = list.map((r) => {
        const { emoji } = resolveRecordDisplay(r);
        return `<span class="time-chip">${emoji} ${uFormatTime(new Date(r.ts))}</span>`;
      }).join('');
      html += `
        <div class="day-group">
          <div class="day-group-head">
            <span class="date">${label}</span>
            <span class="count">${list.length}회</span>
          </div>
          <div class="time-chips">${chips}</div>
        </div>`;
    });
    historyContentEl.innerHTML = chartHtml + html;
  }

  function renderUnifiedMonthView(records) {
    const y = unifiedMonthCursor.getFullYear();
    const m = unifiedMonthCursor.getMonth();
    const firstDow = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const countByDate = new Map();
    records.forEach((r) => {
      const d = new Date(r.ts);
      if (d.getFullYear() === y && d.getMonth() === m) {
        const k = uDateKey(d);
        countByDate.set(k, (countByDate.get(k) || 0) + 1);
      }
    });
    const monthTotal = Array.from(countByDate.values()).reduce((a, b) => a + b, 0);

    let dowHtml = DOW_KR.map((d) => `<div class="cal-dow">${d}</div>`).join('');
    let cellsHtml = '';
    for (let i = 0; i < firstDow; i++) cellsHtml += '<div class="cal-cell blank"></div>';
    const today = new Date();
    const chartItems = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(y, m, day);
      const key = uDateKey(cellDate);
      const cnt = countByDate.get(key) || 0;
      const isToday = Core.sameDay(cellDate, today);
      cellsHtml += `<div class="cal-cell${cnt > 0 ? ' has-record' : ''}${isToday ? ' today' : ''}" data-key="${key}">
          <span>${day}</span>
          ${cnt > 0 ? '<span class="badge"></span>' : ''}
        </div>`;
      const showLabel = day === 1 || day === daysInMonth || day % 5 === 0;
      chartItems.push({ label: showLabel ? String(day) : '', count: cnt, highlight: isToday });
    }

    historyContentEl.innerHTML = `
      <div class="period-nav">
        <button id="u-month-prev">‹</button>
        <span class="period-label">${y}년 ${m + 1}월</span>
        <button id="u-month-next">›</button>
      </div>
      <div class="period-total">이번 달 <strong>${monthTotal}</strong>번</div>
      <div class="chart-section">${uBuildBarChart(chartItems, { compact: true })}</div>
      <div class="calendar-grid">${dowHtml}${cellsHtml}</div>
      <div id="u-day-detail-slot"></div>
    `;

    document.getElementById('u-month-prev').addEventListener('click', () => {
      unifiedMonthCursor = new Date(y, m - 1, 1);
      renderUnifiedMonthView(getUnifiedRecords());
    });
    document.getElementById('u-month-next').addEventListener('click', () => {
      unifiedMonthCursor = new Date(y, m + 1, 1);
      renderUnifiedMonthView(getUnifiedRecords());
    });

    historyContentEl.querySelectorAll('.cal-cell.has-record').forEach((cell) => {
      cell.addEventListener('click', () => {
        unifiedSelectedDayKey = cell.dataset.key;
        renderUnifiedDayDetail(records, unifiedSelectedDayKey);
      });
    });

    if (unifiedSelectedDayKey && countByDate.has(unifiedSelectedDayKey)) {
      renderUnifiedDayDetail(records, unifiedSelectedDayKey);
    }
  }

  function renderUnifiedDayDetail(records, key) {
    const slot = document.getElementById('u-day-detail-slot');
    if (!slot) return;
    const list = records.filter((r) => uDateKey(new Date(r.ts)) === key).sort((a, b) => a.ts - b.ts);
    if (list.length === 0) { slot.innerHTML = ''; return; }
    const label = uFormatDayLabel(new Date(list[0].ts));
    const chips = list.map((r) => {
      const { emoji } = resolveRecordDisplay(r);
      return `<span class="time-chip">${emoji} ${uFormatTime(new Date(r.ts))}</span>`;
    }).join('');
    slot.innerHTML = `
      <div class="day-detail">
        <div class="date">${label} · ${list.length}회</div>
        <div class="time-chips">${chips}</div>
      </div>`;
  }

  function renderUnifiedYearView(records) {
    const y = unifiedYearCursor;
    const counts = new Array(12).fill(0);
    records.forEach((r) => {
      const d = new Date(r.ts);
      if (d.getFullYear() === y) counts[d.getMonth()]++;
    });
    const total = counts.reduce((a, b) => a + b, 0);
    const max = Math.max(1, ...counts);

    let barsHtml = '';
    for (let i = 0; i < 12; i++) {
      const c = counts[i];
      const h = c === 0 ? 3 : Math.max(6, Math.round((c / max) * 140));
      barsHtml += `
        <div class="year-bar-col${c === 0 ? ' zero' : ''}">
          <span class="year-bar-count">${c > 0 ? c : ''}</span>
          <div class="year-bar" style="height:${h}px"></div>
          <span class="year-bar-label">${i + 1}월</span>
        </div>`;
    }

    historyContentEl.innerHTML = `
      <div class="period-nav">
        <button id="u-year-prev">‹</button>
        <span class="period-label">${y}년</span>
        <button id="u-year-next">›</button>
      </div>
      <div class="period-total">올해 총 <strong>${total}</strong>번</div>
      <div class="year-bars">${barsHtml}</div>
    `;

    document.getElementById('u-year-prev').addEventListener('click', () => {
      unifiedYearCursor = y - 1;
      renderUnifiedYearView(getUnifiedRecords());
    });
    document.getElementById('u-year-next').addEventListener('click', () => {
      unifiedYearCursor = y + 1;
      renderUnifiedYearView(getUnifiedRecords());
    });
  }

  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      unifiedPeriod = btn.dataset.period;
      renderUnifiedHistory();
    });
  });

  // ---------- 처방센터 ----------
  const viewRx = document.getElementById('view-rx');
  const rxCenterContent = document.getElementById('rx-center-content');
  const RARITY_LABEL = { common: '흔함', rare: '레어', epic: '에픽' };

  // ---------- 처방을 9:16 처방전 이미지로 (친구 저격 처방전과 같은 서식) ----------
  // 왜 필요한가: 처방 공유는 shareOrCopy()의 텍스트+링크뿐이었는데, 인스타그램은
  // 이미지가 없으면 스토리·피드에 아예 못 올린다. X는 올라가도 링크만으로는 안 띈다.
  //
  // 서식은 새로 만들지 않고 #rx-story-capture(친구 저격 처방전)를 그대로 쓴다.
  // 처방은 원래 진단서라 이 처방전 서식에 그대로 들어맞고, 이미 검증된 레이아웃이다.
  //
  // 다만 공개 게시물이라 두 곳을 바꾼다:
  //   배지   "🚨 긴급 처방전 도착"(받는 사람이 정해진 말) → "💊 오늘의 처방"
  //   하단   "검색창에 '맘운자로' 검색"                  → 실제 주소
  // 그리고 저격 처방전에는 없는 증상·부작용 칸을 연다. 처방에서 제일 재미있는
  // 부분이 거기라 빼면 카드가 심심해진다.

  const SITE_URL = 'https://maumjaro.minimalbreeze.com/';

  // 공유 이미지에는 오래된 이모지만 쓴다. html2canvas는 "이 폰의 글꼴"을 그림으로
  // 굽기 때문에, 글꼴에 없는 이모지는 두부(□)로 박힌 채 남의 타임라인에 올라간다.
  // 🫠는 2021년(Emoji 14.0)에 추가돼 구형 안드로이드에 없다. 앱 화면은 원래대로 둔다.
  const CARD_EMOJI_FALLBACK = { '🫠': '😩' };

  // #rx-story-capture 한 벌을 두 용도가 나눠 쓰므로, 채우는 일은 여기 한 곳에 모은다.
  // 안 넘긴 칸은 이전 호출의 값이 남지 않도록 매번 명시적으로 비우거나 감춘다.
  function fillStoryCard(o) {
    rxStoryBadge.textContent = o.badge;
    rxStoryBannerEmoji.textContent = o.bannerEmoji;
    rxStoryDiagnosis.textContent = o.diagnosis || '';
    rxStoryPatient.textContent = o.patient || '';
    rxStoryPrescription.textContent = o.prescription || '';
    rxStoryWarning.textContent = o.warning || '개인차가 있을 수 있어요';
    rxStoryDoctor.textContent = o.doctor || '';
    rxStoryFooter.textContent = o.footer;

    rxStorySymptom.textContent = o.symptom || '';
    rxStorySymptomBlock.hidden = !o.symptom;
    rxStorySide.textContent = o.sideEffect || '';
    rxStorySideBlock.hidden = !o.sideEffect;
  }

  // 채워둔 #rx-story-capture를 PNG로 굽는다. 실패하면 null.
  async function captureStoryBlob() {
    // 캡처 라이브러리는 첫 화면 이후에 받으므로 여기서 준비를 기다린다.
    if (typeof window.html2canvas !== 'function' && window.MaumjaroLib) {
      try { await window.MaumjaroLib.html2canvas(); } catch (e) { /* 아래에서 걸러진다 */ }
    }
    if (typeof window.html2canvas !== 'function') return null;
    // 이모지 글꼴이 늦게 붙으면 두부(□)로 찍힌다. 한 프레임 양보해 레이아웃을 확정시킨다.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const canvas = await window.html2canvas(rxStoryCapture, {
        width: 540, height: 960, scale: 2, backgroundColor: '#fffdf9',
      });
      return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    } catch (e) {
      return null;
    }
  }

  // 처방 하나를 처방전 이미지로 공유한다.
  // 이미지가 안 만들어지거나 파일 공유를 못 쓰는 환경이면 예전처럼 텍스트+링크로 나간다.
  async function shareRxAsImage(p, btnEl) {
    const myName = (localStorage.getItem('maumjaro:username') || '').trim();
    fillStoryCard({
      badge: '💊 오늘의 처방',
      bannerEmoji: CARD_EMOJI_FALLBACK[p.emoji] || p.emoji,
      diagnosis: p.diagnosis,
      patient: myName || '나',
      symptom: p.symptom,
      prescription: p.prescription,
      sideEffect: p.sideEffect,
      warning: p.warning,
      doctor: '맘운자로',
      footer: 'maumjaro.minimalbreeze.com',
    });

    const text = p.shareText + FORTUNE_HOOK_LINE;
    const label = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = '준비 중...';
    try {
      const blob = await captureStoryBlob();
      if (!blob) { shareOrCopy(text, SITE_URL, 'rx'); return; }

      const filename = `맘운자로_처방_${p.title}.png`;
      const file = new File([blob], filename, { type: 'image/png' });
      // 이미지와 함께 본문·링크를 싣는다.
      //
      // 한때 이미지만 넘겼다. 텍스트를 같이 실으면 iOS가 여러 항목으로 취급해
      // 인스타가 스토리 대신 일반 공유로만 받는다는 추정 때문이었는데, 확인되지 않은
      // 추정이었고 대가가 확실했다 — 스레드·X·카톡은 링크가 없으면 눌러서 들어올
      // 방법이 사라진다. 공유로 사람을 데려오는 게 목적인 앱에서 이건 치명적이다.
      // 인스타는 어차피 이미지만 가져가고, 그쪽은 카드 하단 주소가 대신한다.
      // 즉 링크를 넣어서 잃는 것은 불확실하고, 빼서 잃는 것은 확실하다.
      const shareUrl = window.MaumjaroUtm ? window.MaumjaroUtm.tag(SITE_URL, 'rx') : SITE_URL;
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text: `${text}\n${shareUrl}`, title: '맘운자로 처방' });
        } catch (e) {
          if (!e || e.name !== 'AbortError') shareOrCopy(text, SITE_URL, 'rx');
        }
        return;
      }

      // 파일 공유 미지원(주로 데스크톱): 이미지를 내려받고 텍스트는 따로 처리한다.
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = filename;
      link.href = objUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      Core.showToast('이미지를 저장했어요 🖼️');
      shareOrCopy(text, SITE_URL, 'rx');
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = label;
    }
  }

  function rxCategoryCount(catId) {
    return ALL_PRESCRIPTIONS.filter((p) => p.category === catId).length;
  }

  function renderRxGrid() {
    const tiles = RX_CATEGORIES.map((c) => {
      if (c.id === 'random') {
        return `
          <div class="rx-category-tile" data-cat="random">
            <span class="rx-category-emoji">${c.emoji}</span>
            <span class="rx-category-label">${c.label}</span>
            <span class="rx-category-count">탭해서 뽑기</span>
          </div>`;
      }
      const count = rxCategoryCount(c.id);
      return `
        <div class="rx-category-tile${count === 0 ? ' empty' : ''}" data-cat="${c.id}">
          <span class="rx-category-emoji">${c.emoji}</span>
          <span class="rx-category-label">${c.label}</span>
          <span class="rx-category-count">${count > 0 ? `${count}개` : '곧 추가돼요'}</span>
        </div>`;
    }).join('');
    rxCenterContent.innerHTML = `
      <div class="rx-nav-header">
        <span class="rx-nav-title">🏥 처방센터</span>
        <button class="rx-friend-quick-btn" id="rx-sent-history-btn" type="button">📋 보낸 기록</button>
      </div>
      <button class="rx-custom-cta" id="rx-custom-cta-btn" type="button">
        <span class="rx-custom-cta-emoji">✍️</span>
        <span class="rx-custom-cta-text">
          <span class="rx-custom-cta-title">커스텀 진료실</span>
          <span class="rx-custom-cta-sub">친구를 저격하는 나만의 처방전 만들기</span>
        </span>
        <span class="rx-custom-cta-arrow">›</span>
      </button>
      <div class="rx-category-grid">${tiles}</div>`;

    document.getElementById('rx-sent-history-btn').addEventListener('click', openSentHistory);
    document.getElementById('rx-custom-cta-btn').addEventListener('click', renderCustomForm);

    rxCenterContent.querySelectorAll('.rx-category-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        const catId = tile.dataset.cat;
        if (catId === 'random') {
          runRandomPrescription();
          return;
        }
        if (rxCategoryCount(catId) === 0) {
          Core.showToast('이 카테고리는 곧 추가돼요 🚧');
          return;
        }
        renderRxList(catId);
      });
    });
  }

  // ---------- 커스텀 진료실 (UGC 처방전 만들기, Phase 1: 폼 + 미리보기만) ----------
  const CUSTOM_FIELD_LIMITS = { p: 10, d: 15, rx: 30, w: 30, dr: 10 };
  function renderCustomForm() {
    const myName = (localStorage.getItem('maumjaro:username') || '').trim();
    const templateBtns = CUSTOM_TEMPLATES.map((t, i) => `
      <button class="rx-custom-template-btn" type="button" data-idx="${i}">${t.label}</button>`).join('');

    rxCenterContent.innerHTML = `
      <div class="rx-nav-header">
        <button class="rx-back-btn" id="rx-custom-back" type="button">‹</button>
        <span class="rx-nav-title">✍️ 커스텀 진료실</span>
      </div>

      <p class="rx-custom-hint">💛 상대방이 속상해할 만한 내용은 피해주세요. 재미로 웃고 넘길 수 있는 선까지만!</p>

      <div class="rx-custom-templates">${templateBtns}</div>

      <div class="rx-custom-field">
        <label class="rx-slip-key" for="rx-custom-p">환자명</label>
        <input type="text" id="rx-custom-p" class="rx-custom-input" maxlength="${CUSTOM_FIELD_LIMITS.p}" placeholder="예: 민지" />
        <span class="rx-custom-counter" id="rx-custom-p-count">0/${CUSTOM_FIELD_LIMITS.p}</span>
      </div>
      <div class="rx-custom-field">
        <label class="rx-slip-key" for="rx-custom-d">진단명</label>
        <input type="text" id="rx-custom-d" class="rx-custom-input" maxlength="${CUSTOM_FIELD_LIMITS.d}" placeholder="예: 야식 참을성 결핍증" />
        <span class="rx-custom-counter" id="rx-custom-d-count">0/${CUSTOM_FIELD_LIMITS.d}</span>
      </div>
      <div class="rx-custom-field">
        <label class="rx-slip-key" for="rx-custom-rx">처방 내용</label>
        <input type="text" id="rx-custom-rx" class="rx-custom-input" maxlength="${CUSTOM_FIELD_LIMITS.rx}" placeholder="예: 오늘 저녁은 굶는 셈 치기" />
        <span class="rx-custom-counter" id="rx-custom-rx-count">0/${CUSTOM_FIELD_LIMITS.rx}</span>
      </div>
      <div class="rx-custom-field">
        <label class="rx-slip-key" for="rx-custom-w">주의사항</label>
        <input type="text" id="rx-custom-w" class="rx-custom-input" maxlength="${CUSTOM_FIELD_LIMITS.w}" placeholder="예: 내일 더 배고파질 수 있음" />
        <span class="rx-custom-counter" id="rx-custom-w-count">0/${CUSTOM_FIELD_LIMITS.w}</span>
      </div>
      <div class="rx-custom-field">
        <label class="rx-slip-key" for="rx-custom-dr">처방의</label>
        <input type="text" id="rx-custom-dr" class="rx-custom-input" maxlength="${CUSTOM_FIELD_LIMITS.dr}" placeholder="예: 맘운자로" value="${myName}" />
        <span class="rx-custom-counter" id="rx-custom-dr-count">${myName.length}/${CUSTOM_FIELD_LIMITS.dr}</span>
      </div>

      <div class="rx-custom-preview" id="rx-custom-preview">
        <div class="rx-slip-header"><span class="rx-slip-hospital">🏥 맘운자로 처방전</span></div>
        <div class="rx-slip-row"><span class="rx-slip-key">환자명</span><span class="rx-slip-value" id="rx-custom-preview-p">-</span></div>
        <div class="rx-slip-row"><span class="rx-slip-key">진단명</span><span class="rx-slip-value" id="rx-custom-preview-d">-</span></div>
        <p class="rx-slip-text" id="rx-custom-preview-rx">-</p>
        <p class="rx-slip-text" id="rx-custom-preview-w">-</p>
        <div class="rx-slip-row"><span class="rx-slip-key">처방의</span><span class="rx-slip-value" id="rx-custom-preview-dr">-</span></div>
      </div>

      <button class="action-btn rx-custom-submit-btn" id="rx-custom-submit-btn" type="button">💉 처방전 완성하고 공유하기</button>
    `;

    document.getElementById('rx-custom-back').addEventListener('click', renderRxGrid);

    const fields = ['p', 'd', 'rx', 'w', 'dr'];
    fields.forEach((key) => {
      const input = document.getElementById(`rx-custom-${key}`);
      const counter = document.getElementById(`rx-custom-${key}-count`);
      const previewEl = document.getElementById(`rx-custom-preview-${key}`);
      const updatePreview = () => {
        const val = input.value.trim();
        counter.textContent = `${input.value.length}/${CUSTOM_FIELD_LIMITS[key]}`;
        previewEl.textContent = val || '-';
      };
      input.addEventListener('input', updatePreview);
      updatePreview();
    });

    rxCenterContent.querySelectorAll('.rx-custom-template-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = CUSTOM_TEMPLATES[Number(btn.dataset.idx)];
        if (!t) return;
        ['d', 'rx', 'w'].forEach((key) => {
          const input = document.getElementById(`rx-custom-${key}`);
          input.value = t[key];
          input.dispatchEvent(new Event('input'));
        });
      });
    });

    document.getElementById('rx-custom-submit-btn').addEventListener('click', () => {
      const p = document.getElementById('rx-custom-p').value.trim();
      const d = document.getElementById('rx-custom-d').value.trim();
      const rx = document.getElementById('rx-custom-rx').value.trim();
      const w = document.getElementById('rx-custom-w').value.trim();
      const dr = document.getElementById('rx-custom-dr').value.trim();
      if (!p || !d || !rx) {
        Core.showToast('환자명·진단명·처방 내용은 꼭 입력해주세요');
        return;
      }
      const payload = { p, d, rx, w, dr: dr || '맘운자로', ts: Date.now() };
      const url = buildCustomShareUrl(payload);
      recordFriendSend({
        recipient: p,
        prescriptionId: null,
        category: 'custom',
        title: d,
        emoji: '🎯',
        ts: payload.ts,
      });
      renderCustomShareResult(payload, url);
    });
  }

  // ---------- 인스타 스토리용 9:16 이미지 저장 (화면 밖 전용 컨테이너를 캡처) ----------
  async function saveCustomStoryImage(payload, btnEl) {
    if (typeof window.html2canvas !== 'function') {
      Core.showToast('이미지 저장을 사용할 수 없어요. 화면을 캡처해주세요');
      return;
    }
    // 이 컨테이너는 처방센터 공유와 함께 쓰므로, 이쪽 값도 fillStoryCard로 채운다.
    // 그래야 저쪽이 열어둔 증상·부작용 칸이 여기 남아 있지 않는다.
    fillStoryCard({
      badge: '🚨 긴급 처방전 도착',
      bannerEmoji: '🎯',
      diagnosis: payload.d,
      patient: payload.p,
      prescription: payload.rx,
      warning: payload.w,
      doctor: payload.dr,
      footer: "📱 검색창에 '맘운자로' 검색 · maumjaro",
    });

    const originalLabel = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = '준비 중...';
    const filename = `맘운자로_저격처방전_${formatSlipDate(Date.now())}.png`;
    try {
      const canvas = await window.html2canvas(rxStoryCapture, { width: 540, height: 960, scale: 2, backgroundColor: '#fffdf9' });
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('canvas.toBlob returned null');
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: '맘운자로 저격 처방전' });
        Core.showToast('공유 시트에서 인스타 스토리에 올려보세요 📸');
        return;
      }
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = filename;
      link.href = objUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      Core.showToast('이미지를 저장했어요. 스토리에 올려보세요 📸');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      Core.showToast('이미지 저장에 실패했어요. 화면을 캡처해주세요');
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = originalLabel;
    }
  }

  function renderCustomShareResult(payload, url) {
    const shareText = `🚨 ${payload.p}님을 위한 맞춤 처방전이 도착했어요! 지금 확인해보세요` + FORTUNE_HOOK_LINE;
    rxCenterContent.innerHTML = `
      <div class="rx-nav-header">
        <button class="rx-back-btn" id="rx-custom-share-back" type="button">‹</button>
        <span class="rx-nav-title">✅ 처방전 완성!</span>
      </div>

      <div class="rx-custom-preview">
        <div class="rx-slip-header"><span class="rx-slip-hospital">🏥 맘운자로 처방전</span></div>
        <div class="rx-slip-row"><span class="rx-slip-key">환자명</span><span class="rx-slip-value">${payload.p}</span></div>
        <div class="rx-slip-row"><span class="rx-slip-key">진단명</span><span class="rx-slip-value">${payload.d}</span></div>
        <p class="rx-slip-text">${payload.rx}</p>
        <p class="rx-slip-text">${payload.w || ''}</p>
        <div class="rx-slip-row"><span class="rx-slip-key">처방의</span><span class="rx-slip-value">${payload.dr}</span></div>
      </div>

      <p class="rx-friend-link">${url}</p>
      <button class="action-btn rx-custom-submit-btn" id="rx-custom-share-send-btn" type="button">📤 친구에게 보내기</button>
      <button class="rx-cta-btn" id="rx-custom-share-story-btn" type="button">📸 스토리 이미지로 저장</button>
      <button class="rx-cta-btn" id="rx-custom-share-copy-btn" type="button">🔗 링크만 복사하기</button>
    `;

    document.getElementById('rx-custom-share-back').addEventListener('click', renderRxGrid);
    document.getElementById('rx-custom-share-send-btn').addEventListener('click', () => shareOrCopy(shareText, url, 'custom'));
    // 위 세 버튼은 전부 "내가 만든 처방전을 특정한 사람에게 보내는" 경로다.
    // 스레드처럼 여러 사람이 보는 곳에 올리는 글 공유는 성격이 달라 따로 둔다.
    if (window.MaumjaroThreads) {
      window.MaumjaroThreads.mountButton({
        after: document.getElementById('rx-custom-share-copy-btn'),
        kind: 'custom',
        fact: '직접 만든 처방전',
      });
    }
    document.getElementById('rx-custom-share-story-btn').addEventListener('click', (e) => {
      saveCustomStoryImage(payload, e.currentTarget);
    });
    document.getElementById('rx-custom-share-copy-btn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(url);
        Core.showToast('링크를 복사했어요 📋');
      } catch (e) {
        Core.showToast('복사에 실패했어요. 직접 선택해서 복사해주세요');
      }
    });
  }

  function renderRxList(catId) {
    const meta = getCategoryMeta(catId);
    const items = ALL_PRESCRIPTIONS.filter((p) => p.category === catId);
    const cards = items.map((p) => `
      <div class="rx-list-card" data-id="${p.id}">
        <span class="rx-list-emoji">${p.emoji}</span>
        <div class="rx-list-body">
          <div class="rx-list-title-row">
            <span class="rx-list-title">${p.title}</span>
            <span class="rx-rarity-badge rx-rarity-${p.rarity}">${RARITY_LABEL[p.rarity] || p.rarity}</span>
          </div>
          <div class="rx-list-desc">${p.diagnosis}</div>
        </div>
      </div>`).join('');
    rxCenterContent.innerHTML = `
      <div class="rx-nav-header">
        <button class="rx-back-btn" id="rx-list-back" type="button">‹</button>
        <span class="rx-nav-title">${meta ? `${meta.emoji} ${meta.label}` : '처방 목록'}</span>
      </div>
      ${cards || '<p class="rx-empty-msg">아직 처방이 없어요</p>'}`;

    document.getElementById('rx-list-back').addEventListener('click', renderRxGrid);
    rxCenterContent.querySelectorAll('.rx-list-card').forEach((card) => {
      card.addEventListener('click', () => renderRxDetail(card.dataset.id, catId));
    });
  }

  function renderRxDetail(prescriptionId, fromCatId, opts) {
    const p = ALL_PRESCRIPTIONS.find((x) => x.id === prescriptionId);
    if (!p) { renderRxGrid(); return; }
    const fromRandom = !!(opts && opts.fromRandom);
    rxCenterContent.innerHTML = `
      <div class="rx-nav-header">
        <button class="rx-back-btn" id="rx-detail-back" type="button">‹</button>
        <span class="rx-nav-title">${p.title}</span>
      </div>
      <div class="rx-detail-card">
        <div class="rx-detail-emoji">${p.emoji}</div>
        <div class="rx-detail-title">${p.title}</div>
        <div class="rx-detail-diagnosis">${p.diagnosis}</div>
        <p class="rx-detail-symptom">${p.symptom}</p>
        <button class="action-btn rx-detail-action-btn" id="rx-detail-action-btn" type="button">처방받기</button>
        <button class="rx-friend-quick-btn" id="rx-detail-friend-btn" type="button" style="width:100%;margin-top:10px;">💌 친구에게 보내기</button>
        <button class="rx-friend-quick-btn" id="rx-detail-card-btn" type="button" style="width:100%;margin-top:8px;">📸 이미지로 공유</button>
      </div>`;

    document.getElementById('rx-detail-back').addEventListener('click', () => {
      if (fromRandom) renderRxGrid();
      else renderRxList(fromCatId);
    });
    const detailBtn = document.getElementById('rx-detail-action-btn');
    wireGenericTrigger(detailBtn, p);
    syncOtherTriggerButtons();
    document.getElementById('rx-detail-friend-btn').addEventListener('click', () => openFriendShareOverlay(p));

    const cardBtn = document.getElementById('rx-detail-card-btn');
    cardBtn.addEventListener('click', () => shareRxAsImage(p, cardBtn));

    // 스레드는 글이 본문인 플랫폼이라 이미지 없는 글 공유를 따로 둔다(threads-share.js).
    // 처방 제목과 진단명이 "오늘 나온 결과 한 줄"이라 그대로 문구 재료로 넘긴다.
    if (window.MaumjaroThreads) {
      window.MaumjaroThreads.mountButton({
        anchor: rxCenterContent.querySelector('.rx-detail-card'),
        kind: 'rx',
        fact: `${p.title} · ${p.diagnosis}`,
      });
    }
  }

  // ---------- 랜덤 처방 (슬롯머신) ----------
  function renderRxRandomSpin() {
    rxCenterContent.innerHTML = `
      <div class="rx-nav-header">
        <button class="rx-back-btn" id="rx-random-back" type="button">‹</button>
        <span class="rx-nav-title">🎰 오늘의 랜덤 처방</span>
      </div>
      <div class="rx-random-spin">
        <div class="rx-random-spin-emoji">🎲</div>
        <p class="rx-random-spin-text">오늘 당신에게 필요한 것은...</p>
      </div>`;
    document.getElementById('rx-random-back').addEventListener('click', renderRxGrid);
  }

  let lastRandomAttemptTs = 0;
  function runRandomPrescription() {
    const now = performance.now();
    if (now - lastRandomAttemptTs < 1500) return; // 연타 방지
    lastRandomAttemptTs = now;
    if (!ALL_PRESCRIPTIONS.length) {
      Core.showToast('처방 데이터를 불러오지 못했어요');
      return;
    }

    const rxTabBtn = document.querySelector('.tab-btn[data-view="rx"]');
    if (rxTabBtn) rxTabBtn.click();
    renderRxRandomSpin();

    setTimeout(() => {
      const idx = Math.floor(Math.random() * ALL_PRESCRIPTIONS.length);
      const p = ALL_PRESCRIPTIONS[idx];
      if (!p) return;
      renderRxDetail(p.id, p.category, { fromRandom: true });
    }, 1100);
  }

  // ---------- 탭 전환 시 처방센터 뷰 노출 (app.js의 기존 탭 리스너는 무변경, 별도 리스너 추가) ----------
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      viewRx.hidden = view !== 'rx';
      if (view === 'rx') renderRxGrid();
      if (view === 'history') renderUnifiedHistory();
    });
  });

  // ---------- 공유 딥링크 진입 처리 (?rx=<id>&from=<보낸사람>) ----------
  // 카톡 링크 미리보기(og:title/og:description)가 "누군가 당신을 위한 처방전을 보냈습니다 /
  // 주사를 놓아야 확인할 수 있습니다"라고 약속하므로, 받는 사람 경험도 그 약속과 일치시킨다.
  // 커스텀 처방전(?custom=)과 완전히 같은 방식이며, 기존 주사 인터랙션을 그대로 재사용한다.
  // 조회만으로는 기록을 남기지 않는다는 기존 원칙은 유지한다(recordRx 호출 없음).
  function wireSharedRxIncoming(shared, senderName) {
    const syntheticP = {
      id: 'shared-incoming',
      category: shared.category,
      title: shared.title,
      diagnosis: senderName ? `${senderName}님이 보낸 처방` : '누군가 보낸 처방',
      emoji: shared.emoji,
      color: shared.color || '',
    };
    customIncomingEyebrow.textContent = '💌 친구가 보낸 처방';
    customIncomingTitle.textContent = senderName ? `${senderName}님이 보냈어요` : '나를 위한 처방전';
    customIncomingCard.hidden = false;

    wireExternalTrigger(customIncomingBtn, syntheticP, () => {
      doseTag.hidden = true;
      doseCaption.hidden = true;
      liquid.style.fill = '';
      customIncomingCard.hidden = true;
      // 받는 사람에게도 평소와 같은 결과 화면을 보여준다. 이 화면의
      // "💌 친구에게 처방하기" 버튼을 통해 바이럴 루프가 그대로 이어진다.
      showRxImageFade(shared, () => showResultScreen(shared));
      resetGenericFlowState('처방받기');
    });
  }

  try {
    const params = new URLSearchParams(location.search);
    const sharedId = params.get('rx');
    // ?custom= 링크가 우선이다 — 두 수신 카드가 같은 DOM을 쓰므로 동시에 띄우지 않는다.
    if (sharedId && !params.get('custom')) {
      const shared = ALL_PRESCRIPTIONS.find((p) => p.id === sharedId);
      if (shared) {
        switchToHomeTab();
        wireSharedRxIncoming(shared, (params.get('from') || '').trim().slice(0, 12));
      }
    }
  } catch (e) {
    // 잘못된 URL 형식이어도 앱은 정상적으로 계속 동작해야 한다.
  }

  // ---------- 커스텀 처방전 딥링크 진입 처리 (?custom=<LZString>) ----------
  // 손상되었거나 LZString 로딩에 실패한 링크는 조용히 무시하고 평소처럼 홈이 보인다.
  try {
    const customRaw = new URLSearchParams(location.search).get('custom');
    if (customRaw) {
      const payload = decodeCustomPayload(customRaw);
      if (payload) {
        switchToHomeTab();
        wireCustomIncomingTrigger(payload);
      }
    }
  } catch (e) {
    // 손상된 링크여도 앱은 정상적으로 계속 동작해야 한다.
  }

  // ---------- 설정 확장: 동작 센서 on/off, 완료 효과 on/off, 기록 초기화 ----------
  const motionToggleBtn = document.getElementById('motion-toggle');
  const fadeToggleBtn = document.getElementById('fade-toggle');
  const settingsResetBtn = document.getElementById('settings-reset-btn');

  let motionOn = localStorage.getItem('maumjaro:motionOn') !== 'off';
  let imageFadeOn = localStorage.getItem('maumjaro:imageFadeOn') !== 'off';

  // 방문 집계 제외. index.html의 GA4 스니펫과 같은 키를 쓴다(?noga=1로도 켜진다).
  // 다른 토글과 반대로 "켜짐 = 집계 안 함"이라, 라벨을 상태 그대로 적어 헷갈리지 않게 한다.
  const nogaToggleBtn = document.getElementById('noga-toggle');
  const NOGA_KEY = 'maumjaro:noAnalytics';
  let nogaOn = false;
  try { nogaOn = localStorage.getItem(NOGA_KEY) === '1'; } catch (e) { /* 저장소 못 쓰면 집계한다 */ }

  // 이미 켜진 GA4를 이번 방문부터 멈추는 공식 방법.
  // 이게 없으면 스위치를 켜도 "다음에 들어올 때부터" 적용돼, 껐는데 왜 잡히냐는 오해가 생긴다.
  function applyNoga(on) {
    const id = window.MAUMJARO_GA4_ID;
    if (id) window['ga-disable-' + id] = on;
  }
  applyNoga(nogaOn);

  function updateNogaToggleUI() {
    if (!nogaToggleBtn) return;
    nogaToggleBtn.textContent = nogaOn ? '🚫 제외함' : '📊 집계함';
    nogaToggleBtn.setAttribute('aria-pressed', String(nogaOn));
  }

  function updateMotionToggleUI() {
    motionToggleBtn.textContent = motionOn ? '📳 켜짐' : '📴 꺼짐';
    motionToggleBtn.setAttribute('aria-pressed', String(motionOn));
  }
  function updateFadeToggleUI() {
    fadeToggleBtn.textContent = imageFadeOn ? '✨ 켜짐' : '⭕ 꺼짐';
    fadeToggleBtn.setAttribute('aria-pressed', String(imageFadeOn));
  }
  updateMotionToggleUI();
  updateFadeToggleUI();
  updateNogaToggleUI();

  motionToggleBtn.addEventListener('click', () => {
    motionOn = !motionOn;
    localStorage.setItem('maumjaro:motionOn', motionOn ? 'on' : 'off');
    updateMotionToggleUI();
  });
  if (nogaToggleBtn) {
    nogaToggleBtn.addEventListener('click', () => {
      nogaOn = !nogaOn;
      try {
        if (nogaOn) localStorage.setItem(NOGA_KEY, '1');
        else localStorage.removeItem(NOGA_KEY);
      } catch (e) { /* 저장 실패는 무시 — UI만 바뀌고 다음 방문엔 원래대로다 */ }
      applyNoga(nogaOn);
      updateNogaToggleUI();
      Core.showToast(nogaOn
        ? '이 기기의 방문은 집계에서 빠져요 🚫'
        : '이 기기의 방문을 다시 집계해요 📊');
    });
  }
  fadeToggleBtn.addEventListener('click', () => {
    imageFadeOn = !imageFadeOn;
    localStorage.setItem('maumjaro:imageFadeOn', imageFadeOn ? 'on' : 'off');
    updateFadeToggleUI();
  });

  settingsResetBtn.addEventListener('click', () => {
    const ok = window.confirm('정말 모든 기록을 초기화할까요? 감정·처방·보낸 기록이 전부 사라지고 되돌릴 수 없어요.');
    if (!ok) return;
    localStorage.removeItem('maumjaro:records');
    localStorage.removeItem(RX_LS_KEY);
    localStorage.removeItem(FRIEND_SENT_LS_KEY);
    localStorage.removeItem(RX_SCHEMA_KEY);
    localStorage.removeItem('maumjaro:maumunLog'); // 4.0-E 맘운 기록 — 사주 프로필(설정성)과 달리 "기록"이라 함께 초기화
    Core.refreshSummary();
    renderUnifiedHistory();
    Core.showToast('모든 기록을 초기화했어요 🗑️');
  });

  // ---------- 외부 모듈 export (fortune.js가 기존 주사 인터랙션을 재사용하기 위함, app.js의 Core 패턴과 동일) ----------
  window.MaumjaroRx = {
    wireExternalTrigger,
    showRxImageFade,
    shareOrCopy,
    // 주사 직후 공유(comeback.js)가 같은 링크 구조를 쓰도록 내보낸다.
    // 링크 규격을 두 군데서 만들면 한쪽만 고쳤을 때 조용히 깨진다 —
    // 받는 쪽(decodeCustomPayload)이 한 곳이므로 만드는 곳도 한 곳이어야 한다.
    buildCustomShareUrl,
    // wireExternalTrigger에 직접 onComplete를 넘긴 흐름(맘운·타로 등)은 기본 완료 처리를
    // 타지 않으므로, 자기 후처리를 끝낸 뒤 이걸 호출해 주사 상태를 idle로 되돌려야 한다.
    // 호출하지 않으면 genericState가 'injecting'에 머물러 이후 모든 주사가 막힌다.
    resetGenericFlowState,
    // 감정 → 처방을 잇는 유일한 통로(emotion-rx.js). 고른 처방을 돌려준다.
    setTodayPrescriptionFor,
    goToRxCategory(catId) {
      const rxTabBtn = document.querySelector('.tab-btn[data-view="rx"]');
      if (rxTabBtn) rxTabBtn.click();
      if (catId === 'random') runRandomPrescription();
      else renderRxList(catId);
    },
    // 처방 하나로 바로 보낸다(love.js가 쓴다). 카테고리 목록을 한 번 거치지 않는 것은,
    // 보낸 쪽이 이미 "이 고민에는 이 처방"까지 정해 뒀는데 목록을 보여주면 그 선택이
    // 버려지기 때문이다. id가 없으면 카테고리 목록으로 떨어진다.
    goToRx(prescriptionId, fromCatId) {
      const rxTabBtn = document.querySelector('.tab-btn[data-view="rx"]');
      if (rxTabBtn) rxTabBtn.click();
      const cat = fromCatId || null;
      if (ALL_PRESCRIPTIONS.some((p) => p.id === prescriptionId)) renderRxDetail(prescriptionId, cat);
      else if (cat) renderRxList(cat);
      else renderRxGrid();
    },
  };
})();
