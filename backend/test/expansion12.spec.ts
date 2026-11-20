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
const profile = (t: string, skills: string[] = [], extra: object = {}) =>
  http().put('/freelancers/me').set(auth(t)).send({ headline: 'Dev', hourlyRate: 100000, skills, ...extra });
const postJob = async (t: string, title = 'Việc', skills: string[] = [], extra: object = {}) =>
  (await http().post('/jobs').set(auth(t)).send({ title, description: 'mô tả', skills, ...extra })).body as { id: string };
const admin = async () => {
  await reg('client', 'adm@x.vn');
  await db.query(`UPDATE users SET role='admin' WHERE email='adm@x.vn'`);
  return (await http().post('/auth/login').send({ email: 'adm@x.vn', password: 'password123' })).body.token as string;
};
async function deal(client: string, free: string, amounts: number[], title = 'Job') {
  const job = await postJob(client, title);
  const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: amounts.reduce((a, b) => a + b, 0) })).body;
  const res = await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones: amounts.map((amount, i) => ({ title: `M${i}`, amount })) });
  return res.body as { id: string; milestones: { id: string }[] };
}

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox RESTART IDENTITY CASCADE'); });
const pay = async (c: string, f: string, m: string) => {
  await http().post(`/milestones/${m}/fund`).set(auth(c)); await http().post(`/milestones/${m}/submit`).set(auth(f)); await http().post(`/milestones/${m}/approve`).set(auth(c));
};

describe('số liệu cá nhân', () => {
  it('hạn giai đoạn: sắp đến hạn và quá hạn, chỉ hợp đồng của mình', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), o = await reg('client', 'o@x.vn');
    const d = await deal(c, f, [100_000, 50_000]);
    await db.query(`UPDATE milestones SET due_date=current_date - 1 WHERE id=$1`, [d.milestones[0].id]);
    await db.query(`UPDATE milestones SET due_date=current_date + 100 WHERE id=$1`, [d.milestones[1].id]);
    const r = (await http().get('/me/deadlines').set(auth(f))).body;
    expect(r).toMatchObject({ days: 14, overdue: 1 });
    expect(r.items).toHaveLength(1); expect(r.items[0]).toMatchObject({ amount: 100_000, overdue: true });
    expect((await http().get('/me/deadlines?days=90').set(auth(c))).body.items).toHaveLength(1);
    expect((await http().get('/me/deadlines').set(auth(o))).body.items).toEqual([]);
    const csv = (await http().get('/me/deadlines/export').set(auth(c))).text;
    expect(csv.startsWith('﻿Việc')).toBe(true);
    expect((await http().get('/me/deadlines')).status).toBe(401);
  });

  it('giao dịch: phân trang, theo vai, xuất CSV', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [100_000, 40_000]);
    await pay(c, f, d.milestones[0].id); await pay(c, f, d.milestones[1].id);
    const p1 = (await http().get('/me/transactions?limit=1').set(auth(c))).body;
    expect(p1.items).toHaveLength(1); expect(p1.nextCursor).toBeTruthy();
    const all = (await http().get('/me/transactions').set(auth(c))).body.items;
    expect(all.every((x: any) => ['client', 'refund'].includes(x.account))).toBe(true);
    const fl = (await http().get('/me/transactions').set(auth(f))).body.items;
    expect(fl.every((x: any) => ['freelancer', 'platform_fee'].includes(x.account))).toBe(true);
    expect((await http().get('/me/transactions?cursor=abc').set(auth(c))).status).toBe(400);
    expect((await http().get('/me/transactions').set(auth(await admin()))).status).toBe(400);
    expect((await http().get('/me/transactions/export').set(auth(c))).text.split('\r\n').filter(Boolean).length).toBe(1 + all.length);
  });

  it('đánh giá chờ và số hợp đồng theo trạng thái', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [100_000]); await deal(c, f, [10_000], 'Hai');
    expect((await http().get('/me/contracts/summary').set(auth(c))).body).toEqual({ active: 2, completed: 0, cancelled: 0, disputed: 0, total: 2 });
    await pay(c, f, d.milestones[0].id);
    expect((await http().get('/me/contracts/summary').set(auth(c))).body).toMatchObject({ active: 1, completed: 1, total: 2 });
    expect((await http().get('/me/reviews/pending').set(auth(c))).body.items).toHaveLength(1);
    await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 5 });
    expect((await http().get('/me/reviews/pending').set(auth(c))).body.items).toHaveLength(0);
    expect((await http().get('/me/reviews/pending').set(auth(f))).body.items).toHaveLength(1);
  });

  it('thống kê báo giá (freelancer) và việc (khách hàng) đúng vai', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const j1 = await postJob(c, 'A'), j2 = await postJob(c, 'B');
    const p1 = (await http().post(`/jobs/${j1.id}/proposals`).set(auth(f)).send({ coverLetter: 'x', bidAmount: 100 })).body;
    await http().post(`/jobs/${j2.id}/proposals`).set(auth(f)).send({ coverLetter: 'x', bidAmount: 300 });
    await http().post(`/proposals/${p1.id}/accept`).set(auth(c)).send({ milestones: [{ title: 'M', amount: 100 }] });
    const ps = (await http().get('/me/proposal-stats').set(auth(f))).body;
    expect(ps).toMatchObject({ total: 2, accepted: 1, submitted: 1, averageBid: 200, winRate: 1 });
    expect((await http().get('/me/proposal-stats').set(auth(c))).status).toBe(403);
    const js = (await http().get('/me/job-stats').set(auth(c))).body;
    expect(js).toMatchObject({ total: 2, proposalsReceived: 2, avgProposalsPerJob: 1, freelancersHired: 1 });
    expect((await http().get('/me/job-stats').set(auth(f))).status).toBe(403);
  });

  it('tóm tắt thông báo và xuất báo giá của việc (chỉ chủ việc)', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), o = await reg('client', 'o@x.vn');
    const j = await postJob(c);
    await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'x', bidAmount: 123 });
    const csv = (await http().get(`/jobs/${j.id}/proposals/export`).set(auth(c))).text.split('\r\n').filter(Boolean);
    expect(csv).toHaveLength(2); expect(csv[1]).toContain('f@x.vn,123,submitted');
    expect((await http().get(`/jobs/${j.id}/proposals/export`).set(auth(o))).status).toBe(403);
    expect((await http().get(`/jobs/${j.id}/proposals/export`).set(auth(f))).status).toBe(403);
    expect(Array.isArray((await http().get('/me/notifications/summary').set(auth(c))).body.items)).toBe(true);
  });

  it('tranh chấp của tôi và tệp của tôi', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    expect((await http().get('/me/disputes/summary').set(auth(c))).body).toEqual({ total: 0, byStatus: {} });
    const d = await deal(c, f, [100_000]);
    await http().post(`/milestones/${d.milestones[0].id}/fund`).set(auth(c)); await http().post(`/milestones/${d.milestones[0].id}/submit`).set(auth(f));
    await http().post(`/milestones/${d.milestones[0].id}/dispute`).set(auth(c)).send({ reason: 'không đạt yêu cầu' });
    expect((await http().get('/me/disputes/summary').set(auth(f))).body).toEqual({ total: 1, byStatus: { open: 1 } });
    expect((await http().get('/me/files').set(auth(c))).body).toEqual({ totalBytes: 0, items: [] });
  });
});

