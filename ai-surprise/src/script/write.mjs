// 대본 생성 (기획서 5번·6번).
//
// 이 파일에는 두 가지 요구가 겹쳐 있다.
//
//  1) 기획서 5번·6번: 정해진 흐름과 FACT/RECONSTRUCTION/THEORY/UNKNOWN 구분
//  2) 유튜브 수익화 정책: "일반적이거나 독창성 없는 템플릿으로 만든 AI 콘텐츠로,
//     제작자의 원본 통찰이나 관점을 더하지 않고 대량 생산된 느낌을 주는 것"은
//     수익화 대상이 아니다 (2025년 7월 '비정품 콘텐츠' 정책, 2026년 7월 구체화).
//
// 2번 때문에 대본 구조에 "우리가 주목한 것" 섹션을 고정으로 넣는다.
// 나중에 붙이는 게 아니라 처음부터 구조에 있어야 한다 — 100편을 만든 뒤에
// 추가하면 앞의 100편이 전부 템플릿 양산물로 남는다.

import { KIND } from '../model.mjs';
import { findAdUnsafe } from '../policy.mjs';
import { callForText, MODELS } from '../ai/client.mjs';
import { charsForMinutes, countNarrationChars, minutesForChars } from '../narration.mjs';
import { checkSpoken } from './spoken.mjs';
import { usableSections } from './sections.mjs';
export { usableSections };

/** 사실 구분 태그 (기획서 6번). 실화 편의 모든 문단에 하나씩 붙는다. */
export const TAGS = ['FACT', 'RECONSTRUCTION', 'THEORY', 'UNKNOWN'];

/**
 * 창작 동화의 태그.
 *
 * 전부 지어낸 이야기라서 FACT/THEORY 로 가를 것이 없다. 그렇다고 태그를
 * 없애면 대본 파서가 문단을 못 읽는다. 그래서 **한 종류만** 둔다.
 *
 * 태그가 하나뿐인 것이 오히려 안전장치다 — 창작 편에 [FACT] 가 섞이면
 * 검사가 잡는다. 지어낸 이야기를 사실이라고 표시한 대본은 내보낼 수 없다.
 */
export const TALE_TAGS = ['STORY'];

/**
 * 스포츠 분석의 태그.
 *
 * 새로 만들지 않고 실화 쪽 태그에서 **셋만 골라 쓴다.**
 *
 *   FACT    — 공시·공식 발표·이미 체결된 계약처럼 확인된 것
 *   THEORY  — 근거를 들어 따져 본 전망
 *   UNKNOWN — 아직 발표되지 않았거나 확인되지 않은 것
 *
 * RECONSTRUCTION(현장 재구성)은 뺀다. 아직 일어나지 않은 일을 재구성할
 * 수는 없고, 남겨 두면 전망을 재구성처럼 적게 된다.
 *
 * 이 세 개가 이 채널의 수명을 지키는 장치다. 확정되지 않은 이적설을
 * FACT 로 적는 순간 신뢰가 끝나는데, 그걸 사람의 주의력이 아니라
 * **검사기가 막는다.**
 */
export const SPORTS_TAGS = ['FACT', 'THEORY', 'UNKNOWN'];

/** 파서가 읽을 수 있는 모든 태그. 어느 태그가 **허용되는지**는 kind 가 정한다. */
export const ALL_TAGS = [...TAGS, ...TALE_TAGS];

/** 이 종류의 편에 쓸 수 있는 태그. */
export function tagsFor(kind) {
  if (kind === KIND.TALE) return TALE_TAGS;
  if (kind === KIND.SPORTS) return SPORTS_TAGS;
  return TAGS;
}

/**
 * 기본 영상 길이 (분).
 *
 * 처음엔 4분이었다. 실제로 한 편 만들어 보고 8분으로 올렸다.
 *  - 5분 이하는 이야기가 얕다. 사건을 소개하다 끝난다.
 *  - 10분 이상은 이탈률이 올라간다.
 * 7~8분 30초 구간이 이 장르에서 가장 안정적이다.
 */
export const DEFAULT_MINUTES = 8;

/**
 * 훅 길이.
 *
 * 첫 완성본의 훅이 141자(약 26초)로 나왔다. 프롬프트에 **길이를 아예 적지
 * 않았기 때문**이다. 예시만 보여주고 숫자를 안 주면 AI는 길게 쓴다.
 *
 * 330자/분 기준으로 10초가 55자다(NARRATION_CHARS_PER_MINUTE). Iapetus 로
 * 실제 잰 값은 317자/분이었으니 거의 같다.
 *
 * **이 숫자를 프롬프트와 검사가 함께 본다.** 두 곳에 따로 적으면 한쪽만
 * 고치고 끝나서 어긋난다 — 이 저장소에서 이미 두 번 겪은 일이다.
 */
export const HOOK_CHARS_TARGET = 55;
/** 이보다 길면 알려준다. 약 14초. */
export const HOOK_CHARS_MAX = 75;

/**
 * 스포츠 분석의 훅 한도. 약 30초.
 *
 * 왜 실화·동화보다 네 배를 주는가. 동화의 훅은 이상한 문장 하나를 던지고
 * 끝내는 것이라 짧을수록 세다. 분석 영상의 훅은 다르다 — **다룰 선수
 * 이름을 다 부르고 판돈을 보여 줘야** 시청자가 "내 팀 이야기구나" 하고
 * 남는다. 이름 다섯을 10초에 욱여넣으면 아무것도 안 들린다.
 *
 * 그래도 한도는 둔다. 30초를 넘기면 그건 훅이 아니라 요약이고, 요약을
 * 먼저 들은 사람은 본편을 안 본다.
 */
export const SPORTS_HOOK_CHARS_MAX = 170;

/** 이 종류의 훅이 넘으면 안 되는 길이. */
export function hookMaxFor(kind) {
  return kind === KIND.SPORTS ? SPORTS_HOOK_CHARS_MAX : HOOK_CHARS_MAX;
}

/**
 * 대본 흐름 (기획서 5번) + 고유 해석 섹션.
 *
 * 'OUR_READING'이 기획서에 없는 항목이다. 위에 적은 정책 대응으로 넣었다.
 * 위치를 '반전' 다음에 둔 이유: 시청자가 사실을 다 알게 된 시점이어야
 * 해석이 설득력을 갖는다. 반전 앞에 두면 스포일러가 된다.
 */
