#!/usr/bin/env node
/**
 * 본문 애드센스 수동 광고 빼기 검사. (2026-11-30)
 *
 * 쿠팡 쪽에서 배운 것을 그대로 가져온다 — **잘못 집으면 본문이 날아가고,
 * 좁게 집으면 광고가 남는다.** 둘을 다 본다.
 */
import {
  애드센스블록인가, 애드센스있나, 애드센스개수, 애드센스빼기,
  그것만바뀌었나, 애드센스표식, 지킬표식, 남는글자가있나,
} from '../src/wordpress/drop-adsense.mjs';

let 통과 = 0;
let 실패 = 0;
function ok(이름, 참인가) {
  if (참인가) { 통과 += 1; console.log(`  ✅ ${이름}`); }
  else { 실패 += 1; console.log(`  ❌ ${이름}`); }
}

// 사이트에서 실제로 받아 온 모양이다(글 7166). 여는 주석에 메타데이터가 붙는다.
const 광고 = [
  '<!-- wp:html {"metadata":{"categories":[],"patternName":"core/block/111","name":"수동광고"}} -->',
  '<div><center>',
  '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9856848908473305"',
  '     crossorigin="anonymous"></script>',
  '<!-- [효성워프]수동광고 -->',
  '<ins class="adsbygoogle"',
  '     style="display:block"',
  '     data-ad-client="ca-pub-9856848908473305"',
  '     data-ad-slot="7513577799"',
  '     data-ad-format="auto"',
  '     data-full-width-responsive="true"></ins>',
  '<script>',
  '     (adsbygoogle = window.adsbygoogle || []).push({});',
  '</script>',
  '</center></div>',
  '<!-- /wp:html -->',
].join('\n');

const 문단 = '<!-- wp:paragraph -->\n<p>가나다</p>\n<!-- /wp:paragraph -->';
const 소제목 = '<!-- wp:heading -->\n<h2>📺 중계 어디서 보나</h2>\n<!-- /wp:heading -->';
const 바 = '<!-- wp:html -->\n<div id="cpst" style="position:fixed">쿠팡 하단 바</div>\n<!-- /wp:html -->';
const 블프 = '<!-- wp:html -->\n<div id="cppd">블프 배너</div>\n<!-- /wp:html -->';
const 관련 = '<!-- wp:html -->\n<aside class="maumjaro-related">같이 읽을 글</aside>\n<!-- /wp:html -->';

console.log('\n[1] 무엇을 광고로 보나');
{
  ok('실제 수동광고 블록을 알아본다', 애드센스블록인가(광고));
  ok('쿠팡 하단 바는 건드리지 않는다', !애드센스블록인가(바));
  ok('블프 배너는 건드리지 않는다', !애드센스블록인가(블프));
  ok('관련글 상자는 건드리지 않는다', !애드센스블록인가(관련));
  ok('지킬 표식에 하단 바가 있다', 지킬표식.includes('id="cpst"'));
  ok('지킬 표식에 블프 배너가 있다', 지킬표식.includes('id="cppd"'));
  ok('표식에 수동광고 주석이 있다', 애드센스표식.includes('[효성워프]수동광고'));
  ok('표식에 ins 자리가 있다', 애드센스표식.some((t) => t.includes('ins class="adsbygoogle')));
}

console.log('\n[2] 빼기');
{
  const 글 = [문단, 광고, 소제목, 광고, 블프, 바, 관련].join('\n\n');
  ok('광고가 있다고 본다', 애드센스있나(글));
  ok('개수를 센다 (2개)', 애드센스개수(글) === 2);

  const a = 애드센스빼기(글);
  ok('광고가 사라진다', !애드센스있나(a));
  ok('adsbygoogle 흔적이 남지 않는다', !a.includes('adsbygoogle'));
  ok('수동광고 주석도 빠진다', !a.includes('수동광고'));
  // ⚠️ 여기가 핵심이다. 하나라도 날아가면 다른 광고나 본문이 사라진다.
  ok('하단 바가 남는다', a.includes('id="cpst"'));
  ok('블프 배너가 남는다', a.includes('id="cppd"'));
  ok('관련글 상자가 남는다', a.includes('maumjaro-related'));
  ok('본문 문단이 남는다', a.includes('<p>가나다</p>'));
  ok('소제목이 남는다', a.includes('<h2>📺 중계 어디서 보나</h2>'));
  ok('본문 글자가 그대로다', 그것만바뀌었나(글, a));
  ok('두 번 돌려도 그대로다', 애드센스빼기(a) === null);
  ok('없는 글은 null', 애드센스빼기([문단, 소제목].join('\n\n')) === null);
  ok('빠진 자리에 빈 줄이 쌓이지 않는다', !/\n{3,}/.test(a));
}

console.log('\n[3] 글이 섞인 블록은 건드리지 않는다');
{
  // ⚠️⚠️ 광고 표식이 있어도 **읽을 글이 같이 든 블록**이면 넘긴다.
  //      그걸 지우면 본문을 잃는다. 쿠팡에서 중계 안내 12 편을 지킨 것과
  //      같은 생각이고, 여기서는 '같은 낱말' 대신 '남는 글자' 로 가린다.
  const 글섞인광고 = [
    '<!-- wp:html -->',
    '<p>이 대회 중계는 tvN SPORTS 에서 봅니다</p>',
    '<ins class="adsbygoogle" data-ad-slot="123"></ins>',
    '<!-- /wp:html -->',
  ].join('\n');
  ok('읽을 글이 남으면 광고로 보지 않는다', !애드센스블록인가(글섞인광고));
  ok('그래서 빼지 않는다', 애드센스빼기([문단, 글섞인광고].join('\n\n')) === null);

  ok('광고만 든 블록은 남는 글자가 없다', !남는글자가있나(광고));
  ok('글이 든 블록은 남는 글자가 있다', 남는글자가있나(글섞인광고));
}

console.log('\n[4] 속성이 없는 여는 주석도 받는다');
{
  // 패턴에서 떼지 않고 손으로 넣은 블록은 속성이 없을 수 있다.
  const 속성없는광고 = 광고.replace(
    /<!-- wp:html \{[\s\S]*?\} -->/,
    '<!-- wp:html -->',
  );
  ok('속성 없는 블록도 찾는다', 애드센스블록인가(속성없는광고));
  const a = 애드센스빼기([문단, 속성없는광고, 문단].join('\n\n'));
  ok('뺀다', a !== null && !a.includes('adsbygoogle'));
}

console.log('\n[5] head 스크립트는 이 도구가 건드리지 않는다');
{
  // ⚠️ `<head>` 의 애드센스 한 줄은 **글 본문이 아니다.** 사이트 설정이고,
  //    같은 칸에 GA4 와 Clarity 가 들어 있어 지우면 측정이 끊긴다.
  //    본문에 그 스크립트만 덩그러니 있고 wp:html 로 싸여 있지 않으면
  //    이 도구는 아무것도 안 한다.
  const 싸이지않은스크립트 =
    '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1"></script>';
  ok('wp:html 로 싸이지 않은 스크립트는 안 잡는다',
    애드센스빼기([문단, 싸이지않은스크립트].join('\n\n')) === null);
}

console.log(`\n  ${통과}개 통과${실패 ? ` · ${실패}개 실패` : ''}`);
if (실패) process.exit(1);
