/* 시즌2 채널 캐릭터 '브리(Bree)' 시안 생성기
 *
 * 같은 장면을 그림체 4가지 × 2장 = 8장. Replicate 로 만든다.
 *
 * 쓰기 전에
 *   환경에 REPLICATE_API_TOKEN 이 있어야 한다. 값은 코드에 적지 않는다.
 *   node s2/bree-concept/generate.mjs
 *   node s2/bree-concept/generate.mjs --only 1-gouache-a     (한 장만 다시)
 *
 * 모델
 *   기본은 black-forest-labs/flux-1.1-pro-ultra 다.
 *   ⚠️ flux-1.1-pro 와 flux-dev 는 한 변이 **1440px 까지**라 16:9 로는
 *      1440x816 밖에 안 나온다. 요구가 "1920x1080 이상" 이므로 같은
 *      flux-1.1-pro 계열에서 해상도가 되는 ultra 를 쓴다(16:9 에서
 *      2752x1536). --model 로 바꿀 수 있다.
 */
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOKEN = process.env.REPLICATE_API_TOKEN;
const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const MODEL = val('--model', 'black-forest-labs/flux-1.1-pro-ultra');
const ONLY = val('--only', '');

/* ── 장면 — 네 장 모두 같다. 그림체만 바꾼다 ───────────────────── */
const SCENE = [
  'A cosy room on a snowy winter night, seen from slightly above, looking gently down into the room.',
  'In the near foreground, large in frame, a vintage LP turntable sits on a low light-oak cabinet, its lid open.',
  'A black vinyl record lies on the platter, turned a little towards the camera so the record reads as a full circle.',
  'At the centre of the record is a round paper label, clearly visible and unobstructed: a plain flat circle of a single solid colour,',
  'completely blank with no writing, no letters, no numbers, no logo and no printed design of any kind.',
  'Behind the cabinet is a large window with a wooden frame and wooden glazing bars, snow falling steadily in the dark outside.',
  'A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey,',
  'wearing a short brown cloth band around its neck. Her whole face and whole body are visible, nothing cropped and nothing hidden behind furniture.',
  'A single standing lamp casts warm amber light across the room.',
  'Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark anywhere in the picture.',
].join(' ');

/* 두 장은 브리가 어디 있느냐만 다르다. 턴테이블은 둘 다 앞쪽에 크게,
 * 라벨이 또렷하게 보여야 한다 — 나중에 라벨 색을 곡마다 갈아 끼운다. */
const SHOT = {
  a: 'The cat sits right beside the turntable on the cabinet top, upright and facing the camera, her full face and body clear against the window behind her. The turntable and its record fill the lower half of the frame.',
  b: 'The cat sits on a cushion in the window nook a little further back, turned towards the camera so her whole face and body are seen, the snow and window behind her. The turntable and its record still sit large in the near foreground at the lower left.',
};

/* ── 그림체 네 가지 ─────────────────────────────────────────────
 * ⚠️ ②는 특정 작품·스튜디오 이름을 쓰지 않는다. 기법으로만 적는다. */
const STYLES = [
  { n: 1, key: 'gouache', ko: '따뜻한 과슈(불투명 수채)',
    s: 'Painted in warm opaque gouache on textured paper. Visible soft brush strokes, matte chalky pigment, gentle colour blending, warm amber and deep blue palette, hand-painted illustration, no digital gloss.' },
  { n: 2, key: 'cel', ko: '일본 셀 애니풍 배경화',
    s: 'Japanese cel-animation background painting: a hand-painted background plate, crisp clean line work, flat cel shading with soft airbrushed gradients, luminous warm interior set against the cool blue of the night, carefully detailed but simplified forms, painted light bloom around the lamp.' },
  { n: 3, key: 'vector', ko: '플랫 벡터 일러스트',
    s: 'Flat vector illustration. Clean geometric shapes, bold simplified silhouettes, a limited palette of flat colours, crisp edges, no texture and no photographic detail, modern editorial vector art, subtle two-tone shadows only.' },
  { n: 4, key: 'storybook', ko: '수채 동화책',
    s: 'Soft watercolour children\u2019s storybook illustration. Delicate wet-on-wet washes, visible cold-press paper grain, light pencil outlines showing through, warm muted palette, tender picture-book feel, generous white-ish light around the lamp.' },
];

const SEED = { a: 11301, b: 24407 };

const jobs = [];
for (const st of STYLES) {
  for (const v of ['a', 'b']) {
    jobs.push({
      name: `${st.n}-${st.key}-${v}`,
      style: st,
      shot: v,
      seed: SEED[v] + st.n * 101,
      prompt: `${SCENE} ${SHOT[v]} ${st.s}`,
    });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(job) {
  const body = {
    input: {
      prompt: job.prompt,
      aspect_ratio: '16:9',
      output_format: 'png',
      safety_tolerance: 2,
      seed: job.seed,
      raw: false,
    },
  };
  const res = await fetch(`https://api.replicate.com/v1/models/${MODEL}/predictions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      Prefer: 'wait=60',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 400)}`);
  let p = await res.json();
  const t0 = Date.now();
  while (p.status === 'starting' || p.status === 'processing') {
    if (Date.now() - t0 > 300000) throw new Error('5분이 지나도 안 끝납니다');
    await sleep(2500);
    const r = await fetch(p.urls.get, { headers: { Authorization: `Bearer ${TOKEN}` } });
    p = await r.json();
  }
  if (p.status !== 'succeeded') throw new Error(`${p.status}: ${JSON.stringify(p.error).slice(0, 300)}`);
  const url = Array.isArray(p.output) ? p.output[0] : p.output;
  const img = await fetch(url);
  if (!img.ok) throw new Error(`내려받기 실패 ${img.status}`);
  const buf = Buffer.from(await img.arrayBuffer());
  const out = join(HERE, `${job.name}.png`);
  writeFileSync(out, buf);
  return { out, bytes: buf.length, id: p.id, predictTime: p.metrics?.predict_time };
}

/* --print : 토큰 없이 프롬프트만 찍는다. prompts.md 를 이걸로 만든다 —
 * 문서와 실제로 보내는 글이 어긋나지 않게 하려고 한 군데서만 쓴다. */
if (argv.includes('--print')) {
  for (const j of jobs) {
    console.log(`### ${j.name} — ${j.style.ko}`);
    console.log(`seed \`${j.seed}\``);
    console.log('');
    console.log('```');
    console.log(j.prompt);
    console.log('```');
    console.log('');
  }
  process.exit(0);
}

if (!TOKEN) {
  console.error('\n❌ REPLICATE_API_TOKEN 이 없습니다.');
  console.error('   환경 설정 › Network secrets 또는 환경 변수에 넣고 새 세션에서 돌리세요.\n');
  process.exit(1);
}

mkdirSync(HERE, { recursive: true });
const log = [];
for (const job of jobs) {
  if (ONLY && job.name !== ONLY) continue;
  process.stdout.write(`${job.name} … `);
  try {
    const r = await run(job);
    console.log(`✅ ${(r.bytes / 1024 / 1024).toFixed(1)} MB  ${r.predictTime ?? '?'}s`);
    log.push({ ...job, ...r, ok: true });
  } catch (e) {
    console.log(`❌ ${e.message}`);
    log.push({ ...job, ok: false, error: e.message });
  }
}
writeFileSync(join(HERE, 'run-log.json'), JSON.stringify({ model: MODEL, at: new Date().toISOString(), log }, null, 1));
const ok = log.filter((x) => x.ok).length;
console.log(`\n${ok}/${log.length} 장 성공 · 모델 ${MODEL}`);