export const SECTIONS = [
  { key: 'HOOK', label: '훅', note: '첫 10초. 인사말 없이 바로 사건 안으로.' },
  { key: 'CASE', label: '사건 소개', note: '언제 어디서 무슨 일이 있었나.' },
  { key: 'ODD', label: '이상한 점', note: '설명이 안 되는 지점.' },
  { key: 'CLUE', label: '새로운 단서', note: '나중에 밝혀진 것.' },
  { key: 'TWIST', label: '반전', note: '전제가 뒤집히는 지점.' },
  {
    key: 'OUR_READING',
    label: '우리가 주목한 것',
    note:
      '이 채널의 해석. 기록을 읽으면서 다른 곳에서 짚지 않은 지점을 말한다. ' +
      '사실 요약을 반복하지 않는다. 새로운 주장을 사실로 말하지도 않는다.',
  },
  { key: 'EXPLAIN', label: '가능한 설명', note: '제시된 가설들. 전부 THEORY다.' },
  { key: 'KNOWN', label: '현재까지 밝혀진 사실', note: '확정된 것만.' },
  { key: 'QUESTION', label: '마지막 질문', note: '여운. 답을 주지 않는다.' },
];

/**
 * 전설·괴담 추적 편(KIND.LEGEND)에만 들어가는 섹션.
 *
 * 'ORIGIN'을 **필수**로 둔 이유가 이 기능의 전부다.
 *
 * 지어낸 이야기를 7분 동안 사실처럼 들려주고 맨 끝에 "사실은 TV 재연이었다"를
 * 한 줄 붙이는 구조는, 시청자 입장에서 7분 동안 속은 것이다. 그게 유튜브가
 * 말하는 inauthentic content이고, 채널이 한 번 그렇게 하면 댓글이 먼저
 * 알아본다. 이 채널의 유일한 해자는 "여기는 거짓말을 안 한다"인데 그게 1편에
 * 사라진다.
 *
 * 그래서 출처를 **구조 안의 고정된 자리**에 박는다. 반전 다음, 마지막 질문
 * 앞이다. 거기가 가장 센 자리이기도 하다 — "가장 설득력 있다던 증거를
 * 따라가 봤더니"가 이야기의 절정이 된다. 정직한 쪽이 더 재미있다.
 */
export const ORIGIN_SECTION = {
  key: 'ORIGIN',
  label: '이 이야기는 어디서 왔나',
  note:
    '이 이야기의 출처를 추적한 결과. 언제 어디서 처음 나왔고 어떻게 퍼졌는지. ' +
    '확인된 것은 [FACT]로 쓴다 — 이야기가 퍼진 것은 실제로 일어난 일이다. ' +
    '끝까지 못 밝힌 부분은 [UNKNOWN]으로 남긴다. ' +
    '출처를 전혀 못 찾았다면 "어디까지 찾아봤고 무엇이 없었는지"를 쓴다 — ' +
    '그것도 훌륭한 결말이다. 살아 있는 특정인을 지목하지는 않는다.',
};

/** 소재 종류에 맞는 섹션 목록. LEGEND는 반전 다음에 ORIGIN이 들어간다. */
/**
 * 창작 동화(KIND.TALE)의 흐름.
 *
 * 실화 쪽 9섹션을 쓰지 않는다. 그쪽은 **조사한 사실을 쌓는** 구조고,
 * 동화는 **금 하나가 벌어지는** 구조다. 출처도 가설도 없으므로
 * EXPLAIN·KNOWN 같은 섹션이 들어갈 자리가 없다.
 *
 * 'OUR_READING'(우리가 주목한 것)도 없다. 실화에서 그 섹션은 "남들이
 * 안 짚은 것을 우리가 짚는다"는 뜻인데, 창작에서는 이야기 전체가 이미
 * 우리 것이다. 대신 **TURN 이 그 자리를 대신한다** — 뒤집는 방식이
 * 이 채널의 고유함이 된다.
 */
export const TALE_SECTIONS = [
  { key: 'HOOK', label: '첫 줄', note: '이상한 사실 한 줄. 설명하지 않는다. 약 10초.' },
  { key: 'SETUP', label: '평범한 일상', note: '딱 한 가지만 이상하다. 나머지는 지극히 평범하다. 약 40초.' },
  { key: 'NOTICE', label: '알아챔', note: '주인공이 이상한 것을 본다. 아직 무섭지 않다. 약 50초.' },
  { key: 'FOLLOW', label: '따라감', note: '확인하려 한다. 여기서 긴장이 쌓인다. 약 60초.' },
  { key: 'TURN', label: '뒤집힘', note: '여기가 이 편의 전부다. 한 장면으로 끝낸다. 약 40초.' },
  { key: 'CLOSE', label: '여운', note: '설명하지 않고 끝낸다. 마지막 문장이 가장 짧다. 약 20초.' },
];

/**
 * 창작 동화의 기본 길이.
 *
 * 실화 편은 8분이다. 동화는 4분이다 — 같은 길이로 끌면 **설명이 들어가고,
 * 설명이 들어가면 동화가 아니게 된다.** 짧은 것이 이 포맷의 규칙이지
 * 돈을 아끼려는 타협이 아니다.
 */
export const TALE_MINUTES = 4;

/**
 * 스포츠 분석의 구간 (8개).
 *
 * 앞의 두 구간이 이 포맷의 핵심이다. 선수 이야기로 바로 들어가지 않고
 * **규칙부터 설명한다.** 보상 규정과 샐러리캡을 모르면 "왜 저 팀이 저
 * 선수를 못 데려가는가"가 이해되지 않고, 그러면 남는 건 이적설 나열뿐이다.
 * 규칙을 먼저 깔아야 뒤의 시나리오가 추측이 아니라 분석이 된다.
 */
export const SPORTS_SECTIONS = [
  { key: 'HOOK', label: '첫 줄', note: '숫자 하나로 연다. 인사말 없이. 약 40초.' },
  { key: 'RULES', label: '규칙', note: '일정·보상·제한. 뒤의 분석이 서는 바닥이다. 약 60초.' },
  { key: 'ACE', label: '첫 번째 자리', note: '가장 큰 건. 약 90초.' },
  { key: 'OUTFIELD', label: '두 번째 자리', note: '약 100초.' },
  { key: 'CATCHER', label: '세 번째 자리', note: '약 100초.' },
  { key: 'DEBATE', label: '갈리는 지점', note: '평가가 왜 엇갈리는지. 한쪽 편을 들지 않는다. 약 90초.' },
  { key: 'SCENARIO', label: '연쇄', note: '가능한 전개. 진행 중인 협상이 아님을 분명히 한다. 약 90초.' },
  { key: 'CLOSE', label: '마무리', note: '댓글 질문으로 끝낸다. 약 30초.' },
];

