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
const NIL = '00000000-0000-4000-8000-000000000000';


describe('công khai theo kỹ năng và thị trường', () => {
  it('kỹ năng phổ biến, freelancer/việc theo kỹ năng, quốc gia, việc mới, hoạt động, 404', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['Go', 'Rust']); await postJob(c, 'Cần Go', ['Go']);
    const pop = (await http().get('/skills/popular')).body.items;
    expect(pop[0]).toMatchObject({ name: 'Go', freelancers: 1, open_jobs: 1 });
    expect((await http().get('/skills/Go/freelancers')).body.items).toHaveLength(1);
    expect((await http().get('/skills/go/jobs')).body.items).toMatchObject([{ title: 'Cần Go' }]);
    expect((await http().get('/skills/Nope/jobs')).status).toBe(404);
    expect((await http().get('/market/countries')).body.items).toMatchObject([{ country_code: 'VN', freelancers: 1, clients: 1 }]);
    expect((await http().get('/market/recent-jobs')).body.items).toHaveLength(1);
    const act = (await http().get('/market/activity?days=7')).body;
    expect(act.items).toHaveLength(7); expect(act.items[6].jobs).toBe(1);
  });

  it('lịch sử làm việc và so sánh freelancer', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), g = await reg('freelancer', 'g@x.vn');
    await profile(f, ['Go']); await profile(g, ['Rust']);
    const d = await deal(c, f, [100_000]); await pay(c, f, d.milestones[0].id);
    await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 4 });
    const fid = await meId(f), gid = await meId(g);
    expect((await http().get(`/freelancers/${fid}/work-history`)).body.items).toMatchObject([{ job_title: 'Job', rating: 4 }]);
    expect((await http().get(`/freelancers/${await meId(c)}/work-history`)).status).toBe(404);
    const cmp = (await http().get(`/compare/freelancers?ids=${fid},${gid}`)).body.items;
    expect(cmp.map((x: { id: string }) => x.id)).toEqual([fid, gid]); expect(cmp[0]).toMatchObject({ completed: 1, skills: ['Go'] });
    expect((await http().get(`/compare/freelancers?ids=${fid}`)).status).toBe(400);
    expect((await http().get(`/compare/freelancers?ids=${fid},${NIL}`)).status).toBe(404);
  });
});

