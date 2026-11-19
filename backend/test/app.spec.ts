import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { LedgerService, splitFee } from '../src/payments/ledger.service';
import { PG } from '../src/db/db.module';

let app: INestApplication;
let db: Pool;
const reg = async (role: string, email: string) =>
  (await request(app.getHttpServer()).post('/auth/register')
    .send({ email, password: 'password123', role, fullName: email, countryCode: 'vn', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).body.token as string;

beforeAll(async () => {
  const m = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = m.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
  await db.query('TRUNCATE users, skills, ledger_entries RESTART IDENTITY CASCADE');
});
afterAll(async () => { await app.close(); await db.end(); });

describe('luồng chính', () => {
  let client: string, free: string, other: string, jobId: string;

  it('đăng ký, đăng nhập, từ chối email trùng', async () => {
    client = await reg('client', 'c@x.vn'); free = await reg('freelancer', 'f@x.vn'); other = await reg('freelancer', 'o@x.vn');
    expect(client).toBeTruthy();
    const dup = await request(app.getHttpServer()).post('/auth/register')
      .send({ email: 'c@x.vn', password: 'password123', role: 'client', fullName: 'a', countryCode: 'VN', acceptTerms: true, acceptPrivacy: true, confirmAge18: true });
    expect(dup.status).toBe(400);
    const bad = await request(app.getHttpServer()).post('/auth/login').send({ email: 'c@x.vn', password: 'sai' });
    expect(bad.status).toBe(401);
    const adm = await request(app.getHttpServer()).post('/auth/register')
      .send({ email: 'a@x.vn', password: 'password123', role: 'admin', fullName: 'a', countryCode: 'VN', acceptTerms: true, acceptPrivacy: true, confirmAge18: true });
    expect(adm.status).toBe(400); // không tự đăng ký admin
  });

  it('freelancer cập nhật hồ sơ và kỹ năng', async () => {
    const r = await request(app.getHttpServer()).put('/freelancers/me').set('Authorization', `Bearer ${free}`)
      .send({ headline: 'Backend dev', hourlyRate: 300000, skills: ['NestJS', 'PostgreSQL'] });
    expect(r.status).toBe(200);
    expect(r.body.skills).toEqual(['NestJS', 'PostgreSQL']);
    const forbidden = await request(app.getHttpServer()).put('/freelancers/me').set('Authorization', `Bearer ${client}`).send({ headline: 'x' });
    expect(forbidden.status).toBe(403);
  });

  it('client đăng job, tìm kiếm được', async () => {
    const r = await request(app.getHttpServer()).post('/jobs').set('Authorization', `Bearer ${client}`)
      .send({ title: 'Xây API NestJS', description: 'Cần dev backend', budgetMin: 1000000, budgetMax: 5000000, skills: ['NestJS'] });
    expect(r.status).toBe(201);
    jobId = r.body.id;
    expect((await request(app.getHttpServer()).get('/jobs?q=nestjs')).body.items).toHaveLength(1);
    expect((await request(app.getHttpServer()).get('/jobs?skill=NestJS')).body.items).toHaveLength(1);
    expect((await request(app.getHttpServer()).get('/jobs?q=java')).body.items).toHaveLength(0);
    const fr = await request(app.getHttpServer()).post('/jobs').set('Authorization', `Bearer ${free}`).send({ title: 't', description: 'd' });
    expect(fr.status).toBe(403);
  });

  it('proposal: một lần mỗi job; chỉ chủ job xem được', async () => {
    const p = () => request(app.getHttpServer()).post(`/jobs/${jobId}/proposals`).set('Authorization', `Bearer ${free}`)
      .send({ coverLetter: 'Tôi làm được', bidAmount: 2000000 });
    expect((await p()).status).toBe(201);
    expect((await p()).status).toBe(400);
    expect((await request(app.getHttpServer()).get(`/jobs/${jobId}/proposals`).set('Authorization', `Bearer ${client}`)).body).toHaveLength(1);
    expect((await request(app.getHttpServer()).get(`/jobs/${jobId}/proposals`).set('Authorization', `Bearer ${free}`)).status).toBe(403);
  });

  it('chat: luồng riêng (job, freelancer); người khác không đọc/ghi được', async () => {
    const fid = (await db.query(`SELECT id FROM users WHERE email='f@x.vn'`)).rows[0].id;
    const h = () => request(app.getHttpServer());
    const send = (t: string, body: object = {}) => h().post(`/jobs/${jobId}/messages`).set('Authorization', `Bearer ${t}`).send({ body: 'xin chào', ...body });
    expect((await send(client)).status).toBe(400); // chủ job phải chọn freelancer
    expect((await send(client, { freelancerId: fid })).status).toBe(201);
    expect((await send(free)).status).toBe(201);
    expect((await send(other)).status).toBe(403);
    expect((await h().get(`/jobs/${jobId}/messages`).set('Authorization', `Bearer ${other}`)).status).toBe(403);
    expect((await h().get(`/jobs/${jobId}/messages`).set('Authorization', `Bearer ${free}`)).body).toHaveLength(2);
    expect((await h().get(`/jobs/${jobId}/messages?freelancerId=${fid}`).set('Authorization', `Bearer ${client}`)).body).toHaveLength(2);
  });
});

describe('sổ cái', () => {
  it('splitFee: tổng luôn bằng amount, phí làm tròn xuống', () => {
    expect(splitFee(1000000, 1000)).toEqual({ fee: 100000, net: 900000 });
    expect(splitFee(999, 1000)).toEqual({ fee: 99, net: 900 });
    expect(() => splitFee(0, 1000)).toThrow();
    expect(() => splitFee(1.5, 1000)).toThrow();
  });

  it('nạp tiền và giải ngân cân bằng, gọi lại cùng key không nhân đôi', async () => {
    const ledger = app.get(LedgerService);
    const c = (await db.query(`SELECT id FROM users WHERE email='c@x.vn'`)).rows[0].id;
    const f = (await db.query(`SELECT id FROM users WHERE email='f@x.vn'`)).rows[0].id;
    // dựng hợp đồng + milestone tối thiểu
    const job = (await db.query(`SELECT id FROM jobs LIMIT 1`)).rows[0].id;
    const prop = (await db.query(`SELECT id FROM proposals LIMIT 1`)).rows[0].id;
    const ct = (await db.query(`INSERT INTO contracts(job_id,proposal_id,client_id,freelancer_id,currency,platform_fee_bps)
       VALUES($1,$2,$3,$4,'VND',1000) RETURNING id`, [job, prop, c, f])).rows[0].id;
    const ms = (await db.query(`INSERT INTO milestones(contract_id,position,title,amount) VALUES($1,1,'m1',1000000) RETURNING id`, [ct])).rows[0].id;

    expect(await ledger.fund('fund:' + ms, ms, c, 1000000, 'VND')).toBe(true);
    expect(await ledger.fund('fund:' + ms, ms, c, 1000000, 'VND')).toBe(false);
    expect(await ledger.release('rel:' + ms, ms, f, 1000000, 1000, 'VND')).toBe(true);
    expect(await ledger.release('rel:' + ms, ms, f, 1000000, 1000, 'VND')).toBe(false);

    const bal = Object.fromEntries((await db.query(
      `SELECT account, sum(amount)::int AS s FROM ledger_entries WHERE milestone_id=$1 GROUP BY account`, [ms])).rows.map((r) => [r.account, r.s]));
    expect(bal).toEqual({ client: -1000000, escrow: 0, freelancer: 900000, platform_fee: 100000 });
    const total = (await db.query(`SELECT sum(amount)::int AS s FROM ledger_entries`)).rows[0].s;
    expect(total).toBe(0);
  });
});
