// ffmpeg 명령 조립.
//
// 이 파일은 명령을 "만들기만" 한다. 실행은 render.mjs가 한다.
// 나눈 이유: 인자 배열을 돌려주는 순수 함수라 ffmpeg를 돌리지 않고 테스트할 수 있다.
// ffmpeg 필터 문법은 오타 하나로 조용히 다른 그림이 나오므로 검증이 중요하다.
//
// ─────────────────────────────────────────────────────────────
// 왜 샷을 하나씩 렌더하고 나중에 이어 붙이는가
// ─────────────────────────────────────────────────────────────
//
// 샷 40~50개를 filter_complex 하나에 넣으면 명령이 수천 자가 되고, 하나가
// 틀리면 전체가 죽는다. 어디가 틀렸는지도 알기 어렵다.
//
// 샷마다 따로 렌더하면:
//  - 어느 샷이 실패했는지 바로 안다
//  - 그 샷만 다시 만들면 된다 (AI 영상이 비싸므로 중요하다)
//  - 중간에 끊겨도 이어서 할 수 있다
//
// 느린 대신 고치기 쉽다. 이 단계에서는 그게 맞는 교환이다.

/**
 * 앞확대 배수.
 *
 * zoompan은 자를 위치(x·y)를 **정수로만** 계산한다. 그래서 느리게 움직이면
 * 여러 프레임이 같은 위치로 반올림되어 화면이 툭툭 멈춘다. 미리 크게 키워
 * 두면 같은 움직임이 더 큰 정수 단위가 되어 멈춤이 사라진다.
 *
 * 2배로는 모자랐다. 실측: 10초 pan에서 2배는 프레임의 16.7%가 멈췄고,
 * 4배에서 0%가 됐다. 대신 렌더가 3배 느려진다(10초 클립당 8초 → 25초).
 * 돈이 드는 게 아니라 시간만 드는 쪽이므로 4배를 쓴다.
 */
export const PRESCALE = 4;

/** 움직임의 총량. 길이에 상관없이 클립 전체에 걸쳐 이만큼 움직인다. */
export const ZOOM_RANGE = 0.3;
export const PAN_ZOOM = 1.15;

/**
 * `hold` 카메라가 클립 동안 들어가는 양.
 *
 * 0.04 는 5초에 4%다. 사람이 "움직인다"고 느끼지 못하는 정도이면서
 * 화면이 멈춘 것처럼 보이지도 않는 선이다. 더 키우면 얼굴이 뜨기
 * 시작하고, 더 줄이면 정지 사진으로 보인다.
 */
export const HOLD_ZOOM_RANGE = 0.04;

/**
 * 이미지에 걸 카메라 움직임 (기획서 8번).
 *
 * **움직임은 반드시 클립 길이로 나눈다(on/frames).** 예전에는 프레임당
 * 고정량(0.0012)을 더했는데, 그러면 한계(1.3배)에 먼저 닿는 클립은 남은
 * 시간 동안 **완전히 정지**한다. 10초 클립에서 마지막 1.6초가 멈춰 있었다.
 * 실제 영상을 보고서야 발견했다 — 민무늬 시험 그림으로는 안 보인다.
 */
