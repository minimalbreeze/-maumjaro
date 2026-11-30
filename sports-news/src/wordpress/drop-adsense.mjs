#!/usr/bin/env node
/**
 * 글 본문의 **애드센스 수동 광고 블록**을 뺀다. (2026-11-30)
 *
 * ── 왜 ─────────────────────────────────────────────────────
 * 운영자가 실업급여를 신청해 **수익이 생기면 안 되는 기간**이다. 11/19 에
 * 쿠팡을 내리고 11/30 에 쿠팡 본문 블록 593 편까지 뺐는데, 같은 날 795 장을
 * 직접 세어 보니 **애드센스가 그대로 돌고 있었다.**
 *
 *   · `<head>` 스크립트  — 795 편 전부 (사이트 설정 한 자리. 이 도구가 아니다)
 *   · **본문 수동 광고   — 585 편 · 1,820 개**  ← 이 도구가 뺀다
 *
 * 운영자 지시: "2번 해줘" (= 본문 1,820 개 빼기).
 *
 * ── 블록이 어떻게 생겼나 ────────────────────────────────────
 * '수동광고' 라는 패턴(재사용 블록 `core/block/111`)에서 떼어 넣은 것이라
 * 여는 주석에 메타데이터가 붙는다.
 *
 *   <!-- wp:html {"metadata":{…,"patternName":"core/block/111","name":"수동광고"}} -->
 *   <div><center>
 *   <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-…"
 *        crossorigin="anonymous"></script>
 *   <!-- [효성워프]수동광고 -->
 *   <ins class="adsbygoogle" … data-ad-slot="…"></ins>
 *   <script>
 *        (adsbygoogle = window.adsbygoogle || []).push({});
 *   </script>
 *   </center></div>
 *   <!-- /wp:html -->
 *
 * ⚠️ **블록을 찾는 정규식은 `drop-body-ad.mjs` 것을 그대로 쓴다.** 두 벌로
 *    두면 한쪽이 썩는다 — 쿠팡 쪽이 바로 그래서 595 편을 못 봤다.
 *
 * ── 지키는 선 ───────────────────────────────────────────────
 *   - content 하나만 보낸다. 제목·슬러그·발행상태는 보내지 않는다.
 *   - 그 블록 말고 **나머지 본문이 글자 하나까지 같아야** 저장한다.
 *   - 저장 전에 원본을 백업한다(saveContentBackup).
 *   - wiki 밖의 글은 건드리지 않는다.
 *   - **글이 든 블록은 건드리지 않는다.** 판정은 애드센스 표식으로만 한다.
 *   - 미리보기가 기본이다. `--apply` 를 붙여야 저장한다.
 *
 * ⚠️ **`<head>` 스크립트는 이 도구로 못 뺀다.** 그건 글 본문이 아니라 사이트
 *    설정(테마·코드 삽입 칸)이고, 그 칸에는 GA4(`G-…`)와 Microsoft Clarity 가
 *    나란히 들어 있다. **그 둘은 광고가 아니라 측정이라 지우면 안 된다.**
 *    운영자가 관리자 화면에서 애드센스 한 줄만 지운다.
 *
 * ⚠️ 되돌리려면 백업 파일을 쓴다. 이 도구에 '다시 넣기' 는 없다 — 자리를
 *    기억하지 않으므로 되넣으면 엉뚱한 곳에 들어간다.
 */
import { wpFetch, wpConfig } from './client.mjs';
import { log } from '../utils/logger.mjs';
import { 손대도되는글인가 } from './noindex.mjs';
import { 발행글전부 } from './index-audit.mjs';
import { saveContentBackup } from './fix-alt.mjs';
import { HTML덩어리 } from './drop-body-ad.mjs';

/**
 * 애드센스 광고 블록이라고 볼 표식.
 *
 * ⚠️ **`adsbygoogle` 하나로 뭉뚱그려도 되는 자리다** — 쿠팡과 다르다.
 *    쿠팡은 `coupangplay.com`(중계처 안내)이 같은 낱말을 쓰는 바람에
 *    뭉뚱그리면 중계 글 12 편이 날아갔다. 애드센스에는 그런 '광고가 아닌
 *    같은 낱말' 이 없다. 그래도 **세 가지를 다 적어 둔다** — 나중에 양식이
 *    바뀌어 하나가 사라져도 나머지로 잡힌다.
 */
export const 애드센스표식 = [
  '[효성워프]수동광고',          // 운영자 워프양식이 남기는 주석
  '<ins class="adsbygoogle',     // 광고 자리
  'adsbygoogle.js?client=',      // 광고 스크립트
];

/** 건드리면 안 되는 블록의 표식. 쿠팡 하단 바와 블프 배너다. */
export const 지킬표식 = ['id="cpst"', 'id="cppd"'];

/**
 * 그 덩어리가 애드센스 광고 블록인가.
 *
 * ⚠️ **글이 섞인 블록은 건너뛴다.** 광고 표식이 있어도 그 블록에 읽을 글이
 *    들어 있으면 본문을 잃는다. 광고 마크업을 걷어낸 뒤 **남는 글자가 있으면**
 *    사람이 볼 자리이므로 손대지 않고 넘긴다.
 */
