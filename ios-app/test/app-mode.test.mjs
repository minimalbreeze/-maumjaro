// 아이폰 앱(마음 한 방)으로 감쌌을 때 깨지던 것들이 고쳐졌는지, 웹(맘운자로)은 그대로인지 본다.
//
// 실행:  cd ios-app && npm run build && node test/app-mode.test.mjs
//   (Playwright 가 필요하다. 이 저장소의 다른 브라우저 테스트와 같은 경로를 쓴다)
//
// 두 번 연다 —
//   웹  : 저장소 루트를 그대로 띄운다. MaumjaroApp.isApp 이 false 여야 하고 주소는 지금과 같아야 한다
//   앱  : ios-app/www 를 띄우고 Capacitor 를 흉내낸다(isNativePlatform → true)
// ⚠️ 진짜 아이폰 웹뷰(capacitor://)는 여기서 못 연다. 기기 움직임 권한·밖으로 열기는 TestFlight 로 본다.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pw from '/opt/node-tools/node_modules/playwright/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_WWW = join(HERE, '..', 'www');
const WEB = join(HERE, '..', '..');
const SITE = 'https://maumjaro.minimalbreeze.com';
let pass = 0, fail = 0;
const ok = (n, c, e) => { c ? (pass++, console.log('  PASS', n)) : (fail++, console.log('  FAIL', n, e ?? '')); };

if (!existsSync(join(APP_WWW, 'index.html'))) { console.error('www/ 가 없다 — npm run build 를 먼저'); process.exit(1); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
function serve(root, port) {
  return new Promise((res) => {
    const s = createServer(async (req, out) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let f = join(root, p);
      if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
      try { out.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' }); out.end(await readFile(f)); }
      catch { out.writeHead(404); out.end(); }
    }).listen(port, () => res(s));
  });
}

const webSrv = await serve(WEB, 8131);
const appSrv = await serve(APP_WWW, 8132);
const browser = await pw.chromium.launch();

// ---------- 웹 ----------
console.log('\n[웹] 맘운자로는 그대로다');
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto('http://localhost:8131/', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({
    has: !!window.MaumjaroApp, isApp: window.MaumjaroApp && window.MaumjaroApp.isApp,
    origin: window.MaumjaroApp && window.MaumjaroApp.origin(), path: window.MaumjaroApp && window.MaumjaroApp.path(),
    loc: location.origin, locPath: location.pathname, mjApp: document.documentElement.classList.contains('mj-app'),
    title: document.title,
  }));
  ok('app-shell 이 실렸다', r.has);
  ok('웹에서는 앱이 아니다', r.isApp === false);
  ok('공유 주소가 지금과 같다 (location.origin)', r.origin === r.loc, `${r.origin} vs ${r.loc}`);
  ok('공유 경로가 지금과 같다 (location.pathname)', r.path === r.locPath);
  ok('웹에는 mj-app 표시가 없다', !r.mjApp);
  ok('웹 제목에 맘운자로가 그대로', r.title.includes('맘운자로'), r.title);
  await ctx.close();
}

