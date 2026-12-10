# 흰 앞발을 회색으로 — 색을 직접 바꾼다 (2026-12-10)
#
# 왜 손으로 바꾸나
#   3차에서 프롬프트로 네 번, 4차에서 flux-fill-pro 인페인팅으로 한 번
#   시도했지만 모델이 번번이 흰 발을 다시 흰 발로 그렸다. 확산 모델은
#   좌우 비대칭 표식을 잘 못 만들고, 주변이 흰색이면 더 그렇다.
#   그림이 **평면 셀 채색**이라 색 면이 몇 개 안 된다 — 흰 면만 몸통 회색으로
#   바꾸면 끝난다. 외곽선과 발가락 선은 어두우니 건드리지 않는다.
#
# 쓰는 법
#   python3 -I paw-recolour.py <그림.png> <몸통색을 뜰 x,y> <x,y,w,h> [<x,y,w,h> ...]
#
# ⚠️ 왼쪽·오른쪽은 **고양이 기준**이다. 브리가 화면을 보고 앉아 있으면
#    고양이의 왼쪽 앞발은 화면에서 오른쪽이다. 남길 것은 화면 왼쪽 발이다.
import sys
from PIL import Image

path = sys.argv[1]
sx, sy = (int(v) for v in sys.argv[2].split(','))
boxes = [tuple(int(v) for v in a.split(',')) for a in sys.argv[3:]]

im = Image.open(path).convert('RGB')
px = im.load()
body = px[sx, sy]            # 몸통에서 뜬 회색
print(f'몸통색 {body} (x={sx}, y={sy} 에서 뜸)')

changed = 0
for (x, y, w, h) in boxes:
    for yy in range(y, min(y + h, im.height)):
        for xx in range(x, min(x + w, im.width)):
            r, g, b = px[xx, yy]
            m = (r + g + b) / 3
            # 흰 털만 바꾼다. 외곽선·발가락 선(어두움)과 나무(노랑기)는 그대로.
            if m > 136 and abs(r - g) < 34 and abs(g - b) < 34 and b >= r - 24:
                # 원래 밝기를 조금 살려서 평평해 보이지 않게 한다
                k = 0.86 + 0.16 * (max(0.0, m - 136) / 119.0)
                px[xx, yy] = (min(255, int(body[0] * k)),
                              min(255, int(body[1] * k)),
                              min(255, int(body[2] * k)))
                changed += 1
im.save(path)
print(f'✅ {path.split("/")[-1]} — {changed}픽셀 바꿈')
