// minimalbreeze 플레이리스트 영상 만들기
//
// 곡은 자르지 않는다. 음량만 맞추고 그대로 이어 붙인다.
// 영상은 짧은 루프를 한 번만 렌더하고 재인코딩 없이 이어 붙인다 —
// 그래서 1시간이든 3시간이든 만드는 시간이 거의 같다(실측: 3시간 60초).
//
//   node playlist/scripts/build.mjs
//   node playlist/scripts/build.mjs --dry          계획만 출력
//   node playlist/scripts/build.mjs --minutes 2    2분짜리로 빨리 확인
//   node playlist/scripts/build.mjs --tone         음원 없이 테스트 톤으로

import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/* 생김새는 look.mjs 한 곳에만 둔다. 썸네일도 같은 값을 쓴다 —
 * 두 파일에 따로 적어 두면 반드시 어긋난다(곡 간격이 그랬다). */
import { LOOK, scrimFor, scrimBoxes, eqFilter } from './look.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* 집(volume) 번호. --vol 002 를 주면
 *   bgm/002/ 에서 곡을 읽고, art/002-*.png 를 쓰고,
 *   out/minimalbreeze-002.mp4 로 뽑는다.
 * 1집은 폴더 없이 bgm/ 바로 아래였다. --vol 을 안 주면 그대로 동작한다.
 * 폴더를 먼저 정해야 해서 여기서만 argv 를 직접 읽는다. */
const VOL = (() => {
  const a = process.argv.slice(2); const i = a.indexOf('--vol');
  return i >= 0 && a[i + 1] ? a[i + 1].replace(/[^\w-]/g, '') : '';
})();

const ART = join(ROOT, 'art');
const BRAND = join(ROOT, 'brand');
const BGM = VOL ? join(ROOT, 'bgm', VOL) : join(ROOT, 'bgm');
const OUT = join(ROOT, 'out');
const WORK = join(OUT, 'work');

const FONT = {
  light: '/usr/share/fonts/opentype/inter/Inter-Light.otf',
  medium: '/usr/share/fonts/opentype/inter/Inter-Medium.otf',
};


const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f, d) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

const DRY = has('--dry');
/* --reuse-audio : work/audio.m4a 가 이미 완성돼 있으면 오디오를 다시 만들지
 * 않고 그대로 쓴다. 영상 단계에서 렌더가 죽었을 때(워커 재시작 등) 30분짜리
 * 오디오 인코딩을 처음부터 또 돌리지 않기 위한 것이다.
 * 곡 목록이 바뀌었으면 쓰면 안 된다 — 길이가 안 맞는다. */
const REUSE_AUDIO = has('--reuse-audio');
/* --rain 을 준 집에만 빗소리를 한 겹 얹는다.
 * LP 체인과 크래클은 건드리지 않는다 — 그 둘이 시그니처다. */
const RAIN = has('--rain');
/* --fire : 모닥불 한 겹. 17집(불멍)용. 자세한 것은 아래 섞는 자리 참고. */
const FIRE = has('--fire');
const TONE = has('--tone');
const LIMIT_MIN = Number(val('--minutes', '0')) || 0;

function fail(msg) { console.error(`\n❌ ${msg}\n`); process.exit(1); }
function ff(a) { return execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' }); }
function probe(file) {
  return Number(execFileSync('ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file],
    { encoding: 'utf8' }).trim());
}
/* 유튜브 챕터는 1시간을 넘으면 H:MM:SS 여야 읽는다. 64:33 처럼 분이
 * 60 을 넘는 표기는 챕터로 안 잡힌다. 2026-11-30 에 발견했고, 그 전에
 * 올린 1시간 넘는 영상은 전부 뒷부분 챕터가 죽어 있었다. */
const mmss = (s) => (s >= 3600
  ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
/* drawtext 는 콜론과 작은따옴표를 구분자로 쓴다. 곡 제목에 "Gijom' Armide" 처럼
 * 따옴표가 들어가면 필터 문자열이 거기서 끊겨 버린다(실제로 깨졌다).
 * 이스케이프를 겹겹이 쌓는 대신 텍스트를 파일로 빼고 textfile= 로 읽힌다.
 * 그러면 안에 무엇이 들어 있든 상관이 없다. */
let textSeq = 0;
function textFile(str) {
  const f = join(WORK, `t${textSeq++}.txt`);
  writeFileSync(f, String(str));
  return f;
}

/* ── 소재 읽기 ──────────────────────────────────────────── */
/* bgm/ 에 있는데 목록.json 에 없는 파일을 주워서 등록한다.
 *
 * 유튜브 오디오 보관함에서 받으면 파일 이름이 "Track Name.mp3" 이고 태그에
 * 제목·아티스트가 들어 있다. 그걸 읽어 넣으면 손으로 JSON 을 고칠 일이 없다.
 * 태그가 비어 있으면 파일 이름을 제목으로 쓴다.
 */
function tagOf(file) {
  try {
    const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries',
      'format_tags=title,artist,album,date', '-of', 'json', file], { encoding: 'utf8' });
    const t = (JSON.parse(out).format || {}).tags || {};
    // 태그 키는 대소문자가 섞여 온다
    const pick = (k) => Object.entries(t).find(([n]) => n.toLowerCase() === k)?.[1] || '';
    return { title: pick('title'), artist: pick('artist'), date: pick('date') };
  } catch { return { title: '', artist: '', date: '' }; }
}

