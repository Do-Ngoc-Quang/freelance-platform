// Sinh danh sách endpoint có kiểu từ docs/openapi.json (nguồn sự thật là backend; test backend fail nếu tệp này lệch code).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const spec = JSON.parse(readFileSync(new URL('../../docs/openapi.json', import.meta.url), 'utf8'));
const eps = Object.entries(spec.paths).flatMap(([p, ops]) => Object.keys(ops).map((m) => `${m.toUpperCase()} ${p}`)).sort();
mkdirSync(new URL('../src/generated/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/generated/endpoints.ts', import.meta.url),
  `// Tệp sinh bởi scripts/sync-api.mjs, đừng sửa tay.\nexport const ENDPOINTS = ${JSON.stringify(eps, null, 2)} as const;\nexport type Endpoint = (typeof ENDPOINTS)[number];\n`);
