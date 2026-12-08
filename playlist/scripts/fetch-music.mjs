// 자유롭게 쓸 수 있는 음원을 받아 온다
//
// 출처는 둘이다. 기본은 Jamendo 공식 API 다.
//
//   node playlist/scripts/fetch-music.mjs --mood 늦가을 --vol 006 --client <ID>
//   node playlist/scripts/fetch-music.mjs --src archive --cc --mood 늦가을 --vol 006
//
// ⚠️ Jamendo client_id 는 저장소에 넣지 않는다.
//    --client 로 주거나 JAMENDO_CLIENT_ID 환경변수에 넣는다.
//    devportal.jamendo.com → Applications → 앱 이름 옆의 키.
//
// 왜 Jamendo 가 기본인가: jamendo.mjs 의 맨 위 주석 참고. 요약하면
// 같은 음악을 인기순으로, 연주곡만, 템포까지 골라서 받을 수 있다.
// archive.org 쪽은 1~5집을 만든 경로라 그대로 남겨 둔다.
//
//   node playlist/scripts/fetch-music.mjs --cc      자유 라이선스 (CC0/BY/BY-SA)
//   node playlist/scripts/fetch-music.mjs --pd      1923~1925 발행 78rpm (미국 PD)
//   node playlist/scripts/fetch-music.mjs --cc --q "lofi jazz piano" --n 10
//   node playlist/scripts/fetch-music.mjs --cc --dry   받지 않고 목록만
//
// 왜 /cors/ 로 받나
//   archive.org/download/ 는 dn721309.ca.archive.org 같은 번호 붙은 노드로
//   넘기는데 그 주소는 계속 바뀌어서 방화벽에 하나씩 열 수가 없다.
//   /cors/ 는 archive.org 가 직접 돌려준다(리다이렉트 없음).
//
// ⚠️ 라이선스를 코드가 거른다
//   NC(비상업) 가 붙은 것은 받지 않는다. 유튜브에 광고가 붙는 순간 상업 이용이라
//   NC 음원은 쓰면 안 된다. ND(변경금지) 도 거른다 — 음량 평준화가 변경에
//   해당하는지 다툼의 여지가 있어 아예 피한다.

import { writeFileSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { searchJamendo, searchJamendoByName, JAMENDO_MOODS } from './jamendo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BGM_ROOT = join(ROOT, 'bgm');
const API = 'https://archive.org';

const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f, d) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

/* 집(volume)마다 폴더를 나눈다 — --vol 002 면 bgm/002/ 에 받는다.
 * 1집은 bgm/ 바로 아래였다. --vol 을 안 주면 예전과 같다. */
const VOL = val('--vol', '').replace(/[^\w-]/g, '');
const BGM = VOL ? join(BGM_ROOT, VOL) : BGM_ROOT;

/* 태그만 믿고 받았더니 9초짜리 리프 조각, 13분짜리 DJ 믹스, 크리스마스 곡이
 * 섞여 들어왔다. 태그는 "piano/jazz/chillout" 인데 실제 내용은 달랐다.
 * 소리는 코드가 못 듣지만 길이와 제목은 볼 수 있으므로 그걸로 거른다. */
const MIN_SEC = Number(val('--min', '90'));    // 이보다 짧으면 곡이 아니라 조각
const MAX_SEC = Number(val('--max', '480'));   // 이보다 길면 믹스·라이브 세트
/* 조용한 사무실·카페에 틀어놓을 음악이다. EDM 계열은 BGM 이 안 된다.
 * 태그에 이 중 하나라도 있으면 받지 않는다. 'chillout' 같은 말은 전자음악
 * 쪽에도 붙어 있어서, 장르를 넓게 잡는 대신 이쪽을 확실히 막는다. */
const BAD_SUBJECTS = [
  'electro', 'electronic', 'techno', 'house', 'trance', 'dubstep', 'dub',
  'drum and bass', 'dnb', 'edm', 'dance', 'club', 'rave', 'synthwave',
  'industrial', 'metal', 'rock', 'punk', 'hardcore', 'rap', 'hip hop',
  'hiphop', 'reggae', 'breakbeat', 'trap', 'psytrance', 'goa',
  /* 2집에서 추가(2026-11-11). 1집 뒤 "더 서정적으로" 라는 말을 듣고
   * 2집 후보를 보니 게임·예고편용 음악이 꽤 섞여 있었다. 장르는 맞는데
   * 쓰임이 다르다 — 장면을 띄우려고 만든 곡이라 BGM 으로 깔면 거슬린다. */
  'game', 'videogame', 'video game', 'chiptune', '8bit', 'chip music',
  'trailer', 'horror', 'noise', 'funk', 'disco', 'latin', 'salsa', 'percussion',
];

/* 크리스마스는 평소엔 거른다 — 철 지난 캐럴이 섞이면 사계절 플레이리스트가
 * 망가진다. 다만 크리스마스 집을 만들 때는 풀어야 한다(--mood 크리스마스).
 * 그래서 목록에서 빼내 따로 둔다. */
const XMAS_WORDS = ['christmas', 'xmas', 'carol', 'noel', 'santa', 'jingle bell'];

/* 저작권이 살아 있는 '남의 노래' 는 제목으로 막는다.
 *
 * 2026-11-14 에 4집이 It's Beginning to Look a Lot Like Christmas 로
 * 멜로디 주장을 받았다. CC BY 는 '녹음' 을 덮지 녹음한 '곡' 을 덮지 않는다.
 * 연주자는 자기 연주를 자유롭게 풀 수 있어도 남이 쓴 노래를 풀 권한이 없다.
 * 그래서 CC BY 커버곡이라도 작곡자 쪽이 Content ID 로 주장한다.
 *
 * 같은 4집의 The First Noel · Away in a Manger · minuit chretien 은
 * 멜로디 주장이 안 걸렸다. 19세기 이전 캐럴이라 곡 자체가 퍼블릭
 * 도메인이기 때문이다. 정확히 갈렸다.
 *
 * 그래서 20세기에 쓰인 유명 곡의 제목을 막는다. 캐럴이 제일 위험하다 —
 * 크리스마스 집은 이런 제목이 잔뜩 나온다. */