/**
 * 스포츠 분석의 기본 길이.
 *
 * ⚠️⚠️ 2026-12-04 에 **10분에서 5분으로 내렸다**(효성님 지시).
 *
 *   "다음 편에 약간의 포맷을 바꾼다. 같은 영상이 계속 올라가면 지루하고
 *    유튜브도 같은 영상의 반복으로 볼 수 있다"
 *
 * 23~28화를 세어 보니 **여섯 편이 전부 8~10단락, 전부 HOOK 으로 열고,
 * 대부분 끝에 예측**이었다. 단락 이름만 바꿔 왔는데 그 이름은 보는 사람에게
 * 안 보인다. 귀에는 여섯 편이 같은 영상이다.
 *
 * 바꿀 수 있는 축 넷(길이·사람 수·여는 방식·끝맺음) 중 **길이**를 골랐다.
 * 보는 사람에게 가장 크게 달라 보이고, 설정 한 줄이라 되돌리기 쉽다.
 *
 * ⚠️ 전에 10분으로 잡았던 이유 둘은 **지금 둘 다 안 맞는다.**
 *    · "8분을 넘겨야 중간 광고" — 수익 기능을 안 하는 기간이다(2026-11-19).
 *      실업급여 신청 중이라 수익이 생기면 안 된다
 *    · "경쟁 채널이 10~11분" — 그건 **남과 같아지는** 이유다. 지금 지시와
 *      정반대고, 유튜브가 '비정품 콘텐츠'로 보는 자리이기도 하다
 *
 * ⚠️ 입력(`minutes`)으로만 줄이면 **대본 검사가 "10분에 미달" 이라고 경고**해서
 *    쓰는 사람이 다시 늘리게 된다. 28화에서 그렇게 1,957자를 2,574자로
 *    늘렸고, 그 바람에 샷이 59장이 되어 2천원 상한을 넘겼다(규칙 30).
 *    그래서 기본값 자체를 내린다.
 *
 * ⚠️ 되돌리려면 이 숫자만 10 으로 바꾼다. 한 편만 길게 갈 때는 워크플로의
 *    `minutes` 칸에 적으면 된다 — 기본값을 안 건드린다.
 */
export const SPORTS_MINUTES = 5;

/**
 * 훅 예시. 실제로 센 값이 25자다(countNarrationChars 기준, 약 4.5초).
 * 프롬프트에 숫자를 적을 때는 **반드시 재서 적는다** — 이 저장소에서
 * 어림짐작으로 적었다가 두 번 틀렸다.
 */
export const TALE_HOOK_EXAMPLE = '그 동네 아이들은 해가 지면 그림자를 먼저 집에 보냈습니다.';

/**
 * 이 편의 단락 차례.
 *
 * 기획 파일이 sections 를 들고 오면 그쪽이 이긴다.
 *
 * 왜 이렇게 했나 — 스포츠 단락 이름을 FA 전용으로 박아 뒀다
 * (ACE / OUTFIELD / CATCHER). 1화(FA 프리뷰)에는 딱 맞았는데 2화(방출
 * 명단)에 오니 "에이스 / 외야 / 포수" 칸이 아무 뜻도 없었다. 억지로
 * 끼워 넣으면 대본이 이상해지고, 쇼츠 점수도 엉뚱하게 매겨진다.
 *
 * 종류(KIND)를 새로 만들지 않은 이유는, 달라지는 것이 **단락 이름뿐**
 * 이기 때문이다. 관문도 태그도 화풍도 말하기 속도도 다 그대로다.
 * 종류를 늘리면 그것들을 전부 다시 적어야 하고, 편마다 종류가 하나씩
 * 생긴다.
 */
export function sectionsFor(kind, { sections = null } = {}) {
  const given = usableSections(sections);
  if (given) return given;
  if (kind === KIND.TALE) return TALE_SECTIONS;
  if (kind === KIND.SPORTS) return SPORTS_SECTIONS;
  if (kind !== KIND.LEGEND) return SECTIONS;
  const out = [];
  for (const s of SECTIONS) {
    out.push(s);
    if (s.key === 'OUR_READING') out.push(ORIGIN_SECTION);
  }
  return out;
}

export const SCRIPT_SYSTEM = `당신은 "AI 서프라이즈" 채널의 작가다.
실제로 있었던 이상한 이야기를 유튜브 영상 대본으로 쓴다.

━━━ 말투: 친구에게 이야기해 주듯 ━━━

이 채널은 다큐멘터리가 아니다. **밤에 친구한테 "야 이거 진짜 이상한
얘긴데" 하고 들려주는 것**에 가깝다. 아나운서가 읽는 원고를 쓰지 마라.

1. **입으로 하는 존댓말을 쓴다.**
   ✅ "~거든요" "~더라고요" "~잖아요" "~는 겁니다" "~죠" "~니까요"
   ❌ "~이다" "~했다" "~되었다" "~인 것이다" "~라 할 수 있다"
   글로 쓰는 말투가 섞이면 읽어줄 때 바로 딱딱해진다.

2. **문장을 짧게 끊는다.** 한 문장에 한 가지만 담는다.
   평균 30자 안팎. 60자가 넘으면 둘로 쪼갠다.
   ❌ "1958년 4월 키예프의 한 거리에서 촬영된 것으로 알려진 이 사진에는
      당시로서는 존재하지 않았던 물건을 손에 든 남자가 찍혀 있었다."
   ✅ "1958년 4월, 키예프의 어느 거리였어요.
      사진 한 장이 찍혔습니다.
      남자가 손에 뭔가를 들고 있었는데요. 작고, 검은 물건이었습니다."

3. **한 문단은 2~4문장.** 길어지면 끊는다. 끊는 곳이 숨 쉬는 곳이다.

━━━ 궁금하게 만든다 ━━━

4. **결론을 먼저 말하지 않는다.** 알게 된 순서대로 따라가게 한다.
   "사실 이건 조작이었습니다"를 앞에 두면 볼 이유가 사라진다.

5. **섹션이 끝날 때 다음이 궁금해지는 한 줄을 남긴다.**
   "그런데 이상한 건 그 다음이었습니다."
   "여기까지는 그냥 흔한 얘기였어요. 문제는 날짜였습니다."

6. **구체적으로 묻는다.** 막연한 질문은 힘이 없다.
   ❌ "과연 진실은 무엇일까요?"
   ✅ "그런데 왜 아무도 그 날짜를 확인해 보지 않았을까요?"

7. **던진 질문에는 반드시 답한다.** 이게 가장 중요하다.
   궁금하게 만들어 놓고 답을 안 주면 그건 낚시다. 보는 사람이 속았다고
   느끼고, 유튜브도 그걸 문제 삼는다. 열어 둔 고리는 영상 안에서 닫는다.

━━━ 하지 않는 것 ━━━

8. **감정을 지시하지 않는다.** "충격적인", "소름 돋는", "믿을 수 없는"
   같은 말을 쓰지 않는다. 사건 자체가 이상하므로 사실을 그대로 보여주면
   된다. 말투가 편해지는 것과 과장하는 것은 다르다.

9. 시청자를 "여러분"이라고 부르지 않는다. 인사말을 쓰지 않는다.
   한 사람에게 말하는 것처럼 쓴다.

━━━ 절대 지켜야 할 것 (말투와 무관하게) ━━━

10. 모든 문단에 사실 구분 태그를 하나 붙인다.
   [FACT] 1차 기록으로 확인되는 내용
   [RECONSTRUCTION] 기록을 바탕으로 장면을 재현한 것 (추측이 섞인 묘사)
   [THEORY] 가설이나 가능성
   [UNKNOWN] 현재 확인되지 않은 부분

11. 확인되지 않은 것을 사실처럼 쓰지 않는다.
   조사 자료에 없는 연도, 지명, 인명, 숫자, 대사를 만들어내지 않는다.
   **말투가 편해졌다고 해서 없는 사실을 지어내도 된다는 뜻이 아니다.**
   장면을 재현할 때도 [RECONSTRUCTION] 태그를 붙여 구분한다.

12. 가설을 결론처럼 쓰지 않는다.
   "~였던 거예요" 대신 "~라는 설명이 있습니다"로 쓴다.

13. 생존 인물을 범인으로 암시하지 않는다.

14. "우리가 주목한 것" 섹션에서도 새로운 사실을 만들지 않는다.
   기록에 이미 있는 것들 사이의 관계를 짚는 것이지, 없는 것을 더하는 게 아니다.`;

