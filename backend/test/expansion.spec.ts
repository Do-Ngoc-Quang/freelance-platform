import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Pool } from 'pg';
import { AppModule } from '../src/app.module';
import { PG } from '../src/db/db.module';
import * as argon2 from 'argon2';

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



const step = async (path: string, t: string, body: object = {}) => http().post(path).set(auth(t)).send(body);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);
const PDF = Buffer.from('%PDF-1.4\n%test');
const up = (t: string, type: string, body: Buffer, name = 'a.png') => http().post(`/files?name=${encodeURIComponent(name)}`).set(auth(t)).set('Content-Type', type).send(body);

describe('tải tệp đính kèm', () => {
  it('chỉ nhận png/jpeg/pdf đúng chữ ký, giới hạn dung lượng; tên tệp được làm sạch', async () => {
    const f = await reg('freelancer', 'f@x.vn');
    expect((await up(f, 'image/png', PNG, '../../etc/pass wd<>.png')).body.filename).toBe('pass wd.png');
    expect((await up(f, 'application/pdf', PDF, 'cv.pdf')).status).toBe(201);
    expect((await up(f, 'image/png', Buffer.from('not a png at all'))).status).toBe(400); // sai chữ ký
    expect((await up(f, 'text/html', Buffer.from('<script>'))).status).toBe(400);
    expect((await up(f, 'application/x-msdownload', Buffer.from('MZ'))).status).toBe(400);
    process.env.FILE_MAX_BYTES = '40';
    expect((await up(f, 'image/png', Buffer.concat([PNG, Buffer.alloc(100)]))).status).toBe(413);
    delete process.env.FILE_MAX_BYTES;
    expect((await http().post('/files').set('Content-Type', 'image/png').send(PNG)).status).toBe(401);
  });

  it('portfolio: chỉ gắn tệp của mình; người khác tải được vì công khai; tệp riêng thì không', async () => {
    const f = await reg('freelancer', 'f@x.vn'); const o = await reg('freelancer', 'o@x.vn'); const c = await reg('client', 'c@x.vn');
    await http().put('/freelancers/me').set(auth(f)).send({ headline: 'Dev' });
    const pub = (await up(f, 'image/png', PNG)).body.key; const priv = (await up(f, 'image/png', PNG)).body.key;
    const theirs = (await up(o, 'image/png', PNG)).body.key;
    expect((await step('/freelancers/me/portfolio', f, { title: 'X', fileKey: theirs })).status).toBe(400);
    expect((await step('/freelancers/me/portfolio', f, { title: 'X', fileKey: 'zz' })).status).toBe(400);
    const item = await step('/freelancers/me/portfolio', f, { title: 'Web', fileKey: pub });
    expect(item.status).toBe(201); expect(item.body.file_key).toBe(pub);
    const got = await http().get(`/files/${pub}`).set(auth(c));
    expect(got.status).toBe(200); expect(got.headers['content-type']).toBe('image/png'); expect(Buffer.compare(got.body, PNG)).toBe(0);
    expect((await http().get(`/files/${priv}`).set(auth(c))).status).toBe(404);
    expect((await http().get(`/files/${priv}`).set(auth(f))).status).toBe(200);
    expect((await http().get('/files/' + 'a'.repeat(32)).set(auth(f))).status).toBe(404);
  });

  it('bài nộp milestone kèm tệp: chỉ hai bên hợp đồng xem được', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn'); const o = await reg('client', 'o@x.vn');
    const job = (await step('/jobs', c, { title: 'Job', description: 'd' })).body;
    const prop = (await step(`/jobs/${job.id}/proposals`, f, { coverLetter: 'hi', bidAmount: 1000 })).body;
    const ct = (await step(`/proposals/${prop.id}/accept`, c, { milestones: [{ title: 'M', amount: 1000 }] })).body;
    const m = ct.milestones[0].id;
    await step(`/milestones/${m}/fund`, c);
    const key = (await up(f, 'application/pdf', PDF, 'bao-cao.pdf')).body.key;
    expect((await http().get(`/files/${key}`).set(auth(c))).status).toBe(404); // chưa nộp
    const r = await step(`/milestones/${m}/submit`, f, { note: 'Xong phần 1', fileKey: key });
    expect(r.body.submission_file_key).toBe(key); expect(r.body.submission_note).toBe('Xong phần 1');
    expect((await http().get(`/files/${key}`).set(auth(c))).status).toBe(200);
    expect((await http().get(`/files/${key}`).set(auth(o))).status).toBe(404);
  });
});

