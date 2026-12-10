/* 흰 앞발 고치기 — 오른쪽 앞발 하나만 흰 양말로 남긴다 (2026-12-10)
 *
 * 3차에서 프롬프트로 네 번 시도했지만 확산 모델이 좌우 비대칭 표식을
 * 못 만들었다. 그래서 **자리를 찍어서** 고친다 — flux-fill-pro 에
 * 흰 발 영역만 마스크로 주고 회색 줄무늬로 다시 그리게 한다.
 *
 * ⚠️ 왼쪽·오른쪽은 **고양이 기준**이다. 브리가 화면을 보고 앉아 있으면
 *    고양이의 왼쪽 앞발은 **화면에서 오른쪽**에 있다. 남길 것은
 *    화면 **왼쪽** 발이다.
 *
 * 사용법
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round4/paw.mjs --img scene-A \
 *     --box 848,580,70,50 --box 930,582,95,50
 *   --check 를 주면 마스크만 그려 보고 끝낸다(돈이 들지 않는다)
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOKEN = process.env.REPLICATE_API_TOKEN || 'r8_placeholder';
const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const IMG = val('--img', '');
const SEED = Number(val('--seed', '80011'));
if (!IMG) { console.error('--img 를 주세요'); process.exit(1); }
const boxes = [];
argv.forEach((a, i) => { if (a === '--box') boxes.push(argv[i + 1].split(',').map(Number)); });
if (!boxes.length) { console.error('--box x,y,w,h 를 하나 이상 주세요'); process.exit(1); }

const src = join(HERE, `${IMG}.png`);
if (!existsSync(src)) { console.error(`없습니다: ${src}`); process.exit(1); }
const [W, H] = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height',
  '-of', 'csv=p=0:s=x', src], { encoding: 'utf8' }).trim().split('x').map(Number);

/* 마스크 — 검정 바탕에 고칠 자리만 흰 네모. flux-fill-pro 는 흰 쪽을 다시 그린다. */
const mask = join(HERE, `_mask-${IMG}.png`);
const draws = boxes.map(([x, y, w, h]) => `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=white:t=fill`).join(',');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=black:s=${W}x${H}`,
  '-vf', draws, '-frames:v', '1', mask]);
console.log(`마스크 ${mask.split('/').pop()}  ${W}x${H}  네모 ${boxes.length}개`);
if (argv.includes('--check')) process.exit(0);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function upload(p) {
  const form = new FormData();
  form.append('content', new Blob([readFileSync(p)], { type: 'image/png' }), p.split('/').pop());
  const r = await fetch('https://api.replicate.com/v1/files', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  if (!r.ok) throw new Error(`올리기 실패 ${r.status}`);
  return (await r.json()).urls.get;
}

const prompt = 'the cat’s paw, drawn in the same flat cel-animation style as the rest of the picture: grey tabby fur with dark grey stripes continuing onto the toes, a clean dark outline, no white fur at all on this paw, no sock, no boot, no text';
const [imgUrl, maskUrl] = await Promise.all([upload(src), upload(mask)]);
const res = await fetch('https://api.replicate.com/v1/models/black-forest-labs/flux-fill-pro/predictions', {
  method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Prefer: 'wait=60' },
  body: JSON.stringify({ input: { prompt, image: imgUrl, mask: maskUrl, output_format: 'png', safety_tolerance: 2, seed: SEED, steps: 50, guidance: 40 } }),
});
if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
let p = await res.json();
while (p.status === 'starting' || p.status === 'processing') { await sleep(2500); p = await (await fetch(p.urls.get, { headers: { Authorization: `Bearer ${TOKEN}` } })).json(); }
if (p.status !== 'succeeded') throw new Error(p.status + ' ' + JSON.stringify(p.error).slice(0, 200));
const url = Array.isArray(p.output) ? p.output[0] : p.output;
writeFileSync(src, Buffer.from(await (await fetch(url)).arrayBuffer()));
console.log(`✅ ${IMG}.png 고쳤습니다  id ${p.id}`);
