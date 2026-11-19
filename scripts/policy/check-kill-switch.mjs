// Thoát mã 1 nếu kill switch đang bật. Workflow merge/deploy gọi trước khi làm gì.
import { readFileSync } from 'node:fs';
const k = JSON.parse(readFileSync(new URL('../../ops/kill-switch.json', import.meta.url), 'utf8'));
if (k.halt) { console.error(`KILL SWITCH BẬT: ${k.reason || '(không có lý do)'}`); process.exit(1); }
console.log('kill switch tắt');
