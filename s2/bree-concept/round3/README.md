# 브리 3차 — 기준 그림과 최종 장면

효성님 선택: 장면 **3·4·6**, 얼굴은 **스티커 1**.

## 만든 것

| 파일 | 무엇 | 참조한 그림 |
|---|---|---|
| `bree-sheet.png` | 기준 그림 — 앞·옆·뒤·앉은 모습 한 장 | `round2/2-cel-r2-sticker-1.png` |
| `scene-A.png` | 평소 모습 (턴테이블 옆, 스탠드 불빛) | `round2/2-cel-r2-3.png` |
| `scene-B.png` | LP 를 무심하게 지그시 보기 | **`scene-A.png`** |
| `scene-C.png` | 앞발로 톤암 건드리며 시치미 | **`scene-A.png`** |

모델 `black-forest-labs/flux-kontext-pro` · `aspect_ratio: match_input_image`.

## ⚠️ 왜 장면의 참조가 스티커가 아닌가

`flux-kontext-pro` 는 `input_image` 를 **한 장만** 받는다.
고양이(스티커)와 방(r2-3)을 **같이** 넣을 수가 없다.

"나중에 움직임을 이어 붙일 거라 배경 고정이 중요하다" 고 했으므로
**방을 묶는 쪽**을 참조로 골랐다.

```
A ← r2-3          방·턴테이블·스탠드가 그대로 남는다
B ← A 의 결과물    배경이 A 와 픽셀 단위로 같아진다
C ← A 의 결과물    같다
```

고양이는 **글로 못 박았다** — 네 장 모두 같은 한 문장을 쓴다.
r2-3 의 고양이가 이미 확정된 디자인이라 글만으로 충분했고,
스티커는 캐릭터 시트의 참조로 썼다.

**결과: A·B·C 의 배경이 서로 완전히 같다.** 창·창틀·장·턴테이블·스탠드가
전부 같은 자리다. 이어 붙이기에 쓸 수 있는 상태다.

## ⚠️ 못 맞춘 것 — 흰 앞발

**"오른쪽 앞발 하나만 흰 양말" 이 안 된다.** 네 번 고쳐 써 봤다.

| 시도 | 쓴 말 | 나온 것 |
|---|---|---|
| 1 | `exactly one white front paw and three grey ones` | 네 발 다 흼 |
| 2 | 흰 발 **바로 뒤에** "나머지 셋은 발끝까지 줄무늬 회색, 흰 기운 없음" | 앞발 둘이 흼 |
| 3 | `her two front paws are deliberately different colours` | 앞발 둘이 흼 |
| 4 | `she has one white paw and three grey ones, never a matching pair` | 앞발 둘이 흼 |

확산 모델은 **좌우 비대칭인 표식**을 잘 못 만든다. 흰 양말은 자꾸 짝이 된다.
여기서 멈췄다 — 더 돌려도 같은 자리를 맴돈다.

**손으로 잡는 것이 빠르다.** 최종 그림을 고르고 나서 왼쪽 앞발만 회색
줄무늬로 덧칠하면 된다. 영역이 작고 배경이 단순해서 금방이다.

## 그 밖에 알아 둘 것

- **해상도가 1392 x 752 다.** `flux-kontext-pro` 는 대략 1메가픽셀에서 잘린다
  (1차·2차에 쓴 `flux-1.1-pro-ultra` 는 2752 x 1536 이었다).
  더 크게 필요하면 따로 확대하거나 다른 길을 찾아야 한다.
- **스탠드가 r2-3 에서는 왼쪽, A 에서는 오른쪽이다.** kontext 가 다시 그리면서
  옮겼다. A·B·C 끼리는 같으므로 이어 붙이는 데는 지장이 없지만,
  r2-3 과 똑같은 배치가 필요하면 A 를 다시 뽑아야 한다.
- 몸은 r2 보다 날씬해졌지만 "날씬한 성묘" 까지는 아니다.
- 네 장 모두 아래쪽을 잘라 확인했고 **글자와 서명이 없다.**

## 비용

| | |
|---|---|
| 기준 그림 | 4건 (흰 앞발 때문에 네 번) |
| 장면 A·C | 2건 |
| 장면 B | 2건 (처음 것이 LP 를 안 봐서) |
| **합계 8건** | **$0.32** (공시가 $0.04/장) |

