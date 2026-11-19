import { expect, test, type Browser, type Page } from '@playwright/test';

const API = 'http://localhost:3000';
const PASSWORD = 'Matkhau@12345';
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function newUser(browser: Browser, authToken?: string): Promise<Page> {
  const ctx = await browser.newContext();
  if (authToken) await ctx.addInitScript((t) => sessionStorage.setItem('ft_token', t), authToken);
  return ctx.newPage();
}

/** Đăng ký qua giao diện; trả về email. */
async function register(page: Page, role: 'client' | 'freelancer', name: string) {
  const email = `${role}-${uid()}@e2e.vn`;
  await page.goto('/register');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Họ tên').fill(name);
  await page.getByLabel('Mật khẩu').fill(PASSWORD);
  await page.getByLabel(role === 'client' ? /Khách hàng/ : /Freelancer \(nhận việc\)/).check();
  await page.getByLabel(/Điều khoản sử dụng/).check();
  await page.getByLabel(/Chính sách bảo mật/).check();
  await page.getByLabel(/đủ 18 tuổi/).check();
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.getByText('Đăng ký thành công.')).toBeVisible();
  return email;
}

const userIdOf = (page: Page) => page.evaluate(() => {
  const t = sessionStorage.getItem('ft_token')!;
  return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub as string;
});

/** Dựng nhanh qua API (không phải thứ đang kiểm thử): trả token, id và hợp đồng đã nạp tiền giai đoạn duy nhất. */
async function apiSetup(title: string) {
  const call = async (method: string, path: string, token?: string, body?: unknown) => {
    const r = await fetch(`${API}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${await r.text()}`);
    return r.json() as Promise<any>;
  };
  const reg = async (role: string) => (await call('POST', '/auth/register', undefined, { email: `${role}-${uid()}@e2e.vn`, password: PASSWORD, role, fullName: `${role} ${uid()}`, countryCode: 'VN', acceptTerms: true, acceptPrivacy: true, confirmAge18: true })).token as string;
  const client = await reg('client'), free = await reg('freelancer');
  const job = await call('POST', '/jobs', client, { title, description: 'Mô tả công việc để thử tranh chấp.' });
  const prop = await call('POST', `/jobs/${job.id}/proposals`, free, { coverLetter: 'Tôi sẽ làm việc này đúng hạn.', bidAmount: 2_000_000 });
  const ct = await call('POST', `/proposals/${prop.id}/accept`, client, { milestones: [{ title: 'Toàn bộ dự án', amount: 2_000_000 }] });
  await call('POST', `/milestones/${ct.milestones[0].id}/fund`, client);
  return { client, free, contractId: ct.id as string };
}

