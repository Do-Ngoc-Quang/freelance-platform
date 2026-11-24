import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classify, classifyFile } from './classify.mjs';

const policy = JSON.parse(readFileSync(new URL('../../ops/risk-policy.json', import.meta.url), 'utf8'));

test('tài liệu là green', () => assert.equal(classify(['docs/design/00.md', 'README.md'], policy).tier, 'green'));
test('code ứng dụng là yellow', () => assert.equal(classifyFile('web/src/app/page.tsx', policy), 'yellow'));
test('module tiền là red', () => assert.equal(classifyFile('backend/src/payments/ledger.service.ts', policy), 'red'));
test('auth, schema, workflow, chính sách là red', () => {
  for (const f of ['backend/src/auth/auth.ts', 'db/schema.sql', '.github/workflows/example.yml', 'ops/risk-policy.json', 'backend/.env.example'])
    assert.equal(classifyFile(f, policy), 'red', f);
});
test('bậc cao nhất trong PR thắng', () =>
  assert.equal(classify(['docs/a.md', 'web/src/a.ts', 'db/schema.sql'], policy).tier, 'red'));
test('tệp lạ không được coi là green', () => assert.equal(classifyFile('something/new.bin', policy), 'yellow'));
test('PR rỗng là green', () => assert.equal(classify([], policy).tier, 'green'));
