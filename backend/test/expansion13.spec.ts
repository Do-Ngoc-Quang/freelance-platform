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

describe('công khai', () => {
  it('hồ sơ khách hàng công khai, không lộ email; việc đang mở; 404 với freelancer', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), cid = await meId(c);
    const d = await deal(c, f, [100_000]); await pay(c, f, d.milestones[0].id); await postJob(c, 'Mở');
    await http().post(`/contracts/${d.id}/reviews`).set(auth(f)).send({ rating: 5 });
    const r = await http().get(`/clients/${cid}`);
    expect(r.body).toMatchObject({ fullName: 'c@x.vn', jobsPosted: 2, openJobs: 1, contractsCompleted: 1, freelancersHired: 1, ratingCount: 1, ratingAvg: 5 });
    expect(JSON.stringify(r.body)).not.toContain('"email"');
    expect((await http().get(`/clients/${cid}/jobs`)).body.items).toMatchObject([{ title: 'Mở' }]);
    expect((await http().get(`/clients/${await meId(f)}`)).status).toBe(404);
    expect((await http().get(`/clients/${NIL}/jobs`)).status).toBe(404);
  });

  it('danh mục đầu tư công khai và số liệu trang chủ', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    await profile(f, ['Go']);
    await http().post('/freelancers/me/portfolio').set(auth(f)).send({ title: 'Dự án A', description: 'mô tả' });
    expect((await http().get(`/freelancers/${await meId(f)}/portfolio`)).body.items).toMatchObject([{ title: 'Dự án A' }]);
    expect((await http().get(`/freelancers/${await meId(c)}/portfolio`)).status).toBe(404);
    await postJob(c);
    expect((await http().get('/stats/public')).body).toEqual({ freelancers: 1, clients: 1, openJobs: 1, completedContracts: 0 });
  });

  it('biểu đồ ngân sách và gợi ý freelancer cho việc (chỉ chủ việc)', async () => {
    const c = await reg('client', 'c@x.vn'), o = await reg('client', 'o@x.vn'), f = await reg('freelancer', 'f@x.vn'), g = await reg('freelancer', 'g@x.vn');
    await profile(f, ['React', 'Go']); await profile(g, ['React'], { availability: 'busy' });
    const j = await postJob(c, 'A', ['React', 'Go'], { budgetMax: 3_000_000 }); await postJob(c, 'B', [], { budgetMax: 60_000_000 });
    const h = (await http().get('/market/budget-histogram')).body.items;
    expect(h.map((x: any) => x.count)).toEqual([0, 1, 0, 0, 1]);
    const m = (await http().get(`/jobs/${j.id}/matches`).set(auth(c))).body.items;
    expect(m).toHaveLength(1); expect(m[0]).toMatchObject({ full_name: 'f@x.vn', shared_skills: 2 });
    expect((await http().get(`/jobs/${j.id}/matches`).set(auth(o))).status).toBe(403);
    expect((await http().get(`/jobs/${j.id}/matches`).set(auth(f))).status).toBe(403);
    await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'x', bidAmount: 5 });
    expect((await http().get(`/jobs/${j.id}/matches`).set(auth(c))).body.items).toEqual([]);
  });
});

