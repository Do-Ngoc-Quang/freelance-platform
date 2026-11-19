export type NavIcon =
  | 'dashboard' | 'jobs' | 'post' | 'proposals' | 'notifications' | 'profile' | 'freelancers' | 'password' | 'data' | 'disputes' | 'reports';

export interface NavItem {
  href: string;
  label: string;
  /** Nhãn ngắn cho thanh dưới trên điện thoại. */
  short?: string;
  icon?: NavIcon;
  /** Nhóm trên thanh bên (mục cùng nhóm đứng cạnh nhau). */
  group?: string;
  roles?: Array<'client' | 'freelancer' | 'admin'>;
}
