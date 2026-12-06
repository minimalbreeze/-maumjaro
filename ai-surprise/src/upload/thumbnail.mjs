// 썸네일 만들기.
//
// ─────────────────────────────────────────────────────────────
// 왜 영상에서 프레임을 뽑아 쓰는가
// ─────────────────────────────────────────────────────────────
//
// 썸네일을 따로 생성하면 "영상에 없는 장면"이 되기 쉽다. 유튜브는 그걸
// 오해를 부르는 썸네일로 보고 **영상을 내린다**(수익 감소가 아니라 삭제다).
//
// 영상 안의 프레임을 그대로 쓰면 그 위험이 구조적으로 사라진다. 썸네일에
// 보이는 장면은 반드시 영상 안에 있다 — 거기서 떼어 왔으니까.
//
// 글자는 ffmpeg 로 얹는다. AI 이미지 생성으로 큰 한글을 또렷하게 넣는 것은
// 아직 잘 안 된다. 글자는 확실한 방법으로 넣는 쪽이 낫다.

/** 유튜브 썸네일 규격. */
export const THUMB_WIDTH = 1280;
export const THUMB_HEIGHT = 720;

/** 한글이 들어간 굵은 글꼴. 워크플로가 fonts-noto-cjk 로 깐다. */
export const FONT_FILE = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc';

/** 한 줄에 넣을 수 있는 글자 수. 넘으면 글자가 화면 밖으로 나간다. */
export const MAX_LINE_CHARS = 13;

/**
 * 글자가 차지하는 세로 높이.
 *
 * 한글은 받침까지 내려오므로 글자 크기보다 실제로 더 차지한다. 이 값을
 * 작게 잡으면 **아래 줄이 화면 밖으로 잘린다** — 처음에 그렇게 잘렸다.
 */
export const LINE_BOX = 1.3;

/** 글자 띠가 차지하는 화면 아래쪽 비율. */
// ⚠️⚠️ 2026-11-30. 0.42 였다 — **화면의 42% 가 검은 띠**라 선수 얼굴이
//    위로 눌렸다. 효성님: "썹네일 화면을 임팩트 있게 선수 모습이나
//    궁금증 유발 하는 장면으로". 글자가 읽히는 선에서 가장 낮춘 값이다.
export const BAND_RATIO = 0.30;

/**
 * 두 줄을 띠 안에 넣는 배치를 계산한다.
 *
 * 순수 함수다 — 숫자만 내놓으므로 테스트로 확인할 수 있다. ffmpeg 를
 * 돌려 보고 눈으로 확인하는 것만으로는 다음에 또 잘린다.
 *
 * 1) 줄 길이로 글자 크기를 정한다 (긴 줄은 작게).
 * 2) 두 줄을 합친 높이가 띠를 넘으면 **둘 다 같은 비율로 줄인다.**
 *    한쪽만 줄이면 두 줄의 크기 차이가 이상해진다.
 */
