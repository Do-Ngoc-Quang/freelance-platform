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
afterAll(async () => { await app.close(); });

describe('đợt 15: thị trường công khai', () => {
  it('số liệu tổng hợp, kỹ năng thịnh hành và liên quan, hồ sơ khách hàng', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react', 'node']);
    await deal(c, f, [1000000], 'A', ['react', 'node']);
    await postJob(c, 'B', ['react']);
    expect((await http().get('/market/job-summary')).body.byStatus.length).toBeGreaterThan(0);
    const load = (await http().get('/market/proposal-load')).body;
    expect(load.openJobs).toBe(1); expect(load.withoutProposals).toBe(1);
    expect((await http().get('/market/win-rate')).body.accepted).toBe(1);
    expect((await http().get('/market/contract-stats')).body.items[0].avgValue).toBe(1000000);
    expect((await http().get('/market/new-freelancers')).body.items).toHaveLength(1);
    expect((await http().get('/market/availability')).body.items[0].total).toBe(1);
    expect((await http().get('/market/rating-distribution')).body.items).toHaveLength(5);
    const tr = (await http().get('/skills/trending')).body.items;
    expect(tr[0]).toMatchObject({ name: 'react', new_jobs: 2 });
    expect((await http().get('/skills/react/related')).body.items[0]).toMatchObject({ name: 'node', together: 1 });
    expect((await http().get('/skills/zzz/related')).status).toBe(404);
    const cid = await meId(c);
    expect((await http().get(`/clients/${cid}/hiring-stats`)).body).toMatchObject({ jobsPosted: 2, hires: 1, hireRate: 50 });
    expect((await http().get(`/clients/${await meId(f)}/hiring-stats`)).status).toBe(404);
  });
});

describe('đợt 15: số liệu cá nhân', () => {
  it('hai vai trò: giá trị hợp đồng, giai đoạn, đánh giá, tin nhắn, thông báo, tranh chấp', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [500000, 700000]);
    await pay(c, f, d.milestones[0].id); await pay(c, f, d.milestones[1].id);
    expect((await http().get('/me/contracts/value').set(auth(c))).body.items[0].value).toBe(1200000);
    const ms = (await http().get('/me/milestones/by-status').set(auth(f))).body.items;
    expect(ms.reduce((a: number, r: { total: number }) => a + r.total, 0)).toBe(2);
    await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 4, comment: 'ok' });
    const bd = (await http().get('/me/reviews/breakdown').set(auth(f))).body;
    expect(bd).toMatchObject({ total: 1, avg: 4 }); expect(bd.items).toHaveLength(5);
    expect((await http().get('/me/reviews/trend').set(auth(f))).body.items[0].reviews).toBe(1);
    await http().post(`/contracts/${d.id}/messages`).set(auth(c)).send({ body: 'xin chào' });
    expect((await http().get('/me/messages/stats').set(auth(f))).body.received).toBe(1);
    expect((await http().get('/me/messages/unanswered?hours=1').set(auth(f))).body.items).toHaveLength(0);
    await db.query(`UPDATE messages SET created_at = now() - interval '3 hours'`);
    expect((await http().get('/me/messages/unanswered?hours=1').set(auth(f))).body.items).toHaveLength(1);
    expect((await http().get('/me/messages/unanswered?hours=1').set(auth(c))).body.items).toHaveLength(0);
    expect((await http().get('/me/notifications/unread-by-type').set(auth(f))).body).toHaveProperty('total');
    expect((await http().get('/me/disputes/open').set(auth(c))).body.items).toEqual([]);
    expect((await http().get('/me/contracts/ending-soon').set(auth(c))).body.items).toEqual([]);
    expect((await http().get('/me/activity/weekly').set(auth(c))).body.weeks).toBe(8);
    expect((await http().get('/me/contracts/value')).status).toBe(401);
  });

  it('freelancer: báo giá, khách quen, dự báo thu nhập, cơ hội', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    await deal(c, f, [1000000], 'A'); await deal(c, f, [2000000], 'B');
    await postJob(c, 'Mở', ['react']);
    expect((await http().get('/me/proposals/by-status').set(auth(f))).body.items[0]).toMatchObject({ status: 'accepted', total: 2 });
    expect((await http().get('/me/proposals/outcomes').set(auth(f))).body.items[0]).toMatchObject({ submitted: 2, accepted: 2 });
    expect((await http().get('/me/clients/repeat').set(auth(f))).body.items[0].contracts).toBe(2);
    const fc = (await http().get('/me/earnings/forecast').set(auth(f))).body;
    expect(fc.noDueDate).toBeGreaterThan(0);
    expect(fc.noDueDate).toBeLessThanOrEqual(3000000);
    expect((await http().get('/me/opportunities').set(auth(f))).body).toMatchObject({ matching: 1, newThisWeek: 1, pendingInvites: 0 });
    for (const p of ['/me/proposals/by-status', '/me/clients/repeat', '/me/earnings/forecast', '/me/opportunities']) expect((await http().get(p).set(auth(c))).status).toBe(403);
  });

  it('khách hàng: phễu, thời gian chốt, chi theo tháng, tiến độ chi phí', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [1000000, 1000000]);
    await pay(c, f, d.milestones[0].id);
    expect((await http().get('/me/hiring/funnel').set(auth(c))).body).toMatchObject({ jobs: 1, proposals: 1, hired: 1 });
    expect((await http().get('/me/hiring/time-to-hire').set(auth(c))).body.hires).toBe(1);
    expect((await http().get('/me/spending/monthly').set(auth(c))).body.items[0].funded).toBe(1000000);
    const co = (await http().get('/me/contracts/cost-overview').set(auth(c))).body.items[0];
    expect(co).toMatchObject({ total: 2000000, released: 1000000, percent: 50 });
    for (const p of ['/me/hiring/funnel', '/me/hiring/time-to-hire', '/me/spending/monthly', '/me/contracts/cost-overview']) expect((await http().get(p).set(auth(f))).status).toBe(403);
  });
});

describe('đợt 15: quản trị', () => {
  it('chỉ quản trị viên; số liệu vận hành', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [1000000]); await pay(c, f, d.milestones[0].id);
    const a = await admin();
    const paths = ['kyc/summary', 'disputes/aging', 'fees/monthly', 'contracts/health', 'retention', 'messages/volume', 'notifications/volume', 'jobs/funnel', 'locked-users', 'security/failed-logins', 'contracts/quiet'];
    for (const p of paths) {
      expect((await http().get(`/admin/${p}`).set(auth(c))).status).toBe(403);
      expect((await http().get(`/admin/${p}`).set(auth(a))).status).toBe(200);
    }
    expect((await http().get('/admin/fees/monthly').set(auth(a))).body.items[0].fees).toBeGreaterThan(0);
    expect((await http().get('/admin/jobs/funnel').set(auth(a))).body).toMatchObject({ posted: 1, withProposals: 1, withContract: 1 });
    expect((await http().get('/admin/contracts/health').set(auth(a))).body.total).toBe(1);
    expect((await http().get('/admin/retention').set(auth(a))).body.active7).toBeGreaterThan(0);
    expect((await http().get('/admin/disputes/aging').set(auth(a))).body).toMatchObject({ d0_2: 0, d14_plus: 0 });
    await db.query(`UPDATE users SET is_active=false WHERE email='f@x.vn'`);
    expect((await http().get('/admin/locked-users').set(auth(a))).body.items).toHaveLength(1);
  });
});