export function cameraFilter(camera, { width, height, fps, duration }) {
  const frames = Math.max(1, Math.round(duration * fps));
  const bigW = width * PRESCALE;
  const bigH = height * PRESCALE;
  const pre = `scale=${bigW}:${bigH}:force_original_aspect_ratio=increase,crop=${bigW}:${bigH}`;
  const out = `:s=${width}x${height}:fps=${fps}`;

  // 화면 중앙을 기준으로 확대/축소할 때 쓰는 좌표.
  const centerX = `x='iw/2-(iw/zoom/2)'`;
  const centerY = `y='ih/2-(ih/zoom/2)'`;

  // 흔들림·시차의 진폭은 앞확대 배수에 맞춰 키운다. 안 그러면 배수를
  // 올릴 때마다 움직임이 그만큼 작아 보인다.
  const amp = (px) => Math.round(px * (PRESCALE / 2));

  switch (camera) {
    case 'hold':
      // 눈에 거의 안 보이는 느린 밀기. 5초에 4% 들어간다.
      //
      // 사람 얼굴이 든 샷에 쓴다. 가로 이동이나 20% 확대를 걸면 얼굴이
      // 배경과 같이 미끄러져 오려 붙인 것처럼 보인다(3화에서 그랬다).
      // 중앙 기준이라 얼굴이 화면 밖으로 밀려나지도 않는다.
      return (
        `${pre},zoompan=z='1+${HOLD_ZOOM_RANGE}*on/${frames}':d=${frames}:` +
        `${centerX}:${centerY}${out}`
      );

    case 'zoom out':
      // 1.3배에서 시작해 클립이 끝날 때 1.0이 된다.
      return (
        `${pre},zoompan=z='${1 + ZOOM_RANGE}-${ZOOM_RANGE}*on/${frames}':d=${frames}:` +
        `${centerX}:${centerY}${out}`
      );

    case 'pan left':
      // 고정 배율로 오른쪽에서 왼쪽으로 민다.
      return (
        `${pre},zoompan=z=${PAN_ZOOM}:d=${frames}:` +
        `x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)'${out}`
      );

    case 'pan right':
      return (
        `${pre},zoompan=z=${PAN_ZOOM}:d=${frames}:` +
        `x='(iw-iw/zoom)*(on/${frames})':y='ih/2-(ih/zoom/2)'${out}`
      );

    case 'slow camera shake':
      // 아주 느린 흔들림. 재연 느낌을 주는 장치다 (기획서 10번).
      // 진폭을 크게 하면 싸구려로 보인다.
      //
      // 배율을 고정하면 **사인파가 꼭대기에 닿을 때마다 화면이 멈춘다** —
      // 그 근처에서는 프레임당 움직임이 1픽셀을 못 넘기기 때문이다. 실측
      // 40%가 멈췄다. 밑에 아주 약한 확대를 깔아 항상 움직이게 한다.
      // 보기에도 그쪽이 낫다 — 드리프트 없는 흔들림은 정지 사진이 떠는
      // 것처럼 보인다.
      return (
        `${pre},zoompan=z='1.08+0.08*on/${frames}':d=${frames}:` +
        `x='iw/2-(iw/zoom/2)+sin(on/18)*${amp(12)}':` +
        `y='ih/2-(ih/zoom/2)+cos(on/23)*${amp(9)}'${out}`
      );

    case 'parallax':
      // 진짜 시차는 레이어가 나뉘어야 가능하다. 한 장짜리 이미지로는
      // 흉내만 낸다 — 느린 가로 이동에 아주 약한 확대를 겹친다.
      return (
        `${pre},zoompan=z='1.05+0.20*on/${frames}':d=${frames}:` +
        `x='(iw-iw/zoom)*(0.35+0.3*on/${frames})':y='ih/2-(ih/zoom/2)'${out}`
      );

    case 'zoom in':
    default:
      return (
        `${pre},zoompan=z='1+${ZOOM_RANGE}*on/${frames}':d=${frames}:` +
        `${centerX}:${centerY}${out}`
      );
  }
}

/**
 * 샷 하나를 영상 조각으로 만드는 ffmpeg 인자.
 *
 * 이미지면 카메라 움직임을 걸고, 영상이면 길이에 맞춰 자르고 크기를 맞춘다.
 */
export function clipArgs(clip, { width, height, fps, inputPath, outputPath }) {
  const duration = Number(clip.duration) || 1;
  const common = [
    '-an', // 소리는 나중에 한 번에 붙인다
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-r', String(fps),
    '-t', duration.toFixed(3),
  ];

  if (clip.source?.type === 'video') {
    return [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', inputPath,
      '-vf',
      // 영상은 비율이 다를 수 있다. 꽉 채우고 넘치는 부분을 자른다.
      `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=${fps}`,
      ...common,
      outputPath,
    ];
  }

  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-loop', '1',
    '-i', inputPath,
    '-vf', cameraFilter(clip.camera, { width, height, fps, duration }),
    ...common,
    outputPath,
  ];
}

/**
 * 조각들을 이어 붙이는 인자.
 *
 * concat 분리기(demuxer)를 쓴다. 조각이 전부 같은 코덱·해상도·fps라서
 * 다시 인코딩하지 않아도 된다 — 그래서 빠르다.
 */
export function concatArgs({ listPath, outputPath }) {
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', listPath,
    '-c', 'copy',
    outputPath,
  ];
}

/** concat 목록 파일 내용. 경로의 작은따옴표를 이스케이프한다. */
export function concatList(paths) {
  return (paths || []).map((p) => `file '${String(p).replace(/'/g, "'\\''")}'`).join('\n') + '\n';
}

