// 간단한 JSON 파일 DB (Render 무료 플랜은 재시작 시 디스크가 초기화될 수 있으므로
// 클라이언트도 로컬 백업을 가지고 있다가 서버에 프로필이 없으면 다시 업로드합니다)
import fs from 'fs';
import path from 'path';

const DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const FILE = path.join(DIR, 'db.json');

export const db = { profiles: {}, auctions: [], auctionSeq: 1 };

export function load() {
  try {
    fs.mkdirSync(DIR, { recursive: true });
    if (fs.existsSync(FILE)) Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf8')));
    console.log(`[db] loaded ${Object.keys(db.profiles).length} profiles, ${db.auctions.length} auctions`);
  } catch (e) { console.error('[db] load failed', e.message); }
}

let dirty = false;
export function markDirty() { dirty = true; }
export function flush() {
  if (!dirty) return;
  dirty = false;
  try {
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  } catch (e) { console.error('[db] save failed', e.message); }
}
setInterval(flush, 5000).unref();
process.on('SIGTERM', () => { flush(); process.exit(0); });
process.on('SIGINT', () => { flush(); process.exit(0); });
