# 브리 2차 시안 — 셀 애니풍으로 확정, 캐릭터 맞추기

1차에서 그림체는 **② 셀 애니풍**으로 골랐다. 이제 브리 자신을 맞춘다.
장면과 구도는 `2-cel-a` 그대로 고정하고 **표정과 자세만** 바꿨다.

## 브리 (효성님 기준, 2026-12-10)

| | |
|---|---|
| 한마디 | **시크하고 무심한데 귀여운 장꾸** |
| 표정 | 반쯤 감긴 눈, 작은 입 — 화난 게 아니라 "귀찮다는 듯" 무심 |
| 털 | 회색 고등어 줄무늬, 보송한 흰빛 가슴털, 분홍 귀 안쪽 |
| 비율 | 머리 조금 크고 몸은 날씬, 살짝 치비. 부드럽고 깔끔한 외곽선 |
| 앞발 | **하나만** 흰 양말 |
| 목도리 | 뺐다 (없어도 된다고 해서) |

⚠️ **참고 그림은 베끼지 않았다.** 효성님이 보여 준 것은 남의 그림이라
느낌만 받았고, 프롬프트에는 **특징만** 적었다. 작가·작품·스튜디오
이름은 한 줄도 넣지 않았다.

## 만든 것

| 파일 | 자세 |
|---|---|
| `2-cel-r2-1` · `2-cel-r2-2` | 무심하게 앉기 |
| `2-cel-r2-3` · `2-cel-r2-4` | LP 지그시 보기 |
| `2-cel-r2-5` · `2-cel-r2-6` | 앞발로 라벨 건드리며 시치미 |
| `2-cel-r2-sticker-1` · `-2` | 굿즈용 스티커 — 배경 단색, 전신 |

전부 `flux-1.1-pro-ultra` · 16:9 · **2752 x 1536**.

## 비용

| | |
|---|---|
| 시안 | 8장 |
| 프롬프트 조정 시험 | 6장 |
| 다시 뽑기 | 1장 (`2-cel-r2-5`, 서명이 들어가서) |
| **합계 15장** | **$0.90** (공시가 $0.06/장) |

## 프롬프트를 여섯 번 고친 기록

1차와 이어진다(`../prompts.md`). 한 장씩 뽑아 보고 고쳤다.

| | 나온 것 | 고친 것 |
|---|---|---|
| 1 | 날씬하게 당겼더니 **흰 오리엔탈 고양이** | 머리는 작고 둥글게 + 털색을 다시 못 박음 |
| 2 | 레코드가 턴테이블 옆에 **세로로 섰다** | "판 위에 눕는다" 고 적음 |
| 3 | 벽에 **액자가 걸리고 그 안에 글자** | "벽을 비운다" 고 적음 |
| 4 | 캐릭터는 잡혔는데 **창·눈·스탠드가 통째로 날아감** | 장면을 브리 **앞**으로 |
| 5 | 장면은 돌아왔는데 **눈이 초록**으로 | 줄이면서 "노란 눈" 을 빠뜨린 내 실수 |
| 6 | 둘 다 섰다 | 방 안 눈·치비 비율 문구만 조임 |

**배운 것.** 장면을 뒤에 두면 장면이 날아가고, 앞에 두면 캐릭터가 흐려진다.
순서를 바꾸는 것만으로는 안 되고 **둘 다 줄여야 둘 다 산다.**
최종 프롬프트는 154낱말이다.

`one front paw is white` 로는 앞발이 **둘 다** 희게 나왔다.
`exactly one white front paw and three grey ones` 처럼 **수를 박아야** 한다.

## 손본 것

`2-cel-r2-5` 오른쪽 아래에 모델이 손글씨 **서명**을 넣었다.
`delogo` 로 지워 봤더니 옅은 세로 자국이 남아서, **시드를 바꿔 다시 뽑았다**
(41177). 나머지 7장은 아래쪽을 전부 잘라 확인했고 글자가 없다.

## 아직 안 맞는 것

- **방 안에 눈발이 남은 장이 있다.** "눈은 창밖에만" 을 세 번 고쳐 넣었는데도
  몇 장은 실내에 눈송이가 들어간다. 고를 때 참고.
- **앞발이 둘 다 흰 장이 섞여 있다.** `exactly one` 을 박아도 완전히는 안 막힌다.
- 스티커 2번은 "선 전신 옆모습" 으로 주문했는데 **앉은 정면**으로 나왔다.
  둘 다 쓸 만해서 그대로 뒀다.

이 셋은 그림을 고르고 나서 그 하나로 캐릭터 시트를 만들 때 잡는 것이 낫다.

---

## 보낸 프롬프트 그대로

### 2-cel-r2-1 — 무심하게 앉기
seed `30101`

