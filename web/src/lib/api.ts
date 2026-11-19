const KEY = 'ft_token';
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

export const getToken = (): string | null => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
export const setToken = (t: string) => { try { sessionStorage.setItem(KEY, t); } catch { /* bỏ qua */ } };
export const clearToken = () => { try { sessionStorage.removeItem(KEY); } catch { /* bỏ qua */ } };

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

/** Gọi API; ném ApiError kèm thông điệp từ backend (message có thể là mảng). */
export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, [body.message].flat().filter(Boolean).join('; ') || 'Có lỗi xảy ra');
  return body as T;
}