function adoptNewFiles(list) {
  const known = new Set((list.tracks || []).map((t) => t.file));
  const found = readdirSync(BGM)
    .filter((f) => /\.(mp3|m4a|wav|flac|ogg|aac)$/i.test(f) && !known.has(f))
    .sort();
  if (!found.length) return 0;

  console.log(`\n📥 ${BGM.replace(ROOT, 'playlist')} 에서 새 파일 ${found.length}개를 주웠습니다`);
  found.forEach((f) => {
    const tag = tagOf(join(BGM, f));
    const title = tag.title || f.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const artist = tag.artist || '미상';
    list.tracks.push({
      file: f, title, artist,
      recorded: (tag.date || '').slice(0, 4),
      license: '',   // ← 출처를 적어 두세요. 나중에 분쟁이 나면 이게 증거가 됩니다
      credit: '',
      source: '',
    });
    console.log(`   + ${title} — ${artist}`);
  });
  console.log('   목록.json 에 적었습니다. license / source 칸은 직접 채워 주세요.');
  return found.length;
}

function loadTracks() {
  if (TONE) {
    // 음원 없이 파이프라인만 확인할 때. 길이가 제각각이어야 의미가 있다.
    return [
      { title: 'Test Tone A', artist: 'minimalbreeze', recorded: '—', _tone: 220, _sec: 40 },
      { title: 'Test Tone B', artist: 'minimalbreeze', recorded: '—', _tone: 294, _sec: 55 },
      { title: 'Test Tone C', artist: 'minimalbreeze', recorded: '—', _tone: 330, _sec: 35 },
    ];
  }
  const listFile = join(BGM, '목록.json');
  if (!existsSync(listFile)) fail(`${listFile} 가 없습니다.`);
  const list = JSON.parse(readFileSync(listFile, 'utf8'));
  list.tracks = list.tracks || [];
  if (adoptNewFiles(list)) writeFileSync(listFile, `${JSON.stringify(list, null, 2)}\n`);
  const tracks = list.tracks.filter((t) => t.file && existsSync(join(BGM, t.file)));
  if (!tracks.length) {
    fail('쓸 수 있는 음원이 없습니다.\n'
      + `   ${BGM} 에 파일을 넣고 목록.json 에 적어 주세요.\n`
      + '   음원 없이 파이프라인만 보려면: node playlist/scripts/build.mjs --tone');
  }
  return tracks;
}

function pickArt() {
  if (!existsSync(ART)) return null;
  let png = readdirSync(ART).filter((f) => /\.(png|jpg|jpeg)$/i.test(f)).sort();
  // 집마다 풍경이 다르다. art/002-*.png 가 있으면 그것만 쓴다.
  if (VOL) {
    const mine = png.filter((f) => f.startsWith(`${VOL}-`));
    if (!mine.length) fail(`${VOL}집 그림이 없습니다 — playlist/art/${VOL}-*.png 를 넣어 주세요`);
    png = mine;
  }
  return png.length ? join(ART, png[0]) : null;
}

/* ── 오디오 ─────────────────────────────────────────────────
 * 곡을 자르지 않는다. 음량만 맞춘다(길이 불변 — 실측 20.000초 → 20.000초).
 * 곡 사이에는 크래클만 넣어 LP 한 면처럼 잇는다.
 */
const GAP_SEC = 1.5;   // 곡 사이. 0 으로 두면 뚝 끊겨 LP 느낌이 깨진다

