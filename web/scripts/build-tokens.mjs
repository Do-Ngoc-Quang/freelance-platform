// tokens.json -> src/styles/tokens.css (biến CSS + @theme của Tailwind, bộ sáng và bộ tối).
// Fail nếu hai bộ màu không cùng khoá hoặc tương phản không đạt ở bất kỳ bộ nào.
import { readFileSync, writeFileSync } from 'node:fs';
import { contrast } from './contrast.mjs';

const t = JSON.parse(readFileSync(new URL('../tokens/tokens.json', import.meta.url), 'utf8'));
const sets = { sáng: t.color, tối: t.colorDark };
const errors = [];
const keys = Object.keys(t.color).sort().join();
if (Object.keys(t.colorDark).sort().join() !== keys) errors.push('color và colorDark phải có cùng danh sách khoá');
for (const [name, set] of Object.entries(sets)) {
  for (const [fg, bg, min] of t.contrast) {
    const r = contrast(set[fg], set[bg]);
    if (r < min) errors.push(`[${name}] ${fg} trên ${bg}: ${r.toFixed(2)} < ${min}`);
  }
}
if (errors.length) { console.error('Token không đạt:\n' + errors.join('\n')); process.exit(1); }

const vars = (color, shadow) => [
  ...Object.entries(color).map(([k, v]) => `  --color-${k}: ${v};`),
  ...Object.entries(shadow).map(([k, v]) => `  --shadow-${k}: ${v};`),
];
const lines = ['/* TỰ SINH từ tokens/tokens.json. Không sửa tay. */', '@theme {'];
lines.push('  --color-*: initial;'); // chỉ cho dùng màu của token
lines.push(...vars(t.color, t.shadow));
for (const [k, v] of Object.entries(t.radius)) lines.push(`  --radius-${k}: ${v};`);
for (const [k, v] of Object.entries(t.motion)) lines.push(`  --duration-${k}: ${v};`);
lines.push('}', '');
// Bộ tối: theo hệ thống (trừ khi người dùng chọn Sáng) hoặc khi người dùng chọn Tối.
const dark = vars(t.colorDark, t.shadowDark).map((l) => '  ' + l);
lines.push('@media (prefers-color-scheme: dark) {', '  :root:not([data-theme="light"]) {', ...dark, '    color-scheme: dark;', '  }', '}');
lines.push(':root[data-theme="dark"] {', ...dark.map((l) => l.slice(2)), '  color-scheme: dark;', '}', '');
writeFileSync(new URL('../src/styles/tokens.css', import.meta.url), lines.join('\n'));
console.log(`tokens: ${Object.keys(t.color).length} màu × 2 bộ, ${t.contrast.length} cặp tương phản đạt ở cả sáng và tối`);
