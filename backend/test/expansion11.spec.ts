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
afterAll(async () => { await app.close(); await db.end(); });

describe('khám phá', () => {
  it('kỹ năng: đếm việc mở/freelancer, lọc chuỗi con, không coi % là ký tự đại diện', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    await postJob(c, 'A', ['React', 'Node']); await postJob(c, 'B', ['React']);
    await profile(f, ['React', 'Go']);
    const all = (await http().get('/skills')).body.items;
    expect(all[0]).toMatchObject({ name: 'React', open_jobs: 2, freelancers: 1 });
    expect((await http().get('/skills?q=ODE')).body.items.map((s: any) => s.name)).toEqual(['Node']);
    expect((await http().get('/skills?q=%25')).body.items).toEqual([]);
    expect((await http().get('/skills?limit=1')).body.items).toHaveLength(1);
  });

  it('tổng quan thị trường và freelancer nổi bật', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), g = await reg('freelancer', 'g@x.vn');
    await postJob(c, 'A', ['React'], { budgetMax: 1_000_000 }); await postJob(c, 'B', ['React'], { budgetMax: 3_000_000 });
    await profile(f, ['React']); await profile(g, ['Go']);
    const o = (await http().get('/market/overview')).body;
    expect(o).toMatchObject({ openJobs: 2, newJobs7d: 2, avgBudgetMax: 2_000_000, availableFreelancers: 2 });
    expect(o.topSkills[0]).toEqual({ name: 'React', openJobs: 2 });
    expect((await http().get('/market/top-freelancers')).body.items).toEqual([]); // chưa ai có đánh giá
    await db.query(`UPDATE freelancer_profiles SET rating_avg=4.5, rating_count=2 WHERE user_id=$1`, [await meId(f)]);
    await db.query(`UPDATE freelancer_profiles SET rating_avg=5, rating_count=1 WHERE user_id=$1`, [await meId(g)]);
    const top = (await http().get('/market/top-freelancers')).body.items;
    expect(top.map((x: any) => x.full_name)).toEqual(['g@x.vn', 'f@x.vn']);
    expect((await http().get('/market/top-freelancers?skill=React')).body.items).toHaveLength(1);
  });

  it('việc tương tự và freelancer tương tự: xếp theo số kỹ năng trùng, loại chính nó, 404 khi không có', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), g = await reg('freelancer', 'g@x.vn'), h = await reg('freelancer', 'h@x.vn');
    const a = await postJob(c, 'A', ['x', 'y']), b = await postJob(c, 'B', ['x', 'y']), d = await postJob(c, 'D', ['x']); await postJob(c, 'E', ['z']);
    expect((await http().get(`/jobs/${a.id}/similar`)).body.items.map((j: any) => j.title)).toEqual(['B', 'D']);
    expect((await http().get('/jobs/00000000-0000-4000-8000-000000000000/similar')).status).toBe(404);
    expect(b.id).toBeTruthy(); expect(d.id).toBeTruthy();
    await profile(f, ['x', 'y']); await profile(g, ['x', 'y']); await profile(h, ['x']);
    const fid = await meId(f);
    expect((await http().get(`/freelancers/${fid}/similar`)).body.items.map((x: any) => x.full_name)).toEqual(['g@x.vn', 'h@x.vn']);
    expect((await http().get('/freelancers/00000000-0000-4000-8000-000000000000/similar')).status).toBe(404);
  });
});

