// 유튜브 썸네일을 만든다
//
//   node playlist/scripts/thumbnail.mjs --vol 002
//
// 왜 필요한가
//   유튜브가 자동으로 뽑는 썸네일은 영상의 한 프레임일 뿐이라 검색 결과에서
//   아무 말도 못 한다. 제목이 좋아도 썸네일에서 걸러진다.
//
// ⚠️ 1집의 얼굴을 그대로 쓴다 (2026-11-12 효성님)
//   "처음에 만들었던 이퀄라이저랑 그 느낌 그대로 하라고, 바꾸지 말어
//    그건 시그니처야" / "001의 느낌이 계속 이어져야지 바꾸지 말어"
//
//   그래서 썸네일은 영상 한 장면과 같은 얼굴로 만든다 — 같은 자막 띠,
//   같은 이퀄라이저(같은 자리·같은 크기·같은 색), 같은 로고. 자리와 크기는
//   look.mjs 에서 가져오므로 영상과 어긋날 수 없다. 곡 제목만 뺀다.
//   썸네일에 한 곡의 이름이 박혀 있으면 그 곡의 영상처럼 보이기 때문이다.
//
// ⚠️ 계절은 그림이 말한다
//   "우리는 계절감을 창문과 로비의 그림으로 표현한다."
//   "최초 우리가 계획한 글씨 이외에는 다른 거 넣지 마라."
//   계절도 장르도 길이도 글자로 쓰지 않는다. 창밖 풍경이 계절을 말하고,
//   로비가 분위기를 말한다. 처음엔 "가을의 끝"을 크게 넣었다가,
//   "late autumn" 으로 바꿨다가, 둘 다 뺐다.
//
// 크기
//   1920x1080 으로 그린 뒤 1280x720 으로 줄인다. 영상과 같은 좌표를 쓰려면
//   같은 크기에서 그려야 한다. 검색 결과에서는 다시 가로 210px 쯤으로
//   줄어들지만, 이퀄라이저 막대와 로고의 윤곽은 그 크기에서도 남는다.

import { existsSync, readdirSync, mkdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { LOOK, scrimFor, scrimBoxes, eqFilter } from './look.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(ROOT, 'art');
const BRAND = join(ROOT, 'brand');
const BGM = join(ROOT, 'bgm');
const OUT = join(ROOT, 'out');
const WORK = join(OUT, 'work');

const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const VOL = val('--vol', '').replace(/[^\w-]/g, '');
/* 이퀄라이저 막대는 그 순간의 소리 모양이다. 곡이 조용한 대목에 걸리면
 * 막대가 납작해져서 썸네일이 빈약해 보인다. 기본값은 곡이 충분히 울리는
 * 자리로 잡아 두고, 모양이 마음에 안 들면 --at 으로 옮긴다. */
const AT = val('--at', '40');

/* --bare : 자막 띠도 이퀄라이저도 없이, 그림과 작은 로고만.
 *
 * 왜 만드나 (2026-11-21)
 *   썸네일 클릭률이 0.8% 다. 보통 2~10% 인데 한참 아래다. 원인이
 *   그림인지 우리가 얹은 층인지 알 수가 없어서, 유튜브의 '테스트 및
 *   비교' 에 붙일 두 번째 썸네일을 만든다.
 *
 *   검색 결과에서 썸네일은 가로 210px 로 줄어든다. 그 크기에서
 *   이퀄라이저는 가느다란 선 하나고, 자막 띠는 아래 절반을 회색으로
 *   덮는다. 14집이 특히 그랬다 — 밝은 그림이라 막이 0.45 까지
 *   올라가서 바닥이 회색판이 됐다.
 *
 * ⚠️ 영상에는 손대지 않는다. 영상의 네 층(이퀄라이저·제목·아티스트·
 *    로고)은 시그니처 그대로다. 이것은 썸네일 한 장을 더 만드는 것뿐이고,
 *    어느 쪽이 나은지는 추측이 아니라 유튜브가 숫자로 고른다. */
const BARE = argv.includes('--bare');

/* --logo : 그림 가운데에 로고를 크게. A/B 테스트의 세 번째 판.
 *
 * 2026-11-21 효성님 제안. 솔직한 예상은 "지금은 효과가 작다" 이다 —
 * 로고는 "이게 뭔지" 가 아니라 "누가 만들었는지" 를 말하는데, 클릭은
 * 전자에서 나온다. 게다가 시청자의 99.5% 가 신규라 알아볼 사람이 없다.
 * 가운데 큰 로고는 210px 에서 우리를 구분해 주는 유일한 것(그림)도 덮는다.
 *
 * 그래도 만든다. 내 예상이 맞는지는 유튜브가 숫자로 답하면 된다 —
 * '테스트 및 비교' 는 세 개까지 붙일 수 있다. */
const LOGO = argv.includes('--logo');

const W = 1280, H = 720;        // 유튜브 썸네일 크기

function fail(m) { console.error(`\n❌ ${m}\n`); process.exit(1); }
function ff(a) { return execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); }