describe('chat theo hợp đồng', () => {
  it('chỉ hai bên; phân trang cursor; đã đọc/chưa đọc', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn'); const o = await reg('freelancer', 'o@x.vn');
    const job = (await step('/jobs', c, { title: 'Job', description: 'd' })).body;
    const prop = (await step(`/jobs/${job.id}/proposals`, f, { coverLetter: 'hi', bidAmount: 1000 })).body;
    const id = (await step(`/proposals/${prop.id}/accept`, c, { milestones: [{ title: 'M', amount: 1000 }] })).body.id;
    for (let i = 1; i <= 5; i++) expect((await step(`/contracts/${id}/messages`, i % 2 ? c : f, { body: `tin ${i}` })).status).toBe(201);
    expect((await step(`/contracts/${id}/messages`, o, { body: 'chen ngang' })).status).toBe(403);
    expect((await http().get(`/contracts/${id}/messages`).set(auth(o))).status).toBe(403);

    const p1 = (await http().get(`/contracts/${id}/messages?limit=2`).set(auth(f))).body;
    expect(p1.items.map((m: any) => m.body)).toEqual(['tin 4', 'tin 5']);
    expect(p1.unread).toBe(3); // tin 1, 3, 5 của client
    const p2 = (await http().get(`/contracts/${id}/messages?limit=2&before=${p1.nextCursor}`).set(auth(f))).body;
    expect(p2.items.map((m: any) => m.body)).toEqual(['tin 2', 'tin 3']);
    const p3 = (await http().get(`/contracts/${id}/messages?limit=2&before=${p2.nextCursor}`).set(auth(f))).body;
    expect(p3.items.map((m: any) => m.body)).toEqual(['tin 1']);
    expect(p3.nextCursor).toBeNull();
    expect((await http().get(`/contracts/${id}/messages?before=abc`).set(auth(f))).status).toBe(400);

    expect((await step(`/contracts/${id}/messages/read`, f)).status).toBe(200);
    expect((await http().get(`/contracts/${id}/messages`).set(auth(f))).body.unread).toBe(0);
    expect((await http().get(`/contracts/${id}/messages`).set(auth(c))).body.unread).toBe(2); // tin 2, 4 của freelancer
    await step(`/contracts/${id}/messages`, c, { body: 'tin 6' });
    expect((await http().get(`/contracts/${id}/messages`).set(auth(f))).body.unread).toBe(1);
  });
});

describe('danh bạ freelancer: cursor và sắp xếp', () => {
  it('duyệt hết các trang không trùng, không sót; đúng thứ tự theo từng sort', async () => {
    await reg('client', 'c@x.vn');
    const rates = [300, 100, 200, 100, 500];
    for (let i = 0; i < rates.length; i++) {
      const t = await reg('freelancer', `f${i}@x.vn`);
      await http().put('/freelancers/me').set(auth(t)).send({ headline: `Dev ${i}`, hourlyRate: rates[i] });
      await db.query(`UPDATE freelancer_profiles SET rating_avg=$2, rating_count=$3 WHERE user_id=(SELECT id FROM users WHERE email=$1)`, [`f${i}@x.vn`, [4.5, 4.5, 5, 3, 4.5][i], [10, 20, 1, 5, 10][i]]);
    }
    const all = async (qs: string) => {
      const out: string[] = []; let cur: string | null = null;
      for (let guard = 0; guard < 10; guard++) {
        const r: any = await http().get(`/freelancers?limit=2&${qs}${cur ? `&cursor=${cur}` : ''}`);
        expect(r.status).toBe(200);
        out.push(...r.body.items.map((x: any) => x.full_name));
        cur = r.body.nextCursor; if (!cur) break;
      }
      return out;
    };
    expect(await all('')).toEqual(['f2@x.vn', 'f1@x.vn', ...(await db.query(`SELECT email FROM users WHERE email IN ('f0@x.vn','f4@x.vn') ORDER BY id`)).rows.map((r) => r.email), 'f3@x.vn']);
    const byRate = await all('sort=rate_asc');
    expect(byRate.slice(0, 2).sort()).toEqual(['f1@x.vn', 'f3@x.vn']);
    expect(byRate.slice(2)).toEqual(['f2@x.vn', 'f0@x.vn', 'f4@x.vn']);
    expect((await all('sort=newest')).sort()).toEqual(['f0@x.vn', 'f1@x.vn', 'f2@x.vn', 'f3@x.vn', 'f4@x.vn']);
    expect((await http().get('/freelancers?sort=drop')).status).toBe(400);
    expect((await http().get('/freelancers?cursor=@@@')).status).toBe(400);
    expect((await http().get('/freelancers?sort=rate_asc&cursor=' + Buffer.from('["1","2"]').toString('base64url'))).status).toBe(400);
  });
});

describe('nhắc milestone sắp đến hạn', () => {
  it('nhắc một lần cho cả hai bên, bỏ qua milestone xa hạn/đã nộp, chỉ admin gọi được', async () => {
    const c = await reg('client', 'c@x.vn'); const f = await reg('freelancer', 'f@x.vn');
    const job = (await step('/jobs', c, { title: 'Job', description: 'd' })).body;
    const prop = (await step(`/jobs/${job.id}/proposals`, f, { coverLetter: 'hi', bidAmount: 3000 })).body;
    const soon = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
    const far = new Date(Date.now() + 20 * 86400_000).toISOString().slice(0, 10);
    const ct = (await step(`/proposals/${prop.id}/accept`, c, { milestones: [
      { title: 'A', amount: 1000, dueDate: soon }, { title: 'B', amount: 1000, dueDate: far }, { title: 'C', amount: 1000 }] })).body;
    await db.query(`INSERT INTO users(email,password_hash,role,full_name,country_code) VALUES('admin@x.vn',$1,'admin','A','VN')`, [await argon2.hash('password123')]);
    const a = (await http().post('/auth/login').send({ email: 'admin@x.vn', password: 'password123' })).body.token as string;
    expect((await step('/admin/maintenance/due-reminders', c)).status).toBe(403);
    expect((await step('/admin/maintenance/due-reminders', a)).body).toEqual({ reminded: 1 });
    expect((await step('/admin/maintenance/due-reminders', a)).body).toEqual({ reminded: 0 }); // không nhắc lại
    const ev = (await db.query(`SELECT payload FROM outbox WHERE event_type='milestone.due_soon'`)).rows;
    expect(ev).toHaveLength(1);
    expect(ev[0].payload.notify.sort()).toEqual([(await db.query(`SELECT id FROM users WHERE email='c@x.vn'`)).rows[0].id, (await db.query(`SELECT id FROM users WHERE email='f@x.vn'`)).rows[0].id].sort());
    expect(ct.milestones).toHaveLength(3);
  });
});
