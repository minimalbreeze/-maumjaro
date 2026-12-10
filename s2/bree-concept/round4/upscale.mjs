/* 업스케일 x2 — 그림체가 바뀌지 않게 (2026-12-10)
 *
 * real-esrgan 은 생성 모델이 아니라 **확대기**다. 선과 색면을 키울 뿐
 * 다시 그리지 않으므로 셀 애니 그림체가 그대로 남는다.
 * face_enhance 는 끈다 — 사람 얼굴용이라 고양이 얼굴을 망가뜨린다.
 *
 * 1392x752 → x2 → 2784x1504 (1920x1080 보다 크다)
 *
 *   NODE_USE_ENV_PROXY=1 node s2/bree-concept/round4/upscale.mjs
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'x2');
const TOKEN = process.env.REPLICATE_API_TOKEN || 'r8_placeholder';
const VERSION = 'b3ef194191d13140337468c916c2c5b96dd0cb06dffc032a022a31807f6a5ea8';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function upload(p) {
  const form = new FormData();
  form.append('content', new Blob([readFileSync(p)], { type: 'image/png' }), p.split('/').pop());
  const r = await fetch('https://api.replicate.com/v1/files', { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  if (!r.ok) throw new Error(`올리기 실패 ${r.status}`);
  return (await r.json()).urls.get;
}
mkdirSync(OUT, { recursive: true });
const names = ['bree-sheet', 'scene-A', 'scene-B', 'scene-C'];
for (const n of names) {
  const src = join(HERE, `${n}.png`);
  if (!existsSync(src)) { console.log(`${n} … 건너뜀 (없음)`); continue; }
  process.stdout.write(`${n} … `);
  const img = await upload(src);
  const res = await fetch('https://api.replicate.com/v1/predictions', {
    method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Prefer: 'wait=60' },
    body: JSON.stringify({ version: VERSION, input: { image: img, scale: 2, face_enhance: false } }),
  });
  if (!res.ok) { console.log(`❌ ${res.status} ${(await res.text()).slice(0, 160)}`); continue; }
  let p = await res.json();
  while (p.status === 'starting' || p.status === 'processing') { await sleep(2500); p = await (await fetch(p.urls.get, { headers: { Authorization: `Bearer ${TOKEN}` } })).json(); }
  if (p.status !== 'succeeded') { console.log(`❌ ${p.status}`); continue; }
  const url = Array.isArray(p.output) ? p.output[0] : p.output;
  const dst = join(OUT, `${n}-x2.png`);
  writeFileSync(dst, Buffer.from(await (await fetch(url)).arrayBuffer()));
  const size = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', dst], { encoding: 'utf8' }).trim();
  console.log(`✅ ${size}`);
}
