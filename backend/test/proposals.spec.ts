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


let jobId: string; let client: string; let free: string; let other: string;
beforeEach(async () => {
  client = await reg('client', 'c@x.vn'); free = await reg('freelancer', 'f@x.vn'); other = await reg('freelancer', 'o@x.vn');
  jobId = (await http().post('/jobs').set(auth(client)).send({ title: 'Job', description: 'd' })).body.id;
});

describe('báo giá', () => {
  it('freelancer rút được báo giá của mình, client được thông báo, gửi lại được; người khác/đã xử lý thì không', async () => {
    const http = () => request(app.getHttpServer());
    const post = (path: string, t: string, body?: object) => http().post(path).set('Authorization', `Bearer ${t}`).send(body ?? {});
    const prop = (await post(`/jobs/${jobId}/proposals`, free, { coverLetter: 'bản 1', bidAmount: 1000000 })).body;
    expect((await post(`/proposals/${prop.id}/withdraw`, other)).status).toBe(404);
    expect((await post(`/proposals/${prop.id}/withdraw`, client)).status).toBe(403);
    const w = await post(`/proposals/${prop.id}/withdraw`, free);
    expect(w.status).toBe(201);
    expect(w.body.status).toBe('withdrawn');
    expect((await post(`/proposals/${prop.id}/withdraw`, free)).status).toBe(409);
    expect((await post(`/proposals/${prop.id}/shortlist`, client)).status).toBe(403); // client không xử lý được báo giá đã rút
    expect((await db.query(`SELECT 1 FROM outbox WHERE event_type='proposal.withdrawn'`)).rowCount).toBe(1);
    const again = await post(`/jobs/${jobId}/proposals`, free, { coverLetter: 'bản 2', bidAmount: 900000 });
    expect(again.status).toBe(201);
    expect(again.body.id).toBe(prop.id);
    expect(again.body.status).toBe('submitted');
    expect((await post(`/jobs/${jobId}/proposals`, free, { coverLetter: 'bản 3', bidAmount: 800000 })).status).toBe(400);
    await post(`/proposals/${prop.id}/reject`, client);
    expect((await post(`/proposals/${prop.id}/withdraw`, free)).status).toBe(409);
  });
});
