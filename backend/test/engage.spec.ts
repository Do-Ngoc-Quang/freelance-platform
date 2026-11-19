import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';
import { OutboxWorker } from '../src/notifications/notifications.module';

let app: INestApplication;
let db: Pool;
const http = () => request(app.getHttpServer());
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const reg = async (role: string, email: string) => {
  const r = await http().post('/auth/register').send({ email, password: 'password123', role, fullName: email, countryCode: 'vn', acceptTerms: true, acceptPrivacy: true, confirmAge18: true });
  return { token: r.body.token as string, id: (await db.query('SELECT id FROM users WHERE email=$1', [email])).rows[0].id as string };
};
const profile = (t: string, skills: string[] = []) => http().put('/freelancers/me').set(auth(t)).send({ headline: 'Dev', hourlyRate: 100000, skills });

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox, fee_promos RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

describe('lưu việc / freelancer', () => {
  it('lưu, liệt kê, bỏ lưu; chỉ thấy mục của mình; đích không tồn tại → 404', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn'); const o = await reg('freelancer', 'o@x.vn');
    await profile(f.token);
    const job = (await http().post('/jobs').set(auth(c.token)).send({ title: 'Việc', description: 'd' })).body;
    expect((await http().put(`/saved/job/${job.id}`).set(auth(f.token))).status).toBe(200);
    expect((await http().put(`/saved/job/${job.id}`).set(auth(f.token))).status).toBe(200); // idempotent
    expect((await http().put(`/saved/freelancer/${f.id}`).set(auth(c.token))).status).toBe(200);
    expect((await http().put(`/saved/job/${f.id}`).set(auth(c.token))).status).toBe(404);
    expect((await http().put(`/saved/xyz/${job.id}`).set(auth(c.token))).status).toBe(400);
    const mine = (await http().get('/saved').set(auth(f.token))).body.items;
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: 'job', id: job.id, title: 'Việc' });
    expect((await http().get('/saved').set(auth(o.token))).body.items).toHaveLength(0);
    expect((await http().get('/saved?kind=freelancer').set(auth(c.token))).body.items[0].id).toBe(f.id);
    await http().delete(`/saved/job/${job.id}`).set(auth(f.token));
    expect((await http().get('/saved').set(auth(f.token))).body.items).toHaveLength(0);
    expect((await http().get('/saved')).status).toBe(401);
  });
});

describe('mời báo giá', () => {
  it('chỉ chủ việc mời; không mời trùng; không mời người đã báo giá; thông báo và danh sách lời mời', async () => {
    const c = await reg('client', 'c@x.vn'); const c2 = await reg('client', 'c2@x.vn');
    const f = await reg('freelancer', 'f@x.vn'); const g = await reg('freelancer', 'g@x.vn');
    await profile(f.token); await profile(g.token);
    const job = (await http().post('/jobs').set(auth(c.token)).send({ title: 'Việc mời', description: 'd' })).body;
    const inv = (t: string, fid: string) => http().post(`/jobs/${job.id}/invites`).set(auth(t)).send({ freelancerId: fid, message: 'Mời bạn' });
    expect((await inv(c2.token, f.id)).status).toBe(403);
    expect((await inv(f.token, g.id)).status).toBe(403); // freelancer không mời
    expect((await inv(c.token, f.id)).status).toBe(201);
    expect((await inv(c.token, f.id)).status).toBe(409);
    expect((await inv(c.token, c2.id)).status).toBe(404); // không phải freelancer
    await http().post(`/jobs/${job.id}/proposals`).set(auth(g.token)).send({ coverLetter: 'hi', bidAmount: 1000 });
    expect((await inv(c.token, g.id)).status).toBe(409);
    const list = (await http().get('/invites').set(auth(f.token))).body.items;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ job_id: job.id, job_title: 'Việc mời', message: 'Mời bạn', proposed: false });
    expect((await http().get('/invites').set(auth(c.token))).status).toBe(403);
    await app.get(OutboxWorker).runOnce();
    const n = (await http().get('/notifications').set(auth(f.token))).body.items;
    expect(n.map((x: any) => x.type)).toContain('job.invited');
    await http().post(`/jobs/${job.id}/cancel`).set(auth(c.token));
    expect((await inv(c.token, f.id)).status).toBe(409);
  });
});