export function layoutText(line1, line2 = null, {
  width = THUMB_WIDTH,
  height = THUMB_HEIGHT,
  margin = 80,
  max = 128,
  min = 56,
} = {}) {
  const sizeFor = (line) => {
    const chars = Math.max(1, String(line || '').trim().length);
    return Math.max(min, Math.min(max, Math.floor((width - margin * 2) / chars)));
  };

  let s1 = sizeFor(line1);
  // 둘째 줄이 첫 줄보다 크면 눈에 거슬린다. 첫 줄을 넘지 않게 둔다.
  let s2 = line2 ? Math.min(sizeFor(line2), s1) : 0;

  // ── 2026-12-06. 효성님이 손으로 고친 판에 맞췄다 ──
  //
  //   "썸네일을 이렇게 수정했다. 앞으로는 만들 때 아예 이렇게 만들어 달라"
  //
  // 바뀐 것 다섯 —
  //   1. **검은 띠를 없앴다.** 글자가 그림 위에 바로 올라간다. 띠가 화면의
  //      30% 를 가려서 선수가 눌려 보였다
  //   2. **왼쪽 아래**로 몰았다. 가운데 정렬이 아니다
  //   3. **윗줄 흰색, 아랫줄 노란색.** 전에는 반대였다 — 아래가 받는 줄이라
  //      거기에 색을 주는 쪽이 눈이 먼저 간다
  //   4. 글자를 **키웠다.** 띠에 맞출 이유가 없어졌다
  //   5. 왼쪽 위에 **파란 라벨**(팀 · 사람)을 붙인다
  //
  // 띠가 없으니 글자가 밝은 배경에 묻힐 수 있다. 외곽선을 두껍게 하고
  // 글자 뒤에만 좁은 그늘을 깐다 — 화면 전체를 덮지 않는다.
  const gapOf = (a) => Math.round(a * 0.14);

  // 아래 여백. 유튜브가 오른쪽 아래에 재생 시간을 얹으므로 그만큼 띄운다.
  const bottomPad = Math.round(height * 0.055);
  let blockH = s1 * LINE_BOX + (line2 ? gapOf(s1) + s2 * LINE_BOX : 0);

  // 글자 덩어리가 화면 절반을 넘으면 그림이 안 보인다.
  const room = height * 0.52;
  if (blockH > room) {
    const shrink = room / blockH;
    s1 = Math.max(min, Math.floor(s1 * shrink));
    if (line2) s2 = Math.max(min, Math.floor(s2 * shrink));
    blockH = s1 * LINE_BOX + (line2 ? gapOf(s1) + s2 * LINE_BOX : 0);
  }

  const gap = line2 ? gapOf(s1) : 0;
  const top = Math.round(height - bottomPad - blockH);
  return {
    // 띠는 안 쓰지만 쓰던 쪽이 깨지지 않게 0 으로 남긴다.
    band: 0,
    bandY: height,
    size1: s1,
    size2: s2,
    // 왼쪽 여백. 글자를 왼쪽에 붙인다.
    left: margin,
    // drawtext 의 y 는 글자 상자의 위쪽이다.
    y1: top,
    y2: line2 ? Math.round(top + s1 * LINE_BOX + gap) : null,
    // 아래 줄의 바닥. 화면을 넘으면 잘린 것이다.
    bottom: Math.round(top + blockH),
  };
}

/**
 * 한 장을 만드는 ffmpeg 인자.
 *
 * 글자는 파일로 넘긴다(textfile). 한글과 따옴표·콜론을 명령줄에 직접 넣으면
 * ffmpeg 의 필터 문법과 충돌해 깨진다 — 이스케이프로 버티려 하지 않는다.
 *
 * 줄마다 따로 그려 각각 가운데로 맞춘다. 여러 줄을 한 번에 그리는 기능
 * (text_align)은 ffmpeg 버전을 타므로 쓰지 않는다.
 */
