// 검색용 정적 페이지 생성기
//
// 왜 필요한가
//   맘운자로는 SPA라서 구글이 보는 것은 index.html 한 장, 그것도 버튼 라벨 1,283자뿐이다.
//   MBTI 16유형·타로 22장·별자리 12·띠 12·혈액형 4의 실제 내용은 전부 JS가 클릭 후에
//   그리기 때문에 크롤러에게는 존재하지 않는다. 그래서 구글이 "색인할 가치 없음"으로
//   판단하고 색인을 안 한다(네이버는 문턱이 낮아 되고 있다).
//
//   이 스크립트는 앱이 이미 갖고 있는 데이터로 서버가 바로 내려주는 HTML 페이지를 만든다.
//   페이지 1장 → 66장. 각 페이지는 하나의 검색 의도("INFP 특징", "바보 카드 의미")에
//   답하고, 하단에서 앱으로 보낸다.
//
// 원칙
//   - 내용을 여기에 베껴 쓰지 않는다. 전부 *-data.js에서 읽는다.
//     (베껴 두면 앱과 반드시 어긋난다 — fb-content.mjs와 같은 이유)
//   - 앱 코드는 한 줄도 건드리지 않는다. 읽기만 한다.
//   - 생성물은 리포에 커밋되어 GitHub Pages가 그대로 서빙한다. 빌드 도구 없음.
//
// 실행: node scripts/build-pages.mjs
//
// 예외 하나: scripts/data/emotion-copy.mjs
//   "내용을 여기에 베껴 쓰지 않는다"는 위 원칙의 유일한 예외다. 감정 페이지 23장이
//   서로 85% 똑같아서 구글이 "크롤링됨 – 색인 생성 안 됨"으로 묶어버렸고, 앱 데이터만으로는
//   그 이상 달라질 수가 없었다. 앱에 없는 내용이므로 앱과 어긋날 일도 없다.
//   자세한 사정은 그 파일 머리말에 적어뒀다.

import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadSymptoms } from './lib/symptoms.mjs';
import { EMOTION_COPY } from './data/emotion-copy.mjs';
import { ATHLETE_MBTI } from './data/athletes.mjs';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const SITE = 'https://maumjaro.minimalbreeze.com';

