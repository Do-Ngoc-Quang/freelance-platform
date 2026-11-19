import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db/db.module';

let app: INestApplication;
let db: Pool;
const http = () => request(app.getHttpServer());
const me = (t: string) => http().post('/jobs').set('Authorization', `Bearer ${t}`).send({ title: 't', description: 'd' });

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

const register = async (email = 'c@x.vn') =>
  (await http().post('/auth/register').send({ email, password: 'password123', role: 'client', fullName: 'C', countryCode: 'vn', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).body.token as string;

describe('mật khẩu Argon2id', () => {
  it('đăng ký lưu băm Argon2id', async () => {
    await register();
    const { rows } = await db.query('SELECT password_hash FROM users');
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
  });
  it('đăng nhập đúng được, sai mật khẩu bị từ chối', async () => {
    await register();
    expect((await http().post('/auth/login').send({ email: 'c@x.vn', password: 'password123' })).status).toBe(201);
    expect((await http().post('/auth/login').send({ email: 'c@x.vn', password: 'sai-mat-khau' })).status).toBe(401);
  });
  it('băm bcrypt cũ vẫn đăng nhập được và được nâng cấp lên Argon2id', async () => {
    await db.query(
      `INSERT INTO users(email,password_hash,role,full_name,country_code) VALUES('old@x.vn',$1,'client','Old','VN')`,
      [await bcrypt.hash('password123', 4)]);
    expect((await http().post('/auth/login').send({ email: 'old@x.vn', password: 'password123' })).status).toBe(201);
    const { rows } = await db.query(`SELECT password_hash FROM users WHERE email='old@x.vn'`);
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
  });
});

describe('phiên thu hồi được', () => {
  it('token dùng được cho tới khi đăng xuất, sau đó bị 401', async () => {
    const t = await register();
    expect((await me(t)).status).toBe(201);
    expect((await http().post('/auth/logout').set('Authorization', `Bearer ${t}`)).status).toBe(204);
    expect((await me(t)).status).toBe(401);
  });
  it('logout-all thu hồi mọi phiên của người dùng, không ảnh hưởng người khác', async () => {
    const a1 = await register('a@x.vn');
    const a2 = (await http().post('/auth/login').send({ email: 'a@x.vn', password: 'password123' })).body.token as string;
    const b = await register('b@x.vn');
    await http().post('/auth/logout-all').set('Authorization', `Bearer ${a1}`);
    expect((await me(a1)).status).toBe(401);
    expect((await me(a2)).status).toBe(401);
    expect((await me(b)).status).toBe(201);
  });
  it('phiên hết hạn hoặc người dùng bị khoá thì bị 401', async () => {
    const t = await register();
    await db.query(`UPDATE sessions SET expires_at = now() - interval '1 minute'`);
    expect((await me(t)).status).toBe(401);
    const t2 = (await http().post('/auth/login').send({ email: 'c@x.vn', password: 'password123' })).body.token as string;
    expect((await me(t2)).status).toBe(201);
    await db.query(`UPDATE users SET is_active = false`);
    expect((await me(t2)).status).toBe(401);
  });
});