/**
 * 자막을 굽고 소리를 붙여 완성본을 만든다.
 *
 * 자막은 여기서 한 번에 굽는다. 샷마다 구우면 자막이 샷 경계에서 끊긴다.
 */
export function finishArgs({ videoPath, subtitlePath, audioPath, outputPath, fps }) {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', videoPath];

  if (audioPath) args.push('-i', audioPath);

  // ass 필터는 경로의 콜론과 작은따옴표에 민감하다. 작업 폴더를 기준으로
  // 파일 이름만 넘기는 게 가장 안전하다 (render.mjs가 cwd를 맞춰준다).
  if (subtitlePath) {
    args.push('-vf', `ass=${escapeFilterPath(subtitlePath)}`);
  }

  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p');
  if (fps) args.push('-r', String(fps));

  if (audioPath) {
    // 나레이션 크기를 방송 기준으로 맞춘다. 영상마다 소리가 들쭉날쭉하면
    // 시청자가 볼륨을 계속 만져야 한다.
    args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-shortest');
  } else {
    args.push('-an');
  }

  args.push(outputPath);
  return args;
}

/**
 * 본편에서 한 구간을 잘라 쇼츠(9:16)로 만드는 인자.
 *
 * 가로 영상을 세로로 바꾸는 방법은 두 가지다.
 *  1) 가운데를 잘라낸다 → 화면이 꽉 차지만 양옆이 날아간다
 *  2) 위아래에 흐린 배경을 깐다 → 다 보이지만 가운데가 작아진다
 *
 * 1번을 쓴다. 우리 화면은 인물 얼굴을 크게 잡지 않고 공간을 보여주는
 * 구성이라(빈 복도, 멈춘 시계) 가운데를 잘라도 뜻이 상하지 않는다.
 * 그리고 쇼츠는 작은 화면에서 보므로 꽉 찬 쪽이 낫다.
 *
 * ─────────────────────────────────────────────────────────────
 * 반드시 **자막이 구워지지 않은** 영상을 넘겨야 한다
 * ─────────────────────────────────────────────────────────────
 *
 * 처음에 완성본(final.mp4)에서 잘랐더니 자막이 두 겹으로 나왔다. 가로
 * 자막이 세로로 확대·크롭되어 깨진 채로 깔리고, 그 위에 쇼츠 자막이
 * 또 얹혔다. 렌더는 성공했고 오류도 없었다 — 영상을 눈으로 보기 전까지
 * 몰랐다.
 *
 * 그래서 쇼츠는 자막 없는 중간 영상(silent.mp4)에서 자르고, 쇼츠용 자막을
 * 여기서 새로 굽는다. 소리는 나레이션 파일에서 같은 시각을 잘라 붙인다.
 */
/** 마무리 띠를 띄울 시간(초)과 생김새. */
export const OUTRO_SECONDS = 3;
export const OUTRO_BAR_HEIGHT = 300;

/**
 * 쇼츠 마지막 몇 초에 띄울 마무리 띠.
 *
 * 왜 필요한가 — 쇼츠는 본편을 잘라 만들기 때문에 **끝이 뚝 끊긴다.**
 * 조회수 2,500 에 구독이 +1 이었던 이유가 이것이다(2026-10-31 성적).
 * 보고 나서 무엇을 하라는 말이 한 줄도 없었다.
 *
 * 왜 영상을 덧붙이지 않고 **덮어씌우나** —
 * 뒤에 카드를 이어 붙이려면 무음 구간을 만들고 두 영상을 합쳐야 한다.
 * 붙이는 자리에서 소리가 끊기거나 길이가 틀어지기 쉽다. 마지막 3초
 * 위에 띠를 덮으면 그 위험이 통째로 없다. 길이도 그대로다.
 *
 * 글자는 textfile 로 넘기고 expansion=none 을 쓴다. 한글을 명령줄에
 * 직접 넣으면 따옴표와 콜론에서 깨지고, % 는 서식 문자로 먹힌다.
 */