// ---------- 앱 ----------
console.log('\n[앱] 마음 한 방');
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  await ctx.addInitScript(() => {
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' };
    window.__opened = [];
    window.open = (u) => { window.__opened.push(u); return null; };
  });
  const page = await ctx.newPage();
  const cdn = [];
  page.on('request', (q) => { if (/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/.test(q.url())) cdn.push(q.url()); });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://localhost:8132/', { waitUntil: 'load' });
  await page.waitForTimeout(2500);

  const r = await page.evaluate(async () => {
    const A = window.MaumjaroApp;
    let lunar = false;
    try { await window.MaumjaroLib.lunar(); lunar = typeof window.Lunar !== 'undefined' || typeof window.Solar !== 'undefined'; } catch (e) { lunar = 'ERR ' + e.message; }
    const regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : [];
    return {
      isApp: A && A.isApp, origin: A.origin(), path: A.path(), features: A.features,
      mjApp: document.documentElement.classList.contains('mj-app'),
      lz: typeof window.LZString !== 'undefined',
      custom: window.MaumjaroRx && window.MaumjaroRx.buildCustomShareUrl
        ? window.MaumjaroRx.buildCustomShareUrl({ t: '시험' }) : null,
      lunar, swRegs: regs.length,
      title: document.title,
      bodyHasOld: document.body.innerText.includes('맘운자로'),
      nudge: !!document.getElementById('mj-update-bar'),
    };
  });
  ok('앱으로 알아본다', r.isApp === true);
  ok('<html> 에 mj-app 표시', r.mjApp);
  ok('공유 주소가 웹 주소로 나간다', r.origin === SITE, r.origin);
  ok('공유 경로가 / 다', r.path === '/', r.path);
  ok('친구 처방(커스텀) 링크가 웹 주소다', r.custom && r.custom.startsWith(SITE + '/?custom='), r.custom && r.custom.slice(0, 60));
  ok('lz-string 이 앱 안에서 실렸다', r.lz);
  ok('사주 라이브러리(lunar)가 앱 안에서 실렸다', r.lunar === true, r.lunar);
  ok('CDN 으로 나간 요청 0건', cdn.length === 0, cdn.join(', '));
  ok('서비스 워커를 등록하지 않는다', r.swRegs === 0, r.swRegs);
  ok('제목이 마음 한 방', r.title.includes('마음 한 방') && !r.title.includes('맘운자로'), r.title);
  ok('화면 글자에 맘운자로가 안 남는다', !r.bodyHasOld);
  { const want = JSON.parse(await readFile(join(HERE, '..', 'app-features.json'), 'utf8'));
    ok('스위치가 app-features.json 과 같다', JSON.stringify(r.features) === JSON.stringify(want), JSON.stringify(r.features)); }

  // 앱 안에 없는 페이지 링크 → 밖으로
  await page.evaluate(() => {
    const a = document.createElement('a'); a.href = '/privacy/'; a.id = 'mjt-link'; a.textContent = 'x';
    document.body.appendChild(a); a.click();
    const b = document.createElement('a'); b.href = '/?rx=abc'; b.id = 'mjt-self'; b.textContent = 'y';
    b.addEventListener('click', (e) => e.preventDefault());
    document.body.appendChild(b); b.click();
  });
  const opened = await page.evaluate(() => window.__opened);
  ok('/privacy/ 는 웹 주소로 밖에서 연다', opened.includes(SITE + '/privacy/'), JSON.stringify(opened));
  ok('앱 자신(/?rx=)은 밖으로 안 보낸다', opened.length === 1, JSON.stringify(opened));
  ok('페이지 오류 없음', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ---------- 상담 스위치 ----------
console.log('\n[앱] 상담 입구를 끄면 숨는다');
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => {
    window.Capacitor = { isNativePlatform: () => true };
    Object.defineProperty(window, 'MAUMJARO_APP_FEATURES', { configurable: true, get: () => ({ counseling: false }), set: () => {} });
  });
  const page = await ctx.newPage();
  await page.goto('http://localhost:8132/', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const b = document.createElement('button'); b.id = 'fortune-ai-cta-btn'; document.body.appendChild(b);
    return { cls: document.documentElement.classList.contains('mj-app-no-counsel'), display: getComputedStyle(b).display };
  });
  ok('끄면 표시가 붙는다', r.cls);
  ok('맘운 상담실 입구가 숨는다', r.display === 'none', r.display);
  await ctx.close();
}

