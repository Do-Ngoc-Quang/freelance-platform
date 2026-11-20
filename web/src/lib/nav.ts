import type { NavItem } from '@/ui/shells/types';

// `roles` = chỉ hiện cho các vai trò này (lọc ở phía trình duyệt; quyền thật do backend kiểm tra). Mục không có `roles` hiện cho mọi người.
// Thứ tự quan trọng: thanh dưới trên điện thoại lấy 5 mục đầu tiên còn hiện sau khi lọc vai trò.
export const appNav: NavItem[] = [
  { href: '/dashboard', label: 'Tổng quan', icon: 'dashboard', group: 'Làm việc' },
  { href: '/jobs', label: 'Việc làm', icon: 'jobs', group: 'Làm việc' },
  { href: '/jobs/new', label: 'Đăng việc', icon: 'post', group: 'Làm việc', roles: ['client'] },
  { href: '/proposals', label: 'Báo giá của tôi', short: 'Báo giá', icon: 'proposals', group: 'Làm việc', roles: ['freelancer'] },
  { href: '/freelancers', label: 'Tìm freelancer', short: 'Freelancer', icon: 'freelancers', group: 'Làm việc', roles: ['client'] },
  { href: '/invites', label: 'Lời mời báo giá', short: 'Lời mời', icon: 'proposals', group: 'Làm việc', roles: ['freelancer'] },
  { href: '/saved', label: 'Đã lưu', icon: 'freelancers', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/deadlines', label: 'Hạn giai đoạn', short: 'Hạn', icon: 'dashboard', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/tasks', label: 'Việc cần làm', short: 'Cần làm', icon: 'dashboard', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/finance', label: 'Thu chi', icon: 'dashboard', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/insights', label: 'Phân tích thu chi', short: 'Phân tích', icon: 'dashboard', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/journey', label: 'Hành trình', icon: 'dashboard', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/rhythm', label: 'Nhịp làm việc', icon: 'dashboard', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/quality', label: 'Chất lượng', icon: 'dashboard', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/outlook', label: 'Triển vọng', icon: 'dashboard', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/conversations', label: 'Tin nhắn', icon: 'notifications', group: 'Làm việc', roles: ['client', 'freelancer'] },
  { href: '/notifications', label: 'Thông báo', icon: 'notifications', group: 'Làm việc' },
  { href: '/profile', label: 'Hồ sơ của tôi', short: 'Hồ sơ', icon: 'profile', group: 'Tài khoản', roles: ['freelancer'] },
  { href: '/settings/account', label: 'Tài khoản', icon: 'profile', group: 'Tài khoản' },
  { href: '/settings/password', label: 'Mật khẩu', icon: 'password', group: 'Tài khoản' },
  { href: '/settings/security', label: 'Bảo mật', icon: 'password', group: 'Tài khoản' },
  { href: '/settings/sessions', label: 'Phiên đăng nhập', short: 'Phiên', icon: 'password', group: 'Tài khoản' },
  { href: '/settings/data', label: 'Dữ liệu cá nhân', short: 'Dữ liệu', icon: 'data', group: 'Tài khoản' },
];
export const adminNav: NavItem[] = [
  { href: '/admin/stats', label: 'Thống kê', icon: 'dashboard', group: 'Quản trị' },
  { href: '/admin/insights', label: 'Vận hành', icon: 'dashboard', group: 'Quản trị' },
  { href: '/admin/atlas', label: 'Bản đồ vận hành', icon: 'dashboard', group: 'Quản trị' },
  { href: '/admin/radar', label: 'Radar vận hành', icon: 'dashboard', group: 'Quản trị' },
  { href: '/admin/lens', label: 'Soi chất lượng', icon: 'dashboard', group: 'Quản trị' },
  { href: '/admin/pulse', label: 'Nhịp vận hành', icon: 'dashboard', group: 'Quản trị' },
  { href: '/admin/users', label: 'Người dùng', icon: 'profile', group: 'Quản trị' },
  { href: '/admin/contracts', label: 'Hợp đồng', icon: 'jobs', group: 'Quản trị' },
  { href: '/admin/disputes', label: 'Tranh chấp', icon: 'disputes', group: 'Quản trị' },
  { href: '/admin/reports', label: 'Báo cáo vi phạm', short: 'Báo cáo', icon: 'reports', group: 'Quản trị' },
  { href: '/admin/audit', label: 'Nhật ký kiểm toán', short: 'Nhật ký', icon: 'data', group: 'Quản trị' },
  { href: '/admin/promos', label: 'Mã giảm phí', short: 'Giảm phí', icon: 'data', group: 'Quản trị' },
  { href: '/jobs', label: 'Việc làm', icon: 'jobs', group: 'Quản trị' },
];
