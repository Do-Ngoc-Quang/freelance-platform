/** Tiền VND: số nguyên đơn vị đồng. Hiển thị `1.500.000 ₫`. */
export function formatMoney(amount: number, currency = 'VND'): string {
  if (!Number.isInteger(amount)) throw new Error('Số tiền phải là số nguyên đơn vị nhỏ nhất');
  if (currency !== 'VND') throw new Error(`Chưa hỗ trợ tiền tệ ${currency}`);
  return `${new Intl.NumberFormat('vi-VN').format(amount)} ₫`;
}

/** Ngày dd/mm/yyyy theo múi giờ Việt Nam. */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })
    .format(new Date(iso));
}
