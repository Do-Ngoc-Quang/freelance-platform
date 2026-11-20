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


describe('đợt 16: thị trường và hồ sơ công khai', () => {
  it('dải ngân sách, phản hồi đầu, hoàn thành, giai đoạn, giá giờ, xác minh, ngày đăng', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    const d = await deal(c, f, [1000000, 2000000], 'A', ['react']);
    await postJob(c, 'B', ['react']);
    const bands = (await http().get('/market/budget-bands')).body.items;
    expect(bands).toHaveLength(4); expect(bands.find((b: any) => b.band === 'under_5m').total).toBe(1);
    expect((await http().get('/market/first-response')).body.jobsWithProposals).toBe(1);
    expect((await http().get('/market/completion-rate')).body.total).toBe(1);
    const sz = (await http().get('/market/milestone-sizes')).body; expect(sz.total).toBe(2); expect(sz.max).toBe(2000000);
    expect((await http().get('/market/rate-bands')).body.items.find((b: any) => b.band === '100k_300k').total).toBe(1);
    expect((await http().get('/market/verified-share')).body.items.length).toBeGreaterThan(0);
    const days = (await http().get('/market/posting-days')).body.items; expect(days).toHaveLength(7);
    expect(days.reduce((a: number, x: any) => a + x.total, 0)).toBe(2);
    const sr = (await http().get('/skills/react/rates')).body; expect(sr.freelancers).toBe(1); expect(sr.median).toBe(100000);
    expect((await http().get('/skills/zzz/rates')).status).toBe(404);
    const fid = await meId(f); const cid = await meId(c);
    const rel = (await http().get(`/freelancers/${fid}/reliability`)).body; expect(rel.contracts).toBe(1); expect(rel.disputes).toBe(0);
    expect((await http().get(`/freelancers/${cid}/reliability`)).status).toBe(404);
    const pr = (await http().get(`/clients/${cid}/payment-record`)).body; expect(pr.milestones).toBe(2); expect(pr.funded).toBe(0);
    expect((await http().get(`/clients/${fid}/payment-record`)).status).toBe(404);
    expect(d.id).toBeTruthy();
  });
});

describe('đợt 16: số liệu cá nhân', () => {
  it('hai vai trò', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [1000000, 500000], 'A', ['react']);
    await pay(c, f, d.milestones[0].id);
    const d2 = await deal(c, f, [700000], 'Hai');
    await pay(c, f, d2.milestones[0].id);
    await http().post(`/contracts/${d2.id}/reviews`).set(auth(c)).send({ rating: 4, comment: 'ok' });
    await db.query(`UPDATE milestones SET due_date = current_date - 3 WHERE id=$1`, [d.milestones[1].id]);
    await http().post(`/contracts/${d.id}/messages`).set(auth(c)).send({ body: 'hello' });
    for (const t of [c, f]) {
      expect((await http().get('/me/contracts/monthly').set(auth(t))).body.items[0].total).toBe(2);
      expect((await http().get('/me/messages/busiest').set(auth(t))).body.items[0].messages).toBe(1);
      expect((await http().get('/me/milestones/overdue').set(auth(t))).body.items[0].days_late).toBe(3);
      expect((await http().get('/me/revisions/summary').set(auth(t))).body.milestones).toBe(3);
      expect((await http().get('/me/counterparts').set(auth(t))).body.items[0].contracts).toBe(2);
      expect((await http().get('/me/activity/hours').set(auth(t))).body.items).toHaveLength(24);
      expect(Array.isArray((await http().get('/me/notifications/weekly').set(auth(t))).body.items)).toBe(true);
      expect(Array.isArray((await http().get('/me/files/by-type').set(auth(t))).body.items)).toBe(true);
    }
    expect((await http().get('/me/reviews/awaiting-reply').set(auth(f))).body.items).toHaveLength(1);
    expect((await http().get('/me/reviews/awaiting-reply').set(auth(c))).body.items).toHaveLength(0);
    const adm = await admin();
    expect((await http().get('/me/counterparts').set(auth(adm))).status).toBe(403);
  });

  it('freelancer và khách hàng riêng', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    const d = await deal(c, f, [1000000], 'A', ['react']);
    await pay(c, f, d.milestones[0].id);
    await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 5 });
    const sk = (await http().get('/me/earnings/by-skill').set(auth(f))).body.items; expect(sk[0].skill).toBe('react'); expect(sk[0].gross).toBe(1000000);
    const bid = (await http().get('/me/proposals/bid-ratio').set(auth(f))).body; expect(bid.total).toBe(1);
    expect((await http().get('/me/proposals/speed').set(auth(f))).body.within24h).toBe(1);
    expect((await http().get('/me/reviews/by-client').set(auth(f))).body.items[0].avg).toBe(5);
    for (const p of ['/me/earnings/by-skill', '/me/proposals/bid-ratio', '/me/proposals/speed', '/me/reviews/by-client']) expect((await http().get(p).set(auth(c))).status).toBe(403);
    await postJob(c, 'Mở', ['react']);
    const cnt = (await http().get('/me/jobs/proposal-counts').set(auth(c))).body.items; expect(cnt).toHaveLength(1);
    expect((await http().get('/me/hires/by-skill').set(auth(c))).body.items[0].skill).toBe('react');
    expect((await http().get('/me/freelancers/repeat').set(auth(c))).body.items).toHaveLength(0);
    const acc = (await http().get('/me/budget/accuracy').set(auth(c))).body; expect(acc.items).toHaveLength(1); expect(acc.items[0].budget).toBe(2000000); expect(acc.avgDiffPercent).toBe(-50);
    for (const p of ['/me/jobs/proposal-counts', '/me/hires/by-skill', '/me/freelancers/repeat', '/me/budget/accuracy']) expect((await http().get(p).set(auth(f))).status).toBe(403);
  });
});

describe('đợt 16: quản trị', () => {
  it('bộ số liệu quản trị', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [1000000], 'A');
    await pay(c, f, d.milestones[0].id);
    await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 1, comment: 'tệ' });
    const adm = await admin();
    const get = (p: string) => http().get(p).set(auth(adm));
    expect((await get('/admin/countries/users')).body.items[0].country).toBe('VN');
    expect((await get('/admin/proposals/burst?min=1')).body.items).toHaveLength(1);
    expect((await get('/admin/reports/aging')).body.buckets).toHaveLength(4);
    expect((await get('/admin/contracts/by-fee')).body.items).toHaveLength(1);
    expect(Array.isArray((await get('/admin/promos/usage')).body.items)).toBe(true);
    const led = (await get('/admin/ledger/accounts')).body.items; expect(led.length).toBeGreaterThan(0);
    expect(Array.isArray((await get('/admin/files/top-uploaders')).body.items)).toBe(true);
    expect((await get('/admin/reviews/low')).body.items).toHaveLength(1);
    await http().post(`/admin/users/${await meId(f)}/lock`).set(auth(adm)).send({ reason: 'test' });
    expect((await get('/admin/audit/top-actors')).body.items.length).toBeGreaterThan(0);
    for (const p of ['/admin/countries/users', '/admin/reports/aging', '/admin/ledger/accounts']) expect((await http().get(p).set(auth(c))).status).toBe(403);
  });
});
