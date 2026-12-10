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
/* 토큰은 **환경의 네트워크 시크릿**에 들어 있고, 프록시가 요청에
 * Authorization 헤더를 끼워 넣는다. 그래서 여기서 보내는 값은 자리표시자이고
 * 진짜 값은 이 코드도 모른다 — 적지도, 찍지도 않는다.
 * 환경 변수로 넣어 쓰는 환경이면 REPLICATE_API_TOKEN 이 그대로 쓰인다. */
const TOKEN = process.env.REPLICATE_API_TOKEN || 'r8_placeholder';
const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const MODEL = val('--model', 'black-forest-labs/flux-1.1-pro-ultra');
const ONLY = val('--only', '');

/* ── 프롬프트 ───────────────────────────────────────────────────
 *
 * ⚠️ 그림체를 **맨 앞에** 둔다 (2026-12-10).
 *    처음에는 장면을 길게 쓰고 그림체를 끝에 붙였는데, 8장 중 첫 장이
 *    과슈가 아니라 **사진처럼** 나왔다. flux 는 앞쪽 낱말을 더 세게 듣는다.
 *    긴 장면 설명에 묻혀 그림체가 통째로 날아간 것이다.
 *    그래서 순서를 [그림체] → [구도] → [브리] → [금지] 로 바꾸고
 *    문장도 줄였다. 길면 뒤가 묻힌다.
 */

/* ⚠️ 교훈 둘 (2026-12-10). 이 프롬프트는 세 번 고쳐 썼다.
 *
 *   1차 — 장면을 길게 쓰고 그림체를 끝에 붙였다 → **사진처럼** 나왔다.
 *   2차 — 그림체를 앞으로, 금지를 끝으로 → **창밖에 사람이 다섯 명** 생겼다.
 *   3차 — 금지를 앞으로, 장면을 끝으로 → **눈과 밤이 통째로** 날아가고
 *          왼쪽 아래에 "Ree" 라는 **서명**이 생겼다.
 *
 * flux 는 앞쪽을 세게 듣고 뒤쪽을 흘려듣는다. 순서를 바꿔 봐야
 * 흘려듣는 자리가 옮겨갈 뿐이다. **답은 짧게 쓰는 것이다.**
 * 그래서 100낱말 안으로 줄였다. 넣고 싶은 말을 다 넣으면 절반은 없는 것과 같다.
 * 서명이 나와서 "no signature" 도 박아 넣었다. */

const SCENE = 'A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record\u2019s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window.';

/* ⚠️ 흰 양말은 **앞발 하나만**이다. "one is white" 만으로는 둘 다 희게 나온다 —
 *    "one white front paw and three grey ones" 처럼 수를 박아야 한다. */
const BREE = 'Bree is a chubby grey cat \u2014 plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker.';

const SHOT = {
  a: 'She sits upright on the cabinet beside the turntable, facing the viewer.',
  b: 'She sits upright on a cushion in the window nook behind the cabinet, facing the viewer.',
};

/* ⚠️ 끝에 두면 모델이 왼쪽 아래에 \"Ree\" 라고 서명을 한다. 그림체 바로 뒤로 올린다. */
const NO = 'No text, no lettering, no signature and no watermark anywhere.';

/* ── 그림체 네 가지 — 각 줄이 프롬프트의 **첫 문장**이 된다 ─────────
 * ⚠️ ②는 특정 작품·스튜디오 이름을 쓰지 않는다. 기법으로만 적는다.
 * ⚠️ "not a photograph" 를 네 줄 모두에 박아 둔다. 빼면 사진으로 빠진다. */
const STYLES = [
  { n: 1, key: 'gouache', ko: '따뜻한 과슈(불투명 수채)',
    s: 'A warm gouache painting on textured paper \u2014 opaque matte pigment, visible soft brush strokes, chalky blended colour, hand-painted illustration, not a photograph.' },
  { n: 2, key: 'cel', ko: '일본 셀 애니풍 배경화',
    s: 'A hand-painted Japanese cel-animation background plate \u2014 crisp clean line work, flat cel shading with soft airbrushed gradients, simplified forms, painted light bloom, anime background illustration, not a photograph.' },
  { n: 3, key: 'vector', ko: '플랫 벡터 일러스트',
    s: 'A flat vector illustration \u2014 clean geometric shapes, bold simplified silhouettes, a small palette of flat colours, crisp edges, two-tone shadows, no texture and no photographic detail, not a photograph.' },
  { n: 4, key: 'storybook', ko: '수채 동화책',
    s: 'A soft watercolour picture-book illustration \u2014 delicate wet-on-wet washes, visible cold-press paper grain, light pencil outlines showing through, warm muted palette, tender storybook feel, not a photograph.' },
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
      prompt: `${st.s} ${NO} ${SCENE} ${BREE} ${SHOT[v]}`,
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
