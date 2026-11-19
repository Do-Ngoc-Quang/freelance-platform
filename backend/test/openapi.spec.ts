import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db/db.module';
import { buildOpenApi } from '../src/openapi';

let app: INestApplication;
beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  await app.init();
});
afterAll(async () => { const db: Pool = app.get(PG); await app.close(); await db.end(); });

describe('OpenAPI', () => {
  it('liệt kê các endpoint chính và khai báo bearer auth', () => {
    const doc = buildOpenApi(app);
    const paths = Object.keys(doc.paths);
    expect(paths).toEqual(expect.arrayContaining(['/auth/register', '/auth/login', '/jobs']));
    expect(doc.components?.securitySchemes).toHaveProperty('bearer');
    expect(doc.info.version).toBe('0.1.0');
  });

  it('docs/openapi.json khớp code (chạy UPDATE_OPENAPI=1 npx jest test/openapi để cập nhật)', () => {
    const file = join(__dirname, '..', '..', 'docs', 'openapi.json');
    const text = JSON.stringify(buildOpenApi(app), null, 2) + '\n';
    if (process.env.UPDATE_OPENAPI === '1') writeFileSync(file, text);
    expect(readFileSync(file, 'utf8')).toBe(text);
  });
});
