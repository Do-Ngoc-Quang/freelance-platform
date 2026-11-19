// tokens.json -> src/styles/tokens.css (biến CSS + @theme của Tailwind). Fail nếu tương phản không đạt.
import { readFileSync, writeFileSync } from 'node:fs';
import { contrast } from './contrast.mjs';

const t = JSON.parse(readFileSync(new URL('../tokens/tokens.json', import.meta.url), 'utf8'));
const errors = [];
for (const [fg, bg, min] of t.contrast) {
  const r = contrast(t.color[fg], t.color[bg]);
  if (r < min) errors.push(`${fg} trên ${bg}: ${r.toFixed(2)} < ${min}`);
}
if (errors.length) { console.error('Tương phản không đạt:\n' + errors.join('\n')); process.exit(1); }

const lines = ['/* TỰ SINH từ tokens/tokens.json. Không sửa tay. */', '@theme {'];
lines.push('  --color-*: initial;'); // chỉ cho dùng màu của token
for (const [k, v] of Object.entries(t.color)) lines.push(`  --color-${k}: ${v};`);
for (const [k, v] of Object.entries(t.radius)) lines.push(`  --radius-${k}: ${v};`);
for (const [k, v] of Object.entries(t.shadow)) lines.push(`  --shadow-${k}: ${v};`);
for (const [k, v] of Object.entries(t.motion)) lines.push(`  --duration-${k}: ${v};`);
lines.push('}', '');
writeFileSync(new URL('../src/styles/tokens.css', import.meta.url), lines.join('\n'));
console.log(`tokens: ${Object.keys(t.color).length} màu, ${t.contrast.length} cặp tương phản đạt`);
