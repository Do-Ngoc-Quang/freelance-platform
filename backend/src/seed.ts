/**
 * Dữ liệu mẫu cho nghiệm thu bản thử nghiệm: `npm run build && npm run seed` (backend đang chạy, DATABASE_URL trỏ DB cục bộ).
 * Đi qua API thật để dữ liệu hợp lệ như người dùng tạo. Chạy lại được: tài khoản đã có thì đăng nhập thay vì tạo mới.
 * Từ chối chạy khi NODE_ENV=production. Mật khẩu mẫu chỉ dành cho máy cục bộ.
 */
import * as argon2 from 'argon2';
import { Pool } from 'pg';

const API = process.env.API_URL ?? 'http://localhost:3000';
export const DEMO_PASSWORD = 'Demo@12345';
const ACCOUNTS = {
  client: { email: 'client@demo.vn', role: 'client', fullName: 'Công ty Demo (khách hàng)' },
  free1: { email: 'freelancer@demo.vn', role: 'freelancer', fullName: 'Nguyễn Văn An (freelancer)' },
  free2: { email: 'freelancer2@demo.vn', role: 'freelancer', fullName: 'Trần Thị Bình (freelancer)' },
} as const;
const ADMIN = { email: 'admin@demo.vn', fullName: 'Quản trị demo' };

async function http<T = any>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 200)}`);
  return json as T;
}

async function account(a: { email: string; role: string; fullName: string }): Promise<string> {
  try {
    return (await http('POST', '/auth/register', undefined, { email: a.email, password: DEMO_PASSWORD, role: a.role, fullName: a.fullName,
      countryCode: 'VN', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).token;
  } catch {
    return (await http('POST', '/auth/login', undefined, { email: a.email, password: DEMO_PASSWORD })).token;
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Không chạy seed ở production');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  const exists = (await db.query('SELECT 1 FROM jobs j JOIN users u ON u.id=j.client_id WHERE u.email=$1 LIMIT 1', [ACCOUNTS.client.email])).rowCount;
  const client = await account(ACCOUNTS.client);
  const f1 = await account(ACCOUNTS.free1);
  const f2 = await account(ACCOUNTS.free2);
  // Admin không tự đăng ký được: tạo trực tiếp trong DB.
  await db.query(
    `INSERT INTO users(email,password_hash,role,full_name,country_code,age_confirmed_at) VALUES($1,$2,'admin',$3,'VN',now()) ON CONFLICT (email) DO NOTHING`,
    [ADMIN.email, await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id }), ADMIN.fullName]);
  if (exists) { console.log('Dữ liệu mẫu đã có, bỏ qua tạo job/hợp đồng.'); await db.end(); return summary(); }

  await http('PUT', '/freelancers/me', f1, { headline: 'Backend developer NestJS / PostgreSQL, 5 năm kinh nghiệm', bio: 'Thiết kế API, tối ưu truy vấn, CI/CD.', hourlyRate: 350000, availability: 'available', skills: ['NestJS', 'PostgreSQL', 'TypeScript'] });
  await http('PUT', '/freelancers/me', f2, { headline: 'Frontend developer React / Next.js', bio: 'Xây dựng giao diện dễ truy cập, hiệu năng tốt.', hourlyRate: 300000, availability: 'busy', skills: ['React', 'Next.js', 'TypeScript'] });

  const job = (title: string, description: string, budgetMin: number, budgetMax: number, skills: string[]) =>
    http('POST', '/jobs', client, { title, description, budgetMin, budgetMax, skills });
  const open = await job('Xây dựng API quản lý đơn hàng', 'Cần API REST bằng NestJS + PostgreSQL, có xác thực và tài liệu OpenAPI.', 10_000_000, 20_000_000, ['NestJS', 'PostgreSQL']);
  const web = await job('Làm giao diện trang quản trị bằng Next.js', 'Dashboard thống kê, bảng dữ liệu, responsive, đạt chuẩn truy cập.', 8_000_000, 15_000_000, ['React', 'Next.js']);
  await job('Viết tài liệu kỹ thuật cho hệ thống thanh toán', 'Tài liệu kiến trúc và hướng dẫn vận hành.', 3_000_000, 5_000_000, ['Technical writing']);

  // Việc đang mở có proposal chờ client xử lý + một cuộc trò chuyện.
  await http('POST', `/jobs/${open.id}/proposals`, f1, { coverLetter: 'Tôi đã làm nhiều API tương tự, có thể bàn giao trong 3 tuần.', bidAmount: 15_000_000 });
  await http('POST', `/jobs/${open.id}/proposals`, f2, { coverLetter: 'Tôi quen NestJS và có thể hỗ trợ phần tài liệu API.', bidAmount: 12_000_000 });
  const f1id = (await db.query('SELECT id FROM users WHERE email=$1', [ACCOUNTS.free1.email])).rows[0].id;
  await http('POST', `/jobs/${open.id}/messages`, client, { freelancerId: f1id, body: 'Chào anh An, anh có thể bắt đầu từ tuần sau không?' });
  await http('POST', `/jobs/${open.id}/messages`, f1, { body: 'Chào anh, tuần sau tôi bắt đầu được.' });

  // Việc đã có hợp đồng: milestone 1 đã trả, milestone 2 đã nộp chờ duyệt.
  const p = await http('POST', `/jobs/${web.id}/proposals`, f2, { coverLetter: 'Tôi đã làm nhiều dashboard bằng Next.js.', bidAmount: 12_000_000 });
  const ct = await http('POST', `/proposals/${p.id}/accept`, client, { milestones: [{ title: 'Giao diện và trang tổng quan', amount: 5_000_000 }, { title: 'Bảng dữ liệu và kiểm thử', amount: 7_000_000 }] });
  const [m1, m2] = ct.milestones;
  await http('POST', `/milestones/${m1.id}/fund`, client);
  await http('POST', `/milestones/${m1.id}/submit`, f2);
  await http('POST', `/milestones/${m1.id}/approve`, client);
  await http('POST', `/milestones/${m2.id}/fund`, client);
  await http('POST', `/milestones/${m2.id}/submit`, f2);
  await db.end();
  summary();
}

function summary() {
  console.log(`Đã tạo dữ liệu mẫu. Mật khẩu chung: ${DEMO_PASSWORD}\n  khách hàng: ${ACCOUNTS.client.email}\n  freelancer: ${ACCOUNTS.free1.email}, ${ACCOUNTS.free2.email}\n  quản trị:   ${ADMIN.email}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
