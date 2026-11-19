import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import * as argon2 from 'argon2';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';

let app: INestApplication;
let db: Pool;
const http = () => request(app.getHttpServer());
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const reg = async (role: string, email: string) =>
  (await http().post('/auth/register').send({ email, password: 'password123', role, fullName: email, countryCode: 'vn', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).body.token as string;
const uid = async (email: string) => (await db.query('SELECT id FROM users WHERE email=$1', [email])).rows[0].id as string;

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

async function admin() {
  await db.query(`INSERT INTO users(email,password_hash,role,full_name,country_code) VALUES('admin@x.vn',$1,'admin','Admin','VN')`, [await argon2.hash('password123')]);
  return (await http().post('/auth/login').send({ email: 'admin@x.vn', password: 'password123' })).body.token as string;
}

describe('báo cáo vi phạm', () => {
  it('báo job/người dùng/tin nhắn; chỉ một lần; không tự báo; không dò được tin nhắn người khác', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn'); const o = await reg('freelancer', 'o@x.vn');
    const job = (await http().post('/jobs').set(auth(c)).send({ title: 'Job', description: 'd' })).body;
    await http().post(`/jobs/${job.id}/proposals`).set(auth(f)).send({ coverLetter: 'hi', bidAmount: 1000 });
    const msg = (await http().post(`/jobs/${job.id}/messages`).set(auth(f)).send({ body: 'liên hệ zalo ngoài nền tảng nhé' })).body;
    const rep = (b: object, t = c) => http().post('/reports').set(auth(t)).send(b);

    expect((await rep({ targetType: 'message', targetId: String(msg.id), reason: 'off_platform' })).status).toBe(201);
    expect((await rep({ targetType: 'message', targetId: String(msg.id), reason: 'off_platform' })).status).toBe(409);
    expect((await rep({ targetType: 'message', targetId: String(msg.id), reason: 'spam' }, o)).status).toBe(404); // người ngoài luồng
    expect((await rep({ targetType: 'message', targetId: String(msg.id), reason: 'spam' }, f)).status).toBe(400); // tin của chính mình
    expect((await rep({ targetType: 'job', targetId: job.id, reason: 'fraud' }, c)).status).toBe(400); // job của chính mình
    expect((await rep({ targetType: 'job', targetId: job.id, reason: 'fraud' }, f)).status).toBe(201);
    expect((await rep({ targetType: 'user', targetId: await uid('f@x.vn'), reason: 'abuse' })).status).toBe(201);
    expect((await rep({ targetType: 'user', targetId: await uid('c@x.vn'), reason: 'abuse' })).status).toBe(400);
    expect((await rep({ targetType: 'job', targetId: job.id, reason: 'khac' })).status).toBe(400);
    expect((await http().post('/reports').send({})).status).toBe(401);
  });

  it('hàng đợi admin: chỉ admin xem/xử lý; xử lý một lần; có audit', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    await http().post('/reports').set(auth(c)).send({ targetType: 'user', targetId: await uid('f@x.vn'), reason: 'fraud', detail: 'nghi lừa đảo' });
    const a = await admin();
    expect((await http().get('/admin/reports').set(auth(c))).status).toBe(403);
    const q = await http().get('/admin/reports').set(auth(a));
    expect(q.body).toHaveLength(1);
    expect(q.body[0].report_count).toBe(1);
    const id = q.body[0].id;
    expect((await http().post(`/admin/reports/${id}/resolve`).set(auth(f)).send({ status: 'resolved', note: 'ok ok' })).status).toBe(403);
    expect((await http().post(`/admin/reports/${id}/resolve`).set(auth(a)).send({ status: 'resolved', note: 'đã nhắc nhở' })).status).toBe(200);
    expect((await http().post(`/admin/reports/${id}/resolve`).set(auth(a)).send({ status: 'dismissed', note: 'lần hai' })).status).toBe(409);
    expect((await http().get('/admin/reports').set(auth(a))).body).toHaveLength(0);
    expect((await http().get('/admin/reports?status=resolved').set(auth(a))).body).toHaveLength(1);
    expect((await db.query(`SELECT 1 FROM audit_log WHERE action='report.resolved'`)).rowCount).toBe(1);
  });
});