describe('cá nhân', () => {
  it('đánh giá nhận và đã viết, phân trang', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    for (const t of ['Một', 'Hai']) { const d = await deal(c, f, [10_000], t); await pay(c, f, d.milestones[0].id); await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 4, comment: 'tốt' }); }
    const p1 = (await http().get('/reviews/received?limit=1').set(auth(f))).body;
    expect(p1.items).toHaveLength(1); expect(p1.nextCursor).toBeTruthy();
    const p2 = (await http().get(`/reviews/received?limit=1&cursor=${encodeURIComponent(p1.nextCursor)}`).set(auth(f))).body;
    expect(p2.items[0].id).not.toBe(p1.items[0].id); expect(p2.nextCursor).toBeNull();
    expect((await http().get('/reviews/given').set(auth(c))).body.items).toHaveLength(2);
    expect((await http().get('/reviews/given').set(auth(f))).body.items).toEqual([]);
    expect((await http().get('/reviews/received?cursor=zz').set(auth(f))).status).toBe(400);
  });

  it('hội thoại, xuất tin nhắn, tóm tắt/tệp/giai đoạn của hợp đồng và quyền', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), o = await reg('client', 'o@x.vn');
    const d = await deal(c, f, [100_000, 50_000]);
    await http().post(`/contracts/${d.id}/messages`).set(auth(c)).send({ body: 'Xin chào' });
    const conv = (await http().get('/me/conversations').set(auth(f))).body.items;
    expect(conv).toMatchObject([{ contract_id: d.id, other_name: 'c@x.vn', last_body: 'Xin chào', unread: 1 }]);
    expect((await http().get('/me/conversations').set(auth(c))).body.items[0].unread).toBe(0);
    expect((await http().get(`/contracts/${d.id}/messages/export`).set(auth(f))).text).toContain('Xin chào');
    expect((await http().get(`/contracts/${d.id}/messages/export`).set(auth(o))).status).toBe(403);
    await pay(c, f, d.milestones[0].id);
    expect((await http().get(`/contracts/${d.id}/summary`).set(auth(c))).body).toMatchObject({ milestones: 2, released: 1, progressPercent: 50, total: 150_000, paid: 100_000, remaining: 50_000 });
    expect((await http().get(`/contracts/${d.id}/summary`).set(auth(o))).status).toBe(403);
    expect((await http().get(`/contracts/${d.id}/files`).set(auth(c))).body.items).toEqual([]);
    expect((await http().get(`/milestones/${d.milestones[1].id}`).set(auth(f))).body).toMatchObject({ title: 'M1', amount: 50_000, status: 'pending' });
    expect((await http().get(`/milestones/${d.milestones[1].id}`).set(auth(o))).status).toBe(403);
    expect((await http().get(`/milestones/${NIL}`).set(auth(c))).status).toBe(404);
  });

  it('cập nhật tài khoản, đăng xuất nơi khác, mục đã lưu, tình trạng rảnh', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const r = await http().put('/me/account').set(auth(c)).send({ fullName: ' Nguyễn Văn A ', countryCode: 'VN' });
    expect(r.body).toMatchObject({ full_name: 'Nguyễn Văn A', country_code: 'vn', email: 'c@x.vn', role: 'client' });
    expect((await http().put('/me/account').set(auth(c)).send({ fullName: 'A', countryCode: 'vn' })).status).toBe(400);
    expect((await http().put('/me/account').set(auth(c)).send({ fullName: 'Abc', countryCode: '12' })).status).toBe(400);
    const second = (await http().post('/auth/login').send({ email: 'c@x.vn', password: 'password123' })).body.token as string;
    expect((await http().post('/me/sessions/revoke-others').set(auth(second))).body).toEqual({ revoked: 1 });
    expect((await http().get('/me').set(auth(c))).status).toBe(401);
    expect((await http().get('/me').set(auth(second))).status).toBe(200);
    const j = await postJob(second); await profile(f);
    await http().put(`/saved/job/${j.id}`).set(auth(f)); await http().put(`/saved/freelancer/${await meId(f)}`).set(auth(second));
    expect((await http().get('/me/saved/summary').set(auth(f))).body).toEqual({ job: 1, freelancer: 0 });
    expect((await http().delete('/me/saved?kind=x').set(auth(f))).status).toBe(400);
    expect((await http().delete('/me/saved?kind=job').set(auth(f))).body).toEqual({ removed: 1 });
    expect((await http().put('/freelancers/me/availability').set(auth(f)).send({ availability: 'busy' })).body).toEqual({ availability: 'busy' });
    expect((await http().put('/freelancers/me/availability').set(auth(f)).send({ availability: 'x' })).status).toBe(400);
    expect((await http().put('/freelancers/me/availability').set(auth(second)).send({ availability: 'busy' })).status).toBe(403);
  });

  it('xóa tệp: chỉ chủ, từ chối khi đang dùng', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    await profile(f);
    const mk = async (key: string, owner: string) => db.query(`INSERT INTO files(key,owner_id,filename,content_type,size,sha256,data) VALUES ($1,$2,'a.pdf','application/pdf',3,'x','abc')`, [key, owner]);
    const fid = await meId(f); const k1 = 'a'.repeat(32), k2 = 'b'.repeat(32);
    await mk(k1, fid); await mk(k2, fid);
    await db.query(`INSERT INTO portfolio_items(freelancer_id,title,file_key) VALUES ($1,'P',$2)`, [fid, k2]);
    expect((await http().delete(`/files/${k1}`).set(auth(c))).status).toBe(404);
    expect((await http().delete(`/files/${k2}`).set(auth(f))).status).toBe(409);
    expect((await http().delete(`/files/${k1}`).set(auth(f))).body).toEqual({ key: k1 });
    expect((await http().delete(`/files/${k1}`).set(auth(f))).status).toBe(404);
    expect((await http().delete('/files/zz').set(auth(f))).status).toBe(404);
  });

  it('lịch sử, tóm tắt việc và chi tiết báo giá đúng quyền', async () => {
    const c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), o = await reg('client', 'o@x.vn'), g = await reg('freelancer', 'g@x.vn');
    const j = await postJob(c);
    const p = (await http().post(`/jobs/${j.id}/proposals`).set(auth(f)).send({ coverLetter: 'hi', bidAmount: 77 })).body;
    expect((await http().get(`/jobs/${j.id}/summary`).set(auth(c))).body).toMatchObject({ status: 'open', proposals: { submitted: 1 }, invites: 0, contract: null });
    expect((await http().get(`/jobs/${j.id}/summary`).set(auth(o))).status).toBe(403);
    expect(Array.isArray((await http().get(`/jobs/${j.id}/history`).set(auth(c))).body.items)).toBe(true);
    expect((await http().get(`/jobs/${j.id}/history`).set(auth(o))).status).toBe(403);
    expect((await http().get(`/proposals/${p.id}`).set(auth(f))).body).toMatchObject({ bid_amount: 77, freelancer_name: 'f@x.vn', job_title: 'Việc' });
    expect((await http().get(`/proposals/${p.id}`).set(auth(c))).status).toBe(200);
    expect((await http().get(`/proposals/${p.id}`).set(auth(g))).status).toBe(403);
    expect((await http().get(`/proposals/${NIL}`).set(auth(c))).status).toBe(404);
    expect((await http().get('/proposals/mine').set(auth(f))).status).toBe(200);
  });
});

