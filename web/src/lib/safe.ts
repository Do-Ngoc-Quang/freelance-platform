/** Lấy mảng `items` từ phản hồi API; trả [] nếu phản hồi không đúng dạng (giữ trang không vỡ). */
export function items<T>(r: unknown): T[] {
  const v = (r as { items?: unknown } | null)?.items;
  return Array.isArray(v) ? (v as T[]) : [];
}
/** Số từ phản hồi API, mặc định 0. */
export function n(v: unknown): number { return typeof v === 'number' && Number.isFinite(v) ? v : 0; }