const COPYRIGHTED_SONGS = [
  // 20세기 크리스마스 표준곡. 전부 아직 저작권이 살아 있다.
  'beginning to look a lot like christmas', 'white christmas', 'winter wonderland',
  'rudolph', 'frosty the snowman', 'jingle bell rock', 'rockin around the christmas tree',
  'have yourself a merry little christmas', 'santa claus is coming', 'santa claus is comin',
  'let it snow', 'the christmas song', 'chestnuts roasting', 'silver bells',
  'blue christmas', 'feliz navidad', 'last christmas', 'all i want for christmas',
  /* 2026-12-08. 28집 후보에 그대로 통과해서 더한다. 'holly jolly christmas' 는
   * 제목이 'Christmas Songs - Holly Jolly' 로 와서 안 걸렸다. */
  "i'll be home for christmas", 'ill be home for christmas', 'holly jolly',
  'sleigh ride', 'holly jolly christmas', 'little drummer boy', 'do you hear what i hear',
  "it's the most wonderful time", 'its the most wonderful time', 'mary did you know',
  /* 2026-11-19. 캐럴 집을 다시 보다가 걸렸다. 제목이 전통 캐럴처럼
   * 보여도 20세기 작품인 것들이다. 1946년 작 petit papa noël 이 Jamendo
   * 크리스마스 태그 상위에 그대로 올라와 있다. */
  'petit papa noel', 'petit papa noël',
  // 그 밖의 유명 표준곡
  'somewhere over the rainbow', 'what a wonderful world', 'my way', 'moon river',
  /* 재즈 표준곡. 2026-11-16 에 7집 후보로 Yardbird Suite(찰리 파커, 1946)가
   * 올라왔다. 재즈 무드는 이런 곡을 계속 물어 온다 — 연주자가 자기 연주를
   * CC BY 로 풀어도 작곡자 쪽이 멜로디로 주장한다.
   * 1930년 이전 곡(St. Louis Blues, Tiger Rag 등)은 퍼블릭 도메인이라 뺐다. */
  'yardbird suite', 'take five', 'so what', 'blue bossa', 'summertime',
  'my funny valentine', 'all of me', 'georgia on my mind', 'misty',
  'round midnight', "'round midnight", 'body and soul', 'satin doll', 'caravan',
  'night in tunisia', 'straight no chaser', 'blue monk', 'giant steps', 'naima',
  'cantaloupe island', 'watermelon man', 'girl from ipanema', 'desafinado',
  'corcovado', 'blue in green', 'freddie freeloader', 'moanin', 'maiden voyage',
  'song for my father', 'fly me to the moon', 'autumn leaves', 'stella by starlight',
  'in a sentimental mood', 'take the a train', 'mood indigo', 'sophisticated lady',
  /* 노래로 부르는 스탠더드. 2026-11-21 보컬 풀을 재다가 Estate(1960)와
   * Quiet Nights of Quiet Stars(1960)가 상위에 바로 나왔다. 연주곡 집보다
   * 보컬 집에서 이 목록이 훨씬 많이 일한다 — 보컬 재즈는 스탠더드 천지다. */
  'estate', 'quiet nights of quiet stars', 'the way you look tonight',
  'dream a little dream', 'cry me a river', 'at last', 'feeling good',
  'unforgettable', 'beyond the sea', 'la vie en rose', 'bésame mucho',
  'besame mucho', 'sway', 'perhaps perhaps perhaps', 'quizas quizas',
  'lullaby of birdland', 'but not for me', 'the nearness of you',
  'i put a spell on you', 'nature boy', "it's a wonderful world",
  'blue moon', 'tenderly', 'teach me tonight', 'black coffee',
  'never let me go', 'angel eyes', 'lover man', 'god bless the child',
  /* 2026-11-21 13집 후보로 통과해 버린 것들. 재즈 스탠더드가 아니라
   * 팝·영화 음악이라 위 목록에 없었다. 보컬 집은 커버곡이 많다. */
  'jolene', 'city of stars', 'hallelujah', 'imagine', 'yesterday',
  'killing me softly', 'stand by me', 'bridge over troubled water',
  'dancing queen', 'wonderwall', 'creep', 'hotel california',
  'make you feel my love', 'both sides now', 'the sound of silence',
  'what a difference a day makes', 'cry to me', 'summertime sadness',
  "you know i'm no good", 'you know im no good', 'back to black', 'valerie',
  /* 2026-11-22. 13집의 Felicidade(Esmeralda Xha)에 **멜로디** 주장이
   * 걸렸다 — A Felicidade 는 톰 조빙·비니시우스 지 모라이스의 1959년
   * 보사노바다. 오디오 주장(유형 ①)과 달리 이건 진짜 작곡 저작권이다.
   * 4집의 It's Beginning to Look a Lot Like Christmas 이후 두 번째다.
   * 보사노바 스탠더드도 재즈 스탠더드만큼 위험하다. */
  'felicidade', 'chega de saudade', 'insensatez', 'wave', 'triste',
  'aguas de marco', 'águas de março', 'one note samba', 'samba de uma nota',
];

/* 아예 받지 않을 아티스트.
 *
 * 2026-11-21. 지금까지 곡 단위로만 막아 왔는데, 한 번 뺀 아티스트의
 * **다른 곡**은 그대로 들어온다. zero-project 를 9집·10집에서 빼고도
 * 13집에서 또 만났다. 이름이 화면 한가운데 박히는 자리라 아티스트
 * 단위로 막는 편이 맞다.
 *
 * 이유 없이 넣지 않는다. 음악이 나빠서가 아니라 **화면에 쓸 수 없는
 * 이름**이라서다 — 소문자와 하이픈뿐이라 파일 이름처럼 읽힌다. */
const BAD_ARTISTS = [
  'zero-project',
];

/* archive.org 에서만 쓰는 거르개.
 *
 * 컬렉션으로 가둬도 netlabels 안에 상업 음반이 섞여 들어올 수 있다.
 * 이름이 널리 알려진 사람이 "CC BY" 로 올라와 있으면 거의 틀림없이
 * 올린 사람이 권리자가 아니다. 의심스러우면 받지 않는다 —
 * 틀렸을 때 잃는 것이 너무 크다(삭제 요청 = 경고 = 채널 삭제로 가는 길).
 *
 * 완전한 목록일 수 없다. 사람이 마지막에 눈으로 한 번 더 본다. */
const FAMOUS_UPLOADS = [
  'prince', 'c418', 'coil', 'radiohead', 'nirvana', 'beatles', 'the beatles',
  'pink floyd', 'daft punk', 'aphex twin', 'boards of canada', 'burial',
  'nujabes', 'j dilla', 'mf doom', 'madlib', 'bts', 'blackpink', 'iu',
  'bob dylan', 'david bowie', 'miles davis', 'john coltrane', 'bill evans',
  'chet baker', 'nina simone', 'amy winehouse', 'norah jones', 'joao gilberto',
  'tom jobim', 'antonio carlos jobim', 'stan getz', 'yiruma', 'ryuichi sakamoto',
  'joe hisaishi', 'hans zimmer', 'ludovico einaudi', 'max richter', 'olafur arnalds',
];

/* 크리스마스 집에서 막을 장르. 확실히 아닌 것만 남긴다. */
const XMAS_BAD_SUBJECTS = [
  'techno', 'trance', 'dubstep', 'drum and bass', 'dnb', 'edm', 'rave',
  'metal', 'punk', 'hardcore', 'rap', 'hip hop', 'hiphop', 'trap',
  'psytrance', 'goa', 'industrial', 'noise',
];

const BAD_WORDS = [
  'mix', 'remix', 'megamix', 'dj set', 'live', 'concert', 'interview',
  'podcast', 'radio show', 'intro', 'outro',
  'demo', 'sketch', 'riff', 'loop', 'test', 'untitled',
  // 기능성·광고용 음악. 제목에서 티가 난다. 서정적인 것과 정반대다.
  'corporate', 'business', 'motivational', 'upbeat', 'energetic',
  'advertising', 'commercial', 'tutorial', 'background music',
  /* 2집에서 추가. 제목만 봐도 '장면에 붙이는 음악' 인 것들. */
  'documentary', 'epic', 'cinematic', 'trailer', 'soundtrack',
  'battle', 'siege', 'dungeon', 'cursed', 'horror', 'chiptune',
  'logo', 'ident', 'stinger', 'fanfare',
  'wav', 'mp3', 'flac',                       // "SWEET FRANCE wav" 같은 꼬리
  /* 공포·죽음 쪽. 2집 1차에 "Night Of The Living Dead", "Dissection",
   * "Dark Life Note" 가 서정 태그를 달고 들어왔다. 일하면서 트는 음악이다. */
  'dead', 'death', 'zombie', 'blood', 'grave', 'ghost', 'nightmare',
  'doom', 'evil', 'demon', 'dissection', 'corpse',
  /* 명상·수면용. 음악이라기보다 소리라서 BGM 으로 깔면 멍해진다.
   * 효성님: "너무 쳐지는 식의 음악이 아닌 음악으로". */
  'ambient', 'drone', 'meditation', 'sleep', 'healing', 'yoga', 'spa',
  'hypnosis', 'binaural', 'relaxation',
];

/* 2026-11-27 그루브 확장에서 추가. Jamendo 의 hiphop·rnb 태그에는 타입
 * 비트와 상업곡 재현이 쏟아진다. 실제로 상위에 나온 것들 —
 * "FREE Post Malone Type Beat", "Drake- Still Here instrumental (reprod. J...)".
 * CC BY 는 녹음에 대한 허락이지 작곡에 대한 허락이 아니라서, 남의 곡을
 * 다시 연주한 것은 멜로디 저작권이 살아 있다. Content ID 멜로디 주장은
 * 이의로 못 푼다(4집 사례).
 *
 * ⚠️ BAD_WORDS 가 아니라 여기에 둔다. BAD_WORDS 는 띄어쓰기로만 단어를
 *    가르는데, 이쪽 제목은 "Drake-" · "(reprod." 처럼 구두점에 붙어 있어
 *    안 걸린다. 실제로 처음에 BAD_WORDS 에 넣었다가 Drake 곡이 그대로
 *    통과했다. 이 목록은 구두점을 뗀 제목(flat)과 견준다. */
