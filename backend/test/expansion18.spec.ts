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

describe('đợt 18: radar công khai', () => {
  it('phân bố, trạng thái, tình trạng kỹ năng, lịch sử đánh giá', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    const d = await deal(c, f, [1000000, 2000000], 'A', ['react']);
    await postJob(c, 'B', ['react', 'node']);
    const sc = (await http().get('/market/job-skill-counts')).body.items; expect(sc).toHaveLength(4); expect(sc.find((b: any) => b.band === '1_2').total).toBe(2);
    const pc = (await http().get('/market/proposal-counts')).body.items; expect(pc).toHaveLength(4); expect(pc.find((b: any) => b.band === 'none').total).toBe(1);
    expect((await http().get('/market/new-rates-monthly')).body.items[0].avgRate).toBe(100000);
    const bs = (await http().get('/market/budget-spread')).body.items; expect(bs).toHaveLength(4); expect(bs.find((b: any) => b.band === 'wide').total).toBe(2);
    const wd = (await http().get('/market/signup-weekdays')).body.items; expect(wd).toHaveLength(7); expect(wd.reduce((a: number, r: any) => a + r.total, 0)).toBe(2);
    const cs = (await http().get('/market/contract-status')).body.items; expect(cs).toHaveLength(4); expect(cs.find((s: any) => s.status === 'active').total).toBe(1);
    expect((await http().get('/market/milestone-status')).body.items).toHaveLength(7);
    const av = (await http().get('/skills/react/availability')).body.items; expect(av).toHaveLength(3); expect(av.find((a: any) => a.availability === 'available').total).toBe(1);
    expect((await http().get('/skills/zzz/availability')).status).toBe(404);
    const fid = await meId(f);
    expect((await http().get(`/freelancers/${fid}/rating-history`)).body.items).toEqual([]);
    expect((await http().get(`/freelancers/${await meId(c)}/rating-history`)).status).toBe(404);
    expect(d.id).toBeTruthy();
  });
});

describe('đợt 18: radar cá nhân', () => {
  it('cả hai vai trò, freelancer, client', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    const d = await deal(c, f, [1000000, 2000000], 'A', ['react']);
    await http().post(`/contracts/${d.id}/messages`).set(auth(f)).send({ body: 'chào' });
    await http().post(`/contracts/${d.id}/messages`).set(auth(c)).send({ body: 'ok' });
    await postJob(c, 'B', ['react']);
    for (const t of [c, f]) {
      const cm = (await http().get('/me/contracts/status-mix').set(auth(t))).body.items; expect(cm).toHaveLength(4); expect(cm.find((s: any) => s.status === 'active').total).toBe(1);
      expect((await http().get('/me/messages/hourly').set(auth(t))).body.items).toHaveLength(24);
      expect((await http().get('/me/messages/weekday').set(auth(t))).body.items).toHaveLength(7);
      expect((await http().get('/me/contracts/by-year').set(auth(t))).body.items[0].total).toBe(1);
      for (const p of ['balance', 'recent']) expect((await http().get(`/me/${p === 'balance' ? 'messages' : 'files'}/${p}`).set(auth(t))).status).toBe(200);
      for (const p of ['notifications/by-day', 'files/monthly', 'reviews/comment-rate', 'disputes/open-age', 'invites/monthly']) expect((await http().get(`/me/${p}`).set(auth(t))).status).toBe(200);
    }
    const bal = (await http().get('/me/messages/balance').set(auth(f))).body; expect(bal.sent).toBe(1); expect(bal.received).toBe(1);
    // freelancer
    expect((await http().get('/me/proposals/by-weekday').set(auth(f))).body.items).toHaveLength(7);
    const wb = (await http().get('/me/proposals/win-by-band').set(auth(f))).body.items; expect(wb).toHaveLength(4); expect(wb.find((b: any) => b.band === 'under_5m').accepted).toBe(1);
    expect((await http().get('/me/templates/summary').set(auth(f))).body.total).toBe(0);
    const sm = (await http().get('/me/jobs/skill-match').set(auth(f))).body; expect(sm.matching).toBe(1); expect(sm.notBid).toBe(1);
    expect((await http().get('/me/clients/new-vs-returning').set(auth(f))).body.firstTime).toBe(1);
    // client
    expect((await http().get('/me/jobs/budget-bands').set(auth(c))).body.items).toHaveLength(4);
    expect((await http().get('/me/proposals/bid-vs-budget').set(auth(c))).body.proposals).toBe(1);
    expect((await http().get('/me/jobs/skills-used').set(auth(c))).body.items[0].name).toBe('react');
    const fee = (await http().get('/me/contracts/fee-summary').set(auth(c))).body; expect(fee.contracts).toBe(1);
    expect((await http().get('/me/freelancers/rating-mix').set(auth(c))).body.freelancers).toBe(1);
    // phân quyền
    expect((await http().get('/me/jobs/skill-match').set(auth(c))).status).toBe(403);
    expect((await http().get('/me/jobs/budget-bands').set(auth(f))).status).toBe(403);
    expect((await http().get('/me/contracts/status-mix')).status).toBe(401);
  });
});

describe('đợt 18: radar quản trị', () => {
  it('9 báo cáo quản trị, chặn người dùng thường', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    await deal(c, f, [1000000], 'A', ['react']);
    const a = await admin();
    const g = async (p: string) => (await http().get(`/admin/${p}`).set(auth(a))).body;
    expect((await g('accounts/status')).items.find((r: any) => r.role === 'freelancer').active).toBe(1);
    expect((await g('accounts/age-bands')).items).toHaveLength(4);
    expect((await g('proposals/status-mix')).items).toHaveLength(5);
    expect((await g('contracts/status-mix')).items).toHaveLength(4);
    expect((await g('jobs/budget-bands')).items).toHaveLength(4);
    expect((await g('messages/hourly')).items).toHaveLength(24);
    expect((await g('files/storage')).files).toBe(0);
    expect((await g('reviews/ratings')).items).toHaveLength(5);
    expect((await g('outbox/lag')).pending).toBeGreaterThanOrEqual(0);
    expect((await http().get('/admin/outbox/lag').set(auth(c))).status).toBe(403);
  });
});
