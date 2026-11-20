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



describe('đợt 17: thị trường theo thời gian', () => {
  it('tuổi việc, dải giá chào, theo tháng, cung cầu, kỹ năng, hồ sơ công khai', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    await deal(c, f, [1000000, 2000000], 'A', ['react']);
    await postJob(c, 'B', ['react']);
    const ages = (await http().get('/market/job-ages')).body.items; expect(ages).toHaveLength(5); expect(ages[0].total).toBe(1);
    expect((await http().get('/market/bid-bands')).body.items.find((b: any) => b.band === 'under_5m').total).toBe(1);
    expect((await http().get('/market/jobs-monthly')).body.items[0].total).toBe(2);
    expect((await http().get('/market/contracts-monthly')).body.items[0].total).toBe(1);
    const su = (await http().get('/market/signups-monthly')).body.items[0]; expect(su.clients).toBe(1); expect(su.freelancers).toBe(1);
    const sd = (await http().get('/market/supply-demand')).body.items.find((s: any) => s.name === 'react'); expect(sd.freelancers).toBe(1); expect(sd.open_jobs).toBe(1);
    expect((await http().get('/market/freelancers-by-country')).body.items[0].country).toBe('VN');
    const dm = (await http().get('/skills/react/demand')).body; expect(dm.last30Days).toBe(2); expect(dm.openJobs).toBe(1);
    expect((await http().get('/skills/zzz/demand')).status).toBe(404);
    const fid = await meId(f); const cid = await meId(c);
    expect((await http().get(`/freelancers/${fid}/activity`)).body.items[0].started).toBe(1);
    expect((await http().get(`/freelancers/${cid}/activity`)).status).toBe(404);
    expect((await http().get(`/clients/${cid}/jobs-summary`)).body.total).toBe(2);
    expect((await http().get(`/clients/${fid}/jobs-summary`)).status).toBe(404);
  });
});

