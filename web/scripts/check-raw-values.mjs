// Chặn giá trị thô trong mã giao diện: màu hex/rgb/hsl, kích thước px tuỳ ý trong class Tailwind, style inline về màu.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../src', import.meta.url).pathname;
const ALLOW = new Set(['styles/tokens.css']);
const rules = [
  [/#[0-9a-fA-F]{3,8}\b/, 'màu hex thô'],
  [/\b(?:rgb|rgba|hsl|hsla|oklch)\(/, 'hàm màu thô'],
  [/\[\s*-?\d+(?:\.\d+)?(?:px|rem|em)\s*\]/, 'kích thước tuỳ ý trong class (dùng thang token)'],
  [/\[#[0-9a-fA-F]+\]/, 'màu tuỳ ý trong class'],
  [/style=\{\{[^}]*(?:color|background|border)/, 'style inline về màu'],
  [/\b(?:bg-linear|bg-radial|bg-conic|bg-gradient)-|\b(?:linear|radial|conic)-gradient\(/, 'gradient (giao diện chỉ dùng màu phẳng)'],
];

export function scan(text) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const [re, msg] of rules) if (re.test(line)) out.push({ line: i + 1, msg });
  });
  return out;
}

function* walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(tsx?|css|mdx?)$/.test(f)) yield p;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const p of walk(root)) {
    const rel = relative(root, p);
    if (ALLOW.has(rel) || /\.test\.tsx?$/.test(rel)) continue;
    for (const v of scan(readFileSync(p, 'utf8'))) { console.error(`${rel}:${v.line}: ${v.msg}`); bad++; }
  }
  if (bad) process.exit(1);
  console.log('không có giá trị thô');
}