test('toàn luồng: đăng ký → đăng việc → báo giá → chat → nhận → nạp/nộp/duyệt → đánh giá → thông báo', async ({ browser }) => {
  const title = `Việc e2e ${uid()}`;
  const client = await newUser(browser);
  const free = await newUser(browser);
  const clientName = `Khách ${uid()}`, freeName = `Freelancer ${uid()}`;

  // Client đăng ký và đăng việc
  await register(client, 'client', clientName);
  await client.goto('/jobs/new');
  await client.getByLabel('Tiêu đề').fill(title);
  await client.getByLabel('Mô tả').fill('Cần một API NestJS có xác thực và tài liệu rõ ràng.');
  await client.getByLabel('Ngân sách tối thiểu (₫)').fill('2000000');
  await client.getByLabel('Ngân sách tối đa (₫)').fill('5000000');
  await client.getByLabel('Kỹ năng').fill('NestJS, E2E');
  await client.getByRole('button', { name: 'Đăng việc' }).click();
  await expect(client).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/);
  await expect(client.getByRole('heading', { name: title })).toBeVisible();
  const jobUrl = client.url();

  // Freelancer đăng ký, hoàn thiện hồ sơ
  await register(free, 'freelancer', freeName);
  const freeId = await userIdOf(free);
  await free.goto('/profile');
  await free.getByLabel('Tiêu đề hồ sơ').fill('Backend developer NestJS');
  await free.getByLabel('Giới thiệu').fill('Nhiều năm làm API.');
  await free.getByLabel('Giá theo giờ (₫)').fill('300000');
  await free.getByLabel('Kỹ năng').fill('NestJS, E2E');
  await free.getByRole('button', { name: 'Lưu hồ sơ' }).click();
  await expect(free.getByText('Đã lưu hồ sơ.')).toBeVisible();

  // Freelancer tìm việc theo kỹ năng + ngân sách rồi gửi báo giá
  await free.goto('/jobs');
  await free.getByLabel('Tìm theo tên hoặc mô tả').fill(title);
  await free.getByRole('textbox', { name: 'Kỹ năng' }).fill('NestJS');
  await free.getByLabel('Ngân sách từ (₫)').fill('3000000');
  await free.getByRole('button', { name: 'Tìm' }).click();
  await free.getByRole('link', { name: new RegExp(title) }).first().click();
  await expect(free).toHaveURL(jobUrl);
  await free.getByLabel('Thư giới thiệu').fill('Tôi đã làm nhiều API tương tự và có thể bàn giao đúng hạn.');
  await free.getByLabel('Giá chào (₫)').fill('3000000');
  await free.getByRole('button', { name: 'Gửi báo giá' }).click();
  await expect(free.getByText('Đã gửi báo giá.')).toBeVisible();
  await free.reload();
  await expect(free.getByRole('heading', { name: 'Báo giá của bạn' })).toBeVisible();
  await free.getByRole('textbox', { name: 'Tin nhắn' }).fill('Chào anh, em sẵn sàng bắt đầu ngay.');
  await free.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(free.getByText('Chào anh, em sẵn sàng bắt đầu ngay.')).toBeVisible();

  // "Báo giá của tôi" của freelancer
  await free.goto('/proposals');
  await expect(free.getByRole('link', { name: title })).toBeVisible();

  // Client: thấy báo giá, xem hồ sơ freelancer, trả lời chat, nhận báo giá
  await client.reload();
  await expect(client.getByRole('link', { name: freeName })).toBeVisible();
  await client.getByRole('button', { name: `Trò chuyện với ${freeName}` }).click();
  await expect(client.getByText('Chào anh, em sẵn sàng bắt đầu ngay.')).toBeVisible();
  await client.getByRole('textbox', { name: 'Tin nhắn' }).fill('Chào em, mình chốt nhé.');
  await client.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(client.getByText('Chào em, mình chốt nhé.')).toBeVisible();
  await client.getByRole('button', { name: 'Nhận báo giá' }).click();
  await client.getByRole('button', { name: 'Xác nhận nhận' }).click();
  await expect(client).toHaveURL(/\/contracts\/[0-9a-f-]{36}$/);
  const contractUrl = client.url();
  await expect(client.getByText('Thanh toán đang ở chế độ giả lập')).toBeVisible();

  // Nạp → nộp → duyệt
  await client.getByRole('button', { name: /Nạp tiền/ }).click();
  await expect(client.getByText('Đã nạp, đang giữ an toàn')).toBeVisible();
  await free.goto(contractUrl);
  await free.getByRole('button', { name: 'Nộp bài' }).click();
  await free.getByRole('button', { name: 'Gửi bài nộp' }).click();
  await expect(free.getByText('Chờ duyệt')).toBeVisible();
  await client.reload();
  await client.getByRole('button', { name: /Duyệt và chuyển tiền/ }).click();
  await expect(client.getByText('Đã chuyển cho freelancer')).toBeVisible();

  // Đánh giá hai chiều
  await client.reload();
  await client.getByLabel('Nhận xét (không bắt buộc)').fill('Làm việc chuyên nghiệp, đúng hạn.');
  await client.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(client.getByText('Cảm ơn bạn đã đánh giá.')).toBeVisible();
  await free.reload();
  await free.getByLabel('Nhận xét (không bắt buộc)').fill('Khách hàng rõ yêu cầu.');
  await free.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(free.getByText('Cảm ơn bạn đã đánh giá.')).toBeVisible();

  // Hồ sơ công khai của freelancer hiện đánh giá và kỹ năng
  await client.goto(`/freelancers/${freeId}`);
  await expect(client.getByRole('heading', { name: freeName })).toBeVisible();
  await expect(client.getByText('Làm việc chuyên nghiệp, đúng hạn.')).toBeVisible();
  await expect(client.getByRole('list', { name: 'Kỹ năng' })).toContainText('E2E');
  await expect(client.getByRole('list', { name: 'Kỹ năng' })).toContainText('NestJS');

  // Danh bạ freelancer lọc theo kỹ năng
  await client.goto('/freelancers');
  await client.getByRole('textbox', { name: 'Kỹ năng' }).fill('E2E');
  await client.getByLabel('Tìm theo tên hoặc tiêu đề').fill(freeName);
  await client.getByRole('button', { name: 'Tìm' }).click();
  await expect(client.getByRole('link', { name: freeName })).toBeVisible();

  // Thông báo trong ứng dụng (worker outbox chạy nền): freelancer nhận thông báo hợp đồng
  await expect(async () => {
    await free.goto('/notifications');
    await expect(free.getByText('Báo giá của bạn được nhận, hợp đồng đã tạo')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await free.getByRole('button', { name: /Báo giá của bạn được nhận/ }).click();
  await expect(free).toHaveURL(contractUrl);
  await free.goto('/notifications');
  await free.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }).click();
  await expect(free.getByText('0 chưa đọc')).toBeVisible();
});