describe('admin khóa/mở khóa người dùng', () => {
  it('người bị khóa không đăng nhập và token cũ hết hiệu lực ngay; mở khóa dùng lại được; có audit', async () => {
    const f = await reg('freelancer', 'f@x.vn');
    const id = await uid('f@x.vn');
    const a = await admin();
    expect((await http().get('/notifications').set(auth(f))).status).toBe(200);
    expect((await http().post(`/admin/users/${id}/lock`).set(auth(f)).send({ reason: 'thử khóa' })).status).toBe(403);
    expect((await http().post(`/admin/users/${id}/lock`).set(auth(a)).send({ reason: 'ko' })).status).toBe(400); // lý do quá ngắn
    expect((await http().post(`/admin/users/${id}/lock`).set(auth(a)).send({ reason: 'lừa đảo nhiều lần' })).status).toBe(200);
    expect((await http().get('/notifications').set(auth(f))).status).toBe(401); // token cũ vô hiệu
    expect((await http().post('/auth/login').send({ email: 'f@x.vn', password: 'password123' })).status).toBe(401);
    expect((await http().post(`/admin/users/${id}/lock`).set(auth(a)).send({ reason: 'lần hai nè' })).status).toBe(409);
    expect((await http().post(`/admin/users/${id}/unlock`).set(auth(a)).send({ reason: 'khiếu nại đúng' })).status).toBe(200);
    expect((await http().post('/auth/login').send({ email: 'f@x.vn', password: 'password123' })).status).toBe(201);
    expect((await db.query(`SELECT action FROM audit_log WHERE entity='user' AND action LIKE 'user.%' ORDER BY id`)).rows.map((r) => r.action)).toEqual(['user.locked', 'user.unlocked']);
  });
  it('không khóa admin hoặc chính mình', async () => {
    const a = await admin();
    const aid = await uid('admin@x.vn');
    expect((await http().post(`/admin/users/${aid}/lock`).set(auth(a)).send({ reason: 'tự khóa thử' })).status).toBe(400);
    await db.query(`INSERT INTO users(email,password_hash,role,full_name,country_code) VALUES('a2@x.vn','x','admin','A2','VN')`);
    expect((await http().post(`/admin/users/${await uid('a2@x.vn')}/lock`).set(auth(a)).send({ reason: 'khóa admin khác' })).status).toBe(403);
  });
});

describe('xác minh danh tính (KYC giả lập)', () => {
  it('none → pending → verified/rejected; chỉ admin quyết định; làm lại sau khi bị từ chối; hiện dấu đã xác minh', async () => {
    const f = await reg('freelancer', 'f@x.vn'); const c = await reg('client', 'c@x.vn');
    const id = await uid('f@x.vn');
    const a = await admin();
    await http().put('/freelancers/me').set(auth(f)).send({ headline: 'Dev' });
    expect((await http().get('/kyc').set(auth(f))).body).toEqual({ status: 'none' });
    expect((await http().post('/kyc/start').set(auth(c))).status).toBe(403); // chỉ freelancer
    expect((await http().post(`/admin/kyc/${id}/decision`).set(auth(a)).send({ approved: true, note: 'sớm quá' })).status).toBe(409); // chưa pending
    const s = await http().post('/kyc/start').set(auth(f));
    expect(s.body.status).toBe('pending'); expect(s.body.sessionRef).toMatch(/^sim_kyc_/);
    expect((await http().post('/kyc/start').set(auth(f))).status).toBe(409);
    expect((await http().post(`/admin/kyc/${id}/decision`).set(auth(f)).send({ approved: true, note: 'tự duyệt' })).status).toBe(403);
    expect((await http().post(`/admin/kyc/${id}/decision`).set(auth(a)).send({ approved: false, note: 'ảnh mờ' })).body.status).toBe('rejected');
    expect((await http().get(`/freelancers/${id}`)).body.verified).toBe(false);
    expect((await http().post('/kyc/start').set(auth(f))).status).toBe(200); // được làm lại
    expect((await http().post(`/admin/kyc/${id}/decision`).set(auth(a)).send({ approved: true, note: 'hợp lệ' })).body.status).toBe('verified');
    expect((await http().get(`/freelancers/${id}`)).body.verified).toBe(true);
    expect((await http().post('/kyc/start').set(auth(f))).status).toBe(409);
    expect((await db.query(`SELECT action FROM audit_log WHERE action LIKE 'kyc.%' ORDER BY id`)).rows.map((r) => r.action))
      .toEqual(['kyc.started', 'kyc.rejected', 'kyc.started', 'kyc.verified']);
    expect((await db.query(`SELECT 1 FROM outbox WHERE event_type='kyc.decided'`)).rowCount).toBe(2);
  });
});