```
A Japanese cel-animation illustration — clean line work, flat cel shading, soft gradients, not a photograph. A snowy night by a wooden window: in the foreground a turntable on a low oak cabinet, a black record flat on its platter, its round centre label a blank circle of one flat colour. A lamp glows amber. The room indoors is dry and clear with no snowflakes inside it; all the snow is outside the glass. Bare walls, no people. Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body — a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth — chic and unbothered, not angry, no scowl. She sits upright on the cabinet beside the turntable, looking straight at the viewer with a flat unbothered stare. No text, lettering or signature anywhere.
```

### 2-cel-r2-2 — 무심하게 앉기
seed `30207`

```
A Japanese cel-animation illustration — clean line work, flat cel shading, soft gradients, not a photograph. A snowy night by a wooden window: in the foreground a turntable on a low oak cabinet, a black record flat on its platter, its round centre label a blank circle of one flat colour. A lamp glows amber. The room indoors is dry and clear with no snowflakes inside it; all the snow is outside the glass. Bare walls, no people. Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body — a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth — chic and unbothered, not angry, no scowl. She sits on the cabinet beside the turntable, tail curled around her paws, gazing past the viewer, entirely unimpressed. No text, lettering or signature anywhere.
```

### 2-cel-r2-3 — LP 지그시 보기
seed `30313`

```
A Japanese cel-animation illustration — clean line work, flat cel shading, soft gradients, not a photograph. A snowy night by a wooden window: in the foreground a turntable on a low oak cabinet, a black record flat on its platter, its round centre label a blank circle of one flat colour. A lamp glows amber. The room indoors is dry and clear with no snowflakes inside it; all the snow is outside the glass. Bare walls, no people. Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body — a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth — chic and unbothered, not angry, no scowl. She sits beside the turntable and looks down at the record, her half-lidded eyes resting on it. No text, lettering or signature anywhere.
```

### 2-cel-r2-4 — LP 지그시 보기
seed `30419`

```
A Japanese cel-animation illustration — clean line work, flat cel shading, soft gradients, not a photograph. A snowy night by a wooden window: in the foreground a turntable on a low oak cabinet, a black record flat on its platter, its round centre label a blank circle of one flat colour. A lamp glows amber. The room indoors is dry and clear with no snowflakes inside it; all the snow is outside the glass. Bare walls, no people. Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body — a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth — chic and unbothered, not angry, no scowl. She leans a little over the turntable, watching the record with a long steady half-lidded look. No text, lettering or signature anywhere.
```

### 2-cel-r2-5 — 라벨 건드리며 시치미
seed `41177`

```
A Japanese cel-animation illustration — clean line work, flat cel shading, soft gradients, not a photograph. A snowy night by a wooden window: in the foreground a turntable on a low oak cabinet, a black record flat on its platter, its round centre label a blank circle of one flat colour. A lamp glows amber. The room indoors is dry and clear with no snowflakes inside it; all the snow is outside the glass. Bare walls, no people. Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body — a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth — chic and unbothered, not angry, no scowl. She stretches her white front paw towards the record’s blank centre label, about to poke it, while looking away as if innocent. No text, lettering or signature anywhere.
```

### 2-cel-r2-6 — 라벨 건드리며 시치미
seed `30629`

```
A Japanese cel-animation illustration — clean line work, flat cel shading, soft gradients, not a photograph. A snowy night by a wooden window: in the foreground a turntable on a low oak cabinet, a black record flat on its platter, its round centre label a blank circle of one flat colour. A lamp glows amber. The room indoors is dry and clear with no snowflakes inside it; all the snow is outside the glass. Bare walls, no people. Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body — a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth — chic and unbothered, not angry, no scowl. Her white front paw rests on the record’s blank centre label and she glances sideways at the viewer, feigning innocence. No text, lettering or signature anywhere.
```

### 2-cel-r2-sticker-1 — 스티커 · 앉은 전신
seed `30731`

```
A Japanese cel-animation illustration — clean line work, flat cel shading, soft gradients, not a photograph. Full body, centred on a plain flat solid pastel background with no scenery, no furniture, no shadow on the ground and no text — a clean sticker-style character illustration with soft even lighting and a crisp outline. Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body — a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth — chic and unbothered, not angry, no scowl. She sits upright facing the viewer, tail curled around her paws. No text, lettering or signature anywhere.
```

### 2-cel-r2-sticker-2 — 스티커 · 선 전신
seed `30837`

```
A Japanese cel-animation illustration — clean line work, flat cel shading, soft gradients, not a photograph. Full body, centred on a plain flat solid pastel background with no scenery, no furniture, no shadow on the ground and no text — a clean sticker-style character illustration with soft even lighting and a crisp outline. Beside it sits Bree: a cute grey tabby cat with dark mackerel stripes, a fluffy white chest, pink inner ears, exactly one white front paw and three grey ones. A slightly large round head with full cheeks on a slender body — a gently chibi proportion with soft clean outlines. Half-lidded, droopy, deadpan yellow eyes and a small mouth — chic and unbothered, not angry, no scowl. She stands on all fours seen from the side, head turned to the viewer, her white front paw lifted a little off the ground. No text, lettering or signature anywhere.
```