describe('quản trị', () => {
  it('ghi chú nội bộ, hợp đồng của người dùng, quyền', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn'), cid = await meId(c);
    await deal(c, f, [100_000]);
    await http().post(`/admin/users/${cid}/notes`).set(auth(a)).send({ note: 'Đã liên hệ xác minh' });
    expect((await http().post(`/admin/users/${cid}/notes`).set(auth(a)).send({ note: 'x' })).status).toBe(400);
    expect((await http().get(`/admin/users/${cid}/notes`).set(auth(a))).body.items).toMatchObject([{ note: 'Đã liên hệ xác minh' }]);
    expect((await http().get(`/admin/users/${cid}/contracts`).set(auth(a))).body.items).toMatchObject([{ as_role: 'client', total: 100_000 }]);
    expect((await http().get(`/admin/users/${NIL}/notes`).set(auth(a))).status).toBe(404);
    expect((await http().get(`/admin/users/${cid}/notes`).set(auth(c))).status).toBe(403);
  });

  it('đánh giá, thống kê tệp, xuất hợp đồng', async () => {
    const a = await admin(), c = await reg('client', 'c@x.vn'), f = await reg('freelancer', 'f@x.vn');
    const d = await deal(c, f, [100_000]); await pay(c, f, d.milestones[0].id);
    await http().post(`/contracts/${d.id}/reviews`).set(auth(c)).send({ rating: 2, comment: 'tạm' });
    expect((await http().get('/admin/reviews?maxRating=2').set(auth(a))).body.items).toMatchObject([{ rating: 2, author_name: 'c@x.vn', target_name: 'f@x.vn' }]);
    expect((await http().get('/admin/reviews?maxRating=1').set(auth(a))).body.items).toEqual([]);
    expect((await http().get('/admin/reviews?maxRating=9').set(auth(a))).status).toBe(400);
    expect((await http().get('/admin/files/stats').set(auth(a))).body).toEqual({ files: 0, totalBytes: 0, byType: {} });
    const csv = (await http().get('/admin/contracts/export').set(auth(a))).text.split('\r\n').filter(Boolean);
    expect(csv).toHaveLength(2); expect(csv[1]).toContain('completed');
    expect((await http().get('/admin/contracts/export').set(auth(c))).status).toBe(403);
  });
});