/* ── LP 색깔 ───────────────────────────────────────────────────
 * 크래클(잡음)은 LP 느낌이 아니다. 진짜 느낌은 소리의 결에서 온다.
 *
 * 앞서 "LP 효과를 덧씌우지 말라"고 적었던 것은 1923년 78rpm 전사본 얘기였다.
 * 그건 이미 잡음투성이라 더 얹으면 지저분해진다. 지금 쓰는 것은 현대 디지털
 * 녹음이라 정반대다 — 색깔이 없어 밋밋하다. 그래서 색깔을 입힌다.
 *
 * 화이트노이즈로 잰 실제 응답:
 *    80Hz +4.1dB · 1kHz +1.9dB · 8kHz -4.5dB · 12kHz -4.1dB
 * 저역이 차고 고역이 부드러워지는 전형적인 바이닐 곡선이다.
 */
const LP_CHAIN = [
  'bass=g=2.5:f=110:w=0.8',        // 따뜻한 저역
  'treble=g=-4.5:f=7000:w=0.7',    // 날카로운 고역을 깎는다
  'lowpass=f=16000',               // 바이닐에 없는 초고역을 자른다
  'acompressor=threshold=-18dB:ratio=2:attack=25:release=250:makeup=1.5',  // 여린 압축
  'vibrato=f=0.33:d=0.012',        // wow — 턴테이블의 미세한 피치 흔들림
  'extrastereo=m=0.82',            // 바이닐은 디지털보다 스테레오가 좁다
].join(',');

