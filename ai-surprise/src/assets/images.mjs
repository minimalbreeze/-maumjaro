// prompts.json → 실제 이미지 파일 (기획서 7번).
//
// ─────────────────────────────────────────────────────────────
// 이 파일이 지키는 것: 돈
// ─────────────────────────────────────────────────────────────
//
// 여기가 이 시스템에서 처음으로 "장당 돈이 나가는" 자리다. 대본과 장면은
// 한 편에 몇 번의 호출로 끝나지만, 이미지는 샷마다 하나씩 40~50번 나간다.
// 버그 하나가 비싸진다.
//
// 그래서 세 가지를 코드가 지킨다.
//
//  1) **비용 상한.** 넘으면 멈춘다. AI가 아니라 코드가 센다.
//  2) **이미 있는 파일은 건너뛴다.** 중간에 죽어도 돈을 다시 쓰지 않는다.
//     이게 없으면 48번째 샷에서 실패했을 때 47장을 다시 사게 된다.
//  3) **한 샷이 실패해도 멈추지 않는다.** 실패한 샷만 기록해 두고 끝까지
//     간다. 나중에 같은 명령을 다시 돌리면 실패한 것만 다시 만든다
//     (2번 덕분에).

import fs from 'node:fs';
import path from 'node:path';
import { createClient, modelFor, DEFAULT_IMAGE_MODEL } from './replicate.mjs';
import { SPORTS_LIKENESS_CLAUSE, SPORTS_INVENTED_CLAUSE } from '../scenes/visuals.mjs';
import {
  photoOf as mainPhoto,
  sparePhotoOf as sparePhoto,
  allPhotosOf,
  photoCropsOf,
  suitPhotosOf,
  manyPhotosOf,
} from './photo-of.mjs';
import { repaintPrompt, REPAINT_MODEL } from './repaint.mjs';
import { uniformClause, suitClause } from '../scenes/uniforms.mjs';
import { cropToDataUri, DEFAULT_CROP } from './crop.mjs';



/**
 * 기본 비용 상한(달러). 1편 기준. 넘으면 멈춘다.
 *
 * ⚠⚠ **2026-12-07: 3 → 1.0 으로 내렸다**(운영자 "비용 1500원을
 * 넘기지 마라" / "수익도 없는데 비용이 너무 과다하다").
 * ₩1,500 ≈ $1.0 이다.
 *
 * ⚠️ 전에는 3 이었고, 그리고 **이미지에만** 걸려 있었다. 30화가
 *    그 틈으로 새었다 — 이미지 $0.98 은 상한 안이라 안 걸렸고,
 *    AI 영상 $2.22 는 **세는 사람이 없어서** 합계 $3.20 이 그냥 나갔다.
 *    그래서 지금은 main.mjs 가 장면 단계에서 **이미지+영상 합계**를
 *    이 상한과 대 보고, 넘으면 그림을 한 장도 그리기 전에 멈춘다(0원).
 * ⚠️ 한 편만 넘겨야 하면 MAX_USD 환경변수로 올린다. 기본값을
 *    되돌리는 일이 아니다.
 */
export const DEFAULT_MAX_USD = 1.0;

/** 한 샷당 다시 걸어보는 횟수. */
export const MAX_ATTEMPTS = 3;

// ⚠️ REFERENCE_MODEL(flux-pulid)을 **버렸다** (2026-11-11).
//
// 운영자: "변경이 된 이후 과거가 문제가 되면 과감히 남겨두지 말고 버려라"
//         "그걸 계속 남겨 두니 이상한 그림과 영상이 된다"
//
// 그 경로가 12화에서 두 가지를 망쳤다 — 뒷모습 샷이 실사로 나왔고,
// 얼굴이 나오는 샷도 안 닮았다. 닮게 그리는 일은 이제 '사진을 그림으로
// 바꾸기'(kontext)가 한다. 중간에 낀 길을 남겨 둘 까닭이 없다.

/**
 * 잔액이 없어 **더 해 봐야 소용없는** 오류인가.
 *
 * 실행 #39 에서 Replicate 잔액이 떨어졌는데, 코드가 그걸 모르고 남은
 * 41장을 전부 세 번씩 시도했다. 123번을 걸어서 123번 거절당했다.
 * 로그만 길어지고 얻은 것은 없다.
 */
