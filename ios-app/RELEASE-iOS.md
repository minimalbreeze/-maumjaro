# 아이폰 앱 출시 안내 — 마음 한 방

퇴사할게요(`toesa/RELEASE-iOS.md`)와 같은 순서다. 다른 점은 이 저장소에서는 **`ios-app/` 폴더 안**에서 한다는 것뿐이다.
애플 계정 안에서 하는 일(1~3번, 7번)은 내가 못 한다. 나머지는 준비해 뒀다.

## 0. 이미 해 둔 것 (2026-12-29)
- 앱 이름 "마음 한 방", 아이콘(하트를 안은 마스코트), 아이폰 전용
- 번들 ID **`com.minimalbreeze.maeumhanbang`** 확정
- 첫 버전은 외부 AI·방문 통계를 끔 → 애플 5.1.2(i) 동의 규칙에 안 걸린다
- 스토어 문구 `store/listing.md`, 스크린샷 `store/screenshots/01~06.png` (6.9인치 1320×2868)
- 수출 규정 질문 자동 통과(`ITSAppUsesNonExemptEncryption = NO`)
- 테스트 35개 통과 (`cd ios-app && npm run build && node test/app-mode.test.mjs`)

## 1. Cloudflare Worker 다시 붙여넣기 (5분)
설정의 **"개발자에게 한마디"**가 앱에서 되려면 필요하다. 앱 주소(`capacitor://localhost`)를 허용하게 고쳐 뒀다.
Cloudflare 대시보드 → Workers → 맘운자로 Worker → 코드 편집 → 저장소의 `deepseek-worker.js` 전체를 붙여넣고 배포.
운영자 화면 맨 아래 `BUILD` 가 `2026-12-28 · 아이폰 앱 출처 허용` 이면 된 것이다.
> 안 하면 앱에서 한마디 줄은 보이는데 **보내기가 실패한다**(앱의 다른 기능과 웹은 멀쩡하다). 심사관이 눌러 볼 수 있는 자리다. 심사 메모에 "한마디만 서버로 간다"고 적었으니 되는 상태로 내는 게 맞다.

## 2. 번들 ID 등록 (developer.apple.com)
Certificates, Identifiers & Profiles → Identifiers → **+** → App IDs → App
- Description: `Maeum Hanbang`
- Bundle ID (Explicit): **`com.minimalbreeze.maeumhanbang`**
- Capabilities: 아무것도 켜지 않음 → Register

## 3. 앱 만들기 (appstoreconnect.apple.com)
앱 → **+** → 새로운 앱
- 플랫폼: iOS · 이름: `마음 한 방` (이미 있으면 `마음 한 방 : 오늘의 마음 한마디`)
- 기본 언어: 한국어 · 번들 ID: `com.minimalbreeze.maeumhanbang` · SKU: `maeumhanbang-001`

## 4. 빌드해서 올리기 — 둘 중 하나

### 4-A. 맥에서 Xcode 로 (퇴사할게요 1.0 은 이렇게 올렸다)
```zsh
cd ~/-maumjaro && git fetch && git checkout main && git pull
cd ios-app && npm ci && npm run build && npx cap sync ios
open ios/App/App.xcodeproj
```
- Signing & Capabilities → Team 고르기 → 맨 위 기기 `Any iOS Device (arm64)` → Product → Archive → Distribute App → App Store Connect
- ⚠️ `npm run build` 를 빼먹으면 옛 화면이 들어간다. 꼭 sync 전에 한다

### 4-B. GitHub Actions 로 (맥 없이)
퇴사할게요에 넣었던 비밀값 4개를 **이 저장소에도** 넣는다. 키는 계정에 하나라 같은 값이다.
```zsh
R=minimalbreeze/-maumjaro
gh secret set APPLE_TEAM_ID -R $R -b "팀ID10자리"
gh secret set ASC_KEY_ID    -R $R -b "키ID"
gh secret set ASC_ISSUER_ID -R $R -b "발급자ID"
gh secret set ASC_KEY_P8    -R $R < ~/Downloads/AuthKey_키ID.p8
gh workflow run ios-testflight.yml -R $R -f version=1.0.0
gh run watch -R $R
```
> 워크플로는 main 에 있어야 돌릴 수 있다.