// ---------- 외부 AI · 방문 통계: 앱에서는 밖으로 안 나간다 (2026-12-29) ----------
{
  console.log('\n[앱] 외부 AI · 방문 통계 끔');
  const want = JSON.parse(await readFile(join(HERE, '..', 'app-features.json'), 'utf8'));
  const run = async (port, app) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript((isApp) => {
      if (isApp) window.Capacitor = { isNativePlatform: () => true };
      try { localStorage.setItem('maumjaro:onboarded', '1');
        localStorage.setItem('maumjaro:sajuProfile', JSON.stringify({ name: '시험', birth: '1990-05-05', calendar: 'solar', gender: 'female' })); } catch (e) {}
    }, app);
    const hits = { ai: 0, ga: 0, cf: 0 }; const errs = [];
    await ctx.route(/workers\.dev|googletagmanager|cloudflareinsights|google-analytics/, (r) => {
      const u = r.request().url();
      if (/workers\.dev/.test(u) && !/\/feedback/.test(u)) hits.ai++;
      if (/googletagmanager|google-analytics/.test(u)) hits.ga++;
      if (/cloudflareinsights/.test(u)) hits.cf++;
      r.abort();
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`http://localhost:${port}/?splash=0`, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    // 주사 한 번 → 위로 문장(heal-ai), 운세 탭 → 운세 풀이(fortune-ai)
    try {
      await page.locator('.home-emo-grid').getByText('외로움', { exact: true }).click({ timeout: 3000 }).catch(async () => {
        await page.getByText('다른 감정 보기').click(); await page.locator('.home-emo-grid').getByText('외로움', { exact: true }).click(); });
      await page.waitForTimeout(800);
      await page.getByText('주사하기', { exact: true }).click(); await page.waitForTimeout(4000);
    } catch (e) { errs.push('flow ' + e.message.slice(0, 80)); }
    for (const v of ["fortune", "love", "rx", "home"]) { await page.evaluate((x) => document.querySelector(`.tab-btn[data-view="${x}"]`).click(), v); await page.waitForTimeout(1500); }
    const counsel = await page.evaluate(() => {
      const a = document.getElementById('fortune-ai-cta-btn'), b = document.getElementById('love-ai-cta');
      return [a, b].map((x) => (x ? getComputedStyle(x).display : 'absent'));
    });
    await ctx.close();
    return { hits, errs, counsel };
  };
  const app = await run(8132, true);
  const web = await run(8131, false);
  if (want.ai === false) ok('앱: 외부 AI 로 나간 요청 0건', app.hits.ai === 0, JSON.stringify(app.hits));
  if (want.analytics === false) ok('앱: 방문 통계로 나간 요청 0건', app.hits.ga === 0 && app.hits.cf === 0, JSON.stringify(app.hits));
  if (want.counseling === false) ok('앱: 상담실·속풀이 입구가 안 보인다', app.counsel.every((d) => d === 'none' || d === 'absent'), app.counsel.join(','));
  ok('앱: 페이지 오류 없음', app.errs.length === 0, app.errs.join(' | '));
  // GA 는 index.html 이 localhost 에서 스스로 안 돈다(앱 주소도 capacitor://localhost 라 앱에선 원래 꺼져 있다).
  // 그래서 웹 쪽은 Cloudflare 집계로 "그대로 나간다"를 본다.
  ok('웹: 방문 집계(Cloudflare)는 그대로 나간다', web.hits.cf > 0, JSON.stringify(web.hits));
  ok('웹: AI 풀이도 그대로 부른다', web.hits.ai > 0, JSON.stringify(web.hits));
}

// ---------- 설정 고지 (앱만) ----------
{
  console.log('\n[앱] 설정 맨 아래 고지');
  const html = await readFile(join(APP_WWW, 'index.html'), 'utf8');
  const webHtml = await readFile(join(WEB, 'index.html'), 'utf8');
  ok('앱: 진단·치료가 아니라는 고지가 설정에 있다', /id="mj-app-disclaimer"[^>]*>[^<]*진단이나 치료가 아니에요[^<]*109/.test(html));
  ok('웹: 고지 줄이 안 생긴다', !webHtml.includes('mj-app-disclaimer'));
}

// ---------- 용량 표기: 앱만 "눈금 N", 웹은 "N mg" 그대로 ----------
{
  console.log('\n[용량 표기]');
  const ctx = await browser.newContext();
  const read = async (port) => {
    const page = await ctx.newPage();
    if (port === 8132) await page.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true }; });
    await page.goto(`http://localhost:${port}/`, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const S = (window.MaumjaroCore && window.MaumjaroCore.SYMPTOMS) || {};
      const vals = Object.values(S).map((s) => s.mg);
      return { vals, anger: S.anger && S.anger.mg, html: document.getElementById('dose-tag-mg')?.textContent };
    });
    await page.close();
    return r;
  };
  const web = await read(8131), app = await read(8132);
  ok('웹: 감정 용량은 mg 그대로', web.vals.length > 0 && web.vals.every((v) => /^\d+(\.\d+)?mg$/.test(v)), web.vals.join(','));
  ok('앱: 감정 용량에 mg 가 하나도 없다', app.vals.length === web.vals.length && app.vals.every((v) => /^눈금 \d+(\.\d+)?$/.test(v)), app.vals.join(','));
  ok('앱: 숫자는 웹과 같다', app.vals.every((v, i) => v.replace('눈금 ', '') + 'mg' === web.vals[i]));
  ok('앱: 화면 자리표시도 mg 없음', app.html && !/mg/.test(app.html), app.html);
  await ctx.close();
}

await browser.close();
webSrv.close(); appSrv.close();
console.log(`\n=== ${pass} pass / ${fail} fail ===`);
process.exit(fail ? 1 : 0);
