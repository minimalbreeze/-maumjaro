# 시즌2 채널 캐릭터 '브리(Bree)' — 디자인 시안

같은 장면 하나를 그림체 4가지로, 그림체마다 2장씩 = **8장**.
시안만 만든다 — 영상·렌더·업로드는 하지 않는다.

## 브리

| | |
|---|---|
| 한마디 | **미워할 수 없는, 호불호 없는 장꾸 고양이** |
| 털 | 부드러운 회색, 무늬 없음 |
| 몸 | 통통함 |
| 얼굴 | 둥근 얼굴, **큰 눈**(노란색) |
| 표정 | 살짝 올라간 입꼬리 — 능청 |
| 앞발 | **하나만** 흰 양말, 나머지 셋은 회색 |
| 꼬리 | **끝만** 조금 진한 회색 |
| 목 | 짧은 갈색 천 띠 |

## 장면 (8장 공통)

눈 오는 밤. 나무 창틀의 큰 창. 창 옆 낮은 원목 장 위에 LP 턴테이블.
스탠드 하나의 따뜻한 빛. **사람 없음. 글자 없음.** 16:9.

**구도 (2026-12-10 추가)**

- 턴테이블을 **화면 앞쪽에 크게**, **살짝 위에서 내려다보는** 각도
- 검은 LP 가운데 **동그란 종이 라벨이 또렷하게** 보일 것
- 라벨은 **단색 원, 글자 없이** — 나중에 곡마다 색을 갈아 끼운다
- 브리는 **얼굴·몸 전체가** 보일 것. 잘리거나 가구에 가리지 않게

같은 그림체의 두 장은 **브리가 어디 있느냐만** 다르다 —
`a`는 턴테이블 옆 장 위, `b`는 창가 방석.
턴테이블과 라벨은 둘 다 앞쪽에 크게 둔다.

## 모델

| | |
|---|---|
| 모델 | `black-forest-labs/flux-1.1-pro-ultra` |
| 비율 | `aspect_ratio: 16:9` → **2752 x 1536** |
| 형식 | PNG, `raw: false`, `safety_tolerance: 2` |
| 시드 | 장마다 고정 (아래에 적음) |

⚠️ **왜 `flux-1.1-pro` 가 아니라 `-ultra` 인가.**
`flux-1.1-pro` 와 `flux-dev` 는 한 변이 **1440px 까지**다. 16:9 로 뽑으면
1440 x 816 이 나와서 "1920x1080 이상" 을 못 맞춘다. 같은 flux-1.1-pro
계열에서 해상도가 되는 것이 `-ultra` 라 그쪽을 썼다. `schnell` 은 쓰지 않았다.
바꾸려면 `--model` 로 지정한다.

## 비용

| | |
|---|---|
| 모델 | `flux-1.1-pro-ultra` · 공시가 **$0.06 / 장** |
| 시안 | 8장 |
| 프롬프트 조정 시험 | 5장 (아래 '프롬프트를 네 번 고친 기록') |
| **합계 13장** | **$0.78** |

Replicate 예측 기록으로 센 것이다 — 2026-12-10 에 `flux-1.1-pro-ultra`
예측이 정확히 13건이다. 실제 청구액은 사용량 화면에서 확인한다.

맨 처음 8장은 전부 `fetch failed` 로 죽었는데, 요청이 모델에 닿기 전에
끊어진 것이라 **비용이 들지 않았다**(Node 전역 fetch 가 HTTPS_PROXY 를
안 읽는다 — `NODE_USE_ENV_PROXY=1` 로 돌려야 한다).

## 만드는 법

```
NODE_USE_ENV_PROXY=1 node s2/bree-concept/generate.mjs
NODE_USE_ENV_PROXY=1 node s2/bree-concept/generate.mjs --only 2-cel-b   # 한 장만 다시
node s2/bree-concept/generate.mjs --print                               # 프롬프트만 보기
```

