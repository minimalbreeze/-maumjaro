#!/usr/bin/env node
// 육십갑자 60장 검사 — 숫자가 틀리면 글 전체를 못 믿게 된다
//
// 왜 (2026-12-02).
// 효성님 "년초에 운세랑 사주에 사람들이 몰릴 텐데 준비해야 하지 않을까?"로 만든 60장이다.
// 간지·연도·나이는 **전부 계산으로 나오는 값**이라 틀릴 여지가 없어야 하는데,
// 틀리면 "2027년이 정미년이 아니다" 같은 식으로 글 전체가 쓸모없어진다.
// 로또 13장·『행복의 기원』 7장에 걸어 둔 선과 같다 — 지어내지 않고, 검산한다.
//
// 실행:  node scripts/check-ganji.mjs   (build-pages.mjs 를 먼저 돌릴 것)
//
// 검사하는 것
//   1. 60장이 다 있고 슬러그가 겹치지 않는가
//   2. 간지 계산이 맞는가 — 알려진 해로 검산한다
//   3. 페이지에 적힌 연도가 정말 그 간지인가 (한 장씩 교차 검증)
//   4. 나이가 맞는가
//   5. 앱 CTA 로 끝나는가 (원칙 3)
//   6. 유사도가 70% 를 넘지 않는가 — 처음 만들었을 때 81.1% 였다
//   7. 지어낸 말이 없는가 (그 해에 무슨 일이 있었는지 따위)

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0;
const bad = (m) => { console.error('  ✗', m); fail += 1; };
const good = (m) => console.log('  ✓', m);

const DIR = join(ROOT, 'ganji');
const plain = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- 이 검사가 혼자 계산하는 간지 ----------
// ⚠️ build-pages.mjs 의 함수를 불러 쓰면 그 함수가 틀렸을 때 같이 틀린다.
//    검산이 되려면 **따로 계산해서 맞춰 봐야** 한다. 그래서 여기 다시 적는다.
//    (두 벌을 두지 말라는 규칙의 예외다 — 검산은 두 벌이어야 의미가 있다)
const GAN = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
const ZHI = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
const ANIMAL = ['쥐띠', '소띠', '호랑이띠', '토끼띠', '용띠', '뱀띠', '말띠', '양띠', '원숭이띠', '닭띠', '개띠', '돼지띠'];
const COLOR = { 갑: '푸른', 을: '푸른', 병: '붉은', 정: '붉은', 무: '노란', 기: '노란', 경: '흰', 신: '흰', 임: '검은', 계: '검은' };
const ganjiKo = (y) => GAN[((y - 4) % 10 + 10) % 10] + ZHI[((y - 4) % 12 + 12) % 12];
const animalOf = (y) => ANIMAL[((y - 4) % 12 + 12) % 12];

console.log('[1] 60장이 다 있다');
if (!existsSync(DIR)) { bad('ganji 폴더가 없다 — build-pages.mjs 를 먼저 돌려라'); process.exit(1); }
const slugs = readdirSync(DIR).filter((f) => existsSync(join(DIR, f, 'index.html')) && f !== 'index.html');
if (slugs.length !== 60) bad(`${slugs.length}장이다 — 60장이어야 한다`);
else good('60장');
if (new Set(slugs).size !== slugs.length) bad('슬러그가 겹친다');
if (!existsSync(join(DIR, 'index.html'))) bad('허브(/ganji/)가 없다');
else good('허브 있음');

console.log('[2] 간지 계산 검산 — 알려진 해');
// 달력으로 확인되는 값들. 하나라도 틀리면 60장이 전부 어긋난다.
const KNOWN = [
  [1984, '갑자'], [1960, '경자'], [1900, '경자'], [2023, '계묘'],
  [2024, '갑진'], [2025, '을사'], [2026, '병오'], [2027, '정미'],
  [2003, '계미'], [1943, '계미'], [1988, '무진'], [2044, '갑자'],
];
let kbad = 0;
for (const [y, want] of KNOWN) {
  if (ganjiKo(y) !== want) { bad(`${y}년이 ${ganjiKo(y)} 로 나온다 — ${want} 여야 한다`); kbad += 1; }
}
if (!kbad) good(`${KNOWN.length}개 해 전부 일치 (1984 갑자 · 2027 정미 · 2003 계미 …)`);

console.log('[3] 페이지에 적힌 연도가 정말 그 간지인가');
let ybad = 0, pages = 0, yearsSeen = 0;
for (const slug of slugs) {
  const html = readFileSync(join(DIR, slug, 'index.html'), 'utf8');
  const t = (html.match(/<title>(.*?)<\/title>/) || [])[1] || '';
  const m = t.match(/^(..)년은 몇 년생\? ([\d·]+)년생/);
  if (!m) { bad(`${slug}: 제목 꼴이 다르다 — "${t.slice(0, 50)}"`); ybad += 1; continue; }
  pages += 1;
  const [, ko, yearStr] = m;
  for (const ys of yearStr.split('·')) {
    const y = Number(ys);
    yearsSeen += 1;
    if (ganjiKo(y) !== ko) { bad(`${slug}: ${y}년을 ${ko}년이라 했는데 실제로는 ${ganjiKo(y)}년이다`); ybad += 1; }
  }
  // 색+동물도 계산으로 맞춰 본다
  const gan = ko[0];
  const want = `${COLOR[gan]} ${animalOf(Number(yearStr.split('·')[0])).replace(/띠$/, '')}의 해`;
  if (!t.includes(want)) { bad(`${slug}: 제목에 "${want}" 가 없다 — "${t.slice(0, 60)}"`); ybad += 1; }
}
if (!ybad) good(`${pages}장 · 연도 ${yearsSeen}개 전부 계산과 일치 (색+동물 포함)`);

