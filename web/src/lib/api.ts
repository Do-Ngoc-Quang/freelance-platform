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

/** Loại và dung lượng tệp cho phép khi tải lên (khớp backend: ảnh PNG/JPEG và PDF, tối đa 5 MB). */
export const FILE_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];
export const FILE_MAX_BYTES = 5 * 1024 * 1024;
export interface UploadedFile { key: string; filename: string; contentType: string; size: number }

/** Kiểm tra tệp ở trình duyệt trước khi tải lên; trả thông báo lỗi tiếng Việt hoặc null. */
export function validateFile(f: { type: string; size: number }): string | null {
  if (!FILE_TYPES.includes(f.type)) return 'Chỉ nhận ảnh PNG, JPEG hoặc tệp PDF';
  if (f.size === 0) return 'Tệp rỗng';
  if (f.size > FILE_MAX_BYTES) return `Tệp tối đa ${FILE_MAX_BYTES / 1024 / 1024} MB`;
  return null;
}

/** Tải tệp lên (thân thô, Content-Type là loại tệp). */
export async function uploadFile(file: File): Promise<UploadedFile> {
  const bad = validateFile(file);
  if (bad) throw new ApiError(400, bad);
  const token = getToken();
  const res = await fetch(`${API_URL}/files?name=${encodeURIComponent(file.name)}`, {
    method: 'POST', body: file,
    headers: { 'Content-Type': file.type, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, problemMessage(body));
  return body as UploadedFile;
}

/** Mở tệp trong tab mới; tệp cần đăng nhập nên tải bằng token rồi mở qua blob. */
export async function openFile(key: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_URL}/files/${encodeURIComponent(key)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, 'Không mở được tệp');
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Tải tệp văn bản (vd. CSV) cần đăng nhập: lấy bằng token rồi lưu qua liên kết tạm. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, 'Không tải được tệp');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
