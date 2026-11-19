import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db/db.module';
import { OutboxService, enqueueEvent } from '../src/outbox/outbox.module';

let app: INestApplication;
let db: Pool;
let outbox: OutboxService;

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
  outbox = app.get(OutboxService);
});
beforeEach(async () => { await db.query('TRUNCATE outbox, users, skills RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

const ev = { type: 'x.happened', aggregateType: 'x', aggregateId: '1', payload: { a: 1 } };
const withTx = async (fn: (c: import('pg').PoolClient) => Promise<void>, commit: boolean) => {
  const c = await db.connect();
  try { await c.query('BEGIN'); await fn(c); await c.query(commit ? 'COMMIT' : 'ROLLBACK'); } finally { c.release(); }
};
const count = async () => Number((await db.query('SELECT count(*) FROM outbox')).rows[0].count);

describe('outbox', () => {
  it('rollback giao dịch thì không còn sự kiện', async () => {
    await withTx((c) => enqueueEvent(c, ev), false);
    expect(await count()).toBe(0);
  });

  it('commit thì có sự kiện, dispatch gọi handler và đánh dấu đã phát', async () => {
    await withTx((c) => enqueueEvent(c, ev), true);
    const seen: string[] = [];
    expect(await outbox.dispatch(10, async (e) => { seen.push(e.type); })).toBe(1);
    expect(seen).toEqual(['x.happened']);
    expect(await outbox.dispatch(10, async () => { throw new Error('không được gọi lại'); })).toBe(0);
  });

  it('handler lỗi thì sự kiện vẫn chưa phát và được thử lại', async () => {
    await withTx((c) => enqueueEvent(c, ev), true);
    await expect(outbox.dispatch(10, async () => { throw new Error('lỗi'); })).rejects.toThrow('lỗi');
    expect(await outbox.dispatch(10, async () => {})).toBe(1);
  });

  it('tạo job sinh sự kiện job.created trong cùng giao dịch', async () => {
    const reg = await request(app.getHttpServer()).post('/auth/register')
      .send({ email: 'c@x.vn', password: 'password123', role: 'client', fullName: 'C', countryCode: 'vn', acceptTerms: true, acceptPrivacy: true, confirmAge18: true });
    const res = await request(app.getHttpServer()).post('/jobs').set('Authorization', `Bearer ${reg.body.token}`)
      .send({ title: 'Xây API', description: 'mô tả' });
    expect(res.status).toBe(201);
    const { rows } = await db.query(`SELECT * FROM outbox WHERE event_type='job.created'`);
    expect(rows).toHaveLength(1);
    expect(rows[0].aggregate_id).toBe(res.body.id);
  });
});