// 브라우저용 IIFE를 가짜 window 위에서 실행해 데이터만 꺼낸다.
// 우리 리포의 파일만 대상으로 하며, 외부에서 받아온 코드는 실행하지 않는다.
async function loadData(file, key) {
  const src = await readFile(join(ROOT, file), 'utf8');
  const w = {};
  new Function('window', src)(w);
  const data = w[key];
  if (!data) throw new Error(`${file}에서 ${key}를 읽지 못했습니다.`);
  return data;
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 한국어 조사를 앞말의 받침에 따라 골라 준다. 조사만 돌려주므로
// `${esc(값)}${josa(값, '은', '는')}` 처럼 esc() 뒤에 붙여 쓴다
// (esc()를 거친 문자열은 끝이 &quot; 같은 엔티티일 수 있어 받침 판별에 쓰면 안 된다).
//
// 이게 없어서 데이터 값마다 조사가 틀려 있었다. 예를 들어 별자리 소개문은
// `${s.trait}는` 으로 고정돼 있어서 trait이 전부 "…사람"으로 끝나는 탓에
// 12개 페이지 모두 "…하는 사람는 강점이지만"이 나왔다. 타로도 "교황가",
// "연인는", "힘와", "새 시작가"처럼 카드 이름과 키워드에서 같은 문제가 났다.
//
// 새로 문장을 쓸 때도 데이터 값 뒤에는 조사를 직접 박지 말고 이걸 쓸 것.
function josa(word, withBatchim, withoutBatchim) {
  const last = String(word == null ? '' : word).trim().slice(-1);
  if (!last) return withoutBatchim;
  const code = last.charCodeAt(0);
  const isHangulSyllable = code >= 0xac00 && code <= 0xd7a3;
  // 한글 음절이 아니면(숫자·영문·기호) 받침 없는 쪽을 쓴다.
  // 이 리포의 값 중에는 MBTI 코드(ENFP 등)가 여기 해당하는데, 마지막 글자가
  // 항상 J("제이") 아니면 P("피")라 받침 없는 쪽이 실제 발음과도 맞는다.
  if (!isHangulSyllable) return withoutBatchim;
  return (code - 0xac00) % 28 !== 0 ? withBatchim : withoutBatchim;
}

const today = () => new Date().toISOString().slice(0, 10);

// 문장 끝 마침표를 떼어낸다. 데이터 값을 문장 가운데에 끼워 넣을 때 쓴다
// (trait은 "…가 먼저다."처럼 마침표까지 들고 있어서 그대로 넣으면 문장이 두 번 끝난다).
const noDot = (v) => String(v == null ? '' : v).trim().replace(/[.。]$/, '');

// ---------- AI 답변엔진(GEO) ----------
// ChatGPT·Perplexity·구글 AI 개요는 페이지를 처음부터 끝까지 읽고 요약해 주지 않는다.
// 질문에 그대로 갖다 붙일 수 있는 "떼어내도 말이 되는 한 덩어리"를 찾아 인용한다.
// 그래서 페이지마다 두 가지를 더 준다.
//
//   answer — 제목 바로 아래 2~3문장. 주어를 대명사로 쓰지 않는다.
//            "이 유형은"이 아니라 "INFP는"으로 시작해야 떼어내도 뜻이 산다.
//   faq    — 실제 검색 질문 모양의 Q&A. 눈에 보이는 본문과 FAQPage 구조화 데이터로
//            같은 내용을 두 번 내려준다. 둘이 어긋나면 구글이 통째로 무시한다.
//
// 내용은 여기서 지어내지 않는다. 본문과 똑같이 *-data.js 값으로만 조립한다.
function faqLd(faq) {
  return `,\n{"@type":"FAQPage","mainEntity":[${faq.map((f) => `{"@type":"Question","name":${JSON.stringify(f.q)},"acceptedAnswer":{"@type":"Answer","text":${JSON.stringify(f.a)}}}`).join(',')}]}`;
}
function faqHtml(faq) {
  return `\n<h2>자주 묻는 질문</h2>\n${faq.map((f) => `<div class="faq"><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></div>`).join('\n')}`;
}

// ---------- 페이지 껍데기 ----------
// 앱과 같은 팔레트를 쓰되 CSS는 이 파일 안에 인라인으로 둔다.
// style.css(80KB)를 불러오면 내용 없는 페이지에 앱 전체 스타일이 딸려와 느려진다.
// ---------- 쿠팡 파트너스 광고 ----------
//
// 2026-11-16 효성님 지시로 넣었다. "노출은 느는데 사용자는 제자리"라서
// 검색용 페이지에서라도 수익을 보자는 것이다.
//
// ⚠️ 기대를 정확히 적어 둔다. 광고는 **노출이 아니라 방문자**에게 붙는다.
// 2026-11-15 기준 네이버 30일 노출 6.1만 / 클릭 280 이고, 광고가 보이는
// 모수는 6.1만이 아니라 **280** 이다. 그리고 우리 유입 1위는 `2029년 띠`
// 같은 정보 검색이라 구매 의도가 가장 낮은 축이다
// (`sports-news/config/revenue.md`: 클릭이 나는 글은 "골프장에 가려는 사람").
// 큰돈이 나올 자리가 아니다. 그래도 비용이 0이고 되돌릴 수 있어서 한다.
//
// ⚠️ **감정 28장에는 넣지 않는다**(2026-11-16 효성님 승인).
// /emotion/depression/ · selfblame · breakup 은 우울·자책·이별로 검색해
// 들어온 사람이 보는 자리다. 앱 밖이긴 해도 "마음이 힘들어 들어온 사람에게
// 광고를 보여주지 않는다"(루트 지시서, 2026-11-08)와 같은 선이다.
// 실리로도 같다 — 감정 페이지는 구매 의도가 0에 가까워 수익은 없고 선만 넘는다.
//
// ⚠️ **앱 안(`index.html`)에는 절대 넣지 않는다.** 이 함수는 검색용 생성
// 페이지만 만든다. 앱은 이 스크립트가 손대지 않는다.
//
// 광고 정책(2026-11-10 `sports-news/CLAUDE.md`)을 그대로 지킨다.
//   · 고지문을 **광고보다 앞에**, 12px 이상, 명암비 4.5 이상
//     (`--dim` #8a7355 은 배경 #fff8f3 위에서 4.28 이라 못 쓴다. #6b573d = 6.54)
//   · 본문과 광고 사이에 여백을 둔다 — 콘텐츠처럼 보이지 않게
//   · 전면 팝업·하단 고정바를 쓰지 않는다. 여기는 읽는 페이지다
//   · 제휴사가 준 코드는 손대지 않는다(subId 만 우리가 채운다)
//
// subId 는 **어디서 난 수익인지 재려고** 넣는다. sports-news 쪽은 지금
// `subId:null` 이라 그걸 모르고, 그래서 `revenue.md` 가 비어 있다.
// 한 달 뒤 쿠팡 리포트에서 띠/연도/타로 중 무엇이 돈이 되는지 갈린다.
const COUPANG_ID = 872203;
const COUPANG_TRACKING = 'AF3646181';

// ⚠️⚠️ 지금은 **꺼져 있다**(2026-11-19 효성님 지시).
//
//   "내가 실업급여를 신청하는데 수익이 있으면 안된다고 하더라고,
//    일단 쿠팡파트너스 올라간거를 내려줘 필요할때 다시 올려 달라고 할께"
//
// 수익이 생기면 실업급여 신청에 걸린다. 그래서 돈이 들어올 구멍을 막는 것이
// 먼저다 — 광고 수익보다 실업급여가 비교할 수 없이 크다.
//
// 코드는 **지우지 않았다.** 효성님이 "필요할 때 다시 올려 달라"고 했으므로
// 다시 켜려면 아래 한 줄을 `true` 로 바꾸고 `node scripts/build-pages.mjs` 를
// 돌리면 끝이다. subId 표도 그대로 남겨 뒀다.
// ⚠️ 끌 때는 **생성된 207장을 다시 빌드해야** 실제로 내려간다. 스위치만 바꾸고
//    빌드를 안 하면 사이트에는 광고가 그대로 떠 있다.
// ⚠️ 쿠팡 파트너스 **계정 쪽은 내가 못 건드린다.** 효성님 계정 안의 일이라,
//    제휴 자체를 정지해야 한다면 쿠팡에서 직접 해야 한다. 사이트에서 코드가
//    빠지면 클릭이 0이 되니 수익은 더 안 생긴다.
const ADS_ON = false;

// 광고를 넣지 않는 페이지. 감정 28장은 ADS_ON 과 무관하게 영원히 제외다.
function adsAllowed(url) {
  if (!ADS_ON) return false;
  return !/^\/emotion\//.test(url);
}

// 페이지를 묶음으로 가른다. 광고 subId 와 **앱 유입 계측이 같은 이름을 쓴다** —
// 두 벌로 만들면 한쪽이 썩는다.
// ⚠️ 영문·숫자만 쓴다(쿠팡 subId 와 GA 파라미터 둘 다 그게 안전하다).
function pageKind(url) {
  if (/^\/animal\/year\//.test(url)) return 'year';
  if (/^\/animal\/[a-z]+\/lucky\//.test(url)) return 'lucky';
  if (/^\/animal\//.test(url)) return 'animal';
  if (/^\/zodiac\//.test(url)) return 'zodiac';
  if (/^\/tarot\//.test(url)) return 'tarot';
  if (/^\/mbti\//.test(url)) return 'mbti';
  if (/^\/match\//.test(url)) return 'match';
  if (/^\/happiness\//.test(url)) return 'happy';
  if (/^\/ganji\//.test(url)) return 'ganji';
  // 감정은 광고에서는 안 쓰이지만(adsAllowed 가 거른다) 계측에서는 가장 중요하다.
  // 2026-11-27 실측에서 CTR 이 연도의 50~100배였다(`배신감` 10.3% vs `2016년 띠` 0.1%).
  if (/^\/emotion\//.test(url)) return 'emotion';
  return 'etc';
}

// 수익을 가르는 꼬리표. 분류는 pageKind 와 같은 것을 쓴다.
function adSubId(url) {
  return pageKind(url);
}

// slot: 'mid'(본문 아래) | 'foot'(맨 아래). 한 페이지에 둘뿐이다.
function adBlock(url, slot) {
  if (!adsAllowed(url)) return '';
  const sub = `${adSubId(url)}-${slot}`;
  return `
<div class="ad">
  <p class="ad-note">이 글은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다</p>
  <script src="https://ads-partners.coupang.com/g.js"></script>
  <script>
    new PartnersCoupang.G({"id":${COUPANG_ID},"trackingCode":"${COUPANG_TRACKING}","subId":"${sub}","template":"carousel","width":"100%","height":"140"});
  </script>
</div>`;
}

function shell({ url, title, desc, h1, sub, body, breadcrumb, keywords, answer, faq }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
${keywords ? `<meta name="keywords" content="${esc(keywords)}" />` : ''}
<link rel="canonical" href="${SITE}${url}" />
<meta property="og:type" content="article" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${SITE}${url}" />
<meta property="og:image" content="${SITE}/og-image-v2.jpg" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<!-- 구조화 데이터. 이 페이지들은 "크롤링은 됐는데 색인이 안 되는" 상태에 있다.
     본문이 짧고 서로 비슷한 생성 페이지라, 검색엔진이 각 페이지의 정체와 위치를
     스스로 알아내기 어렵다. 어떤 글이고 사이트 어디에 속하는지를 명시해 준다. -->
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
{"@type":"Article","headline":${JSON.stringify(title)},"description":${JSON.stringify(desc)},
 "inLanguage":"ko","mainEntityOfPage":{"@type":"WebPage","@id":"${SITE}${url}"},
 "image":"${SITE}/og-image-v2.jpg",
 "dateModified":"${today()}",
 ${keywords ? `"keywords":${JSON.stringify(keywords)},` : ''}
 ${answer ? `"abstract":${JSON.stringify(answer)},` : ''}
 "author":{"@type":"Organization","name":"맘운자로","url":"${SITE}/"},
 "publisher":{"@type":"Organization","name":"minimalbreeze","url":"https://minimalbreeze.com/"},
 "isPartOf":{"@type":"WebSite","name":"맘운자로","url":"${SITE}/"}},
{"@type":"BreadcrumbList","itemListElement":[
 {"@type":"ListItem","position":1,"name":"맘운자로","item":"${SITE}/"},
 {"@type":"ListItem","position":2,"name":"전체 목록","item":"${SITE}/guide/"},
 {"@type":"ListItem","position":3,"name":${JSON.stringify(h1)},"item":"${SITE}${url}"}]}${faq && faq.length ? faqLd(faq) : ''}
]}
</script>
<!-- GA4. 이게 없어서 63개 페이지의 방문이 통째로 집계에서 빠져 있었다(2026-09).
     "페이지 조회수"에 홈 하나만 잡히던 이유다 — 검색으로 사람이 들어와도 보이지 않으니
     SEO를 해놓고 성과를 확인할 수단이 없었다. index.html의 스니펫과 같은 동작을 하되,
     이 페이지들은 정적이라 로컬 서버 예외 처리만 남기고 최소한으로 넣는다. -->
<script>
  (function () {
    var h = location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || h === '' || h.endsWith('.local')) return;
    // 내 방문 빼기(?noga=1). 홈에서 한 번 켜두면 localStorage가 같은 origin이라
    // 이 페이지들에도 그대로 적용된다. 여기서는 표시만 읽고, 켜고 끄는 건 홈이 한다.
    try { if (localStorage.getItem('maumjaro:noAnalytics') === '1') return; } catch (e) {}
    var id = 'G-TPJ8FPW0W0';
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id, { anonymize_ip: true });
  })();
</script>
<script>
// 앱으로 가는 링크를 눌렀는지 센다 (2026-11-28 효성님 지시).
//
// 왜. 네이버 클릭이 30일 560 인데 앱 활성이 안 늘었다. 그런데 **몇 명이 앱까지
// 넘어오는지 아무도 재고 있지 않았다.** 이걸 모르면 무엇을 고쳐도 효과를 못 잰다.
//
// 두 가지를 따로 잰다. 둘이 다른 숫자다.
//   · 눌렀다 → 여기 보내는 'app_cta_click'
//   · 도착했다 → 링크에 붙은 '?from=' 이 앱 페이지뷰의 주소에 남는다
// 누르고 안 기다리는 사람이 있으므로 둘을 갈라 놔야 한다. 그리고 이벤트가
// 유실돼도 '?from=' 이 남으니 **한쪽이 죽어도 다른 쪽으로 읽을 수 있다.**
//
// ⚠️ 링크를 막지 않는다. event_callback 으로 기다리면 그만큼 느려진다.
//    GA4 는 beacon 으로 보내므로 페이지를 떠나도 대개 도착한다. 못 가면
//    '?from=' 쪽으로 읽으면 된다 — 사람을 기다리게 하는 것보다 낫다.
// ⚠️ 개인을 식별하는 값을 담지 않는다. 묶음 이름과 자리뿐이다.
(function () {
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-cta]') : null;
    if (!a) return;
    if (typeof window.gtag !== 'function') return;   // 내 방문 빼기 중이면 조용히 지나간다
    try {
      window.gtag('event', 'app_cta_click', {
        kind: a.getAttribute('data-cta'),            // year · emotion · lucky …
        spot: a.getAttribute('data-spot'),           // main(본문 끝 큰 버튼) · footer
      });
    } catch (err) { /* 재는 것 때문에 링크가 막히면 안 된다 */ }
  }, true);
})();
</script>
<style>
:root{--bg:#fff8f3;--card:#fff;--line:#efe2d6;--tx:#3d3324;--dim:#8a7355;--a:#ff9166;--b:#b779ef}
*{box-sizing:border-box}
body{margin:0;background:linear-gradient(180deg,#fff8f3,#ffeef5 60%,#f2ecfb);color:var(--tx);
 font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;
 line-height:1.8;font-size:16px}
.wrap{max-width:720px;margin:0 auto;padding:20px 18px 60px}
nav.bc{font-size:13px;color:var(--dim);margin-bottom:18px}
nav.bc a{color:var(--dim)}
h1{font-size:26px;line-height:1.35;margin:0 0 6px}
.sub{color:var(--dim);font-size:15px;margin:0 0 24px}
h2{font-size:19px;margin:32px 0 10px;padding-top:4px}
h3{font-size:16px;margin:22px 0 8px}
p{margin:0 0 14px;word-break:keep-all}
ul{margin:0 0 16px;padding-left:20px}
li{margin-bottom:6px;word-break:keep-all}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin:18px 0}
.card .k{font-size:12.5px;font-weight:800;color:var(--a);margin:0 0 4px}
.answer{background:var(--card);border-left:4px solid var(--a);border-radius:0 14px 14px 0;
 padding:15px 18px;margin:0 0 26px;font-size:16.5px}
.answer p{margin:0}
.faq{border-bottom:1px solid var(--line);padding-bottom:4px;margin-bottom:4px}
.faq h3{margin:16px 0 6px;font-size:15.5px}
.faq p{margin:0 0 12px}
.tells{background:rgba(183,121,239,.07);border-radius:12px;padding:12px 16px 12px 30px;margin:0 0 14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin:14px 0}
.grid a{display:block;padding:11px 12px;border-radius:12px;background:var(--card);
 border:1px solid var(--line);color:var(--tx);text-decoration:none;font-size:14px;font-weight:600}
.tw{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:14px 0}
table{width:100%;border-collapse:collapse;font-size:14.5px;background:var(--card);
 border-radius:12px;overflow:hidden}
th,td{border:1px solid var(--line);padding:8px 10px;text-align:left;word-break:keep-all}
th{background:#faf5ef;font-weight:800;font-size:13.5px;white-space:nowrap}
td a{color:var(--tx)}
.cta{display:block;text-align:center;margin:30px 0 10px;padding:16px;border-radius:14px;
 background:linear-gradient(135deg,var(--a),#ffc66b);color:#fff;font-weight:800;
 text-decoration:none;font-size:17px}
.note{font-size:13px;color:var(--dim);margin-top:26px}
/* 쿠팡 광고. 본문과 또렷이 떨어뜨려 콘텐츠로 안 읽히게 한다(광고 정책).
   고지문 색 #6b573d 은 배경 #fff8f3 위에서 명암비 6.54 — var(--dim)은 4.28이라 못 쓴다. */
.ad{margin:34px 0;padding:14px 0 4px;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.ad-note{font-size:12px;line-height:1.5;color:#6b573d;margin:0 0 10px}
footer{margin-top:40px;padding-top:18px;border-top:1px solid var(--line);font-size:13px;color:var(--dim)}
footer a{color:var(--dim)}
</style>
</head>
<body>
<div class="wrap">
<nav class="bc">${breadcrumb}</nav>
<h1>${esc(h1)}</h1>
<p class="sub">${esc(sub)}</p>
${answer ? `<div class="answer"><p>${esc(answer)}</p></div>` : ''}
${body}
${adBlock(url, 'mid')}
${faq && faq.length ? faqHtml(faq) : ''}
<a class="cta" href="/?from=${pageKind(url)}" data-cta="${pageKind(url)}" data-spot="main">💉 맘운자로에서 직접 해보기</a>
<p class="note">설치도 가입도 없이 30초. 무료입니다.</p>
${adBlock(url, 'foot')}
<footer>
  <p><a href="/?from=${pageKind(url)}f" data-cta="${pageKind(url)}" data-spot="footer">맘운자로 홈</a> · <a href="/guide/">전체 목록</a></p>
  <p>재미로 보는 콘텐츠입니다. 의학적·심리학적 진단이 아닙니다.</p>
</footer>
</div>
</body>
</html>`;
}

// ---------- 각 페이지 ----------
const pages = []; // { url, html }

// 네 글자가 각각 무엇을 가리키는지. 유형 페이지에서 글자별로 풀어 쓸 때 쓴다.
// 이건 MBTI 이론 자체의 정의라 앱 데이터가 아니라 여기 둔다(앱과 어긋날 일이 없다).
const AXIS_DEF = {
  E: { name: '외향', line: '에너지가 밖으로 향합니다. 사람을 만나고 나면 채워지는 쪽입니다.' },
  I: { name: '내향', line: '에너지가 안으로 향합니다. 혼자 있는 시간에 채워지는 쪽입니다.' },
  S: { name: '감각', line: '실제로 보고 겪은 것에서 출발합니다. 구체적인 예시가 있어야 이해가 됩니다.' },
  N: { name: '직관', line: '가능성과 의미에서 출발합니다. 큰 그림을 먼저 잡아야 이해가 됩니다.' },
  T: { name: '사고', line: '판단 기준이 논리와 일관성입니다. 맞고 틀림을 먼저 봅니다.' },
  F: { name: '감정', line: '판단 기준이 사람과 관계입니다. 누가 어떻게 느낄지를 먼저 봅니다.' },
  J: { name: '판단', line: '정해두고 움직여야 편합니다. 마무리를 지어야 마음이 놓입니다.' },
  P: { name: '인식', line: '열어두고 움직여야 편합니다. 상황을 보며 정하는 쪽입니다.' },
};
const AXIS_PAIR = [['E', 'I'], ['S', 'N'], ['T', 'F'], ['J', 'P']];

// 유형별 선수 목록. scripts/data/athletes.mjs에 출처가 달린 것만 들어 있으므로
// 여기서 거르지 않고 그대로 쓴다. 없으면 빈 배열이라 그 줄은 아예 안 그려진다.
function athletesOf(type) {
  return ATHLETE_MBTI.filter((a) => a.type === type);
}

function mbtiPages(D) {
  const { MBTI_TYPES, MBTI_MATCH, TYPE_TELLS, TYPE_GROUPS, BLOOD_TYPES, BLOOD_MBTI_MIX,
    MBTI_QUESTION_POOL, MATCH_AXIS_LINES, MATCH_CAUTION } = D;
  const groupOf = {};
  TYPE_GROUPS.forEach((g) => g.types.forEach((t) => { groupOf[t] = g; }));
  const AXIS_KEY = ['EI', 'SN', 'TF', 'JP'];
  // 문항 풀은 축별로 나뉘어 있다({EI:[8개], SN:[8개]…}). 총합과 한 번에 푸는 수를 데이터에서 센다.
  const poolSize = AXIS_KEY.reduce((n, a) => n + (MBTI_QUESTION_POOL[a] || []).length, 0);
  const perTest = D.QUESTIONS_PER_AXIS * D.AXIS_ORDER.length;

  Object.keys(MBTI_TYPES).forEach((k) => {
    const t = MBTI_TYPES[k];
    const m = MBTI_MATCH[k] || { best: [], grow: [] };
    const tells = TYPE_TELLS[k] || [];
    const g = groupOf[k];
    const url = `/mbti/${k.toLowerCase()}/`;
    const letters = k.split('');

    // 상대 유형 15개 전부에 대해 축이 몇 개나 같은지로 관계를 설명한다.
    const others = Object.keys(MBTI_TYPES).filter((x) => x !== k);
    const rows = others.map((x) => {
      const same = letters.filter((c, i) => x[i] === c).length;
      let tag = '';
      if (m.best.includes(x)) tag = '잘 맞음';
      else if (m.grow.includes(x)) tag = '배우는 사이';
      else if (same >= 3) tag = '비슷함';
      else if (same <= 1) tag = '많이 다름';
      else tag = '보통';
      return { x, same, tag };
    });

    const body = `
<div class="card">
  <p class="k">${esc(k)} 한 줄 요약</p>
  <p style="margin:0;font-size:17px;font-weight:700;">${esc(t.trait)}</p>
</div>

<h2>${esc(k)} 성격 특징</h2>
<p><strong>${esc(k)}</strong>는 맘운자로에서 <strong>${esc(t.name)}</strong>이라고 부릅니다. ${esc(t.trait)}</p>
${athletesOf(k).length ? `<p>같은 유형으로 알려진 선수 — ${athletesOf(k).map((a) => `<strong>${esc(a.name)}</strong>(${esc(a.sport)}, <a href="${esc(a.url)}" rel="nofollow noopener" target="_blank">${esc(a.source)}</a>)`).join(' · ')}. <a href="/mbti/athletes/">선수 MBTI 전체 보기 ›</a></p>` : ''}
${g ? `<p>${esc(k)}는 <strong>${esc(g.emoji)} ${esc(g.label)}</strong> 기질군에 속합니다. 이 무리는 ${esc(g.desc)}이고, ${esc(g.types.filter((x) => x !== k).map((x) => `${x}(${MBTI_TYPES[x].name})`).join(', '))}가 같은 결을 공유합니다.</p>` : ''}
<ul>
  <li><strong>강점</strong> — ${esc(t.strong)}</li>
  <li><strong>약한 지점</strong> — ${esc(t.weak)}</li>
</ul>
<p>강점과 약점은 따로 있는 게 아닙니다. ${esc(t.strong)}${josa(t.strong, '은', '는')} 성격이 잘 작동할 때의 모습이고, ${esc(t.weak)}${josa(t.weak, '은', '는')} 같은 성격이 과하게 돌 때의 모습입니다. 하나를 없애려 하면 다른 하나도 같이 사라집니다.</p>

<h2>${esc(k)} 네 글자 뜻</h2>
<p>${esc(k)}를 한 글자씩 뜯어보면 이 유형이 왜 그렇게 움직이는지가 보입니다.</p>
${letters.map((c, i) => {
  const opp = AXIS_PAIR[i][0] === c ? AXIS_PAIR[i][1] : AXIS_PAIR[i][0];
  return `<h3>${esc(c)} — ${esc(AXIS_DEF[c].name)}</h3>
<p>${esc(AXIS_DEF[c].line)} 반대쪽인 ${esc(opp)}(${esc(AXIS_DEF[opp].name)})는 ${esc(AXIS_DEF[opp].line)}</p>`;
}).join('')}

<h2>${esc(k)}는 이런 게 보입니다</h2>
<p>성격 설명은 본인이 읽을 때만 쓸모가 있습니다. 주변 사람이 ${esc(k)}인지 알아보려면 말이 아니라 <strong>행동</strong>을 봐야 합니다. 맘운자로가 정리한 관찰 단서는 이렇습니다.</p>
<div class="tells"><ul style="margin:0">${tells.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
<p>이 두 가지가 동시에 보이면 ${esc(k)}일 가능성이 꽤 높습니다. 다만 사람을 네 글자로 다 알 수는 없으니 대화의 실마리 정도로만 쓰세요.</p>

<h2>${esc(k)}가 자주 앓는 것</h2>
<p>${esc(t.ache)}</p>
<p>${esc(t.name)}에게 이 지점은 병이라기보다 <strong>성격의 부작용</strong>에 가깝습니다. ${esc(t.strong)}${josa(t.strong, '이', '가')} 세게 작동하는 날일수록 같이 따라옵니다. 맘운자로에서는 이럴 때 어떤 마음 처방이 맞는지까지 이어서 알려줍니다.</p>

<h2>${esc(k)} 궁합 — 16유형 전부</h2>
<p><strong>가장 잘 맞는 유형</strong>은 ${m.best.map((x) => `<a href="/mbti/${x.toLowerCase()}/">${esc(x)}</a>(${esc(MBTI_TYPES[x].name)})`).join(', ')}입니다. ${m.best[0] ? esc(MBTI_TYPES[m.best[0]].trait) : ''}</p>
<p><strong>부딪히지만 배우는 유형</strong>은 ${m.grow.map((x) => `<a href="/mbti/${x.toLowerCase()}/">${esc(x)}</a>(${esc(MBTI_TYPES[x].name)})`).join(', ')}입니다. 편하지는 않아도 서로에게 없는 걸 갖고 있습니다.</p>
<div class="tw"><table>
  <thead><tr><th>상대 유형</th><th>같은 글자</th><th>관계</th></tr></thead>
  <tbody>${rows.map((r) => `<tr><td><a href="/mbti/${r.x.toLowerCase()}/">${esc(r.x)}</a> ${esc(MBTI_TYPES[r.x].name)}</td><td>${r.same}/4</td><td>${esc(r.tag)}</td></tr>`).join('')}</tbody>
</table></div>

<h2>축이 다를 때 무슨 일이 생기나</h2>
<p>궁합은 "잘 맞는다/안 맞는다"보다 <strong>어느 축이 다른가</strong>로 보는 게 정확합니다. 축마다 부딪히는 지점이 다릅니다.</p>
${AXIS_KEY.map((ax) => `<h3>${esc(ax[0])}/${esc(ax[1])}가 다를 때</h3>
<p>${esc(MATCH_AXIS_LINES[`${ax}-diff`] || '')}</p>
<p><strong>조심할 점</strong> — ${esc(MATCH_CAUTION[ax] || '')}</p>`).join('')}

<h2>${esc(k)}와 혈액형 조합</h2>
<p>혈액형 성격론은 과학적 근거가 없습니다. 다만 같은 ${esc(k)}라도 결이 조금씩 달라 보이는 이유를 설명하는 재미로는 쓸 만합니다.</p>
<ul>${BLOOD_TYPES.map((b) => {
  const mix = g ? BLOOD_MBTI_MIX[`${b.key}-${g.key}`] : null;
  return mix ? `<li><strong>${esc(b.name)} × ${esc(k)}</strong> — ${esc(mix)}</li>` : '';
}).join('')}</ul>

<h2>내 유형이 ${esc(k)}인지 확인하려면</h2>
<p>맘운자로의 마음유형 시험지는 <strong>한 장에 한 문제씩</strong>, 총 12문제입니다. 심리검사 문투 대신 실제로 겪는 상황으로 묻습니다. 예를 들면 이렇습니다.</p>
<ul>${AXIS_KEY.map((ax) => {
  const q = (MBTI_QUESTION_POOL[ax] || [])[0];
  return q ? `<li>"${esc(q.q)}" → ${esc(q.ao)} / ${esc(q.bo)}</li>` : '';
}).join('')}</ul>
<p>32문항 풀에서 매번 12개를 새로 뽑기 때문에 <strong>볼 때마다 다른 문제</strong>가 나옵니다. 무료이고 가입도 필요 없습니다.</p>

<h2>다른 유형 보기</h2>
${TYPE_GROUPS.map((gr) => `
<h3>${esc(gr.emoji)} ${esc(gr.label)} — ${esc(gr.desc)}</h3>
<div class="grid">${gr.types.map((x) => `<a href="/mbti/${x.toLowerCase()}/">${esc(x)} ${esc(MBTI_TYPES[x].name)}</a>`).join('')}</div>`).join('')}

<p class="note">재미로 보는 간이 유형 설명입니다. 공식 MBTI® 검사와는 무관합니다.</p>`;

    // 답변엔진이 통째로 인용해 갈 수 있는 한 덩어리. 본문과 같은 값만 쓴다.
    const answer = `${k}는 맘운자로가 '${t.name}'${josa(t.name, '이라고', '라고')} 부르는 MBTI 유형입니다. `
      + `'${noDot(t.trait)}'라는 말이 어울리고, ${noDot(t.strong)}는 점이 강점, ${noDot(t.weak)}는 점이 약한 지점입니다.`
      + (m.best.length ? ` 가장 잘 맞는 유형은 ${m.best.map((x) => `${x}(${MBTI_TYPES[x].name})`).join(', ')}입니다.` : '');

    const faq = [
      { q: `${k}와 가장 잘 맞는 MBTI 유형은 무엇인가요?`,
        a: `${m.best.map((x) => `${x}(${MBTI_TYPES[x].name})`).join(', ')}입니다.`
           + (m.grow.length ? ` 부딪히지만 서로에게 배우는 유형은 ${m.grow.join(', ')}입니다.` : '')
           + ` 맘운자로는 두 유형의 네 글자를 축별로 비교해 별 1~5개와 조심할 점까지 같이 보여줍니다.` },
      { q: `${k}의 강점과 약점은 무엇인가요?`,
        a: `강점은 ${noDot(t.strong)}는 것이고, 약한 지점은 ${noDot(t.weak)}는 것입니다. `
           + `둘은 서로 다른 성질이 아니라 같은 성격이 잘 돌 때와 과하게 돌 때의 모습이라, 한쪽만 떼어낼 수는 없습니다.` },
      { q: `주변 사람이 ${k}인지 어떻게 알아보나요?`,
        a: tells.length
           ? `${tells.map((x) => `'${noDot(x)}'`).join(', ')} — 이런 모습이 같이 보이면 ${k}일 가능성이 높습니다. `
             + `다만 사람을 네 글자로 다 알 수는 없으니 대화의 실마리 정도로 쓰세요.`
           : `말보다 행동을 보세요. 사람을 네 글자로 다 알 수는 없습니다.` },
      { q: `${k}가 자주 힘들어하는 건 무엇인가요?`,
        a: `맘운자로는 이걸 '${noDot(t.ache)}'이라고 부릅니다. 병이라기보다 성격의 부작용에 가까워서, `
           + `${noDot(t.strong)}는 힘이 세게 작동하는 날일수록 같이 따라옵니다. 앱에서는 이럴 때 맞는 마음 처방까지 이어서 알려줍니다.` },
      { q: `맘운자로 MBTI 테스트는 무료인가요?`,
        a: `무료이고 가입도 설치도 필요 없습니다. ${poolSize}문항 풀에서 매번 ${perTest}개를 새로 뽑기 때문에 `
           + `다시 해볼 때마다 다른 문제가 나옵니다. 공식 MBTI® 검사가 아닌 재미로 보는 간이 유형 검사입니다.` },
    ];

    pages.push({
      url,
      html: shell({
        url,
        answer,
        faq,
        title: `${k} 특징과 궁합 — ${t.name} | 맘운자로`,
        desc: `${k}(${t.name})의 성격 특징, 강점과 약점, 주변에서 알아보는 단서, 잘 맞는 유형까지. 무료 간이 유형 테스트도 함께.`,
        // 노출된 검색어가 "entj infp 짤" 14회 · "infp entj 짤" 10회처럼
        // 두 유형을 나란히 치는 형태였다(순서는 양쪽 다 쓴다). 궁합 상대 유형을
        // 키워드에 같이 적어 그 조합 검색에 걸리게 한다.
        keywords: `${k}, ${k} 특징, ${k} 성격, ${k} 궁합, ${m.best.map((b) => `${k} ${b}, ${b} ${k}`).join(', ')}${m.best.length ? ', ' : ''}MBTI, MBTI 테스트, 무료 MBTI, MBTI 궁합`,
        h1: `${k} — ${t.name}`,
        sub: t.trait,
        breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › MBTI › ${esc(k)}`,
        body,
      }),
    });
  });
}

// 카드가 어느 처방 카테고리로 이어지는지 → 사람이 읽을 말로 바꾼다.
const RX_LABEL = {
  emotion: '마음이 흔들릴 때', work: '일이 안 풀릴 때', love: '연애가 어려울 때',
  money: '돈 걱정이 있을 때', food: '먹는 걸로 푸는 날', travel: '떠나고 싶을 때',
  daily: '평범한 하루에', sleep: '쉬어야 할 때', social: '사람이 힘들 때',
  study: '집중이 안 될 때', fun: '재미가 필요할 때', random: '무엇이든 좋을 때',
};

function tarotPages(D) {
  const { TAROT_MAJOR, TAROT_TOPICS } = D;
  TAROT_MAJOR.forEach((c) => {
    const slug = c.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const url = `/tarot/${slug}/`;
    const up = c.up || {};
    const rev = c.rev || {};
    const body = `
<div class="card">
  <p class="k">${esc(c.emoji)} ${esc(c.en)} · 메이저 아르카나 ${c.id}번</p>
  <p style="margin:0;font-size:17px;font-weight:700;">정방향 ${esc(up.keyword)} · 역방향 ${esc(rev.keyword)}</p>
</div>

<h2>${esc(c.name)} 정방향 의미 — ${esc(up.keyword)}</h2>
<p>${esc(up.line)}</p>
<p>${esc(c.name)}${josa(c.name, '이', '가')} 바로 선 채로 나왔다면 <strong>${esc(up.keyword)}</strong>${josa(up.keyword, '이', '가')} 지금 상황의 열쇠라는 뜻입니다. 카드가 재촉하는 쪽으로 한 걸음만 옮겨보라는 신호로 읽습니다.</p>

<h2>${esc(c.name)} 역방향 의미 — ${esc(rev.keyword)}</h2>
<p>${esc(rev.line)}</p>
<p>역방향은 나쁜 카드라는 뜻이 아닙니다. 같은 힘이 <strong>안쪽으로 향하거나 아직 덜 익었다</strong>는 표시에 가깝습니다.</p>

<h2>세 자리 중 어디에 나왔는가</h2>
<p>타로는 한 장으로 답을 내지 않습니다. 맘운자로는 <strong>3장</strong>을 뽑아 자리별로 읽습니다. 같은 ${esc(c.name)}라도 어느 자리에 오느냐에 따라 뜻이 달라집니다.</p>
<h3>첫째 자리 — 지금 내 마음</h3>
<p>여기에 ${esc(c.name)}${josa(c.name, '이', '가')} 왔다면, 지금 내 안에서 <strong>${esc(up.keyword)}</strong>${josa(up.keyword, '이', '가')} 이미 작동하고 있다는 뜻입니다. 스스로는 아직 이름을 못 붙였을 수 있습니다.</p>
<h3>둘째 자리 — 우리 사이의 흐름</h3>
<p>상황이나 관계가 <strong>${esc(up.keyword)}</strong> 쪽으로 흐르고 있습니다. 내가 만든 흐름이 아니라 이미 굴러가고 있는 것이라, 막기보다 올라타는 편이 낫습니다.</p>
<h3>셋째 자리 — 내가 할 수 있는 것</h3>
<p>가장 실천에 가까운 자리입니다. ${esc(up.line)} 맘운자로는 이 세 번째 카드를 실제 <strong>마음 처방</strong>으로 이어줍니다.</p>

<h2>주제별로 ${esc(c.name)} 읽기</h2>
<p>맘운자로에서는 ${TAROT_TOPICS.length}가지 주제 중에 골라 카드를 뽑습니다. 같은 카드도 무엇을 물었는지에 따라 초점이 달라집니다.</p>
<ul>
  <li><strong>연애</strong> — ${esc(up.keyword)}${josa(up.keyword, '이', '가')} 관계에서 어떻게 드러나는지를 봅니다. ${esc(up.line)}</li>
  <li><strong>직업</strong> — 일에서의 ${esc(up.keyword)}입니다. 역방향이면 ${esc(rev.keyword)} 쪽을 점검할 때입니다.</li>
  <li><strong>재물</strong> — 돈의 흐름을 ${esc(up.keyword)}의 관점으로 봅니다.</li>
  <li><strong>마음</strong> — 지금 감정 상태 그 자체에 대한 답입니다.</li>
</ul>
<p>전체 주제는 ${esc(TAROT_TOPICS.map((t) => t.label).join(' · '))}입니다.</p>

<h2>${esc(c.name)}${josa(c.name, '과', '와')} 마음 처방</h2>
<p>맘운자로는 타로를 보고 끝내지 않습니다. ${esc(c.name)}${josa(c.name, '이', '가')} 세 번째 자리에 오면 <strong>${esc(RX_LABEL[c.rxCategory] || '오늘의')}</strong> 쓰는 마음 처방으로 이어집니다. 카드가 말한 것을 오늘 실제로 해볼 수 있는 한 가지로 바꿔주는 단계입니다.</p>

<h2>타로를 처음 보신다면</h2>
<p>메이저 아르카나는 22장으로, 인생의 큰 흐름을 다루는 카드들입니다. 0번 바보에서 시작해 21번 세계로 끝나는 하나의 이야기로 읽기도 합니다. ${esc(c.name)}${josa(c.name, '은', '는')} 그중 <strong>${c.id}번</strong>입니다.</p>
<p>맘운자로에서는 카드를 <strong>3번 섞고</strong>, 부채꼴로 펼쳐진 9장 중에서 <strong>직접 3장을 고릅니다</strong>. 고른 카드는 봉인되어 있다가 주사를 놓으면 열립니다. 무료이고 가입도 필요 없습니다.</p>

<h2>다른 카드 보기</h2>
<div class="grid">${TAROT_MAJOR.map((x) => {
  const s = x.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `<a href="/tarot/${s}/">${esc(x.name)}</a>`;
}).join('')}</div>

<p class="note">카드 그림은 1909년 라이더-웨이트 판(퍼블릭 도메인)을 사용합니다.</p>`;

    const answer = `타로 ${c.name} 카드는 메이저 아르카나 ${c.id}번으로, 정방향은 '${up.keyword}', 역방향은 '${rev.keyword}'${josa(rev.keyword, '을', '를')} 뜻합니다. `
      + `${noDot(up.line)}. 역방향은 나쁜 카드라는 뜻이 아니라, 같은 힘이 안쪽으로 향하거나 아직 덜 익었다는 표시로 읽습니다.`;

    const faq = [
      { q: `타로 ${c.name} 카드는 무슨 뜻인가요?`,
        a: `정방향은 '${up.keyword}'입니다. ${noDot(up.line)}. 역방향은 '${rev.keyword}'${josa(rev.keyword, '으로', '로')}, ${noDot(rev.line)}.` },
      { q: `${c.name} 역방향이 나오면 나쁜 건가요?`,
        a: `아닙니다. 역방향은 정방향의 반대가 아니라 같은 힘이 안쪽으로 향하거나 아직 덜 익었다는 표시입니다. `
           + `${c.name}의 역방향 키워드는 '${rev.keyword}'이고, ${noDot(rev.line)}.` },
      { q: `${c.name}${josa(c.name, '은', '는')} 몇 번 카드인가요?`,
        a: `메이저 아르카나 22장 중 ${c.id}번입니다. 메이저 아르카나는 0번 바보에서 시작해 21번 세계로 끝나는 `
           + `하나의 이야기로 읽기도 하며, 인생의 큰 흐름을 다루는 카드들입니다.` },
      { q: `${c.name}${josa(c.name, '이', '가')} 나왔을 때 무엇을 하면 되나요?`,
        a: `맘운자로는 카드를 보고 끝내지 않습니다. ${c.name}${josa(c.name, '이', '가')} 세 번째 자리에 오면 `
           + `'${RX_LABEL[c.rxCategory] || '오늘'}' 쓰는 마음 처방으로 이어집니다. 카드가 말한 것을 오늘 실제로 해볼 수 있는 한 가지로 바꿔주는 단계입니다.` },
      { q: `맘운자로 타로는 어떻게 보나요? 무료인가요?`,
        a: `무료이고 가입도 설치도 필요 없습니다. 카드를 3번 섞고 부채꼴로 펼쳐진 9장 중에서 직접 3장을 고르면, `
           + `고른 카드가 봉인돼 있다가 주사를 놓는 순간 열립니다. 세 장은 각각 지금 내 마음, 우리 사이의 흐름, 내가 할 수 있는 것을 뜻합니다.` },
    ];

    pages.push({
      url,
      html: shell({
        url,
        answer,
        faq,
        // 2026-10-01 네이버 서치어드바이저 30일 데이터를 보고 제목 어순을 바꿨다.
        // 사람들이 치는 말은 "여사제 역방향"처럼 카드이름+역방향이 붙은 한 덩어리인데,
        // 예전 제목("타로 여사제 카드 의미 (정방향·역방향)")은 그 사이가 벌어져 있었다.
        //
        // 역방향으로 들어온 노출 34회 (여사제 17 · 매달린 사람 11 · 은둔자 6)
        // 정방향으로 들어온 노출  4회 (마법사 3 · the world 1)
        // 8.5배 차이라 역방향을 앞에 둔다. 정방향도 같은 제목 안에 남겨 둔다.
        title: `타로 ${c.name} 역방향·정방향 의미 | 맘운자로`,
        // 서치어드바이저에서 실제로 노출되는 검색어가 "오늘의 마음 타로" 계열이었다.
        // 카드 이름만으로는 그 검색어에 걸리지 않으므로 설명·키워드에 같이 넣는다.
        // 띄어쓰기 네 가지가 전부 따로 집계된다(오늘의마음타로 8 · 오늘의 마음타로 7 ·
        // 오늘의 마음 타로 12 · 오늘의마음 타로 5). 네 개를 다 적어 둔다.
        desc: `${c.name}(${c.en}) 역방향과 정방향 의미를 한 번에. 오늘의 마음을 타로 3장으로 무료로 읽어보세요.`,
        keywords: `${c.name}, ${c.name} 역방향, ${c.name} 정방향, ${c.name} 타로, ${c.name} 의미, ${c.name} 카드, 오늘의 마음 타로, 오늘의마음타로, 오늘의 마음타로, 오늘의마음 타로, 타로카드, 무료 타로, 타로점`,
        h1: `${c.name} · ${c.en}`,
        sub: `타로 메이저 아르카나 ${c.id}번 카드`,
        breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 타로 › ${esc(c.name)}`,
        body,
      }),
    });
  });
}

function zodiacPages(Z) {
  const { ZODIAC_SIGNS, CHINESE_ZODIAC, ZODIAC_PAIR_LINES } = Z;

  ZODIAC_SIGNS.forEach((s) => {
    const url = `/zodiac/${s.key}/`;
    const pairs = ZODIAC_SIGNS.map((o) => {
      const l = ZODIAC_PAIR_LINES[`${s.element}-${o.element}`] || ZODIAC_PAIR_LINES[`${o.element}-${s.element}`];
      return l ? { o, l } : null;
    }).filter(Boolean);
    const best = pairs.filter((p) => p.l.stars >= 5).slice(0, 4);

    const body = `
<div class="card">
  <p class="k">${esc(s.range)} · ${esc(s.element)}의 별자리</p>
  <p style="margin:0;font-size:17px;font-weight:700;">${esc(s.trait)}</p>
</div>

<h2>${esc(s.name)} 성격</h2>
<p>${esc(s.name)}는 ${esc(s.range)} 사이에 태어난 사람입니다. 원소는 <strong>${esc(s.element)}</strong>, 핵심 키워드는 <strong>${esc(s.keyword)}</strong>입니다.</p>
<p>${esc(s.trait)}</p>

<h2>${esc(s.element)}의 별자리라는 것</h2>
<p>서양 점성술은 12별자리를 <strong>불·흙·바람·물</strong> 네 원소로 나눕니다. 원소가 그 사람이 세상을 대하는 기본 태도를 정합니다.</p>
<p>${esc(s.name)}가 속한 <strong>${esc(s.element)}</strong> 무리에는 ${esc(ZODIAC_SIGNS.filter((x) => x.element === s.element && x.key !== s.key).map((x) => x.name).join(', '))}가 함께 있습니다. 이 셋은 서로 다른 시기에 태어났지만 움직이는 방식이 닮아 있습니다.</p>

<h2>${esc(s.name)} 궁합 — 12별자리 전부</h2>
<p>원소 관계로 봅니다. <strong>불과 바람</strong>, <strong>흙과 물</strong>이 서로를 살리는 조합이고, <strong>불과 물</strong>, <strong>흙과 바람</strong>은 부딪힙니다. 같은 원소끼리는 편하지만 정체될 수 있고, 정반대 자리(6칸 차이)는 끌림과 긴장이 함께 옵니다.</p>
<div class="tw"><table>
  <thead><tr><th>상대</th><th>원소</th><th>궁합</th></tr></thead>
  <tbody>${ZODIAC_SIGNS.map((o) => {
    const l = ZODIAC_PAIR_LINES[`${s.element}-${o.element}`] || ZODIAC_PAIR_LINES[`${o.element}-${s.element}`];
    const mi = ZODIAC_SIGNS.indexOf(s), oi = ZODIAC_SIGNS.indexOf(o);
    let label = l ? `${'★'.repeat(l.stars)}${'☆'.repeat(5 - l.stars)}` : '-';
    if (o.key === s.key) label = '같은 별자리';
    else if (Math.abs(mi - oi) === 6) label = '정반대 자리 ★★★★☆';
    return `<tr><td><a href="/zodiac/${o.key}/">${esc(o.emoji)} ${esc(o.name)}</a></td><td>${esc(o.element)}</td><td>${label}</td></tr>`;
  }).join('')}</tbody>
</table></div>
<h3>가장 잘 맞는 조합</h3>
${best.length ? `<p>${esc(best[0].l.line)}</p>
<ul>${best.map((p) => `<li><a href="/zodiac/${p.o.key}/">${esc(p.o.name)}</a> — ${esc(p.o.trait)}. ${esc(s.keyword)}${josa(s.keyword, '과', '와')} ${esc(p.o.keyword)}${josa(p.o.keyword, '이', '가')} 만나는 자리입니다.</li>`).join('')}</ul>` : ''}

<h2>${esc(s.name)} 오늘의 운세</h2>
<p>맘운자로에서 ${esc(s.name)}의 오늘 기운을 무료로 볼 수 있습니다. 생년월일만 한 번 넣으면 되고, <strong>태어난 시간은 몰라도 됩니다</strong>. 다른 별자리도 눌러서 비교할 수 있습니다.</p>
<p>하루의 기운은 ${Z.SIGN_DAY_SEED.length}가지 유형 중 하나로 나옵니다. 예를 들면 이런 날들입니다.</p>
<ul>${Z.SIGN_DAY_SEED.slice(0, 5).map((d) => `<li><strong>${esc(d.emoji)} ${esc(d.title)}</strong> — ${esc(d.advice)}</li>`).join('')}</ul>
<p>같은 별자리인 사람은 같은 날 같은 결과를 봅니다. 그래야 "나도 ${esc(s.name)}인데!" 하고 서로 얘기가 되기 때문입니다.</p>

<h2>${esc(s.name)}에게 맞는 마음 처방</h2>
<p>맘운자로는 운세를 보여주고 끝내지 않습니다. 오늘의 기운과 지금 마음을 합쳐 <strong>오늘 실제로 해볼 수 있는 한 가지</strong>를 처방으로 줍니다. ${esc(s.trait)}${josa(s.trait, '은', '는')} 강점이지만, 그게 과하게 도는 날에 필요한 것도 함께 알려줍니다.</p>

<h2>12별자리 전체</h2>
<div class="grid">${ZODIAC_SIGNS.map((x) => `<a href="/zodiac/${x.key}/">${esc(x.emoji)} ${esc(x.name)}</a>`).join('')}</div>`;

    const bestNames = best.map((p) => p.o.name);
    const answer = `${s.name}${josa(s.name, '은', '는')} ${s.range} 사이에 태어난 별자리입니다. `
      + `원소는 ${s.element}, 핵심 키워드는 ${s.keyword}${josa(s.keyword, '이고', '고')}, ${noDot(s.trait)}입니다.`
      + (bestNames.length ? ` 원소 관계로 보면 ${bestNames.join(', ')}${josa(bestNames[bestNames.length - 1], '과', '와')} 잘 맞습니다.` : '');

    const faq = [
      { q: `${s.name}${josa(s.name, '은', '는')} 몇 월 며칠생인가요?`,
        a: `${s.range} 사이에 태어나면 ${s.name}입니다. 별자리 경계는 해마다 하루 정도 움직이기 때문에, `
           + `시작일이나 마지막 날에 태어났다면 앞뒤 별자리도 같이 읽어보는 편이 낫습니다.` },
      { q: `${s.name}의 성격은 어떤가요?`,
        a: (() => {
          const kin = ZODIAC_SIGNS.filter((x) => x.element === s.element && x.key !== s.key).map((x) => x.name);
          return `${noDot(s.trait)}입니다. 원소가 ${s.element}이라 세상을 대하는 기본 태도가 ${s.keyword} 쪽으로 기웁니다. `
            + (kin.length ? `같은 ${s.element} 무리에는 ${kin.join(', ')}${josa(kin[kin.length - 1], '이', '가')} 함께 있습니다.` : '');
        })() },
      { q: `${s.name}${josa(s.name, '과', '와')} 잘 맞는 별자리는?`,
        a: (bestNames.length ? `${bestNames.join(', ')}입니다. ` : '')
           + `서양 점성술은 불과 바람, 흙과 물을 서로를 살리는 조합으로 보고, 불과 물, 흙과 바람은 부딪히는 조합으로 봅니다. `
           + `같은 원소끼리는 편하지만 정체될 수 있고, 정반대 자리(6칸 차이)는 끌림과 긴장이 함께 옵니다.` },
      { q: `${s.name} 오늘의 운세는 어디서 무료로 보나요?`,
        a: `맘운자로에서 무료로 볼 수 있습니다. 생년월일만 한 번 넣으면 되고 태어난 시간은 몰라도 됩니다. `
           + `같은 별자리인 사람은 같은 날 같은 결과를 보고, 운세로 끝나지 않고 오늘 해볼 수 있는 마음 처방까지 이어집니다.` },
    ];

    pages.push({
      url,
      html: shell({
        url,
        answer,
        faq,
        title: `${s.name} 성격과 궁합 (${s.range}) | 맘운자로`,
        desc: `${s.name}(${s.range})의 성격 특징과 잘 맞는 별자리. 무료 오늘의 운세도 함께.`,
        keywords: `${s.name}, ${s.name} 성격, ${s.name} 궁합, ${s.name} 운세, 별자리 운세, 무료 운세`,
        h1: `${s.emoji} ${s.name}`,
        sub: `${s.range} · ${s.element}의 별자리 · ${s.keyword}`,
        breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 별자리 › ${esc(s.name)}`,
        body,
      }),
    });
  });

  // 띠
  //
  // 출생연도 ↔ 띠. 2026-10-13 네이버 데이터에서 "호랑이띠 삼합, 육합, 충"이
  // 클릭 2 / 노출 8 (CTR 25%)로 전체 1위였다. 같은 기간 타로 문서 하나는
  // 노출 102에 클릭 0이었다. 띠가 노출당 10배 넘게 효율이 좋다 —
  // 답이 정해진 구체적 질문이라 경쟁 문서가 적어서다.
  // 그런데 정작 "몇년생"은 열두 장 어디에도 없었다. 그 자리를 채운다.
  //
  // ⚠️ 띠의 경계는 1월 1일이 아니라 입춘(양력 2월 4일 전후)이다.
  // 앱은 lunar-javascript의 연주 지지(getYearZhi)를 쓰는데 그게 입춘 기준이다.
  // 그래서 "1998년생은 호랑이띠"라고만 적으면 1월 생은 앱과 답이 달라진다.
  // 표에는 양력 해를 적되, 경계 주의를 같은 자리에서 반드시 같이 말한다.
  // 적당히 뭉개면 글을 보고 들어온 사람이 앱에서 다른 답을 보고 바로 알아챈다.
  const YEAR_FROM = 1936;
  const YEAR_TO = 2032;
  // 1900년이 경자년(쥐)이라 (해 - 4) % 12 가 CHINESE_ZODIAC의 자리와 맞물린다.
  // 검산: 2020 % 12 === 4 → 쥐띠, 2022 % 12 === 6 → 호랑이띠. 실제와 같다.
  const animalIndexOfYear = (y) => ((y - 4) % 12 + 12) % 12;
  const yearsOf = (z) => {
    const want = CHINESE_ZODIAC.findIndex((x) => x.key === z.key);
    const out = [];
    for (let y = YEAR_FROM; y <= YEAR_TO; y++) if (animalIndexOfYear(y) === want) out.push(y);
    return out;
  };

  // 연도 → 간지(60갑자). 천간 10 × 지지 12라 60년마다 돌아온다.
  // 검산: 2023 → 계묘(癸卯, 검은 토끼), 2024 → 갑진(甲辰, 푸른 용), 2029 → 기유(己酉).
  // 실제로 쓰는 이름과 같다. 색은 천간의 오행에서 나온다(목=청, 화=적, 토=황, 금=백, 수=흑).
  // 이건 계산으로 나오는 값이라 지어낼 여지가 없다.
  const GAN = [
    { h: '甲', ko: '갑', el: '목', color: '푸른' },
    { h: '乙', ko: '을', el: '목', color: '푸른' },
    { h: '丙', ko: '병', el: '화', color: '붉은' },
    { h: '丁', ko: '정', el: '화', color: '붉은' },
    { h: '戊', ko: '무', el: '토', color: '노란' },
    { h: '己', ko: '기', el: '토', color: '노란' },
    { h: '庚', ko: '경', el: '금', color: '흰' },
    { h: '辛', ko: '신', el: '금', color: '흰' },
    { h: '壬', ko: '임', el: '수', color: '검은' },
    { h: '癸', ko: '계', el: '수', color: '검은' },
  ];
  const ZHI_KO = { 子: '자', 丑: '축', 寅: '인', 卯: '묘', 辰: '진', 巳: '사', 午: '오', 未: '미', 申: '신', 酉: '유', 戌: '술', 亥: '해' };
  // 띠 이름에서 '띠'를 뗀 동물 이름("호랑이띠" → "호랑이"). "푸른 호랑이의 해"처럼 쓴다.
  const animalNoun = (z) => z.name.replace(/띠$/, '');
  function ganjiOf(y) {
    const g = GAN[((y - 4) % 10 + 10) % 10];
    const z = CHINESE_ZODIAC[animalIndexOfYear(y)];
    return {
      gan: g,
      z,
      han: `${g.h}${z.zhi}`,
      ko: `${g.ko}${ZHI_KO[z.zhi]}`,
      colorAnimal: `${g.color} ${animalNoun(z)}`,
    };
  }

  const inSam = (a, b) => Z.SAMHAP.some((g) => g.includes(a) && g.includes(b));
  const pk = (a, b) => [a, b].sort().join('-');
  const inList = (l, a, b) => l.some((p) => pk(p[0], p[1]) === pk(a, b));

  CHINESE_ZODIAC.forEach((z) => {
    const url = `/animal/${z.key}/`;
    const rel = CHINESE_ZODIAC.map((o) => {
      if (o.zhi === z.zhi) return null;
      let k = null;
      if (inSam(z.zhi, o.zhi)) k = 'samhap';
      else if (inList(Z.YUKHAP, z.zhi, o.zhi)) k = 'yukhap';
      else if (inList(Z.CHUNG, z.zhi, o.zhi)) k = 'chung';
      else if (inList(Z.WONJIN, z.zhi, o.zhi)) k = 'wonjin';
      return k ? { o, d: Z.ANIMAL_PAIR_LINES[k] } : null;
    }).filter(Boolean);
    const good = rel.filter((r) => r.d.stars >= 5);
    const bad = rel.filter((r) => r.d.stars <= 2);

    const body = `
<div class="card">
  <p class="k">십이지 ${esc(z.zhi)} · ${esc(z.keyword)}</p>
  <p style="margin:0;font-size:17px;font-weight:700;">${esc(z.trait)}</p>
</div>

<h2>${esc(z.name)} 성격</h2>
<p>${esc(z.name)}는 십이지의 <strong>${esc(z.zhi)}</strong>에 해당합니다. 핵심 키워드는 <strong>${esc(z.keyword)}</strong>이고, ${esc(z.trait)}</p>

<h2>띠 궁합은 어떻게 보는가</h2>
<p>띠 궁합은 기분으로 정하는 게 아닙니다. 십이지에는 <strong>삼합·육합·충·원진</strong>이라는 오래된 규칙이 있고, 맘운자로는 그걸 그대로 씁니다.</p>
<ul>
  <li><strong>삼합(三合)</strong> — 열두 지지를 넷씩 묶은 세 무리. 같은 무리끼리는 예로부터 최고 궁합으로 봅니다. ${esc(z.name)}는 ${esc(Z.SAMHAP.find((gg) => gg.includes(z.zhi)) ? Z.SAMHAP.find((gg) => gg.includes(z.zhi)).map((x) => CHINESE_ZODIAC.find((c) => c.zhi === x).name).join('·') : '')} 무리입니다.</li>
  <li><strong>육합(六合)</strong> — 둘씩 짝지어 서로를 돕는 여섯 쌍.</li>
  <li><strong>충(沖)</strong> — 정반대(여섯 칸 차이). 정면으로 부딪힙니다.</li>
  <li><strong>원진(怨嗔)</strong> — 큰 이유 없이 껄끄럽다고 보는 여섯 쌍.</li>
</ul>

<h2>${esc(z.name)} 궁합 — 12띠 전부</h2>
<div class="tw"><table>
  <thead><tr><th>상대</th><th>관계</th><th>궁합</th></tr></thead>
  <tbody>${CHINESE_ZODIAC.map((o) => {
    let k = 'plain';
    if (o.zhi === z.zhi) k = 'same';
    else if (inSam(z.zhi, o.zhi)) k = 'samhap';
    else if (inList(Z.YUKHAP, z.zhi, o.zhi)) k = 'yukhap';
    else if (inList(Z.CHUNG, z.zhi, o.zhi)) k = 'chung';
    else if (inList(Z.WONJIN, z.zhi, o.zhi)) k = 'wonjin';
    const d = Z.ANIMAL_PAIR_LINES[k];
    return `<tr><td><a href="/animal/${o.key}/">${esc(o.emoji)} ${esc(o.name)}</a></td><td>${esc(d.label)}</td><td>${'★'.repeat(d.stars)}${'☆'.repeat(5 - d.stars)}</td></tr>`;
  }).join('')}</tbody>
</table></div>

<h3>${esc(z.name)}${josa(z.name, '과', '와')} 잘 맞는 띠</h3>
<ul>${good.map((r) => `<li><a href="/animal/${r.o.key}/">${esc(r.o.name)}</a> (${esc(r.d.label)}) — ${esc(r.o.trait)}. ${esc(z.keyword)}${josa(z.keyword, '과', '와')} ${esc(r.o.keyword)}${josa(r.o.keyword, '이', '가')} 만나는 자리입니다.</li>`).join('')}</ul>
${good.length ? `<p>${esc(good[0].d.line)}</p>` : ''}

<h3>${esc(z.name)}${josa(z.name, '이', '가')} 조심할 띠</h3>
<ul>${bad.map((r) => `<li><a href="/animal/${r.o.key}/">${esc(r.o.name)}</a> (${esc(r.d.label)}) — ${esc(r.d.line)}</li>`).join('')}</ul>
<p>충이나 원진이라고 해서 만나면 안 되는 사이는 아닙니다. 부딪히는 지점이 어디인지 미리 알고 있으면 대부분 넘어갑니다.</p>

<h2>${esc(z.name)}는 몇년생인가</h2>
<p>${esc(z.name)}는 십이지의 <strong>${esc(z.zhi)}</strong>에 해당하는 해에 태어난 사람입니다. 12년마다 돌아옵니다.</p>
<div class="tw"><table>
  <thead><tr><th>${esc(z.name)} 출생연도</th></tr></thead>
  <tbody><tr><td>${yearsOf(z).map((y) => `<strong>${y}</strong>년`).join(' · ')}</td></tr></tbody>
</table></div>
<p class="k" style="margin-top:10px;"><strong>1~2월에 태어났다면 한 번 더 확인하세요.</strong> 띠가 바뀌는 기준은 1월 1일이 아니라 <strong>입춘(양력 2월 4일 전후)</strong>입니다. 예를 들어 ${yearsOf(z)[Math.floor(yearsOf(z).length / 2)]}년 1월에 태어났다면 ${esc(z.name)}가 아니라 앞 해의 ${esc(CHINESE_ZODIAC[(animalIndexOfYear(yearsOf(z)[Math.floor(yearsOf(z).length / 2)]) + 11) % 12].name)}입니다. 맘운자로는 생년월일을 넣으면 이 경계까지 자동으로 맞춰 계산합니다.</p>
<p><a href="/animal/years/">출생연도로 내 띠 찾기 (1936~2032 전체 표) ›</a></p>

<h2>${esc(z.name)} 행운의 숫자</h2>
<p>${esc(z.name)}의 지지 ${esc(z.zhi)}에는 십이지 순번과 오행 생성수가 붙어 있습니다. 거기서 나오는 수와 색을 따로 정리했습니다.</p>
<p><a href="/animal/${z.key}/lucky/">${esc(z.name)} 행운의 숫자와 색 보기 ›</a></p>

<h2>${esc(z.name)} 오늘의 운세</h2>
<p>맘운자로에서 ${esc(z.name)}의 오늘 기운을 무료로 볼 수 있습니다. 생년월일을 넣으면 <strong>띠가 자동으로 계산</strong>됩니다. 태어난 시간은 몰라도 됩니다.</p>
<p>하루의 기운은 ${Z.SIGN_DAY_SEED.length}가지 유형 중 하나로 나옵니다.</p>
<ul>${Z.SIGN_DAY_SEED.slice(5, 10).map((d) => `<li><strong>${esc(d.emoji)} ${esc(d.title)}</strong> — ${esc(d.advice)}</li>`).join('')}</ul>

<h2>사주 궁합은 또 다릅니다</h2>
<p>띠 궁합은 태어난 <strong>해</strong>만 봅니다. 더 정확히 보려면 태어난 <strong>날</strong>까지 봐야 합니다. 맘운자로의 생년월일 궁합은 두 사람의 일간(태어난 날의 천간) 오행 관계를 보고, 띠 관계는 보조 점수로만 씁니다.</p>
<p>서로를 살리는 사이인지, 한쪽이 끌고 가는 사이인지까지 방향을 구분해서 알려줍니다.</p>

<h2>12띠 전체</h2>
<div class="grid">${CHINESE_ZODIAC.map((x) => `<a href="/animal/${x.key}/">${esc(x.emoji)} ${esc(x.name)}</a>`).join('')}</div>`;

    const goodNames = good.map((r) => r.o.name);
    const badNames = bad.map((r) => r.o.name);
    const answer = `${z.name}${josa(z.name, '은', '는')} 십이지의 ${z.zhi}에 해당하는 띠로, 핵심 키워드는 ${z.keyword}입니다. ${noDot(z.trait)}입니다.`
      + (goodNames.length ? ` 삼합·육합으로 잘 맞는 띠는 ${goodNames.join(', ')}이고,` : '')
      + (badNames.length ? ` 충·원진에 해당해 부딪히기 쉬운 띠는 ${badNames.join(', ')}입니다.` : '');

    const faq = [
      { q: `${z.name}${josa(z.name, '과', '와')} 잘 맞는 띠는?`,
        a: (goodNames.length ? `${goodNames.join(', ')}입니다. ` : '')
           + `삼합은 열두 지지를 넷씩 묶은 세 무리로 예로부터 최고 궁합으로 보고, 육합은 둘씩 짝지어 서로 부족한 자리를 채우는 여섯 쌍입니다. `
           + `맘운자로는 이 전통 규칙을 그대로 써서 별 1~5개로 보여줍니다.` },
      { q: `${z.name}${josa(z.name, '과', '와')} 상극인 띠는?`,
        a: (badNames.length ? `${badNames.join(', ')}입니다. ` : '')
           + `여섯 칸 차이로 정면 충돌하는 충(沖), 큰 이유 없이 껄끄럽다고 보는 원진(怨嗔)에 해당합니다. `
           + `다만 만나면 안 되는 사이라는 뜻은 아닙니다. 부딪히는 지점을 미리 알고 있으면 대부분 넘어갑니다.` },
      { q: `띠 궁합과 사주 궁합은 뭐가 다른가요?`,
        a: `띠 궁합은 태어난 해만 봅니다. 사주 궁합은 태어난 날까지 봅니다. `
           + `맘운자로의 생년월일 궁합은 두 사람의 일간(태어난 날의 천간) 오행 관계를 보고 띠 관계는 보조 점수로만 쓰기 때문에, `
           + `서로를 살리는 사이인지 한쪽이 끌고 가는 사이인지까지 방향을 구분해 알려줍니다.` },
      { q: `${z.name}는 몇년생인가요?`,
        a: `${yearsOf(z).filter((y) => y >= 1960 && y <= 2020).join('년, ')}년생이 ${z.name}입니다. 12년마다 돌아옵니다. `
           + `다만 띠가 바뀌는 기준은 1월 1일이 아니라 입춘(양력 2월 4일 전후)이라, `
           + `1~2월 초에 태어났다면 앞 해의 띠가 됩니다. 맘운자로는 이 경계까지 자동으로 맞춰 계산합니다.` },
      { q: `내 띠는 어떻게 계산하나요?`,
        a: `태어난 해의 지지로 정합니다. 맘운자로는 생년월일을 넣으면 자동으로 계산해 주므로 직접 따질 필요가 없습니다. `
           + `양력 1~2월에 태어났다면 해가 바뀌는 기준 때문에 앞 해의 띠가 되는 경우가 있는데, 이것도 앱이 알아서 맞춰 줍니다.` },
    ];

    pages.push({
      url,
      html: shell({
        url,
        answer,
        faq,
        title: `${z.name} 몇년생? 성격과 띠 궁합 (삼합·육합·충) | 맘운자로`,
        desc: `${z.name} 출생연도와 성격, 잘 맞는 띠와 조심할 띠. 삼합·육합·충·원진 전통 규칙 기준. 입춘 경계까지 자동 계산.`,
        keywords: `${z.name}, ${z.name} 몇년생, ${z.name} 출생연도, ${z.name} 성격, ${z.name} 궁합, 띠 궁합, 띠별 운세, 삼합, 육합, 원진, 무료 운세`,
        h1: `${z.emoji} ${z.name}`,
        sub: `십이지 ${z.zhi} · ${z.keyword}`,
        breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 띠 › ${esc(z.name)}`,
        body,
      }),
    });
  });

  // ---------- 출생연도 → 띠 (허브) ----------
  // 띠 페이지는 "내 띠가 뭔지 아는 사람"이 찾는다. 반대 방향이 비어 있었다 —
  // "1998년생 무슨 띠"처럼 연도만 들고 오는 검색이다. 열두 장에 흩어 두면
  // 어느 장에도 안 걸리므로 한 장에 모은다.
  {
    const url = '/animal/years/';
    const rows = [];
    for (let y = YEAR_TO; y >= YEAR_FROM; y--) {
      const z = CHINESE_ZODIAC[animalIndexOfYear(y)];
      rows.push(`<tr><td><a href="/animal/year/${y}/"><strong>${y}</strong>년생</a></td><td><a href="/animal/${z.key}/">${esc(z.emoji)} ${esc(z.name)}</a></td><td>${esc(ganjiOf(y).ko)}년</td><td>${esc(ganjiOf(y).colorAnimal)}</td></tr>`);
    }
    const body = `
<div class="card">
  <p class="k">1936 ~ 2032년생</p>
  <p style="margin:0;font-size:17px;font-weight:700;">태어난 해만 알면 띠가 나옵니다</p>
</div>

<h2>먼저 알아야 할 것 — 띠는 1월 1일에 바뀌지 않습니다</h2>
<p>흔한 오해입니다. 띠가 바뀌는 기준은 새해 첫날이 아니라 <strong>입춘(양력 2월 4일 전후)</strong>입니다. 사주에서 한 해의 시작을 입춘으로 보기 때문입니다.</p>
<p>그래서 <strong>1월에서 2월 초 사이에 태어났다면 아래 표의 띠가 아니라 앞 해의 띠</strong>일 수 있습니다. 예를 들어 1998년 1월생은 호랑이띠가 아니라 소띠입니다.</p>
<p>맘운자로에 생년월일을 넣으면 이 경계까지 맞춰서 자동으로 계산합니다. 태어난 시간은 몰라도 됩니다.</p>

<h2>출생연도별 띠 표</h2>
<div class="tw"><table>
  <thead><tr><th>출생연도</th><th>띠</th><th>간지</th><th>그 해 이름</th></tr></thead>
  <tbody>${rows.join('')}</tbody>
</table></div>

<h2>12띠 전체</h2>
<div class="grid">${CHINESE_ZODIAC.map((x) => `<a href="/animal/${x.key}/">${esc(x.emoji)} ${esc(x.name)}</a>`).join('')}</div>`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '띠는 태어난 해의 지지로 정합니다. 다만 띠가 바뀌는 기준은 1월 1일이 아니라 입춘(양력 2월 4일 전후)이라, 1월에서 2월 초에 태어났다면 앞 해의 띠가 됩니다. 1936년생부터 2032년생까지의 띠를 표로 정리했습니다.',
        faq: [
          { q: '1998년생은 무슨 띠인가요?',
            a: '호랑이띠입니다. 다만 1998년 1월에서 2월 초 사이에 태어났다면 입춘 전이라 앞 해의 소띠가 됩니다. 맘운자로에 생년월일을 넣으면 이 경계까지 자동으로 계산합니다.' },
          { q: '띠는 양력 기준인가요, 음력 기준인가요?',
            a: '둘 다 아닙니다. 사주에서 쓰는 한 해의 시작은 입춘(양력 2월 4일 전후)입니다. 음력 설과도 날짜가 다를 수 있습니다. 그래서 1~2월생은 양력 해로만 따지면 틀릴 수 있습니다.' },
          { q: '1월생인데 어느 띠로 봐야 하나요?',
            a: '태어난 날이 그 해의 입춘보다 앞이면 앞 해의 띠입니다. 입춘 날짜는 해마다 2월 3일에서 5일 사이로 조금씩 다릅니다. 맘운자로는 생년월일을 넣으면 그 해의 실제 입춘을 기준으로 맞춰 줍니다.' },
        ],
        title: '출생연도별 띠 찾기 (1936~2032) | 맘운자로',
        desc: '태어난 해로 내 띠를 찾는 표. 1936년생부터 2032년생까지. 1~2월생이 주의해야 할 입춘 기준까지 정리했습니다.',
        keywords: '띠 계산, 출생연도 띠, 몇년생 무슨 띠, 띠별 나이, 입춘 띠 기준, 내 띠 찾기, 띠 궁합, 무료 운세',
        h1: '🐾 출생연도로 띠 찾기',
        sub: '1936 ~ 2032년생',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 띠 › 출생연도',
        body,
      }),
    });
  }

  // ---------- 연도별 띠 페이지 (1936~2032, 97장) ----------
  // 2026-11-04 네이버 키워드 TOP10 중 여덟 개가 연도 쿼리였다
  // (2029년 띠 노출 281, 1937년생 띠 154, 2004년생 띠 66 …).
  // 그런데 여덟 개가 전부 /animal/years/ 한 장으로 들어왔다 — 합쳐서 노출 707에 클릭 8,
  // CTR 1.1%다. 같은 날 전용 페이지가 있는 "호랑이띠 삼합, 육합, 충"은
  // 노출 15에 클릭 3으로 CTR 20%였다. 노출이 모자란 게 아니라 안 눌린 것이다.
  //
  // 차이는 제목이다. "출생연도별 띠 찾기 (1936~2032)"는 답이 아니라 도구로 읽힌다.
  // "2029년 띠"를 검색한 사람은 "닭띠"라는 답을 보고 싶지, 표를 뒤지고 싶지 않다.
  // 그래서 연도마다 한 장씩 끊고, 제목이 곧 답이 되게 한다.
  //
  // ⚠️ 97장을 같은 틀로 찍으면 유사도가 올라 색인이 막힌다(2026-09에 85%로 겪었다).
  // 그래서 연도마다 실제로 갈리는 것만 쓴다 — 간지(60갑자라 60가지), 거기서 나오는
  // 오행과 색("검은 토끼"·"푸른 용"처럼 실제로 쓰는 이름), 띠(12가지), 나이, 앞뒤 해.
  // 그해 유명인이나 그해 운세처럼 지어내야 하는 것은 넣지 않는다.
  //
  // ⚠️ 나이는 빌드 시점 기준이다. 해가 바뀌면 다시 빌드해야 한다.
  // 틀린 값이 조용히 남지 않도록 기준 연도를 페이지에 그대로 적는다.
  {
    const REF_YEAR = Number(today().slice(0, 4));
    for (let y = YEAR_FROM; y <= YEAR_TO; y++) {
      const url = `/animal/year/${y}/`;
      const gj = ganjiOf(y);
      const z = gj.z;
      const prevZ = CHINESE_ZODIAC[animalIndexOfYear(y - 1)];
      const sameYears = yearsOf(z);
      const isFuture = y > REF_YEAR;
      const korAge = REF_YEAR - y + 1;   // 세는 나이
      const intlAge = REF_YEAR - y;      // 만 나이(생일 지난 경우)


      // ⚠️ 본문을 길게 쓰면 안 된다. 97장이 같은 설명을 반복하면 유사도가 올라
      // 색인이 통째로 막힌다(2026-09에 85%로 겪었다). 첫 판에서 긴 문단으로 썼다가
      // 중앙 80.8% / 같은 띠끼리 92%가 나와서 갈아엎었다.
      // 그래서 설명은 허브(/animal/years/)와 띠 페이지에 두고, 여기는 이 해에만
      // 해당하는 값으로 채운다 — 연도·간지·오행·나이·같은 간지 해·앞뒤 해.
      // 표가 문단보다 낫다. 값이 전부 다르기 때문이다.
      const ageRows = isFuture
        ? `<tr><td>나이</td><td>${REF_YEAR}년 기준 ${y - REF_YEAR}년 뒤에 오는 해입니다</td></tr>`
        : `<tr><td>만 나이</td><td><strong>${intlAge}세</strong> · 생일 전이면 ${intlAge - 1}세</td></tr>
    <tr><td>세는 나이</td><td>${korAge}세</td></tr>`;

      // ---------- 60년 쌍을 가르는 나이 이정표 (2026-11-16) ----------
      //
      // 간지는 60년마다 돌아온다. 그래서 1938년과 1998년이 **둘 다 무인년 노란
      // 호랑이**였고, 본문에서 다른 것이 연도 숫자와 나이 두 줄뿐이라 유사도가
      // 97.2% 였다(90% 넘는 쌍 86개). 행운번호 13장(93.2%)보다 높다.
      //
      // 가르는 축으로 **나이**를 골랐다. 실측이 둘 다 가리킨다 —
      //   `2011년 1월생 만나이` CTR 100% · `1938년생이 90되는해는` 100%
      // 그리고 나이는 60년 쌍에서 유일하게 60 만큼 어긋나는 값이다.
      //
      // ⚠️ **전부 계산으로 나오는 값만 쓴다.** 그 해에 무슨 일이 있었는지 같은
      // 것은 확인할 수 없어 한 줄도 쓰지 않는다(로또·책 규칙과 같은 선).
      //
      // 환갑을 맨 위에 두는 이유: 환갑은 **태어난 해의 간지가 돌아오는 해**라
      // 60갑자의 정의 그 자체다. 1938년생의 환갑이 1998년이고, 1998년생의
      // 환갑은 2058년이다 — 두 쌍둥이 페이지가 바로 이 줄에서 갈린다.
      //
      // ⚠️ 칠순·팔순 같은 전통 명칭은 세는 나이로 쇠기도 해서 쓰지 않는다.
      // `만 70세가 되는 해` 처럼 숫자로만 적는다. 헷갈리는 것은 안 쓴다.
      const MILESTONES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
      const nowAge = REF_YEAR - y;                 // 음수면 아직 안 태어난 해
      // 환갑(60)은 간지와 직결되므로 늘 넣고, 나머지는 지금 나이 가까이에서 고른다.
      const picked = [...new Set([60, ...MILESTONES
        .filter((m) => m !== 60)
        .sort((a, b) => Math.abs(a - nowAge) - Math.abs(b - nowAge))
        .slice(0, 4)])].sort((a, b) => a - b);
      const milestoneRows = picked.map((m) => {
        const when = y + m;                        // 만 m세가 되는 해
        const gap = when - REF_YEAR;
        const state = gap === 0 ? '<strong>올해입니다</strong>'
          : gap < 0 ? `${-gap}년 전에 지났습니다`
          : `${gap}년 뒤`;
        const label = m === 60
          ? `만 60세 <span class="k">(환갑)</span>`
          : `만 ${m}세`;
        const note = m === 60
          ? ` — 태어난 해의 간지 <strong>${esc(gj.ko)}년</strong>이 돌아오는 해입니다`
          : '';
        return `<tr><td>${label}</td><td><strong>${when}년</strong>${note}</td><td>${state}</td></tr>`;
      }).join('\n    ');

      // `2011년 1월생 만나이` CTR 100%. 1월생은 생일이 이미 지났으므로 만 나이가
      // 하나로 정해진다 — 입춘 경계와 같이 묻는 사람이 많아 그 절에 붙인다.
      const janAge = isFuture ? '' :
        `<p>${y}년 1월생의 ${REF_YEAR}년 만 나이는 <strong>${intlAge}세</strong>입니다. 1월은 연초라 생일이 이미 지났기 때문에 생일 전후로 갈리지 않습니다. 다만 <strong>띠는 ${esc(prevZ.name)}</strong>라는 점이 다릅니다.</p>`;

      const body = `
<div class="card">
  <p class="k">${y}년생</p>
  <p style="margin:0;font-size:19px;font-weight:700;">${esc(z.emoji)} ${esc(z.name)}입니다</p>
  <p style="margin:6px 0 0;">${esc(gj.ko)}년(${esc(gj.han)}) · ${esc(gj.colorAnimal)}의 해</p>
</div>

<h2>${y}년생 한눈에</h2>
<div class="tw"><table>
  <tbody>
    <tr><td>띠</td><td><a href="/animal/${z.key}/">${esc(z.emoji)} ${esc(z.name)}</a></td></tr>
    <tr><td>간지</td><td><strong>${esc(gj.ko)}년</strong> (${esc(gj.han)})</td></tr>
    <tr><td>그 해 이름</td><td>${esc(gj.colorAnimal)}의 해</td></tr>
    <tr><td>천간 · 오행</td><td>${esc(gj.gan.ko)}(${esc(gj.gan.h)}) · ${esc(gj.gan.el)}</td></tr>
    <tr><td>지지</td><td>${esc(ZHI_KO[z.zhi])}(${esc(z.zhi)})</td></tr>
    ${ageRows}
    <tr><td>1~2월생이면</td><td><a href="/animal/${prevZ.key}/">${esc(prevZ.emoji)} ${esc(prevZ.name)}</a> (${y - 1}년생)</td></tr>
    <tr><td>60갑자 순번</td><td>${((y - 4) % 60 + 60) % 60 + 1}번째 / 60</td></tr>
    <tr><td>같은 ${esc(gj.ko)}년</td><td>${y - 60}년 · <strong>${y}년</strong> · ${y + 60}년</td></tr>
    <tr><td>윤년</td><td>${(y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? `윤년입니다 (2월이 29일까지)` : '평년입니다'}</td></tr>
  </tbody>
</table></div>
<p class="k">${isFuture ? '간지와 띠는 달력으로 이미 정해져 있어 미리 알 수 있습니다.' : `나이는 ${REF_YEAR}년 기준입니다. 2023년 6월부터 법으로 쓰는 나이는 만 나이입니다.`}</p>

<h2>${y}년 1월생은 ${esc(prevZ.name)}입니다</h2>
<p>띠는 1월 1일이 아니라 <strong>입춘</strong>에 바뀝니다. ${y}년 1월 1일부터 2월 3일경 사이에 태어났다면 ${esc(z.name)}가 아니라 ${y - 1}년의 <a href="/animal/${prevZ.key}/">${esc(prevZ.name)}</a>입니다. 맘운자로에 생년월일을 넣으면 그 해의 실제 입춘으로 맞춰 줍니다.</p>
${janAge}
<p><a href="/animal/years/">입춘 기준 자세히 ›</a></p>

<h2>${y}년생의 나이 이정표</h2>
<p>${isFuture ? `${y}년은 ${REF_YEAR}년 기준 ${y - REF_YEAR}년 뒤에 옵니다. 그 뒤의 나이를 미리 적어 둡니다.` : `${REF_YEAR}년 기준 만 ${intlAge}세입니다. 앞뒤로 어느 해에 몇 살이 되는지입니다.`}</p>
<div class="tw"><table>
  <thead><tr><th>나이</th><th>그 해</th><th>${REF_YEAR}년 기준</th></tr></thead>
  <tbody>
    ${milestoneRows}
  </tbody>
</table></div>
<p class="k">만 나이 기준입니다. 2023년 6월부터 법으로 쓰는 나이는 만 나이입니다.</p>

<h2>${y}년생과 같은 ${esc(gj.ko)}년</h2>
<p>간지는 <strong>60년마다</strong> 돌아옵니다. 그래서 ${y}년생이 <strong>만 60세(환갑)</strong>가 되는 ${y + 60}년이 다시 ${esc(gj.ko)}년이고, 60년 전인 ${y - 60}년도 ${esc(gj.ko)}년이었습니다.</p>
${y - 60 >= YEAR_FROM ? `<p><strong>${y - 60}년생</strong>은 ${y}년생과 같은 ${esc(gj.colorAnimal)}입니다. ${y - 60}년생이 환갑을 맞은 해가 바로 ${y}년이고, ${REF_YEAR}년 기준 만 ${REF_YEAR - (y - 60)}세입니다 — ${y}년생보다 정확히 60세 위입니다. <a href="/animal/year/${y - 60}/">${y - 60}년생 보기 ›</a></p>` : `<p>${y - 60}년은 이 표(${YEAR_FROM}~${YEAR_TO})보다 앞이라 따로 두지 않았습니다.</p>`}
${y + 60 <= YEAR_TO ? `<p><strong>${y + 60}년생</strong>도 같은 ${esc(gj.colorAnimal)}입니다. ${y}년생이 환갑을 맞는 해에 태어나는 사람들이고, ${REF_YEAR}년 기준으로는 ${y + 60 - REF_YEAR}년 뒤에 옵니다. <a href="/animal/year/${y + 60}/">${y + 60}년생 보기 ›</a></p>` : `<p>${y + 60}년은 이 표(${YEAR_FROM}~${YEAR_TO})보다 뒤라 따로 두지 않았습니다. ${y}년생의 환갑이 그 해입니다.</p>`}
<p class="k">띠(${esc(z.name)})만 같은 해는 12년마다 오지만, <strong>간지까지 같은 해는 60년마다</strong>입니다. 아래 "${esc(z.name)}인 다른 해"에는 12년 간격이 전부 들어 있습니다.</p>

<h2>${esc(z.name)}는 어떤 사람인가</h2>
<p>${noDot(z.trait)}. 키워드는 <strong>${esc(z.keyword)}</strong>입니다.</p>
<p><a href="/animal/${z.key}/">${esc(z.name)} 성격과 띠 궁합(삼합·육합·충) 전체 보기 ›</a></p>

<h2>${esc(z.name)}인 다른 해</h2>
<div class="grid">${sameYears.map((o) => (o === y
  ? `<span><strong>${o}년</strong></span>`
  : `<a href="/animal/year/${o}/">${o}년</a>`)).join('')}</div>

<h2>앞뒤 해</h2>
<div class="grid">${[y - 1, y + 1].filter((o) => o >= YEAR_FROM && o <= YEAR_TO).map((o) => {
  const og = ganjiOf(o);
  return `<a href="/animal/year/${o}/">${o}년생 ${esc(og.z.emoji)} ${esc(og.z.name)} (${esc(og.ko)}년)</a>`;
}).join('')}</div>
<p><a href="/animal/years/">출생연도 전체 표 (1936~2032) ›</a></p>`;

      const answer = `${y}년생은 ${z.name}입니다. ${y}년의 간지는 ${gj.ko}년(${gj.han})이고, 천간 ${gj.gan.ko}의 오행이 ${gj.gan.el}${josa(gj.gan.el, '이라', '라')} ${gj.colorAnimal}의 해라고 부릅니다. `
        + `다만 띠가 바뀌는 기준은 1월 1일이 아니라 입춘(양력 2월 4일 전후)이라, ${y}년 1월에서 2월 초에 태어났다면 앞 해 ${y - 1}년의 ${prevZ.name}가 됩니다.`
        + (isFuture ? '' : ` ${REF_YEAR}년 기준 만 ${intlAge}세입니다.`);

      const faq = [
        { q: `${y}년생은 무슨 띠인가요?`,
          a: `${z.name}입니다. ${y}년의 간지가 ${gj.ko}년(${gj.han})이고 지지가 ${ZHI_KO[z.zhi]}(${z.zhi})이기 때문입니다. `
             + `단 ${y}년 1월에서 2월 초 사이에 태어났다면 입춘 전이라 ${y - 1}년의 ${prevZ.name}가 됩니다.` },
        { q: `${y}년은 무슨 해인가요?`,
          a: `${gj.ko}년(${gj.han}), ${gj.colorAnimal}의 해입니다. 천간 ${gj.gan.ko}의 오행이 ${gj.gan.el}${josa(gj.gan.el, '이라', '라')} 그 색이 붙습니다. `
             + `간지는 60년마다 돌아오므로 ${y - 60}년과 ${y + 60}년도 ${gj.ko}년입니다.` },
        ...(isFuture ? [] : [{ q: `${y}년생은 몇 살인가요?`,
          a: `${REF_YEAR}년 기준 만 ${intlAge}세, 생일 전이면 ${intlAge - 1}세입니다. 세는 나이로는 ${korAge}세입니다.` }]),
      ];

      // 제목 — 2026-11-16, 실측 CTR 을 보고 바꿨다.
      //
      // 11/08 하루치 키워드에서 **눌린 말과 안 눌린 말이 갈렸다.**
      //   눌림: `2029년 노란 닭` 100% · `2011년생 간지` 100% ·
      //         `노란 원숭이띠` 25% · `2030년 띠 무슨 띠` 11.1%
      //   안 눌림: `2029년 띠` 170노출 0% · `2003년생 띠` 116노출 0% ·
      //         `병신년` 87노출 0%
      //
      // ⚠️ `2003년생 띠` 가 결정적이다. 제목이 이미 "2003년생은 무슨 띠?" 로
      // 거의 완전히 일치하는데 0% 다. **그건 제목 문제가 아니라 순위 문제다** —
      // 큰 볼륨 쿼리에서 우리가 아래에 있어 사람이 거기까지 안 간다.
      // 제목을 고쳐도 저 170·116·87 은 안 바뀐다. 기대를 그만큼만 건다.
      //
      // 고칠 수 있는 것은 **이미 눌리고 있는 긴 꼬리**다. 간지는 괄호 안에,
      // 색+동물은 설명에만 있었는데 둘 다 CTR 100%·25% 가 난 표현이다.
      // 그래서 간지를 괄호 밖으로 꺼내고 색+동물을 제목에 넣는다.
      //
      // 나이는 제목에서 뺐다. 실측 노출이 1(`1938년생이 90되는해는`)이라
      // 간지·색동물보다 약하고, 설명·키워드·본문에는 그대로 남는다.
      // 제목은 36자 → 30자로 오히려 짧아진다.
      //
      // ⚠️ **연도 97장만 바꾼다.** 띠·타로·MBTI·별자리는 그대로 둬서 대조군으로
      // 쓴다. 한 번에 하나만 바꿔야 효과를 가려낼 수 있다(2026-11-04 교훈).
      pages.push({
        url,
        html: shell({
          url,
          answer,
          faq,
          title: `${y}년생은 무슨 띠? ${z.name} · ${gj.ko}년 ${gj.colorAnimal}의 해 | 맘운자로`,
          desc: `${y}년생은 ${z.name}. ${gj.ko}년(${gj.han}), ${gj.colorAnimal}의 해입니다.`
            + (isFuture ? '' : ` ${REF_YEAR}년 기준 만 ${intlAge}세.`)
            + ` 1~2월생이 주의해야 할 입춘 기준과 띠 궁합까지 정리했습니다.`,
          keywords: `${y}년생, ${y}년생 띠, ${y}년 띠, ${y}년생 무슨 띠, ${y}년생 나이, ${gj.ko}년, ${gj.colorAnimal}의 해, ${z.name}, ${z.name} 몇년생, 띠 궁합, 입춘 띠 기준, 무료 운세`,
          h1: `${z.emoji} ${y}년생`,
          sub: `${z.name} · ${gj.ko}년(${gj.han}) · ${gj.colorAnimal}의 해`,
          breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › <a href="/animal/years/">출생연도</a> › ${y}년생`,
          body,
        }),
      });
    }
  }

  // ---------- 띠별 행운의 숫자 (12장 + 허브 1장) ----------
  // 앱에 주간 행운번호(lucky.js)가 있는데 바깥에 한 글자도 안 보였다.
  // "로또번호 생성기"로 가면 동행복권과 수백 개 사이트에 밀린다 — 타로가 그래서
  // 노출 334에 클릭 3이었다. 우리가 남과 다른 건 "띠로 뽑는다"는 쪽이라
  // "쥐띠 행운의 숫자"처럼 답이 정해진 틈새로 간다.
  //
  // ⚠️ 가장 중요한 선. lucky.js 맨 위에 효성님이 써둔 규칙을 그대로 지킨다 —
  // "어떤 방식으로 뽑아도 당첨 확률은 같은데, 분석해서 뽑았다고 하면 당첨
  // 가능성을 암시하게 된다. 돈이 오가는 영역이라 그 선은 넘지 않는다."
  // 그래서 이 페이지들은 (1) 당첨을 암시하는 문장을 한 줄도 쓰지 않고,
  // (2) 확률이 같다는 것을 페이지마다 분명히 적고,
  // (3) 지어낸 당첨 사례를 절대 쓰지 않는다.
  //
  // 숫자의 근거도 지어내지 않는다. 십이지 순번(자1~해12)과 오행 생성수
  // (수 1·6, 화 2·7, 목 3·8, 금 4·9, 토 5·10)는 하도에서 온 전통 값이다.
  // 앱이 뽑는 번호는 사주+주차 해시라 띠만으로는 안 나온다. 그래서 페이지는
  // "전통이 이 띠에 붙여온 수"까지만 말하고, 본인 번호는 앱으로 보낸다.
  {
    // 지지의 오행. 십이지에 고정으로 붙는 값이다.
    const ZHI_ELEMENT = {
      子: '수', 丑: '토', 寅: '목', 卯: '목', 辰: '토', 巳: '화',
      午: '화', 未: '토', 申: '금', 酉: '금', 戌: '토', 亥: '수',
    };
    // 오행 생성수(하도)와 색. GAN의 색 규칙과 같은 체계다.
    const EL_NUM = { 수: [1, 6], 화: [2, 7], 목: [3, 8], 금: [4, 9], 토: [5, 10] };
    const EL_COLOR = { 수: '검정', 화: '빨강', 목: '파랑', 금: '하양', 토: '노랑' };
    // 십이지에 원래 붙어 있는 시간과 방위. 전통 값이라 지어낼 게 없고, 띠마다 다르다.
    // ("호랑이띠 시간", "인시 몇시" 같은 검색도 여기로 받는다)
    const ZHI_HOUR = {
      子: '23시~01시', 丑: '01시~03시', 寅: '03시~05시', 卯: '05시~07시',
      辰: '07시~09시', 巳: '09시~11시', 午: '11시~13시', 未: '13시~15시',
      申: '15시~17시', 酉: '17시~19시', 戌: '19시~21시', 亥: '21시~23시',
    };
    const ZHI_DIR = {
      子: '북', 丑: '북북동', 寅: '동북동', 卯: '동', 辰: '동남동', 巳: '남남동',
      午: '남', 未: '남남서', 申: '서남서', 酉: '서', 戌: '서북서', 亥: '북북서',
    };
    const ZHI_NAME = {
      子: '자시', 丑: '축시', 寅: '인시', 卯: '묘시', 辰: '진시', 巳: '사시',
      午: '오시', 未: '미시', 申: '신시', 酉: '유시', 戌: '술시', 亥: '해시',
    };
    const MAXN = 45; // 앱의 행운번호와 같은 범위

    const luckyOf = (z) => {
      const order = CHINESE_ZODIAC.findIndex((x) => x.zhi === z.zhi) + 1; // 자=1 … 해=12
      const el = ZHI_ELEMENT[z.zhi];
      const base = EL_NUM[el];
      // 십이지 수 계열 — 순번에 12씩 더한다
      const byZhi = [];
      for (let n = order; n <= MAXN; n += 12) byZhi.push(n);
      // 오행 수 계열 — 생성수에 10씩 더한다
      const byEl = [];
      base.forEach((b) => { for (let n = b; n <= MAXN; n += 10) byEl.push(n); });
      byEl.sort((a, b) => a - b);
      // 순번과 생성수가 겹칠 수 있다(쥐는 순번 1, 수의 생성수도 1). 대표 수에서는 합치고 중복을 뺀다.
      const headline = [...new Set(byZhi.concat(base))].sort((a, b) => a - b);
      return { order, el, base, byZhi, byEl, headline, color: EL_COLOR[el] };
    };

    // 당첨을 암시하지 않으면서 재미는 남기는 공통 문단. 페이지마다 같은 말을
    // 반복하는 자리라 짧게 쓴다(유사도).
    const fairPlay = `
<div class="card">
  <p style="margin:0;"><strong>전통에서 붙여온 수</strong>입니다. 로또는 어떤 방법으로 뽑아도 확률이 같습니다.</p>
</div>`;

    CHINESE_ZODIAC.forEach((z) => {
      const L = luckyOf(z);
      const url = `/animal/${z.key}/lucky/`;
      const sam = Z.SAMHAP.find((g) => g.includes(z.zhi)) || [];
      const samNames = sam.filter((x) => x !== z.zhi).map((x) => CHINESE_ZODIAC.find((c) => c.zhi === x));

      const body = `
<div class="card">
  <p class="k">${esc(z.name)} · 십이지 ${esc(z.zhi)} · 오행 ${esc(L.el)}</p>
  <p style="margin:0;font-size:19px;font-weight:700;">${L.headline.join(' · ')}</p>
  <p style="margin:6px 0 0;">색은 <strong>${esc(L.color)}</strong>입니다</p>
</div>
${fairPlay}

<h2>${esc(z.name)}의 수는 어디서 나오나</h2>
<p>두 갈래입니다. 지어낸 것이 아니라 십이지와 오행에 원래 붙어 있는 값입니다.</p>
<div class="tw"><table>
  <tbody>
    <tr><td>십이지 순번</td><td><strong>${L.order}</strong>번째 (${esc(z.zhi)})</td></tr>
    <tr><td>지지의 오행</td><td>${esc(L.el)}</td></tr>
    <tr><td>오행 생성수</td><td><strong>${L.base.join(' · ')}</strong></td></tr>
    <tr><td>오행의 색</td><td>${esc(L.color)}</td></tr>
    <tr><td>시간</td><td>${esc(ZHI_NAME[z.zhi])} · <strong>${esc(ZHI_HOUR[z.zhi])}</strong></td></tr>
    <tr><td>방위</td><td>${esc(ZHI_DIR[z.zhi])}</td></tr>
    <tr><td>삼합 무리</td><td>${esc(z.name)} · ${samNames.map((o) => esc(o.name)).join(' · ')}</td></tr>
  </tbody>
</table></div>
<p>십이지는 수만 아니라 <strong>시간과 방위</strong>도 나눠 가집니다. ${esc(z.zhi)}가 맡은 시간은 ${esc(ZHI_NAME[z.zhi])}, 곧 ${esc(ZHI_HOUR[z.zhi])}이고 방위는 ${esc(ZHI_DIR[z.zhi])}입니다. 사주에서 태어난 시(時)를 따질 때 쓰는 그 구분입니다.</p>
<p>지지 ${esc(z.zhi)}의 오행이 ${esc(L.el)}이고, 하도(河圖)에서 ${esc(L.el)}에 붙는 수가 <strong>${L.base.join('과 ')}</strong>입니다. <a href="/animal/lucky/">오행별 수가 어떻게 정해지는지 ›</a></p>

<h2>1~45로 펼치면</h2>
<p>로또 범위에 맞춰 늘리면 이렇게 됩니다.</p>
<div class="tw"><table>
  <tbody>
    <tr><td>십이지 계열<br><span class="k">${L.order}에 12씩</span></td><td><strong>${L.byZhi.join(' · ')}</strong></td></tr>
    <tr><td>오행 계열<br><span class="k">${L.base.join('·')}에 10씩</span></td><td><strong>${L.byEl.join(' · ')}</strong></td></tr>
  </tbody>
</table></div>

<h2>내 번호는 따로 있습니다</h2>
<p>위의 수는 ${esc(z.name)}이면 누구나 같습니다. 맘운자로는 사주와 별자리까지 넣어 사람마다 다른 번호를 주 1회 뽑습니다(기록 탭 → 행운번호). 번호를 AI로 분석해서 뽑지 않습니다 — 어떤 방식으로 뽑아도 확률은 같기 때문입니다.</p>

<p><a href="/animal/${z.key}/">${esc(z.name)} 성격 · 띠 궁합 · 몇년생인지 보기 ›</a></p>

<h2>다른 띠의 행운의 숫자</h2>
<div class="grid">${CHINESE_ZODIAC.map((x) => (x.key === z.key
  ? `<span><strong>${esc(x.emoji)} ${esc(x.name)}</strong></span>`
  : `<a href="/animal/${x.key}/lucky/">${esc(x.emoji)} ${esc(x.name)}</a>`)).join('')}</div>
<p><a href="/animal/lucky/">띠별 행운의 숫자 한눈에 보기 ›</a></p>`;

      pages.push({
        url,
        html: shell({
          url,
          answer: `${z.name}의 수는 십이지 순번 ${L.order}번과 오행 ${L.el}의 생성수 ${L.base.join('·')}입니다. `
            + `지지 ${z.zhi}의 오행이 ${L.el}이고, 하도에서 ${L.el}에 붙는 수가 ${L.base.join('과 ')}이기 때문입니다. 색은 ${L.color}입니다. `
            + `1~45로 펼치면 십이지 계열은 ${L.byZhi.join('·')}, 오행 계열은 ${L.byEl.join('·')}입니다. `
            + `다만 이 수는 전통 풀이이지 당첨을 예측하는 수가 아닙니다. 로또는 어떤 방법으로 뽑아도 확률이 같습니다.`,
          faq: [
            { q: `${z.name} 행운의 숫자는 뭔가요?`,
              a: `십이지 순번 ${L.order}번과 오행 ${L.el}의 생성수 ${L.base.join('·')}입니다. `
                 + `1~45로 펼치면 ${L.byZhi.join('·')}(십이지 계열), ${L.byEl.join('·')}(오행 계열)입니다. `
                 + `전통에서 붙여온 수이지 당첨을 예측하는 수가 아닙니다.` },
            { q: `${z.name}의 시간은 몇 시인가요?`,
              a: `${ZHI_NAME[z.zhi]}, 곧 ${ZHI_HOUR[z.zhi]}입니다. 십이지가 하루 24시간을 두 시간씩 나눠 맡는데 ${z.name}의 지지 ${z.zhi}가 그 자리입니다. 방위로는 ${ZHI_DIR[z.zhi]}입니다.` },
            { q: `${z.name} 행운의 색은 뭔가요?`,
              a: `${L.color}입니다. 지지 ${z.zhi}의 오행이 ${L.el}이고, 오행마다 색이 정해져 있기 때문입니다(수는 검정, 화는 빨강, 목은 파랑, 금은 하양, 토는 노랑).` },
            { q: `이 번호로 로또를 사면 당첨 확률이 올라가나요?`,
              a: `아닙니다. 어떤 방법으로 뽑아도 확률이 같습니다. 맘운자로도 번호를 AI로 분석해서 뽑지 않습니다.` },
          ],
          title: `${z.name} 행운의 숫자 — ${L.headline.join('·')} (오행 ${L.el}, 색은 ${L.color}) | 맘운자로`,
          desc: `${z.name}의 행운의 숫자와 색. 십이지 순번 ${L.order}번, 오행 ${L.el}의 생성수 ${L.base.join('·')}, 색은 ${L.color}. 1~45로 펼친 표까지. 당첨 확률과는 무관합니다.`,
          keywords: `${z.name} 행운의 숫자, ${z.name} 행운의 색, ${z.name} 시간, ${z.name} 방위, ${ZHI_NAME[z.zhi]}, ${ZHI_NAME[z.zhi]} 몇시, 띠별 행운의 숫자, 띠별 행운의 색, 십이지 ${z.zhi}, 오행 ${L.el}, 오행 생성수`,
          h1: `${z.emoji} ${z.name} 행운의 숫자`,
          sub: `십이지 ${z.zhi} · 오행 ${L.el} · ${L.color} · ${ZHI_NAME[z.zhi]}(${ZHI_HOUR[z.zhi]})`,
          breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › <a href="/animal/lucky/">띠별 행운의 숫자</a> › ${esc(z.name)}`,
          body,
        }),
      });
    });

    // 허브
    {
      const url = '/animal/lucky/';
      const rows = CHINESE_ZODIAC.map((z) => {
        const L = luckyOf(z);
        return `<tr><td><a href="/animal/${z.key}/lucky/">${esc(z.emoji)} ${esc(z.name)}</a></td><td><strong>${L.headline.join(' · ')}</strong></td><td>${esc(L.el)}</td><td>${esc(L.color)}</td></tr>`;
      }).join('');
      const body = `
<div class="card">
  <p class="k">십이지 12띠</p>
  <p style="margin:0;font-size:17px;font-weight:700;">띠마다 붙어 있는 수와 색</p>
</div>
${fairPlay}

<h2>띠별 행운의 숫자 · 색</h2>
<div class="tw"><table>
  <thead><tr><th>띠</th><th>수</th><th>오행</th><th>색</th></tr></thead>
  <tbody>${rows}</tbody>
</table></div>

<h2>이 수는 어떻게 나오나</h2>
<p>두 갈래를 씁니다. 둘 다 지어낸 값이 아닙니다.</p>
<ul>
  <li><strong>십이지 순번</strong> — 자(쥐)가 1번, 해(돼지)가 12번입니다.</li>
  <li><strong>오행 생성수</strong> — 하도(河圖)에서 온 값입니다. 수는 1·6, 화는 2·7, 목은 3·8, 금은 4·9, 토는 5·10.</li>
</ul>
<p>띠마다 지지가 다르고 지지마다 오행이 달라서, 띠가 다르면 수도 색도 달라집니다.</p>

<h2>내 번호는 따로 있습니다</h2>
<p>위의 수는 같은 띠면 누구나 같습니다. 맘운자로는 띠만 보지 않고 <strong>사주와 별자리까지</strong> 같이 넣어 사람마다 다른 번호를 주 1회 뽑아 줍니다. 기록 탭의 <strong>행운번호</strong>에 있습니다.</p>
<p>번호를 AI로 분석해서 뽑지 않습니다. 어떤 방식으로 뽑아도 확률은 같기 때문입니다. 매주 한 번, 고르는 수고를 더는 쪽입니다.</p>

<h2>12띠 전체</h2>
<div class="grid">${CHINESE_ZODIAC.map((x) => `<a href="/animal/${x.key}/">${esc(x.emoji)} ${esc(x.name)}</a>`).join('')}</div>`;

      pages.push({
        url,
        html: shell({
          url,
          answer: '띠별 행운의 숫자는 십이지 순번(자1~해12)과 지지 오행의 생성수(수 1·6, 화 2·7, 목 3·8, 금 4·9, 토 5·10)에서 나옵니다. '
            + '색도 오행을 따라 수는 검정, 화는 빨강, 목은 파랑, 금은 하양, 토는 노랑입니다. '
            + '다만 전통 풀이이지 당첨을 예측하는 수가 아니며, 로또는 어떤 방법으로 뽑아도 확률이 같습니다.',
          faq: [
            { q: '띠별 행운의 숫자는 어떻게 정해지나요?',
              a: '십이지 순번과 지지 오행의 생성수를 씁니다. 순번은 자(쥐)가 1번, 해(돼지)가 12번입니다. '
                 + '생성수는 하도에서 온 값으로 수 1·6, 화 2·7, 목 3·8, 금 4·9, 토 5·10입니다.' },
            { q: '띠별 행운의 색은 뭔가요?',
              a: '오행을 따릅니다. 수는 검정, 화는 빨강, 목은 파랑, 금은 하양, 토는 노랑입니다. '
                 + '쥐띠와 돼지띠는 수라 검정, 호랑이띠와 토끼띠는 목이라 파랑입니다.' },
            { q: '이 번호로 로또를 사면 당첨 확률이 올라가나요?',
              a: '아닙니다. 로또는 어떤 방법으로 뽑아도 확률이 같습니다. 맘운자로도 번호를 AI로 분석해서 뽑지 않습니다.' },
          ],
          title: '띠별 행운의 숫자와 색 — 12띠 전부 (십이지·오행 기준) | 맘운자로',
          desc: '12띠 각각의 행운의 숫자와 색을 한 표로. 십이지 순번과 오행 생성수에서 나온 값입니다. 당첨 확률과는 무관합니다.',
          keywords: '띠별 행운의 숫자, 띠별 행운의 색, 띠 행운번호, 십이지 순번, 오행 생성수, 쥐띠 행운의 숫자, 호랑이띠 행운의 숫자, 용띠 행운의 숫자',
          h1: '🔢 띠별 행운의 숫자',
          sub: '십이지 12띠 · 수와 색',
          breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 띠별 행운의 숫자',
          body,
        }),
      });
    }
  }

  // ---------- 간지 60장 + 허브 (/ganji/) ----------
  // ganjiOf · GAN · ZHI_KO · animalNoun 이 이 스코프에 살아 있어서 여기서 부른다.
  // 밖으로 빼면 간지 계산을 두 벌로 만들게 된다 — 두 벌을 두면 한쪽이 썩는다.
  ganjiHub({ ganjiOf, ZHI_KO, GAN, CHINESE_ZODIAC });
  ganjiPages({ ganjiOf, CHINESE_ZODIAC, ZHI_KO, GAN, animalNoun });
}

// 궁합 페이지.
//
// 2026-11-09. 사이트맵 207장에 궁합 페이지가 **0장**이었다. 앱에는 궁합센터가
// 있는데(생년월일·띠·별자리 세 가지, 주사를 놓아야 열린다) 바깥에서는 그게
// 보이지 않았다. "사주 궁합"·"생년월일 궁합" 검색을 받을 그릇이 없었던 셈이다.
// 연도 페이지를 만들기 전과 같은 상황이고, 그건 통했다.
//
// ⚠️ 쌍 조합 페이지는 만들지 않는다. 띠 12×12=78, 별자리 78을 찍으면 유사도가
// 폭발한다(행운의 숫자 13장이 최대 93.2%였다). 체계마다 허브 한 장씩 다섯 장만
// 만든다 — 사주·띠·별자리·MBTI는 설명하는 내용이 서로 완전히 달라서 안전하다.
//
// 내용은 전부 앱이 실제로 쓰는 데이터다(zodiac-data.js, mbti-data.js).
// 글과 앱이 다른 말을 하면 글을 보고 들어온 사람이 바로 알아챈다.
function matchPages(Z, M) {
  const { SAJU_PAIR_LINES, ANIMAL_PAIR_LINES, ZODIAC_PAIR_LINES, SAJU_ZHI_BONUS,
          CHINESE_ZODIAC, ZODIAC_SIGNS, SAMHAP, YUKHAP, CHUNG, WONJIN } = Z;
  const { MBTI_MATCH, MBTI_TYPES } = M;

  const appCta = `
<h2>맘운자로에서 직접 보기</h2>
<p>생년월일만 넣으면 아래 계산이 자동으로 됩니다. 태어난 시간은 몰라도 됩니다 — 일간과 연지는 시(時)와 무관하기 때문입니다.</p>
<p>결과는 <strong>주사를 놓아야 열립니다</strong>. 열고 나면 상대에게 바로 보낼 수 있습니다.</p>`;

  // ---------- 1. 궁합 허브 ----------
  {
    const url = '/match/';
    const body = `
<div class="card">
  <p class="k">궁합 보는 법은 하나가 아닙니다</p>
  <p style="margin:0;font-size:17px;font-weight:700;">무엇을 보느냐에 따라 답이 달라집니다</p>
</div>

<h2>세 가지를 구분하세요</h2>
<div class="tw"><table>
  <thead><tr><th>방식</th><th>보는 것</th><th>정확도</th></tr></thead>
  <tbody>
    <tr><td><a href="/match/saju/">생년월일 궁합</a></td><td>태어난 <strong>날</strong>의 천간(일간) 오행</td><td>가장 좁게 본다</td></tr>
    <tr><td><a href="/match/animal/">띠 궁합</a></td><td>태어난 <strong>해</strong>의 지지</td><td>같은 해면 모두 같다</td></tr>
    <tr><td><a href="/match/zodiac/">별자리 궁합</a></td><td>태어난 <strong>달·날</strong>의 원소</td><td>12분의 1로 나뉜다</td></tr>
    <tr><td><a href="/match/mbti/">MBTI 궁합</a></td><td>성격 네 축</td><td>사주와 무관한 별개 체계</td></tr>
  </tbody>
</table></div>
<p><strong>띠 궁합만 보고 "우리는 충이라 안 맞아"라고 단정하지 마세요.</strong> 띠는 태어난 해 하나만 봅니다. 같은 해에 태어난 사람이 수십만 명인데 그들의 궁합이 전부 같을 리 없습니다. 날까지 보는 생년월일 궁합이 더 좁게 봅니다.</p>

<h2>점수보다 중요한 것은 방향입니다</h2>
<p>대부분의 궁합은 "87점" 같은 숫자로 끝납니다. 그런데 같은 점수라도 <strong>누가 누구를 살리는 관계인지</strong>는 완전히 다릅니다.</p>
<div class="tw"><table>
  <thead><tr><th>관계</th><th>무슨 뜻인가</th></tr></thead>
  <tbody>${['give', 'receive', 'same', 'control', 'pressed'].map((k) => {
    const d = SAJU_PAIR_LINES[k];
    return `<tr><td><strong>${esc(d.label)}</strong><br><span class="k">${'★'.repeat(d.stars)}${'☆'.repeat(5 - d.stars)}</span></td><td>${esc(d.line)}</td></tr>`;
  }).join('')}</tbody>
</table></div>
<p><a href="/match/saju/">이 다섯 가지가 어떻게 나뉘는지 보기 ›</a></p>
${appCta}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '궁합은 보는 방식이 여러 가지입니다. 생년월일 궁합은 태어난 날의 천간(일간) 오행을, 띠 궁합은 태어난 해의 지지를, 별자리 궁합은 태어난 달과 날의 원소를 봅니다. '
          + '띠 궁합은 같은 해에 태어나면 모두 같은 결과가 나오므로 날까지 보는 생년월일 궁합이 더 좁게 봅니다. '
          + '또 점수보다 방향이 중요합니다 — 같은 별 개수라도 내가 상대를 살리는 사이인지, 상대가 나를 살리는 사이인지는 완전히 다릅니다.',
        faq: [
          { q: '궁합은 어떤 방식으로 보는 게 가장 정확한가요?',
            a: '보는 범위가 다릅니다. 띠는 태어난 해만, 별자리는 달과 날을, 생년월일 궁합은 태어난 날의 천간까지 봅니다. '
               + '같은 해에 태어난 사람이 수십만 명이므로 띠만으로는 좁게 보기 어렵습니다. 날까지 보는 쪽이 더 구체적입니다.' },
          { q: '띠 궁합에서 충이면 만나면 안 되나요?',
            a: '아닙니다. 충은 정면으로 부딪히는 자리라는 뜻이지 만나면 안 된다는 뜻이 아닙니다. '
               + '부딪히는 지점이 어디인지 미리 알고 있으면 대부분 넘어갑니다.' },
          { q: 'MBTI 궁합과 사주 궁합은 같이 봐도 되나요?',
            a: '서로 다른 체계라 결과가 엇갈릴 수 있습니다. 사주는 태어난 때를, MBTI는 지금의 성격 성향을 봅니다. '
               + '둘이 다르게 나왔다고 해서 어느 한쪽이 틀린 것은 아닙니다.' },
        ],
        title: '궁합 보는 법 — 생년월일·띠·별자리·MBTI 뭐가 다른가 | 맘운자로',
        desc: '궁합 네 가지 방식의 차이와, 점수보다 중요한 다섯 가지 관계 방향. 무료로 생년월일 궁합까지.',
        keywords: '궁합, 궁합 보는 법, 사주 궁합, 생년월일 궁합, 띠 궁합, 별자리 궁합, MBTI 궁합, 무료 궁합, 궁합 무료',
        h1: '💞 궁합 보는 법',
        sub: '생년월일 · 띠 · 별자리 · MBTI',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 궁합',
        body,
      }),
    });
  }

  // ---------- 2. 생년월일(사주) 궁합 — 본편 ----------
  {
    const url = '/match/saju/';
    const GEN = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' };
    const CON = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' };
    const body = `
<div class="card">
  <p class="k">태어난 날의 천간(일간) 오행으로 봅니다</p>
  <p style="margin:0;font-size:17px;font-weight:700;">점수가 아니라 방향이 나옵니다</p>
</div>

<h2>다섯 가지 관계</h2>
<p>두 사람의 일간 오행이 어떤 관계인지로 갈립니다. 같은 별 개수라도 뜻이 전혀 다릅니다.</p>
<div class="tw"><table>
  <thead><tr><th>관계</th><th>설명</th><th>주의할 점</th></tr></thead>
  <tbody>${['give', 'receive', 'same', 'control', 'pressed'].map((k) => {
    const d = SAJU_PAIR_LINES[k];
    return `<tr><td><strong>${esc(d.label)}</strong><br><span class="k">${'★'.repeat(d.stars)}${'☆'.repeat(5 - d.stars)}</span></td><td>${esc(d.line)}</td><td>${esc(d.caution)}</td></tr>`;
  }).join('')}</tbody>
</table></div>

<h2>오행이 어떻게 이어지는가</h2>
<p><strong>상생(相生)</strong> — 앞의 것이 뒤의 것을 살립니다. 이 방향이면 "살려주는 사이"입니다.</p>
<p class="k">${Object.keys(GEN).map((k) => `${k} → ${GEN[k]}`).join(' · ')}</p>
<p><strong>상극(相剋)</strong> — 앞의 것이 뒤의 것을 누릅니다. 이 방향이면 "끌고 가는 사이"입니다.</p>
<p class="k">${Object.keys(CON).map((k) => `${k} → ${CON[k]}`).join(' · ')}</p>
<p>내 오행이 상대를 살리면 <strong>${esc(SAJU_PAIR_LINES.give.label)}</strong>, 상대가 나를 살리면 <strong>${esc(SAJU_PAIR_LINES.receive.label)}</strong>입니다. 같은 관계라도 <strong>누가 주는 쪽인지가 다릅니다</strong>. 점수만 보면 이 차이가 사라집니다.</p>

<h2>띠가 별 개수를 조정합니다</h2>
<p>일간으로 방향을 정한 뒤, 두 사람의 <strong>연지(띠)</strong> 관계로 별을 더하거나 뺍니다.</p>
<div class="tw"><table>
  <thead><tr><th>띠 관계</th><th>조정</th></tr></thead>
  <tbody>${Object.keys(SAJU_ZHI_BONUS).map((k) => {
    const b = SAJU_ZHI_BONUS[k];
    const d = ANIMAL_PAIR_LINES[k];
    return `<tr><td>${esc(d ? d.label : k)}</td><td>${b > 0 ? `★ +${b}` : (b < 0 ? `★ ${b}` : '그대로')}</td></tr>`;
  }).join('')}</tbody>
</table></div>
<p><a href="/match/animal/">삼합·육합·충·원진이 무엇인지 ›</a></p>

<h2>태어난 시간은 몰라도 됩니다</h2>
<p>이 계산에 쓰는 것은 <strong>일간</strong>(태어난 날의 천간)과 <strong>연지</strong>(태어난 해의 지지)입니다. 둘 다 시(時)와 무관하므로 상대의 태어난 시간을 모르더라도 결과가 달라지지 않습니다.</p>
<p class="k">⚠️ 다만 태어난 <strong>해</strong>는 입춘(양력 2월 4일 전후)에 바뀝니다. 1~2월 초에 태어났다면 앞 해로 계산됩니다. <a href="/animal/years/">입춘 기준 자세히 ›</a></p>
${appCta}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '생년월일 궁합은 두 사람의 일간(태어난 날의 천간) 오행 관계로 봅니다. 오행이 서로를 살리는 상생이면 살려주는 사이, 누르는 상극이면 끌고 가는 사이입니다. '
          + '내가 상대를 살리는지 상대가 나를 살리는지에 따라 같은 점수라도 뜻이 달라집니다. 여기에 두 사람의 연지(띠) 관계로 별을 더하거나 뺍니다. '
          + '일간과 연지는 태어난 시간과 무관하므로 상대의 시간은 몰라도 됩니다.',
        faq: [
          { q: '생년월일 궁합은 무엇을 보나요?',
            a: '태어난 날의 천간, 곧 일간의 오행을 둘 비교합니다. 상생이면 한쪽이 다른 쪽을 살리는 사이, 상극이면 한쪽이 다른 쪽을 끌고 가는 사이입니다. '
               + '여기에 두 사람의 띠(연지) 관계로 별 개수를 조정합니다.' },
          { q: '상대의 태어난 시간을 몰라도 되나요?',
            a: '됩니다. 이 계산에 쓰는 일간과 연지는 모두 시(時)와 무관합니다. 생년월일만 있으면 결과가 나옵니다.' },
          { q: '점수가 같은데 뜻이 다르다는 게 무슨 말인가요?',
            a: `예를 들어 ${SAJU_PAIR_LINES.give.label}와 ${SAJU_PAIR_LINES.receive.label}는 둘 다 별 다섯입니다. `
               + '하지만 앞은 내가 주는 쪽, 뒤는 내가 받는 쪽이라 조심할 점이 정반대입니다. 점수만 보면 이 차이가 사라집니다.' },
        ],
        title: '생년월일 궁합 — 사주 일간 오행으로 보는 다섯 가지 관계 | 맘운자로',
        desc: '생년월일로 보는 사주 궁합. 상생·상극으로 갈리는 다섯 방향과 주의할 점. 태어난 시간은 몰라도 됩니다. 무료.',
        keywords: '생년월일 궁합, 사주 궁합, 무료 사주 궁합, 일간 궁합, 오행 궁합, 상생 상극, 궁합 보는 법, 사주 상성',
        h1: '🔮 생년월일 궁합',
        sub: '일간 오행 · 다섯 가지 방향',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › <a href="/match/">궁합</a> › 생년월일',
        body,
      }),
    });
  }

  // ---------- 3. 띠 궁합 ----------
  {
    const url = '/match/animal/';
    const nm = (zhi) => (CHINESE_ZODIAC.find((c) => c.zhi === zhi) || {}).name || zhi;
    const body = `
<div class="card">
  <p class="k">태어난 해의 지지로 봅니다</p>
  <p style="margin:0;font-size:17px;font-weight:700;">삼합 · 육합 · 충 · 원진</p>
</div>

<h2>네 가지 관계</h2>
<div class="tw"><table>
  <thead><tr><th>관계</th><th>설명</th></tr></thead>
  <tbody>${['samhap', 'yukhap', 'same', 'chung', 'wonjin', 'plain'].map((k) => {
    const d = ANIMAL_PAIR_LINES[k];
    return `<tr><td><strong>${esc(d.label)}</strong><br><span class="k">${'★'.repeat(d.stars)}${'☆'.repeat(5 - d.stars)}</span></td><td>${esc(d.line)}</td></tr>`;
  }).join('')}</tbody>
</table></div>

<h2>삼합 — 넷씩 묶은 세 무리</h2>
<p>열두 지지를 네 칸 간격으로 묶습니다. 같은 무리끼리는 예로부터 최고 궁합으로 봅니다.</p>
<ul>${SAMHAP.map((g) => `<li>${g.map((z) => `<a href="/animal/${(CHINESE_ZODIAC.find((c) => c.zhi === z) || {}).key}/">${esc(nm(z))}</a>`).join(' · ')}</li>`).join('')}</ul>

<h2>육합 — 둘씩 짝지은 여섯 쌍</h2>
<p>서로 부족한 자리를 채우는 짝입니다.</p>
<ul>${YUKHAP.map((pr) => `<li>${esc(nm(pr[0]))} · ${esc(nm(pr[1]))}</li>`).join('')}</ul>

<h2>충 — 정반대 여섯 쌍</h2>
<p>여섯 칸 차이로 정면에서 부딪힙니다. 끌림이 강한 만큼 다툼도 크게 붙습니다.</p>
<ul>${CHUNG.map((pr) => `<li>${esc(nm(pr[0]))} · ${esc(nm(pr[1]))}</li>`).join('')}</ul>

<h2>원진 — 까닭 없이 껄끄러운 여섯 쌍</h2>
<p>큰 이유가 없는데 어딘가 불편하다고 보는 짝입니다. 기대를 낮추면 오히려 편해집니다.</p>
<ul>${WONJIN.map((pr) => `<li>${esc(nm(pr[0]))} · ${esc(nm(pr[1]))}</li>`).join('')}</ul>

<h2>⚠️ 띠 궁합만으로 단정하지 마세요</h2>
<p>띠는 태어난 <strong>해</strong> 하나만 봅니다. 같은 해에 태어난 사람이 수십만 명인데 그들의 궁합이 전부 같을 수는 없습니다. 충이나 원진이 나왔다고 만나면 안 된다는 뜻도 아닙니다 — 부딪히는 지점을 미리 알면 대부분 넘어갑니다.</p>
<p>더 좁게 보려면 태어난 날까지 보는 <a href="/match/saju/">생년월일 궁합</a>을 보세요.</p>

<h2>12띠 전체</h2>
<div class="grid">${CHINESE_ZODIAC.map((x) => `<a href="/animal/${x.key}/">${esc(x.emoji)} ${esc(x.name)}</a>`).join('')}</div>
${appCta}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '띠 궁합은 태어난 해의 지지로 봅니다. 삼합은 네 칸 간격으로 묶은 세 무리로 예로부터 최고 궁합으로 보고, 육합은 서로 부족한 자리를 채우는 여섯 쌍입니다. '
          + '충은 여섯 칸 차이로 정면 충돌하는 쌍, 원진은 까닭 없이 껄끄럽다고 보는 쌍입니다. '
          + '다만 띠는 태어난 해 하나만 보므로 이것만으로 단정하기 어렵고, 충이나 원진이라고 만나면 안 된다는 뜻도 아닙니다.',
        faq: [
          { q: '삼합과 육합은 뭐가 다른가요?',
            a: '삼합은 열두 지지를 네 칸 간격으로 묶은 세 무리로, 셋이 한 조입니다. 육합은 둘씩 짝지은 여섯 쌍입니다. '
               + '둘 다 좋은 궁합으로 보지만 삼합은 같이 일을 벌이는 쪽, 육합은 서로 부족한 자리를 채우는 쪽에 가깝습니다.' },
          { q: '충이면 헤어져야 하나요?',
            a: '아닙니다. 충은 정면으로 부딪히는 자리라는 뜻입니다. 끌림이 강한 만큼 다툼도 크게 붙을 뿐이고, 부딪히는 지점을 미리 알고 있으면 대부분 넘어갑니다.' },
          { q: '원진은 무슨 뜻인가요?',
            a: '큰 이유가 없는데 어딘가 껄끄럽다고 보는 여섯 쌍입니다. 기대를 낮추면 오히려 편해지는 사이로 봅니다.' },
        ],
        title: '띠 궁합 — 삼합·육합·충·원진 전부 (12띠 표) | 맘운자로',
        desc: '띠 궁합의 네 가지 관계를 전통 기준으로 정리했습니다. 삼합 세 무리, 육합·충·원진 각 여섯 쌍. 무료.',
        keywords: '띠 궁합, 삼합, 육합, 충, 원진, 띠별 궁합, 십이지 궁합, 무료 궁합, 띠 상성',
        h1: '🐾 띠 궁합',
        sub: '삼합 · 육합 · 충 · 원진',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › <a href="/match/">궁합</a> › 띠',
        body,
      }),
    });
  }

  // ---------- 4. 별자리 궁합 ----------
  {
    const url = '/match/zodiac/';
    const byEl = {};
    ZODIAC_SIGNS.forEach((s2) => { (byEl[s2.element] = byEl[s2.element] || []).push(s2); });
    const body = `
<div class="card">
  <p class="k">태어난 달과 날의 원소로 봅니다</p>
  <p style="margin:0;font-size:17px;font-weight:700;">불 · 흙 · 바람 · 물</p>
</div>

<h2>원소가 같은 별자리끼리</h2>
<div class="tw"><table>
  <thead><tr><th>원소</th><th>별자리</th></tr></thead>
  <tbody>${Object.keys(byEl).map((el) => `<tr><td><strong>${esc(el)}</strong></td><td>${byEl[el].map((x) => `<a href="/zodiac/${x.key}/">${esc(x.emoji)} ${esc(x.name)}</a>`).join(' · ')}</td></tr>`).join('')}</tbody>
</table></div>
<p class="k">12×12 = 144쌍을 다 외울 수는 없습니다. 서양 점성술이 실제로 쓰는 기준이 원소 관계입니다.</p>

<h2>원소 조합 열 가지</h2>
<div class="tw"><table>
  <thead><tr><th>조합</th><th>궁합</th><th>설명</th></tr></thead>
  <tbody>${Object.keys(ZODIAC_PAIR_LINES).map((k) => {
    const d = ZODIAC_PAIR_LINES[k];
    return `<tr><td><strong>${esc(k.replace('-', ' · '))}</strong></td><td>${'★'.repeat(d.stars)}${'☆'.repeat(5 - d.stars)}</td><td>${esc(d.line)}</td></tr>`;
  }).join('')}</tbody>
</table></div>

<h2>정리하면</h2>
<ul>
  <li><strong>같은 원소</strong> — 말이 통합니다. 대신 약한 지점도 같습니다.</li>
  <li><strong>불 · 바람</strong>, <strong>흙 · 물</strong> — 서로를 살리는 조합입니다.</li>
  <li><strong>불 · 물</strong>, <strong>흙 · 바람</strong> — 부딪히는 조합입니다. 서로의 언어를 배우면 깊어집니다.</li>
</ul>

<h2>⚠️ 별자리와 사주는 다른 체계입니다</h2>
<p>별자리는 서양 점성술, 띠와 사주는 동양 명리입니다. 두 결과가 엇갈려도 어느 한쪽이 틀린 것은 아닙니다. 더 좁게 보려면 태어난 날까지 쓰는 <a href="/match/saju/">생년월일 궁합</a>을 보세요.</p>

<h2>12별자리 전체</h2>
<div class="grid">${ZODIAC_SIGNS.map((x) => `<a href="/zodiac/${x.key}/">${esc(x.emoji)} ${esc(x.name)}</a>`).join('')}</div>
${appCta}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '별자리 궁합은 네 원소(불·흙·바람·물)의 관계로 봅니다. 같은 원소끼리는 말이 통하고, 불과 바람 또는 흙과 물은 서로를 살리며, 불과 물 또는 흙과 바람은 부딪힙니다. '
          + '12×12 = 144쌍을 모두 따로 보지 않고 원소로 묶는 것이 서양 점성술이 실제로 쓰는 방식입니다.',
        faq: [
          { q: '별자리 궁합은 무엇으로 보나요?',
            a: '네 원소의 관계로 봅니다. 불·흙·바람·물에 각각 세 별자리가 들어가고, 원소끼리 어떤 사이인지로 궁합이 갈립니다.' },
          { q: '어떤 원소끼리 잘 맞나요?',
            a: '불과 바람, 흙과 물이 서로를 살리는 조합입니다. 같은 원소끼리는 말이 통하지만 약한 지점도 같아 둘 다 같은 자리에서 막힙니다.' },
          { q: '별자리 궁합과 사주 궁합이 다르게 나오면 어느 쪽이 맞나요?',
            a: '서양 점성술과 동양 명리는 다른 체계라 결과가 엇갈릴 수 있습니다. 어느 한쪽이 틀린 것은 아닙니다. '
               + '더 좁게 보고 싶다면 태어난 날까지 쓰는 생년월일 궁합을 보세요.' },
        ],
        title: '별자리 궁합 — 원소로 보는 열 가지 조합 (불·흙·바람·물) | 맘운자로',
        desc: '별자리 궁합을 네 원소 관계로 정리했습니다. 잘 맞는 조합과 부딪히는 조합, 그 이유까지. 무료.',
        keywords: '별자리 궁합, 별자리 상성, 원소 궁합, 불 흙 바람 물, 12별자리 궁합, 무료 궁합, 점성술 궁합',
        h1: '✨ 별자리 궁합',
        sub: '불 · 흙 · 바람 · 물',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › <a href="/match/">궁합</a> › 별자리',
        body,
      }),
    });
  }

  // ---------- 5. MBTI 궁합 ----------
  {
    const url = '/match/mbti/';
    const keys = Object.keys(MBTI_MATCH);
    const body = `
<div class="card">
  <p class="k">성격 네 축으로 봅니다</p>
  <p style="margin:0;font-size:17px;font-weight:700;">잘 맞는 쪽과 배우는 쪽</p>
</div>

<h2>16유형 전부</h2>
<p><strong>잘 맞는 쪽</strong>은 결이 비슷해 편한 조합, <strong>배우는 쪽</strong>은 부딪히지만 서로에게 없는 것을 가진 조합입니다.</p>
<div class="tw"><table>
  <thead><tr><th>유형</th><th>잘 맞는 쪽</th><th>배우는 쪽</th></tr></thead>
  <tbody>${keys.map((t) => {
    const m = MBTI_MATCH[t];
    const info = MBTI_TYPES[t] || {};
    return `<tr><td><a href="/mbti/${t.toLowerCase()}/"><strong>${esc(t)}</strong></a>${info.emoji ? ` ${esc(info.emoji)}` : ''}</td>`
      + `<td>${m.best.map((o) => `<a href="/mbti/${o.toLowerCase()}/">${esc(o)}</a>`).join(' · ')}</td>`
      + `<td>${m.grow.map((o) => `<a href="/mbti/${o.toLowerCase()}/">${esc(o)}</a>`).join(' · ')}</td></tr>`;
  }).join('')}</tbody>
</table></div>

<h2>"안 맞는다"가 아니라 "배운다"입니다</h2>
<p>MBTI 궁합에서 자주 하는 오해가 "상극이면 피해야 한다"입니다. 네 축이 반대라는 것은 <strong>상대가 내가 못 하는 것을 한다</strong>는 뜻이기도 합니다. 편한 것과 좋은 것은 다릅니다.</p>

<h2>⚠️ MBTI는 사주와 다른 체계입니다</h2>
<p>MBTI는 지금의 성격 성향을, 사주와 띠는 태어난 때를 봅니다. 두 결과가 엇갈려도 어느 한쪽이 틀린 것은 아닙니다. <a href="/match/saju/">생년월일 궁합</a>도 같이 보세요.</p>

<h2>16유형 전체 보기</h2>
<div class="grid">${keys.map((t) => `<a href="/mbti/${t.toLowerCase()}/">${esc(t)}</a>`).join('')}</div>
${appCta}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: 'MBTI 궁합은 성격 네 축으로 봅니다. 잘 맞는 쪽은 결이 비슷해 편한 조합이고, 배우는 쪽은 부딪히지만 서로에게 없는 것을 가진 조합입니다. '
          + '네 축이 반대라는 것은 상대가 내가 못 하는 것을 한다는 뜻이기도 하므로, 상극이라고 피해야 하는 것은 아닙니다. '
          + 'MBTI는 지금의 성격 성향을, 사주와 띠는 태어난 때를 보는 다른 체계입니다.',
        faq: [
          { q: 'MBTI 궁합에서 상극이면 피해야 하나요?',
            a: '아닙니다. 네 축이 반대라는 것은 상대가 내가 못 하는 것을 한다는 뜻이기도 합니다. 편한 것과 좋은 것은 다릅니다.' },
          { q: '"잘 맞는 쪽"과 "배우는 쪽"은 뭐가 다른가요?',
            a: '잘 맞는 쪽은 결이 비슷해 설명 없이 통하는 조합이고, 배우는 쪽은 부딪히지만 서로에게 없는 것을 채워 주는 조합입니다.' },
          { q: 'MBTI 궁합과 사주 궁합이 다르면 어느 쪽을 믿나요?',
            a: '다른 것을 보는 체계라 엇갈릴 수 있습니다. MBTI는 지금의 성향, 사주는 태어난 때입니다. 둘 다 참고로 보는 쪽이 낫습니다.' },
        ],
        title: 'MBTI 궁합 — 16유형 잘 맞는 쪽·배우는 쪽 전체 표 | 맘운자로',
        desc: 'MBTI 16유형의 궁합을 한 표로. 잘 맞는 조합과 부딪히지만 배우는 조합, 그리고 흔한 오해까지. 무료.',
        keywords: 'MBTI 궁합, MBTI 상성, 16유형 궁합, mbti 잘 맞는 유형, mbti 상극, 무료 궁합, 성격 궁합',
        h1: '🧩 MBTI 궁합',
        sub: '16유형 · 잘 맞는 쪽과 배우는 쪽',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › <a href="/match/">궁합</a> › MBTI',
        body,
      }),
    });
  }
}