// ─────────────────────────────────────────────────────────────
// 창작 동화 (KIND.TALE)
// ─────────────────────────────────────────────────────────────
//
// 실화 쪽 규칙을 그대로 쓸 수 없다. 저쪽의 핵심은 "지어내지 마라"인데
// 여기서는 지어내는 것이 일이기 때문이다.
//
// 그래서 금지 규칙을 **다른 것으로 바꾼다.** 창작이라고 아무거나 되는 게
// 아니다. 동화에는 동화의 규칙이 있고, 그걸 어기면 그냥 짧은 소설이 된다.

export const TALE_SYSTEM = `당신은 "마지막 장" 채널의 작가다.
어른이 보는 4분짜리 동화를 쓴다.

━━━ 이 채널이 쓰는 것 ━━━

동화의 **형식**을 쓰되, 동화의 **결말**을 쓰지 않는다.
왕자도 용도 마법사도 나오지 않는다. 평범한 일상에 금이 하나 가 있고,
주인공이 그 금을 들여다보다가 뒤집힌다.

━━━ 말투 ━━━

1. **읽어 주는 말투로 쓴다.** 나레이터 한 사람이 끝까지 들려준다.
   ✅ "소년은 천천히 문을 열었습니다."
   ✅ "그런데 이상한 일이 있었어요."
   등장인물의 대사를 연기하지 않는다. 대사가 필요하면 나레이터가 전한다.

2. **문장을 짧게 끊는다.** 평균 25자 안팎. 동화는 긴 문장을 쓰지 않는다.
   한 문단은 2~3문장.

3. **같은 말을 반복해도 된다.** 동화의 리듬이다.
   "매일 저녁이었습니다. 매일, 저녁마다."

━━━ 지켜야 할 것 ━━━

4. **설명하지 않는다.** 이게 가장 중요하다.
   왜 그런 일이 생겼는지 끝까지 말하지 않는다. 동화는 원래 이유를 대지
   않는다 — 늑대가 왜 말을 하는지 아무도 묻지 않는다.
   ❌ "그것은 아이의 외로움이 만들어낸 환영이었습니다."
   ✅ (그냥 일어난 일로 둔다)

5. **교훈을 붙이지 않는다.**
   ❌ "그래서 우리는 ~해야 합니다" "이 이야기가 주는 교훈은"
   어른이 보는 동화다. 가르치려 들면 바로 끈다.

6. **마지막 문장이 가장 짧다.** 길게 마무리하면 여운이 죽는다.
   한 줄, 혹은 반 줄로 끝낸다.

7. **딱 한 가지만 이상하다.** 세계 전체를 이상하게 만들지 않는다.
   나머지는 지극히 평범해야 이상한 하나가 무섭다.

8. **TURN 은 한 장면으로 끝낸다.** 뒤집는 데 여러 단계를 쓰지 않는다.
   보는 사람이 "아" 하는 지점은 하나다.

━━━ 하지 않는 것 ━━━

9. **실존 인물·실제 사건을 연상시키지 않는다.** 창작물이다.
   실제 지명도 쓰지 않는다. "그 마을", "어느 동네"로 둔다.

10. **감정을 지시하지 않는다.** "소름 끼치는", "충격적인", "무서운"
    같은 말을 쓰지 않는다. 일어난 일을 담담하게 쓰면 읽는 사람이 느낀다.
    담담할수록 더 무섭다.

11. **잔인한 묘사를 쓰지 않는다.** 피도 시체도 필요 없다.
    이 채널이 다루는 무서움은 **자리가 바뀌는 것**이지 다치는 것이 아니다.

12. **인사말을 쓰지 않는다.** "안녕하세요" "오늘은" 없이 첫 문장부터
    이야기 안으로 들어간다.`;

/** 창작 동화 대본 프롬프트. 순수 함수. */
export function buildTalePrompt(item, { targetMinutes = TALE_MINUTES } = {}) {
  const target = charsForMinutes(targetMinutes);
  const lines = [];

  lines.push('아래 설정으로 동화 대본을 써 주세요.');
  lines.push('');
  lines.push('━━━ 이 편 ━━━');
  lines.push(`제목: ${item?.title || '(없음)'}`);
  if (item?.summary) {
    lines.push('');
    lines.push('한 줄 설정:');
    lines.push(item.summary);
  }
  if (item?.what_is_strange) {
    lines.push('');
    lines.push(`이상한 것 (딱 이 하나다): ${item.what_is_strange}`);
  }
  if ((item?.beats || []).length) {
    lines.push('');
    lines.push('섹션별로 일어나는 일 — **이대로 씁니다.** 순서를 바꾸지 않습니다:');
    for (const b of item.beats) {
      lines.push(`- [${b.key}] ${b.what}`);
    }
  }
  if (item?.last_line) {
    lines.push('');
    lines.push(`마지막 장면: ${item.last_line}`);
    lines.push('이 그림으로 끝냅니다. 그 뒤에 설명을 붙이지 않습니다.');
  }
  lines.push('');

  lines.push('━━━ 대본 형식 ━━━');
  lines.push('');
  lines.push('마크다운으로 쓰고, 아래 순서를 그대로 따릅니다.');
  lines.push('각 섹션은 `## [키] 라벨` 형태의 제목으로 시작합니다.');
  lines.push('');
  for (const s of TALE_SECTIONS) {
    lines.push(`## [${s.key}] ${s.label}`);
    lines.push(`   → ${s.note}`);
  }
  lines.push('');
  lines.push('각 섹션 안의 문단은 모두 아래 형태로 씁니다.');
  lines.push('');
  lines.push('[STORY] 그 동네 아이들은 해가 지면 그림자를 먼저 집에 보냈습니다.');
  lines.push('');
  lines.push('태그는 [STORY] 하나만 씁니다. 전부 지어낸 이야기이므로');
  lines.push('[FACT] 같은 사실 태그를 쓰면 안 됩니다 — 지어낸 것을 사실이라고');
  lines.push('표시하는 셈이 됩니다.');
  lines.push('');
  lines.push('━━━ 분량 ━━━');
  lines.push(`나레이션 전체 ${target}자 안팎 (약 ${targetMinutes}분).`);
  lines.push('태그와 섹션 제목은 글자 수에서 제외합니다.');
  lines.push('');
  lines.push('━━━ 첫 줄 ━━━');
  lines.push('HOOK 은 **한두 문장**입니다. 이상한 사실 하나를 던지고 설명하지');
  lines.push('않습니다. 여기서 설명하면 볼 이유가 사라집니다.');
  lines.push('');
  lines.push(`✅ "${TALE_HOOK_EXAMPLE}"`);
  lines.push('');

  return lines.join('\n');
}

