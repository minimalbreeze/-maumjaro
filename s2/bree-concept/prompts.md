# 시즌2 채널 캐릭터 '브리(Bree)' — 디자인 시안

같은 장면 하나를 그림체 4가지로, 그림체마다 2장씩 = **8장**.
시안만 만든다 — 영상·렌더·업로드는 하지 않는다.

## 브리

| | |
|---|---|
| 종 | 회색 단모 고양이 |
| 몸 | 통통함 |
| 꼬리 | **끝만** 조금 진한 회색 |
| 눈 | 노란색 |
| 목 | 짧은 갈색 천 띠 |

## 장면 (8장 공통)

눈 오는 밤. 나무 창틀의 큰 창. 창 옆 낮은 원목 장 위에 LP 턴테이블이 있고
레코드가 올려져 있다. 스탠드 하나의 따뜻한 빛. 브리는 창가 방석에 앉아
창밖을 본다. **사람 없음. 글자 없음.** 16:9.

같은 그림체의 두 장은 **카메라만** 다르다 — `a`는 방석 높이에서 가까이,
`b`는 조금 높고 멀리서 방 구석 전체.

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

Replicate 공시가 기준 **$0.06 / 장 × 8장 = $0.48**.
실제 청구액은 Replicate 사용량 화면에서 확인한다 — 아래 '실행 기록' 참고.

## 만드는 법

```
REPLICATE_API_TOKEN=... node s2/bree-concept/generate.mjs
node s2/bree-concept/generate.mjs --only 2-cel-b     # 한 장만 다시
node s2/bree-concept/generate.mjs --print            # 프롬프트만 보기
```

