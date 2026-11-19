// Phân loại bậc rủi ro của một danh sách tệp thay đổi. Dùng: node classify.mjs <file...>  hoặc qua stdin.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ORDER = { green: 0, yellow: 1, red: 2 };

export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++; }
    else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}

export function classifyFile(file, policy) {
  for (const tier of ['red', 'yellow', 'green']) {
    if (policy[tier].some((g) => globToRegExp(g).test(file))) return tier;
  }
  return 'yellow'; // không khớp luật nào: không tự coi là an toàn nhất
}

export function classify(files, policy) {
  let worst = 'green';
  const detail = {};
  for (const f of files) {
    const t = classifyFile(f, policy);
    detail[f] = t;
    if (ORDER[t] > ORDER[worst]) worst = t;
  }
  return { tier: files.length ? worst : 'green', detail };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = dirname(fileURLToPath(import.meta.url));
  const policy = JSON.parse(readFileSync(join(dir, '../../ops/risk-policy.json'), 'utf8'));
  const files = process.argv.slice(2).length ? process.argv.slice(2) : readFileSync(0, 'utf8').split('\n').filter(Boolean);
  const r = classify(files, policy);
  console.log(JSON.stringify(r, null, 2));
  console.log(`TIER=${r.tier}`);
}
