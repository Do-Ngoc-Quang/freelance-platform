import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';

let app: INestApplication;
let db: Pool;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, outbox RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

describe('lỗi RFC 9457', () => {
  it('401, 404 và lỗi validate đều là application/problem+json', async () => {
    const a = await http().get('/me/consents');
    expect(a.status).toBe(401);
    expect(a.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(a.body).toMatchObject({ type: 'about:blank', status: 401, title: 'Chưa xác thực' });
    const b = await http().get('/jobs/00000000-0000-0000-0000-000000000000');
    expect(b.body).toMatchObject({ status: 404 });
    const c = await http().post('/auth/register').send({ email: 'x' });
    expect(c.status).toBe(400);
    expect(c.body.errors.length).toBeGreaterThan(0);
  });
});

describe('phân trang cursor', () => {
  it('duyệt hết không trùng, không sót; cursor rác bị từ chối', async () => {
    const u = (await db.query(`INSERT INTO users(email,role,full_name,country_code) VALUES('c@x.vn','client','C','VN') RETURNING id`)).rows[0].id;
    for (let i = 0; i < 7; i++)
      await db.query(`INSERT INTO jobs(client_id,title,description,status,created_at) VALUES($1,$2,'d','open', now() - ($3 || ' minutes')::interval)`, [u, `Job ${i}`, i % 3]); // trùng created_at
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 10; page++) {
      const r: any = await http().get('/jobs').query({ limit: 3, ...(cursor ? { cursor } : {}) });
      seen.push(...r.body.items.map((j: any) => j.id));
      cursor = r.body.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
    expect((await http().get('/jobs?cursor=rac')).status).toBe(400);
  });
});