export function outroFilters({ textPath, fontFile, duration, seconds = OUTRO_SECONDS, width = 1080, height = 1920 }) {
  const from = Math.max(0, Number(duration) - seconds).toFixed(3);
  const on = `between(t,${from},${Number(duration).toFixed(3)})`;
  const barY = height - OUTRO_BAR_HEIGHT - 120;
  return [
    // 글자가 읽히도록 뒤를 깐다. 영상 위에 바로 흰 글씨를 얹으면
    // 밝은 장면에서 사라진다.
    `drawbox=x=0:y=${barY}:w=${width}:h=${OUTRO_BAR_HEIGHT}:color=black@0.72:t=fill:enable='${on}'`,
    `drawtext=expansion=none:fontfile='${escapeFilterPath(fontFile)}':` +
      `textfile='${escapeFilterPath(textPath)}':fontcolor=white:fontsize=58:` +
      `line_spacing=18:x=(w-text_w)/2:y=${barY + 56}:enable='${on}'`,
  ];
}

/**
 * ⚠️⚠️ **첫 1초에 큰 글씨를 띄운다** (2026-11-30 운영자 지시).
 *
 *   "쇼츠 첫 1초: 첫 화면에 결론 숫자나 질문을 큰 자막으로 넣고,
 *    0초부터 바로 말하기. 바로 넘기는 비율을 61%에서 40%대로 낮추는 게 목표야."
 *
 * 말은 이미 0초부터 나온다 — 쇼츠는 문장 머리에서 자르기 때문이다
 * (2026-11-30 실측: 1편의 첫 무음이 3.14초, 2편이 0.63초 지점).
 * 모자란 것은 **눈에 들어오는 것**이었다. 나레이션 자막은 아래쪽에
 * 작게 깔려서, 소리를 끄고 넘기는 사람에게는 아무것도 안 보인다.
 *
 * 그래서 마무리 띠(outroFilters)와 **같은 방식**으로 첫머리에 띠를
 * 하나 더 덮는다. 영상을 이어 붙이지 않으니 길이도 소리도 안 건드린다.
 *
 * 왜 위쪽인가 — 나레이션 자막이 아래에 깔린다. 같은 자리에 두면
 * 첫 줄과 겹쳐 둘 다 못 읽는다.
 * 왜 글씨가 마무리보다 큰가 — 이 글자 하나가 엄지를 멈추는 일을 한다.
 */
// ⚠⚠ **2026-12-09: 검은 띄를 없았다**(운영자 **"0초부터 선수 얼굴에 큰
// 숫자나 인용 자막을 넣고, 인트로는 없애기"**).
//
// 코드에 따로 붙는 인트로는 원래 없었다 — 영상은 바로 첫 샷으로 시작한다.
// 인트로처럼 보이던 것은 **이 검은 띄**였다. 화면 위 300px 를 78% 불투명으로
// 덮어서, 첫 두 초가 그림이 아니라 **검은 판 위의 글자**로 보였다.
// 선수 얼굴이 거기 가려지면 그게 곧 인트로다.
//
// 지금은 썸네일과 **같은 방식**이다(규칙 29-5) — 띄 없이 그림 위에
// 바로, 두꺼운 검은 외곡선만으로 읽힌다. 그래서 0초에 보이는 것이
// **얼굴 + 숫자**가 된다.
//
// ⚠️ 글자는 **노란색**이다. 썸네일에서 운영자가 아랫줄(결론)에 노란을
//    준 것과 같은 자리다 — 숫자가 결론이므로 노란이 먼저 눈에 든다.
// ⚠️ 위쪽에 둔다. 나레이션 자막이 아래에 깔리므로 같은 자리에 두면
//    둘 다 못 읽는다(전에 띄를 위에 둔 까닭과 같다).
// ⚠️ 1.4초 → **3초**. 쇼츠가 15~25초로 짧아졌으므로 비율로는 더 커졌고,
//    소리를 끄고 넘기는 사람이 읽을 시간이 필요하다.
export const HOOK_SECONDS = 3;

/** 띄는 안 깔지만, 예전 값을 읽던 곳이 있으므로 이름은 남긴다. 둘 다 0 이다. */
export const HOOK_BAR_HEIGHT = 0;
export const HOOK_BAR_TOP = 0;

export function hookFilters({
  textPath,
  fontFile,
  seconds = HOOK_SECONDS,
  width = 1080,
  height = 1920,
}) {
  const on = `lt(t,${Number(seconds).toFixed(3)})`;
  // 글자 크기는 화면 폭에서 재어 넣는다. 1080 → 130px (전 92px).
  const size = Math.round(width * 0.12);
  // 위쪽 17% 지점. 얼굴이 보통 화면 위 삼분의 일에 온다.
  const y = Math.round(height * 0.17);
  return [
    `drawtext=expansion=none:fontfile='${escapeFilterPath(fontFile)}':` +
      `textfile='${escapeFilterPath(textPath)}':fontcolor=#ffd54a:fontsize=${size}:` +
      `borderw=12:bordercolor=black@0.95:` +
      `line_spacing=18:x=(w-text_w)/2:y=${y}:enable='${on}'`,
  ];
}

