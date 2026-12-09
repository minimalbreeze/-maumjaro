/* 미리듣기 쇼츠 — 본편으로 보내는 세로 영상 (2026-12-09)
 *
 * 왜 — 노출 6.2만에 클릭률 1.1% 다. 노출의 93% 가 추천 칸이고 거기서만
 * 0.9% 다. 쇼츠는 **다른 노출 창구**다. 추천 칸에서 밀리는 그림이라도
 * 쇼츠 피드에서는 소리가 먼저 나가고, 거기서 "이 음악 괜찮네" 가 되면
 * 본편으로 넘어온다. 긴 영상 한 편을 더 만드는 것보다 싸다.
 *
 * 만드는 것
 *   1080x1920 / 30fps / 45초. 본편 그림을 세로로 자르고, 위쪽에 큰 글자,
 *   아래쪽에 "전체 N시간 ▶ 설명란" 한 줄. 소리는 본편에서 잘라 온다.
 *
 * ⚠️ 쇼츠 화면의 아래 ~15% 와 오른쪽 ~12% 는 유튜브 UI(좋아요·댓글·
 *    공유·채널)가 덮는다. 글씨를 거기 두면 안 된다.
 *
 * 사용법
 *   node playlist/scripts/short.mjs --vol 028L --at 1:03:49 \
 *     --big "캐럴 3시간" --sub "전체 3시간 11분 ▶ 설명란" --cx 880
 *
 *   --at   본편에서 잘라 올 자리 (H:MM:SS 또는 초)
 *   --sec  길이(초). 기본 45
 *   --cx   세로로 자를 때 가운데로 둘 가로 좌표. **원본 그림 1920 기준**이다.
 *          ⚠️ 썸네일을 보고 눈대중으로 넣으면 틀린다 — 썸네일은 1280 이라
 *             좌표가 1.5배 어긋난다(2026-12-09 에 트리를 통째로 놓쳤다)
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(ROOT, 'art');
const OUT = join(ROOT, 'out');
const WORK = join(OUT, 'work');
const FONT = join(ROOT, 'brand', 'fonts', 'Pretendard-Bold.otf');

const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const fail = (m) => { console.error(`\n❌ ${m}\n`); process.exit(1); };

const VOL = val('--vol', '').replace(/[\\/.\s]/g, '');
const BIG = val('--big', '');
const SUB = val('--sub', '');
const SEC = Number(val('--sec', '45'));
const CX = Number(val('--cx', '960'));
const ARTF = val('--art', '');
if (!VOL) fail('--vol 을 주세요');
if (!BIG) fail('--big 을 주세요 — 큰 글자 한 줄입니다');
if (!existsSync(FONT)) fail(`폰트가 없습니다: ${FONT}`);

const toSec = (s) => String(s).split(':').reverse()
  .reduce((a, x, i) => a + Number(x) * (60 ** i), 0);
const AT = toSec(val('--at', '60'));

const pngs = existsSync(ART)
  ? readdirSync(ART).filter((f) => /\.(png|jpg|jpeg)$/i.test(f) && f.startsWith(`${VOL}-`)).sort()
  : [];
if (!ARTF && !pngs.length) fail(`${VOL}집 그림이 없습니다`);
const art = ARTF ? (existsSync(ARTF) ? ARTF : join(ART, ARTF)) : join(ART, pngs[0]);
const src = join(OUT, `minimalbreeze-${VOL}.mp4`);
if (!existsSync(src)) fail(`본편이 없습니다: ${src}`);

const W = 1080, H = 1920;
mkdirSync(WORK, { recursive: true });

/* 그림을 세로로 자른다. 1920x1080 에서 9:16 을 뜨면 가로 607px 뿐이라,
 * 무엇을 가운데 둘지가 전부다 — --cx 로 고른다(트리, 창, 사람). */
const cw = Math.round(1080 * (W / H));            // 607
const cx = Math.max(0, Math.min(1920 - cw, Math.round(CX - cw / 2)));