export function isOutOfCredit(err) {
  const msg = String(err?.message || err || '');
  return (
    /insufficient credit/i.test(msg) ||
    /requires credit to run/i.test(msg) ||
    /Replicate 402/.test(msg)
  );
}

/**
 * 한도(429) 메시지에서 **얼마나 기다리라는지** 읽는다.
 *
 * Replicate 는 "Your rate limit resets in ~8s." 라고 알려 준다. 그걸
 * 안 읽고 2초만 쉬면 또 걸린다 — 실행 #39 에서 그래서 세 번을 2초
 * 간격으로 걸고 포기했다. 8초를 기다렸으면 됐을 일이다.
 *
 * 되돌려주는 것: 밀리초. 못 읽으면 null.
 */
export function retryAfterMs(err) {
  const m = String(err?.message || err || '').match(/resets? in ~?(\d+(?:\.\d+)?)s/i);
  if (!m) return null;
  const seconds = Number(m[1]);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  // 알려 준 시각 **직후**에 걸면 아슬아슬하게 또 걸린다. 1초를 더 준다.
  return Math.min(60_000, Math.round(seconds * 1000) + 1000);
}


/** 규격별 가로세로비. 쇼츠는 본편을 잘라 만들므로 16:9 하나만 쓴다. */
export const ASPECT_RATIO = '16:9';

/**
 * 만들어진 이미지가 쓸 만한지 본다.
 *
 * 내려받기가 중간에 끊기면 0바이트나 몇 바이트짜리 파일이 남는다. 그걸
 * 그대로 두면 다음 실행이 "이미 있네" 하고 건너뛰고, ffmpeg가 렌더할 때
 * 가서야 깨진다. 그때는 어느 샷이 문제인지 찾기 어렵다.
 *
 * PNG는 항상 같은 8바이트로 시작한다. 그것만 확인해도 "내려받다 만 파일"을
 * 거의 다 걸러낸다.
 */
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MIN_IMAGE_BYTES = 1024;

export function looksLikeImage(buffer) {
  if (!buffer || buffer.length < MIN_IMAGE_BYTES) return false;
  // PNG이거나 JPEG이면 통과. 모델이 형식을 바꿔 보내는 일이 있다.
  if (buffer.subarray(0, 8).equals(PNG_MAGIC)) return true;
  return buffer[0] === 0xff && buffer[1] === 0xd8;
}

/** 이미 받아둔 파일이 쓸 만한지. */
export function hasUsableFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (stat.size < MIN_IMAGE_BYTES) return false;
    const head = Buffer.alloc(8);
    const fd = fs.openSync(filePath, 'r');
    try {
      fs.readSync(fd, head, 0, 8, 0);
    } finally {
      fs.closeSync(fd);
    }
    return head.equals(PNG_MAGIC) || (head[0] === 0xff && head[1] === 0xd8);
  } catch {
    return false;
  }
}

/**
 * 만들 샷 목록을 고른다.
 *
 * 영상 샷(asset_type VIDEO)도 이미지를 만든다. 두 가지 이유다.
 *  - 영상 생성이 실패하면 이미지로 대체한다 (기획서 9번, plan.mjs의 fallback)
 *  - AI 영상은 아직 안 붙였다. 지금은 전부 이미지로 돌아간다.
 */
/**
 * 글자 카드로 그릴 샷을 골라낸다.
 *
 * 이 샷들은 **이미지 모델을 부르지 않는다.** 표와 숫자는 ffmpeg 로 직접
 * 그리는 쪽이 한글이 또렷하고 장당 0원이다.
 *
 * 그림 목록과 완전히 갈라 둔다. 한쪽에만 들어가야 돈 계산이 맞는다.
 */
export function cardShots(prompts, { assetDir, force = false }) {
  const todo = [];
  const skipped = [];

  for (const p of prompts || []) {
    if (!p?.shot_id) continue;
    const text = String(p.card_text || '').trim();
    if (!text) continue;
    const file = path.join(assetDir, `${p.shot_id}.png`);
    if (!force && hasUsableFile(file)) {
      skipped.push({ shot_id: p.shot_id, reason: '이미 있습니다', file });
      continue;
    }
    todo.push({ shot_id: p.shot_id, card_text: text, file });
  }

  return { todo, skipped };
}