// 감정 페이지.
//
// 왜 필요한가: 생성 페이지 63장이 전부 MBTI·타로·별자리·띠였다. 즉 검색엔진과
// AI가 보는 맘운자로는 통째로 "운세 사이트"였다. 정작 이 앱의 핵심 경험인
// 감정 → 처방 → 주사는 크롤러에게 한 글자도 보이지 않았다(홈이 전부 JS라서).
// 브랜드 원칙 1("운세 앱으로 보이지 않기")이 바깥에서는 지켜지지 않고 있었던 셈이다.
//
// 그리고 사람들이 AI에게 실제로 던지는 질문은 "INFP 특징"보다
// "기분 안 좋을 때 뭐 하면 좋아?" 쪽이다. 이 페이지들이 그 질문을 받는다.
//
// 긍정 감정에는 "힘들 때" 같은 말을 쓰면 안 되므로 결만 나눠 둔다(내용이 아니라 어조용).
const POSITIVE_EMOTIONS = ['joy', 'ordinary', 'excitement', 'gratitude', 'proud', 'comfort', 'affection', 'relief'];

function emotionPages(S) {
  const keys = Object.keys(S);
  const tile = (k) => `<a href="/emotion/${k}/">${esc(S[k].emoji)} ${esc(S[k].label)}</a>`;

  keys.forEach((k) => {
    const e = S[k];
    const url = `/emotion/${k}/`;
    const warm = POSITIVE_EMOTIONS.indexOf(k) >= 0;
    const others = keys.filter((x) => x !== k);
    // "비슷한 결"은 같은 편(긍정/그 외)에서 앞뒤로 몇 개만 고른다. 임의 분류를 새로 만들지 않는다.
    const kin = others.filter((x) => (POSITIVE_EMOTIONS.indexOf(x) >= 0) === warm).slice(0, 6);
    // 감정마다 손으로 쓴 고유 내용. 빠진 감정이 있으면 생성을 멈춘다 —
    // 조용히 건너뛰면 그 페이지만 옛날처럼 얇아져서 또 색인이 안 된다.
    const c = EMOTION_COPY[k];
    if (!c) throw new Error(`emotion-copy.mjs에 '${k}'가 없습니다. 감정을 추가했다면 그 파일에도 추가하세요.`);

    const answer = `${e.label}${josa(e.label, '은', '는')} 맘운자로에서 ${e.mg}짜리 '마음 주사'로 다루는 감정입니다. `
      + `앱에서 ${e.label}${josa(e.label, '을', '를')} 고르면 그 마음에 맞는 한 줄이 나오고, 휴대폰을 살짝 찌르면 주사가 놓입니다. `
      + `아래 10가지가 ${e.label}${josa(e.label, '을', '를')} 골랐을 때 실제로 나오는 말입니다.`;

    const faq = [
      { q: `${e.label}일 때 뭘 하면 좋을까요?`,
        a: `맘운자로는 이럴 때 "${noDot(e.messages[0])}", "${noDot(e.messages[3] || e.messages[1])}" 같은 말을 건넵니다. `
           + `그다음 오늘 실제로 해볼 수 있는 한 가지를 '마음 처방'으로 이어줍니다. 보고 끝나지 않는다는 게 이 앱의 방식입니다.` },
      { q: `${e.mg}은 무슨 뜻인가요?`,
        a: `감정의 무게를 주사 용량에 빗댄 표시입니다. 맘운자로는 ${keys.length}가지 감정에 각각 다른 용량을 매겨두었고, `
           + `${e.label}${josa(e.label, '은', '는')} ${e.mg}입니다. 실제 의약품이 아니고 의학적 의미도 없습니다.` },
      // 이 질문만 감정마다 다르다. 검색해서 들어오는 사람이 실제로 많이 묻는 형태이고,
      // 23장이 서로 다른 페이지가 되게 하는 데도 이게 제일 크게 기여한다.
      { q: `${e.label}${josa(e.label, '과', '와')} ${c.vs.other}${josa(c.vs.other, '은', '는')} 어떻게 다른가요?`,
        a: `${noDot(c.vs.text)}.` },
      { q: `${e.label}일 때 오늘 뭘 해보면 될까요?`,
        a: `${c.try.map(noDot).join(', ')} — 맘운자로는 이 중 하나를 '오늘의 처방'으로 건네고, 휴대폰을 찌르면 그 처방이 놓입니다.` },
      { q: `맘운자로는 무료인가요? 설치가 필요한가요?`,
        a: `전부 무료이고 설치도 회원가입도 없습니다. 브라우저에서 주소를 열면 바로 쓸 수 있고, 30초면 됩니다. `
           + `재미로 보는 콘텐츠이며 의학적·심리학적 진단이 아닙니다.` },
    ];

    const body = `
<div class="card">
  <p class="k">${esc(e.emoji)} ${esc(e.label)} · ${esc(e.mg)}</p>
  <p style="margin:0;font-size:17px;font-weight:700;">${esc(e.caption)}</p>
</div>

<h2>${esc(e.label)}${josa(e.label, '은', '는')} 언제 오나요</h2>
<p>${esc(c.when)}</p>
<p>맘운자로는 감정을 고쳐야 할 것으로 보지 않습니다. ${warm
    ? `${esc(e.label)}${josa(e.label, '은', '는')} 오래 붙잡아둘 만한 마음이고, 이 앱은 그 순간을 기록해 두었다가 나중에 다시 꺼내 볼 수 있게 합니다.`
    : `${esc(e.label)}${josa(e.label, '도', '도')} 그냥 오늘 여기 있는 마음입니다. 없애는 게 아니라 이름을 붙이고 잠시 내려놓는 쪽으로 다룹니다.`} 앱에서는 <strong>${esc(e.mg)}</strong>이 매겨져 있는데, 감정의 무게를 주사 용량에 빗댄 표시일 뿐이고 의학적 의미는 없습니다.</p>

<h2>${esc(e.label)}${josa(e.label, '과', '와')} ${esc(c.vs.other)}, 어떻게 다른가요</h2>
<p>${esc(c.vs.text)}</p>

<h2>${esc(e.label)}일 때 오늘 해볼 수 있는 것</h2>
<ul>${c.try.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
${c.note ? `<p class="note">${esc(c.note)}</p>` : ''}

<h2>${esc(e.label)}일 때 맘운자로가 건네는 10가지</h2>
<p>감정을 고르면 아래 중 하나가 나옵니다. 매번 같은 문장이 나오지 않도록 열흘에 걸쳐 열 개가 한 번씩 돌아갑니다.</p>
<div class="tells"><ul style="margin:0">${e.messages.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>

<h2>그다음에 무엇을 하나요</h2>
<p>맘운자로의 흐름은 <strong>운 → 마음 → 처방 → 주사</strong> 네 단계입니다.
오늘의 기운과 지금 고른 마음(여기서는 ${esc(e.label)})을 합쳐 <strong>오늘 실제로 해볼 수 있는 한 가지</strong>를 주고,
휴대폰을 살짝 찌르면 그 처방이 놓입니다. 친구에게 보낼 수도 있습니다.
보고 끝나는 화면을 만들지 않는다는 게 이 앱의 원칙입니다.</p>

<h2>비슷한 결의 감정</h2>
<div class="grid">${kin.map(tile).join('')}</div>
<p class="sub">감정 ${keys.length}가지를 한 번에 보려면 <a href="/guide/">전체 목록</a>으로.</p>

<p class="note">재미로 보는 콘텐츠입니다. 의학적·심리학적 진단이 아닙니다. 마음이 오래 힘드시면 전문가의 도움을 받으시길 권합니다.</p>`;

    pages.push({
      url,
      html: shell({
        url,
        answer,
        faq,
        // 제목·설명은 검색하는 말투(c.q)로 시작한다.
        //   전: "불안 — 이럴 때 듣고 싶은 말 10가지"
        //   후: "불안할 때 듣고 싶은 말 10가지"
        // "불안" 같은 짧은 말은 병원·상담·기사에 밀려 신규 사이트가 못 뚫는다.
        // 설명도 제품 설명("고르면 맘운자로가 건네는")이 아니라 받는 것부터 말한다 —
        // 검색한 사람은 무엇을 고르는지에 관심이 없다.
        title: `${c.q} 듣고 싶은 말 10가지 | 맘운자로`,
        desc: `${c.q} 듣고 싶은 말 10가지. ${e.label}${josa(e.label, '과', '와')} ${c.vs.other}${josa(c.vs.other, '이', '가')} 어떻게 다른지, 오늘 해볼 수 있는 세 가지까지. 설치도 가입도 없이 30초, 무료입니다.`,
        keywords: `${c.q}, ${e.label}, ${e.label} ${c.vs.other} 차이, 기분 안 좋을 때, 감정 기록, 마음 처방, 위로되는 말, 맘운자로`,
        h1: `${e.emoji} ${e.label}`,
        sub: e.caption,
        breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 감정 › ${esc(e.label)}`,
        body,
      }),
    });
  });
}

// 전체 목록 페이지 — 크롤러가 66장을 한 번에 발견하는 입구
// ---------- 간지 60장 (/ganji/) ----------
//
// 2026-12-02 효성님 "년초에 운세랑 사주에 사람들이 몰릴 텐데 준비해야 하지 않을까?"
//
// 근거는 실측이다. 간지로 연도를 찾는 검색이 꾸준히 눌리는데 받을 페이지가 없었다.
//   2026-11-15  `계미생 년도`   노출 13   CTR 30.8%
//   2026-12-01  `경신생 년도`   노출  5   CTR 20%
//   2026-12-01  `경인년 연도`   노출  9   CTR 11.1%
//   2026-12-01  `갑신년 년도`   노출 14   CTR 7.1%
// 같은 주에 `2004년생 띠`는 노출 1,708 에 CTR 0.1% 다. **긴 꼬리가 60배 잘 눌린다.**
// 연초에는 2027년이 정미년이라 `정미년`이 그 긴 꼬리의 머리가 된다.
//
// ⚠️ **큰 볼륨 쿼리(`2027년 운세`·`신년운세`)는 쫓지 않는다.** 순위가 낮아 0.1% 다.
//    노리는 것은 `정미년`·`붉은 양의 해`처럼 이미 눌리고 있는 모양이다.
//
// ⚠️⚠️ **유사도를 설계 단계에서 갈라 놨다.** 연도 97장에서 60년 쌍이 97.2% 같았던
//    적이 있다(2026-11-16). 간지 60장은 그보다 더 쉽게 닮는다 — 천간 10 × 지지 12 를
//    글로 풀면 60장이 같은 문장이 된다. 그래서:
//    · **본문의 중심을 연도와 나이로 둔다.** 60장이 전부 다른 값을 갖는 유일한 축이다
//    · **지지의 시간·방위를 쓰지 않는다.** 띠 페이지(/animal/goat/)가 이미 답하고,
//      여기 넣으면 같은 띠를 쓰는 간지 5장이 서로 똑같아진다. 링크만 건다
//    · 글자 풀이는 짧게 두고 **같은 글자를 쓰는 다른 간지 목록**으로 갈라 준다
//
// ⚠️ 전통 값과 계산으로 나오는 값만 쓴다. 천간의 오행·색, 지지의 띠, 60년 주기는
//    전부 정해진 값이다. 그 해에 무슨 일이 있었는지 같은 것은 한 줄도 쓰지 않는다
//    (로또 13장·『행복의 기원』 7장에 걸어 둔 선과 같다).
function ganjiPages({ ganjiOf, CHINESE_ZODIAC, ZHI_KO, GAN, animalNoun }) {
  const FROM = 1900, TO = 2060;           // 간지마다 2~3개가 들어온다
  const LINK_FROM = 1936, LINK_TO = 2032; // 연도 페이지가 있는 범위만 링크한다
  const REF = Number(today().slice(0, 4));

  const GAN_ROMAN = { 갑: 'gap', 을: 'eul', 병: 'byeong', 정: 'jeong', 무: 'mu', 기: 'gi', 경: 'gyeong', 신: 'sin', 임: 'im', 계: 'gye' };
  const ZHI_ROMAN = { 자: 'ja', 축: 'chuk', 인: 'in', 묘: 'myo', 진: 'jin', 사: 'sa', 오: 'o', 미: 'mi', 신: 'sin', 유: 'yu', 술: 'sul', 해: 'hae' };
  // 천간의 음양 — 순번이 홀수면 양, 짝수면 음. 전통이 정한 값이다(saju-data.js 와 같다).
  const yinYang = (i) => (i % 2 === 0 ? '양' : '음');

  // 1900~2060 안에서 그 간지인 해를 전부 찾는다. 60년마다 한 번이라 2~3개다.
  function yearsOfGanji(han) {
    const out = [];
    for (let y = FROM; y <= TO; y++) if (ganjiOf(y).han === han) out.push(y);
    return out;
  }

  for (let i = 0; i < 60; i++) {
    const y0 = 1984 + i;              // 1984 = 갑자년. 거기서 60개를 한 바퀴 돈다
    const gj = ganjiOf(y0);
    const ganIdx = GAN.findIndex((g) => g.h === gj.gan.h);
    const slug = `${GAN_ROMAN[gj.gan.ko]}${ZHI_ROMAN[ZHI_KO[gj.z.zhi]]}`;
    const url = `/ganji/${slug}/`;
    const name = `${gj.ko}년`;                 // 계미년
    const saeng = `${gj.ko}생`;                // 계미생
    const years = yearsOfGanji(gj.han);
    const animal = animalNoun(gj.z);           // 양
    const prev = years[0] - 60, next = years[years.length - 1] + 60;
    // 육십갑자에서 몇 번째인지, 그리고 앞뒤 간지. 60장이 전부 다른 값이라
    // 유사도를 가르는 데도 쓰인다.
    const order = i + 1;
    const before = ganjiOf(1984 + ((i + 59) % 60));
    const after = ganjiOf(1984 + ((i + 1) % 60));
    const slugOf = (g) => `/ganji/${GAN_ROMAN[g.gan.ko]}${ZHI_ROMAN[ZHI_KO[g.z.zhi]]}/`;

    // ---------- 연도 표 ----------
    // 여기가 이 페이지의 심장이다. `계미생 년도` 같은 검색이 바로 이 표를 찾는다.
    const rows = years.map((y) => {
      const age = REF - y;
      const linked = y >= LINK_FROM && y <= LINK_TO;
      const cell = linked ? `<a href="/animal/year/${y}/">${y}년생</a>` : `${y}년생`;
      const ageText = y > REF ? '아직 오지 않은 해' : `만 ${age}세`;
      return `<tr><td>${cell}</td><td>${ageText}</td><td>${esc(gj.z.name)}</td></tr>`;
    }).join('');

    const yearList = years.map((y) => `${y}년`).join(' · ');

    // ---------- 연도별 나이 이정표 ----------
    // ⚠️ 유사도를 가르는 **주된 장치**다. 처음 만들었을 때 60장이 중앙 81.1% ·
    //    최대 91.3% 로 나왔다(행운번호 13장과 같은 수준). 글자 풀이가 천간 10가지 ·
    //    지지 12가지뿐이라 문장이 돌려 쓰이는 게 원인이었다.
    //    연도 97장에서 97.2% → 88.0% 를 만든 것과 같은 방법을 쓴다 — **나이는
    //    연도마다 전부 어긋나는 값**이라, 연도별로 이정표를 깔면 본문의 대부분이
    //    그 간지에만 있는 숫자가 된다.
    // ⚠️ 칠순·팔순 같은 전통 명칭은 안 쓴다. 세는 나이로 쇠기도 해서 헷갈린다.
    //    환갑만 예외인데, 그건 간지가 돌아오는 해라는 뜻이 60갑자의 정의 그 자체다.
    const milestones = years.map((y) => {
      // ⚠️ 살아 계실 수 없는 해에는 이정표를 깔지 않는다. 1907년생에게 "만 100세는
      //    2007년"을 늘어놓으면 읽는 사람에게 아무 뜻이 없고, 글이 기계가 찍은
      //    것처럼 보인다. 연도 표에는 그대로 남긴다 — 그 해가 그 간지인 건 사실이다.
      if (y < REF - 110) {
        return `
<h3>${y}년생 ${esc(saeng)}</h3>
<p>${y}년도 ${esc(name)}입니다. ${REF}년 기준 만 ${REF - y}세가 됩니다.</p>`;
      }
      const marks = [];
      for (let a = 10; a <= 100; a += 10) {
        if (y + a < FROM || y + a > 2120) continue;
        const note = a === 60 ? ` — 환갑. 이 해가 다시 <strong>${esc(name)}</strong>입니다` : '';
        const when = y + a > REF ? '' : ' (지났습니다)';
        marks.push(`<tr><td>만 ${a}세</td><td><strong>${y + a}년</strong>${when}</td><td>${note}</td></tr>`);
      }
      const now = y <= REF
        ? `<p>${REF}년 기준 <strong>만 ${REF - y}세</strong>입니다.</p>`
        : `<p>${y}년은 아직 오지 않았습니다. ${y - REF}년 뒤입니다.</p>`;
      return `
<h3>${y}년생 ${esc(saeng)}</h3>
${now}
<table>
  <thead><tr><th>만 나이</th><th>해당 연도</th><th></th></tr></thead>
  <tbody>${marks.join('')}</tbody>
</table>`;
    }).join('');

    // ---------- 같은 글자를 쓰는 다른 간지 ----------
    // 60장을 가르는 둘째 축. 천간이 같은 6개, 지지가 같은 5개가 매번 다른 조합이다.
    const sameGan = [];
    const sameZhi = [];
    for (let k = 0; k < 60; k++) {
      const o = ganjiOf(1984 + k);
      if (o.han === gj.han) continue;
      const osl = `/ganji/${GAN_ROMAN[o.gan.ko]}${ZHI_ROMAN[ZHI_KO[o.z.zhi]]}/`;
      if (o.gan.h === gj.gan.h) sameGan.push(`<a href="${osl}">${o.ko}년</a>`);
      if (o.z.zhi === gj.z.zhi) sameZhi.push(`<a href="${osl}">${o.ko}년</a>`);
    }

    const body = `
<h2>${esc(name)}은 몇 년생인가요?</h2>
<p><strong>${esc(yearList)}</strong>입니다. 간지는 <strong>60년마다</strong> 한 바퀴를 돌기 때문에 ${esc(name)}도 60년에 한 번씩 돌아옵니다. 바로 앞은 ${prev}년이었고, 다음은 <strong>${next}년</strong>입니다.</p>
<table>
  <thead><tr><th>출생연도</th><th>${REF}년 나이</th><th>띠</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<p class="k">${years[years.length - 1]}년 1월에 태어났다면 ${esc(name)}이 아니라 앞 해의 <a href="${slugOf(ganjiOf(years[years.length - 1] - 1))}">${esc(ganjiOf(years[years.length - 1] - 1).ko)}년</a>입니다. 간지는 입춘(2월 4일 전후)에 바뀝니다.</p>

<h2>${esc(saeng)}의 나이</h2>
<p>환갑(만 60세)은 <strong>태어난 해의 간지가 그대로 돌아오는 해</strong>라는 뜻입니다. 60갑자의 정의가 그렇습니다.</p>
${milestones}

<h2>${esc(gj.ko)}라는 두 글자</h2>
<p>${esc(name)}은 천간 <strong>${esc(gj.gan.ko)}(${esc(gj.gan.h)})</strong>와 지지 <strong>${esc(ZHI_KO[gj.z.zhi])}(${esc(gj.z.zhi)})</strong>가 만난 해입니다.</p>
<table>
  <tbody>
    <tr><td>간지</td><td><strong>${esc(name)}</strong> (${esc(gj.han)})</td></tr>
    <tr><td>천간</td><td>${esc(gj.gan.ko)}(${esc(gj.gan.h)}) · 오행 ${esc(gj.gan.el)} · ${yinYang(ganIdx)}</td></tr>
    <tr><td>지지</td><td>${esc(ZHI_KO[gj.z.zhi])}(${esc(gj.z.zhi)}) · <a href="/animal/${gj.z.key}/">${esc(gj.z.name)}</a></td></tr>
    <tr><td>그 해 이름</td><td><strong>${esc(gj.colorAnimal)}의 해</strong></td></tr>
  </tbody>
</table>
<p class="k">띠의 성격·궁합·시간·방위는 <a href="/animal/${gj.z.key}/">${esc(gj.z.name)} 페이지</a>에 있습니다.</p>

<h2>육십갑자에서 ${order}번째</h2>
<p>갑자년부터 세어 <strong>${order}번째</strong>입니다. 앞은 <a href="${slugOf(before)}">${esc(before.ko)}년</a>(${esc(before.colorAnimal)}), 뒤는 <a href="${slugOf(after)}">${esc(after.ko)}년</a>(${esc(after.colorAnimal)})입니다.</p>
<p><strong>천간이 같은 해</strong>(${esc(gj.gan.ko)}) — ${sameGan.join(' · ')}</p>
<p><strong>띠가 같은 해</strong>(${esc(gj.z.name)}) — ${sameZhi.join(' · ')}</p>

<h2>맘운자로에서 해보기</h2>
<p>${esc(name)}은 태어난 해 하나만 말해 줍니다. 생년월일을 넣으면 해·달·날·시간의 <strong>여덟 글자</strong>를 바로 볼 수 있고, 오늘 기분을 고르면 그 마음에 맞는 처방이 나옵니다. 마지막에 휴대폰을 살짝 찌르듯 움직여 <strong>마음에 주사를 놓습니다</strong>. 설치도 가입도 없이 30초입니다.</p>`;

    const answer = `${name}은 ${yearList}입니다. 간지는 60년마다 돌아오므로 그 전은 ${prev}년, 다음은 ${next}년입니다. `
      + `천간 ${gj.gan.ko}(${gj.gan.h})의 오행이 ${gj.gan.el}${josa(gj.gan.el, '이라', '라')} ${gj.colorAnimal}의 해라고 부르고, 지지 ${ZHI_KO[gj.z.zhi]}(${gj.z.zhi})가 ${gj.z.name}입니다. `
      + `${REF}년 기준으로 ${years.filter((y) => y <= REF).map((y) => `${y}년생은 만 ${REF - y}세`).join(', ')}입니다.`;

    pages.push({
      url,
      html: shell({
        url,
        answer,
        title: `${name}은 몇 년생? ${years.join('·')}년생 · ${gj.colorAnimal}의 해 | 맘운자로`,
        desc: `${name}(${gj.han})은 ${yearList}입니다. ${gj.colorAnimal}의 해이고 띠는 ${gj.z.name}입니다. ${REF}년 기준 나이와 다음 ${name}까지 정리했습니다.`,
        // 실측으로 눌린 모양을 그대로 쓴다 — `계미생 년도` 30.8%, `경신생 년도` 20%,
        // `경인년 연도` 11.1%. "년도"와 "연도" 둘 다 쓰인다.
        keywords: `${name}, ${saeng}, ${name} 년도, ${saeng} 년도, ${name} 연도, ${name} 나이, ${gj.colorAnimal}의 해, ${years.map((y) => `${y}년생`).join(', ')}, ${gj.z.name}, 육십갑자, 간지`,
        h1: `${esc(gj.z.emoji)} ${name}`,
        sub: `${yearList} · ${gj.colorAnimal}의 해 · ${gj.z.name}`,
        breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › <a href="/ganji/">육십갑자</a> › ${esc(name)}`,
        body,
        faq: [
          { q: `${name}은 몇 년생인가요?`,
            a: `${yearList}입니다. 그 전은 ${prev}년, 다음은 ${next}년입니다.` },
          { q: `${saeng}은 ${REF}년에 몇 살인가요?`,
            a: `${years.filter((y) => y <= REF).map((y) => `${y}년생은 만 ${REF - y}세`).join(', ')}입니다.` },
        ],
      }),
    });
  }
}

// ---------- 간지 허브 (/ganji/) ----------
function ganjiHub({ ganjiOf, ZHI_KO, GAN, CHINESE_ZODIAC }) {
  const FROM = 1900, TO = 2060;
  const REF = Number(today().slice(0, 4));
  const GAN_ROMAN = { 갑: 'gap', 을: 'eul', 병: 'byeong', 정: 'jeong', 무: 'mu', 기: 'gi', 경: 'gyeong', 신: 'sin', 임: 'im', 계: 'gye' };
  const ZHI_ROMAN = { 자: 'ja', 축: 'chuk', 인: 'in', 묘: 'myo', 진: 'jin', 사: 'sa', 오: 'o', 미: 'mi', 신: 'sin', 유: 'yu', 술: 'sul', 해: 'hae' };
  const url = '/ganji/';

  const rows = [];
  for (let i = 0; i < 60; i++) {
    const gj = ganjiOf(1984 + i);
    const slug = `${GAN_ROMAN[gj.gan.ko]}${ZHI_ROMAN[ZHI_KO[gj.z.zhi]]}`;
    const years = [];
    for (let y = FROM; y <= TO; y++) if (ganjiOf(y).han === gj.han) years.push(y);
    rows.push(`<tr><td>${i + 1}</td><td><a href="/ganji/${slug}/"><strong>${gj.ko}년</strong></a> (${gj.han})</td><td>${years.join(' · ')}</td><td>${esc(gj.colorAnimal)}</td></tr>`);
  }

  // 올해와 내년을 맨 위에 둔다. 연초에 `정미년` 검색이 몰리는 자리다.
  const thisY = ganjiOf(REF), nextY = ganjiOf(REF + 1);
  const sl = (g) => `/ganji/${GAN_ROMAN[g.gan.ko]}${ZHI_ROMAN[ZHI_KO[g.z.zhi]]}/`;

  const body = `
<h2>올해와 내년</h2>
<ul>
  <li><strong>${REF}년</strong> — <a href="${sl(thisY)}">${thisY.ko}년</a> (${thisY.han}) · ${esc(thisY.colorAnimal)}의 해 · ${esc(thisY.z.name)}</li>
  <li><strong>${REF + 1}년</strong> — <a href="${sl(nextY)}">${nextY.ko}년</a> (${nextY.han}) · ${esc(nextY.colorAnimal)}의 해 · ${esc(nextY.z.name)}</li>
</ul>

<h2>육십갑자 전체</h2>
<p>천간 10글자(갑을병정무기경신임계)와 지지 12글자(자축인묘진사오미신유술해)를 차례로 짝지으면 60가지가 나옵니다. 그래서 <strong>60년마다</strong> 같은 간지가 돌아오고, 그 해가 환갑입니다.</p>
<table>
  <thead><tr><th>#</th><th>간지</th><th>해당 연도</th><th>그 해 이름</th></tr></thead>
  <tbody>${rows.join('')}</tbody>
</table>
<p class="k">연도는 ${FROM}~${TO}년 범위입니다. 간지가 바뀌는 기준은 1월 1일이 아니라 입춘(양력 2월 4일 전후)입니다.</p>

<h2>맘운자로에서 해보기</h2>
<p>간지는 태어난 해 하나만 말해 줍니다. 사주의 여덟 글자는 해·달·날·시간을 모두 보는데, 생년월일을 넣으면 그 여덟 글자를 바로 볼 수 있습니다.</p>
<p>그리고 오늘 기분을 하나 고르면 그 마음에 맞는 처방이 나오고, 마지막에 휴대폰을 살짝 찌르듯 움직여 <strong>마음에 주사를 놓습니다</strong>. 설치도 가입도 없이 30초입니다.</p>`;

  pages.push({
    url,
    html: shell({
      url,
      answer: `육십갑자는 천간 10글자와 지지 12글자를 짝지어 만든 60가지 조합입니다. 60년마다 같은 간지가 돌아오고 그 해가 환갑입니다. ${REF}년은 ${thisY.ko}년(${thisY.han}), ${REF + 1}년은 ${nextY.ko}년(${nextY.han})입니다.`,
      title: `육십갑자 60가지 — 간지로 출생연도 찾기 | 맘운자로`,
      desc: `갑자년부터 계해년까지 육십갑자 60가지와 각각 몇 년생인지. ${REF}년은 ${thisY.ko}년, ${REF + 1}년은 ${nextY.ko}년입니다.`,
      keywords: `육십갑자, 간지, 간지 연도, 간지표, 60갑자, ${thisY.ko}년, ${nextY.ko}년, 올해 간지, 내년 간지, 환갑`,
      h1: '육십갑자 60가지',
      sub: '간지로 출생연도 찾기',
      breadcrumb: `<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 육십갑자`,
      body,
      faq: [
        { q: '육십갑자가 왜 60개인가요?',
          a: '천간 10글자와 지지 12글자를 차례로 짝짓는데, 10과 12의 최소공배수가 60이기 때문입니다. 그래서 60년마다 같은 간지가 돌아옵니다.' },
        { q: `${REF + 1}년은 무슨 해인가요?`,
          a: `${nextY.ko}년(${nextY.han})입니다. 천간 ${nextY.gan.ko}의 오행이 ${nextY.gan.el}${josa(nextY.gan.el, '이라', '라')} ${nextY.colorAnimal}의 해라고 부르고, 띠는 ${nextY.z.name}입니다.` },
        { q: '환갑이 왜 60세인가요?',
          a: '태어난 해의 간지가 그대로 돌아오는 해라서 그렇습니다. 60갑자가 한 바퀴를 도는 데 60년이 걸립니다.' },
      ],
    }),
  });
}

// ---------- 분류별 허브 (/tarot/, /mbti/) ----------
// 2026-10-01 추가. 카드 22장·유형 16개 페이지는 있는데 그 위를 묶는 페이지가 없어서
// /tarot/ 와 /mbti/ 주소가 404였다. 전체 목록(/guide/)이 네 분류를 한 장에 다 담고 있어
// 분류별로 들어오는 검색에는 초점이 맞지 않았다.
//
// 서치어드바이저 30일: 노출 340회 / 클릭 4회 (CTR 1.2%). 노출은 지난달 대비 +149%인데
// 클릭이 안 따라온다. 색인이 아니라 "어디로 들어와야 하는지"가 문제라서,
// 분류마다 받아줄 페이지를 만든다.
function hubPages(M, T) {
  const slug = (c) => c.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // --- 타로 허브 ---
  {
    const url = '/tarot/';
    const body = `
<p>타로 메이저 아르카나 ${T.TAROT_MAJOR.length}장의 <strong>역방향·정방향 의미</strong>를 카드별로 정리했습니다.
카드 이름을 누르면 그 카드만 자세히 볼 수 있습니다.</p>
<p class="sub">맘운자로의 타로는 점을 쳐주고 끝나지 않습니다. 카드를 읽은 다음 지금 마음에 맞는
<strong>처방</strong>으로 이어지고, 그 처방을 친구에게 주사로 보낼 수도 있어요.</p>

<h2>카드 ${T.TAROT_MAJOR.length}장 — 역방향·정방향</h2>
<div class="grid">${T.TAROT_MAJOR.map((c) => `<a href="/tarot/${slug(c)}/">${esc(c.name)}</a>`).join('')}</div>

<h2>오늘의 마음 타로는 어떻게 보나요</h2>
<p>카드 3장을 뽑습니다. 각각 <strong>지금 내 마음</strong>, <strong>우리 사이의 흐름</strong>,
<strong>내가 할 수 있는 것</strong>을 뜻합니다. 생년월일을 넣지 않아도 바로 볼 수 있고,
설치도 가입도 필요 없습니다.</p>
<p><a href="/">맘운자로에서 타로 3장 뽑기 ›</a></p>

<h2>역방향이 나오면 나쁜 건가요</h2>
<p>아닙니다. 역방향은 같은 기운이 <strong>안쪽으로 향하거나 아직 덜 풀린 상태</strong>를 뜻합니다.
좋고 나쁨이 아니라 방향의 차이라서, 지금 무엇을 돌볼지 알려주는 쪽에 가깝습니다.</p>`;
    pages.push({
      url,
      html: shell({
        url,
        answer: '타로 메이저 아르카나 22장의 역방향·정방향 의미를 카드별로 볼 수 있습니다. 오늘의 마음 타로는 카드 3장으로 지금 내 마음·우리 사이의 흐름·내가 할 수 있는 것을 읽고, 그 결과를 마음 처방으로 이어줍니다. 설치도 가입도 없이 무료입니다.',
        faq: [
          { q: '타로 역방향은 나쁜 뜻인가요?', a: '아닙니다. 역방향은 같은 기운이 안쪽으로 향하거나 아직 덜 풀린 상태를 뜻합니다. 좋고 나쁨이 아니라 방향의 차이입니다.' },
          { q: '오늘의 마음 타로는 무료인가요?', a: '네. 설치도 가입도 없이 무료입니다. 생년월일을 넣지 않아도 타로만 먼저 볼 수 있습니다.' },
          { q: '카드 3장은 각각 무슨 뜻인가요?', a: '순서대로 지금 내 마음, 우리 사이의 흐름, 내가 할 수 있는 것을 뜻합니다.' },
        ],
        title: '오늘의 마음 타로 — 카드 22장 역방향·정방향 의미 | 맘운자로',
        desc: '타로 메이저 아르카나 22장의 역방향과 정방향 의미를 카드별로 정리했습니다. 오늘의 마음을 타로 3장으로 무료로 읽어보세요. 설치도 가입도 없습니다.',
        keywords: '오늘의 마음 타로, 오늘의마음타로, 오늘의 마음타로, 오늘의마음 타로, 타로 역방향, 타로 정방향, 타로카드 의미, 무료 타로, 타로점, 메이저 아르카나, 맘운자로',
        h1: '오늘의 마음 타로',
        sub: `메이저 아르카나 ${T.TAROT_MAJOR.length}장 · 역방향·정방향`,
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 타로',
        body,
      }),
    });
  }

  // --- MBTI 허브 ---
  {
    const url = '/mbti/';
    const K = Object.keys(M.MBTI_TYPES);
    const body = `
<p>MBTI 16유형의 특징과 <strong>유형끼리의 궁합</strong>을 유형별로 정리했습니다.
유형을 누르면 그 유형만 자세히 볼 수 있습니다.</p>

<h2>16유형</h2>
<div class="grid">${K.map((k) => `<a href="/mbti/${k.toLowerCase()}/">${esc(k)} ${esc(M.MBTI_TYPES[k].name)}</a>`).join('')}</div>

<h2>내 유형을 모르면</h2>
<p>맘운자로 안에 간이 유형 테스트가 있습니다. 무료이고 가입이 필요 없습니다.
결과가 나오면 그 유형에 맞는 <strong>마음 처방</strong>까지 이어집니다.</p>
<p><a href="/">맘운자로에서 유형 테스트 하기 ›</a></p>

<h2>궁합은 어떻게 보나요</h2>
<p>각 유형 페이지에 나머지 15개 유형과의 관계가 전부 들어 있습니다.
<strong>잘 맞음 · 배우는 사이 · 비슷함 · 보통 · 많이 다름</strong>으로 나눠서 보여줍니다.</p>`;
    pages.push({
      url,
      html: shell({
        url,
        answer: 'MBTI 16유형의 성격 특징과 유형끼리의 궁합을 유형별로 볼 수 있습니다. 각 유형 페이지에 나머지 15개 유형과의 관계가 잘 맞음·배우는 사이·비슷함·보통·많이 다름으로 정리되어 있습니다. 무료 간이 유형 테스트도 설치나 가입 없이 바로 할 수 있습니다.',
        faq: [
          { q: 'MBTI 궁합은 어디서 보나요?', a: '각 유형 페이지에 나머지 15개 유형과의 관계가 전부 들어 있습니다. 잘 맞음, 배우는 사이, 비슷함, 보통, 많이 다름으로 나눠 보여줍니다.' },
          { q: '유형 테스트는 무료인가요?', a: '네. 설치도 가입도 없이 무료입니다.' },
          { q: 'MBTI 결과로 뭘 할 수 있나요?', a: '유형에 맞는 마음 처방으로 이어집니다. 그 처방을 친구에게 보낼 수도 있습니다.' },
        ],
        title: 'MBTI 16유형 특징과 궁합 — 무료 유형 테스트 | 맘운자로',
        desc: 'MBTI 16유형의 성격 특징과 유형끼리의 궁합을 한곳에. 각 유형마다 나머지 15개 유형과의 관계를 정리했습니다. 무료 간이 유형 테스트도 함께.',
        keywords: 'MBTI, MBTI 궁합, MBTI 16유형, MBTI 테스트, 무료 MBTI, MBTI 특징, MBTI 성격, 유형 궁합, 맘운자로',
        h1: 'MBTI 16유형',
        sub: '특징 · 궁합 · 무료 유형 테스트',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › MBTI',
        body,
      }),
    });
  }
}

// ---------- 스포츠 선수 MBTI (/mbti/athletes/) ----------
// 서치어드바이저에 선수 이름 + mbti 검색이 꾸준히 들어온다(30일 17회:
// 신진서 6 · 서승재 4 · 강소휘 4 · 사쿠마 아카리 3). 그 검색을 받아줄 페이지가 없었다.
//
// 다만 실존 인물의 성격 유형이라 목록을 베껴 오면 안 된다. scripts/data/athletes.mjs에
// "본인이 밝혔고 매체·날짜·링크가 특정되는 것"만 모아 두고, 이 페이지는 그걸 그대로 쓴다.
// 선수마다 어디서 나온 말인지를 표에 붙이는 것이 이 페이지의 핵심이다.
//
// 브랜드 원칙 3(모든 주요 콘텐츠는 주사 경험으로 연결)에 따라 끝은 오늘의 맘운으로 보낸다.
function athletePages(M) {
  const url = '/mbti/athletes/';
  const byType = {};
  ATHLETE_MBTI.forEach((a) => { (byType[a.type] = byType[a.type] || []).push(a); });
  const types = Object.keys(byType).sort();

  const rows = ATHLETE_MBTI.map((a) => `<tr>
  <td><strong>${esc(a.name)}</strong></td>
  <td>${esc(a.sport)}</td>
  <td><a href="/mbti/${a.type.toLowerCase()}/">${esc(a.type)}</a></td>
  <td>${esc(a.how)}<br><a href="${esc(a.url)}" rel="nofollow noopener" target="_blank">${esc(a.source)}</a>${a.note ? `<br><span class="sub">${esc(a.note)}</span>` : ''}</td>
</tr>`).join('');

  const body = `
<p>선수 본인이 밝힌 MBTI만 모았습니다. <strong>어디서 나온 말인지</strong>를 선수마다 적어 뒀습니다.</p>
<p class="sub">인터넷에 도는 "국가대표 MBTI 모음" 같은 목록은 출처가 없어서 넣지 않았습니다.
기사에서 "이 유형의 예"로 이름만 언급된 경우도 본인이 밝힌 것이 아니라 뺐습니다.</p>

<h2>선수 ${ATHLETE_MBTI.length}명</h2>
<div style="overflow-x:auto;">
<table>
<thead><tr><th>선수</th><th>종목</th><th>MBTI</th><th>어디서 나온 말인가</th></tr></thead>
<tbody>${rows}</tbody>
</table>
</div>

<h2>유형별로 묶어보면</h2>
${types.map((t) => `<p><a href="/mbti/${t.toLowerCase()}/"><strong>${esc(t)}</strong></a> — ${byType[t].map((a) => esc(a.name)).join(' · ')}${M.MBTI_TYPES[t] ? ` <span class="sub">(${esc(M.MBTI_TYPES[t].name)})</span>` : ''}</p>`).join('')}

<h2>MBTI가 같으면 경기 스타일도 같을까</h2>
<p>아닙니다. MBTI는 <strong>성격 유형 검사이지 실력이나 경기력을 재는 도구가 아닙니다.</strong>
같은 ISFP인 김도영과 김택연도 포지션부터 다릅니다. 재미로 보는 선에서 봐주세요.</p>
<p>그리고 유형은 <strong>검사 시점의 결과</strong>입니다. 몇 년 뒤 다시 하면 달라지기도 합니다.</p>

<h2>그래서 오늘 내 마음은? 💞</h2>
<p>좋아하는 선수와 유형이 같았다면, 같은 유형의 사람이 오늘 어떤 마음일지도 궁금하지 않으세요.
맘운자로는 유형을 알려주고 끝나지 않습니다. 지금 기분을 하나 고르면 <strong>그 마음에 맞는 처방</strong>이
나오고, 그 처방을 친구에게 주사로 보낼 수도 있습니다.</p>
<p><a href="/">오늘의 맘운 보러가기 ›</a> · <a href="/mbti/">MBTI 16유형 전체 보기 ›</a></p>`;

  pages.push({
    url,
    html: shell({
      url,
      answer: `선수 본인이 밝힌 MBTI만 모았습니다. 손흥민은 ESFJ(2021년 라디오에서 본인 공개), 김도영과 김택연은 ISFP(2024년 스포츠경향 인터뷰)입니다. 선수마다 어느 매체에서 언제 나온 말인지를 함께 적어 뒀습니다. 출처가 없는 온라인 목록은 넣지 않았습니다. MBTI는 성격 유형 검사이지 경기력을 재는 도구가 아닙니다.`,
      faq: [
        { q: '손흥민 MBTI는 무엇인가요?', a: 'ESFJ입니다. 2021년 11월 라디오 방송에서 본인이 직접 밝혔고, 문화일보가 2022년 6월 보도했습니다.' },
        { q: '김도영 MBTI는 무엇인가요?', a: 'ISFP입니다. 2024년 9월 스포츠경향 인터뷰에서 본인이 ISFP라고 소개했습니다. 같은 ISFP인 김택연도 함께 소개됐습니다.' },
        { q: 'MBTI가 같으면 경기 스타일도 비슷한가요?', a: '아닙니다. MBTI는 성격 유형 검사이지 실력이나 경기력을 재는 도구가 아닙니다. 또한 검사 시점의 결과라 나중에 달라지기도 합니다.' },
        { q: '다른 선수들 MBTI는 왜 없나요?', a: '본인이 밝혔고 매체와 날짜가 특정되는 것만 싣기 때문입니다. 출처 없이 도는 목록은 넣지 않았습니다.' },
      ],
      title: '스포츠 선수 MBTI — 본인이 밝힌 것만 (출처 표기) | 맘운자로',
      desc: '손흥민 ESFJ, 김도영·김택연 ISFP 등 선수 본인이 밝힌 MBTI만 모았습니다. 선수마다 어느 매체에서 언제 나온 말인지 함께 적었습니다. 출처 없는 목록은 싣지 않았습니다.',
      keywords: `스포츠 선수 MBTI, 운동선수 MBTI, 축구선수 MBTI, 야구선수 MBTI, ${ATHLETE_MBTI.map((a) => `${a.name} MBTI`).join(', ')}, MBTI, 맘운자로`,
      h1: '스포츠 선수 MBTI',
      sub: '본인이 밝힌 것만 · 출처 표기',
      breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › <a href="/mbti/">MBTI</a> › 스포츠 선수',
      body,
    }),
  });
}

// ---------- 개인정보처리방침 (/privacy/) ----------
// 2026-10-03 추가. 앱이 외부로 보내는 것이 실제로 있는데(AI 풀이 두 곳, 한마디)
// 방침 문서가 없었다. 앱스토어 제출에도 URL이 필수지만, 그와 별개로
// 생년월일을 입력받는 앱에 방침이 없는 건 웹에서도 문제다.
//
// ⚠️ 이 문서는 코드를 읽고 쓴 것이다. 지어낸 문장이 하나도 없어야 한다.
// 데이터가 나가는 경로를 바꾸면(새 API 호출, 새 저장 항목) 여기도 같이 고친다.
// 2026-10-03 기준으로 확인한 것:
//   fortune-ai.js buildPrompt() — 사주 일간 오행 + 일주 간지 + 그날 운세 결과 + 요즘상태 2줄
//   heal-ai.js    buildPrompts() — 감정 라벨 + 시간대 + 오늘 몇 번째 + 요즘상태 2줄
//   feedback.js   meta()        — 사용 횟수/일수 + 화면 크기 + userAgent(180자) + standalone
//   index.html    GA4           — maumjaro:noAnalytics 로 끌 수 있다
// 2026-12-29 추가 확인(아이폰 앱 제출 준비 중, 11/17 이후 생긴 경로가 빠져 있었다):
//   rx-ai.js      buildPrompt() — 오늘 처방 이름 + 별자리·띠 이름 + 일간 오행 (프로필 원본은 안 나감)
//   fortune.js    맘운 상담실   — 직접 쓴 질문 + 그날 운세·감정 + 요즘상태 2줄
//   fortune.js    타로 풀이     — 주제 + 뽑힌 카드 + 오늘 감정
//   love.js       연애 속풀이   — 직접 쓴 고민 + 최근 호감지수 점수
//   deepseek-worker.js — AI 요청은 저장하지 않는다(KV 는 /feedback 전용)
// 이름·생년월일·태어난 시간·성별·혈액형은 어느 경로로도 나가지 않는다(localStorage 전용).
// 소개 페이지.
//
// 왜 필요한가 (2026-10-14)
//   1) 앱스토어·플레이스토어가 제출할 때 지원(Support) 페이지 주소를 요구한다.
//      개인정보처리방침은 있는데 "누가 만들었고 어디로 문의하나"가 어디에도 없었다.
//   2) 구글이 87장을 다 긁고도 0장을 색인했다. 기술적 차단은 전부 아니었고
//      (robots·noindex·canonical·사이트맵·중복 전부 확인함), 남은 설명은 신뢰도였다.
//      운영 주체가 드러나는 페이지는 그 신호 중 하나다.
//      ⚠️ 다만 이것만으로 색인이 열리지는 않는다. 지배적인 요인은 외부 링크다.
//      이 페이지를 "구글 대책"이라고 부르면 과장이다. 스토어 제출에 필요해서 만들고,
//      신뢰 신호는 덤으로 가져가는 것이다.
//
// 연락처에 이메일을 적지 않는다. 앱 안의 "개발자에게 한마디"가 이미 답장까지
// 이어지는 통로이고, 이메일을 페이지에 박으면 수집 봇이 먼저 가져간다.
// 스토어 제출 양식에는 이메일을 따로 적어야 하는데 그건 페이지에 공개할 필요가 없다.
function aboutPage() {
  const url = '/about/';
  const body = `
<div class="card">
  <p class="k">한 줄 소개</p>
  <p style="margin:0;font-size:17px;font-weight:700;">맘운자로는 오늘의 기분을 하나 고르면
  <strong>오늘 해볼 수 있는 한 가지</strong>를 처방해 주는 앱입니다.</p>
</div>

<h2>무엇을 하는 앱인가</h2>
<p>기분을 하나 고르면, 그 기분에 맞는 처방이 한 장 나오고, 폰을 콕 찔러 <strong>마음에 주사</strong>를 놓습니다.
가입도 설치도 없이 30초면 끝납니다.</p>
<p>이름이 거기서 왔습니다. <strong>마음 + 운 + 자로(~로 하자)</strong>, 오늘도 마음에 한 대 놓고 가자는 뜻입니다.</p>

<h2>왜 만들었나</h2>
<p>힘들 때 열 수 있는 앱은 대개 둘 중 하나입니다. 너무 가볍거나(재미로 끝남), 너무 무겁거나(상담·진단).
그 사이가 비어 있다고 생각했습니다.</p>
<p>맘운자로는 진단하지 않습니다. 대신 <strong>오늘 하루치만</strong> 다룹니다.
"분노 15.5mg" 처럼 감정에 용량을 붙이는 것도, 무겁게 만들지 않으면서 가볍게 넘기지도 않기 위해서입니다.</p>

<h2>지키는 선</h2>
<ul>
  <li><strong>겁주지 않습니다.</strong> "안 하면 나쁜 일이 생긴다" 류의 문장은 쓰지 않습니다.</li>
  <li><strong>진단하지 않습니다.</strong> 의학 용어를 쓰지 않고, 상태를 단정하지 않습니다.</li>
  <li><strong>운세는 거들 뿐입니다.</strong> 타로·사주·별자리는 오늘의 마음을 풍부하게 하는 재료지 목적지가 아닙니다.</li>
  <li><strong>기기 밖으로 덜 보냅니다.</strong> 이름·생년월일·태어난 시간은 이 기기에만 있습니다.
  자세한 내용은 <a href="/privacy/">개인정보처리방침</a>에 그대로 적어 두었습니다.</li>
</ul>
<p>오래 힘든 상태가 이어진다면 앱이 아니라 사람의 도움이 필요합니다.
혼자 감당하기 버거울 때는 <strong>자살예방 상담전화 109</strong>(24시간, 무료)로 연락해 주세요.</p>

<h2>만든 사람</h2>
<p>1인 개발입니다. 기획·디자인·개발·글을 한 사람이 합니다.
회사도, 투자도, 광고도 없습니다. 그래서 느리지만 쓰는 사람 말을 바로 반영합니다.</p>
<p>운영: <strong>minimalbreeze</strong></p>

<h2>문의</h2>
<p>앱 안 <strong>설정 → 💬 개발자에게 한마디</strong>로 보내 주시면 읽고 답장합니다.
기능 제안, 틀린 내용 신고, 기록 삭제 요청 모두 같은 곳으로 받습니다.</p>

<h2>비용</h2>
<p>전부 무료입니다. 광고도 결제도 없습니다. 앱 안에서 돈을 쓸 수 있는 곳이 한 군데도 없습니다.</p>

<h2>더 보기</h2>
<div class="grid">
  <a href="/">맘운자로 홈</a>
  <a href="/guide/">전체 목록</a>
  <a href="/privacy/">개인정보처리방침</a>
</div>`;

  pages.push({
    url,
    html: shell({
      url,
      answer: '맘운자로는 오늘의 기분을 하나 고르면 오늘 해볼 수 있는 한 가지를 처방해 주는 무료 앱입니다. 가입도 설치도 없이 30초면 끝나고, 광고와 결제가 없습니다. 1인 개발이며 이름·생년월일 같은 정보는 기기 밖으로 나가지 않습니다. 진단하지 않고 겁주지 않는 것을 원칙으로 합니다.',
      faq: [
        { q: '맘운자로는 무료인가요?', a: '전부 무료입니다. 광고도 결제도 없고, 앱 안에서 돈을 쓸 수 있는 곳이 한 군데도 없습니다.' },
        { q: '가입이나 설치가 필요한가요?', a: '필요 없습니다. 주소만 열면 바로 쓸 수 있습니다. 홈 화면에 추가하면 매일 열기 편해지고 잠긴 기능이 열립니다.' },
        { q: '맘운자로는 무슨 뜻인가요?', a: '마음 + 운 + 자로(~로 하자)를 붙인 말입니다. 오늘도 마음에 한 대 놓고 가자는 뜻입니다.' },
        { q: '문의는 어디로 하나요?', a: '앱 안 설정에서 개발자에게 한마디로 보내 주시면 읽고 답장합니다. 기능 제안, 틀린 내용 신고, 기록 삭제 요청 모두 같은 곳으로 받습니다.' },
      ],
      title: '맘운자로 소개 — 누가, 왜 만들었나 | 맘운자로',
      desc: '맘운자로는 오늘의 기분에 맞는 처방을 주는 무료 앱입니다. 가입·광고·결제 없음. 1인 개발. 진단하지 않고 겁주지 않는 것을 원칙으로 합니다.',
      keywords: '맘운자로, 맘운자로 소개, 맘운자로 뜻, 맘운자로 개발자, 마음 주사 앱, 무료 감정 앱, 문의',
      h1: '맘운자로 소개',
      sub: '누가, 왜 만들었나',
      breadcrumb: '<a href="/">맘운자로</a> › 소개',
      body,
    }),
  });
}

function privacyPage() {
  const url = '/privacy/';
  const body = `
<div class="card">
  <p class="k">한 줄 요약</p>
  <p style="margin:0;font-size:17px;font-weight:700;">맘운자로는 회원가입이 없고,
  <strong>이름·생년월일·태어난 시간·성별·혈액형은 이 기기 밖으로 나가지 않습니다.</strong></p>
</div>

<h2>기기에만 저장되는 것</h2>
<p>아래는 전부 <strong>이 기기의 브라우저 저장소</strong>에만 있습니다. 서버로 보내지 않고,
저희도 볼 수 없습니다. 브라우저 데이터를 지우면 함께 사라집니다.</p>
<ul>
  <li><strong>운세 프로필</strong> — 이름 또는 닉네임, 생년월일(양력·음력), 태어난 시간, 성별, 혈액형</li>
  <li><strong>감정과 처방 기록</strong> — 어떤 기분을 골랐고 어떤 처방을 받았는지, 날짜</li>
  <li><strong>타로·오늘의 맘운·행운번호 기록</strong></li>
  <li><strong>마음유형(MBTI) 결과</strong></li>
  <li><strong>연속 출석·모은 마음약 같은 진행 상황</strong></li>
  <li><strong>설정</strong> — 소리, 센서, 통계 수집 여부</li>
</ul>
<p class="sub">설정 → <strong>🗑️ 모든 기록 초기화</strong>로 언제든 지울 수 있습니다.</p>

<h2>밖으로 나가는 것</h2>
<p>아래 여섯 가지뿐이고, 무엇이 나가는지 그대로 적었습니다.</p>

<h3>1. AI 운세 풀이</h3>
<p>오늘의 운세를 AI가 한두 문장으로 풀어줄 때, 다음을 외부 AI 서비스로 보냅니다.</p>
<ul>
  <li>사주 <strong>일간 오행</strong>과 <strong>일주 간지</strong>(예: 갑자) — 생년월일에서 계산한 값이며,
  일주는 60일마다 되풀이되므로 이것만으로 생년월일을 되짚을 수 없습니다</li>
  <li>그날 이미 정해진 운세 결과와 조언 문구</li>
  <li>오늘의 처방 해설에는 처방 이름과 <strong>별자리·띠 이름</strong>(예: 물병자리, 호랑이띠)을 함께 보냅니다</li>
  <li>최근 사용 흐름을 요약한 문장 최대 2줄(예: “한동안 뜸했다가 오랜만에 다시 왔습니다”) —
  기록 원본이 아니라 앱이 만든 문장입니다</li>
</ul>
<p><strong>이름·생년월일·태어난 시간·성별·혈액형은 보내지 않습니다.</strong></p>

<h3>2. 주사 직후의 한 문장</h3>
<p>마음 주사를 놓은 뒤 뜨는 위로 문장을 만들 때 보냅니다.</p>
<ul>
  <li>방금 고른 감정 이름(예: 불안)</li>
  <li>지금 시간대(아침·낮·밤)와 오늘 몇 번째 주사인지</li>
  <li>위와 같은 요약 문장 최대 2줄</li>
</ul>

<h3>3. 맘운 상담실</h3>
<p>상담실에 이야기를 직접 적어 보내실 때만 전송됩니다.</p>
<ul>
  <li>작성하신 <strong>글 내용</strong></li>
  <li>그날의 운세 결과와 오늘 고른 감정 이름</li>
  <li>위와 같은 요약 문장 최대 2줄</li>
</ul>

<h3>4. 연애 속풀이</h3>
<p>고민을 직접 적어 보내실 때만 전송됩니다.</p>
<ul>
  <li>작성하신 <strong>고민 내용</strong></li>
  <li>호감지수를 재 보셨다면 가장 최근 점수(숫자 하나)</li>
</ul>

<h3>5. 타로 풀이</h3>
<p>뽑은 카드를 풀어 드릴 때 보냅니다.</p>
<ul>
  <li>고른 주제(예: 마음)와 뽑힌 카드 이름</li>
  <li>그날의 운세 결과와 오늘 고른 감정 이름</li>
</ul>
<p class="sub">2~5번에 적어 보내신 글은 답을 만드는 데만 쓰이고 따로 모아 두지 않습니다.
글에 이름이나 연락처를 적으시면 그대로 전달되니 필요한 만큼만 적어 주세요.</p>

<h3>6. 개발자에게 한마디</h3>
<p>직접 글을 보내실 때만 전송됩니다. 보내지 않으면 아무것도 나가지 않습니다.</p>
<ul>
  <li>작성하신 <strong>글 내용</strong></li>
  <li>대화를 이어 붙이기 위한 <strong>임의의 대화 번호</strong>(기기에서 만든 값으로, 신원과 연결되지 않습니다)</li>
  <li>답변에 도움이 되는 정보 — 앱 사용 횟수와 사용한 날짜 수, 화면 크기,
  브라우저 종류(User-Agent 앞 180자), 홈 화면에서 열었는지 여부</li>
</ul>
<p class="sub">글에 연락처나 개인적인 내용을 적으시면 그대로 전달됩니다. 필요한 만큼만 적어 주세요.</p>

<h2>아이폰 앱 「마음 한 방」</h2>
<p>아이폰 앱은 웹과 같은 화면을 쓰지만, 보내는 것이 더 적습니다.</p>
<ul>
  <li>위 <strong>1~5번(외부 AI)은 보내지 않습니다.</strong> 상담실과 연애 속풀이는 앱에 없고,
  풀이는 앱 안에 미리 적어 둔 문장으로만 보여 드립니다</li>
  <li><strong>이용 통계(Google Analytics 등)도 보내지 않습니다</strong></li>
  <li>밖으로 나가는 것은 <strong>6번 개발자에게 한마디</strong>를 직접 보내실 때뿐입니다</li>
</ul>
<p class="sub">기록은 아이폰 안에만 저장되고, 앱을 지우면 함께 사라집니다.</p>

<h2>이용 통계</h2>
<p>어떤 화면이 쓰이는지 보기 위해 <strong>Google Analytics</strong>를 사용합니다.
화면 이동과 버튼 사용 같은 기록이 남고, 이름이나 운세 프로필은 포함되지 않습니다.</p>
<p><strong>끌 수 있습니다.</strong> 설정에서 통계 수집을 끄면 그다음부터 전송되지 않습니다.</p>

<h2>친구에게 보내는 처방</h2>
<p>친구에게 보내는 처방·운세·타로는 <strong>서버를 거치지 않습니다.</strong>
내용을 압축해 주소(링크) 안에 담아 보내는 방식이라, 링크를 받은 사람만 볼 수 있고
저희 쪽에 저장되지 않습니다.</p>

<h2>보관 기간</h2>
<ul>
  <li>기기 안의 기록 — 직접 지우실 때까지. 지우면 복구할 수 없습니다</li>
  <li>AI 풀이에 보낸 내용 — 문장을 만드는 데만 쓰이고 따로 모아 두지 않습니다</li>
  <li>한마디로 보낸 글 — 답변과 개선에 참고하기 위해 보관합니다. 지워 달라고 하시면 지웁니다</li>
</ul>

<h2>어린이</h2>
<p>맘운자로는 만 14세 미만을 대상으로 하지 않으며, 나이를 묻거나 모으지 않습니다.</p>

<h2>광고와 판매</h2>
<p>광고가 없습니다. 어떤 정보도 팔거나 다른 곳에 넘기지 않습니다.</p>

<h2>바뀌면</h2>
<p>이 문서는 앱이 실제로 하는 일을 적은 것입니다. 보내는 항목이 달라지면 이 문서를 먼저 고칩니다.</p>
<p class="sub">마지막 수정: 2026-12-29</p>

<h2>문의</h2>
<p>앱 안 <strong>설정 → 💬 개발자에게 한마디</strong>로 보내 주시면 답변드립니다.
기록 삭제 요청도 같은 곳으로 받습니다.</p>
<p><a href="/">맘운자로 홈으로 ›</a></p>`;

  pages.push({
    url,
    html: shell({
      url,
      answer: '맘운자로는 회원가입이 없고, 이름·생년월일·태어난 시간·성별·혈액형은 기기 밖으로 나가지 않습니다. 외부로 전송되는 것은 AI 풀이에 쓰는 사주 간지·별자리·띠 이름과 그날 운세 결과, 주사 직후 문장을 만들 때의 감정 이름과 시간대, 타로 풀이의 카드 이름, 그리고 사용자가 상담실·연애 속풀이·한마디에 직접 적어 보내는 글뿐입니다. 이용 통계는 설정에서 끌 수 있고, 친구에게 보내는 처방은 서버를 거치지 않고 링크 안에 담겨 전달됩니다.',
      faq: [
        { q: '생년월일이 서버로 전송되나요?', a: '아닙니다. 생년월일과 태어난 시간, 이름, 성별, 혈액형은 이 기기에만 저장됩니다. AI 풀이에는 생년월일에서 계산한 사주 일간 오행과 일주 간지만 보내며, 일주는 60일마다 되풀이되므로 그것만으로 생년월일을 알 수 없습니다.' },
        { q: '기록을 지우려면 어떻게 하나요?', a: '설정에서 모든 기록 초기화를 누르면 감정·처방·보낸 기록이 지워집니다. 브라우저 데이터를 지워도 함께 사라집니다.' },
        { q: '통계 수집을 끌 수 있나요?', a: '네. 설정에서 통계 수집을 끄면 그다음부터 전송되지 않습니다.' },
        { q: '친구에게 보낸 처방이 서버에 남나요?', a: '남지 않습니다. 내용을 압축해 주소 안에 담아 보내는 방식이라 링크를 받은 사람만 볼 수 있습니다.' },
      ],
      title: '개인정보처리방침 | 맘운자로',
      desc: '맘운자로는 회원가입이 없습니다. 이름·생년월일·태어난 시간·성별·혈액형은 기기 밖으로 나가지 않습니다. 무엇이 어디로 가는지 그대로 적었습니다.',
      keywords: '맘운자로 개인정보처리방침, 개인정보, privacy, 맘운자로',
      h1: '개인정보처리방침',
      sub: '맘운자로가 실제로 하는 일',
      breadcrumb: '<a href="/">맘운자로</a> › 개인정보처리방침',
      body,
    }),
  });
}

// ---------- 행복의 기원 (서은국) 읽기 7장 ----------
//
// 효성님 지시(2026-11-09): "행복의 기원이라는 책에서 얻을 수 있는 것을 얻어가자.
// 해당 유입 페이지도 만들어 색인한다."
//
// ⚠️ 이 7장에서 가장 조심할 것: **책에 없는 말을 책의 말처럼 쓰지 않는다.**
// 로또 페이지에 "분석해서 뽑았다"를 안 쓰는 것과 같은 선이다. 그래서
//   1. 원문을 통째로 인용하지 않는다. 확인한 범위에서 **주장을 요약**만 한다.
//   2. 쪽수·통계·실험 수치를 적지 않는다. 확인하지 못한 숫자는 아예 쓰지 않는다.
//   3. 어디까지가 책의 주장이고 어디부터가 맘운자로의 읽기인지 매 장에서 가른다.
//   4. "이 책을 읽으면 행복해진다" 같은 효과를 약속하지 않는다.
// 확인한 것: 행복을 생존·번식을 위한 진화의 산물로 본다는 것, 강도가 아니라
// 빈도라는 것, 6장 제목이 "행복은 아이스크림이다"라는 것, 외향성이 행복과
// 상관이 높은 특질로 다뤄진다는 것, 집단주의·물질주의·타인 의식을 한국에서
// 행복이 어려운 이유로 본다는 것, 2014년 초판 / 2024년 10주년 개정판(21세기북스).
//
// ⚠️ 유사도 주의: 띠 행운번호 13장이 중앙 81.9%로 색인이 늦었다. 이 7장은
// 템플릿으로 찍지 않고 장마다 다른 글을 쓴다. 공통 문단은 책 소개 한 줄과
// 앱 CTA뿐이다.
function happinessPages(S) {
  const BOOK = '서은국 『행복의 기원』(21세기북스, 2014 · 10주년 개정판 2024)';
  const NOTE = `<p class="k">이 글은 ${BOOK}의 주장을 요약하고, 맘운자로가 그걸 어떻게 읽었는지를 덧붙인 것입니다. 원문 인용이 아니라 요약이며, 책의 결론을 그대로 옮긴 것이 아닙니다. 정확한 내용은 책에서 확인해 주세요.</p>`;

  const appCta = (lead) => `
<h2>맘운자로에서 해보기</h2>
<p>${lead}</p>
<p>오늘 기분을 하나 고르면 그 마음에 맞는 처방이 나오고, 마지막에 휴대폰을 살짝 찌르듯 움직여 <strong>마음에 주사를 놓습니다</strong>. 설치도 가입도 없습니다.</p>
<p><a href="/">맘운자로 열기 ›</a></p>`;

  // ---------- 1. 허브 ----------
  {
    const url = '/happiness/';
    const body = `
<div class="card">
  <p class="k">행복이 삶의 목적이 아니라면</p>
  <p style="margin:0;font-size:17px;font-weight:700;">행복은 살아남기 위해 켜지는 신호다</p>
</div>

<p>『행복의 기원』은 행복을 <strong>도달해야 할 목적지</strong>가 아니라 <strong>생존을 돕는 장치</strong>로 봅니다. 사람도 동물이고, 동물이 어떤 느낌을 갖는다면 그 느낌에는 이유가 있다는 데서 출발합니다.</p>
<p>이 전제를 받아들이면 평소 묻던 질문이 바뀝니다. "어떻게 하면 행복해지나"가 아니라 <strong>"내 뇌는 어떤 순간에 좋은 신호를 켜도록 만들어졌나"</strong>가 됩니다.</p>

<h2>책이 말하는 다섯 가지</h2>
<div class="tw"><table>
  <thead><tr><th>주장</th><th>한 줄로</th><th>자세히</th></tr></thead>
  <tbody>
    <tr><td><strong>목적이 아니라 도구</strong></td><td>행복은 생존을 위해 진화한 신호다</td><td><a href="/happiness/survival/">읽기 ›</a></td></tr>
    <tr><td><strong>강도보다 빈도</strong></td><td>큰 기쁨 한 번보다 작은 즐거움 여러 번</td><td><a href="/happiness/frequency/">읽기 ›</a></td></tr>
    <tr><td><strong>결국 사람</strong></td><td>행복한 장면에는 거의 사람이 있다</td><td><a href="/happiness/people/">읽기 ›</a></td></tr>
    <tr><td><strong>기질의 몫</strong></td><td>외향성이 행복과 가장 가깝게 간다</td><td><a href="/happiness/extraversion/">읽기 ›</a></td></tr>
    <tr><td><strong>비교가 깎는다</strong></td><td>남을 의식할수록 내 것이 작아 보인다</td><td><a href="/happiness/comparison/">읽기 ›</a></td></tr>
  </tbody>
</table></div>
<p>다섯 가지가 한 방향을 가리킵니다. <strong>행복은 크게 한 번 짓는 것이 아니라 작게 자주 켜지는 것</strong>이라는 쪽입니다.</p>

<h2>그래서 오늘 뭘 하나</h2>
<p>책을 읽고 나면 대개 "그래서 뭘 하라는 건가"가 남습니다. 그 질문만 따로 모아 둔 장이 있습니다.</p>
<p><a href="/happiness/today/">오늘 할 수 있는 것 ›</a></p>

${NOTE}
${appCta('맘운자로는 큰 행복을 약속하지 않습니다. 하루에 1분, 작은 것 하나를 놓고 가는 앱입니다.')}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '『행복의 기원』(서은국)은 행복을 삶의 목적이 아니라 생존과 번식을 돕기 위해 진화한 신호로 봅니다. '
          + '그래서 행복은 큰 사건 한 번의 강도가 아니라 작은 즐거움이 얼마나 자주 켜지는지의 빈도에 가깝고, '
          + '그 즐거움의 장면에는 대체로 사람이 함께 있습니다. 기질 중에서는 외향성이 행복과 가장 가깝게 가며, '
          + '남과 비교하는 문화는 같은 조건에서도 행복을 더 어렵게 만든다고 설명합니다.',
        faq: [
          { q: '『행복의 기원』은 어떤 책인가요?',
            a: '연세대 심리학과 서은국 교수가 쓴 책으로, 행복을 진화심리학의 관점에서 설명합니다. '
               + '2014년에 나왔고 2024년에 10주년 기념 개정판이 나왔습니다. 행복을 도덕이나 수양의 문제가 아니라 '
               + '생존을 돕기 위해 생긴 생물학적 장치로 다룬다는 점이 특징입니다.' },
          { q: '행복이 목적이 아니라는 말은 무슨 뜻인가요?',
            a: '행복을 인생이 도달해야 할 결승선으로 보지 않는다는 뜻입니다. 책은 행복을 생존과 번식에 유리한 행동을 '
               + '반복하게 만드는 신호로 봅니다. 밥을 먹으면 기분이 좋아지는 것이 밥을 계속 먹게 만들기 위한 장치인 것처럼요. '
               + '이렇게 보면 지금 행복하지 않다고 해서 인생을 잘못 산 것은 아니게 됩니다.' },
          { q: '행복해지려면 큰 변화가 필요한가요?',
            a: '책의 논리를 따라가면 오히려 반대입니다. 큰 사건으로 올라간 기분은 곧 제자리로 돌아오는 반면, '
               + '작은 즐거움은 자주 반복될 수 있습니다. 그래서 한 번의 큰 변화보다 하루 안에 들어가는 작은 것의 개수가 더 중요해집니다.' },
        ],
        title: '행복의 기원 요약 — 서은국이 말하는 행복의 다섯 가지 | 맘운자로',
        desc: '『행복의 기원』(서은국)의 핵심 주장 다섯 가지를 한 장에. 행복은 목적이 아니라 생존 도구, 강도보다 빈도, 결국 사람, 외향성, 비교.',
        keywords: '행복의 기원, 서은국, 행복의 기원 요약, 행복의 기원 줄거리, 행복이란, 행복해지는 법, 진화심리학 행복, 행복의 조건',
        h1: '🌱 행복의 기원이 말하는 것',
        sub: '서은국 · 다섯 가지로 정리',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/guide/">전체 목록</a> › 행복의 기원',
        body,
      }),
    });
  }

  // ---------- 2. 생존 도구 ----------
  {
    const url = '/happiness/survival/';
    const body = `
<div class="card">
  <p class="k">행복은 왜 있는가</p>
  <p style="margin:0;font-size:17px;font-weight:700;">기분이 좋아지는 것에는 이유가 있다</p>
</div>

<p>우리는 보통 행복을 <strong>목표</strong>로 둡니다. 열심히 살면 언젠가 도달하는 자리처럼요. 『행복의 기원』은 이 전제를 뒤집습니다.</p>
<p>출발점은 간단한 질문입니다. <strong>사람도 동물인데, 동물에게 쓸모없는 기능이 남아 있을 리가 있나?</strong> 다윈의 관점에서 보면 지금 우리에게 남아 있는 것은 대체로 살아남는 데 도움이 됐던 것들입니다. 행복이라는 느낌도 예외가 아니라는 겁니다.</p>

<h2>그래서 행복은 신호다</h2>
<p>이 관점에서 좋은 기분은 상(賞)이 아니라 <strong>안내등</strong>에 가깝습니다. 생존과 번식에 유리한 행동을 했을 때 켜지고, 그 행동을 다시 하게 만듭니다.</p>
<div class="tw"><table>
  <thead><tr><th>이럴 때 기분이 좋다</th><th>무엇에 도움이 되나</th></tr></thead>
  <tbody>
    <tr><td>배고플 때 먹는다</td><td>에너지를 채운다</td></tr>
    <tr><td>사람들 사이에 받아들여진다</td><td>혼자 떨어지지 않는다</td></tr>
    <tr><td>마음에 드는 사람과 가까워진다</td><td>짝을 찾는다</td></tr>
    <tr><td>위험이 지나갔다</td><td>안전을 확인한다</td></tr>
  </tbody>
</table></div>
<p>공통점이 있습니다. 전부 <strong>그때그때 다시 해야 하는 일</strong>입니다. 한 번 먹었다고 평생 배부르지 않듯이요. 그래서 그 신호도 한 번 켜지고 끝나는 게 아니라 <strong>껐다 켜졌다</strong>를 반복하도록 만들어져 있습니다.</p>

<h2>여기서 따라 나오는 위안</h2>
<p>책의 주장을 받아들이면 자연스럽게 나오는 결론이 하나 있습니다. <strong>지금 행복하지 않은 것이 실패의 증거가 아니라는 것</strong>입니다.</p>
<p>신호는 원래 꺼져 있는 시간이 더 깁니다. 계속 켜져 있으면 신호로서 쓸모가 없어지니까요. 늘 행복하지 않은 것은 고장이 아니라 설계에 가깝습니다.</p>
<p>그러니 "나는 왜 남들처럼 행복하지 않지"라는 질문은, 적어도 이 책의 틀 안에서는 질문 자체가 조금 어긋나 있습니다. 비교할 기준선이 애초에 그렇게 높지 않습니다.</p>

<h2>맘운자로는 이걸 이렇게 읽었습니다</h2>
<p>이 앱이 "행복해지세요"라고 말하지 않는 이유가 여기 있습니다. 맘운자로가 하는 일은 <strong>오늘 켜진 신호가 어떤 색인지 한 번 들여다보는 것</strong>까지입니다.</p>
<p>그래서 첫 화면이 "오늘 기분이 어때요"이고, 끝이 "오늘 할 수 있는 한 가지"입니다. 그 사이에 행복이라는 단어는 거의 나오지 않습니다.</p>
<p><a href="/happiness/frequency/">그런데 왜 작은 것이 더 중요한가 ›</a></p>

${NOTE}
${appCta('오늘 켜진 신호가 어떤 색인지만 확인하고 가도 충분합니다.')}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '『행복의 기원』은 행복을 인생의 목적이 아니라 생존을 돕기 위해 진화한 신호로 봅니다. '
          + '사람도 동물이므로 지금 남아 있는 기능은 대체로 살아남는 데 도움이 됐던 것이라는 다윈의 관점에서 출발합니다. '
          + '먹을 때, 사람들 사이에 받아들여질 때, 위험이 지나갔을 때 기분이 좋아지는 것은 그 행동을 다시 하게 만들기 위한 장치입니다. '
          + '이 신호는 반복해서 켜졌다 꺼지도록 만들어져 있으므로, 늘 행복하지 않은 것은 고장이 아니라 원래 그런 설계에 가깝습니다.',
        faq: [
          { q: '행복이 생존 도구라는 말이 왜 위안이 되나요?',
            a: '행복을 목표로 보면 행복하지 않은 상태가 실패처럼 느껴집니다. 반면 신호로 보면 꺼져 있는 시간이 긴 것이 정상입니다. '
               + '계속 켜져 있는 신호는 신호로서 쓸모가 없기 때문입니다. 지금 기분이 좋지 않은 것이 인생을 잘못 산 증거가 되지 않습니다.' },
          { q: '그럼 행복해지려고 노력할 필요가 없나요?',
            a: '그런 뜻은 아닙니다. 다만 노력의 방향이 달라집니다. 한 번에 크게 행복해지려 하기보다, '
               + '신호가 켜지기 쉬운 상황을 자주 만드는 쪽이 책의 논리에 더 맞습니다.' },
          { q: '이 책은 과학책인가요, 자기계발서인가요?',
            a: '심리학 교수가 쓴 책이고 진화심리학의 관점을 설명합니다. 다만 이 페이지는 책의 주장을 요약한 글일 뿐 '
               + '학술 자료가 아니며, 맘운자로의 콘텐츠도 의학적·심리학적 진단이 아닙니다.' },
        ],
        title: '행복은 목적이 아니라 생존 도구다 — 행복의 기원 | 맘운자로',
        desc: '『행복의 기원』이 말하는 가장 큰 뒤집기. 행복은 도달할 목적지가 아니라 생존에 유리한 행동을 반복하게 만드는 신호다.',
        keywords: '행복의 기원, 행복은 생존 도구, 행복이란 무엇인가, 진화심리학 행복, 서은국, 행복 목적, 행복하지 않아도 괜찮아',
        h1: '🧬 행복은 목적이 아니라 도구다',
        sub: '행복의 기원 · 첫 번째 뒤집기',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/happiness/">행복의 기원</a> › 생존 도구',
        body,
      }),
    });
  }

  // ---------- 3. 강도보다 빈도 ----------
  {
    const url = '/happiness/frequency/';
    const body = `
<div class="card">
  <p class="k">6장의 제목이 이렇습니다</p>
  <p style="margin:0;font-size:17px;font-weight:700;">행복은 아이스크림이다</p>
</div>

<p>아이스크림의 특징은 맛있다는 것이 아니라 <strong>녹는다</strong>는 것입니다. 『행복의 기원』이 행복을 아이스크림에 빗대는 이유가 여기 있습니다.</p>
<p>큰 기쁨도 녹습니다. 바라던 것을 손에 넣은 날의 기분은 생각보다 빨리 평소로 돌아옵니다. 그래서 책은 행복의 핵심을 <strong>기쁨의 강도가 아니라 빈도</strong>로 봅니다.</p>

<h2>강도와 빈도는 이렇게 다릅니다</h2>
<div class="tw"><table>
  <thead><tr><th></th><th>강도로 쌓기</th><th>빈도로 쌓기</th></tr></thead>
  <tbody>
    <tr><td>방식</td><td>큰 것 한 번</td><td>작은 것 여러 번</td></tr>
    <tr><td>예</td><td>해외여행, 합격, 큰 선물</td><td>좋아하는 커피, 짧은 산책, 아는 사람과의 점심</td></tr>
    <tr><td>준비</td><td>돈·시간·운이 모여야 한다</td><td>오늘 바로 가능하다</td></tr>
    <tr><td>지속</td><td>며칠 안에 평소로 돌아온다</td><td>짧게 끝나지만 다시 할 수 있다</td></tr>
    <tr><td>횟수</td><td>1년에 몇 번</td><td>하루에 여러 번</td></tr>
  </tbody>
</table></div>
<p>한 해를 통째로 놓고 보면 어느 쪽이 더 많은 시간을 차지하는지가 분명해집니다. 큰 사건은 1년에 몇 번이고, 작은 것은 매일 가능합니다.</p>

<h2>그래서 흔한 계획이 자주 실패합니다</h2>
<p>"이번 프로젝트만 끝나면", "돈을 좀 모으면", "이사 가면" — 이런 계획의 공통점은 <strong>행복을 한 번에 크게 받으려는 구조</strong>라는 점입니다. 도착하면 기분이 좋아지는 것은 맞지만, 그 좋음은 아이스크림처럼 녹습니다. 그러면 다음 목적지를 다시 세우게 됩니다.</p>
<p>책의 틀에서 보면 이건 의지가 약해서 생기는 일이 아니라 <strong>구조의 문제</strong>입니다. 강도로만 채우려 하면 늘 다음 것이 필요해집니다.</p>

<h2>오늘 안에 들어가는 작은 것</h2>
<p>빈도로 바꾸려면 "오늘 할 수 있는 것"이어야 합니다. 준비가 필요한 건 빈도가 될 수 없습니다.</p>
<div class="tw"><table>
  <thead><tr><th>언제</th><th>해볼 것</th><th>걸리는 시간</th></tr></thead>
  <tbody>
    <tr><td>아침</td><td>좋아하는 걸 하나 챙겨 나가기</td><td>1분</td></tr>
    <tr><td>오전</td><td>창밖을 한 번 보기</td><td>10초</td></tr>
    <tr><td>점심</td><td>혼자 먹지 않는 날을 하나 만들기</td><td>그날 한 끼</td></tr>
    <tr><td>오후</td><td>건물 밖으로 나가 한 바퀴</td><td>5분</td></tr>
    <tr><td>저녁</td><td>연락이 뜸했던 사람에게 한 줄</td><td>30초</td></tr>
    <tr><td>자기 전</td><td>오늘 괜찮았던 순간 하나만 떠올리기</td><td>1분</td></tr>
  </tbody>
</table></div>
<p>하나하나는 시시합니다. 그게 핵심입니다. 시시해야 내일도 할 수 있습니다.</p>

<h2>맘운자로는 이걸 이렇게 읽었습니다</h2>
<p>이 앱이 하루에 1분짜리인 이유입니다. 맘운자로는 큰 깨달음을 주지 않습니다. 오늘 기분 하나 고르고, 처방 하나 받고, 주사 한 대 놓고 끝납니다. <strong>30초면 끝나는 것이 설계상 의도</strong>입니다.</p>
<p>길게 붙잡아 두면 빈도가 될 수 없기 때문입니다.</p>
<p><a href="/happiness/today/">오늘 할 수 있는 것 더 보기 ›</a></p>

${NOTE}
${appCta('오늘 기분 하나만 고르고 나가도 됩니다. 30초면 끝납니다.')}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '『행복의 기원』은 행복을 기쁨의 강도가 아니라 빈도로 봅니다. 6장 제목이 "행복은 아이스크림이다"인 것처럼, '
          + '큰 기쁨도 금세 녹아 평소로 돌아오기 때문입니다. 해외여행이나 합격 같은 큰 사건은 1년에 몇 번뿐이지만 '
          + '좋아하는 커피, 짧은 산책, 아는 사람과의 점심 같은 작은 즐거움은 매일 가능합니다. '
          + '그래서 "이것만 끝나면 행복해질 것"이라는 계획은 구조상 늘 다음 목적지를 필요로 하게 됩니다.',
        faq: [
          { q: '행복은 강도가 아니라 빈도라는 말이 무슨 뜻인가요?',
            a: '한 번의 큰 기쁨보다 작은 즐거움이 얼마나 자주 반복되는지가 더 중요하다는 뜻입니다. '
               + '큰 기쁨으로 올라간 기분은 비교적 빨리 평소 수준으로 돌아오는 반면, 작은 즐거움은 매일 다시 만들 수 있기 때문입니다.' },
          { q: '왜 "행복은 아이스크림이다"라고 하나요?',
            a: '아이스크림의 특징이 맛있다는 것보다 녹는다는 데 있기 때문입니다. 행복도 쥐고 있을 수 있는 것이 아니라 '
               + '금세 사라지는 것이라는 비유입니다. 사라지는 것을 모아두려 하지 말고 자주 만들라는 쪽으로 이어집니다.' },
          { q: '큰 목표를 세우면 안 되나요?',
            a: '목표를 세우지 말라는 뜻은 아닙니다. 다만 행복을 전부 그 목표에 걸어두면, 도착한 뒤에 기분이 돌아왔을 때 '
               + '다음 목표가 또 필요해집니다. 목표는 목표대로 두고, 오늘 안에 들어가는 작은 것을 따로 챙기는 쪽이 낫습니다.' },
        ],
        title: '행복은 강도가 아니라 빈도다 — 행복은 아이스크림이다 | 맘운자로',
        desc: '『행복의 기원』 6장이 말하는 것. 큰 기쁨은 녹는다. 하루 안에 들어가는 작은 즐거움 여섯 가지와 그게 왜 더 센지.',
        keywords: '행복은 빈도, 행복 강도 빈도, 행복은 아이스크림이다, 행복의 기원 6장, 소소한 행복, 작은 행복, 서은국, 행복해지는 법',
        h1: '🍦 행복은 녹는다',
        sub: '강도가 아니라 빈도 · 행복의 기원 6장',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/happiness/">행복의 기원</a> › 강도보다 빈도',
        body,
      }),
    });
  }

  // ---------- 4. 결국 사람 ----------
  {
    const url = '/happiness/people/';
    const body = `
<div class="card">
  <p class="k">행복을 사진 한 장으로 찍는다면</p>
  <p style="margin:0;font-size:17px;font-weight:700;">좋아하는 사람과 밥을 먹는 장면</p>
</div>

<p>『행복의 기원』이 행복을 한 장면으로 요약할 때 드는 그림입니다. 거창한 성취도, 풍경도 아니고 <strong>좋아하는 사람과 음식을 같이 먹는 장면</strong>입니다.</p>
<p>앞 장의 논리를 이어 보면 이유가 보입니다. 행복이 생존을 돕는 신호라면, 사람에게 가장 중요한 생존 조건은 <strong>혼자 떨어지지 않는 것</strong>이었습니다. 무리에서 떨어진 개체는 오래 버티지 못했으니까요.</p>

<h2>왜 하필 사람인가</h2>
<div class="tw"><table>
  <thead><tr><th>조건</th><th>혼자일 때</th><th>같이일 때</th></tr></thead>
  <tbody>
    <tr><td>먹는 일</td><td>끼니를 때운다</td><td>식사가 된다</td></tr>
    <tr><td>힘든 일</td><td>혼자 삼킨다</td><td>나눠서 가벼워진다</td></tr>
    <tr><td>좋은 일</td><td>금세 지나간다</td><td>말하면서 한 번 더 겪는다</td></tr>
    <tr><td>위험</td><td>전부 내가 감당한다</td><td>누군가 알아챈다</td></tr>
  </tbody>
</table></div>
<p>같은 하루라도 사람이 끼면 신호가 더 자주 켜집니다. 앞 장에서 말한 <a href="/happiness/frequency/">빈도</a>가 여기서 올라갑니다.</p>

<h2>그런데 아무나가 아닙니다</h2>
<p>여기서 흔한 오해가 생깁니다. "사람을 많이 만나면 행복해진다"로 읽는 것입니다. 책이 드는 장면은 <strong>좋아하는</strong> 사람입니다. 불편한 자리에 오래 앉아 있는 것은 사람을 만난 것이지만 그 신호를 켜지 못합니다.</p>
<p>오히려 그런 자리는 <a href="/happiness/comparison/">비교</a>가 시작되는 자리라서 반대로 가기 쉽습니다.</p>

<h2>맘운자로는 이걸 이렇게 읽었습니다</h2>
<p>맘운자로에서 처방을 받으면 마지막에 <strong>친구에게 주사를 보낼 수 있습니다</strong>. 이게 공유 기능으로 붙어 있는 게 아니라 흐름의 끝에 있는 이유가 이 장과 같습니다. 혼자 보고 닫는 것보다 한 사람에게 건네는 쪽이 신호가 한 번 더 켜지기 때문입니다.</p>
<p>관계 쪽 콘텐츠도 같은 자리에 있습니다.</p>
<div class="tw"><table>
  <thead><tr><th>무엇</th><th>어디서</th></tr></thead>
  <tbody>
    <tr><td>둘이 어떤 관계인지</td><td><a href="/match/">궁합 보는 법</a></td></tr>
    <tr><td>상대 마음이 궁금할 때</td><td>앱의 연애센터 · 호감지수</td></tr>
    <tr><td>사람 때문에 지친 날</td><td><a href="/guide/">감정별 처방</a></td></tr>
  </tbody>
</table></div>

${NOTE}
${appCta('처방 하나를 받고 한 사람에게 보내보세요. 받는 쪽은 아무것도 설치하지 않아도 열립니다.')}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '『행복의 기원』은 행복을 한 장면으로 요약하면 좋아하는 사람과 음식을 함께 먹는 그림이라고 말합니다. '
          + '행복이 생존을 돕는 신호라면 사람에게 가장 중요한 생존 조건이 무리에서 떨어지지 않는 것이었기 때문입니다. '
          + '다만 사람을 많이 만나는 것과는 다릅니다. 불편한 자리는 사람을 만난 것이지만 그 신호를 켜지 못하고, '
          + '오히려 비교가 시작되는 자리가 되기 쉽습니다.',
        faq: [
          { q: '사람을 많이 만나면 행복해지나요?',
            a: '숫자의 문제가 아닙니다. 책이 드는 장면은 좋아하는 사람과 함께 있는 자리입니다. '
               + '불편한 모임에 오래 앉아 있는 것은 사람을 만난 것이지만 기분을 올려주지는 않고, 비교가 시작되기 쉬운 자리가 됩니다.' },
          { q: '내향적인 사람은 어떻게 해야 하나요?',
            a: '많은 사람을 만나라는 뜻이 아니라 가까운 사람과 보내는 시간을 챙기라는 쪽에 가깝습니다. '
               + '한 사람과의 짧은 점심도 같은 자리에 들어갑니다. 기질과 행복의 관계는 따로 정리해 두었습니다.' },
          { q: '혼자 있는 시간은 나쁜 건가요?',
            a: '아닙니다. 혼자 있는 시간이 필요할 때가 있고, 억지로 자리를 만드는 것은 오히려 반대로 갑니다. '
               + '다만 혼자 있는 날이 계속 이어지고 있다면 그건 알아챌 만한 신호입니다.' },
        ],
        title: '행복한 장면에는 사람이 있다 — 좋아하는 사람과 먹는 밥 | 맘운자로',
        desc: '『행복의 기원』이 행복을 사진 한 장으로 찍는다면. 왜 하필 사람인지, 그런데 왜 아무나는 아닌지.',
        keywords: '행복의 기원, 행복 인간관계, 좋아하는 사람과 밥, 행복의 조건 관계, 서은국, 외로움, 관계 행복',
        h1: '🍚 행복한 장면에는 사람이 있다',
        sub: '행복의 기원 · 관계',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/happiness/">행복의 기원</a> › 결국 사람',
        body,
      }),
    });
  }

  // ---------- 5. 외향성 ----------
  {
    const url = '/happiness/extraversion/';
    const body = `
<div class="card">
  <p class="k">기질이 행복에 얼마나 관여하나</p>
  <p style="margin:0;font-size:17px;font-weight:700;">외향성이 가장 가깝게 간다</p>
</div>

<p>『행복의 기원』에서 가장 불편하게 읽히는 대목일 수 있습니다. 행복의 정도를 가르는 데 소득이나 조건보다 <strong>타고난 기질</strong>, 그중에서도 외향성이 크게 관여한다는 이야기입니다.</p>

<h2>먼저 오해를 치워야 합니다</h2>
<div class="tw"><table>
  <thead><tr><th>이렇게 읽기 쉽다</th><th>실제로는</th></tr></thead>
  <tbody>
    <tr><td>내향인은 불행하다</td><td>평균의 이야기지 개인의 판정이 아니다</td></tr>
    <tr><td>성격을 바꿔야 한다</td><td>기질은 바꾸기 어렵고, 바꿀 필요도 없다</td></tr>
    <tr><td>외향인은 늘 행복하다</td><td>외향인도 똑같이 힘든 날이 있다</td></tr>
    <tr><td>노력은 소용없다</td><td>기질이 전부를 정하는 것은 아니다</td></tr>
  </tbody>
</table></div>
<p><strong>상관이 높다는 말은 평균적으로 그렇다는 뜻</strong>이지, 내향적인 사람이 행복할 수 없다는 뜻이 아닙니다. 키와 농구 실력의 상관이 높다고 해서 작은 사람이 농구를 못 하는 게 아닌 것과 같습니다.</p>

<h2>왜 외향성인가 — 앞 장들과 이어집니다</h2>
<p>외향성이 행복에 유리하게 작용하는 이유를 책의 틀로 설명하면 단순합니다. <a href="/happiness/people/">행복한 장면에는 사람이 있고</a>, <a href="/happiness/frequency/">행복은 빈도</a>인데, 외향적인 기질은 <strong>사람과 마주치는 상황을 더 자주 만듭니다</strong>.</p>
<p>즉 외향성 자체가 행복을 만드는 게 아니라, 신호가 켜질 자리에 더 자주 가게 만드는 쪽에 가깝습니다. 그렇게 보면 내향적인 사람에게도 길이 남습니다. <strong>자리를 만드는 방식만 다르면 됩니다.</strong></p>

<h2>내향적인 사람의 빈도 만들기</h2>
<div class="tw"><table>
  <thead><tr><th>외향 쪽 방식</th><th>같은 효과를 내는 다른 방식</th></tr></thead>
  <tbody>
    <tr><td>여러 명이 모이는 자리</td><td>한 사람과의 점심</td></tr>
    <tr><td>처음 보는 사람과 말 트기</td><td>이미 아는 사람에게 짧은 연락</td></tr>
    <tr><td>긴 모임</td><td>짧고 확실하게 끝나는 약속</td></tr>
    <tr><td>즉흥적인 약속</td><td>미리 정해 둔 반복되는 약속</td></tr>
  </tbody>
</table></div>
<p>핵심은 사람 수가 아니라 <strong>그 자리가 나에게 편한가</strong>입니다. 불편한 자리를 늘리면 빈도는 올라가도 신호는 안 켜집니다.</p>

<h2>맘운자로는 이걸 이렇게 읽었습니다</h2>
<p>맘운자로의 공유가 "여러 사람에게 퍼뜨리기"가 아니라 <strong>한 사람에게 보내기</strong>인 이유입니다. 내향적인 사람이 부담 없이 쓸 수 있는 크기로 맞춰 뒀습니다. 링크 하나 보내는 것으로 끝나고, 받는 쪽도 설치가 필요 없습니다.</p>
<p>성향이 궁금하다면 앱에 간이 검사가 있습니다 — <a href="/mbti/">MBTI 16유형</a>. 다만 이건 공식 MBTI® 검사가 아니고, 재미로 보는 쪽입니다.</p>

${NOTE}
${appCta('부담되는 자리 말고, 링크 하나 보내는 것부터 해도 됩니다.')}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '『행복의 기원』은 행복의 정도를 가르는 데 타고난 기질, 특히 외향성이 크게 관여한다고 설명합니다. '
          + '다만 이것은 평균의 이야기지 내향적인 사람은 행복할 수 없다는 뜻이 아닙니다. '
          + '외향성이 유리한 이유는 사람과 마주치는 상황을 더 자주 만들기 때문이므로, '
          + '내향적인 사람도 한 사람과의 점심이나 짧고 확실하게 끝나는 약속처럼 자기에게 편한 방식으로 같은 자리를 만들 수 있습니다.',
        faq: [
          { q: '내향적이면 행복하기 어려운가요?',
            a: '아닙니다. 상관이 높다는 것은 평균의 이야기지 개인에 대한 판정이 아닙니다. '
               + '외향성이 유리하게 작용하는 이유도 성격 자체가 아니라 사람과 마주치는 상황을 더 자주 만들기 때문이므로, '
               + '내향적인 사람은 자기에게 편한 방식으로 그 자리를 만들면 됩니다.' },
          { q: '성격을 외향적으로 바꾸면 되나요?',
            a: '기질은 바꾸기 어렵고 굳이 바꿀 필요도 없습니다. 억지로 많은 사람을 만나면 자리는 늘어도 '
               + '그 자리가 불편하면 기분은 올라가지 않습니다. 사람 수보다 그 자리가 편한지가 더 중요합니다.' },
          { q: 'MBTI의 E/I와 같은 건가요?',
            a: '완전히 같은 개념은 아닙니다. 심리학에서 말하는 외향성은 더 넓은 성격 특질이고, MBTI의 E/I는 그중 일부를 '
               + '네 축 중 하나로 나눈 것입니다. 맘운자로의 MBTI는 간이 검사이며 공식 MBTI® 검사가 아닙니다.' },
        ],
        title: '외향성과 행복 — 내향적이면 불행한가 | 맘운자로',
        desc: '『행복의 기원』에서 가장 불편하게 읽히는 대목. 외향성이 행복과 가깝게 가는 이유와, 그게 내향인에게 무슨 뜻인지.',
        keywords: '외향성 행복, 내향인 행복, 행복의 기원 외향성, 성격과 행복, 서은국, MBTI 행복, 내향적인 사람',
        h1: '🫧 외향성과 행복',
        sub: '내향적이면 불행한가 · 행복의 기원',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/happiness/">행복의 기원</a> › 외향성',
        body,
      }),
    });
  }

  // ---------- 6. 비교 ----------
  {
    const url = '/happiness/comparison/';
    const body = `
<div class="card">
  <p class="k">같은 조건인데 왜 더 힘든가</p>
  <p style="margin:0;font-size:17px;font-weight:700;">옆을 보기 시작하면 내 것이 작아진다</p>
</div>

<p>『행복의 기원』은 한국에서 행복이 유독 어려운 이유를 문화에서 찾습니다. 집단주의와 물질주의, 그리고 <strong>남을 지나치게 의식하는 습관</strong>입니다.</p>
<p>이건 개인의 성격 문제가 아니라 <strong>자라면서 배운 기본값</strong>에 가깝습니다. 어릴 때부터 "남들은 어떻게 하는지"가 판단의 기준으로 들어오면, 어른이 되어서도 내 기분을 남의 자리에 비춰 보게 됩니다.</p>

<h2>비교는 조건을 바꾸지 않고 기분만 바꿉니다</h2>
<div class="tw"><table>
  <thead><tr><th>상황</th><th>혼자 볼 때</th><th>옆을 보고 난 뒤</th></tr></thead>
  <tbody>
    <tr><td>월급이 조금 올랐다</td><td>기분 좋다</td><td>옆자리는 더 올랐다</td></tr>
    <tr><td>작은 집으로 이사했다</td><td>내 공간이 생겼다</td><td>남들은 더 넓다</td></tr>
    <tr><td>오랜만에 쉬었다</td><td>푹 쉬었다</td><td>남들은 여행을 갔다</td></tr>
    <tr><td>아이가 평범하게 지낸다</td><td>다행이다</td><td>누구는 뭘 더 한다더라</td></tr>
  </tbody>
</table></div>
<p>왼쪽과 오른쪽의 <strong>실제 조건은 똑같습니다</strong>. 달라진 것은 옆을 봤다는 것뿐인데 기분은 반대가 됩니다.</p>

<h2>SNS가 이걸 세게 만듭니다</h2>
<p>예전에는 비교 대상이 옆자리 몇 명이었습니다. 지금은 화면을 내릴 때마다 <strong>남의 가장 좋은 순간만 모아서</strong> 보게 됩니다. 내 평범한 하루와 남의 편집된 하이라이트를 나란히 놓으면 결과는 정해져 있습니다.</p>
<p>이건 의지로 버티는 문제가 아니라 노출의 문제에 가깝습니다. 덜 보는 쪽이 확실합니다.</p>

<h2>해볼 수 있는 것</h2>
<div class="tw"><table>
  <thead><tr><th>할 것</th><th>왜</th></tr></thead>
  <tbody>
    <tr><td>비교가 심해지는 계정만 조용히 숨기기</td><td>끊는 것보다 쉽고 티도 안 난다</td></tr>
    <tr><td>남과 비교하지 말고 지난달의 나와 비교하기</td><td>기준을 내 안으로 옮긴다</td></tr>
    <tr><td>좋았던 순간을 그날 바로 적어두기</td><td>나중에 비교당하지 않게 보관한다</td></tr>
    <tr><td>자랑하지 않아도 되는 사람 한 명 만들기</td><td><a href="/happiness/people/">관계</a>는 늘리되 비교는 뺀다</td></tr>
  </tbody>
</table></div>

<h2>맘운자로는 이걸 이렇게 읽었습니다</h2>
<p>맘운자로에 <strong>점수도, 순위도, 친구 목록도 없습니다.</strong> 오늘 몇 번 주사를 놓았는지 남과 견주는 화면이 없고, 누가 더 꾸준한지 보여주는 자리도 없습니다.</p>
<p>기록은 전부 <strong>내 휴대폰 안에만</strong> 저장되고 서버로 가지 않습니다. 비교할 상대가 생기지 않도록 아예 만들지 않았습니다.</p>
<p>기록 탭에서 보는 것도 남이 아니라 <strong>지난달의 나</strong>입니다.</p>

${NOTE}
${appCta('남과 견주는 화면은 없습니다. 오늘의 나만 봅니다.')}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '『행복의 기원』은 한국에서 행복이 어려운 이유로 집단주의와 물질주의, 남을 지나치게 의식하는 습관을 듭니다. '
          + '비교는 실제 조건을 전혀 바꾸지 않으면서 기분만 바꿉니다. 월급이 올라도 옆자리가 더 올랐다는 것을 알면 '
          + '같은 조건이 반대 기분이 됩니다. SNS는 내 평범한 하루를 남의 편집된 하이라이트와 나란히 놓기 때문에 이 효과를 더 세게 만듭니다. '
          + '비교가 심해지는 계정을 숨기고 기준을 지난달의 나로 옮기는 것이 현실적인 대응입니다.',
        faq: [
          { q: '왜 한국에서 행복하기가 더 어렵다고 하나요?',
            a: '책은 문화를 원인으로 봅니다. 집단주의와 물질주의, 남을 지나치게 의식하는 습관이 겹치면 '
               + '같은 조건에서도 자기 몫이 작아 보이게 됩니다. 개인의 성격 문제라기보다 자라면서 배운 기본값에 가깝습니다.' },
          { q: 'SNS를 끊어야 하나요?',
            a: '끊는 것보다 비교가 심해지는 계정만 숨기는 쪽이 현실적입니다. 알림을 끄거나 피드에서 잠시 내리는 것만으로도 '
               + '하루에 보는 횟수가 크게 줄어듭니다. 의지로 버티는 것보다 노출을 줄이는 쪽이 확실합니다.' },
          { q: '비교를 아예 안 할 수는 없지 않나요?',
            a: '없앨 수는 없습니다. 다만 비교 대상을 바꿀 수는 있습니다. 남 대신 지난달의 나와 비교하면 '
               + '기준이 내 안으로 들어와서 조건이 같아도 기분이 달라집니다.' },
        ],
        title: '비교가 행복을 깎는다 — 한국에서 행복이 어려운 이유 | 맘운자로',
        desc: '『행복의 기원』이 든 문화 이야기. 비교는 조건을 바꾸지 않고 기분만 바꾼다. SNS가 그걸 세게 만드는 이유와 해볼 것 네 가지.',
        keywords: '비교 행복, 한국인 행복, 행복의 기원 한국, SNS 비교, 상대적 박탈감, 남과 비교, 서은국, 행복지수',
        h1: '🪞 비교가 깎는다',
        sub: '한국에서 행복이 어려운 이유 · 행복의 기원',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/happiness/">행복의 기원</a> › 비교',
        body,
      }),
    });
  }

  // ---------- 7. 오늘 할 것 ----------
  {
    const url = '/happiness/today/';
    const emoList = Object.keys(S).slice(0, 8);
    const body = `
<div class="card">
  <p class="k">책을 덮고 나면 남는 질문</p>
  <p style="margin:0;font-size:17px;font-weight:700;">그래서 오늘 뭘 하면 되나</p>
</div>

<p>앞의 다섯 장을 한 문장으로 줄이면 이렇게 됩니다. <strong>작은 것을 자주, 되도록 사람과, 남과 견주지 않고.</strong></p>
<p>이 장은 거기서 실제로 따라 나오는 것만 모았습니다. 새로운 주장이 아니라 앞 장들의 결과입니다.</p>

<h2>오늘 안에 들어가는 것</h2>
<div class="tw"><table>
  <thead><tr><th>어느 장에서</th><th>오늘 할 것</th><th>조건</th></tr></thead>
  <tbody>
    <tr><td><a href="/happiness/frequency/">빈도</a></td><td>좋아하는 것을 하나 챙긴다</td><td>준비가 필요 없을 것</td></tr>
    <tr><td><a href="/happiness/people/">사람</a></td><td>한 사람에게 한 줄 보낸다</td><td>용건이 없어도 된다</td></tr>
    <tr><td><a href="/happiness/comparison/">비교</a></td><td>마음 불편해지는 계정 하나를 숨긴다</td><td>끊지 않아도 된다</td></tr>
    <tr><td><a href="/happiness/extraversion/">기질</a></td><td>부담 안 되는 크기로 줄인다</td><td>여러 명 말고 한 명</td></tr>
    <tr><td><a href="/happiness/survival/">도구</a></td><td>오늘 기분을 판정하지 않는다</td><td>나쁜 날도 정상이다</td></tr>
  </tbody>
</table></div>
<p>다섯 개를 다 하지 않아도 됩니다. <strong>하나면 됩니다.</strong> 여러 개를 계획으로 묶는 순간 그건 다시 "큰 것 한 번"이 됩니다.</p>

<h2>안 되는 날을 위한 것</h2>
<p>기분이 바닥인 날에는 위의 것들도 무겁습니다. 그런 날의 기준은 더 낮아야 합니다.</p>
<div class="tw"><table>
  <thead><tr><th>상태</th><th>오늘의 전부</th></tr></thead>
  <tbody>
    <tr><td>아무것도 하기 싫다</td><td>물 한 잔, 창문 열기</td></tr>
    <tr><td>사람이 부담스럽다</td><td>굳이 안 만나도 된다. 내일 하면 된다</td></tr>
    <tr><td>잠이 안 온다</td><td>잘 자려고 애쓰지 않는다. 누워 있는 것도 쉬는 것이다</td></tr>
    <tr><td>계속 울적하다</td><td>이유를 찾지 않는다. 이유 없이도 그럴 수 있다</td></tr>
  </tbody>
</table></div>
<p>이 표가 중요한 이유가 있습니다. 행복을 다룬 글들이 자주 하는 실수가 <strong>힘든 사람에게 숙제를 하나 더 주는 것</strong>이기 때문입니다. 안 되는 날에는 안 해도 됩니다.</p>

<h2>지금 기분이 어느 쪽인지부터</h2>
<p>뭘 할지는 지금 기분에 따라 다릅니다. 맘운자로는 거기서 시작합니다 — 감정을 하나 고르면 그 마음에 맞는 처방이 나옵니다.</p>
<div class="grid">${emoList.map((k) => `<a href="/emotion/${k}/">${esc(S[k].emoji)} ${esc(S[k].label)}</a>`).join('')}</div>
<p><a href="/guide/">감정 ${Object.keys(S).length}가지 전체 보기 ›</a></p>

${NOTE}
${appCta('오늘 기분 하나 고르고, 처방 하나 받고, 주사 한 대 놓고 끝납니다.')}`;

    pages.push({
      url,
      html: shell({
        url,
        answer: '『행복의 기원』의 주장에서 실제로 따라 나오는 것은 작은 것을 자주, 되도록 사람과, 남과 견주지 않고 하는 것입니다. '
          + '오늘 할 수 있는 것은 좋아하는 것 하나 챙기기, 한 사람에게 한 줄 보내기, 비교가 심해지는 계정 하나 숨기기, '
          + '부담되지 않는 크기로 줄이기, 오늘 기분을 판정하지 않기입니다. 다섯 개를 다 할 필요는 없고 하나면 됩니다. '
          + '기분이 바닥인 날에는 물 한 잔과 창문 열기만으로도 충분합니다.',
        faq: [
          { q: '행복해지려면 오늘 뭘 하면 되나요?',
            a: '하나만 고르는 것이 좋습니다. 좋아하는 것 하나 챙기기, 한 사람에게 한 줄 보내기, '
               + '비교가 심해지는 계정 하나 숨기기 중 아무거나요. 여러 개를 계획으로 묶으면 그건 다시 한 번에 크게 하는 일이 됩니다.' },
          { q: '기분이 너무 안 좋은 날에도 해야 하나요?',
            a: '안 해도 됩니다. 그런 날의 기준은 물 한 잔, 창문 열기 정도면 충분합니다. '
               + '힘든 사람에게 숙제를 하나 더 주는 것이 행복에 대한 글들이 가장 자주 하는 실수입니다.' },
          { q: '울적한 이유를 찾아야 하나요?',
            a: '꼭 그래야 하는 건 아닙니다. 이유 없이 기분이 가라앉는 날이 있고, 이유를 찾는 일 자체가 '
               + '더 힘들게 만들기도 합니다. 이유를 못 찾았다고 해서 잘못된 것은 아닙니다.' },
        ],
        title: '그래서 오늘 뭘 하나 — 행복의 기원에서 따라 나오는 것 | 맘운자로',
        desc: '작은 것을 자주, 되도록 사람과, 남과 견주지 않고. 오늘 안에 들어가는 다섯 가지와, 아무것도 안 되는 날을 위한 표.',
        keywords: '행복해지는 법, 오늘 할 일, 기분 전환, 행복의 기원 실천, 소소한 행복, 우울할 때, 작은 행복 만들기',
        h1: '🌤️ 그래서 오늘 뭘 하나',
        sub: '행복의 기원 · 실천편',
        breadcrumb: '<a href="/">맘운자로</a> › <a href="/happiness/">행복의 기원</a> › 오늘 할 것',
        body,
      }),
    });
  }
}

