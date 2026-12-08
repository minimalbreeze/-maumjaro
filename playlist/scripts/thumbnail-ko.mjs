/* 썸네일(한글 제목판) — 2026-12-08 효성님이 바꾼 양식.
 *
 * 그동안 썸네일에는 한글을 넣지 않았다. 27집을 올리고 나서 효성님이
 * 직접 이렇게 바꿨고("썸네일은 이렇게 변경했다 이런 식으로 부탁한다"),
 * 앞으로는 이 양식으로 만든다. 예전 규칙(한글 금지)은 여기서 끝난다.
 *
 * 쌓는 것은 넷뿐이다 — 로고도, 이퀄라이저도, 자막 띠도 없다.
 *
 *   ┌──────────────────────────────┐
 *   │ (겨울 · 창가)                 │  ← 왼쪽 위 태그 알약
 *   │                              │
 *   │                              │
 *   │  눈 쌓인                      │  ← 왼쪽 아래 제목 1줄
 *   │  창밖을 보며                   │  ← 제목 2줄
 *   │  (3시간 38분)                 │  ← 길이 알약
 *   └──────────────────────────────┘
 *
 * 왜 크로미움으로 그리나
 *   ffmpeg drawtext 는 둥근 알약도, 한글 자간도, 그림자도 제대로 못 낸다.
 *   HTML 로 그려서 투명 배경으로 찍으면 셋 다 공짜로 해결된다. 로고
 *   lockup 을 SVG→PNG 로 뽑던 것과 같은 방식이다.
 *
 * 폰트
 *   컨테이너에는 쓸 만한 한글 폰트가 없다(WenQuanYi·Unifont 뿐이고 둘 다
 *   한글 모양이 어색하다). Pretendard Bold 를 brand/fonts/ 에 넣고
 *   base64 로 HTML 안에 박는다 — fc-cache 에 기대지 않는다.
 *   SIL Open Font License 1.1, 라이선스 전문은 같은 폴더에 있다.
 *
 * 사용법
 *   node playlist/scripts/thumbnail-ko.mjs --vol 028L \
 *     --tag "크리스마스 · 캐럴" --line1 "트리에 불이" --line2 "들어오면"
 *
 *   --len "3시간 11분"  길이 알약을 직접 적는다(기본값은 영상에서 잰다)
 *   --no-len            길이 알약을 빼고 만든다
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(ROOT, 'art');
const OUT = join(ROOT, 'out');
const BGM = join(ROOT, 'bgm');
const WORK = join(OUT, 'work');
const FONT = join(ROOT, 'brand', 'fonts', 'Pretendard-Bold.otf');

const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const fail = (m) => { console.error(`\n❌ ${m}\n`); process.exit(1); };

const VOL = val('--vol', '').replace(/[^\w-]/g, '');
const TAG = val('--tag', '');
const L1 = val('--line1', '');
const L2 = val('--line2', '');
if (!VOL) fail('--vol 을 주세요 (예: --vol 028L)');
if (!L1) fail('--line1 을 주세요 — 제목 첫 줄입니다');
if (!existsSync(FONT)) fail(`폰트가 없습니다: ${FONT}`);

/* 그림 — thumbnail.mjs 와 같은 규칙으로 고른다(<집>- 으로 시작하는 첫 파일). */
const pngs = existsSync(ART)
  ? readdirSync(ART).filter((f) => /\.(png|jpg|jpeg)$/i.test(f) && f.startsWith(`${VOL}-`)).sort()
  : [];
if (!pngs.length) fail(`${VOL}집 그림이 없습니다 — playlist/art/${VOL}-*.png`);
const art = join(ART, pngs[0]);

/* 길이 알약. 직접 주지 않으면 뽑아 둔 영상에서 재고, 영상이 없으면
 * 그 집 mp3 를 다 더한다(곡 사이 1.5초는 build.mjs 의 GAP_SEC 과 같다). */
const dur = (f) => Number(execFileSync('ffprobe',
  ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f],
  { encoding: 'utf8' }).trim());
