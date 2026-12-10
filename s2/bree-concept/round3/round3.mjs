/* 브리 3차 — 기준 그림(캐릭터 시트) 1장 + 최종 장면 3장 (2026-12-10)
 *
 * 효성님 선택: 장면 3·4·6, 얼굴은 스티커 1.
 *
 * ⚠️ 왜 장면의 참조가 스티커가 아니라 r2-3 인가
 *    flux-kontext-pro 는 `input_image` 를 **한 장만** 받는다. 고양이(스티커)와
 *    방(r2-3)을 같이 넣을 수가 없다. 그런데 "나중에 움직임을 이어 붙일 거라
 *    배경 고정이 중요하다" 고 했으므로 **방을 묶는 쪽**을 참조로 쓴다.
 *      A ← r2-3            방 구조·턴테이블·스탠드가 그대로 남는다
 *      B ← A 의 결과물      배경이 픽셀 단위로 A 와 같아진다
 *      C ← A 의 결과물      같다
 *    고양이는 글로 못 박는다. r2-3 의 고양이가 이미 확정된 디자인이라
 *    글만으로 충분하다 — 스티커는 **캐릭터 시트**의 참조로 쓴다.
 *
 * 만드는 것
 *   bree-sheet.png   기준 그림 — 앞·옆·뒤·앉은 모습 한 장, 단색 배경
 *   scene-A.png      r2-3 구도. 턴테이블 옆, 스탠드 불빛, 평소 모습
 *   scene-B.png      LP 를 무심하게 지그시 보기 (더 날씬하게)
 *   scene-C.png      앞발로 톤암 건드리며 시치미
 *
 * 고정
 *   · 오른쪽 앞발 **하나만** 흰 양말. 나머지 셋은 줄무늬 회색
 *   · 날씬한 몸
 *   · 방 안에 눈 없음 · 라벨은 단색, 글자 없음 · 서명 없음
 *
 * 사용법
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round3/round3.mjs
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round3/round3.mjs --only scene-B
 *   node s2/bree-concept/round3/round3.mjs --print
 *
 * ⚠️ NODE_USE_ENV_PROXY=1 이 없으면 전부 fetch failed 다.
 * ⚠️ A → B → C 는 **순서대로** 돌아야 한다. B·C 는 A 의 결과물을 참조한다.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const R2 = join(HERE, '..', 'round2');
const TOKEN = process.env.REPLICATE_API_TOKEN || 'r8_placeholder';
const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const MODEL = val('--model', 'black-forest-labs/flux-kontext-pro');
const ONLY = val('--only', '');

/* 브리를 글로 못 박는 문장. 네 장 모두 이 한 문장을 쓴다 —
 * 참조 그림이 흔들려도 이 문장이 같으면 같은 고양이로 모인다. */
/* ⚠️ "exactly one white paw" 만으로는 네 발이 다 희게 나온다(1·2·3차 모두).
 *    흰 발을 말한 **바로 뒤에** 나머지 셋이 희지 않다고 따로 못 박는다. */
const BREE = 'the same cat: a slender grey tabby with dark mackerel stripes, a fluffy white chest, pink inner ears, half-lidded deadpan yellow eyes and a small mouth. Her two front paws are deliberately different colours: the right front paw is white like a sock, while the left front paw is striped grey down to the toes, and both hind paws are striped grey too \u2014 she has one white paw and three grey ones, never a matching pair';