describe('số liệu công khai', () => {
  it('tóm tắt đánh giá: phân bố sao và 404', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const fid = await meId(f);
    expect((await http().get(`/users/${fid}/rating-summary`)).body).toMatchObject({ count: 0, average: 0 });
    const d = await deal(c, f, [100_000]); await pay(c, f, d.milestones[0].id);
    await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 4 });
    expect((await http().get(`/users/${fid}/rating-summary`)).body).toMatchObject({ count: 1, average: 4, distribution: { '4': 1, '5': 0 } });
    expect((await http().get('/users/00000000-0000-4000-8000-000000000000/rating-summary')).status).toBe(404);
  });

  it('thống kê freelancer công khai', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['Go']);
    const fid = await meId(f);
    const d = await deal(c, f, [100_000]); await deal(c, f, [10_000], 'Hai'); await pay(c, f, d.milestones[0].id);
    expect((await http().get(`/freelancers/${fid}/stats`)).body).toMatchObject({ completedContracts: 1, activeContracts: 1, clients: 1, repeatContracts: 1, skills: 1 });
    expect((await http().get(`/freelancers/${await meId(c)}/stats`)).status).toBe(404);
  });

  it('mức giá giờ theo kỹ năng', async () => {
    const f = await reg('freelancer', 'f@x.vn'), g = await reg('freelancer', 'g@x.vn'), h = await reg('freelancer', 'h@x.vn');
    await profile(f, ['Go'], { hourlyRate: 100_000 }); await profile(g, ['Go'], { hourlyRate: 300_000 }); await profile(h, ['Rust'], { hourlyRate: 900_000 });
    expect((await http().get('/market/rates?skill=go')).body).toEqual({ skill: 'go', count: 2, min: 100_000, median: 100_000, max: 300_000 });
    expect((await http().get('/market/rates')).body).toMatchObject({ count: 3, max: 900_000 });
    expect((await http().get('/market/rates?skill=Zig')).body).toMatchObject({ count: 0, min: null });
  });

  it('xu hướng và thông tin kỹ năng', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    await postJob(c, 'A', ['React'], { budgetMax: 1_000_000 }); const old = await postJob(c, 'B', ['React'], { budgetMax: 3_000_000 }); await postJob(c, 'C', ['Go']);
    await db.query(`UPDATE jobs SET created_at = now() - interval '10 days' WHERE id=$1`, [old.id]);
    await profile(f, ['React'], { hourlyRate: 200_000 });
    const t = (await http().get('/market/skill-trends')).body.items;
    expect(t.find((x: any) => x.name === 'React')).toMatchObject({ recent: 1, previous: 1, change: 0 });
    expect((await http().get('/skills/react/insights')).body).toMatchObject({ name: 'React', openJobs: 2, avgBudgetMax: 2_000_000, freelancers: 1, avgHourlyRate: 200_000 });
    expect((await http().get('/skills/Zig/insights')).status).toBe(404);
  });

  it('mức cạnh tranh của việc', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const j = await postJob(c);
    expect((await http().get(`/jobs/${j.id}/competition`)).body).toMatchObject({ proposals: 0, level: 'none' });
    await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'x', bidAmount: 100 });
    expect((await http().get(`/jobs/${j.id}/competition`)).body).toMatchObject({ proposals: 1, level: 'low' });
    expect((await http().get('/jobs/00000000-0000-4000-8000-000000000000/competition')).status).toBe(404);
  });
});

