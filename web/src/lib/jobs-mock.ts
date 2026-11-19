/** Dữ liệu mẫu cho giao diện; sẽ thay bằng API thật. Không phải job thật. */
export interface JobSummary {
  id: string;
  title: string;
  budgetMin: number;
  budgetMax: number;
  skills: string[];
  postedDaysAgo: number;
  status: 'open';
}

export const MOCK_JOBS: JobSummary[] = [
  { id: 'j1', title: 'Xây API NestJS cho ứng dụng đặt lịch', budgetMin: 15_000_000, budgetMax: 25_000_000, skills: ['NestJS', 'PostgreSQL'], postedDaysAgo: 1, status: 'open' },
  { id: 'j2', title: 'Giao diện dashboard bằng Next.js', budgetMin: 10_000_000, budgetMax: 18_000_000, skills: ['Next.js', 'Tailwind'], postedDaysAgo: 2, status: 'open' },
  { id: 'j3', title: 'Viết test tự động Playwright cho web bán hàng', budgetMin: 6_000_000, budgetMax: 9_000_000, skills: ['Playwright', 'TypeScript'], postedDaysAgo: 2, status: 'open' },
  { id: 'j4', title: 'Tối ưu truy vấn PostgreSQL và thêm chỉ mục', budgetMin: 5_000_000, budgetMax: 8_000_000, skills: ['PostgreSQL'], postedDaysAgo: 3, status: 'open' },
  { id: 'j5', title: 'Ứng dụng React Native quản lý kho', budgetMin: 30_000_000, budgetMax: 45_000_000, skills: ['React Native'], postedDaysAgo: 4, status: 'open' },
  { id: 'j6', title: 'Thiết lập CI/CD với GitHub Actions', budgetMin: 4_000_000, budgetMax: 7_000_000, skills: ['DevOps', 'GitHub Actions'], postedDaysAgo: 5, status: 'open' },
  { id: 'j7', title: 'Tích hợp đăng nhập OAuth cho hệ thống nội bộ', budgetMin: 7_000_000, budgetMax: 12_000_000, skills: ['Node.js', 'OAuth'], postedDaysAgo: 6, status: 'open' },
];

export interface JobPage { items: JobSummary[]; total: number; page: number; totalPages: number }

export function queryJobs(jobs: JobSummary[], q: string | undefined, page: number, pageSize: number): JobPage {
  const needle = (q ?? '').trim().toLowerCase();
  const filtered = needle
    ? jobs.filter((j) => j.title.toLowerCase().includes(needle) || j.skills.some((s) => s.toLowerCase().includes(needle)))
    : jobs;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safe = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  return { items: filtered.slice((safe - 1) * pageSize, safe * pageSize), total: filtered.length, page: safe, totalPages };
}
