import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';
import { csvCell } from '../src/contracts/finance';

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

async function deal(client: string, free: string, amounts: number[], title = 'Job') {
  const job = (await http().post('/jobs').set(auth(client)).send({ title, description: 'd' })).body;
  const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: amounts.reduce((a, b) => a + b, 0) })).body;
  const res = await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones: amounts.map((amount, i) => ({ title: `M${i}`, amount })) });
  return res.body as { id: string; milestones: { id: string }[] };
}

describe('thu chi cá nhân', () => {
  it('khách hàng và freelancer thấy số liệu khớp sổ cái; CSV có BOM và chống công thức', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const ct = await deal(c, f, [100_000, 50_000], '=HYPERLINK("x")');
    const [m1, m2] = ct.milestones.map((m) => m.id);
    await http().post(`/milestones/${m1}/fund`).set(auth(c));
    await http().post(`/milestones/${m1}/submit`).set(auth(f));
    await http().post(`/milestones/${m1}/approve`).set(auth(c));
    await http().post(`/milestones/${m2}/fund`).set(auth(c));

    const cs = (await http().get('/me/finance').set(auth(c))).body;
    expect(cs).toMatchObject({ role: 'client', funded: 150_000, refunded: 0, netSpent: 150_000, pendingInEscrow: 50_000 });
    expect(cs.byMonth).toHaveLength(1);
    const fs = (await http().get('/me/finance').set(auth(f))).body;
    const fee = Math.floor(100_000 * 1000 / 10_000);
    expect(fs).toMatchObject({ role: 'freelancer', earned: 100_000 - fee, feesPaid: fee });
    expect(fs.earned + fs.feesPaid).toBe(100_000); // thu + phí = gross đã giải ngân

    const csv = await http().get('/me/finance/export').set(auth(c));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.startsWith('﻿')).toBe(true);
    expect(csv.text).toContain("'=HYPERLINK");
    expect(csv.text.trim().split('\r\n')).toHaveLength(1 + 2);
  });

  it('hoàn tiền khi hủy hợp đồng làm giảm chi của khách hàng; lọc theo khoảng ngày; không dành cho admin; ngày sai → 400', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const ct = await deal(c, f, [80_000]);
    await http().post(`/milestones/${ct.milestones[0].id}/fund`).set(auth(c));
    expect((await http().post(`/contracts/${ct.id}/cancel`).set(auth(c)).send({ reason: 'đổi kế hoạch' })).status).toBeLessThan(300);
    expect((await http().get('/me/finance').set(auth(c))).body).toMatchObject({ funded: 80_000, refunded: 80_000, netSpent: 0 });
    expect((await http().get('/me/finance?from=2000-01-01&to=2000-12-31').set(auth(c))).body).toMatchObject({ funded: 0, netSpent: 0 });
    expect((await http().get('/me/finance?from=hôm-qua').set(auth(c))).status).toBe(400);
    expect((await http().get('/me/finance')).status).toBe(401);
    await db.query(`UPDATE users SET role='admin' WHERE email='c@x.vn'`);
    const a = (await http().post('/auth/login').send({ email: 'c@x.vn', password: 'password123' })).body.token;
    expect((await http().get('/me/finance').set(auth(a))).status).toBe(403);
  });

  it('csvCell thoát dấu phẩy, nháy kép và công thức', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell('@SUM(1)')).toBe("'@SUM(1)");
    expect(csvCell(null)).toBe('');
  });
});

describe('đăng lại việc', () => {
  it('chỉ chủ việc đăng lại; bản sao mở, giữ kỹ năng và ngân sách', async () => {
    const c = await reg('client', 'c@x.vn'), o = await reg('client', 'o@x.vn');
    const job = (await http().post('/jobs').set(auth(c)).send({ title: 'T', description: 'D', budgetMin: 10, budgetMax: 20, skills: ['Go', 'SQL'] })).body;
    await http().post(`/jobs/${job.id}/cancel`).set(auth(c));
    const dup = await http().post(`/jobs/${job.id}/duplicate`).set(auth(c));
    expect(dup.status).toBe(201);
    expect(dup.body).toMatchObject({ title: 'T', status: 'open', budget_min: '10', budget_max: '20' });
    expect(dup.body.id).not.toBe(job.id);
    expect([...dup.body.skills].sort()).toEqual(['Go', 'SQL']);
    expect((await http().post(`/jobs/${job.id}/duplicate`).set(auth(o))).status).toBe(403);
    expect((await http().post(`/jobs/00000000-0000-4000-8000-000000000000/duplicate`).set(auth(c))).status).toBe(404);
  });
});