describe('quản trị vận hành', () => {
  it('thống kê tranh chấp, báo cáo, phí; quyền admin', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [100_000]); await pay(c, f, d.milestones[0].id);
    await http().post('/reports').set(auth(c)).send({ targetType: 'user', targetId: await meId(f), reason: 'spam' });
    expect((await http().get('/admin/reports/stats').set(auth(a))).body).toEqual({ byStatus: { open: 1 }, byReason: { spam: 1 } });
    expect((await http().get('/admin/disputes/stats').set(auth(a))).body).toEqual({ byStatus: {}, total: 0, avgResolutionHours: 0 });
    const fee = (await http().get('/admin/fees/summary').set(auth(a))).body;
    expect(fee.total).toBeGreaterThanOrEqual(0); expect(fee.byMonth.length).toBeLessThanOrEqual(1);
    for (const p of ['/admin/reports/stats', '/admin/disputes/stats', '/admin/fees/summary', '/admin/contracts', '/admin/top/clients', '/admin/outbox/health'])
      expect((await http().get(p).set(auth(c))).status).toBe(403);
  });

  it('hợp đồng toàn hệ thống: lọc, phân trang, xếp hạng', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const d1 = await deal(c, f, [100_000], 'Một'); await deal(c, f, [30_000], 'Hai'); await pay(c, f, d1.milestones[0].id);
    const p1 = (await http().get('/admin/contracts?limit=1').set(auth(a))).body;
    expect(p1.items).toHaveLength(1); expect(p1.nextCursor).toBeTruthy();
    const p2 = (await http().get(`/admin/contracts?limit=1&cursor=${encodeURIComponent(p1.nextCursor)}`).set(auth(a))).body;
    expect(p2.items).toHaveLength(1); expect(p2.items[0].id).not.toBe(p1.items[0].id); expect(p2.nextCursor).toBeNull();
    expect((await http().get('/admin/contracts?status=completed').set(auth(a))).body.items).toMatchObject([{ job_title: 'Một', total: 100_000 }]);
    expect((await http().get('/admin/contracts?status=zzz').set(auth(a))).status).toBe(400);
    expect((await http().get('/admin/contracts?cursor=x').set(auth(a))).status).toBe(400);
    expect((await http().get('/admin/top/clients').set(auth(a))).body.items).toMatchObject([{ full_name: 'c@x.vn', contracts: 1, released: 100_000 }]);
    expect((await http().get('/admin/top/freelancers').set(auth(a))).body.items).toMatchObject([{ full_name: 'f@x.vn', released: 100_000 }]);
  });

  it('hàng đợi sự kiện và tìm kiếm nhanh', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn');
    await postJob(c, 'Thiết kế logo');
    const o = (await http().get('/admin/outbox/health').set(auth(a))).body;
    expect(o.total).toBeGreaterThan(0); expect(typeof o.healthy).toBe('boolean');
    const s = (await http().get('/admin/search?q=LOGO').set(auth(a))).body;
    expect(s.jobs).toHaveLength(1); expect(s.users).toEqual([]);
    expect((await http().get('/admin/search?q=C@X').set(auth(a))).body.users).toMatchObject([{ email: 'c@x.vn' }]);
    expect((await http().get('/admin/search?q=%25%25').set(auth(a))).body).toEqual({ users: [], jobs: [] });
    expect((await http().get('/admin/search?q=a').set(auth(a))).status).toBe(400);
  });

  it('xem và thu hồi mọi phiên của người dùng, ghi nhật ký', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn'), cid = await meId(c);
    expect((await http().get(`/admin/users/${cid}/sessions`).set(auth(a))).body.items).toHaveLength(1);
    expect((await http().delete(`/admin/users/${cid}/sessions`).set(auth(a))).body).toEqual({ revoked: 1 });
    expect((await http().get('/me').set(auth(c))).status).toBe(401);
    expect((await db.query(`SELECT 1 FROM audit_log WHERE action='user.sessions_revoked' AND entity_id=$1`, [cid])).rowCount).toBe(1);
    expect((await http().delete('/admin/users/00000000-0000-4000-8000-000000000000/sessions').set(auth(a))).status).toBe(404);
  });
});