const COPYCAT_WORDS = [
  /* 'prod' 한 단어로 막는다. "[Prod. SuaVay Nova]" · "06-... Prod" 처럼
   * 비트 크레딧이 제목에 붙는 일이 아주 흔하다. 구두점을 뗀 뒤에 보므로
   * "produced" 같은 긴 말에는 안 걸린다. */
  'type beat', 'typebeat', 'free beat', 'reprod', 'prod', 'prod by',
  'remake', 'cover', 'instrumental version', 'tribute',
  /* 재현곡은 거의 전부 원곡 가수 이름을 제목에 박아 둔다. */
  'drake', 'post malone', 'travis scott', 'weeknd', 'kendrick',
  'j cole', 'eminem', 'kanye', 'rihanna', 'beyonce', 'bruno mars',
  'dua lipa', 'billie eilish', 'ariana', 'taylor swift', 'ed sheeran',
  'justin bieber', 'doja cat', 'nicki minaj',
];

/* 무드 프리셋.
 *
 * 매번 검색어를 손으로 쓰면 지난번에 뭐가 좋았는지가 날아간다.
 * 들어보고 "이쪽이 좋더라" 한 것을 여기에 남긴다.
 *
 *   node playlist/scripts/fetch-music.mjs --mood 서정
 */
const MOODS = {
  // 2026-11-11 효성님: "다음엔 더 서정적이었으면 좋겠다"
  // 재즈·피아노만 잡으면 Corporate Tech 같은 밋밋한 것이 섞인다.
  // 감정이 실린 태그를 같이 요구한다.
  서정: 'subject:(piano OR jazz OR acoustic OR guitar OR strings) '
      + 'AND subject:(melancholic OR emotional OR nostalgic OR sad OR tender '
      + 'OR romantic OR dreamy OR melodic OR sentimental OR soft)',
  /* 2026-11-11 효성님: "너무 쳐지는 식의 음악이 아닌 음악으로".
   *
   * '서정' 은 sad·melancholic 을 요구해서 처지는 쪽으로 쏠린다.
   * 이쪽은 감정은 살리되 가라앉는 말을 빼고, 움직임이 있는 장르
   * (보사·스윙·라운지)를 같이 잡는다. 1집 다음으로 쓸 기본값이다. */
  늦가을: 'subject:(jazz OR piano OR acoustic OR guitar OR bossa OR swing OR lounge) '
      + 'AND subject:(warm OR gentle OR mellow OR smooth OR romantic '
      + 'OR nostalgic OR melodic OR tender OR hopeful OR uplifting)',
  /* 3집(초겨울). 늦가을보다 조금 더 조용하고 맑은 쪽으로 가되,
   * 가라앉는 말(sad·melancholic)은 여전히 안 쓴다. 현악을 더 잡는다. */
  초겨울: 'subject:(piano OR jazz OR strings OR acoustic OR guitar OR bossa OR harp) '
      + 'AND subject:(calm OR gentle OR warm OR tender OR peaceful '
      + 'OR nostalgic OR melodic OR soft OR dreamy OR beautiful)',
  /* 4집(크리스마스). 이 무드에서만 christmas 계열 단어를 거르지 않는다.
   * 캐럴 원곡은 대부분 퍼블릭 도메인이지만 녹음은 아니므로, 라이선스는
   * 평소와 똑같이 CC BY / CC0 만 받는다. */
  크리스마스: 'subject:(christmas OR xmas OR carol OR noel OR holiday)',
  /* 5집(연말). 파티라고 해서 EDM 으로 가지 않는다 — 조용한 사무실·카페에
   * 틀어두는 BGM 이라는 전제는 그대로다. 스윙·빅밴드·라운지·보사처럼
   * 몸이 조금 움직이는 재즈 계열에서 고른다. */
/* 장르와 분위기를 둘 다 요구했더니 18곡 중 2곡만 나왔다. jamendo 의
 * CC BY 안에서 스윙·라운지 자체가 드물어서, 조건을 겹치면 남는 게 없다.
 * 장르만 걸고 나머지는 제목·태그·밝기 거르개에 맡긴다. */
  연말: 'subject:(swing OR "big band" OR lounge OR cocktail OR bossa '
      + 'OR soul OR funk OR blues OR jazz)',
  재즈: 'subject:jazz OR subject:swing OR subject:bossa OR subject:blues',
  피아노: 'subject:piano AND subject:(calm OR peaceful OR slow OR soft)',
  차분: 'subject:(ambient OR calm OR peaceful OR relaxed OR mellow) AND subject:(piano OR acoustic OR guitar)',
};

/* 어느 출처에서 받을지. 기본은 Jamendo 공식 API. */
const SRC = val('--src', 'jamendo');
const CLIENT_ID = val('--client', process.env.JAMENDO_CLIENT_ID || '');

const MODE = has('--pd') ? 'pd' : 'cc';
const WANT = Math.max(1, Math.min(40, Number(val('--n', '8'))));
const DRY = has('--dry');
const MOOD = val('--mood', '');
/* --names "Silent Night,Away in a Manger,..."
 * 무드(태그)로 긁는 대신 곡 이름을 지목해 찾는다. 유명 캐럴처럼
 * "그 곡이어야 하는" 집에 쓴다. 자세한 사정은 jamendo.mjs 의
 * searchJamendoByName 주석에 적어 두었다. */
const NAMES = val('--names', '').split(',').map((x) => x.trim()).filter(Boolean);
const MOOD_NAMES = SRC === 'jamendo' ? Object.keys(JAMENDO_MOODS) : Object.keys(MOODS);
if (MOOD && !MOOD_NAMES.includes(MOOD)) {
  console.error(`\n❌ 모르는 무드: ${MOOD}\n   고를 수 있는 것: ${MOOD_NAMES.join(' / ')}\n`);
  process.exit(1);
}
const QUERY = MOOD ? MOODS[MOOD] : val('--q', MODE === 'pd' ? 'piano' : MOODS.서정);

function fail(m) { console.error(`\n❌ ${m}\n`); process.exit(1); }

/* 쓸 수 있는 라이선스인가. 모르면 안 쓴다. */
function licenseOK(url) {
  if (!url) return { ok: false, why: '라이선스 표기 없음' };
  const u = String(url).toLowerCase();
  if (u.includes('/publicdomain/') || u.includes('zero/1.0')) return { ok: true, name: 'CC0 / 퍼블릭 도메인', credit: false };
  if (u.includes('/nc')) return { ok: false, why: 'NC — 상업 이용 금지. 유튜브 광고가 붙으면 위반' };
  if (u.includes('-nc')) return { ok: false, why: 'NC — 상업 이용 금지' };
  if (u.includes('/nd') || u.includes('-nd')) return { ok: false, why: 'ND — 변경 금지. 음량 평준화가 걸릴 수 있음' };
  // SA(동일조건변경허락)는 기본으로 뺀다. 영상에 깔면 영상 전체를 같은
  // 라이선스로 풀어야 한다는 해석이 가능해, 수익 내는 채널에는 위험하다.
  // 감수하겠다면 --sa 를 붙인다.
  if (u.includes('/by-sa')) return has('--sa')
    ? { ok: true, name: 'CC BY-SA', credit: true }
    : { ok: false, why: 'SA — 영상 전체를 같은 라이선스로 풀어야 할 수 있음 (--sa 로 허용)' };
  if (u.includes('/by')) return { ok: true, name: 'CC BY', credit: true };
  return { ok: false, why: `모르는 라이선스: ${url}` };
}

/* Node 의 fetch 는 이 환경의 프록시를 타지 않는다(TypeError: fetch failed).
 * curl 은 HTTPS_PROXY 를 읽으므로 curl 로 부른다. */
function curl(args) {
  return execFileSync('curl', ['-sS', '--max-time', '120', '-A', 'minimalbreeze-playlist/1.0', ...args],
    { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 });
}

