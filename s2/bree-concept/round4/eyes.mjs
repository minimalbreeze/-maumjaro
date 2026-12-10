/* A2 눈만 고치기 — 도도·나른·시크 (2026-12-10)
 *
 * A2 세 장은 눈이 동그랗게 떠 있어서 "나른" 이 없다.
 * flux-kontext-pro 로 **눈과 입만** 고친다. 나머지는 그대로 둔다.
 *
 * ⚠️ 프롬프트에서 cute · adorable · big eyes 를 **뺐다.**
 *    이 낱말들이 들어가면 모델이 눈을 키우고 동그랗게 만든다.
 *    A2 세 장이 그렇게 나왔다.
 *
 * 성공 기준(효성님): 눈이 동그렇게 다 보이면 **실패**다.
 * 윗눈꺼풀이 홍채 위쪽 절반을 덮고 있어야 한다.
 *
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round4/eyes.mjs
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round4/eyes.mjs --only A2-2 --seed 12345
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const TOKEN = process.env.REPLICATE_API_TOKEN || 'r8_placeholder';
const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const ONLY = val('--only', '');
const SEEDOVER = val('--seed', '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PROMPT = 'Change only her eyes and her mouth. Leave every other part of the picture exactly as it is — same fur, same pose, same paws, same room, same turntable, same lighting, same framing. Give her heavy drooping upper eyelids that cover the top half of the iris, sleepy languid bedroom eyes with a slow-blink look, eyes slightly narrowed. Her chin is raised a little so she is looking down at the viewer. Flat neutral mouth, aloof and unimpressed. No text, lettering or signature anywhere.';

const JOBS = [
  { src: 'A2-1', out: 'A2-1e', seed: 20101 },
  { src: 'A2-2', out: 'A2-2e', seed: 20207 },
  { src: 'A2-3', out: 'A2-3e', seed: 20313 },
];

async function upload(p) {
  const form = new FormData();
  form.append('content', new Blob([readFileSync(p)], { type: 'image/png' }), p.split('/').pop());
  const r = await fetch('https://api.replicate.com/v1/files', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  if (!r.ok) throw new Error(`올리기 실패 ${r.status}`);
  return (await r.json()).urls.get;
}

for (const j of JOBS) {
  if (ONLY && j.src !== ONLY) continue;
  const src = join(HERE, `${j.src}.png`);
  if (!existsSync(src)) { console.log(`${j.src} … 없음`); continue; }
  process.stdout.write(`${j.src} → ${j.out} … `);
  try {
    const url = await upload(src);
    const res = await fetch('https://api.replicate.com/v1/models/black-forest-labs/flux-kontext-pro/predictions', {
      method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Prefer: 'wait=60' },
      body: JSON.stringify({ input: { prompt: PROMPT, input_image: url, aspect_ratio: 'match_input_image', output_format: 'png', safety_tolerance: 2, seed: Number(SEEDOVER || j.seed) } }),
    });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 180)}`);
    let p = await res.json();
    while (p.status === 'starting' || p.status === 'processing') { await sleep(2500); p = await (await fetch(p.urls.get, { headers: { Authorization: `Bearer ${TOKEN}` } })).json(); }
    if (p.status !== 'succeeded') throw new Error(p.status);
    const o = Array.isArray(p.output) ? p.output[0] : p.output;
    writeFileSync(join(HERE, `${j.out}.png`), Buffer.from(await (await fetch(o)).arrayBuffer()));
    console.log(`✅ ${p.id}`);
  } catch (e) { console.log(`❌ ${e.message}`); }
}
