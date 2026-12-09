// 쇼츠 후보 고르기 (기획서 14번).
//
// "하나의 본편에서 Shorts 후보를 3개 자동 추천한다. 9:16, 30~60초."
//
// AI를 쓰지 않는다. 대본 구조가 이미 어디가 중요한지 말해주고 있기 때문이다.
// HOOK은 첫 10초를 위해 쓴 문단이고, TWIST는 전제가 뒤집히는 지점이다.
// 그 구조를 그대로 쓰면 된다.
//
// 자르는 규칙이 하나 있다: **문장 중간에서 끊지 않는다.**
// 쇼츠는 소리를 켜고 보는 사람이 많아서, 말이 끊기면 바로 나간다.
// 그래서 문단 경계에서만 자른다.

import { secondsForChars, countNarrationChars } from '../narration.mjs';
import { KIND } from '../model.mjs';

/**
 * 쇼츠 길이.
 *
 * 처음엔 30~60초로 잡았다. 유튜브가 쇼츠를 3분까지 늘린 뒤로 60초 제한은
 * 더 이상 기술적 한계가 아니다. 그리고 30초짜리는 이야기가 안 된다 —
 * 사건을 소개하다 끝나서 "그래서 뭐?"가 된다.
 *
 * 60~90초면 "이상한 상황 제시 → 한 번 뒤집기"가 들어간다. 그게 끝까지
 * 보게 만드는 최소 단위다.
 */
export const SHORTS_MIN_SECONDS = 60;
export const SHORTS_MAX_SECONDS = 90;

/**
 * 섹션별 쇼츠 가치.
 *
 * HOOK이 가장 높다 — 애초에 사람을 붙잡으려고 쓴 글이라 그대로 쇼츠가 된다.
 * TWIST가 그다음이다. 전제가 뒤집히는 순간은 그 자체로 완결된 이야기다.
 * OUR_READING은 이 채널만의 해석이라 채널 색을 보여주기 좋다.
 * EXPLAIN·KNOWN은 앞뒤 맥락이 있어야 이해돼서 단독으로는 약하다.
 */
const SECTION_VALUE = {
  HOOK: 100,
  // ── 창작 동화(KIND.TALE)의 섹션
  //
  // TURN·CLOSE 는 **점수를 매기지 않는다.** 아래 SPOILER_SECTIONS 가
  // 아예 후보에서 빼기 때문이다. 점수를 주면 "쓸 수도 있다"는 뜻이 되어
  // 다음 사람이 헷갈린다.
  //
  // NOTICE 가 FOLLOW 보다 높다. 이상한 것을 **처음 알아채는 순간**이
  // 쇼츠 한 편으로 완결되기 때문이다. FOLLOW 는 쫓아가는 중간이라
  // 그 자체로는 끝맺음이 없다.
  NOTICE: 85,
  FOLLOW: 70,
  SETUP: 50,
  // ── 스포츠 분석(KIND.SPORTS)의 섹션
  //
  // 점수를 안 넣었더니 스포츠 섹션이 전부 0점이 되어 **순위가 길이로만**
  // 정해졌다. 그 결과 1화에서 가장 궁금한 대목인 ACE(삼성이 원태인과
  // 구자욱을 둘 다 지킬 수 있나)가 쇼츠에서 통째로 빠졌다.
  //
  // 기준은 "혼자 떼어 놓아도 한 편으로 끝맺는가"다.
  // ACE 는 선수 이름과 금액이 들어 있어 그 자체로 완결된다. RULES 는
  // 중요하지만 설명이라 단독으로는 약하고, CLOSE 는 댓글 유도라 본편을
  // 본 사람에게만 뜻이 있다.
  ACE: 95,
  CATCHER: 80,
  OUTFIELD: 75,
  SCENARIO: 70,
  DEBATE: 60,
  RULES: 40,
  CLOSE: 20,
  // 전설 추적 편의 ORIGIN("이 이야기는 어디서 왔나")은 그 편의 반전이다.
  // 쇼츠로 잘라도 그 자체로 완결된다 — "다들 믿던 그 이야기, 출처가 여기다".
  ORIGIN: 95,
  TWIST: 90,
  ODD: 70,
  CLUE: 65,
  OUR_READING: 60,
  QUESTION: 55,
  CASE: 40,
  EXPLAIN: 30,
  KNOWN: 25,
};

/**
 * 쇼츠에 넣으면 안 되는 섹션.
 *
 * ─────────────────────────────────────────────────────────────
 * 1화에서 실제로 난 일
 * ─────────────────────────────────────────────────────────────
 *
 * 1화(174초)의 쇼츠 2번이 94~169초로 잘렸다. 뒤집힘과 여운이 **통째로**
 * 들어갔다 — 그림자가 식탁에 앉는 장면도, 엄마가 창문을 안 보는 것도,
 * 발밑이 비어 있다는 마지막 줄도. 그걸 보고 나면 본편을 볼 이유가 없다.
 *
 * 실화 편에서는 이 문제가 없었다. 미스터리는 반전을 보여줘도 "그래서
 * 어떻게 된 건데"가 남기 때문이다. **동화는 뒤집히는 순간이 끝이다.**
 *
 * 쇼츠의 일은 본편으로 데려오는 것이지 본편을 대신하는 것이 아니다.
 * 그래서 동화에서는 TURN·CLOSE 가 든 구간을 후보에서 아예 뺀다.
 */
