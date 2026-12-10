/* scene-B 다시 — scene-A 를 참조로 배경을 완전히 같게 두고 브리만 바꾼다. */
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
const prompt = 'Keep absolutely everything in the room unchanged: the same camera angle, the same window and window frame, the same snow outside, the same wooden cabinet, the same turntable in exactly the same place and the same lamp in exactly the same place on the right. Change only the cat. She is the same slender grey tabby with dark mackerel stripes, a fluffy white chest, pink inner ears and half-lidded deadpan yellow eyes. Now she lowers her head and tips her chin down so she is plainly looking down at the record on the platter, her eyes aimed at it, mouth closed, calm and unbothered. Keep the falling snowflakes outside the window exactly as they are in the reference, clearly visible against the night. No snow inside the room. The record label stays a blank circle of one flat colour. No text, lettering or signature anywhere.';
const ref = await upload(join(HERE, '..', 'round3', 'scene-A.png'));  // 3차의 A 가 원본이다
const res = await fetch('https://api.replicate.com/v1/models/black-forest-labs/flux-kontext-pro/predictions', {
  method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', Prefer: 'wait=60' },
  body: JSON.stringify({ input: { prompt, input_image: ref, aspect_ratio: 'match_input_image', output_format: 'png', safety_tolerance: 2, seed: 71929 } }),
});
if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
let p = await res.json();
while (p.status === 'starting' || p.status === 'processing') { await sleep(2500); p = await (await fetch(p.urls.get, { headers: { Authorization: `Bearer ${TOKEN}` } })).json(); }
if (p.status !== 'succeeded') throw new Error(p.status + ' ' + JSON.stringify(p.error).slice(0, 200));
const url = Array.isArray(p.output) ? p.output[0] : p.output;
writeFileSync(join(HERE, 'scene-B.png'), Buffer.from(await (await fetch(url)).arrayBuffer()));
console.log('✅ scene-B.png  id', p.id);
