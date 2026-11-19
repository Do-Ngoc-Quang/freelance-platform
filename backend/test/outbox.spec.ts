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

describe('thông báo giao dịch qua outbox', () => {
  it('hợp đồng, nạp, nộp, duyệt gửi thư cho đúng bên, mỗi sự kiện một lần', async () => {
    const { OutboxWorker, MAILER } = await import('../src/notifications');
    const mailer: any = app.get(MAILER);
    const worker = app.get(OutboxWorker);
    const http = () => request(app.getHttpServer());
    const reg = async (role: string, email: string) => (await http().post('/auth/register').send({ email, password: 'password123', role, fullName: email, countryCode: 'VN', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).body.token as string;
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    const client = await reg('client', 'c@x.vn'), free = await reg('freelancer', 'f@x.vn');
    const job = (await http().post('/jobs').set(auth(client)).send({ title: 'J', description: 'd' })).body;
    const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: 1000 })).body;
    const ct = (await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones: [{ title: 'M', amount: 1000 }] })).body;
    const mid = ct.milestones[0].id;
    await http().post(`/milestones/${mid}/fund`).set(auth(client));
    await http().post(`/milestones/${mid}/submit`).set(auth(free));
    await http().post(`/milestones/${mid}/approve`).set(auth(client));
    mailer.sent.length = 0;
    await worker.runOnce(100);
    await worker.runOnce(100);
    const got = mailer.sent.map((m: any) => `${m.template}>${m.to}`).sort();
    expect(got).toEqual(['contract.created>f@x.vn', 'job.created>c@x.vn', 'milestone.funded>f@x.vn', 'milestone.released>f@x.vn', 'milestone.submitted>c@x.vn', 'proposal.submitted>c@x.vn']);
  });
});