describe('lọc freelancer theo tình trạng sẵn sàng', () => {
  it('lọc đúng và từ chối giá trị lạ', async () => {
    const a = await reg('freelancer', 'a@x.vn'), b = await reg('freelancer', 'b@x.vn');
    await http().put('/freelancers/me').set(auth(a)).send({ headline: 'A', availability: 'available' });
    await http().put('/freelancers/me').set(auth(b)).send({ headline: 'B', availability: 'busy' });
    const ids = async (q: string) => (await http().get(`/freelancers?${q}`)).body.items.map((i: any) => i.headline);
    expect(await ids('availability=busy')).toEqual(['B']);
    expect(await ids('availability=available')).toEqual(['A']);
    expect((await ids('')).sort()).toEqual(['A', 'B']);
    expect((await http().get('/freelancers?availability=xyz')).status).toBe(400);
  });
});

describe('thống kê quản trị', () => {
  it('chỉ admin xem; số tiền khớp sổ cái', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const ct = await deal(c, f, [100_000]);
    const m = ct.milestones[0].id;
    await http().post(`/milestones/${m}/fund`).set(auth(c));
    await http().post(`/milestones/${m}/submit`).set(auth(f));
    await http().post(`/milestones/${m}/approve`).set(auth(c));
    expect((await http().get('/admin/stats').set(auth(c))).status).toBe(403);
    await reg('client', 'adm@x.vn');
    await db.query(`UPDATE users SET role='admin' WHERE email='adm@x.vn'`);
    const a = (await http().post('/auth/login').send({ email: 'adm@x.vn', password: 'password123' })).body.token;
    const s = (await http().get('/admin/stats').set(auth(a))).body;
    expect(s.money).toMatchObject({ funded: 100_000, paidOut: 90_000, platformFee: 10_000, refunded: 0, inEscrow: 0 });
    expect(s.contracts).toMatchObject({ completed: 1 });
    expect(s.users.freelancer).toBe(1);
    expect(s.queue).toEqual({ openDisputes: 0, openReports: 0, kycPending: 0 });
  });
});

describe('uy tín công khai, số báo giá, nhật ký kiểm toán', () => {
  it('freelancer có thành tích; việc có số báo giá và hồ sơ khách hàng', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const fid = (await db.query(`SELECT id FROM users WHERE email='f@x.vn'`)).rows[0].id as string;
    const ct1 = await deal(c, f, [10_000]);
    const job = (await db.query('SELECT j.id FROM jobs j JOIN contracts c ON c.job_id=j.id WHERE c.id=$1', [ct1.id])).rows[0].id;
    await deal(c, f, [20_000]);
    const m = ct1.milestones[0].id;
    await http().post(`/milestones/${m}/fund`).set(auth(c));
    await http().post(`/milestones/${m}/submit`).set(auth(f));
    await http().post(`/milestones/${m}/approve`).set(auth(c));
    const p = (await http().get(`/freelancers/${fid}`)).body;
    expect(p.stats).toEqual({ completedContracts: 1, activeContracts: 1, repeatClients: 1 });
    const j = (await http().get(`/jobs/${job}`)).body;
    expect(j.proposal_count).toBe(1);
    expect(j.client_stats).toEqual({ jobsPosted: 2, hires: 2, completed: 1 });
    expect((await http().get('/jobs')).body.items.every((i: any) => typeof i.proposal_count === 'number')).toBe(true);
  });

  it('nhật ký kiểm toán: chỉ admin; lọc và phân trang cursor', async () => {
    const c = await reg('client', 'c@x.vn');
    await reg('client', 'adm@x.vn');
    await db.query(`UPDATE users SET role='admin' WHERE email='adm@x.vn'`);
    const a = (await http().post('/auth/login').send({ email: 'adm@x.vn', password: 'password123' })).body.token;
    for (const code of ['AAA', 'BBB', 'CCC']) await http().post('/admin/fee-promos').set(auth(a)).send({ code, discountBps: 100 });
    expect((await http().get('/admin/audit').set(auth(c))).status).toBe(403);
    const p1 = (await http().get('/admin/audit?limit=2').set(auth(a))).body;
    expect(p1.items).toHaveLength(2);
    expect(p1.items[0]).toMatchObject({ action: 'promo.created', entity_id: 'CCC', actor_name: 'adm@x.vn' });
    const p2 = (await http().get(`/admin/audit?limit=2&cursor=${p1.nextCursor}`).set(auth(a))).body;
    expect(p2.items.map((i: any) => i.entity_id)).toEqual(['AAA']);
    expect(p2.nextCursor).toBeNull();
    expect((await http().get('/admin/audit?action=nope').set(auth(a))).body.items).toEqual([]);
    expect((await http().get('/admin/audit?cursor=abc').set(auth(a))).status).toBe(400);
  });
});