function jget(path, params) {
  const a = [];
  Object.entries(params || {}).forEach(([k, v]) => {
    (Array.isArray(v) ? v : [v]).forEach((x) => a.push('--data-urlencode', `${k}=${x}`));
  });
  const out = curl(['-G', ...a, `${API}${path}`]).toString('utf8');
  try { return JSON.parse(out); } catch { throw new Error(`${path} 응답을 읽지 못했습니다: ${out.slice(0, 160)}`); }
}

function search() {
  /* 자유 라이선스 모드는 jamendo-albums 만 본다.
   *
   * 처음엔 mediatype:audio 전체를 뒤졌는데 팟캐스트·라디오 녹음이 대부분이라
   * BGM 으로 쓸 게 거의 없었다. jamendo-albums 는 실제 음악가가 올린 앨범이다.
   *
   * 라이선스를 쿼리에서 정확히 지정한다. 와일드카드로 'by' 를 찾으면
   * by-nc-nd 까지 걸린다 — 표본 200곡 중 146곡이 NC-ND 였다.
   * 쓸 수 있는 CC BY 는 2% 뿐이라, 거르는 게 아니라 처음부터 그것만 찾는다. */
  const CC_BY = 'licenseurl:("http://creativecommons.org/licenses/by/3.0/" '
    + 'OR "https://creativecommons.org/licenses/by/4.0/" '
    + 'OR "http://creativecommons.org/publicdomain/zero/1.0/")';
  /* ⚠️ archive.org 의 라이선스 표시는 **올린 사람이 고른 것**이다.
   * Jamendo 는 아티스트 본인이 올리고 본인이 라이선스를 고르지만,
   * archive 는 아무나 올리고 아무 체크박스나 누를 수 있다.
   *
   * 2026-11-22 에 mediatype:audio 의 CC BY 4.0 상위를 뽑아 봤더니
   * Prince 의 Piano & a Microphone 1983, C418 의 Minecraft Volume
   * Alpha, Coil 의 팬 업로드가 전부 "CC BY" 로 올라와 있었다. 권리자가
   * 허락한 게 아니라 올린 사람이 눌렀을 뿐이다. 그걸 쓰면 주장이 아니라
   * 삭제 요청이 온다 — 경고(strike) 다.
   *
   * 그래서 **컬렉션으로 먼저 가둔다.**
   *   jamendo-albums  Jamendo 가 미러링한 것. 출처가 아티스트다
   *   netlabels       처음부터 CC 로 내는 레이블들. 2,468건이 CC BY 다
   * 둘 다 "CC 로 내려고 만들어진 곳" 이라 표시를 믿을 수 있다.
   * mediatype:audio 전체(41,059건)는 쓰지 않는다. */
  const COLLECTION = has('--netlabels') ? 'collection:netlabels' : 'collection:jamendo-albums';
  const q = MODE === 'pd'
    // 1923~1925 발행만. 미국은 이 해까지 음반이 퍼블릭 도메인이다(2026 기준).
    ? `collection:georgeblood AND date:[1923-01-01 TO 1925-12-31] AND (${QUERY})`
    : `${COLLECTION} AND ${CC_BY} AND (${QUERY})`;
  const d = jget('/advancedsearch.php', {
    q, 'fl[]': ['identifier', 'title', 'creator', 'date', 'licenseurl', 'subject'],
    rows: String(WANT * 5), output: 'json',
  });
  return d.response.docs || [];
}

function filesOf(id) {
  const d = jget(`/metadata/${id}`);
  const m = d.metadata || {};
  const audio = (d.files || []).filter((f) => /\.(mp3|flac|ogg)$/i.test(f.name));
  // 같은 곡의 mp3 를 고른다(flac 은 10배 크고 우리는 어차피 aac 로 다시 뽑는다)
  const mp3 = audio.filter((f) => /\.mp3$/i.test(f.name));
  return { meta: m, files: mp3 };
}

function download(id, name, to) {
  // /download/ 는 번호 붙은 노드로 넘기고 그 주소는 계속 바뀐다. /cors/ 는 직접 준다.
  const buf = curl([`${API}/cors/${id}/${encodeURIComponent(name)}`]);
  if (buf.length < 10000) throw new Error(`너무 작습니다 (${buf.length}B) — 받지 못했습니다`);
  writeFileSync(to, buf);
  return buf.length;
}

/* 주어진 주소에서 그대로 받는다. Jamendo 는 자기 저장소 주소를 준다. */
function downloadFrom(url, to) {
  const buf = curl(['-L', url]);
  if (buf.length < 10000) throw new Error(`너무 작습니다 (${buf.length}B) — 받지 못했습니다`);
  writeFileSync(to, buf);
  return buf.length;
}

/* 파일 이름 앞에 붙은 아티스트 이름을 떼어낸다.
 *
 * 글자를 그대로 맞추면 안 떨어진다. archive.org 가 파일 이름의 비ASCII
 * 글자를 '_' 로 바꿔 두기 때문이다.
 *   creator "Michal Jalochowski"(l 은 획 그은 l) → 파일 "Micha_Ja_ochowski-Canon For Piano No.2"
 *   creator "Tino Gomez"(o 는 악센트)            → 파일 "Tino Gomez-Crazy Blues"
 * 1집에서 이 두 곡이 아티스트 이름을 제목에 달고 화면에 나왔다.
 *
 * 그래서 이름을 '영문·숫자 토막'으로 쪼갠 뒤 토막 사이를 '글자 아닌 것
 * 아무거나(없어도 됨)'로 맞춘다. 악센트는 NFD 로 떼고 비교하되,
 * 몇 글자를 자를지는 원본 기준으로 센다. */
/* archive.org 메타데이터에는 "Anima &amp; Animus" 처럼 HTML 엔티티가 그대로
 * 들어 있다. 그냥 두면 파일 이름의 "Anima & Animus" 와 안 맞아서 아티스트
 * 이름이 제목에 남는다 — 2집 1차에 "Anima amp Animus-A Melody..." 로 나왔다. */
function unent(x) {
  return String(x || '')
    .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
    .replace(/&#0*39;/g, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ');
}

/* 아티스트 이름 뒤에 붙은 영업 문구를 뗀다. 화면 한가운데 "Free License"
 * 가 뜨면 음원이 아니라 라이선스를 파는 가게처럼 보인다.
 * 2026-11-19 11집에서 Stellar Art Wars Free License ·
 * Alexandr Ossipov production music · Gabriel Garcea-Hofmann: MusicComposer
 * 가 걸렸다. 실제 이름을 자르지 않도록 정확히 이 꼬리만 본다. */
const ARTIST_TAILS = [
  ' production music', ' productions music', ' free license', ' royalty free',
  ': musiccomposer', ' music composer', ' music library', ' - topic',
];

export function cleanArtist(a) {
  const s = String(a || '').trim();
  const low = s.toLowerCase();
  const tail = ARTIST_TAILS.find((t) => low.endsWith(t));
  return tail ? s.slice(0, s.length - tail.length).replace(/[\s\-:,]+$/, '') : s;
}

function stripArtist(title, artist) {
  const parts = unent(artist).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (!parts.length) return title;
  const body = parts.join('[^A-Za-z0-9]*');
  const flat = [...title].map((ch) => ch.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const joined = flat.join('');

  // 앞에 붙은 경우: "Dave Lockyer - New Love"
  const head = joined.match(new RegExp(`^${body}\\s*[-._]\\s*`, 'i'));
  if (head) {
    let n = 0, cut = 0;
    while (cut < flat.length && n < head[0].length) { n += flat[cut].length; cut++; }
    return title.slice(cut);
  }
  // 뒤에 붙은 경우: "Tu m oublies-Jacky Daniel" (3집에서 나왔다)
  const tail = joined.match(new RegExp(`\\s*[-._]\\s*${body}\\s*$`, 'i'));
  if (tail) {
    const keep = joined.length - tail[0].length;
    let n = 0, cut = 0;
    while (cut < flat.length && n < keep) { n += flat[cut].length; cut++; }
    return title.slice(0, cut);
  }
  return title;
}

/* 파일 이름에서 진짜 제목만 꺼낸다.
 *   "02-1277237-Joel Dos Santos-Great.mp3"           → "Great"
 *   "1610710-Ambient Samurai-___________181202-2-1"  → (쓰레기라 빈 문자열)
 */
function cleanTitle(fileName, artist) {
  let t = unent(fileName).replace(/\.[^.]+$/, '');
  t = t.replace(/^\d{1,3}\s*[-._]\s*/, '');        // 앞의 트랙 번호
  t = t.replace(/^\d{5,}\s*[-._]\s*/, '');         // Jamendo 내부 ID
  if (artist) t = stripArtist(t, artist);           // 앞에 붙은 아티스트 이름
  t = t.replace(/_{3,}/g, ' ').replace(/[_]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  // (feat. ...) 꼬리를 뗀다. 길어서 제목이 잘린다.
  t = t.replace(/\s*[（(\[]\s*(feat|ft|featuring|with)\b[^）)\]]*[）)\]]?\s*/gi, ' ');
  t = t.replace(/\s+(feat|ft|featuring)\.?\s.*$/i, ' ');
  // 별표·물결 같은 장식 기호를 뗀다 — "Prelude ... *Bright*"
  t = t.replace(/[*~<>|^]+/g, ' ');
  // 괄호 안 설명과 날짜를 떼어낸다. 화면을 넘치게 만드는 주범이다.
  //   "Song for Self-Breaking Man(ぼくが…という歌）2018/12/02 part 2" → "Song for Self-Breaking Man"
  t = t.replace(/[（(［\[][^）)］\]]*[）)］\]]/g, ' ');
  t = t.replace(/\d{4}[/.-]\d{1,2}[/.-]\d{1,2}/g, ' ');
  t = t.replace(/\bpart\s*\d+\b/gi, ' ');
  return finalize(t);
}