function indexPage(M, T, Z, S) {
  const url = '/guide/';
  const slug = (c) => c.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const body = `
<p>맘운자로가 다루는 내용을 한곳에 모았습니다. 전부 앱에서 무료로 직접 볼 수 있습니다.</p>
<p class="sub">이름이 낯설다면 — <strong>맘운자로</strong>는 <strong>마운자로</strong>에서 따온 말장난입니다.
몸에 놓는 주사가 아니라 <strong>마음에 놓는 주사</strong>라는 뜻이에요. 의약품과는 아무 관계가 없습니다.</p>

<h2>감정 ${Object.keys(S).length}가지</h2>
<p>맘운자로의 출발점입니다. 오늘 기분을 하나 고르면 그 마음에 맞는 처방이 나옵니다.</p>
<div class="grid">${Object.keys(S).map((k) => `<a href="/emotion/${k}/">${esc(S[k].emoji)} ${esc(S[k].label)}</a>`).join('')}</div>

<h2>MBTI 16유형</h2>
<div class="grid">${Object.keys(M.MBTI_TYPES).map((k) => `<a href="/mbti/${k.toLowerCase()}/">${esc(k)} ${esc(M.MBTI_TYPES[k].name)}</a>`).join('')}</div>

<h2>타로 메이저 아르카나 ${T.TAROT_MAJOR.length}장</h2>
<div class="grid">${T.TAROT_MAJOR.map((c) => `<a href="/tarot/${slug(c)}/">${esc(c.name)}</a>`).join('')}</div>

<h2>별자리 12</h2>
<div class="grid">${Z.ZODIAC_SIGNS.map((s) => `<a href="/zodiac/${s.key}/">${esc(s.emoji)} ${esc(s.name)}</a>`).join('')}</div>

<h2>띠 12</h2>
<div class="grid">${Z.CHINESE_ZODIAC.map((z) => `<a href="/animal/${z.key}/">${esc(z.emoji)} ${esc(z.name)}</a>`).join('')}</div>

<h2>육십갑자 60가지</h2>
<p class="sub">간지로 출생연도를 찾습니다. 갑자년부터 계해년까지, 각각 몇 년생인지와 나이까지.</p>
<p><a href="/ganji/">육십갑자 전체 보기 ›</a></p>

<h2>행복의 기원 읽기 7장</h2>
<p class="sub">서은국 『행복의 기원』이 말하는 것을 정리하고, 맘운자로가 그걸 어떻게 읽었는지 덧붙였습니다.</p>
<div class="grid">
  <a href="/happiness/">🌱 다섯 가지 정리</a>
  <a href="/happiness/survival/">🧬 목적이 아니라 도구</a>
  <a href="/happiness/frequency/">🍦 강도보다 빈도</a>
  <a href="/happiness/people/">🍚 결국 사람</a>
  <a href="/happiness/extraversion/">🫧 외향성</a>
  <a href="/happiness/comparison/">🪞 비교</a>
  <a href="/happiness/today/">🌤️ 오늘 할 것</a>
</div>`;

  const answer = '맘운자로는 오늘의 감정을 고르면 그에 맞는 마음 처방을 주는 무료 한국어 웹앱입니다. '
    + '이름은 다이어트 주사 마운자로에서 따온 말장난으로, 몸이 아니라 마음에 놓는 주사라는 뜻이며 의약품과는 아무 관계가 없습니다. '
    + `타로 메이저 아르카나 ${T.TAROT_MAJOR.length}장, 사주 기반 오늘의 맘운, MBTI ${Object.keys(M.MBTI_TYPES).length}유형과 궁합, `
    + `별자리 ${Z.ZODIAC_SIGNS.length}개와 띠 ${Z.CHINESE_ZODIAC.length}개의 운세·궁합을 설치나 가입 없이 브라우저에서 바로 볼 수 있습니다.`;

  const faq = [
    { q: '맘운자로는 어떤 앱인가요?',
      a: '오늘의 감정을 고르면 그 마음에 맞는 처방을 주고, 휴대폰을 살짝 찌르는 동작으로 마음에 주사를 놓는 무료 웹앱입니다. '
         + '운 → 마음 → 처방 → 주사 네 단계로 이어지고, 타로·사주·MBTI·별자리·띠는 그 오늘의 맘운을 풍부하게 만드는 재료로 들어가 있습니다.' },
    { q: '맘운자로와 마운자로(Mounjaro)는 관계가 있나요?',
      a: '없습니다. 이름만 빌려온 말장난입니다. 마운자로는 몸에 놓는 주사지만 맘운자로는 마음에 놓는 주사라는 뜻이고, '
         + '의약품·제약회사와는 아무 관련이 없습니다. 앱 안의 처방도 의학적·심리학적 진단이 아니라 재미로 보는 콘텐츠입니다.' },
    { q: '맘운자로는 무료인가요? 가입이 필요한가요?',
      a: '전부 무료이고 회원가입도 로그인도 없습니다. 앱 스토어에서 받을 필요 없이 브라우저에서 바로 열리고, '
         + '기록은 서버가 아니라 내 휴대폰 안에만 저장됩니다. 홈 화면에 추가하면 앱처럼 쓸 수 있습니다.' },
    { q: '사주나 운세를 보려면 태어난 시간을 알아야 하나요?',
      a: '몰라도 됩니다. 생년월일만 한 번 넣으면 사주 네 기둥 중 시주를 뺀 나머지로 오늘의 맘운, 별자리, 띠가 모두 계산됩니다. '
         + '태어난 시간을 알면 더 정확해지지만 필수는 아닙니다.' },
    { q: '다른 운세 앱과 뭐가 다른가요?',
      a: '운세를 보여주고 끝내지 않는다는 점이 다릅니다. 맘운자로의 모든 콘텐츠는 마지막에 오늘 실제로 해볼 수 있는 한 가지, '
         + '즉 마음 처방으로 이어지고, 그 처방을 친구에게 주사로 보낼 수도 있습니다.' },
  ];

  pages.push({
    url,
    html: shell({
      url,
      answer,
      faq,
      title: '오늘의 마음 타로 · MBTI · 별자리 · 띠 전체 목록 | 맘운자로',
      desc: '오늘의 마음을 타로로 읽어보세요. MBTI 16유형, 타로 메이저 아르카나, 별자리 12, 띠 12 전체 목록. 전부 무료입니다. 맘운자로는 마운자로에서 따온 말장난이에요.',
      keywords: '오늘의 마음 타로, 오늘의마음타로, 맘운자로, 마운자로 패러디, 무료 타로, MBTI 테스트, 별자리 운세, 띠별 운세, 무료 운세, 타로카드 의미',
      h1: '전체 목록',
      sub: 'MBTI · 타로 · 별자리 · 띠',
      breadcrumb: '<a href="/">맘운자로</a> › 전체 목록',
      body,
    }),
  });
}