describe('thu chi và việc cần làm', () => {
  it('freelancer: thu theo tháng/khách, thuế, dự kiến, kỹ năng thiếu, so giá; khách hàng bị 403', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), g = await reg('freelancer', 'g@x.vn');
    await profile(f, ['Go'], { hourlyRate: 200000 }); await profile(g, ['Go'], { hourlyRate: 100000 });
    await postJob(c, 'Cần Rust', ['Rust']);
    const d = await deal(c, f, [100_000, 50_000]); await pay(c, f, d.milestones[0].id);
    await http().post(`/milestones/${d.milestones[1].id}/fund`).set(auth(c));
    const e = (await http().get('/me/earnings/monthly').set(auth(f))).body;
    expect(e.total).toBeGreaterThan(0); expect(e.items).toHaveLength(1);
    expect((await http().get('/me/earnings/by-client').set(auth(f))).body.items).toMatchObject([{ contracts: 1 }]);
    const tax = (await http().get('/me/tax-summary').set(auth(f))).body;
    expect(tax.gross).toBe(tax.net + tax.fees); expect(tax.gross).toBe(100_000);
    expect((await http().get('/me/tax-summary?year=1999').set(auth(f))).status).toBe(400);
    const exp = (await http().get('/me/payments/expected').set(auth(f))).body;
    expect(exp.total).toBe(50_000); expect(exp.expectedNet).toBeLessThanOrEqual(50_000);
    expect((await http().get('/me/skills/gaps').set(auth(f))).body.items).toMatchObject([{ name: 'Rust', open_jobs: 1 }]);
    expect((await http().get('/me/rate-benchmark').set(auth(f))).body).toMatchObject({ myRate: 200000, peers: 1, percentile: 100 });
    expect((await http().get('/me/earnings/monthly').set(auth(c))).status).toBe(403);
    expect((await http().get('/me/skills/gaps').set(auth(c))).status).toBe(403);
  });

  it('khách hàng: chi theo freelancer, chờ duyệt/nạp tiền, ngân sách, việc ế; freelancer bị 403', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [100_000, 50_000, 30_000]);
    await http().post(`/milestones/${d.milestones[0].id}/fund`).set(auth(c));
    await http().post(`/milestones/${d.milestones[0].id}/submit`).set(auth(f));
    await http().post(`/milestones/${d.milestones[1].id}/fund`).set(auth(c));
    expect((await http().get('/me/spending/by-freelancer').set(auth(c))).body.items).toMatchObject([{ amount: 150_000, contracts: 1 }]);
    expect((await http().get('/me/milestones/awaiting-approval').set(auth(c))).body.items).toHaveLength(1);
    const fund = (await http().get('/me/milestones/awaiting-funding').set(auth(c))).body;
    expect(fund.items).toHaveLength(1); expect(fund.total).toBe(30_000);
    expect((await http().get('/me/budget-summary').set(auth(c))).body).toMatchObject({ pendingFunding: 30_000, inEscrow: 150_000, released: 0 });
    const j = await postJob(c, 'Ế');
    await db.query(`UPDATE jobs SET created_at = now() - interval '10 days' WHERE id=$1`, [j.id]);
    expect((await http().get('/me/jobs/stale').set(auth(c))).body.items).toMatchObject([{ title: 'Ế' }]);
    expect((await http().get('/me/tax-summary').set(auth(c))).body).toMatchObject({ funded: 150_000, netSpent: 150_000 });
    expect((await http().get('/me/tasks').set(auth(c))).body).toMatchObject({ awaitingApproval: 1, awaitingFunding: 1, staleJobs: 1, total: 3 });
    expect((await http().get('/me/budget-summary').set(auth(f))).status).toBe(403);
  });

  it('freelancer: báo giá treo, lời mời, việc cần làm', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), fid = await meId(f);
    await profile(f, ['Go']);
    const j = await postJob(c, 'Cũ');
    await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'hi', bidAmount: 100000 });
    const j2 = await postJob(c, 'Mời');
    await http().post(`/jobs/${j2.id}/invites`).set(auth(c)).send({ freelancerId: fid });
    await db.query(`UPDATE proposals SET created_at = now() - interval '9 days'`);
    expect((await http().get('/me/proposals/aging').set(auth(f))).body.items).toMatchObject([{ job_title: 'Cũ' }]);
    expect((await http().get('/me/invites/summary').set(auth(f))).body.pending).toBe(1);
    expect((await http().get('/me/tasks').set(auth(f))).body).toMatchObject({ pendingInvites: 1, agingProposals: 1, total: 2 });
    expect((await http().get('/me/tasks').set(auth(await admin()))).status).toBe(403);
  });
});

