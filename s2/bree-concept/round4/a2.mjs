/* A2 — 당긴 구도 · 디테일 올린 장면 (2026-12-10)
 *
 * 효성님: "Lofi Girl 주인공처럼 고양이와 LP가 더 크게, 디테일하게".
 *
 * 바뀐 것
 *   · 카메라를 확 당긴다 — 브리가 화면 높이의 40~50%,
 *     턴테이블이 아래 절반 가까이(톤암·바늘·다이얼·고무매트·LP 홈까지)
 *   · 주변을 채운다 — LP 재킷, 김 나는 머그, 작은 화분, 뒷선반의 LP,
 *     창밖 눈 내리는 거리의 불빛
 *   · 장면규칙.md 적용 — 시그니처는 **턴테이블 앞쪽 작은 전원등**,
 *     포인트 빛은 밤이므로 스탠드·가로등
 *
 * 브리는 bree-sheet 를 참조 이미지로 넣는다(flux-kontext-pro).
 * ⚠️ 그래서 해상도가 1392 x 752 다. 고른 뒤 real-esrgan 로 2배 한다.
 *
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round4/a2.mjs
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round4/a2.mjs --only A2-2
 *   node s2/bree-concept/round4/a2.mjs --print
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const TOKEN = process.env.REPLICATE_API_TOKEN || 'r8_placeholder';
const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const ONLY = val('--only', '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STYLE = 'A finely drawn Japanese cel-animation illustration — crisp linework, flat cel shading with soft gradients, gentle light bloom and reflections. A snowy winter night.';

/* 브리 — 참조 그림이 있어도 글로 한 번 더 못 박는다.
 * 눈빛(효성님 말): '넌 뭐야? 난 신경 안 써'. 윗눈꺼풀이 반쯤 내려오고,
 * 눈동자는 보는 사람을 슬쩍 스치듯, 입은 무표정 일자.
 * 화난 것도 슬픈 것도 졸린 것도 아니다 — 무심하고 당당한 것이다. */
const BREE = 'Keep this exact cat: a slender grey tabby, dark mackerel stripes, fluffy white chest, pink inner ears, and only her right front paw white. Her eyes carry the whole look: the upper lids hang halfway down over them, the pupils are slightly narrowed, and she glances down and off to the side so her gaze only grazes the viewer \u2014 aloof and unimpressed, as if to say \u201cwho are you? I don\u2019t care\u201d. Her mouth is a flat straight line, no smile. Not angry, not sad, not sleepy; simply unbothered and self-possessed. No furrowed or slanted brows. She stands about 45% of the frame height.';

/* 턴테이블이 주인공이다. 전원등은 시그니처 자리 — 나중에 로고 빛을 합성한다. */
const DECK = 'A vintage turntable fills most of the lower half of the frame, drawn in detail: tonearm, stylus, control dials, ribbed rubber mat and the fine grooves of the black record. At its centre a large round blank label of one flat colour with no writing on it. A small warm amber power lamp glows on the front edge of the deck.';

const PROPS = 'On the desk beside it: two plain record sleeves with no text or lettering, a mug with steam curling up, a small potted plant. Behind, a shelf of upright records. Beyond the window, snow falls past distant street lights that glow warm orange inside a soft halo. The room indoors is dry with no snow inside it. No text, lettering or signature anywhere.';

const SHOTS = [
  { name: 'A2-1', ko: '정면 가까이', seed: 90101,
    cam: 'The camera is close and square-on to the desk, looking straight at the turntable, with Bree sitting just behind it on the right.' },
  { name: 'A2-2', ko: '비스듬히 옆', seed: 90207,
    cam: 'The camera looks from a three-quarter angle on the left, so the turntable is seen obliquely and Bree sits beyond it, turned towards the viewer.' },
  { name: 'A2-3', ko: '책상 높이 눈높이', seed: 90313,
    cam: 'The camera is down at desk level, almost level with the deck surface, looking across the record towards Bree, who sits behind it at the same height.' },
];

const jobs = SHOTS.map((s) => ({ ...s, prompt: `${STYLE} ${BREE} ${s.cam} ${DECK} ${PROPS}` }));

if (argv.includes('--print')) {
  for (const j of jobs) {
    console.log(`### ${j.name} — ${j.ko}`);
    console.log(`seed \`${j.seed}\` · 참조 \`bree-sheet.png\``);
    console.log('');
    console.log('```');
    console.log(j.prompt);
    console.log('```');
    console.log('');
  }
  process.exit(0);
}

async function upload(p) {
  const form = new FormData();
  form.append('content', new Blob([readFileSync(p)], { type: 'image/png' }), p.split('/').pop());
  const r = await fetch('https://api.replicate.com/v1/files', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  if (!r.ok) throw new Error(`올리기 실패 ${r.status}`);
  return (await r.json()).urls.get;
}

const ref = join(HERE, 'bree-sheet.png');
if (!existsSync(ref)) { console.error('bree-sheet.png 이 없습니다'); process.exit(1); }
const refUrl = await upload(ref);

for (const j of jobs) {
  if (ONLY && j.name !== ONLY) continue;
  process.stdout.write(`${j.name} (${j.ko}) … `);
  try {
    const res = await fetch('https://api.replicate.com/v1/models/black-forest-labs/flux-kontext-pro/predictions', {
      method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Prefer: 'wait=60' },
      body: JSON.stringify({ input: { prompt: j.prompt, input_image: refUrl, aspect_ratio: '16:9', output_format: 'png', safety_tolerance: 2, seed: j.seed } }),
    });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
    let p = await res.json();
    while (p.status === 'starting' || p.status === 'processing') { await sleep(2500); p = await (await fetch(p.urls.get, { headers: { Authorization: `Bearer ${TOKEN}` } })).json(); }
    if (p.status !== 'succeeded') throw new Error(p.status);
    const url = Array.isArray(p.output) ? p.output[0] : p.output;
    writeFileSync(join(HERE, `${j.name}.png`), Buffer.from(await (await fetch(url)).arrayBuffer()));
    console.log(`✅ ${p.id}`);
  } catch (e) { console.log(`❌ ${e.message}`); }
}
