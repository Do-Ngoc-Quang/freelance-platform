import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db/db.module';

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

async function setup(bid = 1_000_001, milestones = [{ title: 'M1', amount: 400_001 }, { title: 'M2', amount: 600_000 }]) {
  const client = await reg('client', 'c@x.vn');
  const free = await reg('freelancer', 'f@x.vn');
  const job = (await http().post('/jobs').set(auth(client)).send({ title: 'Job', description: 'd' })).body;
  const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: bid })).body;
  const res = await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones });
  return { client, free, job, prop, res };
}
const ledgerSum = async () => Number((await db.query('SELECT COALESCE(sum(amount),0) AS s FROM ledger_entries')).rows[0].s);
const balance = async (acc: string) => Number((await db.query('SELECT COALESCE(sum(amount),0) AS s FROM ledger_entries WHERE account=$1', [acc])).rows[0].s);


const M = async (contractId: string) => (await db.query('SELECT * FROM milestones WHERE contract_id=$1 ORDER BY position', [contractId])).rows;
const step = async (path: string, t: string, body: object = {}) => http().post(path).set(auth(t)).send(body);

describe('yêu cầu chỉnh sửa milestone', () => {
  it('submitted → funded kèm ghi chú, báo freelancer, giới hạn 3 lần, sổ cái không đổi', async () => {
    const { client, free, res } = await setup();
    const m = res.body.milestones[0].id;
    await step(`/milestones/${m}/fund`, client); await step(`/milestones/${m}/submit`, free);
    const before = await balance('escrow');
    expect((await step(`/milestones/${m}/request-changes`, client, { note: 'ok' })).status).toBe(400); // ghi chú quá ngắn
    expect((await step(`/milestones/${m}/request-changes`, free, { note: 'sửa lại logo' })).status).toBe(403);
    for (let i = 1; i <= 3; i++) {
      const r = await step(`/milestones/${m}/request-changes`, client, { note: `lần ${i}: sửa lại logo` });
      expect(r.status).toBe(201); expect(r.body.status).toBe('funded'); expect(r.body.revision_count).toBe(i);
      await step(`/milestones/${m}/submit`, free);
    }
    const over = await step(`/milestones/${m}/request-changes`, client, { note: 'lần 4 sửa nữa' });
    expect(over.status).toBe(409);
    expect(await balance('escrow')).toBe(before);
    expect(await ledgerSum()).toBe(0);
    expect((await db.query(`SELECT 1 FROM outbox WHERE event_type='milestone.changes_requested'`)).rowCount).toBe(3);
    expect((await step(`/milestones/${m}/approve`, client)).body.status).toBe('released'); // vẫn duyệt được
  });
  it('không yêu cầu chỉnh sửa khi chưa nộp', async () => {
    const { client, res } = await setup();
    const m = res.body.milestones[0].id;
    await step(`/milestones/${m}/fund`, client);
    expect((await step(`/milestones/${m}/request-changes`, client, { note: 'sửa lại nhé' })).status).toBe(409);
  });
});

describe('hủy hợp đồng', () => {
  it('hoàn milestone đã nạp chưa giải ngân, giữ milestone đã giải ngân, sổ cái cân bằng, có audit', async () => {
    const { client, free, res } = await setup();
    const [m1, m2] = res.body.milestones.map((x: any) => x.id);
    await step(`/milestones/${m1}/fund`, client); await step(`/milestones/${m1}/submit`, free); await step(`/milestones/${m1}/approve`, client);
    await step(`/milestones/${m2}/fund`, client);
    const r = await step(`/contracts/${res.body.id}/cancel`, client);
    expect(r.status).toBe(201);
    expect(r.body.status).toBe('cancelled');
    expect(r.body.milestones.map((x: any) => x.status)).toEqual(['released', 'refunded']);
    expect(await ledgerSum()).toBe(0);
    expect(await balance('refund')).toBe(600_000);
    expect(await balance('escrow')).toBe(0);
    expect((await db.query(`SELECT 1 FROM audit_log WHERE action='contract.cancelled'`)).rowCount).toBe(1);
    expect((await step(`/contracts/${res.body.id}/cancel`, client)).status).toBe(409); // không hủy hai lần
    expect(await balance('refund')).toBe(600_000);
    expect((await step(`/milestones/${m2}/fund`, client)).status).toBe(409); // hợp đồng đã hủy
    expect((await M(res.body.id))[1].status).toBe('refunded');
  });
  it('freelancer cũng hủy được; người ngoài thì không; chặn khi có bài đang chờ duyệt', async () => {
    const { client, free, res } = await setup();
    const m1 = res.body.milestones[0].id;
    const outsider = await reg('client', 'o@x.vn');
    expect((await step(`/contracts/${res.body.id}/cancel`, outsider)).status).toBe(403);
    await step(`/milestones/${m1}/fund`, client); await step(`/milestones/${m1}/submit`, free);
    expect((await step(`/contracts/${res.body.id}/cancel`, free)).status).toBe(409);
    await step(`/milestones/${m1}/request-changes`, client, { note: 'chưa đạt yêu cầu' });
    expect((await step(`/contracts/${res.body.id}/cancel`, free)).status).toBe(201);
    expect(await balance('refund')).toBe(400_001);
    expect(await ledgerSum()).toBe(0);
  });
});