export function 애드센스블록인가(덩이) {
  const s = String(덩이 || '');
  if (지킬표식.some((표식) => s.includes(표식))) return false;
  if (!애드센스표식.some((표식) => s.includes(표식))) return false;
  return !남는글자가있나(s);
}

/** 광고 마크업을 걷어낸 뒤 읽을 글이 남는가. */
export function 남는글자가있나(덩이) {
  const 남은것 = String(덩이 || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<ins[\s\S]*?<\/ins>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, '');
  return 남은것.length > 0;
}

/** 본문에 애드센스 블록이 있나. */
export function 애드센스있나(content) {
  return (String(content || '').match(HTML덩어리) || []).some(애드센스블록인가);
}

/** 본문에서 애드센스 블록이 몇 개인가. */
export function 애드센스개수(content) {
  return (String(content || '').match(HTML덩어리) || []).filter(애드센스블록인가).length;
}

/** 애드센스 블록을 들어낸 결과. 없으면 null. */
export function 애드센스빼기(content) {
  const s = String(content || '');
  if (!애드센스있나(s)) return null;
  const after = s.replace(HTML덩어리, (덩이) => (애드센스블록인가(덩이) ? '' : 덩이))
    // 블록이 빠진 자리에 빈 줄이 셋 넘게 남지 않게 한다.
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (애드센스있나(after)) return null;
  return after;
}

/** 그 블록 말고 다른 것이 바뀌지 않았는지. */
export function 그것만바뀌었나(before, after) {
  return 글자만(애드센스빼기(after) ?? after) === 글자만(애드센스빼기(before) ?? before);
}

function 글자만(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, '')
    .trim();
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const 전체 = args.includes('--전체');
  let ids = args.filter((a) => /^\d+$/.test(a)).map(Number);

  log.section(`🧹 본문 애드센스 수동 광고를 뺍니다${apply ? '' : ' (미리보기 · 저장하지 않습니다)'}`);

  if (전체) {
    const 글 = await 발행글전부();
    ids = 글.map((p) => p.id);
    log.info(`발행 ${ids.length}편을 돕니다`);
  }
  if (!ids.length) {
    log.warn('글 번호를 적어주세요. 예: 7166 7182   (전부 하려면 --전체)');
    process.exitCode = 1;
    return;
  }

  const base = wpConfig().base;
  let 센글 = 0;
  let 센광고 = 0;
  for (const id of ids) {
    let post;
    try {
      const { data } = await wpFetch(`/wp/v2/posts/${id}`, {
        query: { context: 'edit', _fields: 'id,link,title,content' },
      });
      post = data;
    } catch (err) {
      log.warn(`${id} 를 열지 못했습니다 — ${err.message}`);
      process.exitCode = 1;
      continue;
    }
    if (!손대도되는글인가(post?.link, base)) {
      log.warn(`${id} 는 wiki 밖의 글입니다 — 건너뜁니다`);
      continue;
    }
    const content = post.content?.raw ?? '';
    const 개수 = 애드센스개수(content);
    const after = 애드센스빼기(content);
    const 제목 = String(post.title?.raw || '').slice(0, 40);
    if (after === null) {
      log.info(`[${id}] 뺄 광고가 없습니다 — ${제목}`);
      continue;
    }
    if (!그것만바뀌었나(content, after)) {
      log.warn(`[${id}] 그 블록 말고 다른 내용이 바뀝니다 — 저장하지 않습니다`);
      process.exitCode = 1;
      continue;
    }
    // 쿠팡 하단 바·블프 배너가 그대로 남았는지 **한 번 더** 본다.
    let 날아간것 = null;
    for (const 표식 of 지킬표식) {
      if (content.includes(표식) && !after.includes(표식)) 날아간것 = 표식;
    }
    if (날아간것) {
      log.warn(`[${id}] ${날아간것} 가 사라집니다 — 저장하지 않습니다`);
      process.exitCode = 1;
      continue;
    }
    log.info(`   [${id}] 광고 ${개수}개를 뺍니다 — ${제목}`);
    센글 += 1;
    센광고 += 개수;
    if (!apply) continue;
    await saveContentBackup(post);
    await wpFetch(`/wp/v2/posts/${id}`, { method: 'POST', body: { content: after } });
  }

  if (!센글) {
    log.info('뺄 광고가 있는 글이 없습니다.');
    return;
  }
  log.info(apply
    ? `${센글}편에서 광고 ${센광고}개를 뺐습니다. 주소는 그대로입니다. 되돌리려면 백업 파일을 씁니다.`
    : `${센글}편 · 광고 ${센광고}개가 빠집니다. 실제로 적용하려면 --apply 를 붙이세요.`);
  log.info('⚠️ <head> 스크립트는 사이트 설정이라 이 도구로 못 뺍니다 — 관리자 화면에서 한 줄 지웁니다.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
