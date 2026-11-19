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

async function setup() {
  const client = await reg('client', 'c@x.vn');
  const other = await reg('client', 'o@x.vn');
  const free = await reg('freelancer', 'f@x.vn');
  const job = (await http().post('/jobs').set(auth(client)).send({ title: 'Việc cũ', description: 'mô tả', skills: ['NestJS'] })).body;
  return { client, other, free, job };
}

describe('sửa việc', () => {
  it('chủ việc sửa được nội dung, ngân sách và kỹ năng khi việc còn mở', async () => {
    const s = await setup();
    const r = await http().put(`/jobs/${s.job.id}`).set(auth(s.client))
      .send({ title: 'Việc mới', description: 'mô tả mới', budgetMin: 1000, budgetMax: 5000, skills: ['Postgres', 'React'] });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ title: 'Việc mới', status: 'open' });
    expect(r.body.skills.sort()).toEqual(['Postgres', 'React']);
    expect((await http().put(`/jobs/${s.job.id}`).set(auth(s.client)).send({ title: 'x', description: 'y', budgetMin: 9, budgetMax: 1 })).status).toBe(400);
  });

  it('người khác không sửa được; việc đã đóng hoặc đã có hợp đồng không sửa được', async () => {
    const s = await setup();
    const body = { title: 'hack', description: 'hack' };
    expect((await http().put(`/jobs/${s.job.id}`).set(auth(s.other)).send(body)).status).toBe(403);
    expect((await http().put(`/jobs/${s.job.id}`).set(auth(s.free)).send(body)).status).toBe(403);
    expect((await http().put(`/jobs/${s.job.id}`).send(body)).status).toBe(401);
    expect((await db.query('SELECT title FROM jobs WHERE id=$1', [s.job.id])).rows[0].title).toBe('Việc cũ');
    await http().post(`/jobs/${s.job.id}/close`).set(auth(s.client));
    expect((await http().put(`/jobs/${s.job.id}`).set(auth(s.client)).send(body)).status).toBe(409);
  });
});

describe('hủy việc', () => {
  it('hủy việc mở: báo giá chờ xử lý bị từ chối, freelancer được thông báo, không gửi thêm báo giá được', async () => {
    const s = await setup();
    const p = (await http().post(`/jobs/${s.job.id}/proposals`).set(auth(s.free)).send({ coverLetter: 'tôi làm', bidAmount: 1000 })).body;
    expect((await http().post(`/jobs/${s.job.id}/cancel`).set(auth(s.other))).status).toBe(403);
    const r = await http().post(`/jobs/${s.job.id}/cancel`).set(auth(s.client));
    expect(r.status).toBe(201);
    expect(r.body.status).toBe('cancelled');
    expect((await db.query('SELECT status FROM proposals WHERE id=$1', [p.id])).rows[0].status).toBe('rejected');
    expect((await db.query(`SELECT 1 FROM outbox WHERE event_type='job.cancelled'`)).rowCount).toBe(1);
    expect((await http().post(`/jobs/${s.job.id}/proposals`).set(auth(await reg('freelancer', 'g@x.vn'))).send({ coverLetter: 'x', bidAmount: 1 })).status).toBe(400);
    expect((await http().post(`/jobs/${s.job.id}/cancel`).set(auth(s.client))).status).toBe(409);
  });

  it('không hủy được việc đã có hợp đồng', async () => {
    const s = await setup();
    const p = (await http().post(`/jobs/${s.job.id}/proposals`).set(auth(s.free)).send({ coverLetter: 'tôi làm', bidAmount: 1000 })).body;
    await http().post(`/proposals/${p.id}/accept`).set(auth(s.client)).send({ milestones: [{ title: 'M', amount: 1000 }] });
    expect((await http().post(`/jobs/${s.job.id}/cancel`).set(auth(s.client))).status).toBe(409);
    expect((await http().put(`/jobs/${s.job.id}`).set(auth(s.client)).send({ title: 'x', description: 'y' })).status).toBe(409);
  });
});