describe('tìm kiếm nâng cao', () => {
  it('lọc việc theo thời gian đăng và số báo giá tối đa; danh bạ lọc theo điểm tối thiểu', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const old = await postJob(c, 'Cũ'); await postJob(c, 'Mới');
    await db.query(`UPDATE jobs SET created_at = now() - interval '10 days' WHERE id=$1`, [old.id]);
    await http().post(`/jobs/${old.id}/proposals`).set(auth(f)).send({ coverLetter: 'hi', bidAmount: 1000 });
    expect((await http().get('/jobs?postedWithin=3')).body.items.map((j: any) => j.title)).toEqual(['Mới']);
    expect((await http().get('/jobs?maxProposals=0')).body.items.map((j: any) => j.title)).toEqual(['Mới']);
    expect((await http().get('/jobs?maxProposals=1')).body.items).toHaveLength(2);
    expect((await http().get('/jobs?postedWithin=-1')).status).toBe(400);
    await profile(f, ['x']); await db.query(`UPDATE freelancer_profiles SET rating_avg=4, rating_count=1`);
    expect((await http().get('/freelancers?minRating=4.5')).body.items).toHaveLength(0);
    expect((await http().get('/freelancers?minRating=3.5')).body.items).toHaveLength(1);
    expect((await http().get('/freelancers?minRating=9')).status).toBe(400);
    expect((await http().get('/freelancers?minRating=abc')).status).toBe(400);
  });
});