⚠️ **`NODE_USE_ENV_PROXY=1` 이 없으면 전부 `fetch failed` 다.**
Node 의 전역 fetch 는 `HTTPS_PROXY` 를 스스로 읽지 않는다(curl 은 읽는다).

토큰은 환경의 **네트워크 시크릿**(`api.replicate.com`, Bearer)에 있고
프록시가 요청에 헤더를 끼워 넣는다. 코드는 자리표시자만 보내고
진짜 값은 모른다 — 코드에도 이 문서에도 적지 않는다.

## 그림체

| 번호 | 그림체 | 파일 |
|---|---|---|
| ① | 따뜻한 과슈(불투명 수채) | `1-gouache-a.png` · `1-gouache-b.png` |
| ② | 일본 셀 애니풍 배경화 | `2-cel-a.png` · `2-cel-b.png` |
| ③ | 플랫 벡터 일러스트 | `3-vector-a.png` · `3-vector-b.png` |
| ④ | 수채 동화책 | `4-storybook-a.png` · `4-storybook-b.png` |

②는 **특정 작품·스튜디오 이름을 프롬프트에 넣지 않았다.** 기법으로만 적었다
(셀 배경화, 선화, 플랫 셀 셰이딩, 에어브러시 그라데이션).

---

## 보낸 프롬프트 그대로

아래는 `generate.mjs --print` 가 찍어 준 것이다. 문서와 실제로 보내는 글이
어긋나지 않게 한 군데(`generate.mjs`)에서만 만든다.

### 1-gouache-a — 따뜻한 과슈(불투명 수채)
seed `11402`

```
A warm gouache painting on textured paper — opaque matte pigment, visible soft brush strokes, chalky blended colour, hand-painted illustration, not a photograph. No text, no lettering, no signature and no watermark anywhere. A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record’s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window. Bree is a chubby grey cat — plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker. She sits upright on the cabinet beside the turntable, facing the viewer.
```

### 1-gouache-b — 따뜻한 과슈(불투명 수채)
seed `24508`

```
A warm gouache painting on textured paper — opaque matte pigment, visible soft brush strokes, chalky blended colour, hand-painted illustration, not a photograph. No text, no lettering, no signature and no watermark anywhere. A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record’s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window. Bree is a chubby grey cat — plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker. She sits upright on a cushion in the window nook behind the cabinet, facing the viewer.
```

### 2-cel-a — 일본 셀 애니풍 배경화
seed `11503`

```
A hand-painted Japanese cel-animation background plate — crisp clean line work, flat cel shading with soft airbrushed gradients, simplified forms, painted light bloom, anime background illustration, not a photograph. No text, no lettering, no signature and no watermark anywhere. A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record’s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window. Bree is a chubby grey cat — plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker. She sits upright on the cabinet beside the turntable, facing the viewer.
```

### 2-cel-b — 일본 셀 애니풍 배경화
seed `24609`

```
A hand-painted Japanese cel-animation background plate — crisp clean line work, flat cel shading with soft airbrushed gradients, simplified forms, painted light bloom, anime background illustration, not a photograph. No text, no lettering, no signature and no watermark anywhere. A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record’s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window. Bree is a chubby grey cat — plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker. She sits upright on a cushion in the window nook behind the cabinet, facing the viewer.
```

### 3-vector-a — 플랫 벡터 일러스트
seed `11604`

```
A flat vector illustration — clean geometric shapes, bold simplified silhouettes, a small palette of flat colours, crisp edges, two-tone shadows, no texture and no photographic detail, not a photograph. No text, no lettering, no signature and no watermark anywhere. A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record’s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window. Bree is a chubby grey cat — plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker. She sits upright on the cabinet beside the turntable, facing the viewer.
```

### 3-vector-b — 플랫 벡터 일러스트
seed `24710`