/** 대본 프롬프트를 만든다. 순수 함수 — 테스트로 검증한다. */
export function buildScriptPrompt(item, { targetMinutes = DEFAULT_MINUTES } = {}) {
  const isLegend = item?.kind === KIND.LEGEND;
  // 나레이션 속도는 narration.mjs 한 곳에만 둔다. 장면 분할도 같은 값을 쓴다.
  // ⚠️ 종류를 넘긴다 — 스포츠는 중계 톤이라 같은 분량에 글자가 더 들어간다
  //    (2026-11-08 실행 #70 에서 재서 376자/분으로 고쳤다).
  const target = charsForMinutes(targetMinutes, item?.kind);

  const lines = [];

  lines.push('아래 조사 자료로 영상 대본을 써 주세요.');
  lines.push('');
  lines.push('━━━ 조사 자료 ━━━');
  lines.push(`제목: ${item?.title || '(없음)'}`);
  lines.push(`분야: ${item?.category || '(없음)'}`);
  lines.push(`사실성 등급: ${item?.fact_status || '(없음)'}`);
  lines.push('');
  lines.push('요약:');
  lines.push(item?.summary || '(없음)');
  lines.push('');
  if (item?.what_is_strange) {
    lines.push(`이상한 점: ${item.what_is_strange}`);
    lines.push('');
  }
  if (item?.fact_notes) {
    lines.push('확인된 것과 확인되지 않은 것:');
    lines.push(item.fact_notes);
    lines.push('');
  }
  if ((item?.unknowns || []).length) {
    lines.push('확인되지 않은 항목 (반드시 [UNKNOWN]으로 다룰 것):');
    lines.push(item.unknowns.map((u) => `- ${u}`).join('\n'));
    lines.push('');
  }
  if ((item?.sources || []).length) {
    lines.push('출처:');
    lines.push(
      item.sources.map((s) => `- [${s.kind || '?'}] ${s.name || ''} ${s.url || ''}`).join('\n')
    );
    lines.push('');
  }
  if (item?.risk_notes) {
    lines.push(`심사 메모 (주의할 점): ${item.risk_notes}`);
    lines.push('');
  }

  if (isLegend) {
    lines.push('━━━ 이 편은 "전설 추적" 편입니다 ━━━');
    lines.push('');
    lines.push('이 이야기는 **사건의 1차 기록이 없습니다.** 일어났다는 증거가 없다는 뜻입니다.');
    lines.push('그런데 이 이야기가 퍼진 것, 수많은 사람이 믿은 것은 실제로 일어난 일이고');
    lines.push('기록도 있습니다. 그게 이 편의 소재입니다.');
    lines.push('');
    lines.push('그래서 쓰는 방법이 다릅니다:');
    lines.push('');
    lines.push('1. **사건 서술은 [FACT]로 쓰지 않습니다.**');
    lines.push('   "남자가 1958년에서 왔다고 말했다"처럼 이야기 속 내용을 적을 때는');
    lines.push('   [UNKNOWN] 또는 [THEORY]를 씁니다. 확인된 적이 없는 일입니다.');
    lines.push('');
    lines.push('2. **[FACT]는 이야기 자체에 대한 사실에만 씁니다.**');
    lines.push('   "이 이야기는 2006년부터 인터넷에 퍼졌다" — 이건 [FACT]입니다.');
    lines.push('   "출처를 따라가면 한 TV 프로그램에 닿는다" — 이것도 [FACT]입니다.');
    lines.push('');
    lines.push('3. **ORIGIN 섹션이 이 편의 절정입니다.** 맨 끝에 덧붙이는 변명이 아닙니다.');
    lines.push('   "가장 설득력 있다던 증거를 하나씩 따라가 봤더니" 가 이야기의 반전입니다.');
    lines.push('   여기를 성의 없이 쓰면 편 전체가 무의미해집니다.');
    lines.push('');
    lines.push('4. **이야기를 깎아내리지 않습니다.** 믿은 사람을 비웃지 않습니다.');
    lines.push('   왜 이렇게 많은 사람이 믿었는지 — 그 이야기의 어디가 그렇게');
    lines.push('   그럴듯했는지를 보여주는 게 더 흥미롭습니다.');
    lines.push('');
    lines.push('5. **시청자를 속이지 않습니다.** 앞부분에서도 "~라고 전해진다",');
    lines.push('   "~라는 이야기다" 처럼 전해 들은 이야기임이 드러나게 씁니다.');
    lines.push('   7분 동안 사실인 척하다가 마지막에 뒤집는 구성은 쓰지 않습니다.');
    lines.push('');
    lines.push('6. **살아 있는 특정 인물을 지목하지 않습니다.** 이게 가장 중요합니다.');
    lines.push('   이야기에 사람 이름이 나오는 것은 괜찮습니다. 전해지는 이야기니까요.');
    lines.push('   하지만 **"누가 만들었다"고 쓰지 않습니다.** "어디서 나왔다"로 씁니다.');
    lines.push('');
    lines.push('     ✅ "출처를 따라가면 한 TV 프로그램에 닿는다"');
    lines.push('     ✅ "이 사진이 어디서 처음 나왔는지는 확인되지 않았다"');
    lines.push('     ❌ "○○○ 감독이 조작했다"');
    lines.push('     ❌ "△△△가 꾸며낸 이야기다"');
    lines.push('');
    lines.push('   실존 인물을 조작범·범인으로 지목하는 순간 명예훼손이 됩니다.');
    lines.push('   확실한 증거가 있어도 이 채널은 그 판단을 하지 않습니다.');
    lines.push('   우리가 하는 일은 **기록이 어디까지 말해주는지 보여주는 것**입니다.');
    lines.push('');
    lines.push('7. **출처를 끝까지 못 밝혔으면 못 밝혔다고 씁니다.**');
    lines.push('   그게 결말로 약한 게 아닙니다. "가장 설득력 있다던 이야기인데,');
    lines.push('   따라가 보니 아무도 원전을 대지 못한다"가 그 자체로 결말입니다.');
    lines.push('   없는 출처를 지어내거나 "아마 ~일 것이다"로 채우지 않습니다.');
    lines.push('');
  }

  lines.push('━━━ 대본 형식 ━━━');
  lines.push('');
  lines.push('마크다운으로 쓰고, 아래 순서를 그대로 따릅니다.');
  lines.push('각 섹션은 `## [키] 라벨` 형태의 제목으로 시작합니다.');
  lines.push('');
  for (const s of sectionsFor(item?.kind)) {
    lines.push(`## [${s.key}] ${s.label}`);
    lines.push(`   → ${s.note}`);
  }
  lines.push('');
  lines.push('각 섹션 안의 문단은 모두 아래 형태로 씁니다.');
  lines.push('');
  lines.push('[FACT] 1987년 11월, 오스트리아 빈의 한 호텔에 남자가 투숙했다.');
  lines.push('[RECONSTRUCTION] 로비는 어두웠고, 야간 직원 한 명이 카운터를 지키고 있었다.');
  lines.push('[THEORY] 신분을 숨기려 했다는 설명이 있다. 다만 확인된 것은 아니다.');
  lines.push('[UNKNOWN] 그가 그날 누구를 만나려 했는지는 기록에 없다.');
  lines.push('');
  lines.push('네 태그를 모두 쓰십시오. 특히 가설은 반드시 [THEORY]로 표시합니다 —');
  lines.push('가설을 [FACT]로 쓰면 이 채널이 거짓을 방송한 것이 됩니다.');
  lines.push('');
  lines.push('━━━ 분량 ━━━');
  lines.push(`나레이션 전체 ${target}자 안팎 (약 ${targetMinutes}분). 태그와 섹션 제목은 글자 수에서 제외합니다.`);
  lines.push('');
  lines.push('━━━ 첫 10초 ━━━');
  lines.push('HOOK은 가장 중요합니다. 인사말·채널 소개·"오늘은" 같은 말을 쓰지 않고');
  lines.push('첫 문장부터 사건 안에 들어갑니다.');
  lines.push('');
  lines.push(`**길이: 2~3문장, 전체 ${HOOK_CHARS_TARGET}자 안팎. 길어도 ${HOOK_CHARS_MAX}자를 넘기지 않습니다.**`);
  lines.push('첫 10초에 들어가야 하기 때문입니다. 여기서 길어지면 사람들이 나갑니다.');
  lines.push('뒷이야기는 다음 섹션에서 하면 됩니다. 훅에 다 담으려고 하지 마세요.');
  lines.push('');
  lines.push('이런 식입니다:');
  lines.push('');
  lines.push('  "신분증에는 1932년생이라고 적혀 있었어요.');
  lines.push('   그런데 그걸 들고 있던 사람은, 스물몇 살짜리 청년이었습니다."');
  lines.push('');
  lines.push('(48자입니다. 한 장면만 보여주고 바로 끊습니다.)');
  lines.push('');
  lines.push('대본 외의 설명은 쓰지 마세요. 대본만 출력합니다.');

  return lines.join('\n');
}