const korLen = (sec) => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h}시간 ${m}분` : `${m}분`;
};
let LEN = val('--len', '');
if (!LEN && !argv.includes('--no-len')) {
  const mp4 = join(OUT, `minimalbreeze-${VOL}.mp4`);
  try {
    if (existsSync(mp4)) LEN = korLen(dur(mp4));
    else {
      const list = join(BGM, VOL, '목록.json');
      if (existsSync(list)) {
        const ts = JSON.parse(readFileSync(list, 'utf8')).tracks || [];
        let s = 0, n = 0;
        for (const t of ts) { const f = join(BGM, VOL, t.file); if (existsSync(f)) { s += dur(f); n += 1; } }
        if (n) LEN = korLen(s + Math.max(0, n - 1) * 1.5);
      }
    }
  } catch { LEN = ''; }
  if (!LEN) console.log('   (길이를 재지 못해 알약을 뺍니다 — --len 으로 적어 주세요)');
}

const W = 1280, H = 720;
mkdirSync(WORK, { recursive: true });

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const font64 = readFileSync(FONT).toString('base64');
const art64 = readFileSync(art).toString('base64');
const artType = /\.png$/i.test(art) ? 'png' : 'jpeg';

/* 자리 — 1280x720 기준. 왼쪽 여백 44, 아래 여백 40.
 * 제목은 86px, 줄 간격 100px. 효성님이 만든 27집 썸네일을 재서 맞췄다. */
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:P;src:url(data:font/otf;base64,${font64}) format('opentype');font-weight:700}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{position:relative;font-family:P,sans-serif;font-weight:700;
  background:url(data:image/${artType};base64,${art64}) center/cover no-repeat}
.pill{display:inline-block;background:rgba(14,16,18,.78);color:#fff;
  border-radius:999px;padding:9px 20px 11px;font-size:22px;letter-spacing:-.01em;
  box-shadow:0 2px 10px rgba(0,0,0,.35)}
#tag{position:absolute;left:44px;top:40px}
#blk{position:absolute;left:44px;bottom:40px}
#blk h1{color:#fff;font-size:86px;line-height:100px;letter-spacing:-.02em;
  text-shadow:0 4px 18px rgba(0,0,0,.72),0 1px 3px rgba(0,0,0,.6)}
#len{margin-top:14px}
</style>
${TAG ? `<div id="tag" class="pill">${esc(TAG)}</div>` : ''}
<div id="blk"><h1>${esc(L1)}${L2 ? `<br>${esc(L2)}` : ''}</h1>
${LEN ? `<div id="len" class="pill">${esc(LEN)}</div>` : ''}</div>`;

const page = join(WORK, `ko-${VOL}.html`);
writeFileSync(page, html);

const out = join(OUT, `썸네일-${VOL}-ko.png`);
const chrome = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/usr/bin/google-chrome']
  .find((p) => existsSync(p));
if (!chrome) fail('크로미움을 찾지 못했습니다');
execFileSync(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--force-device-scale-factor=1', `--window-size=${W},${H}`,
  `--screenshot=${out}`, `file://${page}`], { stdio: 'pipe' });
if (!existsSync(out)) fail('썸네일을 만들지 못했습니다');
rmSync(page, { force: true });

/* 글씨가 읽히는지 — 흰 제목이 놓일 자리의 **그림** 밝기를 잰다.
 * ⚠️ 다 그린 썸네일을 재면 안 된다. 흰 글씨 자신이 255 로 잡혀서 늘
 *    명암비 1.00 이 나온다(2026-12-08 에 한 번 그렇게 재고 놀랐다).
 * 평균이 아니라 상자 안에서 **가장 밝은 쪽**(YHIGH)을 본다 — 같은 날
 * 가운데 로고판이 평균 때문에 통과했다가 눈밭 위에서 사라졌다. */
const box = { x: 44, y: H - 40 - (LEN ? 60 : 0) - (L2 ? 200 : 100), w: 760, h: L2 ? 200 : 100 };
const stat = execFileSync('bash', ['-lc',
  `ffmpeg -v info -i "${art}" -vf "scale=${W}:${H},crop=${box.w}:${box.h}:${box.x}:${Math.max(0, box.y)},format=gray,signalstats,metadata=print" -f null - 2>&1 | grep -oE 'YHIGH=[0-9.]+' | head -1`],
  { encoding: 'utf8' }).trim();
const hi = Number((stat.split('=')[1] || '').trim());
if (Number.isFinite(hi)) {
  const lum = (v) => { const s = v / 255; return s > 0.03928 ? (((s + 0.055) / 1.055) ** 2.4) : s / 12.92; };
  const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const c = cr(lum(255), lum(hi));
  console.log(`   제목 자리 밝은 쪽 ${hi.toFixed(0)} → 흰 글씨 명암비 ${c.toFixed(2)}`
    + (c < 4.5 ? '  ⚠️ 기준 4.5 아래입니다 — 그림자만으로는 모자랍니다' : ''));
}

const size = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height',
  '-of', 'csv=p=0:s=x', out], { encoding: 'utf8' }).trim();
console.log(`그림  ${art.replace(ROOT, 'playlist')}`);
console.log(`✅ ${out.replace(ROOT, 'playlist')}  (${size})  — ${TAG ? `태그 "${TAG}" · ` : ''}제목 "${L1}${L2 ? ' / ' + L2 : ''}"${LEN ? ` · ${LEN}` : ''}`);
