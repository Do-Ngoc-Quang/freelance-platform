import { expect, test } from '@playwright/test';

test('trang chủ hiển thị tiêu đề và điều hướng tới việc làm', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('freelancer IT');
  await page.getByRole('link', { name: 'Xem việc làm' }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  await expect(page.getByRole('heading', { name: 'Việc làm' })).toBeVisible();
});

test('tìm kiếm danh sách việc làm và trạng thái rỗng', async ({ page }) => {
  await page.goto('/jobs?q=postgresql');
  await expect(page.getByText('2 việc')).toBeVisible();
  await page.goto('/jobs?q=khong-co-ket-qua');
  await expect(page.getByText('Không tìm thấy việc phù hợp')).toBeVisible();
});

test('phân trang chuyển sang trang 2', async ({ page }) => {
  await page.goto('/jobs');
  await page.getByRole('link', { name: 'Sau' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText('Trang 2 / 2')).toBeVisible();
});

test('màn hình điện thoại không bị cuộn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/jobs');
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
