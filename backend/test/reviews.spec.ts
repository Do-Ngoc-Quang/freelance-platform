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
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const reg = async (role: string, email: string) =>
  (await http().post('/auth/register').send({ email, password: 'password123', role, fullName: email, countryCode: 'vn', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).body.token as string;

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

async function contract(complete: boolean) {
  const client = await reg('client', 'c@x.vn');
  const free = await reg('freelancer', 'f@x.vn');
  const job = (await http().post('/jobs').set(auth(client)).send({ title: 'Job', description: 'd' })).body;
  const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: 1000 })).body;
  const ct = (await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones: [{ title: 'M', amount: 1000 }] })).body;
  const mid = ct.milestones[0].id;
  if (complete) {
    await http().post(`/milestones/${mid}/fund`).set(auth(client));
    await http().post(`/milestones/${mid}/submit`).set(auth(free));
    await http().post(`/milestones/${mid}/approve`).set(auth(client));
  }
  const ids = (await db.query('SELECT id, role FROM users')).rows;
  return { client, free, cid: ct.id, clientId: ids.find((x: any) => x.role === 'client').id, freeId: ids.find((x: any) => x.role === 'freelancer').id };
}

describe('đánh giá hai chiều', () => {
  it('chưa hoàn tất thì không đánh giá được', async () => {
    const s = await contract(false);
    expect((await http().post(`/contracts/${s.cid}/reviews`).set(auth(s.client)).send({ rating: 5 })).status).toBe(409);
  });

  it('hai bên đều đánh giá được, mỗi bên một lần, người ngoài thì không', async () => {
    const s = await contract(true);
    const stranger = await reg('client', 'z@x.vn');
    expect((await http().post(`/contracts/${s.cid}/reviews`).set(auth(stranger)).send({ rating: 5 })).status).toBe(403);
    expect((await http().post(`/contracts/${s.cid}/reviews`).set(auth(s.client)).send({ rating: 0 })).status).toBe(400);
    const a = await http().post(`/contracts/${s.cid}/reviews`).set(auth(s.client)).send({ rating: 5, comment: 'Tốt' });
    expect(a.status).toBe(201);
    expect(a.body.target_id).toBe(s.freeId);
    expect((await http().post(`/contracts/${s.cid}/reviews`).set(auth(s.client)).send({ rating: 1 })).status).toBe(409);
    const b = await http().post(`/contracts/${s.cid}/reviews`).set(auth(s.free)).send({ rating: 4 });
    expect(b.body.target_id).toBe(s.clientId);
  });

  it('xem đánh giá và điểm trung bình công khai', async () => {
    const s = await contract(true);
    await http().post(`/contracts/${s.cid}/reviews`).set(auth(s.client)).send({ rating: 4 });
    // Chống đánh giá trả đũa: chưa hiện khi bên kia chưa đánh giá và chưa đủ 14 ngày.
    expect((await http().get(`/users/${s.freeId}/reviews`)).body).toMatchObject({ count: 0, average: null });
    await http().post(`/contracts/${s.cid}/reviews`).set(auth(s.free)).send({ rating: 2 });
    const r = await http().get(`/users/${s.freeId}/reviews`);
    expect(r.body).toMatchObject({ count: 1, average: 4 });
    expect((await http().get(`/users/${s.clientId}/reviews`)).body).toMatchObject({ count: 1, average: 2 });
  });

  it('đánh giá một chiều tự hiện sau 14 ngày; trả lời công khai đúng một lần', async () => {
    const s = await contract(true);
    const a = (await http().post(`/contracts/${s.cid}/reviews`).set(auth(s.client)).send({ rating: 5, comment: 'Tốt' })).body;
    // chưa lộ: người được đánh giá không trả lời được
    expect((await http().post(`/reviews/${a.id}/reply`).set(auth(s.free)).send({ reply: 'Cảm ơn bạn' })).status).toBe(409);
    await db.query(`UPDATE reviews SET created_at = now() - interval '15 days' WHERE id=$1`, [a.id]);
    expect((await http().get(`/users/${s.freeId}/reviews`)).body.count).toBe(1);
    expect((await http().post(`/reviews/${a.id}/reply`).set(auth(s.client)).send({ reply: 'Tự trả lời' })).status).toBe(403);
    expect((await http().post(`/reviews/${a.id}/reply`).set(auth(s.free)).send({ reply: 'Cảm ơn bạn' })).status).toBe(201);
    expect((await http().post(`/reviews/${a.id}/reply`).set(auth(s.free)).send({ reply: 'Lần hai' })).status).toBe(409);
    expect((await http().get(`/users/${s.freeId}/reviews`)).body.reviews[0].reply).toBe('Cảm ơn bạn');
    expect((await db.query(`SELECT 1 FROM outbox WHERE event_type='review.replied'`)).rowCount).toBe(1);
  });
});