export function thumbnailArgs({
  videoPath,
  // ⚠️⚠️ 2026-11-30. `videoPath` 는 **자막이 구워진** final.mp4 다. 거기서
  //    프레임을 뽑으니 26화 썸네일 셋에 본문 자막이 그대로 따라 들어왔다
  //    ("0.727입니다", "최재훈은 올해 1군 55경기를…"). 큰 글자 뒤에 작은
  //    글자가 겹쳐 지저분했다.
  //    `imagePath` 를 주면 **자막 없는 원본 그림**에서 뽑는다. 이쪽이 기본이고
  //    그림 파일이 없을 때만 영상으로 내려간다.
  imagePath = null,
  // 인물을 키운다. 1 이면 그대로. 얼굴은 보통 화면 위쪽에 있으므로
  // 자르는 기준도 위로 당긴다(`zoomTop`).
  zoom = 1,
  zoomTop = 0.33,
  seconds = 0,
  line1,
  line2 = null,
  line1File,
  line2File = null,
  outputPath,
  fontFile = FONT_FILE,
  // 왼쪽 위 파란 라벨에 쓸 글(팀 · 사람). 없으면 라벨을 안 그린다.
  labelFile = null,
}) {
  const esc = (p) => String(p).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
  const L = layoutText(line1, line2File ? line2 : null);
  const { size1: s1, size2: s2, y1, y2, left } = L;

  // 확대는 **키운 뒤 잘라내는** 것이다. 기준을 위로 당겨 머리가 안 잘리게 한다.
  const z = Math.max(1, Number(zoom) || 1);
  const bigW = Math.round(THUMB_WIDTH * z);
  const bigH = Math.round(THUMB_HEIGHT * z);
  const offX = Math.round((bigW - THUMB_WIDTH) / 2);
  const offY = Math.round((bigH - THUMB_HEIGHT) * Math.min(1, Math.max(0, zoomTop)));

  const filters = [
    `scale=${bigW}:${bigH}:force_original_aspect_ratio=increase`,
    `crop=${THUMB_WIDTH}:${THUMB_HEIGHT}:${offX}:${offY}`,
    // 글자가 읽히게 조금 눌러 준다. 원본을 알아볼 수 없게 만들지는 않는다.
    'eq=contrast=1.08:brightness=-0.05:saturation=0.95',
    // ⚠️ 그늘 상자를 깔지 않는다(2026-12-06). 한 번 넣어 봤는데 밝은
    //    낮 그림에서 **오른쪽 경계가 직선으로 뚝 끊겨** 더 지저분했다.
    //    효성님 판에도 그늘이 없다 — 그 그림이 야간이라 원래 어두웠을 뿐이다.
    //    글자는 두꺼운 검은 외곽선(borderw=11)만으로 읽힌다.
    // 윗줄 **흰색**, 아랫줄 **노란색**, 둘 다 **왼쪽 정렬**(효성님 판).
    `drawtext=fontfile='${esc(fontFile)}':textfile='${esc(line1File)}':` +
      `fontsize=${s1}:fontcolor=white:borderw=11:bordercolor=black@0.95:` +
      `x=${left}:y=${y1}`,
  ];
  if (line2File) {
    filters.push(
      `drawtext=fontfile='${esc(fontFile)}':textfile='${esc(line2File)}':` +
        `fontsize=${s2}:fontcolor=#ffd54a:borderw=11:bordercolor=black@0.95:` +
        `x=${left}:y=${y2}`
    );
  }
  // 왼쪽 위 파란 라벨 — 누구 이야기인지 한눈에 보인다(효성님 판).
  if (labelFile) {
    const ls = Math.round(THUMB_HEIGHT * 0.052);
    const padX = Math.round(ls * 0.6);
    const padY = Math.round(ls * 0.34);
    filters.push(
      `drawtext=fontfile='${esc(fontFile)}':textfile='${esc(labelFile)}':` +
        `fontsize=${ls}:fontcolor=white:` +
        `box=1:boxcolor=#1a4fb4@0.95:boxborderw=${padY}|${padX}|${padY}|${padX}:` +
        `x=${left}:y=${Math.round(THUMB_HEIGHT * 0.062)}`
    );
  }

  // 그림이 있으면 그림에서. 없을 때만 영상에서 (자막이 따라붙는 길이다).
  const input = imagePath
    ? ['-i', imagePath]
    : ['-ss', Number(seconds).toFixed(2), '-i', videoPath];

  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    // -ss 를 -i 앞에 두면 빨리 찾아간다. 정확도는 썸네일에 충분하다.
    ...input,
    '-frames:v', '1',
    '-vf', filters.join(','),
    '-q:v', '2',
    outputPath,
  ];
}

/**
 * 어느 지점에서 프레임을 뽑을까.
 *
 * ⚠️⚠️ 2026-11-21 에 통째로 고쳤다. 효성님이 통계를 보여줬는데 **본편 썸네일
 *    클릭률이 1.2%** 였다(노출 3.2만에 클릭 397). 21화 썸네일 세 장을 실제로
 *    받아서 봤더니 **빈 더그아웃과 빈 라커룸**이었다. 사람이 아예 없었다.
 *
 *    원인은 구조였다. 예전 코드는 **분위기(mood)만 보고** 골랐는데,
 *    분위기 있는 장면은 대개 **빈 공간**이다 — 쓸쓸한 그림이 somber 로
 *    분류된다. 그래서 분위기로 고를수록 사람이 빠졌다.
 *
 *    게다가 **장면 한가운데**를 집었다. 장면 하나에 샷이 두세 개인데
 *    person 이 붙은 샷은 그중 하나뿐일 때가 많다. 21화 썸네일 세 지점이
 *    전부 person 있는 **장면**이었는데, 집힌 **샷**은 둘이 사람 없는
 *    샷이었다. 장면이 아니라 샷을 봐야 한다.
 *
 * 그래서 지금은 **샷 단위**로 보고 **사람이 있는 샷을 먼저** 고른다.
 * 분위기는 그다음이다.
 * ⚠️ 사람이 있는 샷이 모자라면 나머지는 예전처럼 분위기로 채운다 —
 *    빈손으로 돌려주지 않는다.
 */
export const MOOD_RANK = { twist: 0, tension: 1, mystery: 2, somber: 3, record: 4, calm: 5 };

