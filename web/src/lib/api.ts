const KEY = 'ft_token';
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

export const getToken = (): string | null => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
export const setToken = (t: string) => { try { sessionStorage.setItem(KEY, t); } catch { /* bỏ qua */ } };
export const clearToken = () => { try { sessionStorage.removeItem(KEY); } catch { /* bỏ qua */ } };

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

/** Thông điệp lỗi từ phản hồi RFC 9457 (`detail`, `errors`) hoặc dạng cũ (`message`). */
export function problemMessage(body: any): string {
  const parts = [body?.detail, ...(Array.isArray(body?.errors) ? body.errors : []), ...[body?.message].flat()].filter(Boolean);
  return parts.join('; ') || body?.title || 'Có lỗi xảy ra';
}

/** Gọi API; ném ApiError kèm thông điệp từ backend. */
export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, problemMessage(body));
  return body as T;
}
