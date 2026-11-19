import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';
import { FakeMailer, MAILER, OutboxWorker } from '../src/notifications';

let app: INestApplication;
let db: Pool;
let mailer: FakeMailer;
const http = () => request(app.getHttpServer());
const reg = (email: string) => ({ email, password: 'password123', role: 'client', fullName: 'A', countryCode: 'VN',
  acceptTerms: true, acceptPrivacy: true, confirmAge18: true });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
  mailer = app.get(MAILER);
});
beforeEach(async () => { mailer.sent.length = 0; await db.query('TRUNCATE users, skills, outbox RESTART IDENTITY CASCADE'); await db.query('TRUNCATE login_failures'); });
afterAll(async () => { await app.close(); await db.end(); });

describe('giới hạn tốc độ đăng nhập', () => {
  it('khoá sau 5 lần sai, kể cả khi sau đó nhập đúng; đăng nhập đúng trước đó xoá bộ đếm', async () => {
    await http().post('/auth/register').send(reg('a@x.vn'));
    for (let i = 0; i < 4; i++) expect((await http().post('/auth/login').send({ email: 'a@x.vn', password: 'sai-sai-sai' })).status).toBe(401);
    expect((await http().post('/auth/login').send({ email: 'a@x.vn', password: 'password123' })).status).toBe(201); // xoá bộ đếm
    for (let i = 0; i < 5; i++) await http().post('/auth/login').send({ email: 'a@x.vn', password: 'sai-sai-sai' });
    expect((await http().post('/auth/login').send({ email: 'a@x.vn', password: 'password123' })).status).toBe(429);
  });
});

describe('đổi mật khẩu', () => {
  it('cần mật khẩu hiện tại; thu hồi phiên khác, giữ phiên hiện tại', async () => {
    const t1 = (await http().post('/auth/register').send(reg('a@x.vn'))).body.token;
    const t2 = (await http().post('/auth/login').send({ email: 'a@x.vn', password: 'password123' })).body.token;
    expect((await http().post('/auth/change-password').set(auth(t1)).send({ currentPassword: 'sai', newPassword: 'matkhaumoi1' })).status).toBe(401);
    expect((await http().post('/auth/change-password').set(auth(t1)).send({ currentPassword: 'password123', newPassword: 'matkhaumoi1' })).status).toBe(204);
    expect((await http().get('/me/consents').set(auth(t1))).status).toBe(200);
    expect((await http().get('/me/consents').set(auth(t2))).status).toBe(401);
    expect((await http().post('/auth/login').send({ email: 'a@x.vn', password: 'matkhaumoi1' })).status).toBe(201);
  });
});

describe('quên mật khẩu', () => {
  it('email không tồn tại: vẫn 204, không gửi thư (không lộ tài khoản)', async () => {
    expect((await http().post('/auth/forgot-password').send({ email: 'khong@x.vn' })).status).toBe(204);
    expect(mailer.sent).toHaveLength(0);
  });

  it('mã dùng một lần, đặt lại thu hồi mọi phiên, DB chỉ lưu băm', async () => {
    const t = (await http().post('/auth/register').send(reg('a@x.vn'))).body.token;
    expect((await http().post('/auth/forgot-password').send({ email: 'a@x.vn' })).status).toBe(204);
    const token = mailer.sent[0].data!.token as string;
    expect((await db.query('SELECT token_hash FROM password_resets')).rows[0].token_hash).not.toContain(token);
    expect((await http().post('/auth/reset-password').send({ token, newPassword: 'matkhaumoi1' })).status).toBe(204);
    expect((await http().post('/auth/reset-password').send({ token, newPassword: 'khac-nua-12' })).status).toBe(400);
    expect((await http().get('/me/consents').set(auth(t))).status).toBe(401);
    expect((await http().post('/auth/login').send({ email: 'a@x.vn', password: 'matkhaumoi1' })).status).toBe(201);
  });

  it('mã hết hạn bị từ chối', async () => {
    await http().post('/auth/register').send(reg('a@x.vn'));
    await http().post('/auth/forgot-password').send({ email: 'a@x.vn' });
    await db.query(`UPDATE password_resets SET expires_at = now() - interval '1 minute'`);
    const token = mailer.sent[0].data!.token as string;
    expect((await http().post('/auth/reset-password').send({ token, newPassword: 'matkhaumoi1' })).status).toBe(400);
  });
});

describe('worker outbox', () => {
  it('phát sự kiện, gửi thư giả lập, idempotent khi chạy lại', async () => {
    const t = (await http().post('/auth/register').send(reg('c@x.vn'))).body.token;
    await http().post('/jobs').set(auth(t)).send({ title: 'Job', description: 'mô tả' });
    const w = app.get(OutboxWorker);
    expect(await w.runOnce()).toBe(1);
    expect(mailer.sent.map((m) => m.template)).toEqual(['job.created']);
    expect(await w.runOnce()).toBe(0);
    expect(mailer.sent).toHaveLength(1);
    // gửi lại cùng khoá không tạo thư mới
    await mailer.send({ ...mailer.sent[0] });
    expect(mailer.sent).toHaveLength(1);
  });
});
