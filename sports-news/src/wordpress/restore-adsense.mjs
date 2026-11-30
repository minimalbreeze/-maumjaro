#!/usr/bin/env node
/**
 * 본문 애드센스 광고를 **백업에서 되돌린다**. (2026-11-30)
 *
 * ── 왜 ─────────────────────────────────────────────────────
 * 같은 날 운영자 지시로 본문 광고를 뺐는데(544 편), 중간에 운영자가
 * **"돈 벌려고 하는 걸 다 빼면 어떻게 해"** 라고 해서 멈추고 되돌린다.
 *
 * 뺄 때 `saveContentBackup` 이 글마다 원본 본문을 통째로 남겨 뒀고,
 * 그 파일들이 워크플로 아티팩트로 올라가 있다. 그걸 다시 받아서 되돌린다.
 *
 * ⚠️ 백업은 29MB 라 리포에 커밋하지 않는다. 워크플로가
 *    `actions/download-artifact` 로 그 run 의 아티팩트를 받아 와
 *    `out/backup-content/` 에 풀어 둔 상태로 이 도구를 부른다.
 *
 * ── 지키는 선 ───────────────────────────────────────────────
 *   - content 하나만 보낸다. 제목·슬러그·발행상태는 보내지 않는다.
 *   - **되돌려도 되는 글인지 먼저 확인한다.** 지금 본문이 "백업에서 광고만
 *     뺀 것" 과 글자 하나까지 같아야 되돌린다. 그 사이에 글이 바뀌었으면
 *     건너뛴다 — 안 그러면 그 수정이 통째로 날아간다.
 *   - 이미 광고가 있는 글은 건너뛴다(두 번 돌려도 안전하다).
 *   - wiki 밖의 글은 건드리지 않는다.
 *   - 미리보기가 기본이다. `--apply` 를 붙여야 저장한다.
 *
 * ⚠️ 글 하나에 백업이 여럿이면 **가장 이른 것**을 쓴다. 파일 이름이
 *    `{글번호}-{시각}.json` 이라 시각이 작은 쪽이 원본이다. 늦은 것은
 *    이미 광고가 빠진 뒤의 상태일 수 있다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { wpFetch, wpConfig } from './client.mjs';
import { log } from '../utils/logger.mjs';
import { 손대도되는글인가 } from './noindex.mjs';
import { 애드센스빼기, 애드센스있나 } from './drop-adsense.mjs';
import { ROOT } from '../utils/env.mjs';

/** 백업 폴더에서 글마다 **가장 이른** 파일 하나씩 고른다. */
export function 백업고르기(파일들) {
  const 고른것 = new Map();
  for (const f of 파일들) {
    const m = /^(\d+)-(\d+)\.json$/.exec(path.basename(f));
    if (!m) continue;
    const id = Number(m[1]);
    const 때 = Number(m[2]);
    const 이전 = 고른것.get(id);
    if (!이전 || 때 < 이전.때) 고른것.set(id, { id, 때, file: f });
  }
  return [...고른것.values()].sort((a, b) => a.id - b.id);
}

/** 백업 파일에서 본문을 꺼낸다. `content` 가 문자열일 수도 객체일 수도 있다. */
export function 백업본문(d) {
  const c = d?.content;
  if (typeof c === 'string') return c;
  return c?.raw ?? c?.rendered ?? '';
}

/**
 * 되돌려도 되는가.
 *
 *   'ok'     — 지금 본문이 "백업에서 광고만 뺀 것" 과 같다. 되돌린다.
 *   'already'— 지금 본문에 이미 광고가 있다. 건너뛴다.
 *   'changed'— 그 사이에 글이 바뀌었다. 건너뛴다.
 */
export function 되돌려도되나(지금, 백업) {
  const b = String(백업 || '');
  const n = String(지금 || '');
  if (애드센스있나(n)) return 'already';
  const 뺀것 = 애드센스빼기(b);
  if (뺀것 !== null && 뺀것.trim() === n.trim()) return 'ok';
  return 'changed';
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const 폴더인자 = args.find((a) => a.startsWith('--폴더='));
  const dir = 폴더인자
    ? 폴더인자.slice('--폴더='.length)
    : path.join(ROOT, 'out', 'backup-content');
  const 고른글 = args.filter((a) => /^\d+$/.test(a)).map(Number);

  log.section(`↩️  본문 애드센스 광고를 백업에서 되돌립니다${apply ? '' : ' (미리보기 · 저장하지 않습니다)'}`);

  if (!fs.existsSync(dir)) {
    log.warn(`백업 폴더가 없습니다: ${dir}`);
    process.exitCode = 1;
    return;
  }
  const 파일들 = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f));
  let 목록 = 백업고르기(파일들);
  if (고른글.length) 목록 = 목록.filter((b) => 고른글.includes(b.id));
  log.info(`백업 ${파일들.length}개에서 글 ${목록.length}편을 봅니다`);
  if (!목록.length) {
    log.warn('되돌릴 것이 없습니다.');
    return;
  }

  const base = wpConfig().base;
  let 센것 = 0;
  let 이미 = 0;
  let 바뀜 = 0;
  for (const b of 목록) {
    let 백업;
    try {
      백업 = 백업본문(JSON.parse(fs.readFileSync(b.file, 'utf8')));
    } catch (err) {
      log.warn(`[${b.id}] 백업을 읽지 못했습니다 — ${err.message}`);
      process.exitCode = 1;
      continue;
    }
    if (!백업) {
      log.warn(`[${b.id}] 백업에 본문이 없습니다 — 건너뜁니다`);
      continue;
    }

    let post;
    try {
      const { data } = await wpFetch(`/wp/v2/posts/${b.id}`, {
        query: { context: 'edit', _fields: 'id,link,title,content' },
      });
      post = data;
    } catch (err) {
      log.warn(`[${b.id}] 를 열지 못했습니다 — ${err.message}`);
      process.exitCode = 1;
      continue;
    }
    if (!손대도되는글인가(post?.link, base)) {
      log.warn(`[${b.id}] 는 wiki 밖의 글입니다 — 건너뜁니다`);
      continue;
    }

    const 지금 = post.content?.raw ?? '';
    const 제목 = String(post.title?.raw || '').slice(0, 40);
    const 판정 = 되돌려도되나(지금, 백업);
    if (판정 === 'already') {
      이미 += 1;
      continue;
    }
    if (판정 === 'changed') {
      바뀜 += 1;
      log.warn(`[${b.id}] 그 사이에 글이 바뀌었습니다 — 건너뜁니다 (${제목})`);
      continue;
    }

    log.info(`   [${b.id}] 되돌립니다 — ${제목}`);
    센것 += 1;
    if (!apply) continue;
    await wpFetch(`/wp/v2/posts/${b.id}`, { method: 'POST', body: { content: 백업 } });
  }

  log.info('');
  log.info(`이미 광고가 있던 글 ${이미}편 · 그 사이 바뀐 글 ${바뀜}편`);
  if (!센것) {
    log.info('되돌릴 글이 없습니다.');
    return;
  }
  log.info(apply
    ? `${센것}편을 되돌렸습니다. 주소는 그대로입니다.`
    : `${센것}편이 되돌아갑니다. 실제로 적용하려면 --apply 를 붙이세요.`);
  log.info('⚠️ <head> 한 줄은 이 도구가 못 넣습니다 — 관리자 화면에서 다시 붙여넣습니다.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