export function shotsToGenerate(prompts, { assetDir, force = false }) {
  const todo = [];
  const skipped = [];

  for (const p of prompts || []) {
    if (!p?.shot_id) continue;
    // 카드로 그릴 샷은 여기서 빠진다. cardShots 가 맡는다.
    if (String(p.card_text || '').trim()) {
      skipped.push({ shot_id: p.shot_id, reason: '글자 카드로 그립니다 (0원)' });
      continue;
    }
    if (!p.image_prompt || !String(p.image_prompt).trim()) {
      skipped.push({ shot_id: p.shot_id, reason: '화면 프롬프트가 비어 있습니다' });
      continue;
    }
    const file = path.join(assetDir, `${p.shot_id}.png`);
    if (!force && hasUsableFile(file)) {
      skipped.push({ shot_id: p.shot_id, reason: '이미 있습니다', file });
      continue;
    }
    todo.push({ ...p, file });
  }

  return { todo, skipped };
}

/** 비용 추정. 상한을 걸기 위한 기준이지 청구서가 아니다. */
export function estimateUsd(count, modelKey = DEFAULT_IMAGE_MODEL) {
  const usd = modelFor(modelKey).usdPerImage * Math.max(0, count);
  return Math.round(usd * 10000) / 10000;
}

/**
 * 샷 목록대로 이미지를 만든다.
 *
 * 반환: { made, skipped, failed, spentUsd, stoppedBy }
 *   stoppedBy 가 'budget' 이면 상한에 걸려 멈춘 것이다. 나머지 샷은
 *   같은 명령을 다시 돌리면 이어서 만든다.
 */