if (!VOL) fail('--vol 을 주세요 (예: --vol 002)');
mkdirSync(WORK, { recursive: true });

/* 그림 */
const pngs = existsSync(ART)
  ? readdirSync(ART).filter((f) => /\.(png|jpg|jpeg)$/i.test(f) && f.startsWith(`${VOL}-`)).sort()
  : [];
if (!pngs.length) fail(`${VOL}집 그림이 없습니다 — playlist/art/${VOL}-*.png`);
const art = join(ART, pngs[0]);

/* 이퀄라이저에 먹일 소리.
 * 이미 뽑아 둔 영상이 있으면 그 소리를 쓴다 — 영상에 실제로 보이는 모양이
 * 그대로 나온다. 없으면 그 집 첫 곡을 쓴다. */
const mp4 = join(OUT, `minimalbreeze-${VOL}.mp4`);
let sound = existsSync(mp4) ? mp4 : null;
if (!sound) {
  const dir = join(BGM, VOL);
  const list = join(dir, '목록.json');
  if (existsSync(list)) {
    const first = (JSON.parse(execFileSync('cat', [list], { encoding: 'utf8' })).tracks || [])[0];
    if (first && existsSync(join(dir, first.file))) sound = join(dir, first.file);
  }
}
/* 소리는 이퀄라이저를 그릴 때만 필요하다. --logo · --bare 는 그림과
 * 로고만 쓰므로 소리가 없어도 만들 수 있다 — 발행한 지 오래된 집은
 * mp3 도 mp4 도 지워졌을 수 있다(둘 다 git 에 넣지 않는다). */
const needSound = !argv.includes('--logo') && !argv.includes('--bare');
if (!sound && needSound) fail(`소리를 찾지 못했습니다 — ${mp4} 또는 playlist/bgm/${VOL}/ 가 필요합니다`);

/* 로고. 자막 띠를 씌우고 나면 그 자리는 늘 어두우므로 밝은 로고를 쓴다 —
 * 영상에서 쓰는 것과 같은 파일이다. */
/* 로고. 자막 띠를 씌우고 나면 그 자리는 늘 어두우므로 밝은 로고를 쓴다.
 * lockup-light.png 는 620x96 이라 썸네일에서 크게 쓰면 깨진다. SVG 를
 * 1920px 로 그려 둔 lockup-light-2x.png 가 있으면 그쪽을 쓴다.
 * (만드는 법은 README 참고 — 크로미움으로 SVG 를 그린다) */
const lockupBig = join(BRAND, 'lockup-light-2x.png');
const lockup = existsSync(lockupBig) ? lockupBig : join(BRAND, 'lockup-light.png');
if (!existsSync(lockup)) fail(`로고가 없습니다: ${lockup}`);

console.log(`그림  ${art.replace(ROOT, 'playlist')}`);
if (sound) console.log(`소리  ${sound.replace(ROOT, 'playlist')}  (${AT}초 지점)`);
const scrim = scrimFor(art);

const { w, h, y } = LOOK;
const out = join(OUT, `썸네일-${VOL}.png`);