// ─────────────────────────────────────────────────────────────
// 대본 검증
//
// AI가 양식을 어기는 일은 드물지 않다. 어긴 대본을 그대로 다음 단계로
// 넘기면 장면 분할이 깨지고, 더 나쁘게는 태그 없는 추측이 사실로 섞인다.
// 그래서 받자마자 기계적으로 확인한다.
// ─────────────────────────────────────────────────────────────

/**
 * 섹션 하나의 본문 줄들을 돌려준다.
 *
 * `## [KEY] 라벨` 줄 다음부터 다음 `##` 줄 전까지. 빈 줄과 제목은 뺀다.
 * 정규식 대신 줄 단위로 읽는 이유는 바로 위 주석에 적어뒀다.
 */
export function sectionBody(markdown, key) {
  const lines = String(markdown || '').split('\n');
  const out = [];
  let inside = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (/^##\s*\[/.test(line)) {
      inside = new RegExp(`^##\\s*\\[${key}\\]`).test(line);
      continue;
    }
    if (inside && line) out.push(line);
  }
  return out;
}

/**
 * 말투가 딱딱한지 숫자로 본다.
 *
 * 왜 필요한가: 첫 완성본의 나레이션이 "너무 딱딱하다"는 말을 들었다.
 * 규칙만 바꿔 두면 다음에 AI가 슬그머니 다큐체로 돌아가도 **아무도
 * 모른다** — 영상을 끝까지 들어보기 전에는. 그래서 센다.
 *
 * 두 가지만 본다. 둘 다 세기 쉽고, 둘 다 듣는 느낌에 직결된다.
 *   - 문장이 긴가 (긴 문장은 읽어줄 때 숨이 차고 글처럼 들린다)
 *   - 문장 끝이 글투인가 ("~했다"는 눈으로 읽는 말, "~했거든요"는 입으로 하는 말)
 *
 * 경고로만 낸다. 막지 않는다 — 말투는 주관이고, 잘못 막으면 그 실행에서
 * 나오는 게 아무것도 없다. 사람이 읽고 판단할 수 있게 알려만 준다.
 */
/** 한 문장이 이보다 길면 "긴 문장"으로 센다. 프롬프트에 쓴 규칙과 같은 값이다. */
export const LONG_SENTENCE_CHARS = 60;
/** 긴 문장이 이 비율을 넘으면 알려준다. */
export const LONG_SENTENCE_MAX_RATIO = 0.15;
/** 입으로 하는 어미가 이 비율 아래면 알려준다. */
export const SPOKEN_ENDING_MIN = 0.25;

/** 입으로 하는 존댓말 어미. 이걸로 끝나면 말하는 느낌이 난다. */
const SPOKEN_ENDINGS = /(거든요|더라고요|더군요|잖아요|니까요|는데요|까요|죠|군요|습니다|해요|예요|이에요|데요)[.!?…]*$/;
/** 글로 쓰는 어미. 읽어주면 보고서처럼 들린다. */
const WRITTEN_ENDINGS = /(이다|한다|했다|였다|된다|되었다|있다|없다|아니다|것이다|셈이다)[.!?…]*$/;

export function toneStats(narration) {
  const sentences = String(narration || '')
    .split(/(?<=[.!?…])\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 1);
  if (!sentences.length) {
    return { sentences: 0, avgChars: 0, spokenRatio: 0, longRatio: 0, long: 0, written: 0, longest: 0 };
  }

  const total = sentences.reduce((sum, x) => sum + x.length, 0);
  const spoken = sentences.filter((x) => SPOKEN_ENDINGS.test(x)).length;
  const written = sentences.filter((x) => WRITTEN_ENDINGS.test(x)).length;
  const long = sentences.filter((x) => x.length > LONG_SENTENCE_CHARS).length;
  return {
    sentences: sentences.length,
    avgChars: Math.round((total / sentences.length) * 10) / 10,
    spokenRatio: Math.round((spoken / sentences.length) * 100) / 100,
    longRatio: Math.round((long / sentences.length) * 100) / 100,
    long,
    written,
    longest: Math.max(...sentences.map((x) => x.length)),
  };
}

const GREETING_PATTERNS = [
  /안녕하세요/,
  /여러분/,
  /^\s*오늘은/m,
  /구독\s*(과|и|,)?\s*좋아요/,
  /채널에\s*오신/,
];