Replicate 예측 기록에서 내 시드로 골라 센 것이다.
(같은 계정에 오늘 다른 kontext 호출 13건이 더 있는데 이 작업 것이 아니다.)

누적: 1차 $0.78 + 2차 $0.90 + 3차 $0.32 = **$2.00**

## 만드는 법

```
NODE_USE_ENV_PROXY=1 node s2/bree-concept/round3/round3.mjs
NODE_USE_ENV_PROXY=1 node s2/bree-concept/round3/round3.mjs --only scene-B
node s2/bree-concept/round3/round3.mjs --print
```

⚠️ A → B → C 는 **순서대로** 돌아야 한다. B·C 는 A 의 결과물을 참조한다.
⚠️ `NODE_USE_ENV_PROXY=1` 이 없으면 전부 `fetch failed` 다.

---

## 보낸 프롬프트 그대로

### bree-sheet — 기준 그림 (앞·옆·뒤·앉은)
참조 `round2/2-cel-r2-sticker-1.png` · seed `52993`

```
Turn this into a character reference sheet of the same cat: a slender grey tabby with dark mackerel stripes, a fluffy white chest, pink inner ears, half-lidded deadpan yellow eyes and a small mouth. Her two front paws are deliberately different colours: the right front paw is white like a sock, while the left front paw is striped grey down to the toes, and both hind paws are striped grey too — she has one white paw and three grey ones, never a matching pair. Show her four times in one picture, evenly spaced in a row on a plain flat solid pastel background: front view standing, side view standing, back view standing, and sitting front view. Keep the same cel-animation style, the same face and the same proportions in all four. Her body is slender. No text, no labels, no lettering, no numbers, no signature anywhere.
```

### scene-A — A · 평소 모습
참조 `round2/2-cel-r2-3.png` · seed `50207`

```
Keep the room exactly as it is — the same wooden window, the same snowy night outside, the same low cabinet, the same turntable in the same place and the same lamp in the same place, unchanged. Redraw only the cat as the same cat: a slender grey tabby with dark mackerel stripes, a fluffy white chest, pink inner ears, half-lidded deadpan yellow eyes and a small mouth. Her two front paws are deliberately different colours: the right front paw is white like a sock, while the left front paw is striped grey down to the toes, and both hind paws are striped grey too — she has one white paw and three grey ones, never a matching pair, sitting calmly beside the turntable and looking towards the viewer. Her body is slender, not round. Remove every snowflake from inside the room; snow falls only outside the glass. The record label stays a blank circle of one flat colour. No text, lettering or signature anywhere.
```

### scene-B — B · LP 지그시 보기
참조 `round3/scene-A.png` · seed `61443`

```
Keep the room, the window, the cabinet, the turntable and the lamp exactly as they are, unchanged and in the same places. Change only the cat: the same cat: a slender grey tabby with dark mackerel stripes, a fluffy white chest, pink inner ears, half-lidded deadpan yellow eyes and a small mouth. Her two front paws are deliberately different colours: the right front paw is white like a sock, while the left front paw is striped grey down to the toes, and both hind paws are striped grey too — she has one white paw and three grey ones, never a matching pair, her head lowered and tilted down so that she is clearly looking straight down at the record on the platter, her half-lidded eyes pointed at it, mouth closed, unbothered. Make her body noticeably slimmer and more slender. Keep the snow falling outside the window. No snow inside the room. The record label stays a blank circle of one flat colour. No text, lettering or signature anywhere.
```

### scene-C — C · 톤암 건드리며 시치미
참조 `round3/scene-A.png` · seed `50419`

```
Keep the room, the window, the cabinet, the turntable and the lamp exactly as they are, unchanged and in the same places. Change only the cat: the same cat: a slender grey tabby with dark mackerel stripes, a fluffy white chest, pink inner ears, half-lidded deadpan yellow eyes and a small mouth. Her two front paws are deliberately different colours: the right front paw is white like a sock, while the left front paw is striped grey down to the toes, and both hind paws are striped grey too — she has one white paw and three grey ones, never a matching pair, now reaching out her white right front paw to touch the turntable's tonearm while looking away as if innocent. Her body is slender. No snow inside the room. The record label stays a blank circle of one flat colour. No text, lettering or signature anywhere.
```