```
A flat vector illustration — clean geometric shapes, bold simplified silhouettes, a small palette of flat colours, crisp edges, two-tone shadows, no texture and no photographic detail, not a photograph. No text, no lettering, no signature and no watermark anywhere. A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record’s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window. Bree is a chubby grey cat — plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker. She sits upright on a cushion in the window nook behind the cabinet, facing the viewer.
```

### 4-storybook-a — 수채 동화책
seed `11705`

```
A soft watercolour picture-book illustration — delicate wet-on-wet washes, visible cold-press paper grain, light pencil outlines showing through, warm muted palette, tender storybook feel, not a photograph. No text, no lettering, no signature and no watermark anywhere. A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record’s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window. Bree is a chubby grey cat — plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker. She sits upright on the cabinet beside the turntable, facing the viewer.
```

### 4-storybook-b — 수채 동화책
seed `24811`

```
A soft watercolour picture-book illustration — delicate wet-on-wet washes, visible cold-press paper grain, light pencil outlines showing through, warm muted palette, tender storybook feel, not a photograph. No text, no lettering, no signature and no watermark anywhere. A snowy winter night, seen from slightly above. In an empty room with no people, a vintage turntable sits large in the foreground on a low oak cabinet; the black record’s round centre label is a blank circle of one flat colour. A tall lamp glows warm amber, and snow falls beyond the wooden-framed window. Bree is a chubby grey cat — plain unmarked fur, round face, big yellow eyes, a sly little smile, a short brown cloth band at her neck, one white front paw and three grey ones, her tail tipped slightly darker. She sits upright on a cushion in the window nook behind the cabinet, facing the viewer.
```

---

## 프롬프트를 네 번 고친 기록

한 장씩 뽑아 보고 고쳤다. 왜 이 모양이 됐는지 남겨 둔다.

| | 바꾼 것 | 나온 것 |
|---|---|---|
| 1차 | 장면을 길게, 그림체를 **끝에** | **사진처럼** 나왔다. 과슈 흔적이 하나도 없다 |
| 2차 | 그림체를 **맨 앞**으로 | 일러스트가 됐다. 대신 **목띠와 흰 양말이 빠졌다** |
| 3차 | 브리를 앞으로, 앞발이 보이게 | **창밖에 사람이 다섯 명** 생겼다(금지가 끝에 있었다) |
| 4차 | 금지를 앞으로, 장면을 끝으로 | **눈과 밤이 통째로 날아가고** 왼쪽 아래에 `Ree` 서명 |
| 최종 | **100낱말대로 줄이고** 금지를 그림체 바로 뒤에 | 눈·밤·라벨·목띠 다 나왔다 |

**배운 것.** flux 는 앞쪽을 세게 듣고 뒤쪽을 흘려듣는다.
순서만 바꾸면 흘려듣는 자리가 옮겨갈 뿐이다. **답은 짧게 쓰는 것이었다.**
넣고 싶은 말을 다 넣으면 뒤쪽 절반은 없는 것과 같다.

흰 양말은 `one is white` 로는 **둘 다 희게** 나왔다.
`one white front paw and three grey ones` 처럼 **수를 박아야** 한다.

## 손본 것

`1-gouache-a.png` 왼쪽 아래에 모델이 `Bree` 라고 **서명을 했다.**
프롬프트에 `no signature` 를 넣고도 그랬다. 글자 금지라 지웠다 —
옆의 깨끗한 벽을 140x66 떠서 가장자리를 흐린 뒤 덮었다
(`art/그림규칙.md` 의 글자 지우는 방법 ②와 같다). 이음매는 보이지 않는다.
나머지 7장에는 글자가 없다. 여덟 장 아래쪽을 전부 잘라서 확인했다.

## 실행 기록

| 날짜 | 모델 | 장수 | 해상도 | 비용 |
|---|---|---|---|---|
| 2026-12-10 | `black-forest-labs/flux-1.1-pro-ultra` | 8 / 8 성공 | 2752 x 1536 | 시험 5장 포함 **$0.78** |

자세한 것은 `run-log.json`.