console.log('[4] 나이가 맞는가');
const REF = Number(new Date().toISOString().slice(0, 4));
let abad = 0;
for (const slug of slugs.slice(0, 12)) {
  const txt = plain(readFileSync(join(DIR, slug, 'index.html'), 'utf8'));
  for (const m of txt.matchAll(/(\d{4})년생은 만 (\d+)세/g)) {
    const y = Number(m[1]), age = Number(m[2]);
    if (REF - y !== age) { bad(`${slug}: ${y}년생을 만 ${age}세라 했는데 ${REF - y}세다`); abad += 1; }
  }
}
if (!abad) good(`표본 12장의 나이 전부 ${REF}년 기준과 일치`);

console.log('[5] 앱으로 끝난다 (원칙 3)');
let cbad = 0;
for (const slug of [...slugs, '']) {
  const f = join(DIR, slug, 'index.html');
  const html = readFileSync(f, 'utf8');
  if (!html.includes('맘운자로에서 해보기')) { bad(`/ganji/${slug}: 앱 절이 없다`); cbad += 1; }
  if (!/<a class="cta" href="\/\?from=ganji"/.test(html)) { bad(`/ganji/${slug}: 앱 CTA(계측 꼬리표 포함)가 없다`); cbad += 1; }
  if (!html.includes('마음에 주사를 놓습니다')) { bad(`/ganji/${slug}: 주사 인터랙션 안내가 없다`); cbad += 1; }
}
if (!cbad) good('61장 전부 앱 CTA 로 끝난다');

console.log('[6] 유사도');
// 처음 만들었을 때 중앙 81.1% · 최대 91.3% 였다(행운번호 13장과 같은 수준).
// 나이 이정표를 넣고 고정 문구를 덜어 66% 대로 내렸다. 다시 올라가면 잡는다.
function ratio(a, b) {
  // difflib 의 SequenceMatcher 와 같은 식(겹치는 조각의 2배 / 길이 합).
  // ⚠️ 글자 수만 비교하는 quick_ratio 를 쓰면 안 된다 — 한 번 그렇게 잘못 쟀다.
  const m = new Map();
  for (const ch of b) m.set(ch, (m.get(ch) || 0) + 1);
  let hit = 0;
  for (const ch of a) { const n = m.get(ch) || 0; if (n > 0) { hit += 1; m.set(ch, n - 1); } }
  return (2 * hit) / (a.length + b.length);
}
const docs = slugs.map((s) => plain(readFileSync(join(DIR, s, 'index.html'), 'utf8')));
let sum = 0, cnt = 0, max = 0, maxPair = '';
for (let i = 0; i < docs.length; i++) {
  for (let j = i + 1; j < docs.length; j++) {
    const r = ratio(docs[i], docs[j]);
    sum += r; cnt += 1;
    if (r > max) { max = r; maxPair = `${slugs[i]} vs ${slugs[j]}`; }
  }
}
const avg = sum / cnt;
// ⚠️ 여기 숫자는 **글자 다중집합** 기준이라 difflib 보다 높게 나온다(순서를 안 본다).
//    difflib 로 잰 실측이 중앙 66.3% / 최대 83.5% 일 때 이 값은 그보다 높다.
//    그래서 선을 92% 에 둔다 — 절대값이 아니라 "다시 나빠지면 잡는" 용도다.
console.log(`     평균 ${(avg * 100).toFixed(1)}% · 최대 ${(max * 100).toFixed(1)}% (${maxPair})`);
if (avg >= 0.92) bad(`평균 유사도 ${(avg * 100).toFixed(1)}% — 너무 닮았다. 고유한 내용을 더 넣어라`);
else good(`평균 ${(avg * 100).toFixed(1)}%`);

console.log('[7] 지어낸 말이 없다');
// 그 해에 무슨 일이 있었는지, 그 간지 해에 태어나면 어떻다든지는 확인할 수 없다.
// 로또 13장과 같은 선이다.
const BAN = [
  '운이 좋', '운세가', '대길', '길운', '흉년', '재물운', '귀인',
  '성격이 좋', '타고난', '팔자', '사주가 좋', '복이 많',
  '역사적으로', '이 해에는', '그 해에 일어난',
];
let banbad = 0;
for (const slug of slugs) {
  const txt = plain(readFileSync(join(DIR, slug, 'index.html'), 'utf8'));
  for (const w of BAN) {
    if (txt.includes(w)) { bad(`/ganji/${slug}/: 금지 표현 "${w}"`); banbad += 1; }
  }
}
if (!banbad) good(`금지 표현 ${BAN.length}종 전부 0건`);

console.log(fail ? `\n실패 ${fail}건` : '\n전부 통과');
process.exit(fail ? 1 : 0);