if (LOGO) {
  /* 로고를 화면 폭의 72% 로 키워 한가운데.
   *
   * 2026-11-21 효성님: 테두리를 굵게 → 얇게 → "테두리 없는 게 예쁜 것
   * 같다. 로고의 글씨 볼드 처리만 해서 테두리는 빼고."
   *
   * 테두리 대신 글씨를 볼드로 한다(lockup-light-bold.svg). 영상에 쓰는
   * lockup-light.svg 는 건드리지 않는다 — 그쪽은 자막 띠 위에 올라가서
   * 가늘어도 읽힌다. 썸네일만 그림 위에 맨몸으로 놓인다.
   *
   * ⚠️ 로고는 1920px 로 그린 것을 쓴다. lockup-light.png 는 620x96 이라
   *    여기서 쓰면 2.2배 확대가 되어 글자가 계단처럼 깨진다. */
  const out3 = join(OUT, `썸네일-${VOL}-logo.png`);
  const bold = join(BRAND, 'lockup-light-bold.png');
  const boldDark = join(BRAND, 'lockup-dark-bold.png');
  const lw = Math.round(w * 0.72);

  /* 로고가 앉을 자리의 밝기를 재서 밝은 로고와 어두운 로고 중에 고른다.
   *
   * 2026-11-30. 시즌2 로 그림이 밝아지면서 흰 로고의 명암비가 1.6~2.8 까지
   * 떨어졌다(기준 4.5). 24집 1.54/1.53/1.67, 25집 2.82/2.70/1.62 였다.
   * 아래 자막 띠와 달리 여기는 막을 깔지 않아서 그림 밝기가 그대로
   * 로고 뒤에 온다 — 위쪽 "늘 어두우므로 밝은 로고" 전제가 --logo 에서는
   * 성립하지 않는다.
   *
   * 어두운 로고는 lockup-light-bold.png 를 브랜드 딥틸(#1f5c50)로
   * 물들여 만든다. 투명도는 그대로라 글자 모양은 같다. */
  const mark = (() => {
    const light = existsSync(bold) ? bold : lockup;
    if (!existsSync(boldDark)) return light;
    /* ⚠️ 평균도 상위·하위 10% 도 답이 아니다 (2026-12-08).
     * 28집 긴 버전 그림은 왼쪽이 어두운 피아노, 오른쪽이 밝은 눈밭이라
     * 평균 108 → 흰 로고 4.57 로 **통과**가 떴다. 그런데 글씨를 하나하나
     * 재 보니 33.4% 가 기준 4.5 아래였고, "lmalbreeze" 뒷부분이 눈 위에서
     * 실제로 사라져 있었다. 평균은 밝은 쪽과 어두운 쪽이 서로를 가린다.
     *
     * 그래서 **로고 글씨가 실제로 놓이는 픽셀만** 골라서 잰다.
     * 로고의 알파 채널을 뽑아 글씨 자리를 알아내고, 그 자리의 그림 밝기와
     * 로고 색의 명암비를 하나씩 계산한다. 추정이 아니라 실측이다. */
    const grayOf = (args) => {
      const r2 = spawnSync('ffmpeg', ['-v', 'error', ...args, '-frames:v', '1', '-f', 'rawvideo', '-'],
        { maxBuffer: 1 << 28 });
      return r2.status === 0 ? r2.stdout : null;
    };
    const sz2 = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height',
      '-of', 'csv=p=0:s=x', light], { encoding: 'utf8' }).trim().split('x').map(Number);
    const lh2 = Math.round(sz2[1] * (lw / sz2[0]));
    const bx2 = Math.round((w - lw) / 2);
    const by2 = Math.round((h - lh2) / 2);
    const bgPx = grayOf(['-i', art, '-vf', `scale=${w}:${h},crop=${lw}:${lh2}:${bx2}:${by2},format=gray`]);
    const alPx = grayOf(['-i', light, '-vf', `scale=${lw}:${lh2},format=rgba,alphaextract`]);
    const lum = (v) => { const s2 = v / 255; return s2 > 0.03928 ? (((s2 + 0.055) / 1.055) ** 2.4) : s2 / 12.92; };
    const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (!bgPx || !alPx || !bgPx.length) {
      console.log('   (로고 자리 밝기를 못 재서 밝은 로고를 씁니다)');
      return light;
    }
    const n = Math.min(bgPx.length, alPx.length);
    const ink = [];
    for (let i = 0; i < n; i += 1) if (alPx[i] > 160) ink.push(bgPx[i]);
    if (!ink.length) { console.log('   (로고 글씨 자리를 못 찾아서 밝은 로고를 씁니다)'); return light; }
    const miss = (v) => {
      const Li = lum(v);
      let bad = 0;
      for (const b of ink) if (cr(Li, lum(b)) < 4.5) bad += 1;
      return (100 * bad) / ink.length;
    };
    const mLight = miss(239);   // 밝은 로고 #f2efe9
    const mDark = miss(72);     // 어두운 로고 #1f5c50
    const dark = mDark < mLight;
    const worst = Math.min(mLight, mDark);
    console.log(`   로고 글씨 ${ink.length}px — 명암비 4.5 미달: 밝은 ${mLight.toFixed(1)}% · 어두운 ${mDark.toFixed(1)}%`
      + `  ⇒ ${dark ? '어두운' : '밝은'} 로고`);
    if (worst >= 5) {
      console.log(`   ⚠️ 글씨의 ${worst.toFixed(1)}% 가 기준 4.5 아래입니다.`
        + ' 이 그림은 로고 자리의 밝기 폭이 너무 넓습니다 —'
        + ' 가운데 로고 대신 기본 썸네일(자막 띠)을 쓰세요.');
    }
    return dark ? boldDark : light;
  })();

  ff(['-i', art, '-i', mark,
    '-filter_complex',
      `[0:v]scale=${w}:${h}[bg];`
      + `[1:v]scale=${lw}:-1,format=rgba[lgo];`
      + `[bg][lgo]overlay=(W-w)/2:(H-h)/2,scale=${W}:${H}[v]`,
    '-map', '[v]', '-frames:v', '1', out3]);
  const size3 = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height',
    '-of', 'csv=p=0:s=x', out3], { encoding: 'utf8' }).trim();
  console.log(`✅ ${out3.replace(ROOT, 'playlist')}  (${size3})  — 로고 가운데, 볼드, 테두리 없음`);
  process.exit(0);
}