## 5. TestFlight 로 내 아이폰에서 먼저 (여기서는 못 본다)
App Store Connect → 앱 → TestFlight → 내부 테스트에 내 계정 추가 → 아이폰 TestFlight 앱으로 설치
- **주사** — 감정 고르고 "콕! 찔러서 놓기"에서 움직임 권한 창이 뜨는지, 찌르면 놓아지는지. 버튼 "주사하기"로도 되는지
- **친구에게 보내기** — 받은 링크가 `https://maumjaro.minimalbreeze.com/?…` 로 열리는지
- **설정** — 맨 아래 고지 한 줄, 개인정보처리방침이 Safari 로 열리는지, "개발자에게 한마디"가 보내지는지(1번을 했다면)
- 홈 화면 아이콘이 하트를 안은 마스코트인지, 이름이 "마음 한 방"인지

## 6. 심사 제출 (App Store Connect → 앱 → iOS 앱 1.0)
`store/listing.md` 를 칸마다 복사해서 넣는다.
- 스크린샷: `store/screenshots/01~06.png` 순서대로 (6.9인치)
- 개인정보처리방침 URL: `https://maumjaro.minimalbreeze.com/privacy/`
- 지원 URL: `https://maumjaro.minimalbreeze.com/about/`
- 앱 개인정보 보호: listing.md 표대로 **두 가지**(고객 지원 · 기타 진단 데이터), 연결 안 됨 · 추적 안 함
- 연령 등급: 전부 없음
- 가격: 무료
- 빌드 선택 → 심사에 추가 → 제출

## 반려되면
가장 걸리기 쉬운 두 가지를 적어 둔다. 사유 문장을 그대로 가져오면 거기 맞춰 고친다.
- **4.2 최소 기능**(웹을 감싸기만 한 앱) — 앱 안에 오프라인으로 다 들어 있고 움직임 센서를 쓰는 점을 답장에 적는다
- **1.4.1 의료** — "처방·주사"가 비유라는 점, 설정의 고지 줄. 그래도 안 되면 앱 안 용어를 바꾸는 쪽을 효성님과 다시 정한다

## 1.0 을 실제로 올리며 막힌 것 (2026-12-29, 같은 날 제출 완료 → 심사 대기 중)
다음 버전 때 그대로 겪지 않게 적어 둔다.
- **번들 ID 는 Xcode 가 자동 등록해 주지 않았다.** Archive 는 됐는데 App Store Connect "새로운 앱"의 번들 ID 목록에 없었다. developer.apple.com 에서 손으로 등록했다
- **번들 ID 목록의 첫 칸이 다른 앱(FITCHECK Weather)으로 골라져 있었다.** 생성 전에 꼭 본다 — 만들면 못 바꾼다
- **업로드는 맥 터미널 한 번으로 됐다**(Xcode 클릭 없이). 팀 ID 는 `~/toesa/ios/App/App.xcodeproj/project.pbxproj` 의 `DEVELOPMENT_TEAM` 을 그대로 쓴다
  · `xcodebuild archive ... -allowProvisioningUpdates DEVELOPMENT_TEAM=$TEAM` → `xcodebuild -exportArchive` (export.plist 의 destination=upload)
  · "App record ... not found" = App Store Connect 에 앱을 아직 안 만든 것. 만들면 export 만 다시 돌린다
- **스크린샷 크기**: 지금 App Store Connect 의 "Dynamic Island 지원 iPhone (중형 디스플레이)" 칸은 1320×2868 을 거절했다. `store/screenshots-6.3/`(1206×2622)을 올렸다
- **중국 본토는 빼야 제출된다.** 넣어 두면 보안 평가·AIGC 신고가 필수 항목으로 막는다. 사용 가능 여부에서 중국 본토 체크 해제
- **콘텐츠 권한은 "예 / 권리 보유"**. 타로 도판은 저작권이 끝났어도 타사 콘텐츠다(처음에 "아니요"라고 안내했다가 고쳤다)
- 연령 등급 4+ (대한민국 "전체"). RCN(게임물 등급번호)은 게임만 — 넣지 않는다
- 페이드캠이 같은 맥에서 `eas submit` 으로 올라가고 있었다. 터미널이 어느 폴더에 있는지 먼저 본다