export const SPOILER_SECTIONS = {
  [KIND.TALE]: ['TURN', 'CLOSE'],
};

/**
 * 한 편에서 뽑을 쇼츠 개수.
 *
 * 올리는 리듬에서 거꾸로 계산한 숫자다 — **월요일에 본편, 화~금에 쇼츠,
 * 주말은 쉰다**(운영자 결정, 2026-10-23). 그러면 편당 쇼츠가 네 개 필요하다.
 *
 * 다섯을 뽑는 이유는 하나를 버릴 수 있어서다. 구간을 코드가 고르다 보니
 * 말이 어중간하게 끊기거나 앞뒤 맥락이 없어 혼자서는 약한 것이 꼭 하나씩
 * 나온다. 네 개만 뽑으면 그 하나를 그냥 올려야 한다.
 *
 * 실화·동화는 그대로 셋이다. 동화는 3~4분이라 다섯을 뽑으면 서로 겹치고,
 * 결말을 빼고 나면 남는 구간이 애초에 적다.
 */
export const SHORTS_COUNT = {
  // 스포츠는 여덟 편이다.
  //
  // 처음엔 다섯이었다. 그런데 올려 보니 **본편보다 쇼츠 반응이 좋았고**,
  // 운영자가 늘릴 수 있으면 늘리자고 했다(2026-10-31).
  //
  // 9.4분짜리 3화 대본으로 실제로 세어 본 값이다.
  //
  //   60~90초  7개까지 (겹침 23초) · 8개부터 92초로 튄다
  //   50~80초  8개까지 (겹침 15초)
  //   40~70초  10개까지 (겹침 11초)
  //
  // 처음엔 여덟(50~80초)으로 정했다. 그런데 **성적이 나왔다**
  // (2026-10-31, 스포츠영상/성적기록.md).
  //
  //   계속 시청 26.6% · 이탈 73.4%
  //
  // 넷 중 셋이 끝까지 안 본다. 쇼츠는 완주율이 다음 노출을 정하므로
  // 여기가 천장을 만들고 있었다. 짧게 자르면 완주율이 오른다 — 같은
  // 내용이라도 55초짜리가 75초짜리보다 끝까지 보기 쉽다.
  //
  // 그래서 40~70초 열 편으로 내렸다. 겹침은 11초로 오히려 줄었다.
  // 완결성을 조금 잃지만, 끝까지 안 보면 완결성도 전달되지 않는다.
  //
  // ── 2026-11-15. 넷으로 내렸다가 **같은 날 되돌렸다** ──
  //
  //   운영자: "15화 올렸고, 14화는 본편만 올렸다. 하루 한도가 있다."
  //           "쇼츠 4편으로 줄여라"
  //   그래서 넷으로 내렸다. 그런데 그날 바로 —
  //           "쇼츠 내가 줄여서 올리는 거면 그냥 다 올리겠다"
  //
  // 내가 틀린 자리를 정확히 짚은 말이다. **만드는 비용은 거의 0**이고
  // (본편에서 구간만 잘라 낸다) **고르는 것은 운영자 일**이다. 코드가
  // 미리 줄이면 선택지만 사라지고 아끼는 것은 없다.
  //
  // 하루 한도는 **올리는 자리에서** 푼다 — 본편을 먼저 올리고, 쇼츠는
  // 그날 남는 만큼 올린다. 순위대로 뽑히므로 앞에서부터 쓰면 된다.
  //
  // ⚠️ 비용이 드는 것만 코드가 줄인다. 쇼츠는 거기 해당하지 않는다.
  [KIND.SPORTS]: 10,
};

/**
 * 쇼츠 길이 범위.
 *
 * ⚠⚠ **2026-12-09: 스포츠를 40~70초 → 15~25초 로 내렸다**
 * (운영자 **"길이를 15~25초로 줄이기"**).
 *
 * 내린 길은 전에도 한 번 갔다 — 60~90 → 50~80 → 40~70. 까닭은 매번
 * 같았다. **완주율이 다음 노출을 정한다.** 성적기록에 남은 값이
 * 계속 시청 26.6% · 이탈 73.4% 였고, 40~70초로도 넣지 못했다.
 *
 * 15~25초면 문단 두세 개다. 이야기를 다 담지 못하지만, **끝까지 안 보면
 * 완결성도 전달되지 않는다**는 않은 이유가 여기서도 그대로다.
 *
 * ⚠️ 문단은 쪼개지 않는다. 한 문단이 25초보다 길면 그 문단 하나가
 *    한 편이 된다 — 상한을 넘길 수 있다. 그게 맞다. 문장 가운데를
 *    자르면 귀로 바로 들통한다.
 * ⚠️ 되돌리려면 이 줄만 고친다. 다른 종류는 그대로 60~90초다 —
 *    이야기 편은 한 편이 완결돼야 해서 짧게 자르면 손해가 크다.
 */
export const SHORTS_LENGTH = {
  [KIND.SPORTS]: { min: 15, max: 25 },
};

export function shortsCountFor(kind) {
  return SHORTS_COUNT[kind] || 3;
}

