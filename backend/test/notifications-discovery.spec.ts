import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';
import { OutboxWorker } from '../src/notifications';

let app: INestApplication;
let db: Pool;
const http = () => request(app.getHttpServer());
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const reg = async (role: string, email: string) =>
  (await http().post('/auth/register').send({ email, password: 'password123', role, fullName: email, countryCode: 'vn', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).body.token as string;
const idOf = async (email: string) => (await db.query('SELECT id FROM users WHERE email=$1', [email])).rows[0].id as string;

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

describe('thông báo trong ứng dụng', () => {
  it('báo giá, hợp đồng, chat sinh thông báo đúng người, đánh dấu đã đọc, chạy lại không nhân đôi', async () => {
    const client = await reg('client', 'c@x.vn');
    const free = await reg('freelancer', 'f@x.vn');
    const other = await reg('freelancer', 'o@x.vn');
    const job = (await http().post('/jobs').set(auth(client)).send({ title: 'Job', description: 'd' })).body;
    const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: 1000 })).body;
    await http().post(`/jobs/${job.id}/messages`).set(auth(free)).send({ body: 'chào anh' });
    await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones: [{ title: 'M', amount: 1000 }] });

    const worker = app.get(OutboxWorker);
    await worker.runOnce(); await worker.runOnce();

    const c = (await http().get('/notifications').set(auth(client))).body;
    expect(c.items.map((n: any) => n.type).sort()).toEqual(['message.sent', 'proposal.submitted']);
    expect(c.unread).toBe(2);
    expect(c.items.every((n: any) => n.link === `/jobs/${job.id}`)).toBe(true);
    const f = (await http().get('/notifications').set(auth(free))).body;
    expect(f.items.map((n: any) => n.type)).toEqual(['contract.created']);
    expect(f.items[0].link).toMatch(/^\/contracts\//);
    expect((await http().get('/notifications').set(auth(other))).body.items).toEqual([]);

    // người khác không đánh dấu đọc được thông báo của mình
    expect((await http().post(`/notifications/${c.items[0].id}/read`).set(auth(other))).status).toBe(404);
    expect((await http().post(`/notifications/${c.items[0].id}/read`).set(auth(client))).status).toBe(200);
    expect((await http().get('/notifications').set(auth(client))).body.unread).toBe(1);
    expect((await http().post('/notifications/read-all').set(auth(client))).body.updated).toBe(1);
    expect((await http().get('/notifications').set(auth(client))).body.unread).toBe(0);
    expect((await http().get('/notifications')).status).toBe(401);

    // phát lại cùng sự kiện không tạo thêm thông báo (UNIQUE event_id,user_id)
    await db.query('UPDATE outbox SET published_at=NULL');
    await worker.runOnce();
    expect((await db.query('SELECT count(*)::int n FROM notifications')).rows[0].n).toBe(3);
  });
});

describe('chat: bidder không đọc được luồng của bidder khác', () => {
  it('mỗi freelancer chỉ thấy luồng của mình; chủ job phải chọn freelancer', async () => {
    const client = await reg('client', 'c@x.vn');
    const a = await reg('freelancer', 'a@x.vn');
    const b = await reg('freelancer', 'b@x.vn');
    const job = (await http().post('/jobs').set(auth(client)).send({ title: 'Job', description: 'd' })).body;
    for (const t of [a, b]) await http().post(`/jobs/${job.id}/proposals`).set(auth(t)).send({ coverLetter: 'hi', bidAmount: 1000 });
    const aid = await idOf('a@x.vn'), bid = await idOf('b@x.vn');
    await http().post(`/jobs/${job.id}/messages`).set(auth(client)).send({ body: 'bí mật cho A', freelancerId: aid });
    await http().post(`/jobs/${job.id}/messages`).set(auth(client)).send({ body: 'chỉ cho B', freelancerId: bid });
    const seenByB = (await http().get(`/jobs/${job.id}/messages`).set(auth(b))).body;
    expect(seenByB.map((m: any) => m.body)).toEqual(['chỉ cho B']);
    const seenByA = (await http().get(`/jobs/${job.id}/messages?freelancerId=${bid}`).set(auth(a))).body; // tham số bị bỏ qua với freelancer
    expect(seenByA.map((m: any) => m.body)).toEqual(['bí mật cho A']);
    expect((await http().get(`/jobs/${job.id}/messages`).set(auth(client))).status).toBe(400);
    expect((await http().get(`/jobs/${job.id}/messages?freelancerId=${await idOf('c@x.vn')}`).set(auth(client))).status).toBe(400);
  });
});

describe('tìm kiếm', () => {
  it('lọc job theo ngân sách', async () => {
    const client = await reg('client', 'c@x.vn');
    const mk = (title: string, budgetMin: number, budgetMax: number) => http().post('/jobs').set(auth(client)).send({ title, description: 'd', budgetMin, budgetMax });
    await mk('rẻ', 1_000_000, 2_000_000); await mk('đắt', 20_000_000, 30_000_000);
    const titles = async (qs: string) => (await http().get(`/jobs?${qs}`)).body.items.map((j: any) => j.title).sort();
    expect(await titles('budgetMin=10000000')).toEqual(['đắt']);
    expect(await titles('budgetMax=5000000')).toEqual(['rẻ']);
    expect(await titles('budgetMin=1500000&budgetMax=25000000')).toEqual(['rẻ', 'đắt']);
    expect((await http().get('/jobs?budgetMin=abc')).status).toBe(400);
  });

  it('danh bạ freelancer: lọc theo kỹ năng, từ khoá, giá; ẩn người bị hạn chế xử lý', async () => {
    await reg('client', 'c@x.vn');
    const a = await reg('freelancer', 'a@x.vn');
    const b = await reg('freelancer', 'b@x.vn');
    await http().put('/freelancers/me').set(auth(a)).send({ headline: 'Backend NestJS', hourlyRate: 300000, skills: ['NestJS'] });
    await http().put('/freelancers/me').set(auth(b)).send({ headline: 'Thiết kế UI', hourlyRate: 500000, skills: ['Figma'] });
    const names = async (qs: string) => (await http().get(`/freelancers?${qs}`)).body.items.map((f: any) => f.full_name).sort();
    expect(await names('')).toEqual(['a@x.vn', 'b@x.vn']);
    expect(await names('skill=NestJS')).toEqual(['a@x.vn']);
    expect(await names('q=thiết kế')).toEqual(['b@x.vn']);
    expect(await names('maxRate=400000')).toEqual(['a@x.vn']);
    expect((await http().get('/freelancers?maxRate=-1')).status).toBe(400);
    await db.query(`UPDATE users SET processing_restricted_at=now() WHERE email='a@x.vn'`);
    expect(await names('')).toEqual(['b@x.vn']);
  });
});