const JOBS = [
  {
    name: 'bree-sheet', ko: '기준 그림 (앞·옆·뒤·앉은)', seed: 52993,
    ref: join(R2, '2-cel-r2-sticker-1.png'),
    prompt: `Turn this into a character reference sheet of ${BREE}. Show her four times in one picture, evenly spaced in a row on a plain flat solid pastel background: front view standing, side view standing, back view standing, and sitting front view. Keep the same cel-animation style, the same face and the same proportions in all four. Her body is slender. No text, no labels, no lettering, no numbers, no signature anywhere.`,
  },
  {
    name: 'scene-A', ko: 'A · 평소 모습', seed: 50207,
    ref: join(R2, '2-cel-r2-3.png'),
    prompt: `Keep the room exactly as it is — the same wooden window, the same snowy night outside, the same low cabinet, the same turntable in the same place and the same lamp in the same place, unchanged. Redraw only the cat as ${BREE}, sitting calmly beside the turntable and looking towards the viewer. Her body is slender, not round. Remove every snowflake from inside the room; snow falls only outside the glass. The record label stays a blank circle of one flat colour. No text, lettering or signature anywhere.`,
  },
  {
    name: 'scene-B', ko: 'B · LP 지그시 보기', seed: 61443,
    ref: join(HERE, 'scene-A.png'),
    prompt: `Keep the room, the window, the cabinet, the turntable and the lamp exactly as they are, unchanged and in the same places. Change only the cat: ${BREE}, her head lowered and tilted down so that she is clearly looking straight down at the record on the platter, her half-lidded eyes pointed at it, mouth closed, unbothered. Make her body noticeably slimmer and more slender. Keep the snow falling outside the window. No snow inside the room. The record label stays a blank circle of one flat colour. No text, lettering or signature anywhere.`,
  },
  {
    name: 'scene-C', ko: 'C · 톤암 건드리며 시치미', seed: 50419,
    ref: join(HERE, 'scene-A.png'),
    prompt: `Keep the room, the window, the cabinet, the turntable and the lamp exactly as they are, unchanged and in the same places. Change only the cat: ${BREE}, now reaching out her white right front paw to touch the turntable's tonearm while looking away as if innocent. Her body is slender. No snow inside the room. The record label stays a blank circle of one flat colour. No text, lettering or signature anywhere.`,
  },
];

if (argv.includes('--print')) {
  for (const j of JOBS) {
    console.log(`### ${j.name} — ${j.ko}`);
    console.log(`참조 \`${j.ref.split('/').slice(-2).join('/')}\` · seed \`${j.seed}\``);
    console.log('');
    console.log('```');
    console.log(j.prompt);
    console.log('```');
    console.log('');
  }
  process.exit(0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 참조 그림을 Replicate 에 올리고 주소를 받는다.
 * data URI 로 밀어 넣어도 되지만 3~6MB 를 JSON 에 싣는 것보다 이쪽이 깨끗하다. */
async function upload(path) {
  const buf = readFileSync(path);
  const form = new FormData();
  form.append('content', new Blob([buf], { type: 'image/png' }), path.split('/').pop());
  const r = await fetch('https://api.replicate.com/v1/files', {
    method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form,
  });
  if (!r.ok) throw new Error(`올리기 실패 ${r.status} ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).urls.get;
}

async function run(job) {
  if (!existsSync(job.ref)) throw new Error(`참조 그림이 없습니다: ${job.ref}`);
  const refUrl = await upload(job.ref);
  const res = await fetch(`https://api.replicate.com/v1/models/${MODEL}/predictions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Prefer: 'wait=60' },
    body: JSON.stringify({ input: {
      prompt: job.prompt, input_image: refUrl,
      aspect_ratio: 'match_input_image', output_format: 'png',
      safety_tolerance: 2, seed: job.seed,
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
for (const job of JOBS) {
  if (ONLY && job.name !== ONLY) continue;
  process.stdout.write(`${job.name} (${job.ko}) … `);
  try {
    const r = await run(job);
    console.log(`✅ ${(r.bytes / 1024 / 1024).toFixed(1)} MB`);
    log.push({ name: job.name, ko: job.ko, seed: job.seed, ref: job.ref.split('/').slice(-2).join('/'), id: r.id, ok: true });
  } catch (e) {
    console.log(`❌ ${e.message}`);
    log.push({ name: job.name, ko: job.ko, seed: job.seed, ok: false, error: e.message });
  }
}
writeFileSync(join(HERE, 'run-log.json'), JSON.stringify({ model: MODEL, at: new Date().toISOString(), log }, null, 1));
console.log(`\n${log.filter((x) => x.ok).length}/${log.length} 장 성공 · ${MODEL}`);