/* 글씨판은 투명 PNG 로 따로 그린다. 크로미움이 한글 자간과 그림자를
 * 제대로 내고, ffmpeg drawtext 는 못 낸다. */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const font64 = readFileSync(FONT).toString('base64');
const page = join(WORK, `short-${VOL}.html`);
writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:P;src:url(data:font/otf;base64,${font64}) format('opentype');font-weight:700}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:transparent}
body{font-family:P,sans-serif;font-weight:700;position:relative}
/* 막은 여기서 그린다. ffmpeg drawbox 로 깔았더니 경계가 가로줄로
 * 그대로 보였다(2026-12-09). 그라디언트는 CSS 가 낫다. */
#top{position:absolute;left:0;right:0;top:0;height:640px;
  background:linear-gradient(to bottom,rgba(0,0,0,.52) 0%,rgba(0,0,0,.30) 55%,rgba(0,0,0,0) 100%)}
#bot{position:absolute;left:0;right:0;bottom:0;height:720px;
  background:linear-gradient(to top,rgba(0,0,0,.50) 0%,rgba(0,0,0,.26) 55%,rgba(0,0,0,0) 100%)}
#big{position:absolute;left:56px;top:210px;color:#fff;font-size:128px;line-height:1.1;
  letter-spacing:-.035em;white-space:nowrap;
  text-shadow:0 8px 34px rgba(0,0,0,.82),0 2px 5px rgba(0,0,0,.7)}
/* 아래 15% 는 유튜브 UI 자리라 비운다 — 1920*0.15=288. 그 위에 놓는다. */
#sub{position:absolute;left:56px;bottom:360px;color:#fff;font-size:46px;letter-spacing:-.02em;
  background:rgba(14,16,18,.78);border-radius:999px;padding:16px 32px 20px;
  box-shadow:0 2px 12px rgba(0,0,0,.4)}
</style>
<div id="top"></div><div id="bot"></div>
<div id="big">${esc(BIG)}</div>
${SUB ? `<div id="sub">${esc(SUB)}</div>` : ''}`);

const overlay = join(WORK, `short-${VOL}.png`);
const chrome = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/usr/bin/google-chrome']
  .find((p) => existsSync(p));
if (!chrome) fail('크로미움을 찾지 못했습니다');
execFileSync(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--default-background-color=00000000', '--force-device-scale-factor=1',
  `--window-size=${W},${H}`, `--screenshot=${overlay}`, `file://${page}`], { stdio: 'pipe' });
if (!existsSync(overlay)) fail('글씨판을 만들지 못했습니다');

const out = join(OUT, `쇼츠-${VOL}.mp4`);
/* 위아래로 옅은 막 — 글씨가 밝은 그림 위에 놓여도 읽히게.
 * 썸네일과 같은 생각이고, 여기서는 자리가 고정이라 값을 고정한다. */
execFileSync('ffmpeg', ['-v', 'error', '-y',
  '-loop', '1', '-i', art,
  '-ss', String(AT), '-t', String(SEC), '-i', src,
  '-i', overlay,
  '-filter_complex',
    `[0:v]crop=${cw}:1080:${cx}:0,scale=${W}:${H}:flags=lanczos,setsar=1,format=rgba[bg];`
    + `[bg][2:v]overlay=0:0,format=yuv420p[v];`
    + `[1:a]afade=t=in:st=0:d=1.2,afade=t=out:st=${SEC - 1.5}:d=1.5[a]`,
  '-map', '[v]', '-map', '[a]', '-t', String(SEC),
  '-r', '30', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { stdio: 'pipe' });
rmSync(page, { force: true });
rmSync(overlay, { force: true });

const info = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height',
  '-show_entries', 'format=duration', '-of', 'csv=p=0', out], { encoding: 'utf8' }).trim().replace(/\n/g, ' ');
console.log(`그림  ${art.replace(ROOT, 'playlist')}  (가로 ${cx}~${cx + cw} 를 씀)`);
console.log(`소리  ${src.replace(ROOT, 'playlist')}  ${val('--at', '60')} 부터 ${SEC}초`);
console.log(`✅ ${out.replace(ROOT, 'playlist')}  ${info}`);