function buildAudio(tracks) {
  const finalPath = join(WORK, 'audio.m4a');
  if (REUSE_AUDIO) {
    const wavs = tracks.map((t, i) => join(WORK, `a${i}.wav`));
    const missing = [finalPath, ...wavs].filter((f) => !existsSync(f));
    if (missing.length) fail(`--reuse-audio 인데 없는 파일이 있습니다:\n   ${missing.join('\n   ')}`);
    tracks.forEach((t, i) => { t._sec = probe(wavs[i]); });

    /* ⚠️ work/ 는 집마다 돌려쓰는 폴더다. 앞 집의 audio.m4a 가 남아 있으면
     * 그걸 그대로 집어다 다른 집 영상에 붙일 수 있다. 길이를 맞춰 본다.
     * 곡 길이 합 + 곡 사이 빈틈이 실제 오디오 길이와 몇 초 안으로 맞아야 한다. */
    const want = tracks.reduce((a, t) => a + t._sec, 0) + GAP_SEC * (tracks.length - 1);
    const got = probe(finalPath);
    if (!Number.isFinite(got) || Math.abs(got - want) > 3) {
      fail(`--reuse-audio 인데 work/audio.m4a 가 이 집의 것이 아닙니다.\n`
        + `   기대 ${mmss(want)} · 실제 ${Number.isFinite(got) ? mmss(got) : '읽을 수 없음'}\n`
        + '   --reuse-audio 없이 다시 돌리세요.');
    }
    console.log('   ♻️  오디오를 다시 만들지 않고 work/audio.m4a 를 그대로 씁니다');
    return { file: finalPath, total: got };
  }

  const parts = [];
  tracks.forEach((t, i) => {
    const norm = join(WORK, `a${i}.wav`);
    if (t._tone) {
      ff(['-f', 'lavfi', '-i', `sine=f=${t._tone}:d=${t._sec}`, '-c:a', 'pcm_s16le', norm]);
    } else {
      // loudnorm 은 재생 레벨만 맞춘다. 연주도 길이도 그대로다.
      ff(['-i', join(BGM, t.file), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-ac', '2', '-c:a', 'pcm_s16le', norm]);
    }
    t._sec = probe(norm);
    parts.push(norm);
    if (i < tracks.length - 1) {
      const gap = join(WORK, `g${i}.wav`);
      ff(['-f', 'lavfi', '-i', `anullsrc=r=44100:cl=stereo:d=${GAP_SEC}`, '-c:a', 'pcm_s16le', gap]);
      parts.push(gap);
    }
  });

  const listFile = join(WORK, 'audio.txt');
  writeFileSync(listFile, parts.map((p) => `file '${p}'`).join('\n'));
  const joined = join(WORK, 'joined.wav');
  ff(['-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', joined]);

  // LP 색깔을 입히고, 크래클은 아주 얇게만 깐다.
  // 크래클을 세게 깔면 조용한 사무실에서 틀어놨을 때 그게 먼저 들린다.
  const total = probe(joined);
  const final = join(WORK, 'audio.m4a');

  /* 빗소리(--rain). 핑크 노이즈를 350~6500Hz 만 남기고, 0.1Hz 로 아주 느리게
   * 세기를 흔든다 — 비가 한 번씩 세졌다 약해지는 느낌.
   *
   * ⚠️ tremolo 의 f 최소값은 0.1 이다. 0.06 은 거부당한다.
   * ⚠️ volume 을 1.0 까지 올려야 들린다. anoisesrc 가 이미 작은 데다
   *    highpass·lowpass 로 또 깎여서, 처음 값(0.3)으로는 비만 따로 재면
   *    -42dB 로 음악(-18dB)보다 24dB 아래였다 — 아예 안 들렸다.
   *    지금 값은 음악보다 약 14dB 아래다(2026-11-18 효성님이 고른 세기). */
  const RAIN_SRC = 'anoisesrc=c=pink:a=0.25:r=44100';
  const RAIN_CHAIN = 'highpass=f=350,lowpass=f=6500,tremolo=f=0.1:d=0.12,volume=1.0,'
    + 'aformat=channel_layouts=stereo';

  /* 모닥불(--fire). 두 겹이다.
   *
   *   웅웅거림  브라운 노이즈를 220Hz 아래만 남기고 0.12Hz 로 아주 느리게
   *             흔든다. 불이 숨 쉬는 소리다.
   *   탁탁      화이트 노이즈를 600~5000Hz 로 자르고 **게이트** 를 세게
   *             건다. 임계값 위로 솟은 봉우리만 통과시켜서 드문드문
   *             터지는 소리가 된다.
   *
   * ⚠️ 리미터가 아니라 게이트다. 빗소리나 LP 지직 소리는 리미터로
   *    뭉개서 "쉬이이" 하는 결을 만들지만, 불은 반대로 **사이를 비워야**
   *    장작 소리가 된다. 리미터를 걸면 백색소음이 되어 버린다.
   *
   * ⚠️ 세기: 처음 만든 것은 음악보다 3dB 밖에 안 아래여서 불이 음악을
   *    덮었다. 세 가지를 들어 보고 '조금더'(음악보다 약 11dB 아래,
   *    volume 0.398)로 정했다 — 2026-11-21 효성님. 빗소리(14dB 아래)보다
   *    조금 크다. */
  const FIRE_RUMBLE = 'anoisesrc=c=brown:a=0.9:r=44100';
  const FIRE_POPS = 'anoisesrc=c=white:a=0.6:r=44100';
  const FIRE_LEVEL = 0.398;

  const ins = ['-i', joined,
    '-f', 'lavfi', '-t', String(total), '-i', 'anoisesrc=c=violet:a=0.0035:r=44100'];
  if (RAIN) ins.push('-f', 'lavfi', '-t', String(total), '-i', RAIN_SRC);
  if (FIRE) {
    ins.push('-f', 'lavfi', '-t', String(total), '-i', FIRE_RUMBLE);
    ins.push('-f', 'lavfi', '-t', String(total), '-i', FIRE_POPS);
  }

  /* 섞을 갈래를 모은다. 첫째가 음악, 둘째가 LP 지직 소리이고
   * 그 뒤에 이 집만의 한 겹이 붙는다. */
  const legs = ['warm', 'crk'];
  const weights = ['1', '0.35'];
  let extra = '';
  let idx = 2;                                   // 0=음악 1=지직
  if (RAIN) {
    extra += `[${idx}:a]${RAIN_CHAIN}[rain];`;
    legs.push('rain'); weights.push('1'); idx += 1;
  }
  if (FIRE) {
    extra += `[${idx}:a]lowpass=f=220,tremolo=f=0.12:d=0.35,`
      + 'aformat=channel_layouts=stereo[frum];'
      + `[${idx + 1}:a]highpass=f=600,lowpass=f=5000,`
      + 'agate=threshold=0.32:ratio=9000:attack=0.1:release=45,volume=3.0,'
      + 'aformat=channel_layouts=stereo[fpop];'
      + `[frum][fpop]amix=inputs=2:weights=1 1:normalize=0,volume=${FIRE_LEVEL}[fire];`;
    legs.push('fire'); weights.push('1'); idx += 2;
  }

  const fc = `[0:a]${LP_CHAIN}[warm];`
    // alimiter 의 limit 은 0.0625 미만을 안 받는다. 더 줄이는 일은 volume 이 한다.
    + '[1:a]highpass=f=2500,lowpass=f=9000,volume=0.4,alimiter=limit=0.0625,'
    + 'aformat=channel_layouts=stereo[crk];'
    + extra
    + legs.map((l) => `[${l}]`).join('')
    + `amix=inputs=${legs.length}:weights=${weights.join(' ')}:normalize=0,`
    // 색깔을 입히며 음량이 움직였으므로 마지막에 한 번 더 맞춘다
    + 'loudnorm=I=-16:TP=-1.5:LRA=11[a]';

  if (RAIN) console.log('   빗소리 한 겹 (이 집만 · 음악보다 약 14dB 아래)');
  if (FIRE) console.log('   모닥불 한 겹 (이 집만 · 음악보다 약 11dB 아래)');
  ff([...ins, '-filter_complex', fc, '-map', '[a]', '-c:a', 'aac', '-b:a', '192k', final]);
  return { file: final, total: probe(final) };
}

/* ── 배경 루프 ─────────────────────────────────────────────
 * 짧은 루프를 한 번만 렌더하고 통 렌더에서 무한 반복시킨다.
 * 움직이는 요소의 주기를 서로소(7·11·13초)로 두어 겹친 패턴이
 * 1001초(16.7분)마다 반복한다 — 그 정도면 눈에 안 걸린다.
 */
function baseLoop(art, seconds) {
  const loop = join(WORK, 'loop_base.mp4');
  const { w, h, fps } = LOOK;
  const p = LOOK.period;

  const src = art
    ? ['-loop', '1', '-t', String(seconds), '-i', art]
    : ['-f', 'lavfi', '-t', String(seconds), '-i', `gradients=s=${w}x${h}:c0=0x1b2430:c1=0x4a3b2e:n=2`];

  const vf = [
    `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`,
    // 빛이 아주 느리게 흔들린다. 그림을 흐리지 않게 폭을 1.2% 로 묶는다.
    `eq=eval=frame:brightness='0.012*sin(2*PI*t/${p.drift})'`,
    `drawbox=x='${Math.round(w * 0.30)}+140*cos(2*PI*t/${p.lp})':y='${Math.round(h * 0.42)}+70*sin(2*PI*t/${p.lp})':w=5:h=5:color=${LOOK.ink}@0.16:t=fill`,
    `drawbox=x='${Math.round(w * 0.68)}+200*cos(2*PI*t/${p.dust})':y='${Math.round(h * 0.34)}+90*sin(2*PI*t/${p.dust})':w=4:h=4:color=${LOOK.accent}@0.18:t=fill`,
    'format=yuv420p',
  ].join(',');

  ff([...src, '-vf', vf, '-r', String(fps),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    // 루프 전체에 키프레임 하나. 이어붙이려면 맨 앞에만 있으면 된다.
    '-g', String(Math.round(seconds * fps)), '-keyint_min', String(Math.round(seconds * fps)),
    '-sc_threshold', '0', '-an', loop]);
  return loop;
}



/* ── 한 번에 통으로 렌더한다 ──────────────────────────────────
 *
 * 왜 구간을 나누지 않는가
 *   이퀄라이저는 소리를 봐야 그릴 수 있다. 구간을 따로 만들어 이어 붙이면
 *   그 구간의 소리를 모르므로 막대가 안 움직인다. 그래서 배경 루프와 오디오를
 *   한 번에 물려 통으로 뽑는다.
 *   대신 느리다 — 1시간에 30분쯤. AI 호출은 없으므로 돈은 안 든다.
 *
 * 곡 제목은 enable=between(t,…) 으로 때맞춰 나타났다 사라진다.
 */
function render(loop, audio, tracks, marks, out, scrim) {
  const { w, fps, y } = LOOK;
  const lockup = join(BRAND, 'lockup-light.png');
  if (!existsSync(lockup)) fail(`로고가 없습니다: ${lockup}`);

  const texts = [];
  tracks.forEach((t, i) => {
    const [a, b] = marks[i];
    const on = `:enable='between(t,${a.toFixed(2)},${b.toFixed(2)})'`;
    const sub = `${t.artist}${t.recorded ? `  ·  ${t.recorded}` : ''}`.trim();
    /* 밝은 그림 위에서는 막만으로 아슬아슬하다. 글자 바로 밑에 옅은 그림자를
     * 깔면 막을 더 세게 올리지 않고도 글자가 또렷하게 떨어진다. */
    const shadow = ':shadowcolor=0x101010@0.55:shadowx=0:shadowy=2';
    texts.push(`drawtext=fontfile=${FONT.medium}:textfile=${textFile(t.title)}:fontcolor=${LOOK.ink}`
      + `:fontsize=54:x=(w-text_w)/2:y=${y.title}${shadow}${on}`);
    texts.push(`drawtext=fontfile=${FONT.light}:textfile=${textFile(sub)}`
      + `:fontcolor=${LOOK.ink}@0.60:fontsize=26:x=(w-text_w)/2:y=${y.artist}${shadow}${on}`);
  });

  const fc = [
    `[1:a]${eqFilter()}[eq]`,
    `[0:v]${scrimBoxes(scrim).join(',')}[bg]`,
    `[bg][eq]overlay=(W-w)/2:${y.eq}[a]`,
    `[a]${texts.join(',')}[t]`,
    `[2:v]scale=${LOOK.lockupW}:-1[lk]`,
    `[t][lk]overlay=(W-w)/2:${y.lockup}[v]`,
  ].join(';');

  ff(['-stream_loop', '-1', '-i', loop, '-i', audio, '-i', lockup,
    '-filter_complex', fc, '-map', '[v]', '-map', '1:a', '-shortest',
    /* crf 18 + stillimage (2026-11-30). 85인치에서 그라데이션이 계단으로
     * 보인다는 제보를 받고 쟀다. 원본이 PSNR 32.6 / SSIM 0.978 로 정지
     * 화면치고 낮았다. 벽·하늘·눈처럼 매끄러운 면이 많아 crf 21 로는 모자란다. */
    '-r', String(fps), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', out]);
}

/* ── 메인 ───────────────────────────────────────────────── */
function main() {
  const tracks = loadTracks();
  const art = pickArt();

  console.log('─'.repeat(56));
  console.log(`minimalbreeze — 곡 ${tracks.length}개${TONE ? ' (테스트 톤)' : ''}`);
  console.log(`배경 그림: ${art ? art.replace(ROOT, 'playlist') : '없음 — 임시 그라디언트로 갑니다'}`);
  if (!art) {
    console.log('   → playlist/art/ 에 PNG 를 넣으면 그걸 씁니다 (가로 1920px 이상).');
  }
  console.log('─'.repeat(56));

  if (DRY) {
    tracks.forEach((t, i) => console.log(`  ${String(i + 1).padStart(2, '0')}. ${t.title} — ${t.artist} (${t.recorded || '?'})`));
    console.log('\n🧪 --dry 라 렌더하지 않았습니다.');
    return;
  }

  mkdirSync(WORK, { recursive: true });

  console.log('\n🎵 오디오 — 곡은 자르지 않고 음량만 맞춥니다');
  const audio = buildAudio(tracks);
  console.log(`   합계 ${mmss(audio.total)}`);

  console.log('\n🎬 영상 — 이퀄라이저가 소리를 따라가므로 통으로 렌더합니다');
  const loop = baseLoop(art, 30);

  // 곡이 화면에 떠 있을 구간. 곡 사이 빈틈에는 글자를 안 띄운다.
  const marks = [];
  const chapters = [];
  let at = 0;
  tracks.forEach((t, i) => {
    marks.push([at, at + t._sec]);
    chapters.push(`${mmss(at)} ${String(i + 1).padStart(2, '0')}. ${t.title} — ${t.artist}`);
    at += t._sec + (i < tracks.length - 1 ? GAP_SEC : 0);
  });

  const out = join(OUT, VOL ? `minimalbreeze-${VOL}.mp4` : 'minimalbreeze.mp4');
  render(loop, audio.file, tracks, marks, out, scrimFor(art));

  const chapFile = join(OUT, VOL ? `챕터-${VOL}.txt` : '챕터.txt');
  writeFileSync(chapFile, `${chapters.join('\n')}\n`);

  console.log(`\n✅ ${out.replace(ROOT, 'playlist')}  (${mmss(probe(out))})`);
  console.log(`✅ ${chapFile.replace(ROOT, 'playlist')}  — 유튜브 설명란에 그대로 붙여넣으세요`);
  console.log('\n' + chapters.join('\n'));
}

main();
