import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db';
import { FakeMailer, MAILER } from '../src/notifications';

let app: INestApplication;
let db: Pool;
const http = () => request(app.getHttpServer());
const body = (email: string, extra = {}) => ({ email, password: 'password123', role: 'client', fullName: 'Nguyen A', countryCode: 'VN',
  acceptTerms: true, acceptPrivacy: true, confirmAge18: true, ...extra });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  db = app.get(PG);
});
beforeEach(async () => { await db.query('TRUNCATE users, skills, outbox, login_failures RESTART IDENTITY CASCADE'); });
afterAll(async () => { await app.close(); await db.end(); });

describe('đồng ý khi đăng ký', () => {
  it.each(['acceptTerms', 'acceptPrivacy', 'confirmAge18'])('từ chối khi thiếu %s', async (k) => {
    expect((await http().post('/auth/register').send(body('a@x.vn', { [k]: false }))).status).toBe(400);
  });

  it('ghi đồng ý theo phiên bản; tiếp thị tách riêng, mặc định tắt, chỉ thêm bản ghi', async () => {
    const t = (await http().post('/auth/register').send(body('a@x.vn'))).body.token;
    const c = await http().get('/me/consents').set(auth(t));
    const by = Object.fromEntries(c.body.map((x: any) => [x.purpose, x]));
    expect(by.terms).toMatchObject({ granted: true, version: '0.1-draft' });
    expect(by.privacy.granted).toBe(true);
    expect(by.marketing.granted).toBe(false);
    const on = await http().post('/me/consents/marketing').set(auth(t)).send({ granted: true });
    expect(on.body.find((x: any) => x.purpose === 'marketing').granted).toBe(true);
    expect((await db.query('SELECT count(*)::int n FROM consents')).rows[0].n).toBe(4);
  });

  it('bản ghi đồng ý không sửa/xoá được', async () => {
    await http().post('/auth/register').send(body('a@x.vn'));
    await expect(db.query('UPDATE consents SET granted = false')).rejects.toThrow(/append-only/);
    await expect(db.query('DELETE FROM consents')).rejects.toThrow(/append-only/);
  });

  it('báo trạng thái pháp lý: bản nháp, chưa xác nhận', async () => {
    expect((await http().get('/legal/status')).body).toMatchObject({ confirmed: false, paymentsLive: false });
  });
});

describe('quyền của chủ thể dữ liệu', () => {
  it('xuất dữ liệu cá nhân', async () => {
    const t = (await http().post('/auth/register').send(body('a@x.vn'))).body.token;
    const r = await http().get('/me/data-export').set(auth(t));
    expect(r.status).toBe(200);
    expect(r.body.user.email).toBe('a@x.vn');
    expect(r.body.consents.length).toBe(3);
  });

  it('xoá tài khoản = ẩn danh, thu hồi phiên', async () => {
    const t = (await http().post('/auth/register').send(body('a@x.vn', { role: 'freelancer' }))).body.token;
    expect((await http().post('/me/delete-account').set(auth(t))).status).toBe(204);
    const u = (await db.query('SELECT email, full_name, is_active, password_hash, anonymized_at FROM users')).rows[0];
    expect(u.email).toMatch(/@anonymized\.invalid$/);
    expect(u).toMatchObject({ full_name: 'Người dùng đã xoá', is_active: false, password_hash: null });
    expect(u.anonymized_at).not.toBeNull();
    expect((await db.query('SELECT 1 FROM freelancer_profiles')).rowCount).toBe(0);
    expect((await http().get('/me/consents').set(auth(t))).status).toBe(401);
  });

  it('từ chối xoá khi còn hợp đồng đang chạy', async () => {
    const c = (await http().post('/auth/register').send(body('c@x.vn'))).body.token;
    await http().post('/auth/register').send(body('f@x.vn', { role: 'freelancer' }));
    const ids = (await db.query('SELECT id, role FROM users')).rows;
    const cid = ids.find((x: any) => x.role === 'client').id, fid = ids.find((x: any) => x.role === 'freelancer').id;
    const job = (await db.query(`INSERT INTO jobs(client_id,title,description,budget_min,budget_max,status)
      VALUES($1,'t','d',1,1,'in_progress') RETURNING id`, [cid])).rows[0].id;
    const pr = (await db.query(`INSERT INTO proposals(job_id,freelancer_id,cover_letter,bid_amount,status)
      VALUES($1,$2,'x',1,'accepted') RETURNING id`, [job, fid])).rows[0].id;
    await db.query(`INSERT INTO contracts(job_id,proposal_id,client_id,freelancer_id,currency,platform_fee_bps,status)
      VALUES($1,$2,$3,$4,'VND',1000,'active')`, [job, pr, cid, fid]);
    expect((await http().post('/me/delete-account').set(auth(c))).status).toBe(409);
    expect((await db.query('SELECT is_active FROM users WHERE id=$1', [cid])).rows[0].is_active).toBe(true);
  });
});

