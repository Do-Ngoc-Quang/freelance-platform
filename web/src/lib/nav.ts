import type { NavItem } from '@/ui/shells/types';

// `roles` = chỉ hiện cho các vai trò này (lọc ở phía trình duyệt; quyền thật do backend kiểm tra). Mục không có `roles` hiện cho mọi người.
export const appNav: NavItem[] = [
  { href: '/dashboard', label: 'Tổng quan' },
  { href: '/jobs', label: 'Việc làm' },
  { href: '/jobs/new', label: 'Đăng việc', roles: ['client'] },
  { href: '/proposals', label: 'Proposal của tôi', roles: ['freelancer'] },
  { href: '/notifications', label: 'Thông báo' },
  { href: '/profile', label: 'Hồ sơ của tôi', roles: ['freelancer'] },
  { href: '/freelancers', label: 'Tìm freelancer', roles: ['client'] },
  { href: '/settings/password', label: 'Mật khẩu' },
  { href: '/settings/data', label: 'Dữ liệu cá nhân' },
];
export const adminNav: NavItem[] = [{ href: '/admin/disputes', label: 'Tranh chấp' }, { href: '/jobs', label: 'Việc làm' }];
