// 맘운자로 웹앱을 아이폰 앱(마음 한 방)에 넣을 www/ 로 모은다.
//
// 퇴사할게요(toesa/scripts/build-www.mjs)와 같은 방식이다 — 파일을 모으고,
// Capacitor 가 이 폴더를 앱 안에 넣는다(`npx cap sync ios`).
//
// ⚠️ **저장소의 웹 파일은 한 글자도 바꾸지 않는다.** 아래 바꾸기는 전부 www/ 사본에서만 한다.
//    웹(맘운자로)은 그대로 검색을 받고, 앱(마음 한 방)만 이름과 몇 가지가 다르다.
//
// 하는 일
//   1. index.html 이 부르는 파일 + tarot/ 도판 + 아이콘만 모은다
//      (검색용 페이지 281장·ai-surprise·sports-news·초안은 앱에 필요 없다)
//   2. CDN 에서 받던 라이브러리 셋을 앱 안에 넣는다 — 인터넷이 없어도 공유·사주·이미지 저장이 되게
//   3. 화면에 보이는 이름 "맘운자로" → "마음 한 방" (2026-12-28 효성님 결정). 조사도 맞춘다
//   4. 켜고 끄는 스위치(app-features.json)를 심는다
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..');        // ios-app/
const WEB = join(APP, '..');         // 저장소 루트 = 맘운자로 웹
const OUT = join(APP, 'www');
const require = createRequire(join(APP, 'package.json'));

const APP_NAME = '마음 한 방';
const WEB_NAME = '맘운자로';

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);

// ---------- 1. 모을 파일 ----------
const index = readFileSync(join(WEB, 'index.html'), 'utf8');
const referenced = new Set();
for (const m of index.matchAll(/(?:src|href)="([^"#:]+?\.(?:js|css|json|png|svg|jpg))(?:\?[^"]*)?"/g)) {
  referenced.add(m[1].replace(/^\.\//, ''));
}
const ALWAYS = ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png', 'manifest.json'];
for (const f of ALWAYS) referenced.add(f);
// 앱에서 쓰지 않는 것: 서비스 워커(app-shell 이 등록을 막는다), AI 프록시 Worker 원본(서버에 따로 배포)
for (const f of ['sw.js', 'deepseek-worker.js']) referenced.delete(f);

const missing = [];
for (const f of [...referenced].sort()) {
  const src = join(WEB, f);
  if (!existsSync(src)) { missing.push(f); continue; }
  mkdirSync(dirname(join(OUT, f)), { recursive: true });
  cpSync(src, join(OUT, f));
}
cpSync(join(WEB, 'tarot'), join(OUT, 'tarot'), { recursive: true });
cpSync(join(WEB, 'index.html'), join(OUT, 'index.html'));
if (missing.length) {
  console.error('index.html 이 부르는데 없는 파일:', missing.join(', '));
  process.exit(1);
}

// ---------- 2. CDN 라이브러리를 앱 안으로 ----------
const VENDOR = [
  { url: 'https://cdnjs.cloudflare.com/ajax/libs/lz-string/1.5.0/lz-string.min.js', pkg: 'lz-string/libs/lz-string.min.js', out: 'vendor/lz-string.min.js' },
  { url: 'https://cdn.jsdelivr.net/npm/lunar-javascript@1.7.7/lunar.js', pkg: 'lunar-javascript/lunar.js', out: 'vendor/lunar.js' },
  { url: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', pkg: 'html2canvas/dist/html2canvas.min.js', out: 'vendor/html2canvas.min.js' },
];
mkdirSync(join(OUT, 'vendor'), { recursive: true });
let html = readFileSync(join(OUT, 'index.html'), 'utf8');
for (const v of VENDOR) {
  if (!html.includes(v.url)) { console.error(`index.html 에서 ${v.url} 를 못 찾았다 — 판이 바뀌었으면 여기도 고쳐라`); process.exit(1); }
  cpSync(require.resolve(v.pkg), join(OUT, v.out));
  html = html.split(v.url).join(v.out);
}

// ---------- 3. 이름 바꾸기 ----------
// "맘운자로"는 받침 없는 말(로)이고 "마음 한 방"은 받침 있는 말(방)이라, 바로 붙은 조사도 바꿔야 한다.
// 2026-12-28 기준 앱 파일에 109곳, 그중 조사가 바로 붙은 곳은 7곳(에·라·는·를·의)이다.
// ⚠️ 긴 조사부터 본다("라고"를 "라"보다 먼저). 에·의·에서·입니다 는 받침과 상관없어 그대로 둔다.
const PARTICLE = [
  ['라고', '이라고'], ['예요', '이에요'], ['여서', '이어서'],
  ['는', '은'], ['가', '이'], ['를', '을'], ['와', '과'], ['로', '으로'],
  ['라', '이라'], ['야', '이야'], ['랑', '이랑'],
];
function rename(text) {
  let n = 0;
  for (const [a, b] of PARTICLE) {
    text = text.split(WEB_NAME + a).map((part, i) => (i ? (n += 1, APP_NAME + b + part) : part)).join('');
  }
  text = text.split(WEB_NAME).map((part, i) => (i ? (n += 1, APP_NAME + part) : part)).join('');
  return { text, n };
}
let renamed = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'vendor' && name !== 'tarot') walk(p); continue; }
    if (!['.js', '.html', '.css', '.json'].includes(extname(name))) continue;
    if (p === join(OUT, 'index.html')) continue; // 아래에서 따로
    const r = rename(readFileSync(p, 'utf8'));
    renamed += r.n;
    writeFileSync(p, r.text);
  }
}
walk(OUT);
{ const r = rename(html); html = r.text; renamed += r.n; }