describe('tài khoản', () => {
  it('GET /me và số huy hiệu theo vai trò', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    expect((await http().get('/me').set(auth(c))).body).toMatchObject({ email: 'c@x.vn', role: 'client' });
    expect((await http().get('/me').set(auth(c))).body.password_hash).toBeUndefined();
    expect((await http().get('/me')).status).toBe(401);
    const job = await postJob(c, 'J');
    await profile(f);
    await http().post(`/jobs/${job.id}/invites`).set(auth(c)).send({ freelancerId: await meId(f) });
    expect((await http().get('/me/summary').set(auth(f))).body).toMatchObject({ role: 'freelancer', pendingInvites: 1, pendingProposals: 0 });
    await http().post(`/jobs/${job.id}/proposals`).set(auth(f)).send({ coverLetter: 'hi', bidAmount: 5000 });
    expect((await http().get('/me/summary').set(auth(f))).body).toMatchObject({ pendingInvites: 0, pendingProposals: 1 });
    expect((await http().get('/me/summary').set(auth(c))).body).toMatchObject({ role: 'client', proposalsToReview: 1, milestonesToApprove: 0 });
  });

  it('huy hiệu tin nhắn chưa đọc và tổng hợp tin chưa đọc theo hợp đồng', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const ct = await deal(c, f, [50_000], 'Việc chat');
    await http().post(`/contracts/${ct.id}/messages`).set(auth(f)).send({ body: 'xin chào' });
    await http().post(`/contracts/${ct.id}/messages`).set(auth(f)).send({ body: 'còn đó không' });
    expect((await http().get('/me/summary').set(auth(c))).body.unreadMessages).toBe(2);
    expect((await http().get('/messages/unread').set(auth(c))).body).toMatchObject({ total: 2, items: [{ contract_id: ct.id, job_title: 'Việc chat', unread: 2 }] });
    expect((await http().get('/messages/unread').set(auth(f))).body.total).toBe(0); // tin của chính mình không tính
    await http().post(`/contracts/${ct.id}/messages/read`).set(auth(c));
    expect((await http().get('/messages/unread').set(auth(c))).body).toEqual({ total: 0, items: [] });
    expect((await http().get('/messages/unread')).status).toBe(401);
  });

  it('phiên đăng nhập: liệt kê, thu hồi phiên khác, không thu hồi được phiên của người khác', async () => {
    const t1 = await reg('client', 'c@x.vn');
    const t2 = (await http().post('/auth/login').send({ email: 'c@x.vn', password: 'password123' })).body.token as string;
    const other = await reg('client', 'o@x.vn');
    const s = (await http().get('/me/sessions').set(auth(t1))).body.items;
    expect(s).toHaveLength(2);
    expect(s.filter((x: any) => x.current)).toHaveLength(1);
    const target = s.find((x: any) => !x.current);
    expect((await http().delete(`/me/sessions/${target.id}`).set(auth(other))).status).toBe(404);
    expect((await http().delete(`/me/sessions/${target.id}`).set(auth(t1))).status).toBe(200);
    expect((await http().delete(`/me/sessions/${target.id}`).set(auth(t1))).status).toBe(404); // đã thu hồi
    expect((await http().get('/me').set(auth(t2))).status).toBe(401); // token của phiên bị thu hồi hết hiệu lực
    expect((await http().get('/me').set(auth(t1))).status).toBe(200);
    expect((await http().delete('/me/sessions/abc').set(auth(t1))).status).toBe(400);
  });

  it('hoạt động của tôi: chỉ thấy hành động do mình thực hiện, phân trang cursor', async () => {
    const c = await reg('client', 'c@x.vn'), a = await admin();
    const cid = await meId(c);
    for (let i = 0; i < 3; i++) await db.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id) VALUES($1,'x.do','job',$2)`, [cid, String(i)]);
    await db.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id) VALUES($1,'x.other','job','9')`, [await meId(a)]);
    const p1 = (await http().get('/me/activity?limit=2').set(auth(c))).body;
    expect(p1.items.map((x: any) => x.entity_id)).toEqual(['2', '1']);
    const p2 = (await http().get(`/me/activity?limit=2&cursor=${p1.nextCursor}`).set(auth(c))).body;
    expect(p2.items.map((x: any) => x.entity_id)).toEqual(['0']);
    expect(p2.nextCursor).toBeNull();
    expect((await http().get('/me/activity?cursor=abc').set(auth(c))).status).toBe(400);
  });

  it('freelancer đã thuê: gộp theo freelancer, chỉ dành cho khách hàng', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const a = await deal(c, f, [100_000], 'Một'); await deal(c, f, [40_000], 'Hai');
    const m = a.milestones[0].id;
    await http().post(`/milestones/${m}/fund`).set(auth(c)); await http().post(`/milestones/${m}/submit`).set(auth(f)); await http().post(`/milestones/${m}/approve`).set(auth(c));
    const h = (await http().get('/me/hired').set(auth(c))).body.items;
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ full_name: 'f@x.vn', contracts: 2, completed: 1, released: 100_000 });
    expect((await http().get('/me/hired').set(auth(f))).status).toBe(403);
  });

  it('độ hoàn thiện hồ sơ freelancer', async () => {
    const f = await reg('freelancer', 'f@x.vn'), c = await reg('client', 'c@x.vn');
    await profile(f, ['a']);
    const r1 = (await http().get('/me/profile-completeness').set(auth(f))).body;
    expect(r1.score).toBe(33); // tiêu đề + giá theo giờ (2/6)
    expect(r1.checks.find((x: any) => x.key === 'skills').done).toBe(false);
    await profile(f, ['a', 'b', 'c'], { bio: 'x'.repeat(60) });
    await http().post('/freelancers/me/portfolio').set(auth(f)).send({ title: 'Dự án' });
    await db.query(`UPDATE users SET kyc_status='verified' WHERE email='f@x.vn'`);
    expect((await http().get('/me/profile-completeness').set(auth(f))).body.score).toBe(100);
    expect((await http().get('/me/profile-completeness').set(auth(c))).status).toBe(403);
  });
});