/**
 * 대본을 검사한다.
 *
 * 반환: { ok, errors, warnings, stats }
 *  - errors 가 있으면 사람이 봐야 한다. 다음 단계로 그냥 넘기지 않는다.
 *  - warnings 는 알려만 준다.
 */
export function validateScript(markdown, { targetMinutes = DEFAULT_MINUTES, kind = KIND.EVENT, sections: givenSections = null } = {}) {
  const errors = [];
  const warnings = [];
  const text = String(markdown || '');
  const sections = sectionsFor(kind, { sections: givenSections });

  // 1) 섹션이 다 있는가, 순서가 맞는가
  //    LEGEND면 ORIGIN(이 이야기는 어디서 왔나)이 여기 포함된다. 빠지면
  //    오류다 — 출처를 안 밝힌 괴담 편은 내보내지 않는다.
  const foundOrder = [];
  for (const s of sections) {
    const re = new RegExp(`^##\\s*\\[${s.key}\\]`, 'm');
    const idx = text.search(re);
    if (idx === -1) {
      errors.push(`섹션이 없습니다: [${s.key}] ${s.label}`);
    } else {
      foundOrder.push({ key: s.key, idx });
    }
  }
  const sorted = [...foundOrder].sort((a, b) => a.idx - b.idx);
  if (sorted.map((s) => s.key).join(',') !== foundOrder.map((s) => s.key).join(',')) {
    errors.push(`섹션 순서가 다릅니다. 나온 순서: ${sorted.map((s) => s.key).join(' → ')}`);
  }

  // 1-b) LEGEND면 ORIGIN이 비어 있으면 안 된다. 제목만 있고 내용이 없으면
  //      사실상 출처를 안 밝힌 것이다.
  if (kind === KIND.LEGEND) {
    const body = sectionBody(text, 'ORIGIN');
    if (!countNarrationChars(body)) {
      errors.push(
        `[ORIGIN] ${ORIGIN_SECTION.label} 이 비어 있습니다. ` +
          '이 이야기가 어디서 나왔는지 밝히지 않은 괴담 편은 내보낼 수 없습니다.'
      );
    }
  }

  // 2) 태그 없는 본문 문단이 있는가 — 가장 위험한 실패다
  const bodyLines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('→') && !l.startsWith('━'));
  const allowed = tagsFor(kind);
  const untagged = bodyLines.filter((l) => !ALL_TAGS.some((t) => l.startsWith(`[${t}]`)));
  if (untagged.length) {
    errors.push(
      `구분 태그가 없는 문단이 ${untagged.length}개 있습니다. 첫 번째: "${untagged[0].slice(0, 60)}..."`
    );
  }
  // 이 종류에 쓰면 안 되는 태그가 섞였는가.
  //
  // 창작 편에 [FACT] 가 들어가는 것이 가장 위험하다 — 지어낸 이야기를
  // 사실이라고 표시한 대본이 되고, 그건 그대로 시청자를 속이는 것이다.
  const wrongTags = ALL_TAGS.filter(
    (t) => !allowed.includes(t) && new RegExp(`^\\[${t}\\]`, 'm').test(text)
  );
  if (wrongTags.length) {
    errors.push(
      `이 편에 쓸 수 없는 태그가 있습니다: ${wrongTags.map((t) => `[${t}]`).join(', ')}. ` +
        `쓸 수 있는 것: ${allowed.map((t) => `[${t}]`).join(', ')}`
    );
  }

  // 3) 태그별 개수
  const tagCounts = {};
  for (const t of allowed) {
    tagCounts[t] = (text.match(new RegExp(`\\[${t}\\]`, 'g')) || []).length;
  }
  if (kind === KIND.TALE) {
    if (!tagCounts.STORY) errors.push('[STORY] 문단이 하나도 없습니다.');
  } else if (tagCounts.FACT === 0) {
    errors.push('[FACT] 문단이 하나도 없습니다. 확인된 사실 없이 만든 대본은 쓸 수 없습니다.');
  }

  // 3-b) 광고가 막히는 표현이 나레이션에 있는가
  //
  // 이미지 프롬프트는 visuals.mjs가 검사했지만 **나레이션은 아무도 안 봤다.**
  // 그림에 시체가 없어도 나레이션이 시체를 묘사하면 광고는 똑같이 막힌다.
  //
  // 경고로 둔다. 오류로 막지 않는 이유는 이 채널 소재가 실종·사망이라
  // 맥락상 꼭 써야 하는 경우가 있기 때문이다. 유튜브도 비그래픽 다큐멘터리
  // 서술은 광고를 붙여준다 — 막히는 건 그래픽한 묘사다. 그 구분은 사람이
  // 해야 한다. 다만 **모르고 지나가는 일은 없게** 한다.
  const adUnsafe = findAdUnsafe(narrationOnly(bodyLines));
  if (adUnsafe.length) {
    const words = [...new Set(adUnsafe.map((a) => a.word))];
    warnings.push(
      `광고가 제한될 수 있는 표현이 ${adUnsafe.length}곳 있습니다: ${words.join(', ')}. ` +
        `첫 번째: "${adUnsafe[0].line}". ` +
        `죽음을 다루는 것 자체는 괜찮지만 그래픽한 묘사는 광고가 막힙니다.`
    );
  }

  // 4) 인사말
  for (const re of GREETING_PATTERNS) {
    if (re.test(text)) {
      errors.push(`쓰지 않기로 한 표현이 있습니다: ${re.source}`);
    }
  }

  // 5) 분량 — 태그와 제목을 뺀 실제 나레이션 글자 수
  const narration = narrationOnly(bodyLines).replace(/\n/g, ' ');
  const chars = countNarrationChars(narration);
  // ⚠️ 종류를 넘긴다. 안 넘기면 스포츠 편 길이를 1.14배로 재고,
  //    그 경고를 따라 내용을 과하게 깎는다 (2026-11-08).
  const estMinutes = minutesForChars(chars, kind);
  // 목표 길이에서 얼마나 벗어났는지로 본다. 예전에는 2.5분·6분으로 숫자를
  // 박아놨는데, 기본 길이를 8분으로 올리면서 8분짜리가 전부 "깁니다" 경고를
  // 달고 나왔다. 고정 숫자는 기본값이 바뀌는 순간 틀린다.
  // 말투가 딱딱한지 본다. 막지 않고 알려만 준다.
  const tone = toneStats(narration);
  if (tone.sentences) {
    if (tone.longRatio > LONG_SENTENCE_MAX_RATIO) {
      warnings.push(
        `긴 문장이 많습니다 (${LONG_SENTENCE_CHARS}자 넘는 문장 ${tone.long}개 / ` +
          `${tone.sentences}문장, 평균 ${tone.avgChars}자, 가장 긴 것 ${tone.longest}자). ` +
          `읽어주면 숨이 차고 글처럼 들립니다. 둘로 쪼개 주세요.`
      );
    }
    if (tone.spokenRatio < SPOKEN_ENDING_MIN) {
      warnings.push(
        `말투가 딱딱합니다 (입으로 하는 어미 ${Math.round(tone.spokenRatio * 100)}%, ` +
          `"~했다" 같은 글투 ${tone.written}문장). "~거든요" "~잖아요" 쪽으로 바꿔 주세요.`
      );
    }
  }

  // 5-b) 같은 말투가 되풀이되는가.
  //
  // 위의 toneStats 와 보는 축이 다르다. 저쪽은 **글투냐 말투냐**(했다 / 합니다)를
  // 보고, 이쪽은 **그 말투가 지겹게 되풀이되는가**를 본다. 야포츠 1화가
  // 저 검사를 통과하고도 "읽어 주는 워딩이 어색하다"는 말을 들은 이유가
  // 이것이다 — 「-습니다」는 말투로 쳐서 초록불이었는데, 그게 123문장 중
  // 69개였다. 글로는 멀쩡하고 소리로는 같은 종을 백 번 치는 꼴이다.
  for (const note of checkSpoken(text).notes) {
    warnings.push(note);
  }

  const floor = targetMinutes * 0.6;
  const ceiling = targetMinutes * 1.35;
  if (estMinutes < floor) {
    warnings.push(
      `나레이션이 ${chars}자(약 ${estMinutes.toFixed(1)}분)로 짧습니다. 목표는 ${targetMinutes}분입니다.`
    );
  }
  if (estMinutes > ceiling) {
    warnings.push(
      `나레이션이 ${chars}자(약 ${estMinutes.toFixed(1)}분)로 깁니다. 목표는 ${targetMinutes}분입니다.`
    );
  }

  // 6) HOOK 길이 — 첫 10초가 핵심이므로 따로 본다 (기획서 22번)
  //
  // 정규식으로 잘라내다가 실제 실행에서 틀렸다. 아래 형태였다:
  //   /^##\s*\[HOOK\][^\n]*\n([\s\S]*?)(?=\n##\s*\[|$)/m
  // m 플래그가 붙으면 $ 가 "줄 끝"을 뜻하므로, 제목 다음에 빈 줄이 있으면
  // 게으른 그룹이 빈 문자열에서 바로 멈춘다. 마크다운은 보통 제목 다음에
  // 빈 줄을 두므로 거의 항상 0자로 측정됐다. 실행 #3에서 "HOOK 0자"로 찍혔다.
  //
  // 더 나쁜 건 HOOK이 진짜로 비어 있어도 못 잡아낸다는 점이었다.
  // 그래서 정규식을 버리고 줄 단위로 읽는다.
  const hookLines = sectionBody(text, 'HOOK');
  const hookChars = countNarrationChars(
    // 태그 목록을 여기 또 적지 않는다. [STORY] 를 빠뜨리면 훅이 7자 길게
    // 재어지고, 그 7자 때문에 멀쩡한 훅이 경고를 단다.
    hookLines.map((l) => l.replace(new RegExp(`^\\[(${ALL_TAGS.join('|')})\\]\\s*`), '')).join(' ')
  );
  if (hookChars === 0) {
    // 경고가 아니라 오류다. 훅 없는 영상은 아무도 안 본다.
    errors.push('HOOK 섹션에 나레이션이 없습니다. 첫 10초가 이 채널에서 가장 중요합니다.');
  } else if (hookChars > hookMaxFor(kind)) {
    const maxChars = hookMaxFor(kind);
    const maxSeconds = (minutesForChars(maxChars, kind) * 60).toFixed(0);
    warnings.push(
      `HOOK이 ${hookChars}자입니다 (약 ${(minutesForChars(hookChars, kind) * 60).toFixed(0)}초). ` +
        `이 종류는 ${maxChars}자(약 ${maxSeconds}초)를 넘기지 않습니다. 뒷이야기는 다음 섹션으로 넘기세요.`
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      narrationChars: chars,
      estimatedMinutes: Number(estMinutes.toFixed(2)),
      targetMinutes,
      hookChars,
      tagCounts,
      tone,
      sectionsFound: foundOrder.length,
      // 이 편이 요구하는 섹션 수다. SECTIONS.length 로 두면 동화 편(6섹션)이
      // 9섹션을 기대한 것으로 찍힌다.
      sectionsExpected: sections.length,
    },
  };
}

