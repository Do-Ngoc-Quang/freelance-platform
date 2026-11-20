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

describe('đợt 19: nhịp xử lý công khai', () => {
  it('các dải thời lượng luôn đủ, chuỗi tháng đủ 12, kỹ năng 404', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    await deal(c, f, [1000000], 'A', ['react']);
    const g = async (p: string) => (await http().get(p)).body;
    for (const p of ['first-proposal', 'proposal-to-accept', 'active-contract-age', 'open-job-age', 'review-delay', 'dispute-resolution']) expect((await g(`/market/timing/${p}`)).items).toHaveLength(4);
    expect((await g('/market/timing/first-proposal')).items.find((b: any) => b.band === 'under_1h').total).toBe(1);
    expect((await g('/market/timing/active-contract-age')).items.find((b: any) => b.band === 'under_7d').total).toBe(1);
    const pm = (await g('/market/timing/proposals-monthly')).items; expect(pm).toHaveLength(12); expect(pm[11].total).toBe(1);
    expect((await g('/market/timing/rating-monthly')).items).toEqual([]);
    expect((await g('/market/timing/contracts-monthly')).items[0].total).toBe(1);
    const sp = await g('/skills/react/pace'); expect(sp.jobs).toBe(1); expect(sp.proposalsPerJob).toBe(1);
    expect((await http().get('/skills/zzz/pace')).status).toBe(404);
  });
});

describe('đợt 19: nhịp xử lý cá nhân', () => {
  it('cả hai vai trò, freelancer, client, phân quyền', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    const d = await deal(c, f, [1000000, 2000000], 'A', ['react']);
    await http().post(`/contracts/${d.id}/messages`).set(auth(f)).send({ body: 'chào' });
    await postJob(c, 'B', ['react']);
    for (const t of [c, f]) {
      const get = async (p: string) => (await http().get(`/me/pace/${p}`).set(auth(t)));
      expect((await get('active-days')).body.activeDays).toBe(t === f ? 1 : 0);
      for (const p of ['unread-age', 'contract-age', 'milestone-amounts', 'review-delay', 'dispute-resolution']) expect((await get(p)).body.items).toHaveLength(4);
      expect((await get('milestones-due')).body.items).toHaveLength(5);
      expect((await get('milestone-status')).body.items).toHaveLength(7);
      expect((await get('revisions')).body.items).toHaveLength(4);
      expect((await get('reviews-given-received')).body.given).toBe(0);
      expect((await get('file-types')).status).toBe(200);
      expect((await get('first-contract')).body.daysToFirst).toBe(0);
      expect((await get('milestone-amounts')).body.items.find((b: any) => b.band === 'under_5m').total).toBe(2);
    }
    const g = async (t: string, p: string) => (await http().get(`/me/pace/${p}`).set(auth(t)));
    expect((await g(f, 'pending-proposal-age')).body.items).toHaveLength(4);
    expect((await g(f, 'accept-delay')).body.items.find((b: any) => b.band === 'under_1h').total).toBe(1);
    expect((await g(f, 'rate-vs-market')).body.mine).toBe(100000);
    expect((await g(f, 'invite-follow-up')).body.invites).toBe(0);
    expect((await g(f, 'skill-demand')).body.items[0]).toEqual({ name: 'react', openJobs: 1 });
    expect((await g(c, 'open-job-age')).body.items).toHaveLength(4);
    expect((await g(c, 'first-proposal')).body.items).toHaveLength(4);
    expect((await g(c, 'hire-delay')).body.items.find((b: any) => b.band === 'under_1h').total).toBe(1);
    const js = (await g(c, 'job-status')).body.items; expect(js).toHaveLength(5); expect(js.find((s: any) => s.status === 'open').total).toBe(1);
    expect((await g(c, 'proposal-backlog')).body.waiting).toBe(0);
    expect((await g(c, 'rate-vs-market')).status).toBe(403);
    expect((await g(f, 'job-status')).status).toBe(403);
    expect((await http().get('/me/pace/active-days')).status).toBe(401);
  });
});

describe('đợt 19: nhịp xử lý quản trị', () => {
  it('10 báo cáo quản trị, chặn người dùng thường', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    await deal(c, f, [1000000], 'A', ['react']);
    const a = await admin();
    const g = async (p: string) => (await http().get(`/admin/timing/${p}`).set(auth(a))).body;
    expect((await g('job-status')).items).toHaveLength(5);
    expect((await g('kyc-status')).items).toHaveLength(4);
    for (const p of ['open-job-age', 'pending-proposal-age', 'open-dispute-age', 'report-resolution']) expect((await g(p)).items).toHaveLength(4);
    expect((await g('sessions')).live).toBeGreaterThanOrEqual(1);
    expect((await g('data-requests')).items).toHaveLength(4);
    expect((await g('report-status')).items).toHaveLength(3);
    expect((await g('signups-weekly')).items).toHaveLength(8);
    expect((await http().get('/admin/timing/sessions').set(auth(c))).status).toBe(403);
  });
});