describe('việc và báo giá', () => {
  it('mở lại việc đã đóng; không mở lại việc đã hủy/đã có hợp đồng; lọc việc của tôi theo trạng thái', async () => {
    const c = await reg('client', 'c@x.vn'), o = await reg('client', 'o@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const j = await postJob(c, 'J');
    await http().post(`/jobs/${j.id}/close`).set(auth(c));
    expect((await http().post(`/jobs/${j.id}/reopen`).set(auth(o))).status).toBe(403);
    expect((await http().get('/jobs/mine?status=closed').set(auth(c))).body.items).toHaveLength(1);
    expect((await http().get('/jobs/mine?status=open').set(auth(c))).body.items).toHaveLength(0);
    expect((await http().get('/jobs/mine?status=zzz').set(auth(c))).status).toBe(400);
    expect((await http().post(`/jobs/${j.id}/reopen`).set(auth(c))).body.status).toBe('open');
    expect((await http().post(`/jobs/${j.id}/reopen`).set(auth(c))).status).toBe(409); // đang mở
    const k = await postJob(c, 'K'); await http().post(`/jobs/${k.id}/cancel`).set(auth(c));
    expect((await http().post(`/jobs/${k.id}/reopen`).set(auth(c))).status).toBe(409);
    await deal(c, f, [10_000], 'Có hợp đồng');
    const n = (await http().get('/jobs/mine').set(auth(c))).body.items.find((x: any) => x.title === 'Có hợp đồng');
    expect(n.proposal_count).toBe(1);
    expect((await http().post(`/jobs/${n.id}/reopen`).set(auth(c))).status).toBe(409);
  });

  it('thống kê giá chào và sắp xếp báo giá; chỉ chủ việc xem', async () => {
    const c = await reg('client', 'c@x.vn'), o = await reg('client', 'o@x.vn');
    const j = await postJob(c, 'J');
    expect((await http().get(`/jobs/${j.id}/proposals/stats`).set(auth(c))).body).toEqual({ count: 0, shortlisted: 0, min: null, max: null, average: null, median: null });
    for (const [i, bid] of [300, 100, 200].entries()) {
      const f = await reg('freelancer', `f${i}@x.vn`);
      await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'hi', bidAmount: bid });
    }
    expect((await http().get(`/jobs/${j.id}/proposals/stats`).set(auth(c))).body).toMatchObject({ count: 3, min: 100, max: 300, average: 200, median: 200 });
    expect((await http().get(`/jobs/${j.id}/proposals?sort=bid_asc`).set(auth(c))).body.map((p: any) => Number(p.bid_amount))).toEqual([100, 200, 300]);
    expect((await http().get(`/jobs/${j.id}/proposals?sort=bid_desc`).set(auth(c))).body.map((p: any) => Number(p.bid_amount))).toEqual([300, 200, 100]);
    expect((await http().get(`/jobs/${j.id}/proposals?sort=zzz`).set(auth(c))).status).toBe(400);
    expect((await http().get(`/jobs/${j.id}/proposals/stats`).set(auth(o))).status).toBe(403);
  });

  it('freelancer sửa báo giá khi còn hiệu lực, lọc báo giá theo trạng thái', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), g = await reg('freelancer', 'g@x.vn');
    const j = await postJob(c, 'J');
    const p = (await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'cũ', bidAmount: 1000 })).body;
    const e = await http().put(`/proposals/${p.id}`).set(auth(f)).send({ coverLetter: 'mới', bidAmount: 900 });
    expect(e.status).toBe(200);
    expect(e.body).toMatchObject({ cover_letter: 'mới', bid_amount: '900' });
    expect((await http().put(`/proposals/${p.id}`).set(auth(g)).send({ coverLetter: 'x', bidAmount: 1 })).status).toBe(404);
    expect((await http().put(`/proposals/${p.id}`).set(auth(f)).send({ coverLetter: 'x', bidAmount: 0 })).status).toBe(400);
    expect((await http().get('/proposals/mine?status=withdrawn').set(auth(f))).body).toHaveLength(0);
    expect((await http().get('/proposals/mine?status=submitted').set(auth(f))).body).toHaveLength(1);
    expect((await http().get('/proposals/mine?status=zzz').set(auth(f))).status).toBe(400);
    await http().post(`/proposals/${p.id}/withdraw`).set(auth(f));
    expect((await http().put(`/proposals/${p.id}`).set(auth(f)).send({ coverLetter: 'x', bidAmount: 5 })).status).toBe(409);
  });

  it('lời mời: freelancer từ chối, khách xem lời mời đã gửi và có thể mời lại; mẫu báo giá sửa được', async () => {
    const c = await reg('client', 'c@x.vn'), o = await reg('client', 'o@x.vn'), f = await reg('freelancer', 'f@x.vn'), g = await reg('freelancer', 'g@x.vn');
    await profile(f); await profile(g);
    const j = await postJob(c, 'J');
    await http().post(`/jobs/${j.id}/invites`).set(auth(c)).send({ freelancerId: await meId(f) });
    expect((await http().get(`/jobs/${j.id}/invites`).set(auth(c))).body.items).toMatchObject([{ full_name: 'f@x.vn', proposed: false }]);
    expect((await http().get(`/jobs/${j.id}/invites`).set(auth(o))).status).toBe(403);
    const inv = (await http().get('/invites').set(auth(f))).body.items[0];
    expect((await http().delete(`/invites/${inv.id}`).set(auth(g))).status).toBe(404);
    expect((await http().delete(`/invites/${inv.id}`).set(auth(f))).status).toBe(200);
    expect((await http().get('/invites').set(auth(f))).body.items).toHaveLength(0);
    expect((await http().post(`/jobs/${j.id}/invites`).set(auth(c)).send({ freelancerId: await meId(f) })).status).toBeLessThan(300);

    const t = (await http().post('/proposal-templates').set(auth(f)).send({ name: 'A', body: 'nội dung mẫu dài' })).body;
    const u = await http().put(`/proposal-templates/${t.id}`).set(auth(f)).send({ name: 'B', body: 'nội dung mới dài hơn' });
    expect(u.body).toMatchObject({ name: 'B', body: 'nội dung mới dài hơn' });
    expect((await http().put(`/proposal-templates/${t.id}`).set(auth(g)).send({ name: 'B', body: 'nội dung mới dài hơn' })).status).toBe(404);
  });
});

