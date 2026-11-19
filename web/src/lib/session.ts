import { getToken } from './api';

export type Role = 'client' | 'freelancer' | 'admin';

/** Chỉ để hiển thị giao diện; quyền thật luôn do backend kiểm tra. */
export function roleFromToken(token: string | null): Role | null {
  if (!token) return null;
  try {
    const b = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const r = JSON.parse(atob(b)).role;
    return r === 'client' || r === 'freelancer' || r === 'admin' ? r : null;
  } catch { return null; }
}
export const currentRole = () => roleFromToken(getToken());