describe('tìm kiếm, bảo mật, hợp đồng', () => {
  it('tìm tin nhắn/thông báo, loại thông báo, bảo mật, xuất nhật ký, hai bên hợp đồng, so sánh báo giá', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), o = await reg('client', 'o@x.vn');
    const d = await deal(c, f, [100_000]);
    await http().post(`/contracts/${d.id}/messages`).set(auth(f)).send({ body: 'Xin chào Khách' });
    const s = (await http().get('/me/messages/search?q=chào').set(auth(c))).body.items;
    expect(s).toMatchObject([{ snippet: 'Xin chào Khách', mine: false }]);
    expect((await http().get('/me/messages/search?q=chào').set(auth(o))).body.items).toEqual([]);
    expect((await http().get('/me/messages/search?q=a').set(auth(c))).status).toBe(400);
    expect((await http().get('/me/notifications/search?q=zzzz').set(auth(c))).body.items).toEqual([]);
    expect(Array.isArray((await http().get('/me/notifications/by-type').set(auth(c))).body.items)).toBe(true);
    const sec = (await http().get('/me/security').set(auth(c))).body;
    expect(sec).toMatchObject({ activeSessions: 1, hasPassword: true, ageConfirmed: true }); expect(sec.tips.length).toBeGreaterThan(0);
    const csvRes = await http().get('/me/activity/export').set(auth(c));
    expect(csvRes.headers['content-type']).toContain('text/csv'); expect(csvRes.text.startsWith('﻿')).toBe(true);
    const p = (await http().get(`/contracts/${d.id}/participants`).set(auth(c))).body;
    expect(p.client.role).toBe('client'); expect(p.freelancer.role).toBe('freelancer'); expect(JSON.stringify(p)).not.toContain('email');
    expect((await http().get(`/contracts/${d.id}/participants`).set(auth(o))).status).toBe(403);

    const j = await postJob(c, 'Nhiều giá'); const g = await reg('freelancer', 'g@x.vn');
    const p1 = (await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'a', bidAmount: 100000 })).body.id;
    const p2 = (await http().post(`/jobs/${j.id}/proposals`).set(auth(g)).send({ coverLetter: 'b', bidAmount: 90000 })).body.id;
    const cmp = (await http().get(`/jobs/${j.id}/proposals/compare?ids=${p1},${p2}`).set(auth(c))).body.items;
    expect(cmp.map((x: { bid_amount: number }) => x.bid_amount)).toEqual([100000, 90000]);
    expect((await http().get(`/jobs/${j.id}/proposals/compare?ids=${p1},${p2}`).set(auth(o))).status).toBe(403);
  });
});

describe('quản trị', () => {
  it('đăng ký theo ngày, người dùng lâu không đăng nhập, việc ế, sổ cái, giai đoạn kẹt, hành động, dòng thời gian, quốc gia', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), a = await admin();
    const d = await deal(c, f, [100_000, 50_000]);
    await http().post(`/milestones/${d.milestones[0].id}/fund`).set(auth(c));
    const sg = (await http().get('/admin/stats/signups?days=7').set(auth(a))).body;
    expect(sg.items).toHaveLength(7); expect(sg.total).toBe(2);
    await db.query(`UPDATE users SET created_at = now() - interval '60 days' WHERE email='f@x.vn'`);
    await db.query(`UPDATE sessions SET created_at = now() - interval '45 days' WHERE user_id=(SELECT id FROM users WHERE email='f@x.vn')`);
    expect((await http().get('/admin/inactive-users').set(auth(a))).body.items).toMatchObject([{ full_name: 'f@x.vn' }]);
    const j = await postJob(c, 'Cũ'); await db.query(`UPDATE jobs SET created_at = now() - interval '40 days' WHERE id=$1`, [j.id]);
    expect((await http().get('/admin/stale-jobs').set(auth(a))).body.items).toMatchObject([{ title: 'Cũ', client_name: 'c@x.vn' }]);
    const led = (await http().get('/admin/ledger/summary').set(auth(a))).body;
    expect(led.balanced).toBe(true); expect(led.items.map((i: { account: string }) => i.account).sort()).toEqual(['client', 'escrow']);
    await db.query(`UPDATE milestones SET due_date = current_date - 20 WHERE id=$1`, [d.milestones[0].id]);
    expect((await http().get('/admin/milestones/stuck').set(auth(a))).body.items).toMatchObject([{ status: 'funded', days_overdue: 20 }]);
    await http().post(`/admin/users/${await meId(f)}/notes`).set(auth(a)).send({ note: 'ghi chú thử' });
    expect((await http().get('/admin/audit/actions').set(auth(a))).body.items.map((i: { action: string }) => i.action)).toContain('user.note');
    const tl = (await http().get(`/admin/users/${await meId(f)}/timeline`).set(auth(a))).body.items;
    expect(tl.map((i: { kind: string }) => i.kind)).toEqual(expect.arrayContaining(['audit', 'contract']));
    expect((await http().get(`/admin/users/${NIL}/timeline`).set(auth(a))).status).toBe(404);
    expect((await http().get('/admin/countries').set(auth(a))).body.items).toMatchObject([{ country_code: 'VN', total: 2 }]);
    expect((await http().get('/admin/countries').set(auth(c))).status).toBe(403);
  });
});