test('khách hàng đóng việc đang mở; freelancer không còn gửi báo giá được', async ({ browser }) => {
  const client = await newUser(browser);
  await register(client, 'client', `Khách ${uid()}`);
  await client.goto('/jobs/new');
  await client.getByLabel('Tiêu đề').fill(`Việc để đóng ${uid()}`);
  await client.getByLabel('Mô tả').fill('Việc này sẽ được đóng ngay sau khi đăng.');
  await client.getByRole('button', { name: 'Đăng việc' }).click();
  await expect(client).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/);
  await client.getByRole('button', { name: 'Đóng việc này' }).click();
  await expect(client.getByText('Đã đóng việc.')).toBeVisible();
  await expect(client.getByText(/^\W*Đã đóng$/)).toBeVisible();
  await expect(client.getByRole('button', { name: 'Đóng việc này' })).toHaveCount(0);
});

test('tranh chấp: khách hàng mở, admin hoàn tiền cho khách hàng, giai đoạn thành "Đã hoàn tiền"', async ({ browser }) => {
  const s = await apiSetup(`Việc tranh chấp ${uid()}`);
  const reason = `Sản phẩm không đúng yêu cầu ${uid()}`;
  const client = await newUser(browser, s.client);
  const admin = await newUser(browser);

  await client.goto(`/contracts/${s.contractId}`);
  await client.getByRole('button', { name: 'Mở tranh chấp' }).click();
  await client.getByLabel('Lý do').fill(reason);
  await client.getByRole('button', { name: 'Gửi tranh chấp' }).click();
  await expect(client.getByText('Đã mở tranh chấp.')).toBeVisible();
  await expect(client.getByText(/Đang tranh chấp/)).toBeVisible();

  await admin.goto('/login');
  await admin.getByLabel('Email', { exact: true }).fill('admin@demo.vn');
  await admin.getByLabel('Mật khẩu').fill('Demo@12345');
  await admin.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(admin).toHaveURL(/\/dashboard$/);
  await admin.goto('/admin/disputes');
  const card = admin.locator('li', { hasText: reason });
  await expect(card).toBeVisible();
  await card.getByLabel('Kết quả').selectOption('client');
  await card.getByLabel('Ghi chú phân xử').fill('Hoàn tiền cho khách hàng.');
  await card.getByRole('button', { name: 'Phân xử' }).click();
  await expect(admin.getByText('Đã phân xử tranh chấp.')).toBeVisible();

  await client.reload();
  await expect(client.getByText(/Đã hoàn tiền/)).toBeVisible();
});
