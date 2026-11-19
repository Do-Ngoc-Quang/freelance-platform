import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';
import { OutboxWorker } from '../src/notifications/notifications.module';

let app: INestApplication;
let db: Pool;
const http = () => request(app.getHttpServer());
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const reg = async (role: string, email: string) =>
  (await http().post('/auth/register').send({ email, password: 'password123', role, fullName: email, countryCode: 'vn', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).body.token as string;
const admin = async () => {
  await reg('client', 'a@x.vn');
  await db.query(`UPDATE users SET role='admin' WHERE email='a@x.vn'`);
  return (await http().post('/auth/login').send({ email: 'a@x.vn', password: 'password123' })).body.token as string;
};

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, ledger_entries, outbox, fee_promos RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

let n = 0;
async function deal(promoCode?: string, client?: string) {
  client = client ?? await reg('client', 'c@x.vn');
  const free = await reg('freelancer', `f${++n}@x.vn`);
  const job = (await http().post('/jobs').set(auth(client)).send({ title: 'Job', description: 'd' })).body;
  const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: 10_001 })).body;
  const res = await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones: [{ title: 'M', amount: 10_001 }], promoCode });
  return { client, free, res, ct: res.body };
}
const ledgerSum = async () => Number((await db.query('SELECT COALESCE(sum(amount),0) AS s FROM ledger_entries')).rows[0].s);

describe('mã giảm phí', () => {
  it('chỉ admin tạo; áp dụng giảm phí vào hợp đồng; sổ cái luôn cân bằng', async () => {
    const a = await admin();
    const c = await reg('client', 'c@x.vn');
    expect((await http().post('/admin/fee-promos').set(auth(c)).send({ code: 'HELLO', discountBps: 500 })).status).toBe(403);
    expect((await http().post('/admin/fee-promos').set(auth(a)).send({ code: 'hello', discountBps: 500 })).status).toBe(201);
    expect((await http().post('/admin/fee-promos').set(auth(a)).send({ code: 'HELLO', discountBps: 500 })).status).toBe(409);
    expect((await http().post('/admin/fee-promos').set(auth(a)).send({ code: 'BAD', discountBps: 9000 })).status).toBe(400);
    const { res, free, client } = await deal('hello', c);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ platform_fee_bps: 500, promo_code: 'HELLO' }); // 1000 - 500
    const mid = res.body.milestones[0].id;
    await http().post(`/milestones/${mid}/fund`).set(auth(client));
    await http().post(`/milestones/${mid}/submit`).set(auth(free));
    await http().post(`/milestones/${mid}/approve`).set(auth(client));
    const fee = Number((await db.query(`SELECT sum(amount) s FROM ledger_entries WHERE account='platform_fee'`)).rows[0].s);
    expect(fee).toBe(Math.floor(10_001 * 500 / 10_000));
    expect(await ledgerSum()).toBe(0);
    expect((await http().get('/admin/fee-promos').set(auth(a))).body.items[0].used_count).toBe(1);
  });

  it('mã sai/hết hạn/hết lượt/không phải hợp đồng đầu → 400 và không tạo hợp đồng, không tốn lượt', async () => {
    const a = await admin();
    await http().post('/admin/fee-promos').set(auth(a)).send({ code: 'ONCE', discountBps: 300, maxUses: 1 });
    await http().post('/admin/fee-promos').set(auth(a)).send({ code: 'OLD', discountBps: 300 });
    await db.query(`UPDATE fee_promos SET expires_at = now() - interval '1 day' WHERE code='OLD'`);
    const c = await reg('client', 'c@x.vn');
    expect((await deal('NOPE', c)).res.status).toBe(400);
    expect((await db.query('SELECT 1 FROM contracts')).rowCount).toBe(0);
    expect((await db.query(`SELECT status FROM jobs`)).rows.every((r) => r.status === 'open')).toBe(true);
    expect((await deal('OLD', c)).res.status).toBe(400);
    expect((await deal('ONCE', c)).res.status).toBe(201);
    // hợp đồng thứ hai của cùng khách: mã "lần đầu" bị từ chối (và đã hết lượt)
    const job2 = (await http().post('/jobs').set(auth(c)).send({ title: 'J2', description: 'd' })).body;
    const f2 = await reg('freelancer', 'f2@x.vn');
    const p2 = (await http().post(`/jobs/${job2.id}/proposals`).set(auth(f2)).send({ coverLetter: 'hi', bidAmount: 1000 })).body;
    expect((await http().post(`/proposals/${p2.id}/accept`).set(auth(c)).send({ milestones: [{ title: 'M', amount: 1000 }], promoCode: 'ONCE' })).status).toBe(400);
    expect(Number((await db.query(`SELECT used_count FROM fee_promos WHERE code='ONCE'`)).rows[0].used_count)).toBe(1);
  });

  it('giảm vượt phí cơ bản thì phí về 0, không âm', async () => {
    const a = await admin();
    await http().post('/admin/fee-promos').set(auth(a)).send({ code: 'FREE', discountBps: 5000 });
    const { res } = await deal('FREE');
    expect(res.body.platform_fee_bps).toBe(0);
  });
});

describe('dòng thời gian và biên nhận', () => {
  it('timeline có tiến độ theo tiền và sự kiện; biên nhận khớp sổ cái; người ngoài bị chặn', async () => {
    const { res, free, client } = await deal();
    const cid = res.body.id; const mid = res.body.milestones[0].id;
    await http().post(`/milestones/${mid}/fund`).set(auth(client));
    await http().post(`/milestones/${mid}/submit`).set(auth(free));
    let t = (await http().get(`/contracts/${cid}/timeline`).set(auth(free))).body;
    expect(t.progress).toMatchObject({ total: 10_001, released: 0, funded: 10_001, percent: 0 });
    await http().post(`/milestones/${mid}/approve`).set(auth(client));
    t = (await http().get(`/contracts/${cid}/timeline`).set(auth(client))).body;
    expect(t.progress).toMatchObject({ released: 10_001, percent: 100, done: 1 });
    expect(t.events.map((e: any) => e.type)).toEqual(['contract.created', 'milestone.funded', 'milestone.submitted', 'milestone.released']);
    const stranger = await reg('client', 's@x.vn');
    expect((await http().get(`/contracts/${cid}/timeline`).set(auth(stranger))).status).toBe(403);
    expect((await http().get(`/milestones/${mid}/receipts`).set(auth(stranger))).status).toBe(403);
    const r = (await http().get(`/milestones/${mid}/receipts`).set(auth(free))).body.receipts;
    expect(r.map((x: any) => x.kind)).toEqual(['fund', 'release']);
    expect(r[0].gross).toBe(10_001);
    expect(r[1]).toMatchObject({ gross: 10_001, feeBps: 1000 });
    expect(r[1].fee + r[1].net).toBe(r[1].gross); // phí + phần freelancer = tổng
    expect(r[1].fee).toBe(Math.floor(10_001 * 0.1));
  });

  it('hủy hợp đồng tạo biên nhận hoàn tiền', async () => {
    const { res, client } = await deal();
    const mid = res.body.milestones[0].id;
    await http().post(`/milestones/${mid}/fund`).set(auth(client));
    await http().post(`/contracts/${res.body.id}/cancel`).set(auth(client));
    const r = (await http().get(`/milestones/${mid}/receipts`).set(auth(client))).body.receipts;
    expect(r.map((x: any) => x.kind)).toEqual(['fund', 'refund']);
    expect(r[1].refunded).toBe(10_001);
    expect(await ledgerSum()).toBe(0);
    await app.get(OutboxWorker).runOnce();
  });
});
