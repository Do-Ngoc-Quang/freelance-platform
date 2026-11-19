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

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

async function freelancer(email: string) {
  const t = await reg('freelancer', email);
  await http().put('/freelancers/me').set(auth(t)).send({ headline: 'Dev' });
  const id = (await db.query('SELECT id FROM users WHERE email=$1', [email])).rows[0].id as string;
  return { t, id };
}

describe('portfolio freelancer', () => {
  it('thêm, sửa, xoá và hiển thị công khai trên hồ sơ', async () => {
    const f = await freelancer('f@x.vn');
    const add = await http().post('/freelancers/me/portfolio').set(auth(f.t)).send({ title: 'Web bán hàng', description: 'Next.js' });
    expect(add.status).toBe(201);
    expect((await http().get(`/freelancers/${f.id}`)).body.portfolio).toHaveLength(1);
    const upd = await http().put(`/freelancers/me/portfolio/${add.body.id}`).set(auth(f.t)).send({ title: 'Web bán hàng v2' });
    expect(upd.body.title).toBe('Web bán hàng v2');
    expect((await http().delete(`/freelancers/me/portfolio/${add.body.id}`).set(auth(f.t))).status).toBe(204);
    expect((await http().get(`/freelancers/${f.id}`)).body.portfolio).toHaveLength(0);
  });

  it('chỉ freelancer được thêm; người khác không sửa/xoá được mục của người khác', async () => {
    const f = await freelancer('f@x.vn');
    const other = await freelancer('g@x.vn');
    const client = await reg('client', 'c@x.vn');
    expect((await http().post('/freelancers/me/portfolio').set(auth(client)).send({ title: 'x' })).status).toBe(403);
    expect((await http().post('/freelancers/me/portfolio')).status).toBe(401);
    const item = (await http().post('/freelancers/me/portfolio').set(auth(f.t)).send({ title: 'A' })).body;
    expect((await http().put(`/freelancers/me/portfolio/${item.id}`).set(auth(other.t)).send({ title: 'hack' })).status).toBe(404);
    expect((await http().delete(`/freelancers/me/portfolio/${item.id}`).set(auth(other.t))).status).toBe(404);
    expect((await db.query('SELECT title FROM portfolio_items WHERE id=$1', [item.id])).rows[0].title).toBe('A');
  });

  it('kiểm tra đầu vào và giới hạn 20 mục', async () => {
    const f = await freelancer('f@x.vn');
    expect((await http().post('/freelancers/me/portfolio').set(auth(f.t)).send({ title: '' })).status).toBe(400);
    for (let i = 0; i < 20; i++) await http().post('/freelancers/me/portfolio').set(auth(f.t)).send({ title: `P${i}` });
    expect((await http().post('/freelancers/me/portfolio').set(auth(f.t)).send({ title: 'thừa' })).status).toBe(400);
  });
});