describe('đợt 17: hành trình cá nhân', () => {
  it('hai vai trò', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [1000000], 'A');
    await pay(c, f, d.milestones[0].id);
    await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 2, comment: 'tạm' });
    const d2 = await deal(c, f, [500000], 'B');
    await db.query(`UPDATE milestones SET due_date = current_date + 5 WHERE id=$1`, [d2.milestones[0].id]);
    await http().post(`/contracts/${d2.id}/messages`).set(auth(c)).send({ body: 'hi' });
    for (const t of [c, f]) {
      expect((await http().get('/me/contracts/ages').set(auth(t))).body.items).toHaveLength(5);
      expect((await http().get('/me/milestones/upcoming').set(auth(t))).body.items).toHaveLength(1);
      expect((await http().get('/me/milestones/amounts-by-month').set(auth(t))).body.items[0].amount).toBe(500000);
      expect((await http().get('/me/contracts/longest').set(auth(t))).body.items.length).toBeGreaterThan(0);
      expect(Array.isArray((await http().get('/me/disputes/history').set(auth(t))).body.items)).toBe(true);
      expect(Array.isArray((await http().get('/me/saved/recent').set(auth(t))).body.items)).toBe(true);
      expect(Array.isArray((await http().get('/me/notifications/oldest-unread').set(auth(t))).body.items)).toBe(true);
      expect(Array.isArray((await http().get('/me/audit/recent').set(auth(t))).body.items)).toBe(true);
    }
    expect((await http().get('/me/messages/daily').set(auth(c))).body.items[0].sent).toBe(1);
    const g = (await http().get('/me/reviews/given-summary').set(auth(c))).body; expect(g.total).toBe(1); expect(g.low).toBe(1);
    expect((await http().get('/me/reviews/recent').set(auth(f))).body.items).toHaveLength(1);
    expect((await http().get('/me/contracts/ages').set(auth(await admin()))).status).toBe(403);
  });

  it('freelancer và khách hàng riêng', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn'); const f2 = await reg('freelancer', 'g@x.vn');
    await profile(f, ['react']); await profile(f2, ['react']);
    await http().put('/freelancers/me').set(auth(f2)).send({ headline: 'Dev', hourlyRate: 50000, skills: ['react'] });
    const d = await deal(c, f, [1000000], 'A', ['react']);
    await pay(c, f, d.milestones[0].id);
    const job = await postJob(c, 'Mở', ['react']);
    await http().post(`/jobs/${job.id}/proposals`).set(auth(f2)).send({ coverLetter: 'hi', bidAmount: 1000000 });
    await db.query(`UPDATE proposals SET created_at = now() - interval '10 days'`);
    expect((await http().get('/me/proposals/stale').set(auth(f2))).body.items).toHaveLength(1);
    expect((await http().get('/me/proposals/bids-monthly').set(auth(f))).body.items[0].total).toBe(1);
    expect((await http().get('/me/jobs/open-by-skill').set(auth(f))).body.items[0].open_jobs).toBe(1);
    expect(Array.isArray((await http().get('/me/earnings/by-quarter').set(auth(f))).body.items)).toBe(true);
    const rp = (await http().get('/me/rate/position').set(auth(f))).body; expect(rp.peers).toBe(1); expect(rp.percentile).toBe(100);
    for (const p of ['/me/proposals/stale', '/me/proposals/bids-monthly', '/me/jobs/open-by-skill', '/me/earnings/by-quarter', '/me/rate/position']) expect((await http().get(p).set(auth(c))).status).toBe(403);
    expect((await http().get('/me/jobs/ages').set(auth(c))).body.items[0].total + 0).toBeGreaterThanOrEqual(0);
    expect((await http().get('/me/proposals/unreviewed').set(auth(c))).body.items[0].waiting).toBe(1);
    expect((await http().get('/me/spending/by-quarter').set(auth(c))).body.items[0].funded).toBe(1000000);
    expect((await http().get('/me/contracts/milestone-profile').set(auth(c))).body.milestones).toBe(1);
    const cv = (await http().get('/me/jobs/conversion').set(auth(c))).body; expect(cv.jobs).toBe(2); expect(cv.withContract).toBe(1);
    for (const p of ['/me/jobs/ages', '/me/proposals/unreviewed', '/me/spending/by-quarter', '/me/contracts/milestone-profile', '/me/jobs/conversion']) expect((await http().get(p).set(auth(f))).status).toBe(403);
  });
});

describe('đợt 17: quản trị', () => {
  it('bộ số liệu quản trị', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [1000000], 'A');
    await http().post(`/contracts/${d.id}/messages`).set(auth(c)).send({ body: 'hi' });
    const adm = await admin();
    const get = (p: string) => http().get(p).set(auth(adm));
    expect((await get('/admin/signups/by-role')).body.items.length).toBeGreaterThan(0);
    expect((await get('/admin/jobs/by-age')).body.items).toHaveLength(5);
    expect(Array.isArray((await get('/admin/disputes/outcomes')).body.items)).toBe(true);
    expect((await get('/admin/contracts/value-bands')).body.items.find((b: any) => b.band === 'under_5m').total).toBe(1);
    await db.query(`UPDATE users SET created_at = now() - interval '100 days'`);
    await db.query(`UPDATE proposals SET created_at = now() - interval '90 days'`);
    expect((await get('/admin/dormant-freelancers')).body.items).toHaveLength(1);
    expect(Array.isArray((await get('/admin/notifications/unread-backlog')).body.items)).toBe(true);
    expect((await get('/admin/messages/busiest')).body.items[0].messages).toBe(1);
    expect((await get('/admin/kyc/by-country')).body.items[0].country).toBe('VN');
    for (const p of ['/admin/jobs/by-age', '/admin/dormant-freelancers', '/admin/kyc/by-country']) expect((await http().get(p).set(auth(c))).status).toBe(403);
  });
});
