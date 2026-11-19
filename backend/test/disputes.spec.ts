import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';
import { splitFee } from '../src/payments';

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

async function funded(amount = 1_000_001) {
  const client = await reg('client', 'c@x.vn');
  const free = await reg('freelancer', 'f@x.vn');
  await reg('client', 'admin@x.vn');
  await db.query(`UPDATE users SET role='admin' WHERE email='admin@x.vn'`);
  const admin = (await http().post('/auth/login').send({ email: 'admin@x.vn', password: 'password123' })).body.token as string;
  const job = (await http().post('/jobs').set(auth(client)).send({ title: 'Job', description: 'd' })).body;
  const prop = (await http().post(`/jobs/${job.id}/proposals`).set(auth(free)).send({ coverLetter: 'hi', bidAmount: amount })).body;
  const ct = (await http().post(`/proposals/${prop.id}/accept`).set(auth(client)).send({ milestones: [{ title: 'M1', amount }] })).body;
  const mid = ct.milestones[0].id;
  await http().post(`/milestones/${mid}/fund`).set(auth(client));
  return { client, free, admin, mid, cid: ct.id, amount };
}
const bal = async (acc: string) => Number((await db.query('SELECT COALESCE(sum(amount),0) s FROM ledger_entries WHERE account=$1', [acc])).rows[0].s);
const total = async () => Number((await db.query('SELECT COALESCE(sum(amount),0) s FROM ledger_entries')).rows[0].s);
const REASON = 'Sản phẩm không đúng yêu cầu đã thoả thuận';

describe('tranh chấp', () => {
  it('chỉ bên hợp đồng mở được; milestone chưa nạp tiền thì không', async () => {
    const s = await funded();
    const other = await reg('freelancer', 'z@x.vn');
    expect((await http().post(`/milestones/${s.mid}/dispute`).set(auth(other)).send({ reason: REASON })).status).toBe(403);
    expect((await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.admin)).send({ reason: REASON })).status).toBe(403);
    const r = await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.client)).send({ reason: REASON });
    expect(r.status).toBe(201);
    expect((await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.free)).send({ reason: REASON })).status).toBe(409);
    expect((await db.query('SELECT status FROM contracts')).rows[0].status).toBe('disputed');
    expect((await db.query('SELECT status FROM milestones')).rows[0].status).toBe('disputed');
  });

  it('không duyệt/nộp được khi đang tranh chấp; người thường không phân xử được', async () => {
    const s = await funded();
    const d = (await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.client)).send({ reason: REASON })).body;
    expect((await http().post(`/milestones/${s.mid}/approve`).set(auth(s.client))).status).toBe(409);
    expect((await http().post(`/admin/disputes/${d.id}/resolve`).set(auth(s.client)).send({ outcome: 'client', note: 'xxxxxx' })).status).toBe(403);
  });

  it('hoàn toàn bộ cho client', async () => {
    const s = await funded(500_000);
    const d = (await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.free)).send({ reason: REASON })).body;
    const r = await http().post(`/admin/disputes/${d.id}/resolve`).set(auth(s.admin)).send({ outcome: 'client', note: 'Hoàn tiền' });
    expect(r.status).toBe(201);
    expect(r.body.status).toBe('resolved_client');
    expect(await bal('escrow')).toBe(0);
    expect(await bal('refund')).toBe(500_000);
    expect(await total()).toBe(0);
    expect((await db.query('SELECT status FROM milestones')).rows[0].status).toBe('refunded');
    expect((await db.query('SELECT status FROM contracts')).rows[0].status).toBe('completed');
    expect((await db.query(`SELECT 1 FROM audit_log WHERE action='dispute.resolved'`)).rowCount).toBe(1);
  });

  it('trả cho freelancer: phí nền tảng chỉ trên phần freelancer nhận', async () => {
    const s = await funded(1_000_000);
    const d = (await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.client)).send({ reason: REASON })).body;
    await http().post(`/admin/disputes/${d.id}/resolve`).set(auth(s.admin)).send({ outcome: 'freelancer', note: 'Đạt yêu cầu' });
    expect(await bal('freelancer')).toBe(900_000);
    expect(await bal('platform_fee')).toBe(100_000);
    expect(await bal('escrow')).toBe(0);
  });

  it('giải quyết hai lần không tạo thêm bút toán', async () => {
    const s = await funded(1_000_000);
    const d = (await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.client)).send({ reason: REASON })).body;
    const body = { outcome: 'split', freelancerAmount: 300_000, note: 'Chia 30/70' };
    expect((await http().post(`/admin/disputes/${d.id}/resolve`).set(auth(s.admin)).send(body)).status).toBe(201);
    const n = (await db.query('SELECT count(*) c FROM ledger_entries')).rows[0].c;
    expect((await http().post(`/admin/disputes/${d.id}/resolve`).set(auth(s.admin)).send(body)).status).toBe(409);
    expect((await db.query('SELECT count(*) c FROM ledger_entries')).rows[0].c).toBe(n);
  });

  it('split không hợp lệ bị từ chối và không ghi sổ', async () => {
    const s = await funded(1_000_000);
    const d = (await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.client)).send({ reason: REASON })).body;
    for (const freelancerAmount of [undefined, 1_000_000, 2_000_000])
      expect((await http().post(`/admin/disputes/${d.id}/resolve`).set(auth(s.admin)).send({ outcome: 'split', freelancerAmount, note: 'xxxxxx' })).status).toBe(400);
    expect(await bal('refund')).toBe(0);
  });

  it('thuộc tính: với số tiền và tỉ lệ chia ngẫu nhiên, sổ cái luôn cân bằng và escrow về 0', async () => {
    let seed = 12345; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return 1 + (seed % n); };
    for (let i = 0; i < 8; i++) {
      await db.query('TRUNCATE users, skills, ledger_entries, outbox RESTART IDENTITY CASCADE');
      const amount = 10 + rnd(5_000_000);
      const s = await funded(amount);
      const d = (await http().post(`/milestones/${s.mid}/dispute`).set(auth(s.client)).send({ reason: REASON })).body;
      const f = 1 + (rnd(amount - 1) % (amount - 1));
      const r = await http().post(`/admin/disputes/${d.id}/resolve`).set(auth(s.admin)).send({ outcome: 'split', freelancerAmount: f, note: 'ngẫu nhiên' });
      expect(r.status).toBe(201);
      expect(await total()).toBe(0);
      expect(await bal('escrow')).toBe(0);
      const { fee, net } = splitFee(f, 1000);
      expect(await bal('freelancer')).toBe(net);
      expect(await bal('platform_fee')).toBe(fee);
      expect(await bal('refund')).toBe(amount - f);
    }
  });
});