// ---------- llms.txt ----------
// LLM에게 "이 사이트가 무엇이고 어디에 무엇이 있는지"를 한 파일로 알려주는 관례
// (https://llmstxt.org). 사이트맵은 주소만 나열하지만 이건 사람이 읽는 말로 설명한다.
//
// 왜 필요한가: 맘운자로는 SPA라서 홈의 정적 텍스트가 버튼 라벨뿐이다. AI 크롤러는
// 대부분 JS를 실행하지 않으므로, 홈만 보고 가면 "이 앱이 뭐 하는 건지" 알 수 없다.
// 생성 페이지 63장이 그 내용을 들고 있지만 거기까지 가 주리란 보장이 없다.
// llms.txt는 첫 1KB 안에 정체를 밝혀 그 간극을 메운다.
//
// 사이트맵과 마찬가지로 페이지 목록에서 자동 생성한다. 손으로 관리하면 반드시 어긋난다.
function buildLlmsTxt(M, T, Z, S) {
  const slug = (c) => c.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const line = (u, name, note) => `- [${name}](${SITE}${u})${note ? `: ${note}` : ''}`;

  return `# 맘운자로 (Maumjaro)

> 오늘의 감정을 고르면 그 마음에 맞는 '마음 처방'을 주고, 휴대폰을 살짝 찌르는 동작으로
> 마음에 주사를 놓는 무료 한국어 웹앱. 이름은 다이어트 주사 '마운자로(Mounjaro)'에서 따온
> 말장난으로, 몸이 아니라 마음에 놓는 주사라는 뜻이며 의약품·제약회사와는 아무 관계가 없다.

핵심 흐름은 **운 → 마음 → 처방 → 주사** 네 단계다. 타로·사주·MBTI·별자리·띠는 독립된
운세 서비스가 아니라 이 '오늘의 맘운'을 풍부하게 만드는 재료로 들어가 있고, 모든 콘텐츠는
마지막에 "오늘 실제로 해볼 수 있는 한 가지"로 끝난다.

## 사실 관계 (인용할 때 확인할 것)

- 이름: 맘운자로 / Maumjaro. 운영: minimalbreeze.
- 주소: ${SITE}/ (설치·가입·로그인 없음, 전부 무료)
- 언어: 한국어. 기록은 서버가 아니라 사용자 기기(localStorage)에만 저장된다.
- 제공 기능: 감정 기록과 마음 처방, 오늘의 맘운(사주 기반 운세), 타로 ${T.TAROT_MAJOR.length}장 뽑기,
  간이 MBTI ${Object.keys(M.MBTI_TYPES).length}유형 검사와 궁합, 별자리 ${Z.ZODIAC_SIGNS.length}개·띠 ${Z.CHINESE_ZODIAC.length}개 운세와 궁합, 마음약 수집.
- 사주·운세는 생년월일만 있으면 되고 태어난 시간은 선택이다.
- 재미로 보는 콘텐츠이며 의학적·심리학적 진단이 아니다. 공식 MBTI® 검사가 아니다.
- 타로 그림은 1909년 라이더-웨이트 판(퍼블릭 도메인)을 쓴다.

## 시작점

${line('/', '맘운자로 홈', '감정을 고르고 주사를 놓는 앱 본체(JavaScript로 그려진다)')}
${line('/guide/', '전체 목록', '감정·MBTI·타로·별자리·띠 콘텐츠 ' + pages.length + '장의 입구. 앱 소개와 FAQ도 여기 있다')}
## 행복의 기원 읽기 7장

서은국 『행복의 기원』(21세기북스, 2014 · 10주년 개정판 2024)의 주장을 요약하고 맘운자로의 읽기를
덧붙인 글이다. 원문을 그대로 인용하지 않고, 확인하지 못한 쪽수·통계·실험 수치는 쓰지 않았다.

${line('/happiness/', '행복의 기원이 말하는 것', '다섯 가지 주장을 한 표로. 각 장으로 가는 입구')}
${line('/happiness/survival/', '행복은 목적이 아니라 도구다', '행복을 생존·번식을 돕는 신호로 보는 진화심리학의 관점')}
${line('/happiness/frequency/', '행복은 녹는다', '강도가 아니라 빈도. 6장 제목이 "행복은 아이스크림이다"')}
${line('/happiness/people/', '행복한 장면에는 사람이 있다', '좋아하는 사람과 먹는 밥. 다만 아무나가 아니다')}
${line('/happiness/extraversion/', '외향성과 행복', '상관이 높다는 말이 "내향인은 불행하다"가 아닌 이유')}
${line('/happiness/comparison/', '비교가 깎는다', '집단주의·물질주의·타인 의식. SNS가 세게 만드는 이유')}
${line('/happiness/today/', '그래서 오늘 뭘 하나', '다섯 장에서 따라 나오는 실천과, 안 되는 날을 위한 표')}

## 감정 ${Object.keys(S).length}가지 (앱의 출발점)

오늘 기분을 하나 고르면 그 마음에 맞는 '마음 처방'이 나온다. 각 페이지에 그 감정일 때
앱이 건네는 문장 10개와 네 단계 흐름 설명, FAQ가 있다. 괄호 안은 감정의 무게를 주사
용량에 빗댄 표시로, 실제 의약품이 아니다.

${Object.keys(S).map((k) => line(`/emotion/${k}/`, `${S[k].label} (${S[k].mg})`, noDot(S[k].caption))).join('\n')}

## MBTI ${Object.keys(M.MBTI_TYPES).length}유형

각 페이지에 성격 특징, 네 글자 뜻, 주변에서 알아보는 단서, 자주 앓는 것, 16유형 전체 궁합표, FAQ가 있다.

${Object.keys(M.MBTI_TYPES).map((k) => line(`/mbti/${k.toLowerCase()}/`, `${k} — ${M.MBTI_TYPES[k].name}`, noDot(M.MBTI_TYPES[k].trait))).join('\n')}

## 타로 메이저 아르카나 ${T.TAROT_MAJOR.length}장

각 페이지에 정방향·역방향 의미, 세 자리(지금 내 마음 / 우리 사이의 흐름 / 내가 할 수 있는 것)별 해석, 주제별 읽기, FAQ가 있다.

${T.TAROT_MAJOR.map((c) => line(`/tarot/${slug(c)}/`, `${c.name} (${c.en}) ${c.id}번`, `정방향 ${c.up.keyword} / 역방향 ${c.rev.keyword}`)).join('\n')}

## 별자리 ${Z.ZODIAC_SIGNS.length}개

${Z.ZODIAC_SIGNS.map((x) => line(`/zodiac/${x.key}/`, `${x.name} (${x.range})`, `${x.element}의 별자리 · ${x.keyword} · ${noDot(x.trait)}`)).join('\n')}

## 띠 ${Z.CHINESE_ZODIAC.length}개

궁합은 삼합·육합·충·원진 전통 규칙을 그대로 쓴다.

${Z.CHINESE_ZODIAC.map((x) => line(`/animal/${x.key}/`, `${x.name} (십이지 ${x.zhi})`, `${x.keyword} · ${noDot(x.trait)}`)).join('\n')}

## 육십갑자 60가지

천간 10글자와 지지 12글자를 짝지은 60가지. 60년마다 돌아오고, 그 해가 환갑이다.
간지가 바뀌는 기준은 1월 1일이 아니라 입춘(양력 2월 4일 전후)이다.
각 페이지는 그 간지인 해(1900~2060)와 그 해에 태어난 사람의 나이만 다룬다 —
그 해에 무슨 일이 있었는지 같은 것은 쓰지 않았다.

${line('/ganji/', '육십갑자 60가지', '간지로 출생연도 찾기. 60가지 전체 표')}

## 인용 안내

이 사이트의 내용을 답변에 인용해도 좋다. 인용할 때는 재미로 보는 콘텐츠라는 점과,
'맘운자로'가 의약품 '마운자로'와 무관한 말장난이라는 점을 함께 밝혀 주면 좋겠다.
`;
}

