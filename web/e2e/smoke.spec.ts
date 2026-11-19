import { expect, test } from '@playwright/test';

test('trang chủ hiển thị tiêu đề và điều hướng tới việc làm', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('freelancer IT');
  await page.getByRole('link', { name: 'Xem việc làm' }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  await expect(page.getByRole('heading', { name: 'Việc làm' })).toBeVisible();
});

const API0 = 'http://localhost:3000';
const CORS0 = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const job = (i: number) => ({ id: `00000000-0000-0000-0000-00000000000${i}`, title: `Việc ${i}`, budget_min: '1000000', budget_max: '2000000', currency: 'VND', created_at: new Date().toISOString(), skills: ['NestJS'] });

async function mockJobs(page: import('@playwright/test').Page) {
  await page.route(`${API0}/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS0 });
    const u = new URL(req.url());
    const q = u.searchParams.get('q');
    const cursor = u.searchParams.get('cursor');
    const body = q === 'khong-co' ? { items: [], nextCursor: null }
      : cursor ? { items: [job(3)], nextCursor: null } : { items: [job(1), job(2)], nextCursor: 'c2' };
    return route.fulfill({ status: 200, headers: CORS0, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

test('danh sách việc từ API: tải thêm bằng cursor', async ({ page }) => {
  await mockJobs(page);
  await page.goto('/jobs');
  await expect(page.getByText('Việc 1')).toBeVisible();
  await expect(page.getByText('Việc 3')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tải thêm' }).click();
  await expect(page.getByText('Việc 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tải thêm' })).toHaveCount(0);
});

test('tìm kiếm không có kết quả hiện trạng thái rỗng', async ({ page }) => {
  await mockJobs(page);
  await page.goto('/jobs');
  await page.getByLabel('Tìm theo tên hoặc mô tả').fill('khong-co');
  await page.getByRole('button', { name: 'Tìm' }).click();
  await expect(page.getByText('Không tìm thấy việc phù hợp')).toBeVisible();
});

test('màn hình điện thoại không bị cuộn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mockJobs(page);
  await page.goto('/jobs');
  await expect(page.getByText('Việc 1')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});

test('trang điều khoản hiển thị banner bản nháp', async ({ page }) => {
  await page.goto('/terms');
  await expect(page.getByRole('note')).toContainText('chưa được luật sư xác nhận');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Điều khoản');
});

test('đăng ký trống bị chặn và báo lỗi từng ô', async ({ page }) => {
  await page.goto('/register');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page.getByText('Lỗi: Cần đồng ý Điều khoản sử dụng')).toBeVisible();
  await expect(page.getByText('Lỗi: Cần xác nhận đủ 18 tuổi')).toBeVisible();
});

test('đăng ký trên điện thoại không cuộn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/register');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});

const API = 'http://localhost:3000';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const fakeToken = (role: string) => `h.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.s`;

test('đăng nhập sai hiện lỗi, đúng thì vào tổng quan', async ({ page }) => {
  let n = 0;
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const url = new URL(req.url());
    if (url.pathname === '/auth/login') {
      return ++n === 1
        ? route.fulfill({ status: 401, headers: cors, contentType: 'application/problem+json', body: JSON.stringify({ status: 401, detail: 'Sai email hoặc mật khẩu' }) })
        : route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: JSON.stringify({ token: fakeToken('client') }) });
    }
    if (url.pathname === '/contracts') return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' });
    return route.fulfill({ status: 404, headers: cors, body: '{}' });
  });
  await page.goto('/login');
  await page.getByLabel('Email').fill('a@x.vn');
  await page.getByLabel('Mật khẩu').fill('password123');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByText('Sai email hoặc mật khẩu')).toBeVisible();
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Không có việc cần xử lý')).toBeVisible();
});

test('trang hợp đồng: khách hàng nạp tiền giai đoạn, có nhãn giả lập', async ({ page }) => {
  await page.addInitScript((t) => sessionStorage.setItem('ft_token', t), fakeToken('client'));
  let status = 'pending';
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const p = new URL(req.url()).pathname;
    if (p.endsWith('/messages')) return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ items: [], nextCursor: null, unread: 0 }) });
    if (p.endsWith('/timeline')) return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ progress: { total: 500000, released: 0, funded: 0, milestones: 1, done: 0, percent: 0 }, events: [{ id: 1, type: 'contract.created', label: 'Hợp đồng được tạo', at: '2026-01-01T00:00:00Z' }] }) });
    if (p.endsWith('/fund')) { status = 'funded'; return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '{}' }); }
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({
      id: 'c1c1c1c1-0000-0000-0000-000000000000', currency: 'VND', status: 'active', created_at: '2026-01-01T00:00:00Z',
      milestones: [{ id: 'm1', position: 1, title: 'Giai đoạn 1', amount: '500000', status }] }) });
  });
  await page.goto('/contracts/c1c1c1c1-0000-0000-0000-000000000000');
  await expect(page.getByText('Thanh toán đang ở chế độ giả lập')).toBeVisible();
  await expect(page.getByText('Hợp đồng được tạo')).toBeVisible();
  await page.getByRole('button', { name: /Nạp tiền/ }).click();
  await expect(page.getByText('Đã nạp, đang giữ an toàn')).toBeVisible();
});

test('chọn giao diện: mặc định theo hệ thống, chọn Tối được ghi nhớ sau khi tải lại', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await bg();
  await page.getByRole('contentinfo').getByRole('radio', { name: 'Tối' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect.poll(bg).not.toBe(light);
  await page.getByRole('contentinfo').getByRole('radio', { name: 'Theo hệ thống' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
});

test('hệ thống ở chế độ tối thì trang tự dùng màu tối', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  expect(scheme).toBe('dark');
});
