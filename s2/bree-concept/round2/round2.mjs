/* 브리 2차 시안 — 셀 애니풍으로 확정, 캐릭터를 맞춘다 (2026-12-10)
 *
 * 1차에서 그림체는 ② 셀 애니풍으로 골랐다. 이제 브리 자신을 맞춘다.
 * 장면과 구도는 2-cel-a 그대로 고정하고 **표정과 자세만** 바꾼다.
 *
 * 브리 (효성님 기준, 세 번 고쳐 여기까지 왔다)
 *   한마디  — **시크하고 무심한데 귀여운 장꾸**
 *   표정    — 반쯤 감긴 눈, 작은 입. 화난 게 아니라 "귀찮다는 듯" 무심한 얼굴
 *   털      — 회색 고등어 줄무늬, 보송한 흰빛 가슴털, 분홍 귀 안쪽
 *   비율    — 머리 조금 크고 몸은 날씬, 살짝 치비. 부드럽고 깔끔한 외곽선
 *             (굿즈 스티커로도 쓸 수 있어야 한다)
 *   앞발    — **하나만** 흰 양말
 *   목도리  — 없어도 된다. 여기서는 뺐다 — 적을 것이 하나 줄면 그만큼
 *             다른 지시가 산다
 *
 * ⚠️ 참고 그림을 베끼지 않는다. 효성님이 보여 준 것은 남의 그림이라
 *    느낌만 받았고, 프롬프트에는 **특징만** 적는다. 작가·작품·스튜디오
 *    이름은 한 줄도 넣지 않는다.
 *
 * ⚠️ 여기까지 오며 걸린 것들 (1차 prompts.md 와 이어진다)
 *    · 금지를 한 덩이로 끝에 두면 통째로 날아간다 → **문장 안에** 붙인다
 *    · "not grumpy" 만으로는 심술 난 얼굴이 안 막힌다 → 내려간 눈썹·가늘어진
 *      눈처럼 **생김새를 하나씩** 막는다
 *    · slim 만 세게 밀면 흰 오리엔탈 고양이가 된다 → 머리는 작고 둥글게,
 *      털색도 다시 못 박아야 한다
 *    · 레코드가 턴테이블 옆에 세로로 섰다 → "판 위에 눕는다" 고 적는다
 *    · 벽에 액자가 걸리고 그 안에 글자가 생겼다 → "벽을 비운다" 고 적는다
 *
 * 만드는 것
 *   장면 6장  2-cel-r2-1 ~ 6     무심하게 앉기 2 · LP 지그시 보기 2 · 라벨 건드리기 2
 *   스티커 2장 2-cel-r2-sticker-1 ~ 2   배경 단색, 전신
 *
 * 사용법
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round2/round2.mjs
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round2/round2.mjs --only 2-cel-r2-3
 *   node s2/bree-concept/round2/round2.mjs --print
 *
 * ⚠️ NODE_USE_ENV_PROXY=1 이 없으면 전부 fetch failed 다.
 */
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOKEN = process.env.REPLICATE_API_TOKEN || 'r8_placeholder';
const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const MODEL = val('--model', 'black-forest-labs/flux-1.1-pro-ultra');
const ONLY = val('--only', '');

const STYLE = 'A Japanese cel-animation illustration \u2014 clean line work, flat cel shading, soft gradients, not a photograph.';

/* 브리. 짧게 쓴다 — 길면 뒤의 장면이 통째로 날아간다(한 번 겪었다).
 * ⚠️ "one front paw is white" 로는 앞발이 둘 다 희게 나온다. exactly 를 박는다. */
const BREE = 'Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body \u2014 a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth \u2014 chic and unbothered, not angry, no scowl.';

/* ⚠️ 장면을 브리 **앞**에 둔다. 뒤에 두었더니 창·눈·스탠드가 통째로
 *    날아가고 분홍 벽만 남았다(2026-12-10). 브리는 짧으니 뒤에서도 산다. */
const SCENE = 'A snowy night by a wooden window: in the foreground a turntable on a low oak cabinet, a black record flat on its platter, its round centre label a blank circle of one flat colour. A lamp glows amber. The room indoors is dry and clear with no snowflakes inside it; all the snow is outside the glass. Bare walls, no people.';

/* 스티커판 — 배경을 비우고 전신만. 굿즈로 쓸 수 있게 외곽선을 깔끔히. */
const STICKER = 'Full body, centred on a plain flat solid pastel background with no scenery, no furniture, no shadow on the ground and no text \u2014 a clean sticker-style character illustration with soft even lighting and a crisp outline.';

