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

describe('đợt 21: tỷ lệ chuyển đổi', () => {
  const shape = (b: any) => { expect(typeof b.rate).toBe('number'); expect(b).toHaveProperty('numerator'); expect(b).toHaveProperty('denominator'); };
  it('công khai: đúng hình dạng và giá trị', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    const d = await deal(c, f, [1000000, 2000000], 'A', ['react']);
    await pay(c, f, d.milestones[0].id);
    const g = async (p: string) => (await http().get(`/market/ratio/${p}`)).body;
    for (const p of ['job-to-proposal', 'job-to-contract', 'proposal-accept', 'proposal-reject', 'proposal-withdraw', 'contract-completion', 'contract-cancel', 'contract-dispute', 'milestone-release', 'milestone-funded', 'review-rate', 'five-star', 'revision-rate', 'repeat-client', 'invite-response']) shape(await g(p));
    expect((await g('job-to-proposal')).rate).toBe(100);
    expect((await g('proposal-accept')).rate).toBe(100);
    expect((await g('milestone-release')).numerator).toBe(1);
    expect((await g('milestone-funded')).denominator).toBe(2);
    const sk = (await http().get('/skills/react/ratio')).body;
    expect(sk.jobToContract.rate).toBe(100); shape(sk.proposalAccept);
    expect((await http().get('/skills/khong-co/ratio')).status).toBe(404);
  });
  it('cá nhân: đúng vai trò', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['react']);
    await deal(c, f, [1000000], 'A', ['react']);
    const g = (t: string, p: string) => http().get(`/me/ratio/${p}`).set(auth(t));
    for (const t of [c, f]) for (const p of ['read-rate', 'review-rate', 'reply-rate', 'completion', 'cancel', 'dispute-rate', 'revision-rate', 'repeat-partners']) { const r = await g(t, p); expect(r.status).toBe(200); shape(r.body); }
    for (const p of ['proposal-accept', 'proposal-shortlist', 'proposal-withdraw', 'invite-conversion', 'within-budget']) { const r = await g(f, p); expect(r.status).toBe(200); shape(r.body); }
    for (const p of ['job-response', 'job-fill', 'job-cancel', 'accept-received', 'milestone-release']) { const r = await g(c, p); expect(r.status).toBe(200); shape(r.body); }
    expect((await g(f, 'proposal-accept')).body.rate).toBe(100);
    expect((await g(c, 'job-fill')).body.rate).toBe(100);
    expect((await g(c, 'proposal-accept')).status).toBe(403);
    expect((await g(f, 'job-fill')).status).toBe(403);
    expect((await http().get('/me/ratio/read-rate')).status).toBe(401);
  });
  it('quản trị: chỉ admin', async () => {
    const c = await reg('client', 'c@x.vn'); const a = await admin();
    const g = (t: string, p: string) => http().get(`/admin/ratio/${p}`).set(auth(t));
    expect((await g(c, 'active')).status).toBe(403);
    for (const p of ['kyc-verified', 'kyc-rejected', 'active', 'anonymized', 'clients-posted', 'freelancers-proposed', 'dispute-rate', 'dispute-resolved', 'report-resolved', 'notification-read', 'outbox-published']) { const r = await g(a, p); expect(r.status).toBe(200); shape(r.body); }
    expect((await g(a, 'active')).body.rate).toBe(100);
  });
});