/* 어떤 경로로 얻은 제목이든 마지막엔 여기를 지난다.
 * 전에는 정리에 실패하면 원본 앨범 제목으로 되돌아가면서 이 단계를 통째로
 * 건너뛰었다 — 그래서 일본어와 날짜가 붙은 긴 제목이 화면을 넘쳤다. */
function finalize(raw) {
  let t = unent(raw);
  // "Young Jazzmans Grin CC0", "... CC BY" 처럼 라이선스가 제목에 붙어 온다.
  t = t.replace(/[\s._-]*\bCC\s*(0|BY(\s*-?\s*SA)?)\b[\s._-]*$/i, ' ');
  // 화면에 쓰는 Inter 는 한자·가나·키릴을 못 그린다. 빈칸으로 나오므로 떼어낸다.
  t = t.replace(/[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef\u0400-\u04ff]/g, ' ');
  t = t.replace(/\s{2,}/g, ' ').replace(/[\s\-–—_·]+$/, '').replace(/^[\s\-–—_·]+/, '').trim();
  // 밑줄은 띄어쓰기 대신 쓴 것이다 — "White_beach" → "White beach"
  t = t.replace(/_+/g, ' ');
  // 제목 끝에 붙은 연도를 뗀다 — "passage du vent2012"
  t = t.replace(/\s*(19|20)\d{2}\s*$/, '').trim();
  // "SWEET FRANCE wav" 처럼 확장자가 제목에 남아 오는 것이 있다.
  t = t.replace(/[\s._-]+(wav|mp3|flac|ogg|aiff?)$/i, '').trim();
  /* "(Instrumental Version)" 같은 꼬리를 뗀다. Jamendo 에서는 연주곡만
   * 받으므로 이 말이 제목 칸을 잡아먹기만 한다. 괄호가 없는 꼴도 있다. */
  t = t.replace(/[\s(\[-]*\b(instrumental|karaoke|backing\s*track)\s*(version)?\b[)\]]*\s*$/i, '').trim();
  t = t.replace(/[\s,.\-–—_]+$/, '').trim();
  if (!/[A-Za-z]/.test(t)) return '';          // 쓸 글자가 안 남았다
  // "I 2018" 처럼 글자 한두 개에 숫자만 붙은 것은 제목이 아니다.
  if (t.replace(/[^A-Za-z]/g, '').length < 3) return '';
  /* 전부 대문자인 긴 제목은 화면에서 소리 지르는 것처럼 보인다.
   * "LAS FLORES LLORAN UNA CANCION DE AMOR" 가 그렇게 들어왔다.
   * 짧은 것(NEW VIP)은 약자일 수 있으니 그냥 둔다. */
  if (t.length > 15 && t === t.toUpperCase() && /[A-Z]/.test(t)) {
    t = t.toLowerCase().replace(/(^|[\s(\[-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
  }
  /* 클래식 제목이 길어 잘린다 —
   *   "Violin Partita No.2 in D minor, BWV 1004 Chaconne" → 42자에서 뚝.
   * 조성("in D minor")을 먼저 버린다. 화면에서 가장 덜 필요한 정보이고,
   * 작품 번호(BWV 1004)는 그 곡을 가리키는 이름이라 남긴다. */
  if (t.length > 42) {
    const short = t.replace(/\s*,?\s*in\s+[A-G](\s*(sharp|flat|#|b))?\s+(major|minor)\b/i, '');
    if (short.length >= 8) t = short.trim().replace(/\s*,\s*/g, ', ');
  }
  if (t.length > 42) t = `${t.slice(0, 41).trimEnd()}…`;
  return t;
}

/* 받아 놓고 소리를 재 본다.
 *
 * 태그와 제목으로는 타악기가 센 곡을 못 거른다. 1집 14곡을 재 보니
 * 3kHz 위쪽 에너지가 전체보다 13.4dB 낮은 BAILARINA 가 가장 밝았고,
 * 피아노·재즈 쪽은 -17 ~ -30dB 였다. 그래서 -14dB 를 선으로 잡는다.
 * 이보다 밝으면 드럼이 앞에 나와 있다는 뜻이고, 조용한 사무실에 깔기 어렵다.
 *
 * ⚠️ 다이내믹 레인지(LRA)로는 거르지 않는다. 처음엔 "큰 곡 = 영화음악"
 * 이라 보고 상한을 두려 했는데, 1집에서 LRA 가 가장 큰 곡(17.3)이
 * 하필 제일 서정적인 Funeral piano melody 였다. 솔로 피아노가 원래 그렇다. */
/* 크리스마스 집은 기준을 낮춘다.
 * 캐럴에는 종·글로켄슈필·탬버린이 들어가서 고역이 원래 밝다. -14 로 재면
 * 19곡 중 15곡이 "너무 밝다"로 지워진다 — 거르려던 것은 EDM 이지 종이
 * 아니다. -9 로 두면 종은 통과하고 드럼이 앞에 선 곡은 여전히 걸린다. */
/* 무드마다 밝기 기준이 다르다. 캐럴은 종 때문에, 스윙은 브러시와 심벌
 * 때문에 고역이 원래 밝다. 같은 자로 재면 장르째로 지워진다. */
/* 노래가 들어가면 고역이 원래 밝다 — 사람 목소리의 자음이 거기 있다.
 * 연주곡 기준(-14)을 그대로 쓰면 쓸 만한 곡까지 "너무 밝다" 고 버린다. */
/* 그루브 네 무드는 하이햇이 들어가서 기본값 -14 로는 거의 다 버려진다.
 * 2026-11-27 에 chillhop 으로 재 보니 -11 에서 11곡 중 5곡이 통과했다. */
const BRIGHT_BY_MOOD = { 크리스마스: '-9', 연말: '-12', 남성보컬: '-8', 여성보컬: '-8',
  로파이힙합: '-11', 소울그루브: '-11', 재즈퓨전: '-11', 다운템포: '-11',
  조용한전자: '-14' };   // 전자음은 기본값 그대로 — 여기를 풀면 센 EDM 이 들어온다
const MAX_BRIGHT = Number(val('--bright', BRIGHT_BY_MOOD[MOOD] || '-14'));

function rmsOf(file, af) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', '20', '-t', '90',
    '-i', file, '-af', `${af ? `${af},` : ''}astats=measure_perchannel=none`, '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = `${r.stdout || ''}${r.stderr || ''}`.match(/RMS level dB:\s*(-?[\d.]+|-?inf)/);
  return m ? (/inf/.test(m[1]) ? -120 : Number(m[1])) : null;
}

/* 고역이 전체보다 몇 dB 낮은가. 낮을수록 어둡고 차분하다. */
function brightness(file) {
  const full = rmsOf(file, null);
  const hi = rmsOf(file, 'highpass=f=3000');
  return (full === null || hi === null) ? null : hi - full;
}

/* 제목에 걸러야 할 말이 있나.
 * 크리스마스 집에서는 캐럴 단어를 통과시킨다. */
function badTitle(t) {
  const low = ` ${String(t).toLowerCase()} `;
  /* 저작권 살아 있는 곡의 제목은 무드와 상관없이 막는다.
   * 구두점을 빼고 견준다 — "It's" 와 "Its" 가 둘 다 온다. */
  const flat = String(t).toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ');
  let song = COPYRIGHTED_SONGS.find((x) => flat.includes(x.replace(/[^a-z0-9 ]/g, '')));
  /* ⚠️ 제목이 잘려서 오는 경우 (2026-12-08).
   * Jamendo 는 긴 제목을 42자에서 "…" 로 끊어 준다. 그래서
   *   "It's beginning to look a lot like Christm…"
   * 이 통째 비교를 빠져나갔다 — 4집을 멜로디 주장으로 망친 **바로 그 곡**이
   * 28집 후보로 다시 들어왔다. 끝의 잘린 낱말을 떼고, 막아야 할 곡과
   * **연속 다섯 낱말**이 겹치면 막는다. 통째 비교만으로는 못 잡는다. */
  if (!song) {
    const ws = flat.trim().split(' ').filter(Boolean);
    if (/…|\.\.\.\s*$/.test(String(t))) ws.pop();
    const grams = new Set();
    for (let i = 0; i + 5 <= ws.length; i += 1) grams.add(ws.slice(i, i + 5).join(' '));
    if (grams.size) {
      song = COPYRIGHTED_SONGS.find((x) => {
        const fw = x.replace(/[^a-z0-9 ]/g, '').trim().split(' ').filter(Boolean);
        for (let i = 0; i + 5 <= fw.length; i += 1) if (grams.has(fw.slice(i, i + 5).join(' '))) return true;
        return false;
      });
    }
  }
  if (song) return `저작권 살아 있는 곡: ${song}`;

  /* 남의 곡을 다시 연주한 것·타입 비트. 구두점을 뗀 제목과 견준다. */
  const padded = ` ${flat} `;
  const copycat = COPYCAT_WORDS.find((w) => padded.includes(` ${w} `));
  if (copycat) return `재현곡·타입비트로 보임: ${copycat}`;

  const words = MOOD === '크리스마스' ? BAD_WORDS : [...BAD_WORDS, ...XMAS_WORDS];
  return words.find((w) => low.includes(` ${w} `) || low.includes(`${w} `) && low.trim().startsWith(w));
}

/* 이미 쓴 곡과 한 번 뺀 곡은 또 받지 않는다. bgm/ 아래 모든 목록.json 을 본다.
 *
 * 2집에 1집 곡이 다시 들어오면 구독자가 바로 알아챈다.
 * rejected 도 같이 보는 이유: 3집에서 합창곡 두 개를 목록에서 지웠더니,
 * '쓴 곡' 명단에서도 같이 빠져서 다음 내려받기에 그대로 다시 들어왔다.
 * 뺀 것은 뺐다고 적어 둬야 한다. */
/* 채널 전체에서 아티스트별 곡 수를 센다.
 *
 * 한 집에 두 곡까지로 막아 놨는데도 8집까지 Christian Zell 이 다섯 집,
 * Josh Woodward 와 Steve Zwart 가 네 집에 나왔다. 인기순으로만 뽑으니
 * 매번 같은 곡이 위에 뜨는 탓이다 — 4,369곡이 있는데 위쪽 몇백 곡만
 * 보고 있었다. 집을 건너서도 세어서 막는다. */
function artistCountsAcross() {
  const n = new Map();
  if (!existsSync(BGM_ROOT)) return n;
  const dirs = [BGM_ROOT, ...readdirSync(BGM_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => join(BGM_ROOT, d.name))];
  for (const d of dirs) {
    const f = join(d, '목록.json');
    if (!existsSync(f)) continue;
    try {
      (JSON.parse(readFileSync(f, 'utf8')).tracks || []).forEach((t) => {
        const k = String(t.artist || '').toLowerCase().trim();
        if (k) n.set(k, (n.get(k) || 0) + 1);
      });
    } catch { /* 읽히지 않으면 없는 셈 친다 */ }
  }
  return n;
}

/* 제목+아티스트를 한 덩이로 만든 열쇠. 대소문자·기호·공백을 지운다. */
function sameKey(title, artist) {
  const n = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return `t:${n(title)}|${n(artist)}`;
}

function usedElsewhere() {
  const seen = new Set();
  if (!existsSync(BGM_ROOT)) return seen;
  const dirs = [BGM_ROOT, ...readdirSync(BGM_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => join(BGM_ROOT, d.name))];
  for (const d of dirs) {
    const f = join(d, '목록.json');
    if (!existsSync(f)) continue;
    try {
      const j = JSON.parse(readFileSync(f, 'utf8'));
      const note = (t) => {
        if (!t) return;
        /* 두 가지로 적어 둔다. 번호만 보면 같은 곡이 다른 번호로 다시
         * 올라왔을 때 못 걸러낸다 — 14집에 3집의 Silent Weave 와
         * 5집의 Damp Haze 가 그렇게 다시 들어왔다. */
        if (t.source) seen.add(String(t.source).split('/').pop());
        if (t.file) seen.add(String(t.file).replace(/\.mp3$/i, ''));
        if (t.title) seen.add(sameKey(t.title, t.artist));
      };
      (j.tracks || []).forEach(note);
      /* ⚠️ rejected 는 예전에 번호 문자열이었는데 지금은 곡 객체다.
       * String(객체) 는 "[object Object]" 가 되어 아무것도 못 거른다.
       * 그래서 한 번 뺀 곡(zero-project · The Factory)이 다음 집에
       * 그대로 다시 들어왔다. 둘 다 받아들인다. */
      (j.rejected || []).forEach((r) => {
        if (typeof r === 'string' || typeof r === 'number') seen.add(String(r));
        else note(r);
      });
    } catch { /* 읽히지 않으면 없는 셈 친다 */ }
  }
  return seen;
}

/* ── Jamendo 경로 ─────────────────────────────────────────────
 * archive.org 경로(mainArchive)와 거르개를 그대로 나눠 쓴다 —
 * 라이선스·제목·아티스트 수·밝기. 다른 것은 후보를 어디서 받느냐뿐이다. */
async function mainJamendo() {
  if (!CLIENT_ID) {
    fail('Jamendo client_id 가 없습니다.\n'
      + '   --client <ID> 로 주거나 JAMENDO_CLIENT_ID 환경변수에 넣어 주세요.\n'
      + '   devportal.jamendo.com → Applications → 앱 이름 옆의 키');
  }

  console.log('─'.repeat(60));
  const kind = NAMES.length ? '곡 이름으로 지목'
    : ((has('--vocal') || /보컬$/.test(MOOD)) ? '노래' : '연주곡');
  console.log(`Jamendo 공식 API — ${kind}${NAMES.length ? '' : ' · 인기순'}`);
  console.log(NAMES.length
    ? `찾는 곡 ${NAMES.length}개 · 목표 ${WANT}곡`
    : `${MOOD ? `무드: ${MOOD}` : `태그: ${val('--q', '')}`} · 목표 ${WANT}곡`);
  console.log('─'.repeat(60));

  let docs;
  try {
    docs = NAMES.length ? searchJamendoByName({
      clientId: CLIENT_ID, names: NAMES,
      vocal: has('--vocal') ? true : (has('--instrumental') ? false : undefined),
      minSec: MIN_SEC, maxSec: MAX_SEC,
    }) : searchJamendo({
      clientId: CLIENT_ID, mood: MOOD, tags: MOOD ? '' : val('--q', ''),
      speed: has('--any-speed') ? '' : undefined,
      acoustic: has('--acoustic') ? true : (has('--any-sound') ? false : undefined),
      vocal: has('--vocal') ? true : undefined,
      gender: val('--gender', '') || undefined,
      offset: Number(val('--offset', '0')),
      limit: Math.min(200, Math.max(40, WANT * 6)),
      minSec: MIN_SEC, maxSec: MAX_SEC,
    });
  } catch (e) { fail(e.message); }
  if (!docs.length) {
    fail(NAMES.length
      ? '그 이름의 곡을 못 찾았습니다. 철자를 바꾸거나 곡을 더 넣어 보세요.'
      : '후보가 없습니다. 무드를 바꾸거나 --q 로 태그를 직접 주세요.');
  }
  console.log(`후보 ${docs.length}곡\n`);

  mkdirSync(BGM, { recursive: true });
  const listFile = join(BGM, '목록.json');
  const list = existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : { tracks: [] };
  list.note = '자유롭게 쓸 수 있는 음원만 넣는다. fetch-music.mjs 가 라이선스를 걸러 적는다.';
  list.tracks = list.tracks || [];
  const already = new Set(list.tracks.map((t) => t.file));
  const used = usedElsewhere();

  const perArtist = new Map();
  const seenBy = (a) => perArtist.get(String(a).toLowerCase().trim()) || 0;
  list.tracks.forEach((t) => {
    const k = String(t.artist).toLowerCase().trim();
    perArtist.set(k, (perArtist.get(k) || 0) + 1);
  });
  const MAX_PER_ARTIST = Number(val('--per-artist', '2'));
  /* 채널 전체 기준. 이걸 넘은 아티스트는 새 집에서 안 받는다. */
  const MAX_ACROSS = Number(val('--artist-cap', '4'));
  const across = artistCountsAcross();
  const acrossOf = (a) => across.get(String(a).toLowerCase().trim()) || 0;

  let got = 0, skipped = 0;
  for (const d of docs) {
    if (got >= WANT) break;

    const lic = licenseOK(d.licenseUrl);
    if (!lic.ok) { skipped++; continue; }

    const safe = `jamendo-${d.id}.mp3`;
    if (already.has(safe) || used.has(`jamendo-${d.id}`) || used.has(d.id)) { skipped++; continue; }

    /* Jamendo 제목은 파일 이름이 아니라 사람이 적은 제목이라 꽤 깨끗하다.
     * 그래도 같은 손질을 거친다 — 한자·대문자·아티스트 이름이 가끔 섞인다. */
    /* 아티스트 이름에 붙은 괄호 설명을 뗀다 —
     * "Josh Woodward (Instrumental Versions)" → "Josh Woodward" */
    const artist = cleanArtist(
      unent(d.artist).replace(/\s*[（(\[][^）)\]]*[）)\]]\s*$/, '').trim()) || d.artist;
    const title = finalize(stripArtist(unent(d.title), artist));
    if (!title) { console.log(`  — 건너뜀: 화면에 쓸 제목이 없음 (${d.id})`); skipped++; continue; }

    const same = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (same(title) === same(artist)) { skipped++; continue; }

    if (BAD_ARTISTS.some((a) => same(a) === same(artist))) {
      console.log(`  — 건너뜀: ${title} (${artist} — 화면에 쓸 수 없는 이름)`);
      skipped++; continue;
    }

    /* 번호가 달라도 같은 곡이면 거른다. Jamendo 에는 같은 녹음이 번호를
     * 바꿔 다시 올라오는 일이 있다 — 14집에 3집의 Silent Weave 와
     * 5집의 Damp Haze 가 그렇게 들어왔다. 제목+아티스트로 한 번 더 본다. */
    if (used.has(sameKey(title, artist))) {
      console.log(`  — 건너뜀: ${title} (이미 다른 집에 있는 곡)`);
      skipped++; continue;
    }

    /* 화면에 쓰는 Inter 는 키릴·한자·가나를 못 그린다. 제목은 finalize 가
     * 걸러 왔는데 아티스트 이름은 안 보고 있었다 — 9집 후보에
     * "Анатолий Дехт" 가 올라왔고, 그대로 두면 아티스트 줄이 빈칸이 된다.
     * 이름을 고쳐 쓸 수는 없으니(남의 이름이다) 그 곡을 받지 않는다. */
    if (!/[A-Za-z]/.test(artist)) {
      console.log(`  — 건너뜀: ${title.slice(0, 28)} (아티스트 이름을 화면에 못 그림)`);
      skipped++; continue;
    }

    const bad = badTitle(title);
    if (bad) { console.log(`  — 건너뜀: ${title.slice(0, 34)} ("${bad}")`); skipped++; continue; }

    if (seenBy(artist) >= MAX_PER_ARTIST) { skipped++; continue; }
    if (acrossOf(artist) >= MAX_ACROSS) {
      console.log(`  — 건너뜀: ${title.slice(0, 28)} (${artist.slice(0, 18)} — 채널에 이미 ${acrossOf(artist)}곡)`);
      skipped++; continue;
    }

    console.log(`  ${String(got + 1).padStart(2, '0')}. ${title}  (${Math.floor(d.seconds / 60)}:${String(d.seconds % 60).padStart(2, '0')})`);
    console.log(`      ${artist.slice(0, 34)} · ${lic.name}${d.speed ? ` · ${d.speed}` : ''}`);

    if (!DRY) {
      const to = join(BGM, safe);
      try {
        const n = downloadFrom(d.downloadUrl, to);
        console.log(`      ↓ ${(n / 1048576).toFixed(1)} MB`);
      } catch (e) { console.log(`      ✗ 실패: ${e.message}`); skipped++; continue; }

      const br = brightness(to);
      if (br !== null && br > MAX_BRIGHT) {
        console.log(`      ✗ 너무 밝습니다 (고역 ${br.toFixed(1)}dB > ${MAX_BRIGHT}) — 지웁니다`);
        try { unlinkSync(to); } catch { /* 이미 없으면 그만 */ }
        skipped++; continue;
      }
    }

    list.tracks.push({
      file: safe, title, artist,
      recorded: d.year || '?',
      license: lic.name,
      /* 약관 4.1 — 아티스트(창작자)·Jamendo(제공자)·곡 페이지 링크 셋 다 들어간다. */
      credit: `${title} — ${artist} (${lic.name}) · Provided by Jamendo · ${d.pageUrl}`,
      source: d.pageUrl,
    });
    perArtist.set(artist.toLowerCase().trim(), seenBy(artist) + 1);
    got++;
  }

  if (!DRY) writeFileSync(listFile, `${JSON.stringify(list, null, 2)}\n`);
  console.log('─'.repeat(60));
  console.log(`✅ ${got}곡${DRY ? ' (dry — 받지 않음)' : ' 받음'} · 거름 ${skipped}곡`);
  console.log(`   목록: ${listFile.replace(ROOT, 'playlist')} (현재 ${list.tracks.length}곡)`);
}

async function mainArchive() {
  console.log('─'.repeat(60));
  const where = MODE === 'pd' ? '1923~1925 퍼블릭 도메인'
    : (has('--netlabels') ? 'netlabels (CC 로 내는 레이블)' : 'jamendo-albums');
  console.log(`archive.org 에서 음원 찾기 — ${where}`);
  console.log(`${MOOD ? `무드: ${MOOD}` : `검색어: ${QUERY.slice(0, 60)}`} · 목표 ${WANT}곡`);
  console.log('─'.repeat(60));

  const docs = search();
  if (!docs.length) fail('검색 결과가 없습니다. --q 를 바꿔 보세요.');

  mkdirSync(BGM, { recursive: true });
  const listFile = join(BGM, '목록.json');
  const list = existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : { tracks: [] };
  list.note = '자유롭게 쓸 수 있는 음원만 넣는다. fetch-music.mjs 가 라이선스를 걸러 적는다.';
  list.tracks = list.tracks || [];
  const already = new Set(list.tracks.map((t) => t.file));
  const used = usedElsewhere();

  /* 같은 사람 곡이 세 곡씩 들어오면 플레이리스트가 얇아 보인다.
   * 3집 1차에 Christian Zell 이 3곡이었다. 한 집에 둘까지만 받는다. */
  const perArtist = new Map();
  const seenBy = (a) => perArtist.get(String(a).toLowerCase().trim()) || 0;
  list.tracks.forEach((t) => {
    const k = String(t.artist).toLowerCase().trim();
    perArtist.set(k, (perArtist.get(k) || 0) + 1);
  });
  const MAX_PER_ARTIST = Number(val('--per-artist', '2'));

  let got = 0, skipped = 0;
  for (const doc of docs) {
    if (got >= WANT) break;

    const lic = MODE === 'pd'
      ? { ok: true, name: `퍼블릭 도메인 (${String(doc.date || '').slice(0, 4)} 발행)`, credit: false }
      : licenseOK(doc.licenseurl);
    if (!lic.ok) { skipped++; continue; }
    if (used.has(doc.identifier)) { skipped++; continue; }   // 다른 집에 이미 있다

    let info;
    try { info = filesOf(doc.identifier); } catch { skipped++; continue; }
    if (!info.files.length) { skipped++; continue; }

    // 길이를 먼저 본다. 메타데이터에 있으므로 받기 전에 거를 수 있다.
    const sized = info.files
      .map((f) => ({ f, sec: Number(f.length || 0) }))
      .filter((x) => x.sec >= MIN_SEC && x.sec <= MAX_SEC);
    if (!sized.length) {
      const any = Number((info.files[0] || {}).length || 0);
      console.log(`  — 건너뜀: ${String(doc.title).slice(0, 36)} (${any ? `${Math.round(any)}초` : '길이 불명'})`);
      skipped++; continue;
    }
    const f = sized[0].f;
    const safe = `${doc.identifier}`.replace(/[^\w.-]/g, '_').slice(0, 70) + '.mp3';
    if (already.has(safe)) continue;

    const artist = Array.isArray(doc.creator) ? doc.creator[0] : (doc.creator || info.meta.creator || '미상');
    // Jamendo 파일 이름은 "02-1277237-Joel Dos Santos-Great.mp3" 꼴이다.
    // 트랙번호·내부ID·아티스트가 앞에 붙어 있어 그대로 쓰면 제목이 쓰레기가 된다.
    // 파일 이름에서 못 건지면 앨범 제목으로 가되, 그것도 반드시 finalize 를 지난다.
    // 앨범 제목으로 되돌아갈 때도 아티스트 이름을 뗀다.
    // 안 떼면 "Dave Lockyer - New Love" 처럼 이름이 제목에 남는다.
    const title = cleanTitle(f.name, artist) || finalize(stripArtist(unent(doc.title), artist));
    if (!title) { console.log(`  — 건너뜀: 화면에 쓸 수 있는 제목이 없음 (${doc.identifier})`); skipped++; continue; }

    /* 제목이 아티스트 이름과 같으면 제목이 아니다 — 앨범 제목이 사람 이름인
     * 경우가 있다("Svetlana Sorokina"). 화면에 두 줄 같은 이름이 뜬다. */
    const same = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (same(title) === same(artist)) {
      console.log(`  — 건너뜀: 제목이 아티스트 이름과 같음 (${title.slice(0, 30)})`);
      skipped++; continue;
    }

    /* ⚠️ 이름이 널리 알려진 사람이 "CC BY" 로 올라와 있으면 거의 틀림없이
     * 올린 사람이 권리자가 아니다. 의심스러우면 받지 않는다 — 틀렸을 때
     * 잃는 것이 너무 크다. 위의 FAMOUS_UPLOADS 주석 참고. */
    const flat = (x) => String(x).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    const who = ` ${flat(artist)} `;
    const famous = FAMOUS_UPLOADS.find((n) => who.includes(` ${n} `));
    if (famous) {
      console.log(`  — 건너뜀: ${title.slice(0, 30)} (${artist} — 올린 사람이 권리자가 아닐 것이다)`);
      skipped++; continue;
    }
    if (BAD_ARTISTS.some((a) => flat(a) === flat(artist))) { skipped++; continue; }

    if (seenBy(artist) >= MAX_PER_ARTIST) {
      console.log(`  — 건너뜀: ${title.slice(0, 30)} (${String(artist).slice(0, 20)} 곡이 이미 ${MAX_PER_ARTIST}개)`);
      skipped++; continue;
    }

    const bad = badTitle(title);
    if (bad) { console.log(`  — 건너뜀: ${title.slice(0, 36)} ("${bad}")`); skipped++; continue; }

    // 태그로 EDM 계열을 막는다. 제목만 봐서는 알 수 없다 — "Full Moon Dub" 이
    // 그렇게 들어왔다.
    const subs = (Array.isArray(doc.subject) ? doc.subject : [doc.subject || ''])
      .map((x) => String(x).toLowerCase());
    /* 크리스마스 집에서는 장르 태그를 느슨하게 본다.
     * Jamendo 는 캐럴에 rock 태그를 헐겁게 붙여 놔서, 평소 목록 그대로
     * 쓰면 18곡 중 2곡만 남는다. 대신 확실히 아닌 것만 막고, 타악기가
     * 센 곡은 받아서 소리를 재는 쪽(고역 -14dB)으로 거른다. */
    /* 연말은 funk·latin·percussion 을 막지 않는다 — 라운지·보사의 결이다.
     * 전자음악 계열은 그대로 막는다. */
    const subjectBlock = MOOD === '크리스마스' ? XMAS_BAD_SUBJECTS
      : MOOD === '연말' ? BAD_SUBJECTS.filter((b) => !['funk', 'latin', 'salsa', 'percussion', 'disco'].includes(b))
      : BAD_SUBJECTS;
    const hitSub = subjectBlock.find((b) => subs.some((x) => x === b || x.includes(b)));
    if (hitSub) { console.log(`  — 건너뜀: ${title.slice(0, 34)} (태그 "${hitSub}")`); skipped++; continue; }

    console.log(`  ${String(got + 1).padStart(2, '0')}. ${title}  (${Math.floor(sized[0].sec / 60)}:${String(Math.round(sized[0].sec % 60)).padStart(2, '0')})`);
    console.log(`      ${String(artist).slice(0, 40)} · ${lic.name}`);

    if (!DRY) {
      const to = join(BGM, safe);
      try {
        const n = download(doc.identifier, f.name, to);
        console.log(`      ↓ ${(n / 1048576).toFixed(1)} MB`);
      } catch (e) { console.log(`      ✗ 실패: ${e.message}`); skipped++; continue; }

      const br = brightness(to);
      if (br !== null && br > MAX_BRIGHT) {
        console.log(`      ✗ 너무 밝습니다 (고역 ${br.toFixed(1)}dB > ${MAX_BRIGHT}) — 지웁니다`);
        try { unlinkSync(to); } catch { /* 이미 없으면 그만 */ }
        skipped++; continue;
      }
      if (br !== null) console.log(`      고역 ${br.toFixed(1)}dB`);
    }

    list.tracks.push({
      file: safe, title, artist,
      recorded: String(doc.date || info.meta.date || '').slice(0, 4) || '?',
      license: lic.name,
      // CC BY 는 출처를 밝혀야 한다. 설명란에 넣을 문구를 미리 적어 둔다.
      credit: lic.credit ? `${title} — ${artist} (${lic.name}) · archive.org/details/${doc.identifier}` : '',
      source: `https://archive.org/details/${doc.identifier}`,
    });
    perArtist.set(String(artist).toLowerCase().trim(), seenBy(artist) + 1);
    got++;
  }

  if (!DRY) writeFileSync(listFile, `${JSON.stringify(list, null, 2)}\n`);
  console.log('─'.repeat(60));
  console.log(`✅ ${got}곡${DRY ? ' (dry — 받지 않음)' : ' 받음'} · 거름 ${skipped}곡`);
  console.log(`   목록: ${listFile.replace(ROOT, 'playlist')} (현재 ${list.tracks.length}곡)`);
  if (list.tracks.some((t) => t.credit)) {
    console.log('\n⚠️ CC BY 곡이 있습니다. 유튜브 설명란에 아래를 넣어야 합니다:');
    list.tracks.filter((t) => t.credit).forEach((t) => console.log(`   ${t.credit}`));
  }
}

const main = SRC === 'jamendo' ? mainJamendo : mainArchive;
main().catch((e) => fail(e.stack || String(e)));
