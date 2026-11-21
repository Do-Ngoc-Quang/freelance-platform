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
const meId = async (t: string) => (await http().get('/me').set(auth(t))).body.id as string;
const profile = (t: string, skills: string[] = []) => http().put('/freelancers/me').set(auth(t)).send({ headline: 'Dev', hourlyRate: 100000, skills });
const postJob = async (t: string, title = 'Việc', skills: string[] = []) => (await http().post('/jobs').set(auth(t)).send({ title, description: 'mô tả', skills, budgetMin: 1000000, budgetMax: 3000000 })).body as { id: string };
const admin = async () => {
  await reg('client', 'adm@x.vn');
  await db.query(`UPDATE users SET role='admin' WHERE email='adm@x.vn'`);
  return (await http().post('/auth/login').send({ email: 'adm@x.vn', password: 'password123' })).body.token as string;
};
async function deal(client: string, free: string, amounts: number[], title = 'Job', skills: string[] = []) {
  const job = await postJob(client, title, skills);
  const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: amounts.reduce((a, b) => a + b, 0) })).body;
  const res = await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones: amounts.map((amount, i) => ({ title: `M${i}`, amount })) });
  return res.body as { id: string; milestones: { id: string }[] };
}
const pay = async (c: string, f: string, m: string) => {
  await http().post(`/milestones/${m}/fund`).set(auth(c)); await http().post(`/milestones/${m}/submit`).set(auth(f)); await http().post(`/milestones/${m}/approve`).set(auth(c));
};

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox RESTART IDENTITY CASCADE'); });

beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); });

describe('đợt 20: bức tranh phân bổ', () => {
  it('công khai: giờ đủ 24, thứ đủ 7, dải đủ 4, kỹ năng 404', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    await deal(c, f, [1000000, 2000000], 'A', ['react']);
    const g = async (p: string) => (await http().get(p)).body;
    for (const p of ['job-hours', 'proposal-hours', 'message-hours']) expect((await g(`/market/mix/${p}`)).items).toHaveLength(24);
    for (const p of ['job-weekdays', 'contract-weekdays', 'review-weekdays']) expect((await g(`/market/mix/${p}`)).items).toHaveLength(7);
    for (const p of ['fee-bands', 'contract-size', 'milestones-per-contract', 'job-title-length', 'cover-length']) expect((await g(`/market/mix/${p}`)).items).toHaveLength(4);
    expect((await g('/market/mix/milestones-per-contract')).items[1].total).toBe(1);
    const sk = await g('/skills/react/mix');
    expect(sk.freelancers).toBe(1); expect(sk.availability).toHaveLength(3);
    expect((await http().get('/skills/khong-co/mix')).status).toBe(404);
  });
  it('cá nhân: đủ phần tử, đúng vai trò', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    const d = await deal(c, f, [1000000], 'A', ['react']);
    await pay(c, f, d.milestones[0].id);
    const g = async (t: string, p: string) => http().get(`/me/mix/${p}`).set(auth(t));
    for (const t of [c, f]) {
      expect((await g(t, 'hours')).body.items).toHaveLength(24);
      expect((await g(t, 'weekdays')).body.items).toHaveLength(7);
      expect((await g(t, 'messages-monthly')).body.items).toHaveLength(12);
      for (const p of ['contract-value', 'milestones-per-contract', 'file-sizes']) expect((await g(t, p)).body.items).toHaveLength(4);
      expect((await g(t, 'stars-given')).body.items).toHaveLength(5);
      expect((await g(t, 'counterparties')).body.partners).toBe(1);
      expect((await g(t, 'notification-types')).status).toBe(200);
    }
    for (const p of ['bid-vs-budget', 'cover-outcome']) expect((await g(f, p)).body.items).toHaveLength(4);
    expect((await g(f, 'proposal-status')).body.items).toHaveLength(5);
    expect((await g(f, 'proposal-hours')).body.items).toHaveLength(24);
    expect((await g(f, 'invites-monthly')).body.items).toHaveLength(12);
    expect((await g(f, 'proposal-status')).body.items[2].total).toBe(1);
    for (const p of ['budget-bands', 'proposals-per-job']) expect((await g(c, p)).body.items).toHaveLength(4);
    expect((await g(c, 'jobs-monthly')).body.items).toHaveLength(12);
    expect((await g(c, 'top-skills')).body.items[0].skill).toBe('react');
    expect((await g(c, 'bid-vs-budget')).status).toBe(403);
    expect((await g(f, 'budget-bands')).status).toBe(403);
    expect((await http().get('/me/mix/hours')).status).toBe(401);
  });
  it('quản trị: đủ phần tử và chỉ admin', async () => {
    const c = await reg('client', 'c@x.vn'); const a = await admin();
    const g = (t: string, p: string) => http().get(`/admin/mix/${p}`).set(auth(t));
    expect((await g(c, 'roles')).status).toBe(403);
    expect((await g(a, 'signup-hours')).body.items).toHaveLength(24);
    expect((await g(a, 'signup-weekdays')).body.items).toHaveLength(7);
    expect((await g(a, 'roles')).body.items).toHaveLength(3);
    expect((await g(a, 'fee-bands')).body.items).toHaveLength(4);
    expect((await g(a, 'file-sizes')).body.items).toHaveLength(4);
    expect((await g(a, 'outbox-lag')).body.items).toHaveLength(4);
    expect((await g(a, 'notification-read-monthly')).body.items).toHaveLength(12);
    for (const p of ['signup-countries', 'audit-actions']) expect((await g(a, p)).status).toBe(200);
  });
});