if (BARE) {
  /* 그림 + 작은 로고. 로고는 오른쪽 아래 구석에 두고 크기를 반으로 줄인다.
   * 가운데를 비워 두면 그림이 온전히 보인다. */
  const out2 = join(OUT, `썸네일-${VOL}-bare.png`);
  ff(['-i', art, '-i', lockup,
    '-filter_complex',
      `[0:v]scale=${w}:${h}[bg];`
      + `[1:v]scale=${Math.round(LOOK.lockupW * 0.55)}:-1,format=rgba,`
      + 'colorchannelmixer=aa=0.85[lk];'
      + `[bg][lk]overlay=W-w-48:H-h-40,scale=${W}:${H}[v]`,
    '-map', '[v]', '-frames:v', '1', out2]);
  const size2 = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height',
    '-of', 'csv=p=0:s=x', out2], { encoding: 'utf8' }).trim();
  console.log(`✅ ${out2.replace(ROOT, 'playlist')}  (${size2})  — 띠도 이퀄라이저도 없는 판`);
  process.exit(0);
}

ff(['-i', art, '-ss', String(AT), '-i', sound, '-i', lockup,
  '-filter_complex',
    /* showfreqs 의 첫 프레임은 분석 창이 덜 찬 상태라 막대가 납작하다.
     * 1초쯤 흘려보낸 뒤의 프레임을 쓴다. */
    `[1:a]${eqFilter()},trim=start=1,setpts=PTS-STARTPTS[eq];`
    + `[0:v]scale=${w}:${h},${scrimBoxes(scrim).join(',')}[bg];`
    + `[bg][eq]overlay=(W-w)/2:${y.eq}[a];`
    + `[2:v]scale=${LOOK.lockupW}:-1[lk];`
    + `[a][lk]overlay=(W-w)/2:${y.lockup},scale=${W}:${H}[v]`,
  '-map', '[v]', '-frames:v', '1', out]);

const size = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height',
  '-of', 'csv=p=0:s=x', out], { encoding: 'utf8' }).trim();
console.log(`✅ ${out.replace(ROOT, 'playlist')}  (${size})`);
