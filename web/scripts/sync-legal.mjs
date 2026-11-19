// Sao chép văn bản pháp lý nháp từ docs/legal/ vào web (tệp sinh, không commit).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../../docs/legal/${f}`, import.meta.url), 'utf8');
mkdirSync(new URL('../src/generated/', import.meta.url), { recursive: true });
const out = { terms: read('TERMS.draft.md'), privacy: read('PRIVACY.draft.md') };
writeFileSync(new URL('../src/generated/legal.ts', import.meta.url),
  `// Tệp sinh bởi scripts/sync-legal.mjs, đừng sửa tay.\nexport const LEGAL_DOCS = ${JSON.stringify(out, null, 2)} as const;\n`);