export async function generateImages(prompts, {
  assetDir,
  token,
  modelKey = DEFAULT_IMAGE_MODEL,
  /* 이 편에 나오는 사람들 [{ name, photo }]. 사진 주소가 있는 사람이
     나오는 샷은 **그 사진을 참조로** 그린다 — 글로만 적으면 "그 조건에
     맞는 아무 얼굴"이 나오고, 참조를 주면 실제로 닮는다.
     운영자 요청(2026-11-03): "그림이 진짜 선수 같은 느낌이었으면". */
  people = [],
  /* 사람이 나오는 샷을 **받은 사진을 그림으로 바꿔** 만들지.
     2026-11-11 운영자: "전달해준 사진을 지브리 스타일로 그려서
     사용한다. 워터마크만 나오지 않게 한다. 그리고 나머지 설명의
     그림은 해당 팀 유니폼 색상을 맞춰서 그려진 그림으로 사용한다."
     끄면 전처럼 글로 그린다(화풍 비교용). */
  usePhotos = true,
  maxUsd = DEFAULT_MAX_USD,
  force = false,
  client = null,
  onProgress = null,
  sleepFn = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  fs.mkdirSync(assetDir, { recursive: true });

  const api = client || createClient({ token, sleepFn });
  const { todo, skipped } = shotsToGenerate(prompts, { assetDir, force });

  // 이름 → 사진 주소. 주소가 아닌 것은 안 담는다.
  const photoOf = new Map();
  // 예비 주소. 본 사진에서 얼굴을 못 찾으면 이쪽으로 한 번 더 해 본다.
  const sparePhotoOf = new Map();
  // ── 한 편의 그림 바탕을 하나로 맞춘다 (2026-11-07 운영자) ──
  //
  //   "다 좋은데 그림에 선수 사진이 너무 다른 그림과 차이가 나,
  //    지브리 스타일로 만들어 달라니…"
  //   "선수 사진만 갑자기 캐리커처가 나오니 이상하잖아"
  //   "앞으로 전체 그림톤이 유사하게 지브리 톤으로 맞춰줘"
  //
  // 원인은 프롬프트가 아니라 **모델**이었다. 참조 샷은 flux-pulid 가
  // 그리는데 그건 flux-dev 위에 얹혀 있고, 나머지 샷은 flux-schnell 이
  // 그렸다. 바탕이 다르니 결이 다르다.
  //
  // id_weight 를 0.7 → 0.5 → 0.35 로 내려도 안 없어졌던 까닭이 이것이다.
  // 세기를 아무리 낮춰도 **다른 모델이 그린 그림**인 것은 그대로다.
  //
  // 그래서 이 편에 참조 샷이 하나라도 있으면 나머지도 같은 바탕으로
  // 그린다. 비싸지지만(장당 $0.003 → $0.025) 한 편의 그림이 한 결로
  // 나온다. 톤이 튀는 것보다 그 값이 싸다.
  for (const p of people || []) {
    const name = String(p?.name || '').trim();
    const photo = mainPhoto(p);
    if (name && /^https?:\/\//.test(photo)) photoOf.set(name, photo);
    const spare = sparePhoto(p);
    if (name && /^https?:\/\//.test(spare)) sparePhotoOf.set(name, spare);
  }

  // ── 사람 샷은 **받은 사진을 그림으로 바꿔** 쓴다 (2026-11-11) ──
  //
  // 운영자: "준 이미지 중에 차라리 하나씩 골라서 그대로 그려서 써라.
  //          등번호 이런 거 맞추면 뭐하나, 그림이 어색하기만 하다."
  //
  // 맞는 말이다. 글로 그리면 지어내야 할 것이 너무 많다 — 얼굴, 몸,
  // 자세, 유니폼 색, 모자 마크, 팔 개수. 12화에서 그 전부가 틀렸다.
  // 사진에서 그리면 **지어낼 것이 없다.** 닮음도 비율도 자세도
  // 유니폼도 등번호도 사진에 이미 들어 있다.
  //
  // 그래서 사람이 나오는 샷은 그 사람의 사진 하나를 골라 화풍만
  // 바꾼다. 사람이 없는 샷(빈 구장, 물건, 글자 카드)은 그대로 둔다 —
  // 운영자가 "중간 그림은 좋다" 고 한 그쪽이다.
  //
  // 한 사람에게 사진이 여러 장이면 샷마다 **돌려 쓴다.** 같은 사진이
  // 연달아 나오면 영상이 멈춰 보인다.
  const photosOf = new Map();
  // 사람마다 **팀 색 유니폼 문장**도 같이 들고 있는다. 사진을 그대로
  // 베끼지 않고 이 색으로 다시 칠한다 (2026-11-12 운영자).
  const uniformOf = new Map();
  // 사진마다 적어 둔 **아래 자를 비율**(주소 → 비율). 비어 있으면 재서 자른다.
  const cropOf = new Map();
  // **정장 사진**의 주소. 여기 든 사진에는 유니폼을 안 입힌다.
  const suitPhotos = new Set();
  const manyPhotos = new Set();
  if (usePhotos) {
    for (const p of people || []) {
      const name = String(p?.name || '').trim();
      const list = allPhotosOf(p);
      if (name && list.length) {
        photosOf.set(name, list);
        for (const [url, v] of photoCropsOf(p)) cropOf.set(url, v);
        for (const url of suitPhotosOf(p)) suitPhotos.add(url);
        for (const url of manyPhotosOf(p)) manyPhotos.add(url);
        // ⚠️ `fromPhoto: true` — 이 표는 **사진에서 그리는 샷에만** 쓰인다
        //    (repaintPrompt). 거기서는 등번호를 요구하지 않는다. "등에 큰
        //    글씨로 42" 는 색이 아니라 **자세 지시**라, 사진이 정한 자세와
        //    싸워서 몸을 돌려 놓는다 — 22화에서 투구 사진이 "등은 뒤를 보고
        //    얼굴은 앞을 보는" 그림이 됐다(운영자: "괴물인가?").
        uniformOf.set(
          name,
          uniformClause({ team: p?.team, number: p?.number, role: p?.role, fromPhoto: true })
        );
      }
    }
  }
  const photoTurn = new Map(); // 사람마다 몇 번째 사진을 쓸 차례인가

  // 사진에서 그리는 샷이 있으면 나머지도 그 바탕으로 맞춘다.
  //
  // ⚠️ 사람이 모델을 **직접 골랐으면 그 말을 따른다.** 화풍을 비교해
  //    보려고 일부러 schnell 을 고르는 일이 있다.
  const refBase = modelFor(REPAINT_MODEL).baseModel;
  // 기본값 그대로 들어왔으면 "사람이 안 골랐다"로 본다. 호출하는 쪽이
  // 늘 값을 채워 보내서 "안 줬다"를 따로 알 수가 없다.
  const modelGiven = modelKey !== DEFAULT_IMAGE_MODEL;
  if (photosOf.size && refBase && !modelGiven) {
    modelKey = refBase;
    onProgress?.(
      `사진에서 그리는 샷이 있어서 나머지도 ${refBase} 로 그립니다 — 한 편의 결을 맞춥니다.`
    );
  }


  const made = [];
  const failed = [];
  let spentUsd = 0;
  let stoppedBy = null;

  // ── 같은 사진으로 그린 그림은 **나눠 쓴다** (2026-11-25 운영자) ──
  //
  //   "아님 전달해준 사진을 상황에 따라 반복하는 것은 어떤가?"
  //
  // 전에는 사진을 돌려가며 고르기만 하고 **샷마다 새로 그렸다.** 사진이
  // 여섯 장인데 사람 샷이 열넷이면 같은 사진을 두세 번 다시 그린 셈이라,
  // 돈은 그만큼 더 나가면서 화면에는 어차피 같은 구도가 돌아왔다
  // (22화에서 전광판 사진이 세 번 나왔다).
  //
  // 이제 한 번만 그리고 파일을 복사한다. 그 샷이 $0.05 에서 0원이 된다.
  //
  // ⚠️ **같은 장면 안에서는 나눠 쓰지 않는다.** 2026-11-04 에 한 장면의
  //    인물 샷을 묶어 그림 하나로 쓰게 했다가 "야구장 같은 현장감을 넣어
  //    달라"는 말을 들었다 — 한 장면이 통째로 정지 그림 한 장이 됐기
  //    때문이다. 그래서 장면이 다를 때만 복사하고, 같으면 새로 그린다.
  //
  // 사진 주소 → { file, scene, shot_id }
  const madeFromPhoto = new Map();

  /** 이 샷에 쓸 사진. photoTurn 을 **건드리지 않고** 엿본다(비용 계산용). */
  const peekPhoto = (name) => {
    const list = photosOf.get(name) || null;
    if (!list || !list.length) return null;
    return list[(photoTurn.get(name) || 0) % list.length];
  };
  /** 그 사진으로 이미 그린 게 있고, 그 샷이 **다른 장면**이면 나눠 쓸 수 있다. */
  const reusableFor = (url, sceneNumber) => {
    if (!url) return null;
    const hit = madeFromPhoto.get(url);
    if (!hit || hit.scene === sceneNumber) return null;
    return fs.existsSync(hit.file) ? hit : null;
  };

  const perImage = modelFor(modelKey).usdPerImage;

  for (const [i, shot] of todo.entries()) {
    // 잔액이 떨어졌으면 남은 것은 **걸어 보지도 않는다.**
    if (stoppedBy === 'credit') {
      failed.push({ shot_id: shot.shot_id, reason: '잔액이 떨어져 만들지 않았습니다' });
      continue;
    }
    // 상한을 넘기 **전에** 멈춘다. 넘은 다음에 세면 이미 쓴 뒤다.
    // ⚠️ 참조 모델이 더 비싸므로 **그 샷의 값**으로 센다. 싼 값으로
    //    세면 상한을 넘겨 놓고 넘은 줄 모른다.
    // ⚠️ 나눠 쓰는 샷은 **0원**이다. 그걸 안 보면 상한에 걸려 멈춘 뒤에
    //    복사만 하면 되는 샷까지 못 만든다.
    const whoNext = String(shot.person || '').trim();
    const peeked = peekPhoto(whoNext);
    const nextCost = reusableFor(peeked, shot.scene_number)
      ? 0
      : peeked
        ? modelFor(REPAINT_MODEL).usdPerImage
        : perImage;
    if (spentUsd + nextCost > maxUsd) {
      stoppedBy = 'budget';
      for (const rest of todo.slice(i)) {
        failed.push({ shot_id: rest.shot_id, reason: `비용 상한 $${maxUsd}에 걸려 만들지 않았습니다` });
      }
      break;
    }

    const who = String(shot.person || '').trim();

    // 받아 둔 사진이 있는 사람이면 **그 사진을 그림으로 바꾼다.**
    const pool = photosOf.get(who) || null;
    let fromPhoto = pool && pool.length ? pool[(photoTurn.get(who) || 0) % pool.length] : null;
    if (fromPhoto) photoTurn.set(who, (photoTurn.get(who) || 0) + 1);

    // ── 이미 그린 사진이면 나눠 쓴다 (0원) ──
    const already = reusableFor(fromPhoto, shot.scene_number);
    if (already) {
      try {
        fs.copyFileSync(already.file, shot.file);
        made.push({
          shot_id: shot.shot_id,
          file: shot.file,
          bytes: fs.statSync(shot.file).size,
          attempts: 0,
          reusedFrom: already.shot_id,
        });
        onProgress?.(
          `이미지 ${i + 1}/${todo.length} — ${shot.shot_id} (장면 ${shot.scene_number})` +
            `  ♻️ ${already.shot_id} 그림을 나눠 씁니다 (0원)`
        );
        continue;
      } catch {
        // 복사가 안 되면 그냥 새로 그린다. 빈 화면을 남기지 않는다.
      }
    }

    // ── flux-pulid(참조 모델)를 **버렸다** (2026-11-11) ──
    //
    // 운영자: "옛 경로로 인하여 문제가 된다면 옛 경로를 버리거나
    //          규칙을 바꿔라"
    //
    // 그 경로가 12화에서 두 가지를 망쳤다.
    //   · 뒷모습 샷이 **실사**로 나왔다 — 화풍을 붙잡는 문구가 거의
    //     전부 얼굴 이야기인데 뒷모습엔 얼굴이 없다
    //   · 얼굴이 나오는 샷도 **안 닮았다** — id_weight 를 0.35 까지
    //     내려 둔 터라 닮음이 거의 안 남는다
    //
    // 닮게 그리는 일은 이제 '사진을 그림으로 바꾸기'(kontext)가 한다.
    // 거기서는 사진이 그대로 바탕이라 닮음·비율·유니폼·등번호가
    // 전부 따라온다. 중간에 낀 길을 둘 까닭이 없다.
    let reference = fromPhoto;
    let useKey = fromPhoto ? REPAINT_MODEL : modelKey;
    let shotCost = modelFor(useKey).usdPerImage;

    onProgress?.(
      `이미지 ${i + 1}/${todo.length} — ${shot.shot_id} (장면 ${shot.scene_number})` +
        (fromPhoto ? `  🖼 ${who} 사진을 그림으로` : '')
    );

    let lastError = null;
    let done = false;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !done; attempt++) {
      try {
        // 사진에서 그리는 샷은 **지시문도 다르다.** 화면을 설명하는
        // 글이 아니라 "이 사진을 그림으로 바꿔라" 다.
        let prompt = shot.image_prompt;
        let ref = reference;
        if (fromPhoto && attempt === 1) {
          // 워터마크는 잘라서 안 보여준다. 실패하면 원래 주소 그대로.
          //
          // ⚠️ 기획 파일에 `아래` 를 적어 뒀으면 **그 값을 쓰고 재지 않는다.**
          //    사진을 눈으로 다 보고 적은 값이라 재는 쪽보다 정확하다.
          //    `아래: 0` 은 "자르지 말라"는 뜻이다 — 0 도 값이다.
          const 못박음 = cropOf.has(fromPhoto);
          const c = await cropToDataUri(fromPhoto, {
            crop: 못박음 ? { ...DEFAULT_CROP, bottom: cropOf.get(fromPhoto) } : DEFAULT_CROP,
            measure: !못박음,
          });
          if (c.needsNewPhoto) {
            onProgress?.(`  ${shot.shot_id} — ${c.reason}`);
          } else {
            ref = c.url;
          }
        }
        if (fromPhoto) {
          // ⚠️⚠️ 정장 사진에는 유니폼을 적지 않는다 (2026-11-26, 24화).
          //    시상식 사진에 팀 색 유니폼 문장이 붙으면 둘이 싸워서
          //    **양복 위에 야구 모자**가 씌워지고, 모자가 생기면 거기에
          //    없는 마크(`B`)까지 그려진다. 사진이 옷을 정한다.
          // ⚠️⚠️ 여럿이 나온 사진도 마찬가지다 (2026-11-30, 26화).
          //    한 장에 세 팀이 섞여 있는데 한 팀 색을 적으면 셋을 다
          //    그 색으로 칠하라는 말이 된다. 옷은 사진이 정한다.
          const 정장 = suitPhotos.has(fromPhoto);
          const 여럿 = manyPhotos.has(fromPhoto);
          prompt = repaintPrompt({ name: who }, null, {
            정장,
            // 여럿 사진은 옷을 사진이 정한다. 빈 문자열만 넘기면
            // repaintPrompt 가 "모자는 민무늬 천" 으로 떨어져 **모자를
            // 만들어 낸다**(2026-12-04). 옷 이야기를 아예 안 하게 한다.
            옷없음: 여럿,
            uniform: 여럿 ? '' : 정장 ? suitClause() : uniformOf.get(who) || '',
          });
          reference = ref;
        }
        const result = await api.generate(prompt, {
          modelKey: useKey,
          aspectRatio: ASPECT_RATIO,
          referenceImage: ref,
        });
        // 호출이 성공한 시점에 돈이 나갔다. 내려받기가 실패해도 쓴 건 쓴 거다.
        spentUsd += result.usdEstimate ?? shotCost;

        // ⚠️ 2026-11-18. **주소를 로그에 찍는다.** 결과물(artifact)은 Azure 에
        //    있는데 이 컨테이너에서 그 호스트가 막혀 있다 — 그래서 **내가 만든
        //    그림을 내가 못 본다.** 규칙 15("55장을 돌리기 전에 몇 장 먼저 보고
        //    보여 준다")가 사람에게만 기대고 있었다.
        //    같은 날 미리보기 쪽 네 자리를 고쳤는데 **본편을 빼먹었다** —
        //    53장을 만드는 자리가 여기다. 19화에서 그래서 한 장도 못 봤다.
        onProgress?.(`  ${shot.shot_id} — ${result.url}`);
        const bytes = await api.download(result.url);
        if (!looksLikeImage(bytes)) {
          throw new Error(`내려받은 파일이 이미지가 아닙니다 (${bytes?.length ?? 0}바이트)`);
        }

        // 임시 이름으로 쓴 뒤 바꿔 단다. 쓰는 도중에 죽어도 반쪽짜리
        // 파일이 제 이름으로 남지 않는다 — 다음 실행이 그걸 "있다"고 볼 테니까.
        const tmp = `${shot.file}.part`;
        fs.writeFileSync(tmp, bytes);
        fs.renameSync(tmp, shot.file);

        // 사진에서 그렸으면 장부에 적는다 — 같은 사진이 또 걸리면 나눠 쓴다.
        if (fromPhoto) {
          madeFromPhoto.set(fromPhoto, {
            file: shot.file,
            scene: shot.scene_number,
            shot_id: shot.shot_id,
          });
        }

        made.push({ shot_id: shot.shot_id, file: shot.file, bytes: bytes.length, attempts: attempt });
        done = true;
      } catch (err) {
        lastError = err;
        // 잔액이 없으면 다시 거는 것이 의미가 없다. 바깥 루프도 멈춘다.
        if (isOutOfCredit(err)) {
          stoppedBy = 'credit';
          onProgress?.(`  ${shot.shot_id} — 잔액이 떨어졌습니다. 남은 샷은 걸지 않습니다.`);
          break;
        }
        // ⚠️ 사진에서 그리다 막히면 **글로 그리는 쪽으로 내려간다.**
        //    12화에서 55장이 통째로 자리표시가 된 적이 있다. 한 길이
        //    막혔을 때 빈 화면을 남기는 것이 가장 나쁘다.
        if (fromPhoto && !isOutOfCredit(err)) {
          fromPhoto = null;
          reference = null;
          useKey = modelKey;
          shotCost = modelFor(useKey).usdPerImage;
          onProgress?.(
            `  ${shot.shot_id} — 사진에서 못 그렸습니다(${err.message?.slice(0, 60)}). 글로 그립니다.`
          );
          attempt -= 1;
          continue;
        }
        const canRetry = err?.retryable !== false && attempt < MAX_ATTEMPTS;
        if (!canRetry) break;
        // 한도(429)에 걸렸으면 **알려 준 만큼** 기다린다. 2초만 쉬고 다시
        // 걸면 또 걸린다 — 실행 #39 에서 그렇게 세 번을 날렸다.
        const wait = retryAfterMs(err) ?? 2000 * attempt;
        onProgress?.(
          `  ${shot.shot_id} 실패 (${attempt}/${MAX_ATTEMPTS}) — ${err.message} ` +
            `${Math.round(wait / 1000)}초 쉬었다 다시 겁니다.`
        );
        await sleepFn(wait);
      }
    }

    if (!done) {
      failed.push({ shot_id: shot.shot_id, reason: lastError?.message || '알 수 없는 이유' });
    }
  }

  return {
    made,
    skipped,
    failed,
    spentUsd: Math.round(spentUsd * 10000) / 10000,
    stoppedBy,
    model: modelFor(modelKey).model,
  };
}