describe('việc gợi ý và tìm việc nâng cao', () => {
  it('xếp theo số kỹ năng trùng, bỏ việc đã báo giá và việc không trùng kỹ năng', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f.token, ['react', 'node']);
    const mk = async (title: string, skills: string[]) => (await http().post('/jobs').set(auth(c.token)).send({ title, description: 'd', skills })).body;
    const one = await mk('Một', ['react']); const two = await mk('Hai', ['react', 'node']); await mk('Khác', ['go']); const done = await mk('Đã báo', ['node']);
    await http().post(`/jobs/${done.id}/proposals`).set(auth(f.token)).send({ coverLetter: 'hi', bidAmount: 1000 });
    const r = (await http().get('/jobs/recommended').set(auth(f.token))).body;
    expect(r.items.map((x: any) => x.id)).toEqual([two.id, one.id]);
    expect(r.items[0].match_count).toBe(2);
    expect((await http().get('/jobs/recommended').set(auth(c.token))).status).toBe(403);
    expect((await http().get('/jobs/recommended?limit=1').set(auth(f.token))).body.nextOffset).toBe(1);
  });

  it('lọc nhiều kỹ năng và sắp xếp theo ngân sách với cursor ổn định', async () => {
    const c = await reg('client', 'c@x.vn');
    const mk = (title: string, budgetMax: number, skills: string[]) => http().post('/jobs').set(auth(c.token)).send({ title, description: 'd', budgetMin: 0, budgetMax, skills });
    await mk('A', 100, ['react']); await mk('B', 300, ['node']); await mk('C', 200, ['react']); await mk('D', 300, ['go']);
    const desc = async (qs = '') => {
      const out: string[] = []; let cur = '';
      for (let i = 0; i < 6; i++) {
        const r = (await http().get(`/jobs?sort=budget_desc&limit=2${qs}${cur ? `&cursor=${cur}` : ''}`)).body;
        out.push(...r.items.map((x: any) => x.title)); if (!r.nextCursor) break; cur = r.nextCursor;
      }
      return out;
    };
    expect(await desc()).toEqual(['D', 'B', 'C', 'A']);
    expect((await http().get('/jobs?sort=budget_asc')).body.items.map((x: any) => x.title)).toEqual(['A', 'C', 'B', 'D']);
    expect((await http().get('/jobs?skills=react,go')).body.items.map((x: any) => x.title).sort()).toEqual(['A', 'C', 'D']);
    expect((await http().get('/jobs?sort=bogus')).status).toBe(400);
  });
});

describe('mẫu báo giá', () => {
  it('CRUD, giới hạn 10 mẫu, chỉ chủ sở hữu xóa', async () => {
    const f = await reg('freelancer', 'f@x.vn'); const g = await reg('freelancer', 'g@x.vn'); const c = await reg('client', 'c@x.vn');
    const t = (await http().post('/proposal-templates').set(auth(f.token)).send({ name: 'Mẫu 1', body: 'Xin chào, tôi quan tâm đến dự án.' })).body;
    expect((await http().get('/proposal-templates').set(auth(f.token))).body.items).toHaveLength(1);
    expect((await http().get('/proposal-templates').set(auth(g.token))).body.items).toHaveLength(0);
    expect((await http().get('/proposal-templates').set(auth(c.token))).status).toBe(403);
    expect((await http().delete(`/proposal-templates/${t.id}`).set(auth(g.token))).status).toBe(404);
    expect((await http().post('/proposal-templates').set(auth(f.token)).send({ name: '', body: 'ngắn' })).status).toBe(400);
    for (let i = 0; i < 9; i++) await http().post('/proposal-templates').set(auth(f.token)).send({ name: `M${i}`, body: 'Nội dung mẫu dài đủ' });
    expect((await http().post('/proposal-templates').set(auth(f.token)).send({ name: 'Thừa', body: 'Nội dung mẫu dài đủ' })).status).toBe(409);
    expect((await http().delete(`/proposal-templates/${t.id}`).set(auth(f.token))).status).toBe(200);
  });
});

describe('tùy chọn thông báo', () => {
  it('tắt một loại thì không tạo thông báo trong ứng dụng; bật lại thì có', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await profile(f.token);
    expect((await http().put('/notifications/preferences/bogus').set(auth(f.token)).send({ enabled: false })).status).toBe(400);
    const prefs = (await http().get('/notifications/preferences').set(auth(f.token))).body.items;
    expect(prefs.every((p: any) => p.enabled)).toBe(true);
    await http().put('/notifications/preferences/job.invited').set(auth(f.token)).send({ enabled: false });
    expect((await http().get('/notifications/preferences').set(auth(f.token))).body.items.find((p: any) => p.type === 'job.invited').enabled).toBe(false);
    const j1 = (await http().post('/jobs').set(auth(c.token)).send({ title: 'V1', description: 'd' })).body;
    await http().post(`/jobs/${j1.id}/invites`).set(auth(c.token)).send({ freelancerId: f.id });
    await app.get(OutboxWorker).runOnce();
    expect((await http().get('/notifications').set(auth(f.token))).body.items).toHaveLength(0);
    await http().put('/notifications/preferences/job.invited').set(auth(f.token)).send({ enabled: true });
    const j2 = (await http().post('/jobs').set(auth(c.token)).send({ title: 'V2', description: 'd' })).body;
    await http().post(`/jobs/${j2.id}/invites`).set(auth(c.token)).send({ freelancerId: f.id });
    await app.get(OutboxWorker).runOnce();
    expect((await http().get('/notifications').set(auth(f.token))).body.items).toHaveLength(1);
  });
});

describe('việc của tôi', () => {
  it('client thấy việc của mình; người khác không', async () => {
    const c = await reg('client', 'c@x.vn'); const d = await reg('client', 'd@x.vn');
    await http().post('/jobs').set(auth(c.token)).send({ title: 'Của C', description: 'd' });
    expect((await http().get('/jobs/mine').set(auth(c.token))).body.items.map((j: any) => j.title)).toEqual(['Của C']);
    expect((await http().get('/jobs/mine').set(auth(d.token))).body.items).toEqual([]);
  });
});
