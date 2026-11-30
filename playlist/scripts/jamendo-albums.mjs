// Jamendo /tracks 색인이 죽었을 때 쓰는 우회 수집기
//
// 2026-11-30. /tracks 에 필터를 붙이면 무엇이든 0 건을 돌려주는 장애가
// 났다(에러 없이 status:success 에 결과만 빈다). 곡 ID 로 콕 집어도 0 이다.
// 반면 /artists 와 /albums 는 필터까지 멀쩡하고, 중첩 엔드포인트
// /albums/tracks/ 는 앨범에 곡을 딸려서 돌려준다. 그 길로 받는다.
//
//   JAMENDO_CLIENT_ID=... node playlist/scripts/jamendo-albums.mjs --vol 026 --hours 4
//
// ⚠️ client_id 는 저장소에 넣지 않는다. 환경변수로만 준다.
//
// 이 경로로 잃는 것 — API 가 안 주기 때문에 우리가 대신 못 건다:
//   · vocalinstrumental=instrumental  (연주곡만)  ← 보컬이 섞일 수 있다
//   · 밝기·속도 게이트
//   · 인기순 정렬
// 라이선스는 응답의 license_ccurl 을 보고 우리가 직접 CC BY 만 남긴다
// (ccnc/ccnd/ccsa 파라미터는 이 엔드포인트에서 무시된다).
//
// 평소 경로가 살아나면 fetch-music.mjs 를 쓴다. 이건 비상용이다.
import { mkdirSync, writeFileSync, existsSync, createWriteStream, readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const VOL = val('--vol', '').replace(/[^\w-]/g, '');
const HOURS = Number(val('--hours', '4'));
const PER_ARTIST = Number(val('--per-artist', '2'));
const CID = process.env.JAMENDO_CLIENT_ID;

if (!VOL) { console.error('\n❌ --vol 을 주세요 (예: --vol 026)\n'); process.exit(1); }
if (!CID) { console.error('\n❌ JAMENDO_CLIENT_ID 환경변수가 없습니다.\n'); process.exit(1); }

/* 앨범 이름으로 찾는다. 태그는 이 엔드포인트에서 안 먹는다. */
const TERMS = val('--terms',
  'lofi,lo-fi,chillhop,beats,chill,downtempo,mellow,groove,night,study,relax,jazzy,smooth,tape,'
  + 'dream,rain,calm,quiet,slow,warm,late,soft,evening,coffee,window,room,sleep,focus,'
  + 'piano,keys,vinyl,dust,haze,fog,moon,city,street,walk,drift,float,blue,amber'
).split(',').map((s) => s.trim()).filter(Boolean);

/* 제목 거르개. fetch-music.mjs 의 COPYCAT_WORDS 와 같은 뜻이다 —
 * 타입비트·재현곡은 멜로디 주장이 붙고 그건 분쟁으로 못 이긴다. */
const COPYCAT = ['type beat', 'typebeat', 'free beat', 'reprod', 'prod', 'prod by',
  'remake', 'cover', 'instrumental version', 'tribute',
  'drake', 'post malone', 'travis scott', 'weeknd', 'kendrick', 'j cole', 'eminem',
  'kanye', 'rihanna', 'beyonce', 'bruno mars', 'dua lipa', 'billie eilish', 'ariana',
  'taylor swift', 'ed sheeran', 'justin bieber', 'doja cat', 'nicki minaj'];
/* 제목만 보고 걸러내는 것들. 26집 1차 수집에서 52곡 중 19곡이 여기 걸렸다.
 * 평소 경로에는 연주곡·인기순 필터가 있어서 이런 것이 안 올라왔다. */
const REJECT = [
  [/feat\.|\bft\b/i,                   '피처링 = 보컬'],
  [/remix|bootleg|\btheme\b|\(edit|\[.*edit/i, '리믹스·테마·에딧'],
  [/_|audiorecord|^\s*\w{1,2}\s*(\(\d+\))?\s*$/i, '파일명 같은 제목'],
  [/-\s*\d+\s*-|\bproducer\b|\w+\d\s*\(/i,  '번호 조각·프로듀서 크레딧'],
  [/^\s*\d{1,2}\s*[-.]/,              '앞에 붙은 트랙 번호'],
  [/\bPART\b\s*\d|\bpt\.?\s*\d/i,    'PART 번호'],
  [/^[A-Za-z]?\d{5,}$|^[A-Za-z]+\d[A-Za-z0-9]{4,}$/, '파일명 같은 코드'],
  [/\bsinging\b|\bvocal\b|\bsings\b|\bchoir\b/i, '노래 = 보컬'],
  [/^\s*\w+\s+\d\s*$/,               '번호 붙은 제목'],
  /* 널리 아는 곡은 녹음이 CC BY 여도 작곡이 보호된다. 멜로디 주장이
   * 붙으면 분쟁으로 못 이긴다 — 4집의 It's Beginning to Look a Lot
   * Like Christmas, 13집의 A Felicidade 가 그랬다. */
  [/quiet night|corcovado|girl from ipanema|autumn leaves|fly me to the moon|summertime|blue bossa|take five|my funny valentine|amazing grace|greensleeves|canon in d|clair de lune|gymnop|moonlight sonata|fur elise|ave maria|silent night|jingle bell/i,
    '널리 아는 곡 = 멜로디 주장'],
];

/* "아티스트명 - 제목" 꼴은 보통 앨범에서 떼어낸 조각이다. */
const artistDash = (title, artist) => title.includes(' - ')
  && artist.toLowerCase().includes(title.split(' - ')[0].trim().toLowerCase());

/* 이미 낸 집에 쓴 곡은 다시 쓰지 않는다. 제목+아티스트로 맞춘다 —
 * 같은 곡이 다른 ID 로 다시 올라와 있는 경우가 있다. */
const USED = new Set();
for (const f of readdirSync(join(ROOT, 'bgm'), { withFileTypes: true })) {
  if (!f.isDirectory() || f.name === VOL) continue;
  const lf = join(ROOT, 'bgm', f.name, '목록.json');
  if (!existsSync(lf)) continue;
  for (const t of JSON.parse(readFileSync(lf, 'utf8')).tracks || []) {
    USED.add(`${(t.title || '').trim().toLowerCase()}|${(t.artist || '').trim().toLowerCase()}`);
  }
}

const flat = (s) => ` ${String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()} `;

const get = async (u) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

const pool = new Map();
console.log(`\n앨범 이름으로 찾습니다 (검색어 ${TERMS.length}개)`);
for (const q of TERMS) {
  const u = `https://api.jamendo.com/v3.0/albums/tracks/?client_id=${CID}&format=json`
    + `&limit=100&namesearch=${encodeURIComponent(q)}&audioformat=mp32`;
  let d;
  try { d = await get(u); } catch (e) { console.log(`   ${q}: 실패 (${e.message})`); continue; }
  let add = 0;
  for (const a of d.results || []) {
    for (const t of a.tracks || []) {
      if (pool.has(t.id)) continue;
      if (!/\/licenses\/by\//.test(t.license_ccurl || '')) continue;   // CC BY 만
      if (!t.audiodownload_allowed) continue;
      const dur = Number(t.duration || 0);
      if (dur < 90 || dur > 480) continue;
      if (COPYCAT.find((w) => flat(t.name).includes(` ${w} `))) continue;
      if (REJECT.find(([re_]) => re_.test(t.name))) continue;
      if (artistDash(t.name, a.artist_name || '')) continue;
      if (/various\s*artist|varios\s*artist/i.test(a.artist_name || '')) continue;
      if (USED.has(`${t.name.trim().toLowerCase()}|${(a.artist_name || '').trim().toLowerCase()}`)) continue;
      pool.set(t.id, { id: t.id, title: t.name, artist: a.artist_name || '미상',
        album: a.name, dur, url: t.audiodownload });
      add += 1;
    }
  }
  console.log(`   ${q}: +${add}`);
}
console.log(`\n쓸 수 있는 곡 ${pool.size}개`);

/* 아티스트를 고루 섞는다. 한 사람이 많이 들어가면 그 아티스트에게 주장이
 * 걸릴 때 집 전체가 흔들린다. */
const byArtist = new Map();
for (const t of pool.values()) {
  if (!byArtist.has(t.artist)) byArtist.set(t.artist, []);
  byArtist.get(t.artist).push(t);
}
const lanes = [...byArtist.values()].map((v) => v.sort((a, b) => b.dur - a.dur).slice(0, PER_ARTIST));
const picked = [];
let want = HOURS * 3600;
for (let i = 0; i < PER_ARTIST; i += 1) {
  for (const lane of lanes) {
    if (!lane[i]) continue;
    if (picked.reduce((s, t) => s + t.dur, 0) >= want) break;
    picked.push(lane[i]);
  }
}
const total = picked.reduce((s, t) => s + t.dur, 0);
console.log(`고른 곡 ${picked.length}개 · ${(total / 3600).toFixed(2)}시간 `
  + `· 아티스트 ${new Set(picked.map((t) => t.artist)).size}명 (한 사람 최대 ${PER_ARTIST}곡)`);

const dir = join(ROOT, 'bgm', VOL);
mkdirSync(dir, { recursive: true });
const tracks = [];
let n = 0;
for (const t of picked) {
  const file = `jamendo-${t.id}.mp3`;
  const path = join(dir, file);
  if (!existsSync(path)) {
    try {
      const r = await fetch(t.url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await pipeline(Readable.fromWeb(r.body), createWriteStream(path));
    } catch (e) { console.log(`   ✗ ${t.title} (${e.message})`); continue; }
  }
  const src = `https://www.jamendo.com/track/${t.id}`;
  tracks.push({ file, title: t.title, artist: t.artist, recorded: '',
    license: 'CC BY',
    credit: `${t.title} — ${t.artist} (CC BY) · Provided by Jamendo · ${src}`,
    source: src });
  n += 1;
  if (n % 10 === 0) console.log(`   ${n}/${picked.length} 받음`);
}
writeFileSync(join(dir, '목록.json'),
  `${JSON.stringify({ tracks, note:
    'jamendo-albums.mjs 로 받았다 — /tracks 색인 장애 때 쓴 우회 경로라 '
    + '연주곡 필터와 밝기 게이트가 걸리지 않았다. 보컬이 섞여 있을 수 있다.' },
  null, 2)}\n`);
console.log(`\n✅ ${tracks.length}곡 · playlist/bgm/${VOL}/목록.json 에 적었습니다\n`);