export function shortsLengthFor(kind) {
  return SHORTS_LENGTH[kind] || { min: SHORTS_MIN_SECONDS, max: SHORTS_MAX_SECONDS };
}

export function spoilerSectionsFor(kind) {
  return SPOILER_SECTIONS[kind] || [];
}

/**
 * 본편에서 쇼츠 후보 구간을 고른다.
 *
 * 반환: [{ rank, start, end, duration, sections, reason, paragraphs }]
 *   start/end 는 본편 기준 초다. 이 구간을 잘라 9:16으로 다시 렌더한다.
 *
 * 고르는 방법
 *  1) 문단을 순서대로 이어 붙이며 30~60초가 되는 모든 구간을 만든다
 *  2) 구간마다 점수를 낸다 (섹션 가치 + 길이 적합도)
 *  3) 점수 높은 순으로 고르되, 이미 고른 구간과 많이 겹치면 건너뛴다
 */
export function pickShorts(scenes, { count = null, minSeconds = null, maxSeconds = null, kind = null, sectionValues = null } = {}) {
  // 길이도 종류가 정한다. 호출하는 쪽에 숫자를 적어 두면 한 곳만 고치고
  // 다른 곳이 그대로 남는다 — 개수에서 이미 한 번 겪었다.
  const len = shortsLengthFor(kind);
  // ⚠️ Number(null) 은 0 이고 Number.isFinite(0) 은 true 다. 그래서
  //    isFinite 로만 거르면 안 넘긴 값이 0초가 된다 — 실제로 그렇게
  //    되어 쇼츠가 562초짜리 한 편으로 나왔다. 빈 값을 먼저 가린다.
  const given = (v, fallback) => {
    if (v === null || v === undefined || v === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  minSeconds = given(minSeconds, len.min);
  maxSeconds = given(maxSeconds, len.max);
  // 개수를 안 주면 종류가 정한다. 호출하는 쪽마다 숫자를 적어 두면
  // 한 곳만 고치고 다른 곳이 그대로 남는다.
  const want = Number.isFinite(Number(count)) && Number(count) > 0
    ? Number(count)
    : shortsCountFor(kind);
  const spoilers = spoilerSectionsFor(kind);
  // 편이 자기 단락 이름을 들고 왔으면 그 가치도 같이 받는다. 안 받으면
  // 모르는 이름이 전부 같은 점수가 되어 순위가 길이로만 정해진다 —
  // 1화에서 실제로 그렇게 되어 ACE 구간이 쇼츠에서 통째로 빠졌다.
  const values = sectionValues ? { ...SECTION_VALUE, ...sectionValues } : SECTION_VALUE;
  const isSpoiler = (section) => spoilers.includes(section);
  // 문단을 평평하게 펴고 각자의 시작·끝 시각을 계산한다.
  const paragraphs = [];
  let cursor = 0;
  for (const scene of scenes || []) {
    for (const p of scene.paragraphs || []) {
      // ⚠️ **실제 음성 길이가 있으면 그것을 쓴다.** 글자 수 추정으로 다시
      //    계산하면 안 된다 — 실행 #38 에서 그렇게 해서 마지막 쇼츠가
      //    43초로 골라졌는데 21.8초로 잘려 나왔다. 추정은 562.55초였고
      //    실제 음성은 540.97초였다. 21.6초 차이가 영상 끝에 쌓이니까
      //    끝 구간을 고른 쇼츠만 잘린다.
      //
      //    narrate 단계의 applyTimings 가 문단마다 seconds 를 채워 둔다.
      //    목소리를 아직 안 만들었으면 없으니, 그때만 추정으로 돈다.
      // ⚠️ 2026-11-08. 추정으로 돌 때도 **종류를 넘긴다.** 장면은
      //    종류별 속도(스포츠 376자/분)로 쟀는데 여기만 기본값(330)으로
      //    재면 한 실행 안에서 두 자가 섞인다.
      const seconds = Number(p.seconds) > 0
        ? Number(p.seconds)
        : secondsForChars(countNarrationChars(p.text), kind);
      paragraphs.push({
        section: scene.section,
        scene_number: scene.scene_number,
        tag: p.tag,
        text: p.text,
        start: cursor,
        end: cursor + seconds,
        seconds,
      });
      cursor += seconds;
    }
  }
  if (!paragraphs.length) return [];

  // 결말이 든 문단은 후보 재료에서 뺀다. 점수를 낮추는 것으로는 부족하다 —
  // 낮은 점수도 후보가 셋뿐이면 뽑히기 때문이다.
  const usable = spoilers.length ? paragraphs.filter((p) => !isSpoiler(p.section)) : paragraphs;
  if (!usable.length) return [];

  // 모든 연속 구간 중 길이 조건을 만족하는 것을 모은다.
  const candidates = [];
  for (let i = 0; i < usable.length; i++) {
    let seconds = 0;
    for (let j = i; j < usable.length; j++) {
      // 결말 문단을 뺐으므로 usable 안에서 이웃이어도 본편에서는 떨어져
      // 있을 수 있다. 그런 구간을 이어 붙이면 영상이 건너뛴 것처럼 보인다.
      if (j > i && usable[j].start > usable[j - 1].end + 0.01) break;
      seconds += usable[j].seconds;
      if (seconds > maxSeconds) break;
      if (seconds < minSeconds) continue;

      const slice = usable.slice(i, j + 1);
      candidates.push({
        from: i,
        to: j,
        start: round2(usable[i].start),
        end: round2(usable[j].end),
        duration: round2(seconds),
        paragraphs: slice,
        score: scoreSlice(slice, seconds, { minSeconds, maxSeconds, values }),
      });
    }
  }

  if (!candidates.length) {
    // 대본이 짧아 구간이 안 나오는 경우. 쓸 수 있는 데까지를 하나로 돌려준다.
    // **여기서도 결말은 넣지 않는다.** 짧다는 이유로 결말을 흘리면
    // 위에서 막은 것이 무의미해진다.
    const first = usable[0];
    const last = usable[usable.length - 1];
    const seconds = round2(last.end - first.start);
    return [
      {
        rank: 1,
        start: round2(first.start),
        end: round2(last.end),
        duration: seconds,
        sections: [...new Set(usable.map((p) => p.section))],
        reason: `쓸 수 있는 구간이 ${seconds}초뿐이라 ${minSeconds}초 구간을 만들 수 없었습니다. 그대로 썼습니다.`,
        paragraphs: usable,
      },
    ];
  }

  candidates.sort((a, b) => b.score - a.score || a.start - b.start);

  const picked = [];

  // 겹침을 **두 번에 걸쳐** 본다.
  //
  // 전에는 한 번에 "절반 넘게 겹치면 제외"만 했다. 셋을 뽑을 때는 그걸로
  // 충분했는데, 스포츠에서 다섯을 뽑자마자 같은 대목에서 조금씩 밀린
  // 쇼츠가 셋 나왔다. 49% 겹쳐도 규칙은 통과하기 때문이다.
  //
  // 그래서 먼저 거의 안 겹치는 것만 고르고(10%), 그래도 수가 모자랄 때만
  // 예전 기준(50%)으로 한 번 더 채운다. 재료가 넉넉하면 서로 다른 구간이
  // 뽑히고, 짧은 편에서는 예전처럼 동작한다.
  // ── 시작이 약한 구간은 뒤로 미룬다 (2026-11-08) ──
  //
  // openingScore 가 앞말을 가리키는 시작에 -45 를 매긴다. 그런데
  // **벌점으로는 부족하다.** 후보가 넉넉하지 않으면 벌점을 받고도
  // 뽑힌다 — 결말 문단에서 이미 겪은 그대로다(위의 usable 주석).
  //
  // 2026-11-08 에 나레이션 속도를 330 에서 376 으로 고치자(실행 #70
  // 에서 재서) 문단 길이가 짧아지고 쇼츠 창이 밀렸다. 그 바람에 3화
  // 8순위가 "이 군 성적이 일 군 성적을 보장하지 않기 때문입니다" 로
  // 시작했다. 물음에 대한 **답**에서 시작한 셈이라, 보는 사람은
  // 무슨 말인지 모른 채 3초를 쓴다.
  //
  // 그래서 **먼저 시작이 단단한 것만으로 채우고**, 모자랄 때만 약한
  // 것을 받는다. 재료가 넉넉하면 약한 시작이 아예 안 올라가고, 짧은
  // 편에서는 전처럼 채워진다. 개수를 지키면서 질을 먼저 본다.
  const weakStart = (c) => {
    const t = String(c.paragraphs?.[0]?.text || '').trim();
    return BACK_REFERENCE.some((w) => t.startsWith(w));
  };

  const fill = (limit, { allowWeakStart = true } = {}) => {
    for (const c of candidates) {
      if (picked.length >= want) return;
      if (!allowWeakStart && weakStart(c)) continue;
      const clash = picked.some((p) => {
        const overlap = Math.min(p.end, c.end) - Math.max(p.start, c.start);
        return overlap > Math.min(p.duration, c.duration) * limit;
      });
      if (clash) continue;
      take(c);
    }
  };

  const take = (c) => {

    const sections = [...new Set(c.paragraphs.map((p) => p.section))];
    picked.push({
      rank: picked.length + 1,
      start: c.start,
      end: c.end,
      duration: c.duration,
      sections,
      reason: explain(sections, c.duration),
      paragraphs: c.paragraphs,
    });
  };

  // 네 번에 걸쳐 채운다. **먼저 시작을 보고, 그다음에 겹침을 본다.**
  //
  //   1차  거의 안 겹치고(10%) 시작도 단단한 것
  //   2차  조금 겹쳐도(15%) 시작이 단단한 것
  //   3차  거의 안 겹치는데 시작이 약한 것
  //   4차  조금 겹치고 시작도 약한 것
  //
  // 왜 시작을 먼저 보나. 겹치는 것은 **두 편을 본 사람**만 손해지만,
  // 시작이 약한 것은 **그 한 편을 본 사람 모두**가 손해다. 쇼츠는 3초에
  // 넘어가므로 첫마디가 무슨 소리인지 모르면 그 편은 거기서 끝난다.
  fill(0.1, { allowWeakStart: false });
  if (picked.length < want) fill(0.15, { allowWeakStart: false });
  if (picked.length < want) fill(0.1);  // 여기부터 약한 시작을 받는다
  // 모자라면 한 번 더 느슨하게 — 다만 **조금만** 느슨하게 한다.
  //
  // 전에는 0.5 였다. 그러면 쓸 재료보다 많이 달라고 했을 때 절반쯤
  // 겹치는 쇼츠를 만들어서라도 개수를 맞춘다. 열 개로 올리고 나서
  // 실제로 2순위와 10순위가 25초 겹쳤다.
  //
  // 같은 대목이 두 번 올라가면 두 편 다 손해다. **적게 뽑는 쪽이 낫다.**
  // 그래서 0.15 로 낮추고, 못 채우면 못 채운 대로 돌려준다. 개수는
  // 목표지 약속이 아니다.
  if (picked.length < want) fill(0.15);

  return picked;
}

/**
 * 쇼츠는 **잘라 낸 토막**이다. 그래서 시작과 끝이 제일 약하다.
 *
 * 본편에서는 앞뒤가 이어져 있으니 "그런데 이 열여섯 명 중에…" 로 열어도
 * 된다. 그런데 그 문장이 쇼츠의 첫 줄이 되면 보는 사람은 **무엇에 대한
 * '그런데'인지 모른다.** 3초 안에 못 알아들으면 넘긴다 — 이탈 73.4%의
 * 상당 부분이 여기서 나온다고 본다.
 *
 * 끝도 마찬가지다. "…입니다." 로 끝나면 할 말이 끝난 느낌이라 그대로
 * 나간다. 물음이나 예고로 끝나면 다음을 찾는다.
 *
 * 고칠 방법이 둘인데, 나레이션을 새로 만드는 쪽은 돈과 시간이 든다.
 * 그래서 **고르는 단계에서 거른다** — 시작이 좋고 끝이 궁금한 구간에
 * 점수를 더 준다. 공짜고, 재료가 넉넉하면 충분히 돈다.
 */

/** 앞을 받는 말. 쇼츠 첫 줄에 오면 무슨 소리인지 모른다. */
export const BACK_REFERENCE = [
  // 앞 문장을 가리키는 말
  '그래서', '그런데', '그러니까', '그러면', '그럼', '그리고', '그게', '그거',
  '그중', '그 중', '거기에', '여기에', '여기서', '이게', '이건', '이 숫자',
  '이 두', '그 숫자', '이 군', '앞서', '아까', '그다음', '그 뒤', '그 자리',
  // 앞말을 고쳐 말하는 꼴
  '다시 말해', '쉽게 말하면', '정리하면', '요약하면', '즉', '반대로',
  // 목록의 가운데 토막
  '먼저', '둘째', '셋째', '마지막으로', '다음은',
  // 앞에서 한쪽을 말했다는 전제가 깔린 꼴
  '한쪽은', '다른 쪽', '다른 팀', '반면',
  // 이어 붙이는 말
  '또', '게다가', '다만', '물론', '하지만', '그렇다고',
  // 앞에 무엇이 문제였는지 말해 놓고 쓰는 꼴
  '문제는', '핵심은',
  // 마무리하는 말로 여는 꼴. 본편의 끝자락이 쇼츠의 첫 줄이 되면
  // 보는 사람은 **무엇을 정리한다는 것인지** 모른다. 제일 나쁘다.
  '정리하겠습니다', '정리하면', '결론은', '끝으로',
];

/** 끝을 궁금하게 맺는 말. */
export const CURIOSITY_END = [
  // 대놓고 묻는 꼴 — 제일 세다
  '?', '을까', '을까.', 'ㄹ까', '나요', '나요.',
  // 다음을 예고하는 꼴
  '봅시다', '보겠습니다', '보겠습니다.', '나눠 보겠습니다', '짚어 보겠습니다',
  // 아직 안 끝났다고 말하는 꼴
  '남았습니다', '남습니다', '모릅니다', '달라집니다', '시작됩니다',
  '아닙니다', '아닙니다.', '그겁니다', '그겁니다.', '문제입니다', '문제입니다.',
  '있습니다만', '됩니다', '됩니다.',
];

/** 다 끝났다는 느낌으로 맺는 말. 쇼츠 끝에 오면 그대로 나간다. */
export const CLOSED_END = [
  '정리하겠습니다', '정리했습니다', '이상입니다', '끝입니다', '전부입니다',
  '남겨 주세요', '바랍니다',
];

function firstText(slice) {
  return String(slice[0]?.text || '').trim();
}

function lastText(slice) {
  return String(slice[slice.length - 1]?.text || '').trim();
}

/**
 * 시작 점수. 앞을 받는 말로 열면 깎고, 숫자나 물음으로 열면 더 준다.
 */
export function openingScore(slice) {
  const t = firstText(slice);
  if (!t) return 0;
  let score = 0;
  // 벌점이 섹션 점수를 이길 만큼 세야 한다. -30 으로는 값 높은 단락이
  // 그대로 뽑혔다. 시작이 무슨 소리인지 모르면 그 쇼츠는 값이 아무리
  // 높아도 3초에서 넘어간다.
  if (BACK_REFERENCE.some((w) => t.startsWith(w))) score -= 45;
  // 숫자로 열면 세다. 성적에서 1등 한 쇼츠가 그랬다(1위 10명, 꼴찌 8명).
  //
  // 한자어 수(일·이·삼…)만 보면 **"서른두 명"** 같은 고유어 수를 놓친다.
  // 우리 대본은 TTS 가 또박또박 읽도록 수를 한글로 풀어 쓰므로 둘 다 나온다.
  const SINO = '[일이삼사오육칠팔구십백천만억]';
  const NATIVE = '(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스물|서른|마흔|쉰|예순|일흔|여든|아흔)';
  const COUNTER = '[명개년억위번살차]';
  if (
    /^[0-9]/.test(t) ||
    new RegExp(`^(${SINO}|${NATIVE}){1,5}\\s*${COUNTER}`).test(t)
  ) {
    score += 12;
  }
  if (/[?]$/.test(t.split(/(?<=[.?!])\s/)[0] || '')) score += 10;
  return score;
}

/**
 * 끝 점수. 물음이나 예고로 맺으면 더 주고, 다 끝난 느낌이면 깎는다.
 */
export function endingScore(slice) {
  const t = lastText(slice);
  if (!t) return 0;
  let score = 0;
  // 묻고 끝나는 것이 제일 세다. 예고·미완은 그다음.
  //
  // ⚠️ "까요" 로만 보면 **"거니까요" 가 물음으로 잡힌다.** 그건 이유를
  //    대는 말이지 묻는 말이 아니다. 앞 글자가 '니' 면 뺀다.
  const QUESTION = /[?]$|(?<!니)까요\.?$|(?<!니)을까\.?$|나요\.?$/;
  if (QUESTION.test(t)) score += 28;
  else if (CURIOSITY_END.some((w) => t.endsWith(w) || t.endsWith(w + '.'))) score += 16;
  if (CLOSED_END.some((w) => t.includes(w))) score -= 20;
  return score;
}

/** 구간 점수. 섹션 가치가 주고, 길이는 보조다. */
function scoreSlice(slice, seconds, { minSeconds, maxSeconds, values = SECTION_VALUE }) {
  // 섹션 가치는 길이로 가중 평균한다. 짧게 스친 섹션이 점수를 끌어올리면 안 된다.
  let weighted = 0;
  let total = 0;
  for (const p of slice) {
    weighted += (values[p.section] ?? 35) * p.seconds;
    total += p.seconds;
  }
  const sectionScore = total ? weighted / total : 0;

  // 길이는 45초쯤이 가장 좋다. 너무 짧으면 이야기가 안 되고, 60초에 붙으면
  // 유튜브가 쇼츠로 안 잡을 위험이 있다.
  const ideal = (minSeconds + maxSeconds) / 2;
  const lengthScore = 100 - (Math.abs(seconds - ideal) / ideal) * 100;

  // 시작이 HOOK이면 더 준다. 쇼츠는 첫 1초가 전부다.
  const startsWithHook = slice[0]?.section === 'HOOK' ? 15 : 0;

  // 잘라 낸 토막이라 시작과 끝이 제일 약하다. 거기를 점수로 거른다.
  return (
    sectionScore * 0.75 +
    lengthScore * 0.25 +
    startsWithHook +
    openingScore(slice) +
    endingScore(slice)
  );
}

function explain(sections, duration) {
  const names = {
    HOOK: '훅',
    CASE: '사건 소개',
    ODD: '이상한 점',
    CLUE: '새로운 단서',
    TWIST: '반전',
    OUR_READING: '우리가 주목한 것',
    ORIGIN: '이 이야기의 출처',
    EXPLAIN: '가능한 설명',
    KNOWN: '밝혀진 사실',
    QUESTION: '마지막 질문',
  };
  const label = sections.map((s) => names[s] || s).join(' → ');
  return `${label} (${duration}초)`;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

// ─────────────────────────────────────────────────────────────
// 첫 1초에 띄울 한 줄 (2026-11-30 운영자 지시)
// ─────────────────────────────────────────────────────────────
//
//   "쇼츠 첫 1초: 첫 화면에 결론 숫자나 질문을 큰 자막으로 넣고,
//    0초부터 바로 말하기. 바로 넘기는 비율을 61%에서 40%대로."
//   "선수 이름을 앞에: 제목과 첫 자막에 김도영 같은 스타 이름을 먼저."
//
// 말은 이미 0초부터 나온다(쇼츠를 문장 머리에서 자르므로). 모자란 것은
// **눈에 들어오는 것**이라, 첫머리에 큰 글씨 한 줄을 덮는다.
//
// 고르는 차례 — **이름이 먼저고, 그다음이 숫자나 물음**이다.
//   1) 숫자가 든 짧은 토막
//   2) 없으면 물음표로 끝나는 문장
//   3) 그것도 없으면 첫 문장
// 그리고 이 편에 나오는 사람 이름이 그 줄에 없으면 **앞에 붙인다.**

/** 첫머리 글자가 넘치지 않는 한 줄 길이. 92px 로 그리므로 짧아야 한다. */
export const HOOK_LINE_MAX = 14;

// 앞에 붙는 이음말. 첫 글자로 오면 무슨 소리인지 모른다.
const 이음말 = /^(그런데|그리고|그래서|하지만|그러니까|그러면|그럼|다만|한편|게다가|또|근데)\s*/;

// 숫자 뒤에 오면 **결론처럼 읽히는** 단위들. 이게 붙은 토막을 먼저 고른다.
const 센단위 = /\d\s*(타수|안타|홈런|타점|도루|볼넷|표|개|억|만|%|세|승|패|세이브|경기|년|위|점|초|분)/;

/** 글자를 한 줄 길이에 맞게 자른다. **낱말 가운데서 자르지 않는다.** */
function 줄여서(t, max = HOOK_LINE_MAX) {
  let s = String(t || '').trim().replace(/\s+/g, ' ');
  const 물음 = s.endsWith('?');
  s = s.replace(이음말, '').replace(/[.,]$/, '');
  // 서술어 꼬리를 뗀다. 큰 글씨 한 줄에 "였습니다" 가 붙으면 자리만 먹는다.
  // ⚠️⚠️ 2026-12-01. `니다` 만 떼어 "200억에서 시작합니다" 가 **"시작합"**
  //    으로 끝났다. 받침만 남은 동사 어간은 글자가 잘린 것처럼 보인다.
  //    어간까지 묶어서 뗀다 — `합니다`·`됩니다`·`옵니다` 꼴이다.
  s = s.replace(/(합|됩|옵|납|칩|봅)니다$/, '').trim();
  s = s.replace(/(였|이었|입|이|하|였)?(습니다|니다|어요|에요|예요|이고요|고요|죠)$/, '').trim();
  // ⚠️ 꼬리를 떼면 동사 줄기 한 글자가 남는다 — "45개를 쳤습니다" → "45개를 쳤".
  //    낱말이 둘 이상이고 마지막이 짧은 한글 조각이면 통째로 버린다.
  const 낱말 = s.split(/\s+/);
  if (낱말.length > 1 && /^[가-힣]{1,2}$/.test(낱말[낱말.length - 1])) {
    낱말.pop();
    s = 낱말.join(' ');
  }
  // 끝에 남은 조사도 뗀다. "45개를" 보다 "45개" 가 읽기 좋다.
  s = s.replace(/(을|를|이|가|은|는|도|의|에|로)$/, '').trim();
  if (s.length <= max) return s;
  const 자른것 = s.slice(0, max);
  const 띈자리 = 자른것.lastIndexOf(' ');
  s = (띈자리 >= 5 ? 자른것.slice(0, 띈자리) : 자른것).trim();
  return 물음 && !s.endsWith('?') ? s + '?' : s;
}

/**
 * 쇼츠 첫머리에 띄울 한 줄을 만든다.
 *
 * @param lines  그 쇼츠 구간의 나레이션 줄들
 * @param names  이 편에 나오는 사람 이름들 (기획 파일의 people)
 */
export function hookLine(lines, { names = [] } = {}) {
  const 줄 = (Array.isArray(lines) ? lines : [])
    .map((x) => String(x || '').trim())
    .filter(Boolean);
  if (!줄.length) return '';

  // 이 구간에 실제로 나오는 이름만 쓴다. 안 나오는 사람 이름을 붙이면
  // 그 사람 이야기인 줄 알고 들어왔다가 속았다고 느낀다.
  const 본문 = 줄.join(' ');
  const 이름 = (names || [])
    .map((n) => String(n || '').trim())
    .filter((n) => n && 본문.includes(n))
    .sort((a, b) => b.length - a.length)[0] || '';

  // 문장을 쉼표·물음표로 쪼갠다.
  // ⚠️ 마침표는 **숫자 사이가 아닐 때만** 자른다. 그냥 자르면 타율 0.224 가
  //    "224" 가 된다 — 실제로 그렇게 나왔다.
  const 토막 = [];
  for (const l of 줄) {
    for (const t of l.split(/[,?!]|\.(?!\d)/)) {
      const x = t.trim().replace(이음말, '');
      if (x) 토막.push(x);
    }
  }

  // ⚠️⚠️ 2026-11-30. 이름을 **구간 전체**에서 고르고 숫자를 **다른
  //    문장**에서 골라 붙이는 바람에 26화 쇼츠 3 자막이 "김태군 / 55경기"
  //    가 됐다. 55경기는 최재훈 것이다. **틀린 사실을 큰 자막으로** 띄운
  //    셈이라 제목이 약한 것보다 훨씬 나쁘다.
  //    그래서 숫자를 고른 그 토막에서 **앞으로 거슬러 가장 가까운 이름**을
  //    쓴다. 그 앞에 아무 이름도 없으면 이름 없이 숫자만 띄운다.
  // ⚠️⚠️ 2026-12-01. 처음에는 "숫자에서 앞으로 거슬러 가장 가까운 이름" 을
  //    썼는데, 27화 쇼츠 5 가 **"김도영 / 200억에서"** 가 됐다. 200억은
  //    원태인 값인데 바로 앞 문장에 김도영이 있었을 뿐이다. 거리를 좁혀도
  //    안 된다 — 바로 앞 문장에 다른 사람이 나오는 건 흔하다.
  //
  //    자동으로는 "이 숫자가 누구 것인지" 를 알 수 없다. 그래서 질문을
  //    바꿨다 — **이 구간이 누구 이야기인가.** 구간에서 **두 번 이상** 나온
  //    이름 중 가장 자주 나온 것만 쓴다. 한 번 스친 이름은 안 쓴다.
  //    · 쇼츠 5 는 김도영이 한 번뿐 → 이름 없이 "200억에서"
  //    · 원태인을 내내 말하는 구간 → "원태인"
  //    **틀린 이름을 붙이느니 이름을 안 붙인다**(26화 교훈과 같은 자리).
  const 센것 = (names || [])
    .map((n) => String(n || '').trim())
    .filter(Boolean)
    .map((n) => ({ n, c: 본문.split(n).length - 1 }))
    .filter((x) => x.c >= 2)
    .sort((a, b) => b.c - a.c || b.n.length - a.n.length);
  const 주인공 = 센것[0]?.n || '';
  //    다만 **숫자와 이름이 한 토막 안에** 있으면 그건 확실하다. 한 번만
  //    나와도 쓴다 — "김도영은 홈런 45개를 쳤습니다" 에서 45개는 김도영 것이다.
  const 가까운이름 = (토막글) => {
    const 한자리 = (names || [])
      .map((n) => String(n || '').trim())
      .filter((n) => n && String(토막글 || '').includes(n))
      .sort((a, b) => b.length - a.length)[0];
    return 한자리 || 주인공;
  };
  // 숫자를 어느 토막에서 떼어 왔는지 기억해 둔다.
  let 나온토막 = '';

  // 숫자가 붙은 **그 자리만** 떼어 온다.
  // ⚠️ 토막을 통째로 쓰면 안 된다. "11월 17일 트라이아웃 성적은 4타수
  //    무안타였습니다" 에서 앞을 잘라 "11월 17일 트라이아웃" 이 나왔다 —
  //    날짜는 결론이 아니다. 숫자에서 시작해 뒤로 두 낱말까지만 붙인다.
  const 출처 = new Map();
  const 숫자자리 = (t, re) => {
    const m = t.match(re);
    if (!m) return '';
    const 뒤 = t.slice(m.index);
    const 조각 = 뒤.split(/\s+/).slice(0, 3).join(' ').trim();
    if (조각 && !출처.has(조각)) 출처.set(조각, t);
    return 조각;
  };

  // 0) 따옴표 안의 말 (2026-12-09 추가).
  //
  // 운영자: **"0초부터 선수 얼굴에 큰 숫자나 인용 자막을 넣고"**
  // 전에는 숫자만 봤다. 사람의 말은 숫자보다 먼저 읽힌다 — 그 사람이
  // 그렇게 말했다는 것 자체가 사실이고, 기사에서 그대로 온 것이라
  // 지어낼 여지가 없다.
  //
  // ⚠️ 따옴표는 벗겨서 내보낸다. 큰 글자에 따옴표까지 넣으면 자리만 먹는다.
  // ⚠️ 두 글자 이하는 버린다. "네"·"글쌎" 같은 조각은 무슨 말인지 모른다.
  let 고른것 = '';
  for (const l of 줄) {
    const m = String(l).match(/["“]([^"”]{3,})["”]/);
    if (m) {
      const 조각 = m[1].trim();
      if (조각.length >= 3) {
        if (!출처.has(조각)) 출처.set(조각, l);
        고른것 = 조각;
        break;
      }
    }
  }

  // 1) 숫자 + 센 단위
  if (!고른것) 고른것 = 토막
    .map((t) => 숫자자리(t, /\S*\d[\d,]*\s*(?:타수|안타|홈런|타점|도루|볼넷|표|개|억|만|%|세|승|패|세이브|경기|년|위|점)/))
    .filter(Boolean)
    .sort((a, b) => a.length - b.length)[0] || '';

  // 2) 소수점 숫자(타율·OPS 같은 것)
  if (!고른것) {
    고른것 = 토막
      .map((t) => {
        // ⚠️ 소수는 앞 낱말을 하나 같이 가져온다. "0.224" 만 띄우면 그게
        //    타율인지 승률인지 보는 사람이 모른다.
        const m = t.match(/(\S+\s+)?\d+\.\d+/);
        if (!m) return '';
        const 조각 = t.slice(m.index).split(/\s+/).slice(0, 3).join(' ').trim();
        if (조각 && !출처.has(조각)) 출처.set(조각, t);
        return 조각;
      })
      .filter(Boolean)
      .sort((a, b) => a.length - b.length)[0] || '';
  }

  // 3) 물음표로 끝나는 문장
  if (!고른것) 고른것 = 줄.find((l) => l.endsWith('?')) || '';

  // 4) 그래도 없으면 가장 짧은 토막
  if (!고른것) 고른것 = [...토막].sort((a, b) => a.length - b.length)[0] || 줄[0];

  나온토막 = 출처.get(고른것) || '';
  // 숫자를 떼어 온 자리가 있으면 **그 자리 기준으로** 이름을 고른다.
  // 숫자가 아니라 물음표 문장을 골랐을 때만 구간 전체의 이름을 쓴다.
  const 쓸이름 = 나온토막 ? 가까운이름(나온토막) : 이름;

  고른것 = 줄여서(고른것);
  if (!고른것) return 쓸이름;

  // ⚠️ 이름을 **맨 앞 줄에** 둔다 (2026-11-30 운영자 지시). 이미 들어
  //    있으면 그대로 둔다 — 두 번 적으면 자리만 먹는다.
  if (쓸이름 && !고른것.includes(쓸이름)) return `${쓸이름}\n${고른것}`;
  return 고른것;
}
