import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db/db.module';
import { canApply, TRANSITIONS, MilestoneStatus } from '../src/contracts/milestone-machine';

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
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries RESTART IDENTITY CASCADE'); });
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

describe('máy trạng thái milestone', () => {
  it('mỗi hành động chỉ hợp lệ từ đúng một trạng thái', () => {
    const all: MilestoneStatus[] = ['pending', 'funded', 'submitted', 'approved', 'released', 'refunded', 'disputed'];
    for (const [action, t] of Object.entries(TRANSITIONS)) {
      for (const s of all) expect(canApply(action as keyof typeof TRANSITIONS, s)).toBe(s === t.from);
    }
  });
});

describe('hợp đồng và milestone (thanh toán giả lập)', () => {
  it('nhận proposal tạo hợp đồng, milestone, đổi trạng thái job và proposal', async () => {
    const { res, job } = await setup();
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('active');
    expect(res.body.milestones.map((m: any) => m.position)).toEqual([1, 2]);
    expect(res.body.platform_fee_bps).toBe(1000);
    expect((await db.query('SELECT status FROM jobs WHERE id=$1', [job.id])).rows[0].status).toBe('in_progress');
  });

  it('từ chối khi tổng milestone khác giá chào, và không đổi gì', async () => {
    const { res, prop } = await setup(1_000_000, [{ title: 'M1', amount: 1 }]);
    expect(res.status).toBe(400);
    expect((await db.query('SELECT status FROM proposals WHERE id=$1', [prop.id])).rows[0].status).toBe('submitted');
  });

  it('chỉ client của job mới nhận được proposal', async () => {
    const { prop, free } = await setup();
    const other = await reg('client', 'o@x.vn');
    expect((await http().post(`/proposals/${prop.id}/accept`).set(auth(other)).send({ milestones: [{ title: 'x', amount: 1 }] })).status).toBe(403);
    expect((await http().post(`/proposals/${prop.id}/accept`).set(auth(free)).send({ milestones: [{ title: 'x', amount: 1 }] })).status).toBe(403);
  });

  it('luồng đầy đủ: nạp, nộp, duyệt; sổ cái cân bằng và phí làm tròn xuống', async () => {
    const { client, free, res } = await setup();
    const [m1, m2] = res.body.milestones;
    expect((await http().post(`/milestones/${m1.id}/fund`).set(auth(client))).body.status).toBe('funded');
    expect(await balance('escrow')).toBe(400_001);
    expect((await http().post(`/milestones/${m1.id}/submit`).set(auth(free))).body.status).toBe('submitted');
    expect((await http().post(`/milestones/${m1.id}/approve`).set(auth(client))).body.status).toBe('released');
    // 400001 * 10% = 40000.1 -> phí 40000, freelancer 360001
    expect(await balance('platform_fee')).toBe(40_000);
    expect(await balance('freelancer')).toBe(360_001);
    expect(await balance('escrow')).toBe(0);
    expect(await ledgerSum()).toBe(0);
    for (const act of ['fund', 'submit', 'approve']) {
      await http().post(`/milestones/${m2.id}/${act}`).set(auth(act === 'submit' ? free : client));
    }
    const c = await http().get(`/contracts/${res.body.id}`).set(auth(client));
    expect(c.body.status).toBe('completed');
    expect(await ledgerSum()).toBe(0);
  });

  it('nạp tiền hai lần chỉ ghi sổ cái một lần', async () => {
    const { client, res } = await setup();
    const id = res.body.milestones[0].id;
    await http().post(`/milestones/${id}/fund`).set(auth(client));
    await http().post(`/milestones/${id}/fund`).set(auth(client)).set('Idempotency-Key', 'retry-1');
    expect(Number((await db.query('SELECT count(*) FROM ledger_entries')).rows[0].count)).toBe(2);
    expect(await balance('escrow')).toBe(400_001);
  });

  it('từ chối chuyển trạng thái sai thứ tự và sai người', async () => {
    const { client, free, res } = await setup();
    const id = res.body.milestones[0].id;
    expect((await http().post(`/milestones/${id}/submit`).set(auth(free))).status).toBe(409); // chưa nạp tiền
    expect((await http().post(`/milestones/${id}/approve`).set(auth(client))).status).toBe(409);
    expect((await http().post(`/milestones/${id}/fund`).set(auth(free))).status).toBe(403);
    await http().post(`/milestones/${id}/fund`).set(auth(client));
    expect((await http().post(`/milestones/${id}/submit`).set(auth(client))).status).toBe(403);
    expect(await balance('freelancer')).toBe(0);
  });

  it('người ngoài hợp đồng không xem được', async () => {
    const { res } = await setup();
    const other = await reg('client', 'o@x.vn');
    expect((await http().get(`/contracts/${res.body.id}`).set(auth(other))).status).toBe(403);
  });
});

describe('cờ payments.live', () => {
  it('bật PAYMENTS_LIVE khi chưa có nhà cung cấp thật thì ứng dụng không khởi động', async () => {
    process.env.PAYMENTS_LIVE = 'true';
    try {
      await expect(Test.createTestingModule({ imports: [AppModule] }).compile()).rejects.toThrow(/PAYMENTS_LIVE/);
    } finally { delete process.env.PAYMENTS_LIVE; }
  });
});