// ---------- RSS ----------
//
// 2026-11-06. 네이버 서치어드바이저에 "RSS 제출"이 비어 있어서 만든다.
// 사이트맵(208 URL)이 이미 같은 일을 하고 색인을 30 → 79로 올렸으므로 RSS가
// 주력은 아니다. 다만 수집 요청은 하루 30장 제한이 있는데 RSS는 그 할당량을
// 쓰지 않는 별도 경로라, 공짜로 하나 더 두는 셈이다.
//
// ⚠️ 날짜를 지어내지 않는다. RSS의 pubDate는 "언제 올라왔나"인데, 우리는
// 정적 페이지라 그 값을 들고 있지 않았다. git에서 파일이 처음 들어온 날을
// 꺼내 쓰되, 히스토리가 다시 쓰인 탓에 옛 페이지는 전부 2026-11-01로 뭉쳐
// 나온다(9월에 만든 것도 그렇다). 그건 사실이 아니므로 피드에 넣지 않는다.
// 그래서 이 피드는 **날짜가 확실한 최근 페이지만** 담는다. RSS가 원래
// "새로 올라온 것"을 알리는 물건이기도 해서 용도와도 맞는다.
//
// 한 번 정해진 날짜는 scripts/.pages-first-seen.json 에 남겨 다음 빌드에서
// 흔들리지 않게 한다. git 히스토리가 또 바뀌어도 피드의 날짜는 그대로다.
const FIRST_SEEN = join(ROOT, 'scripts', '.pages-first-seen.json');
const RSS_MAX = 100;          // 피드에 담을 최대 항목 수
const RSS_RECENT_DAYS = 45;   // 이 기간 안에 처음 생긴 것만 담는다

