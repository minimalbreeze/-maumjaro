#!/usr/bin/env node
/**
 * 본문 애드센스 광고 되돌리기 검사. (2026-11-30)
 *
 * 되돌리기는 **빼기보다 위험하다.** 지금 본문을 통째로 백업으로 덮어쓰기
 * 때문에, 그 사이에 글을 고쳤으면 그 수정이 날아간다. 그걸 막는 것이
 * 이 검사의 전부다.
 */
import { 백업고르기, 백업본문, 되돌려도되나 } from '../src/wordpress/restore-adsense.mjs';

let 통과 = 0;
let 실패 = 0;
function ok(이름, 참인가) {
  if (참인가) { 통과 += 1; console.log(`  ✅ ${이름}`); }
  else { 실패 += 1; console.log(`  ❌ ${이름}`); }
}

const 광고 = [
  '<!-- wp:html {"metadata":{"patternName":"core/block/111","name":"수동광고"}} -->',
  '<div><center>',
  '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9856848908473305"></script>',
  '<!-- [효성워프]수동광고 -->',
  '<ins class="adsbygoogle" data-ad-slot="7513577799"></ins>',
  '<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>',
  '</center></div>',
  '<!-- /wp:html -->',
].join('\n');
const 문단 = '<!-- wp:paragraph -->\n<p>가나다</p>\n<!-- /wp:paragraph -->';
const 소제목 = '<!-- wp:heading -->\n<h2>소제목</h2>\n<!-- /wp:heading -->';

const 백업본 = [문단, 광고, 소제목, 광고].join('\n\n');
const 뺀본 = [문단, 소제목].join('\n\n');

console.log('\n[1] 되돌려도 되는지 가린다');
{
  ok('광고만 빠진 글은 되돌린다', 되돌려도되나(뺀본, 백업본) === 'ok');
  ok('이미 광고가 있으면 건너뛴다', 되돌려도되나(백업본, 백업본) === 'already');

  // ⚠️⚠️ 여기가 핵심이다. 광고를 뺀 뒤 글을 고쳤는데 되돌리면
  //      **그 수정이 통째로 날아간다.**
  const 그뒤고친것 = [문단, 소제목, '<!-- wp:paragraph -->\n<p>나중에 더한 절</p>\n<!-- /wp:paragraph -->'].join('\n\n');
  ok('그 사이에 글이 바뀌었으면 건너뛴다', 되돌려도되나(그뒤고친것, 백업본) === 'changed');

  const 문단이빠진것 = [소제목].join('\n\n');
  ok('본문이 줄었어도 건너뛴다', 되돌려도되나(문단이빠진것, 백업본) === 'changed');

  ok('백업이 비면 되돌리지 않는다', 되돌려도되나(뺀본, '') === 'changed');
}

console.log('\n[2] 글 하나에 백업이 여럿이면 가장 이른 것');
{
  // 늦은 백업은 **이미 광고가 빠진 뒤**일 수 있다. 그걸 쓰면 되돌려도
  // 광고가 안 돌아온다.
  const 고른것 = 백업고르기([
    '/x/11265-1796010000000.json',
    '/x/11265-1796008000000.json',
    '/x/985-1796009000000.json',
    '/x/읽을수없는이름.json',
  ]);
  ok('글 수가 둘이다', 고른것.length === 2);
  const 그글 = 고른것.find((b) => b.id === 11265);
  ok('11265 는 이른 쪽을 골랐다', 그글.file.endsWith('11265-1796008000000.json'));
  ok('글 번호 순으로 돌려준다', 고른것[0].id === 985 && 고른것[1].id === 11265);
  ok('이름이 안 맞는 파일은 버린다', !고른것.some((b) => String(b.file).includes('읽을수없는')));
}

console.log('\n[3] 백업 파일 모양 둘 다 읽는다');
{
  ok('content 가 객체일 때', 백업본문({ content: { raw: '가' } }) === '가');
  ok('content 가 문자열일 때', 백업본문({ content: '나' }) === '나');
  ok('rendered 만 있을 때', 백업본문({ content: { rendered: '다' } }) === '다');
  ok('없으면 빈 문자열', 백업본문({}) === '');
}

console.log(`\n  ${통과}개 통과${실패 ? ` · ${실패}개 실패` : ''}`);
if (실패) process.exit(1);