/* 자세 — 장면 여섯, 스티커 둘. 표정과 자세만 다르다. */
const JOBS = [
  { name: '2-cel-r2-1', ko: '무심하게 앉기',   seed: 30101, scene: SCENE,
    pose: 'She sits upright on the cabinet beside the turntable, looking straight at the viewer with a flat unbothered stare.' },
  { name: '2-cel-r2-2', ko: '무심하게 앉기',   seed: 30207, scene: SCENE,
    pose: 'She sits on the cabinet beside the turntable, tail curled around her paws, gazing past the viewer, entirely unimpressed.' },
  { name: '2-cel-r2-3', ko: 'LP 지그시 보기',  seed: 30313, scene: SCENE,
    pose: 'She sits beside the turntable and looks down at the record, her half-lidded eyes resting on it.' },
  { name: '2-cel-r2-4', ko: 'LP 지그시 보기',  seed: 30419, scene: SCENE,
    pose: 'She leans a little over the turntable, watching the record with a long steady half-lidded look.' },
  { name: '2-cel-r2-5', ko: '라벨 건드리며 시치미', seed: 30523, scene: SCENE,
    pose: 'She stretches her white front paw towards the record\u2019s blank centre label, about to poke it, while looking away as if innocent.' },
  { name: '2-cel-r2-6', ko: '라벨 건드리며 시치미', seed: 30629, scene: SCENE,
    pose: 'Her white front paw rests on the record\u2019s blank centre label and she glances sideways at the viewer, feigning innocence.' },
  { name: '2-cel-r2-sticker-1', ko: '스티커 · 앉은 전신', seed: 30731, scene: STICKER,
    pose: 'She sits upright facing the viewer, tail curled around her paws.' },
  { name: '2-cel-r2-sticker-2', ko: '스티커 · 선 전신',   seed: 30837, scene: STICKER,
    pose: 'She stands on all fours seen from the side, head turned to the viewer, her white front paw lifted a little off the ground.' },
];

const NO = 'No text, lettering or signature anywhere.';
const jobs = JOBS.map((j) => ({ ...j, prompt: `${STYLE} ${j.scene} ${BREE} ${j.pose} ${NO}` }));

if (argv.includes('--print')) {
  for (const j of jobs) {
    console.log(`### ${j.name} — ${j.ko}`);
    console.log(`seed \`${j.seed}\``);
    console.log('');
    console.log('```');
    console.log(j.prompt);
    console.log('```');
    console.log('');
  }
  process.exit(0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(job) {
  const res = await fetch(`https://api.replicate.com/v1/models/${MODEL}/predictions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Prefer: 'wait=60' },
    body: JSON.stringify({ input: {
      prompt: job.prompt, aspect_ratio: '16:9', output_format: 'png',
      safety_tolerance: 2, seed: job.seed, raw: false,
    } }),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  let p = await res.json();
  const t0 = Date.now();
  while (p.status === 'starting' || p.status === 'processing') {
    if (Date.now() - t0 > 300000) throw new Error('5분이 지나도 안 끝납니다');
    await sleep(2500);
    p = await (await fetch(p.urls.get, { headers: { Authorization: `Bearer ${TOKEN}` } })).json();
  }
  if (p.status !== 'succeeded') throw new Error(`${p.status}: ${JSON.stringify(p.error).slice(0, 200)}`);
  const url = Array.isArray(p.output) ? p.output[0] : p.output;
  const img = await fetch(url);
  if (!img.ok) throw new Error(`내려받기 실패 ${img.status}`);
  const buf = Buffer.from(await img.arrayBuffer());
  writeFileSync(join(HERE, `${job.name}.png`), buf);
  return { bytes: buf.length, id: p.id };
}

mkdirSync(HERE, { recursive: true });
const log = [];
for (const job of jobs) {
  if (ONLY && job.name !== ONLY) continue;
  process.stdout.write(`${job.name} (${job.ko}) … `);
  try {
    const r = await run(job);
    console.log(`✅ ${(r.bytes / 1024 / 1024).toFixed(1)} MB`);
    log.push({ name: job.name, pose: job.ko, seed: job.seed, id: r.id, ok: true });
  } catch (e) {
    console.log(`❌ ${e.message}`);
    log.push({ name: job.name, pose: job.ko, seed: job.seed, ok: false, error: e.message });
  }
}
writeFileSync(join(HERE, 'run-log.json'), JSON.stringify({ model: MODEL, at: new Date().toISOString(), log }, null, 1));
console.log(`\n${log.filter((x) => x.ok).length}/${log.length} 장 성공 · ${MODEL}`);