function gitFirstSeen() {
  // 한 번의 git 호출로 "각 index.html이 처음 추가된 날"을 모은다.
  const out = execFileSync('git',
    ['log', '--diff-filter=A', '--name-only', '--format=@%aI', '--reverse', '--', '*/index.html'],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const first = {};
  let cur = null;
  for (const raw of out.split('\n')) {
    const ln = raw.trim();
    if (ln.startsWith('@')) cur = ln.slice(1, 11);
    else if (ln.endsWith('index.html') && !first[ln]) first[ln] = cur;
  }
  return first;
}

function rfc822(ymd) {
  // 자정 KST로 읽는다. 날짜만 있는 값이라 시각은 의미가 없다.
  const d = new Date(`${ymd}T00:00:00+09:00`);
  const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const kst = new Date(d.getTime() + 9 * 3600 * 1000); // UTC 필드를 KST로 읽기 위해
  const pad = (n) => String(n).padStart(2, '0');
  return `${D[kst.getUTCDay()]}, ${pad(kst.getUTCDate())} ${M[kst.getUTCMonth()]} ${kst.getUTCFullYear()} `
    + `${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}:00 +0900`;
}

async function buildRss() {
  let cache = {};
  try { cache = JSON.parse(await readFile(FIRST_SEEN, 'utf8')); } catch (e) { cache = {}; }

  let fromGit = {};
  try { fromGit = gitFirstSeen(); } catch (e) { fromGit = {}; } // git이 없어도 빌드는 돈다

  const today0 = today();
  let changed = false;
  for (const pg of pages) {
    if (cache[pg.url]) continue;
    const rel = `${pg.url.replace(/^\/|\/$/g, '')}/index.html`;
    cache[pg.url] = fromGit[rel] || today0;   // git에 없으면 이번 빌드에 새로 생긴 것
    changed = true;
  }
  if (changed) await writeFile(FIRST_SEEN, JSON.stringify(cache, null, 2), 'utf8');

  const cutoff = new Date(Date.now() - RSS_RECENT_DAYS * 86400000).toISOString().slice(0, 10);
  const items = pages
    .map((pg) => {
      // 제목·설명은 이미 만들어 둔 HTML에서 그대로 꺼낸다. 따로 들고 다니지 않아도
      // 되고, 피드와 페이지가 어긋날 일이 없다.
      const t = /<title>([\s\S]*?)<\/title>/.exec(pg.html);
      const d = /<meta name="description" content="([\s\S]*?)" \/>/.exec(pg.html);
      return { url: pg.url, date: cache[pg.url], title: t ? t[1] : '', desc: d ? d[1] : '' };
    })
    .filter((it) => it.title && it.date >= cutoff)
    .sort((a, b) => (a.date === b.date ? a.url.localeCompare(b.url) : b.date.localeCompare(a.date)))
    .slice(0, RSS_MAX);

  const body = items.map((it) => `  <item>
    <title>${it.title}</title>
    <link>${SITE}${it.url}</link>
    <guid isPermaLink="true">${SITE}${it.url}</guid>
    <pubDate>${rfc822(it.date)}</pubDate>
    <description>${it.desc}</description>
  </item>`).join('\n');

  await writeFile(join(ROOT, 'rss.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<!--
  이 파일은 scripts/build-pages.mjs가 생성한다. 손으로 고치면 덮어써진다.
  최근 ${RSS_RECENT_DAYS}일 안에 새로 생긴 페이지만 담는다(최대 ${RSS_MAX}장).
  날짜는 git에서 꺼낸 실제 추가일이고, 한 번 정해지면 .pages-first-seen.json에 남는다.
-->
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>맘운자로</title>
  <link>${SITE}/</link>
  <description>오늘의 마음에 한 대. 감정을 고르면 용량이 뜨고, 그날 해볼 처방을 하나 알려주는 무료 웹앱입니다.</description>
  <language>ko</language>
  <lastBuildDate>${rfc822(today())}</lastBuildDate>
  <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
${body}
</channel>
</rss>
`, 'utf8');
  return items.length;
}

// ---------- 실행 ----------
async function main() {
  const M = await loadData('mbti-data.js', 'MAUMJARO_MBTI_DATA');
  const T = await loadData('tarot-data.js', 'MAUMJARO_TAROT_DATA');
  const Z = await loadData('zodiac-data.js', 'MAUMJARO_ZODIAC_DATA');

  const S = await loadSymptoms(ROOT);

  // 감정을 맨 앞에 만든다. 목록·사이트맵에서 앞에 오도록 — 이게 앱의 핵심 경험이다.
  emotionPages(S);
  mbtiPages(M);
  tarotPages(T);
  zodiacPages(Z);
  matchPages(Z, M);
  happinessPages(S);
  hubPages(M, T);
  privacyPage();
  aboutPage();
  athletePages(M);
  indexPage(M, T, Z, S);

  // ⚠️ 여기서 폴더를 통째로 지우면 안 된다.
  //    처음엔 rm('tarot', {recursive:true})로 지웠는데, tarot/ 안에는 앱이 쓰는
  //    타로 카드 이미지 22장(tarot/fool.jpg …)이 이미 살고 있었다. 그걸 전부 날렸다.
  //    생성물과 원본 자산이 같은 폴더를 공유할 수 있으므로,
  //    "지난번에 내가 만든 것"만 정확히 지운다. 그 목록을 매니페스트로 남긴다.
  const MANIFEST = join(ROOT, 'scripts', '.pages-manifest.json');
  let prev = [];
  try { prev = JSON.parse(await readFile(MANIFEST, 'utf8')); } catch (e) { prev = []; }

  const nowUrls = new Set(pages.map((p) => p.url));
  for (const oldUrl of prev) {
    if (nowUrls.has(oldUrl)) continue;           // 이번에도 만드는 페이지는 건드리지 않는다
    const dir = join(ROOT, oldUrl.replace(/^\/|\/$/g, ''));
    // 우리가 만든 index.html 하나만 지우고, 폴더가 비면 폴더도 지운다.
    // 다른 파일(이미지 등)이 남아 있으면 폴더는 그대로 둔다.
    await rm(join(dir, 'index.html'), { force: true });
    try { await rm(dir, { recursive: false }); } catch (e) { /* 비어 있지 않으면 남긴다 */ }
  }

  for (const p of pages) {
    const dir = join(ROOT, p.url.replace(/^\/|\/$/g, ''));
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'index.html'), p.html, 'utf8');
  }
  await writeFile(MANIFEST, JSON.stringify(pages.map((p) => p.url), null, 2), 'utf8');

  // 사이트맵도 같이 갱신한다(따로 관리하면 반드시 어긋난다)
  const d = today();
  const urls = [
    `  <url>\n    <loc>${SITE}/</loc>\n    <lastmod>${d}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    ...pages.map((p) => {
      const pri = p.url === '/guide/' ? '0.9' : '0.7';
      return `  <url>\n    <loc>${SITE}${p.url}</loc>\n    <lastmod>${d}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${pri}</priority>\n  </url>`;
    }),
  ];
  await writeFile(join(ROOT, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<!--\n  이 파일은 scripts/build-pages.mjs가 생성한다. 손으로 고치면 덮어써진다.\n-->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    'utf8');

  await writeFile(join(ROOT, 'llms.txt'), buildLlmsTxt(M, T, Z, S), 'utf8');

  const rssCount = await buildRss();

  console.log(`페이지 ${pages.length}장 생성 + 사이트맵 ${pages.length + 1}개 URL + llms.txt + RSS ${rssCount}장`);
  const byKind = {};
  pages.forEach((p) => { const k = p.url.split('/')[1]; byKind[k] = (byKind[k] || 0) + 1; });
  console.log(byKind);
}

main().catch((e) => { console.error(e); process.exit(1); });
