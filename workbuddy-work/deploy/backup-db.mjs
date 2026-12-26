// SQLite 安全备份辅助（node:sqlite 在线 backup，无需停服）
// 用法：node backup-db.mjs <源库路径> <目标路径>
import { DatabaseSync, backup } from 'node:sqlite';
import { statSync } from 'node:fs';

const [src, dest] = process.argv.slice(2);
if (!src || !dest) {
  console.error('用法：node backup-db.mjs <源库路径> <目标路径>');
  process.exit(2);
}

const db = new DatabaseSync(src);
await backup(db, dest);   // 返回 Promise，必须 await
db.close();

const size = statSync(dest).size;
console.log(`备份完成：${dest}（${size} 字节）`);