export function pickThumbnailMoments(scenes, { count = 3, minGap = 20 } = {}) {
  // 샷 단위로 편다. 샷에 길이가 없으면 장면을 샷 수로 나눠 쓴다.
  const list = [];
  let cursor = 0;
  for (const scene of scenes || []) {
    const shots = Array.isArray(scene.shots) && scene.shots.length ? scene.shots : null;
    const sceneDur = Number(scene.duration) || 0;
    if (!shots) {
      list.push({
        at: cursor + sceneDur / 2,
        mood: scene.mood || 'mystery',
        section: scene.section || '',
        person: '',
        rank: MOOD_RANK[scene.mood] ?? 9,
      });
      cursor += sceneDur;
      continue;
    }
    const fallbackEach = shots.length ? sceneDur / shots.length : sceneDur;
    for (const shot of shots) {
      const dur = Number(shot.duration) || fallbackEach;
      list.push({
        // 샷 한가운데. 경계는 전환 중이라 흐릿할 수 있다.
        at: cursor + dur / 2,
        mood: scene.mood || 'mystery',
        section: scene.section || '',
        person: String(shot.person || '').trim(),
        // ⚠️⚠️ 2026-12-01. **글자 카드는 썸네일로 안 쓴다.** 27화 세 번째
        //    썸네일이 검은 글자 카드로 나왔다 — 썸네일은 그 위에 큰 글자를
        //    얹는 자리라 글자 위에 글자가 겹친다. 선수 얼굴도 없다.
        //    카드 샷에도 `person` 이 붙어 있어서(S15-2 가 김도영이었다)
        //    "사람 있는 샷" 으로 세어지고 있었다. 가려내는 자리는
        //    `card_text` 가 차 있고 `image_prompt` 가 빈 것이다.
        card: Boolean(String(shot.card_text || '').trim()),
        // ⚠️ 2026-11-30. 샷 id 를 같이 돌려준다. 이게 있어야 `assets/S01-2.png`
        //    를 찾아 **자막 없는 원본 그림**에서 썸네일을 뽑는다.
        shotId: String(shot.shot_id || '').trim(),
        rank: MOOD_RANK[scene.mood] ?? 9,
      });
      cursor += dur;
    }
  }

  const total = cursor;
  // 맨 앞과 맨 끝은 피한다. 보통 어둡거나 비어 있다.
  //
  // ⚠️⚠️ 2026-11-30. 그런데 그 까닭("어둡거나 비어 있다")은 **사람이 없는
  //    샷** 이야기다. 26화에서 주인공 셋이 나란히 선 가장 센 샷이 10초
  //    지점이라 이 줄에 걸려 통째로 버려졌고, 대신 마스크로 얼굴이 가린
  //    포수 샷이 뽑혔다. 사람이 든 샷은 앞뒤를 훨씬 느슨하게 본다.
  const 그림만 = list.filter((x) => !x.card);
  const 쓸것 = 그림만.length ? 그림만 : list;
  const usable = 쓸것.filter((x) =>
    x.person
      ? x.at > total * 0.02 && x.at < total * 0.97
      : x.at > total * 0.08 && x.at < total * 0.92
  );
  const pool = usable.length ? usable : 쓸것;

  // ⭐ 사람이 있는 샷이 먼저다. 그다음이 분위기, 그다음이 시각.
  const order = (a, b) =>
    (a.person ? 0 : 1) - (b.person ? 0 : 1) || a.rank - b.rank || a.at - b.at;

  const picked = [];
  const take = (cand) => {
    if (picked.length >= count) return;
    if (picked.includes(cand)) return;
    if (picked.some((p) => Math.abs(p.at - cand.at) < minGap)) return;
    picked.push(cand);
  };

  // 1) 사람이 있는 샷으로 채운다. 같은 사람만 셋 나오지 않게 번갈아 본다.
  const withPerson = pool.filter((x) => x.person).sort(order);
  const seen = new Set();
  for (const cand of withPerson) {
    if (seen.has(cand.person)) continue;
    take(cand);
    seen.add(cand.person);
  }
  for (const cand of withPerson) take(cand);

  // 2) 모자라면 분위기로 채운다.
  for (const cand of [...pool].sort((a, b) => a.rank - b.rank || a.at - b.at)) take(cand);

  // 3) 떨어뜨릴 수 없을 만큼 짧은 편이면 간격을 포기하고 채운다.
  for (const cand of pool) {
    if (picked.length >= count) break;
    if (!picked.includes(cand)) picked.push(cand);
  }

  return picked.slice(0, count).sort((a, b) => a.at - b.at).map((x) => ({
    at: Math.round(x.at * 100) / 100,
    mood: x.mood,
    section: x.section,
    person: x.person || '',
    shotId: x.shotId || '',
  }));
}