describe('thông báo, tin nhắn, hợp đồng', () => {
  async function withNotes() {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const j = await postJob(c, 'J');
    await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'hi', bidAmount: 5000 });
    await http().post(`/jobs/${j.id}/proposals`).set(auth(await reg('freelancer', 'g@x.vn'))).send({ coverLetter: 'hi', bidAmount: 6000 });
    await db.query(`SELECT 1`);
    const w = app.get(require('../src/notifications').OutboxWorker); await w.runOnce();
    return { c, f };
  }

  it('đếm chưa đọc, lọc, xóa từng cái và xóa các cái đã đọc; không xóa của người khác', async () => {
    const { c, f } = await withNotes();
    expect((await http().get('/notifications/unread-count').set(auth(c))).body).toEqual({ unread: 2 });
    const list = (await http().get('/notifications?type=proposal.submitted').set(auth(c))).body.items;
    expect(list).toHaveLength(2);
    expect((await http().get('/notifications?type=kyc.decided').set(auth(c))).body.items).toHaveLength(0);
    await http().post(`/notifications/${list[0].id}/read`).set(auth(c));
    expect((await http().get('/notifications?unread=1').set(auth(c))).body.items).toHaveLength(1);
    expect((await http().delete(`/notifications/${list[0].id}`).set(auth(f))).status).toBe(404);
    expect((await http().post('/notifications/clear-read').set(auth(c))).body).toEqual({ deleted: 1 });
    expect((await http().get('/notifications').set(auth(c))).body.items).toHaveLength(1);
    const left = (await http().get('/notifications').set(auth(c))).body.items[0];
    expect((await http().delete(`/notifications/${left.id}`).set(auth(c))).status).toBe(200);
    expect((await http().get('/notifications/unread-count').set(auth(c))).body.unread).toBe(0);
  });

  it('tìm tin nhắn trong hợp đồng (không dùng ký tự đại diện) và lọc hợp đồng theo trạng thái; xuất CSV giai đoạn', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), o = await reg('client', 'o@x.vn');
    const ct = await deal(c, f, [30_000, 20_000], '=Hợp đồng');
    for (const b of ['Gửi file thiết kế', 'Hẹn họp lúc 3h', 'thiết kế logo']) await http().post(`/contracts/${ct.id}/messages`).set(auth(f)).send({ body: b });
    const found = (await http().get(`/contracts/${ct.id}/messages?q=THIẾT KẾ`).set(auth(c))).body.items;
    expect(found.map((m: any) => m.body)).toEqual(['Gửi file thiết kế', 'thiết kế logo']);
    expect((await http().get(`/contracts/${ct.id}/messages?q=%25`).set(auth(c))).body.items).toHaveLength(0);
    expect((await http().get(`/contracts/${ct.id}/messages?q=${'a'.repeat(101)}`).set(auth(c))).status).toBe(400);
    expect((await http().get('/contracts?status=active').set(auth(c))).body).toHaveLength(1);
    expect((await http().get('/contracts?status=completed').set(auth(c))).body).toHaveLength(0);
    expect((await http().get('/contracts?status=zzz').set(auth(c))).status).toBe(400);
    const csv = await http().get(`/contracts/${ct.id}/export`).set(auth(f));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.startsWith('﻿')).toBe(true);
    expect(csv.text.trim().split('\r\n')).toHaveLength(3);
    expect(csv.text).toContain('M0,30000,VND');
    expect((await http().get(`/contracts/${ct.id}/export`).set(auth(o))).status).toBe(403);
    expect((await http().get(`/contracts/${ct.id}/export`)).status).toBe(401);
  });
});