토큰은 코드에도 이 문서에도 적지 않는다. 환경 설정에 넣고 읽어 쓴다.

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
A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey, wearing a short brown cloth band around its neck, sitting on a soft cushion in a window nook and looking out at the falling snow. Snowy winter night beyond a large window with a wooden frame and wooden glazing bars. Beside the window stands a low light-oak cabinet with a vintage LP turntable on it, a vinyl record resting on the platter, the lid open. A single standing lamp casts warm amber light across the room. Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark. Camera low, at the height of the cushion and close to it: the cat in three-quarter view from behind, the turntable to the left of frame, the window filling most of the view. Painted in warm opaque gouache on textured paper. Visible soft brush strokes, matte chalky pigment, gentle colour blending, warm amber and deep blue palette, hand-painted illustration, no digital gloss.
```

### 1-gouache-b — 따뜻한 과슈(불투명 수채)
seed `24508`

```
A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey, wearing a short brown cloth band around its neck, sitting on a soft cushion in a window nook and looking out at the falling snow. Snowy winter night beyond a large window with a wooden frame and wooden glazing bars. Beside the window stands a low light-oak cabinet with a vintage LP turntable on it, a vinyl record resting on the platter, the lid open. A single standing lamp casts warm amber light across the room. Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark. Wider view of the whole corner of the room, camera a little higher and further back: the window and the snow fill the right half of the frame, the cat small on its cushion at the left, the turntable cabinet in the foreground. Painted in warm opaque gouache on textured paper. Visible soft brush strokes, matte chalky pigment, gentle colour blending, warm amber and deep blue palette, hand-painted illustration, no digital gloss.
```

### 2-cel-a — 일본 셀 애니풍 배경화
seed `11503`

```
A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey, wearing a short brown cloth band around its neck, sitting on a soft cushion in a window nook and looking out at the falling snow. Snowy winter night beyond a large window with a wooden frame and wooden glazing bars. Beside the window stands a low light-oak cabinet with a vintage LP turntable on it, a vinyl record resting on the platter, the lid open. A single standing lamp casts warm amber light across the room. Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark. Camera low, at the height of the cushion and close to it: the cat in three-quarter view from behind, the turntable to the left of frame, the window filling most of the view. Japanese cel-animation background painting: a hand-painted background plate, crisp clean line work, flat cel shading with soft airbrushed gradients, luminous warm interior set against the cool blue of the night, carefully detailed but simplified forms, painted light bloom around the lamp.
```

### 2-cel-b — 일본 셀 애니풍 배경화
seed `24609`

```
A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey, wearing a short brown cloth band around its neck, sitting on a soft cushion in a window nook and looking out at the falling snow. Snowy winter night beyond a large window with a wooden frame and wooden glazing bars. Beside the window stands a low light-oak cabinet with a vintage LP turntable on it, a vinyl record resting on the platter, the lid open. A single standing lamp casts warm amber light across the room. Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark. Wider view of the whole corner of the room, camera a little higher and further back: the window and the snow fill the right half of the frame, the cat small on its cushion at the left, the turntable cabinet in the foreground. Japanese cel-animation background painting: a hand-painted background plate, crisp clean line work, flat cel shading with soft airbrushed gradients, luminous warm interior set against the cool blue of the night, carefully detailed but simplified forms, painted light bloom around the lamp.
```

### 3-vector-a — 플랫 벡터 일러스트
seed `11604`

```
A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey, wearing a short brown cloth band around its neck, sitting on a soft cushion in a window nook and looking out at the falling snow. Snowy winter night beyond a large window with a wooden frame and wooden glazing bars. Beside the window stands a low light-oak cabinet with a vintage LP turntable on it, a vinyl record resting on the platter, the lid open. A single standing lamp casts warm amber light across the room. Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark. Camera low, at the height of the cushion and close to it: the cat in three-quarter view from behind, the turntable to the left of frame, the window filling most of the view. Flat vector illustration. Clean geometric shapes, bold simplified silhouettes, a limited palette of flat colours, crisp edges, no texture and no photographic detail, modern editorial vector art, subtle two-tone shadows only.
```

### 3-vector-b — 플랫 벡터 일러스트
seed `24710`

```
A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey, wearing a short brown cloth band around its neck, sitting on a soft cushion in a window nook and looking out at the falling snow. Snowy winter night beyond a large window with a wooden frame and wooden glazing bars. Beside the window stands a low light-oak cabinet with a vintage LP turntable on it, a vinyl record resting on the platter, the lid open. A single standing lamp casts warm amber light across the room. Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark. Wider view of the whole corner of the room, camera a little higher and further back: the window and the snow fill the right half of the frame, the cat small on its cushion at the left, the turntable cabinet in the foreground. Flat vector illustration. Clean geometric shapes, bold simplified silhouettes, a limited palette of flat colours, crisp edges, no texture and no photographic detail, modern editorial vector art, subtle two-tone shadows only.
```

### 4-storybook-a — 수채 동화책
seed `11705`

```
A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey, wearing a short brown cloth band around its neck, sitting on a soft cushion in a window nook and looking out at the falling snow. Snowy winter night beyond a large window with a wooden frame and wooden glazing bars. Beside the window stands a low light-oak cabinet with a vintage LP turntable on it, a vinyl record resting on the platter, the lid open. A single standing lamp casts warm amber light across the room. Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark. Camera low, at the height of the cushion and close to it: the cat in three-quarter view from behind, the turntable to the left of frame, the window filling most of the view. Soft watercolour children’s storybook illustration. Delicate wet-on-wet washes, visible cold-press paper grain, light pencil outlines showing through, warm muted palette, tender picture-book feel, generous white-ish light around the lamp.
```

### 4-storybook-b — 수채 동화책
seed `24811`

```
A chubby short-haired grey cat with large bright yellow eyes and a tail whose very tip is a slightly darker grey, wearing a short brown cloth band around its neck, sitting on a soft cushion in a window nook and looking out at the falling snow. Snowy winter night beyond a large window with a wooden frame and wooden glazing bars. Beside the window stands a low light-oak cabinet with a vintage LP turntable on it, a vinyl record resting on the platter, the lid open. A single standing lamp casts warm amber light across the room. Quiet and cosy. No people, nobody in the room. No text, no lettering, no writing, no signage, no watermark. Wider view of the whole corner of the room, camera a little higher and further back: the window and the snow fill the right half of the frame, the cat small on its cushion at the left, the turntable cabinet in the foreground. Soft watercolour children’s storybook illustration. Delicate wet-on-wet washes, visible cold-press paper grain, light pencil outlines showing through, warm muted palette, tender picture-book feel, generous white-ish light around the lamp.
```

---

## 실행 기록

| 날짜 | 모델 | 장수 | 비용 |
|---|---|---|---|
| — | — | 0 / 8 | — |

**아직 생성하지 않았다.** 이 세션에 Replicate 토큰이 없고,
`api.replicate.com` 도 환경 네트워크에서 막혀 있다.
토큰을 환경 설정에 넣으면(Network secrets, 호스트 `api.replicate.com`)
그 호스트도 같이 열리고, 새 세션에서 위 명령 한 줄이면 8장이 나온다.
생성한 뒤에는 `run-log.json` 과 이 표를 채운다.