describe('mã số thuế', () => {
  it('chỉ nhận định dạng 10 số hoặc 10-3 số', async () => {
    await http().post('/auth/register').send(body('f@x.vn', { role: 'freelancer' }));
    for (const ok of ['0123456789', '0123456789-001'])
      await db.query('UPDATE freelancer_profiles SET tax_code=$1', [ok]);
    await expect(db.query(`UPDATE freelancer_profiles SET tax_code='abc'`)).rejects.toThrow();
  });
});

describe('sửa, hạn chế, vi phạm dữ liệu, lưu trữ', () => {
  const adminToken = async () => {
    await http().post('/auth/register').send(body('admin@x.vn'));
    await db.query(`UPDATE users SET role='admin' WHERE email='admin@x.vn'`);
    return (await http().post('/auth/login').send({ email: 'admin@x.vn', password: 'password123' })).body.token as string;
  };

  it('sửa họ tên và quốc gia', async () => {
    const t = (await http().post('/auth/register').send(body('a@x.vn'))).body.token;
    const r = await http().patch('/me').set(auth(t)).send({ fullName: 'Tran B', countryCode: 'sg' });
    expect(r.body).toMatchObject({ full_name: 'Tran B', country_code: 'SG' });
    expect((await http().patch('/me').set(auth(t)).send({ countryCode: 'VNM' })).status).toBe(400);
  });

  it('hạn chế xử lý: tắt tiếp thị, bỏ qua thư không thiết yếu; bỏ hạn chế được', async () => {
    const t = (await http().post('/auth/register').send(body('a@x.vn'))).body.token;
    await http().post('/me/consents/marketing').set(auth(t)).send({ granted: true });
    expect((await http().post('/me/restrict-processing').set(auth(t)).send({ restricted: true })).body).toEqual({ restricted: true });
    const c = await http().get('/me/consents').set(auth(t));
    expect(c.body.find((x: any) => x.purpose === 'marketing').granted).toBe(false);
    expect((await db.query('SELECT processing_restricted_at FROM users')).rows[0].processing_restricted_at).not.toBeNull();
    await http().post('/me/restrict-processing').set(auth(t)).send({ restricted: false });
    expect((await db.query('SELECT processing_restricted_at FROM users')).rows[0].processing_restricted_at).toBeNull();
  });

  it('vi phạm dữ liệu: chỉ admin, ghi hạn thông báo, thông báo người dùng idempotent', async () => {
    const t = (await http().post('/auth/register').send(body('a@x.vn'))).body.token;
    expect((await http().post('/admin/breaches').set(auth(t)).send({ description: 'Lộ danh sách email' })).status).toBe(403);
    const admin = await adminToken();
    const b = await http().post('/admin/breaches').set(auth(admin)).send({ description: 'Lộ danh sách email', affectedCount: 2 });
    expect(b.status).toBe(201);
    expect(new Date(b.body.notifyBy).getTime() - new Date(b.body.detected_at).getTime()).toBe(72 * 3600_000);
    const mailer = app.get(MAILER) as FakeMailer;
    expect((await http().post(`/admin/breaches/${b.body.id}/notify-users`).set(auth(admin))).body.recipients).toBe(2);
    await http().post(`/admin/breaches/${b.body.id}/notify-users`).set(auth(admin));
    expect(mailer.sent.filter((m) => m.template === 'data.breach')).toHaveLength(2);
    expect((await http().post(`/admin/breaches/${b.body.id}/authority-notified`).set(auth(admin))).body.authority_notified_at).not.toBeNull();
  });

  it('dọn dữ liệu quá hạn nhưng giữ sổ cái và nhật ký', async () => {
    await http().post('/auth/register').send(body('a@x.vn'));
    const admin = await adminToken();
    await db.query(`INSERT INTO login_failures(email, created_at) VALUES('a@x.vn', now() - interval '3 days'), ('a@x.vn', now())`);
    await db.query(`INSERT INTO outbox(event_type,aggregate_type,aggregate_id,published_at) VALUES('x','x','1', now() - interval '90 days'), ('x','x','2', NULL)`);
    const r = await http().post('/admin/maintenance/cleanup').set(auth(admin));
    expect(r.body).toMatchObject({ loginFailures: 1, outbox: 1 });
    expect((await db.query('SELECT count(*)::int n FROM login_failures')).rows[0].n).toBe(1);
    expect((await db.query('SELECT count(*)::int n FROM outbox')).rows[0].n).toBe(1);
  });
});
