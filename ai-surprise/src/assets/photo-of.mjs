// 사람 하나에서 **대표 사진 주소**를 꺼낸다.
//
// ─────────────────────────────────────────────────────────────
// 왜 있나 (2026-11-09)
// ─────────────────────────────────────────────────────────────
//
// 기획 파일에 사진을 적는 모양이 둘이다.
//
//   옛 모양  { "photo": "...", "photo_예비": "..." }
//   새 모양  { "photos": [ { "url": "...", "쓰임": "투구" }, ... ] }
//
// 새 모양은 리페인트를 만들면서 들였다 — 샷마다 다른 자세의 사진이
// 필요해서다. 그런데 **리페인트만 새 모양을 읽는다.** 본편 그림
// (images.mjs), 인물 시트(portrait.mjs), 화풍 미리보기(preview.mjs),
// 소재 레코드(model.mjs), 닮음 판정(visuals.mjs) 은 전부 `photo` 만 본다.
//
// 그래서 11화 사람 다섯의 photo 를 photos 로 바꿨더니 **본편에서 그
// 다섯의 얼굴 참조가 통째로 사라질 뻔했다.** 그림은 그대로 나오니
// 오류도 안 난다 — 얼굴만 남의 얼굴이 된다.
//
// 한쪽을 손으로 맞춰 두는 식은 또 어긋난다. 읽는 자리를 하나로 모은다.

/** 대표 사진 주소. 없으면 빈 문자열. */
export function photoOf(p) {
  const direct = String(p?.photo || '').trim();
  if (direct) return direct;
  for (const row of Array.isArray(p?.photos) ? p.photos : []) {
    const url = String(row?.url || row || '').trim();
    if (url) return url;
  }
  return '';
}

/** 예비 사진 주소. 대표가 죽었을 때 쓴다. 없으면 빈 문자열. */
export function sparePhotoOf(p) {
  const direct = String(p?.photo_예비 || '').trim();
  if (direct) return direct;
  const rows = (Array.isArray(p?.photos) ? p.photos : [])
    .map((r) => String(r?.url || r || '').trim())
    .filter(Boolean);
  // 대표가 photos[0] 이면 예비는 photos[1] 이다.
  return String(p?.photo || '').trim() ? rows[0] || '' : rows[1] || '';
}

/**
 * 이 사람에게 받아 둔 **사진 전부**. 주소만 추린다.
 *
 * 2026-11-11 운영자: "준 이미지 중에 차라리 하나씩 골라서 그대로
 * 그려서 써라. 등번호 이런 거 맞추면 뭐하나, 그림이 어색하기만 하다."
 *
 * 사람 샷을 글로 그리지 않고 **받은 사진을 그림으로 바꿔** 쓰려면
 * 한 사람의 사진을 여러 장 알아야 한다. 샷마다 다른 사진을 돌려 쓴다.
 */
export function allPhotosOf(p) {
  const out = [];
  const push = (u) => {
    const url = String(u || '').trim();
    if (/^https?:\/\//.test(url) && !out.includes(url)) out.push(url);
  };
  push(p?.photo);
  for (const row of Array.isArray(p?.photos) ? p.photos : []) push(row?.url || row);
  push(p?.photo_예비);
  return out;
}

/**
 * 사진마다 적어 둔 **아래 자를 비율**. 주소 → 비율.
 *
 * ⚠️⚠️ 2026-11-26. 리페인트(`repaintJobs`)는 기획 파일의 `아래` 를
 * 읽는데 **본편(images.mjs)은 안 읽고 있었다.** 그래서 미리보기에서
 * 0 을 적어 멀쩡하던 세로 사진이 본편에서는 기본 12% 가 잘렸다
 * (647x903 에서 108px — 발목이 날아간다).
 *
 * `allPhotosOf` 가 주소만 돌려주느라 중간에 값이 날아간 것이다.
 * 읽는 자리를 하나로 모으되 주소 목록의 모양은 건드리지 않는다.
 *
 * ⚠️ **0 도 값이다.** `>= 0` 으로 본다 — `아래: 0` 은 "자르지 말라"는
 *    뜻이고, 비워 둔 것은 "재서 알아서 잘라라" 다.
 */
export function photoCropsOf(p) {
  const out = new Map();
  for (const row of Array.isArray(p?.photos) ? p.photos : []) {
    const url = String(row?.url || '').trim();
    const v = Number(row?.아래);
    if (/^https?:\/\//.test(url) && Number.isFinite(v) && v >= 0 && !out.has(url)) {
      out.set(url, v);
    }
  }
  return out;
}

/**
 * **정장 사진**의 주소들. 시상식·인터뷰처럼 유니폼을 안 입은 사진이다.
 *
 * ⚠️⚠️ 2026-11-26. 24화(시상식 편)에서 터졌다. 사진에서 그리는 샷에는
 * 늘 팀 색 유니폼 문장이 따라붙는데(`uniformClause`), 원본이 **정장**
 * 사진이면 그 문장과 사진이 싸운다. 모델이 둘을 섞어 **양복 위에 야구
 * 모자**를 씌웠고, 모자가 생기니 거기에 `B` 라는 없는 마크까지 그렸다.
 * 한 장은 아예 사진을 버리고 `S` 가 박힌 모르는 선수를 그렸다.
 *
 * 규칙 13 과 같은 자리다 — 사진이 자세와 옷을 정하는데 글로 다른 옷을
 * 얹으면 둘 중 하나가 진다. 그러니 **정장 사진에는 유니폼을 적지 않는다.**
 */
export function suitPhotosOf(p) {
  const out = new Set();
  for (const row of Array.isArray(p?.photos) ? p.photos : []) {
    const url = String(row?.url || '').trim();
    if (/^https?:\/\//.test(url) && row?.정장 === true) out.add(url);
  }
  return out;
}

/**
 * **여럿이 나온 사진**의 주소들. 한 장에 사람이 둘 이상인 사진이다.
 *
 * ⚠️⚠️ 2026-11-30. 26화(포수 FA 3인)에서 나왔다. 세 주인공이 한 장에
 * 나란히 선 사진을 받았는데, 셋의 팀이 전부 다르다 — 빨강·검정·주황.
 * 그런데 사진에서 그리는 샷에는 늘 **한 사람 몫의** 팀 색 유니폼
 * 문장이 붙는다(`uniformClause`). 그대로 두면 "전부 주황으로 칠해라"가
 * 돼서, 24화 정장 사고(`suitPhotosOf`)와 **똑같은 자리**에서 터진다.
 *
 * 그래서 이 칸이 붙은 사진에는 **유니폼 문장을 아예 안 붙인다.**
 * 옷은 사진이 정한다 — 규칙 13 그대로, 사진이 이미 말하고 있는 것을
 * 글로 다시 적지 않는다.
 *
 * ⚠️ 등번호도 같이 빠진다. `fromPhoto` 가 이미 번호를 빼지만(규칙 27),
 *    여럿 샷은 애초에 "누구의" 번호인지가 없다.
 */
export function manyPhotosOf(p) {
  const out = new Set();
  for (const row of Array.isArray(p?.photos) ? p.photos : []) {
    const url = String(row?.url || '').trim();
    if (/^https?:\/\//.test(url) && row?.여럿 === true) out.add(url);
  }
  return out;
}