// ---------- 3-2. 용량 표기 "15.5mg" → "눈금 15.5" (2026-12-28 효성님 "앱에서만 바꿔줘") ----------
// 앱스토어 심사에서 약처럼 보일 수 있는 자리 중 가장 약 같은 것이 mg 였다. 숫자는 그대로 두고
// 단위만 뺀다 — 같은 감정이 웹과 앱에서 같은 숫자로 보여야 글을 보고 들어온 사람이 안 헷갈린다.
// "눈금"은 원래 이 값을 부르던 말이다(CLAUDE.md "기존 눈금(가벼움 1 ~ 분노 15.5)").
// ⚠️ app.js 원본은 안 건드린다. 사본의 SYMPTOMS 데이터 줄만 바꾼다. 로직은 symptom.mg 를 그대로 읽는다.
{
  const appJs = join(OUT, 'app.js');
  let src = readFileSync(appJs, 'utf8');
  const keys = (src.match(/\bmg: '/g) || []).length;
  let doses = 0;
  src = src.replace(/\bmg: '(\d+(?:\.\d+)?)mg'/g, (_, v) => (doses += 1, `mg: '눈금 ${v}'`));
  if (!keys || doses !== keys) { console.error(`app.js 의 mg 값 ${keys}개 중 ${doses}개만 바꿨다 — 꼴이 바뀌었으면 여기도 고쳐라`); process.exit(1); }
  writeFileSync(appJs, src);
  // index.html 의 자리표시(데이터가 들어오기 전 잠깐 보이는 값)
  let ph = 0;
  html = html.replace(/(id="(?:dose-tag-mg|dose-preview-badge)">)(\d+(?:\.\d+)?)mg</g, (_, a, v) => (ph += 1, `${a}눈금 ${v}<`));
  if (ph !== 2) { console.error(`index.html 용량 자리표시 ${ph}/2 — 꼴이 바뀌었으면 여기도 고쳐라`); process.exit(1); }
  console.log(`용량 표기 ${doses}개 + 자리표시 ${ph}개 → "눈금 N"`);
}

// ---------- 3-3. "설치 없이" 약속 (2026-12-28) ----------
// 웹은 "설치도 가입도 없이 30초"를 약속하는데, 앱은 이미 설치한 사람이 본다. 앱에서만 "가입 없이"로 둔다.
{
  const SWAP = [
    ['<div class="mj-splash-note">설치도 가입도 없이 30초 · 무료</div>', '<div class="mj-splash-note">가입 없이 30초 · 무료</div>'],
    ['<span>무료</span><span>설치 없이</span><span>30초</span>', '<span>무료</span><span>가입 없이</span><span>30초</span>'],
  ];
  for (const [a, b] of SWAP) {
    if (!html.includes(a)) { console.error(`index.html 에서 못 찾았다: ${a} — 문구가 바뀌었으면 여기도 고쳐라`); process.exit(1); }
    html = html.split(a).join(b);
  }
}

// ---------- 3-4. 외부 AI 끄기 · 방문 통계 끄기 (2026-12-29 효성님 결정) ----------
// 애플 심사 규칙 5.1.2(i)(2025-11): 개인정보를 외부 AI 로 보내려면 미리 알리고 명시적 동의를 받아야 한다.
// 첫 버전은 동의 화면을 만들지 않고 AI 를 끈다. AI 를 쓰는 파일들은 원래 "주소가 비면 조용히
// 미리 쓴 문장만 보여준다"로 짜여 있어서(fortune-ai·rx-ai·heal-ai·타로 리딩·연애 속풀이),
// 주소 한 줄을 비우면 전부 그 길로 간다. "개발자에게 한마디"는 AI 가 아니라 문의 창구라 살린다.
{
  const features0 = JSON.parse(readFileSync(join(APP, 'app-features.json'), 'utf8'));
  if (features0.ai === false) {
    const fp = join(OUT, 'fortune.js');
    let f = readFileSync(fp, 'utf8');
    const m = f.match(/const AI_MAUMUN_PROXY_URL = '([^']+)';/);
    if (!m) { console.error('fortune.js 에서 AI_MAUMUN_PROXY_URL 을 못 찾았다'); process.exit(1); }
    f = f.replace(m[0], "const AI_MAUMUN_PROXY_URL = ''; // 앱 빌드: 외부 AI 끔");
    writeFileSync(fp, f);
    const bp = join(OUT, 'feedback.js');
    let fb = readFileSync(bp, 'utf8');
    const line = "const u = (F && F.AI_PROXY_URL) || '';";
    if (!fb.includes(line)) { console.error('feedback.js 의 주소 줄이 바뀌었다 — 여기도 고쳐라'); process.exit(1); }
    fb = fb.replace(line, `const u = '${m[1]}'; // 앱 빌드: AI 는 꺼도 문의 창구는 산다`);
    writeFileSync(bp, fb);
    console.log('외부 AI 끔 (문의 창구는 유지)');
  }
  if (features0.analytics === false) {
    const ga = '    if (off) return;';
    if (!html.includes(ga)) { console.error('index.html 의 GA 차단 줄을 못 찾았다'); process.exit(1); }
    html = html.replace(ga, "    if (off || (window.MAUMJARO_APP_FEATURES && window.MAUMJARO_APP_FEATURES.analytics === false)) return;");
    const before = html.length;
    html = html.replace(/<script[^>]*static\.cloudflareinsights\.com[^>]*><\/script>\n?/g, '');
    if (html.length === before) { console.error('Cloudflare 집계 줄을 못 찾았다'); process.exit(1); }
    console.log('방문 통계 끔 (GA·Cloudflare)');
  }
}

// ---------- 3-5. 설정 맨 아래 고지 한 줄 (2026-12-29) ----------
// "처방·주사"는 비유인데, 웹에는 그걸 말하는 문장이 검색용 데이터·noscript 에만 있고 화면에는 없었다.
// 앱스토어 심사(1.4.1)는 화면을 본다. 홈은 한 화면 규칙이 있어 건드리지 않고, 설정 맨 아래에만 둔다.
// 글씨는 바로 위 "초기화" 안내와 같은 클래스라 색·크기·명암비가 이미 검증된 것이다.
{
  const anchor = '    <button id="settings-close-btn" class="settings-close">닫기</button>';
  if (!html.includes(anchor)) { console.error('설정 닫기 버튼 줄을 못 찾았다'); process.exit(1); }
  html = html.replace(anchor, `    <p class="settings-reset-hint" id="mj-app-disclaimer">${APP_NAME}은 마음에 한마디를 건네는 앱이에요. "처방"과 "주사"는 비유이고, 의학적·심리학적 진단이나 치료가 아니에요. 마음이 많이 힘드실 때는 자살예방 상담전화 109(24시간, 무료)로 연락해 주세요.</p>\n${anchor}`);
}

// ---------- 4. 스위치 ----------
const features = JSON.parse(readFileSync(join(APP, 'app-features.json'), 'utf8'));
const shellTag = '<script src="app-shell.js';
if (!html.includes(shellTag)) { console.error('index.html 에 app-shell.js 가 없다'); process.exit(1); }
html = html.replace(shellTag, `<script>window.MAUMJARO_APP_FEATURES = ${JSON.stringify(features)};</script>\n${shellTag}`);
writeFileSync(join(OUT, 'index.html'), html);

const left = (html.match(new RegExp(WEB_NAME, 'g')) || []).length;
console.log(`www/ 준비 완료 — 파일 ${referenced.size + 1}개 + tarot/ + vendor ${VENDOR.length}개 · 이름 ${renamed}곳 바꿈 · 남은 "${WEB_NAME}" ${left}곳 · 스위치 ${JSON.stringify(features)}`);
