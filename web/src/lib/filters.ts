/** Bỏ dấu tiếng Việt và hạ chữ thường để tìm kiếm không phân biệt dấu. */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Lọc danh sách theo trạng thái (rỗng = tất cả) và từ khóa (không phân biệt dấu) trên các trường chữ chọn trước. */
export function filterBy<T>(items: T[], opts: { status?: string; q?: string }, get: { status: (x: T) => string; text: (x: T) => string }): T[] {
  const q = fold((opts.q ?? '').trim());
  return items.filter((x) => (!opts.status || get.status(x) === opts.status) && (!q || fold(get.text(x)).includes(q)));
}
