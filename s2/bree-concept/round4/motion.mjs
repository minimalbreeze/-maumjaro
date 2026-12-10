/* 움직임 5초 시험 — 반복 재생용 (2026-12-10)
 *
 * 모델: minimax/hailuo-02
 *   고른 이유는 **last_frame_image** 를 받기 때문이다. 처음과 끝에 같은
 *   그림을 넣으면 끝 프레임이 첫 프레임에 맞춰져서 **이어 붙여 돌려도
 *   튀지 않는다**. kling·wan 에는 이 입력이 없다.
 *
 * ⚠️ 길이는 6초다. 이 모델은 6 또는 10 초만 된다(5초가 없다).
 * ⚠️ 해상도는 768p 로 간다. 1080p 는 공시가가 두 배 가까이 올라간다.
 *
 * 움직임은 작게만 — 카메라 고정, 브리는 숨쉬기·눈 깜빡임·꼬리 끝만,
 * LP 는 천천히 돌고, 창밖에 눈이 내리고, 스탠드 빛이 은은히 일렁인다.
 *
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round4/motion.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const TOKEN = process.env.REPLICATE_API_TOKEN || 'r8_placeholder';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function upload(p) {
  const form = new FormData();
  form.append('content', new Blob([readFileSync(p)], { type: 'image/png' }), p.split('/').pop());
  const r = await fetch('https://api.replicate.com/v1/files', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  if (!r.ok) throw new Error(`올리기 실패 ${r.status}`);
  return (await r.json()).urls.get;
}

const prompt = 'The camera does not move at all — a completely locked-off static shot, no pan, no zoom, no parallax. The room, the furniture, the turntable and the lamp stay exactly where they are. Only small things move: the vinyl record turns slowly and steadily on the platter; the cat breathes gently, blinks slowly once or twice, and the very tip of her tail flicks a little; outside the window snow keeps falling softly; the lamp light glows and shimmers faintly. Nothing else changes. Calm, quiet, cosy, looping.';

const src = join(HERE, 'x2', 'scene-A-x2.png');
const url = await upload(src);
console.log('첫 프레임 = 끝 프레임 = scene-A-x2.png');
const res = await fetch('https://api.replicate.com/v1/models/minimax/hailuo-02/predictions', {
  method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Prefer: 'wait=60' },
  body: JSON.stringify({ input: {
    prompt, first_frame_image: url, last_frame_image: url,
    duration: 6, resolution: '768p', prompt_optimizer: false,
  } }),
});
if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 400)}`);
let p = await res.json();
const t0 = Date.now();
while (p.status === 'starting' || p.status === 'processing') {
  if (Date.now() - t0 > 900000) throw new Error('15분이 지나도 안 끝납니다');
  await sleep(5000);
  p = await (await fetch(p.urls.get, { headers: { Authorization: `Bearer ${TOKEN}` } })).json();
}
if (p.status !== 'succeeded') throw new Error(p.status + ' ' + JSON.stringify(p.error).slice(0, 300));
const out = Array.isArray(p.output) ? p.output[0] : p.output;
writeFileSync(join(HERE, 'motion-A.mp4'), Buffer.from(await (await fetch(out)).arrayBuffer()));
console.log(`✅ motion-A.mp4  id ${p.id}`);