describe('quản trị', () => {
  it('danh sách người dùng: lọc, phân trang, không lộ mật khẩu; chi tiết; chỉ admin', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const p1 = (await http().get('/admin/users?limit=2').set(auth(a))).body;
    expect(p1.items).toHaveLength(2);
    expect(JSON.stringify(p1)).not.toContain('password');
    const p2 = (await http().get(`/admin/users?limit=2&cursor=${p1.nextCursor}`).set(auth(a))).body;
    expect(p2.items).toHaveLength(1); expect(p2.nextCursor).toBeNull();
    expect((await http().get('/admin/users?role=freelancer').set(auth(a))).body.items).toHaveLength(1);
    expect((await http().get('/admin/users?q=C@X').set(auth(a))).body.items.map((u: any) => u.email)).toEqual(['c@x.vn']);
    expect((await http().get('/admin/users?role=zzz').set(auth(a))).status).toBe(400);
    expect((await http().get('/admin/users?active=maybe').set(auth(a))).status).toBe(400);
    expect((await http().get('/admin/users?cursor=bad').set(auth(a))).status).toBe(400);
    expect((await http().get('/admin/users').set(auth(c))).status).toBe(403);
    const fid = await meId(f);
    await http().post(`/admin/users/${fid}/lock`).set(auth(a)).send({ reason: 'spam nhiều lần' });
    expect((await http().get('/admin/users?active=false').set(auth(a))).body.items).toHaveLength(1);
    const d = (await http().get(`/admin/users/${fid}`).set(auth(a))).body;
    expect(d).toMatchObject({ email: 'f@x.vn', is_active: false, counts: { jobs: 0, contracts: 0 }, lastLock: { action: 'user.locked', reason: 'spam nhiều lần' } });
    expect(d.password_hash).toBeUndefined();
    expect((await http().get('/admin/users/00000000-0000-4000-8000-000000000000').set(auth(a))).status).toBe(404);
    const csv = await http().get('/admin/users/export?role=client').set(auth(a));
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.trim().split('\r\n')).toHaveLength(1 + 1); // chỉ c (admin đã đổi vai)
  });

  it('kiểm duyệt việc: liệt kê, gỡ việc từ chối báo giá và ghi nhật ký; không gỡ việc có hợp đồng', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const j = await postJob(c, 'Lừa đảo');
    await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'hi', bidAmount: 1000 });
    expect((await http().get('/admin/jobs?status=open').set(auth(a))).body.items).toMatchObject([{ title: 'Lừa đảo', client_name: 'c@x.vn', open_reports: 0 }]);
    expect((await http().get('/admin/jobs?q=lừa').set(auth(a))).body.items).toHaveLength(1);
    expect((await http().get('/admin/jobs?status=zzz').set(auth(a))).status).toBe(400);
    expect((await http().post(`/admin/jobs/${j.id}/remove`).set(auth(c)).send({ reason: 'abc' })).status).toBe(403);
    expect((await http().post(`/admin/jobs/${j.id}/remove`).set(auth(a)).send({ reason: 'x' })).status).toBe(400);
    expect((await http().post(`/admin/jobs/${j.id}/remove`).set(auth(a)).send({ reason: 'nội dung lừa đảo' })).body).toEqual({ id: j.id, status: 'cancelled' });
    expect((await db.query('SELECT status FROM jobs WHERE id=$1', [j.id])).rows[0].status).toBe('cancelled');
    expect((await db.query('SELECT status FROM proposals WHERE job_id=$1', [j.id])).rows[0].status).toBe('rejected');
    expect((await db.query(`SELECT detail FROM audit_log WHERE action='job.removed'`)).rows[0].detail).toEqual({ reason: 'nội dung lừa đảo' });
    expect((await http().post(`/admin/jobs/${j.id}/remove`).set(auth(a)).send({ reason: 'lần hai' })).status).toBe(409);
    const ct = await deal(c, f, [10_000], 'Đã ký');
    const jid = (await db.query('SELECT job_id FROM contracts WHERE id=$1', [ct.id])).rows[0].job_id;
    expect((await http().post(`/admin/jobs/${jid}/remove`).set(auth(a)).send({ reason: 'có hợp đồng' })).status).toBe(409);
  });

  it('chuỗi thời gian đủ ngày; đối soát sổ cái đúng khi cân bằng và báo lỗi khi lệch; xuất nhật ký; hàng đợi KYC', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const ts = (await http().get('/admin/stats/timeseries?days=7').set(auth(a))).body;
    expect(ts.items).toHaveLength(7);
    expect(ts.items[6].users).toBe(3);
    expect((await http().get('/admin/stats/timeseries?days=999').set(auth(a))).body.days).toBe(90);

    const ct = await deal(c, f, [100_000, 50_000]);
    const [m1, m2] = ct.milestones.map((m) => m.id);
    await http().post(`/milestones/${m1}/fund`).set(auth(c)); await http().post(`/milestones/${m1}/submit`).set(auth(f)); await http().post(`/milestones/${m1}/approve`).set(auth(c));
    await http().post(`/milestones/${m2}/fund`).set(auth(c));
    expect((await http().get('/admin/ledger/reconcile').set(auth(a))).body).toEqual({ ok: true, total: 0, unbalancedMilestones: [], escrowMismatches: [] });
    expect((await http().get('/admin/ledger/reconcile').set(auth(c))).status).toBe(403);
    // làm lệch có chủ đích: đổi trạng thái giai đoạn mà không có bút toán
    await db.query(`UPDATE milestones SET status='pending' WHERE id=$1`, [m2]);
    const bad = (await http().get('/admin/ledger/reconcile').set(auth(a))).body;
    expect(bad.ok).toBe(false);
    expect(bad.escrowMismatches).toEqual([{ id: m2, status: 'pending', expected: 0, actual: 50_000 }]);

    await http().post(`/admin/users/${await meId(f)}/lock`).set(auth(a)).send({ reason: 'kiểm thử' });
    const csv = await http().get('/admin/audit/export?action=user.locked').set(auth(a));
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.trim().split('\r\n')).toHaveLength(2);
    expect(csv.text).toContain('user.locked');

    await db.query(`UPDATE users SET kyc_status='pending' WHERE email='c@x.vn'`);
    expect((await http().get('/admin/kyc').set(auth(a))).body.items.map((u: any) => u.email)).toEqual(['c@x.vn']);
    expect((await http().get('/admin/kyc').set(auth(c))).status).toBe(403);
  });
});