export function shortsArgs({
  videoPath,
  audioPath = null,
  start,
  duration,
  subtitlePath,
  outputPath,
  width = 1080,
  height = 1920,
  fps = 30,
  // 마무리 띠. 둘 다 있어야 붙인다.
  outroTextPath = null,
  outroFontFile = null,
  // 첫머리 띠. 둘 다 있어야 붙인다.
  hookTextPath = null,
  hookFontFile = null,
}) {
  const filters = [
    // 세로 화면을 채우도록 키운 뒤 가운데를 자른다.
    `scale=${width}:${height}:force_original_aspect_ratio=increase`,
    `crop=${width}:${height}`,
  ];
  if (subtitlePath) filters.push(`ass=${escapeFilterPath(subtitlePath)}`);
  // 첫머리 띠도 자막 **뒤에** 얹는다. 앞에 두면 자막이 띠 위에 찍힌다.
  if (hookTextPath && hookFontFile) {
    filters.push(...hookFilters({ textPath: hookTextPath, fontFile: hookFontFile, width, height }));
  }
  // 자막 **뒤에** 얹는다. 앞에 두면 자막이 띠 위에 겹쳐 찍힌다.
  if (outroTextPath && outroFontFile) {
    filters.push(...outroFilters({
      textPath: outroTextPath,
      fontFile: outroFontFile,
      duration,
      width,
      height,
    }));
  }

  const ss = Number(start).toFixed(3);
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    // -ss 를 -i 앞에 둔다. 다시 인코딩할 때 ffmpeg는 키프레임부터 디코딩한 뒤
    // 앞부분을 버리므로, 앞에 두어도 시각이 어긋나지 않으면서 빠르다.
    '-ss', ss,
    '-i', videoPath,
  ];

  // 소리는 영상과 같은 시각에서 잘라야 입이 맞는다. 입력마다 -ss 를 따로 준다.
  if (audioPath) args.push('-ss', ss, '-i', audioPath);

  args.push(
    '-t', Number(duration).toFixed(3),
    '-vf', filters.join(','),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-r', String(fps)
  );

  if (audioPath) {
    args.push('-map', '0:v:0', '-map', '1:a:0');
    // 본편과 같은 기준으로 맞춘다. 쇼츠만 소리가 작으면 바로 넘긴다.
    args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-shortest');
  } else {
    args.push('-an');
  }

  args.push(outputPath);
  return args;
}

/**
 * 필터 안에 쓰는 경로를 이스케이프한다.
 *
 * ffmpeg 필터 문법에서 `:`는 인자 구분자, `'`는 따옴표, `\`는 이스케이프다.
 * 파일 이름에 이게 들어가면 필터가 깨진다. 한국어 파일명에는 드물지만,
 * 윈도우 경로(C:\...)에서는 반드시 걸린다.
 */
export function escapeFilterPath(p) {
  return (
    String(p)
      // 역슬래시가 먼저다. 나중에 하면 아래에서 넣은 탈출 문자까지 다시 탈출시킨다.
      .replace(/\\/g, '\\\\')
      .replace(/:/g, '\\:')
      .replace(/'/g, "\\'")
      // 쉼표는 ffmpeg 가 **필터를 가르는 기호**로 읽는다. 2화에서 제목이
      // "방출 86명, 성적순이 아니다" 였는데, 파일 이름에 쉼표가 그대로
      // 남아 ass=방출86명,성적순이아니다-쇼츠-1.ass 가 됐고 ffmpeg 가
      // 쉼표 뒤를 필터 이름으로 읽었다 —
      //   No such filter: '성적순이아니다-쇼츠-1.ass'
      // 쇼츠 다섯 편이 전부 여기서 죽었다. 본편은 subtitle.ass 라는
      // 고정 이름이라 멀쩡했고, 그래서 초록불인 채로 쇼츠만 빠졌다.
      .replace(/,/g, '\\,')
      // 세미콜론은 필터 묶음을 가르고, 대괄호는 입출력 이름을 싼다.
      .replace(/;/g, '\\;')
      .replace(/\[/g, '\\[')
      .replace(/\]/g, '\\]')
  );
}