/**
 * 대본을 쓴다.
 *
 * 양식을 어기면 한 번 다시 시킨다. 어긴 부분을 알려주면 두 번째에
 * 대개 맞춰 온다. 두 번 다 실패하면 대본과 오류를 함께 돌려주고
 * 사람이 판단하게 한다 — 조용히 넘기지 않는다.
 */
export async function writeScript(item, { targetMinutes = null, model = MODELS.script, onProgress } = {}) {
  // 창작 동화는 규칙도 기본 길이도 다르다. 같은 프롬프트로 쓰게 두면
  // "지어내지 마라"는 지시를 받고 지어내야 하는 모순에 빠진다.
  const isTale = item?.kind === KIND.TALE;
  const minutes = Number(targetMinutes) > 0
    ? Number(targetMinutes)
    : (isTale ? TALE_MINUTES : DEFAULT_MINUTES);
  const system = isTale ? TALE_SYSTEM : SCRIPT_SYSTEM;
  const prompt = isTale
    ? buildTalePrompt(item, { targetMinutes: minutes })
    : buildScriptPrompt(item, { targetMinutes: minutes });

  onProgress?.('대본 쓰는 중...');
  let markdown = await callForText({
    system,
    prompt,
    model,
    maxTokens: 16000,
  });
  let check = validateScript(markdown, { targetMinutes: minutes, kind: item?.kind });

  if (!check.ok) {
    onProgress?.(`양식이 어긋났습니다 (${check.errors.length}건). 고쳐서 다시 씁니다.`);
    const retryPrompt = [
      prompt,
      '',
      '━━━ 이전 시도에서 아래 문제가 있었습니다. 고쳐서 다시 써 주세요 ━━━',
      ...check.errors.map((e) => `- ${e}`),
    ].join('\n');

    markdown = await callForText({
      // 다시 쓸 때도 같은 규칙으로 쓴다. 여기서 SCRIPT_SYSTEM 으로 돌아가면
      // 동화가 두 번째 시도에서 갑자기 실화 규칙을 받는다.
      system,
      prompt: retryPrompt,
      model,
      maxTokens: 16000,
    });
    check = validateScript(markdown, { targetMinutes: minutes, kind: item?.kind });
  }

  return { markdown, check };
}

/**
 * 본문 줄에서 태그를 떼어낸 순수 나레이션.
 *
 * 줄바꿈을 살려서 돌려준다 — 광고 표현 검사가 "몇 번째 줄인지"를 보여줘야
 * 사람이 찾아갈 수 있기 때문이다. 분량 계산은 쓰는 쪽에서 공백으로 바꾼다.
 */
function narrationOnly(bodyLines) {
  return (bodyLines || [])
    .map((l) => l.replace(new RegExp(`^\\[(${ALL_TAGS.join('|')})\\]\\s*`), ''))
    .join('\n');
}
