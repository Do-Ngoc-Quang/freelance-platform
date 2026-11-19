/**
 * Giao diện cổng thanh toán. Chưa chọn nhà cung cấp (VNPay, MoMo, PayOS... chưa xác nhận
 * hỗ trợ giữ tiền hộ / chia tiền / chi hộ). Mọi số tiền là số nguyên đơn vị nhỏ nhất.
 */
export interface PaymentProvider {
  /** Tạo yêu cầu nạp tiền cho milestone; trả về ref của nhà cung cấp và URL để client thanh toán. */
  createFunding(input: { idempotencyKey: string; milestoneId: string; amount: number; currency: string }):
    Promise<{ providerRef: string; checkoutUrl?: string }>;
  /** Giải ngân phần của freelancer sau khi client duyệt. */
  payout(input: { idempotencyKey: string; milestoneId: string; freelancerId: string; amount: number; currency: string }):
    Promise<{ providerRef: string }>;
  /** Hoàn tiền cho client (tranh chấp). */
  refund(input: { idempotencyKey: string; milestoneId: string; amount: number; currency: string }):
    Promise<{ providerRef: string }>;
}
export const PAYMENT_PROVIDER = 'PAYMENT_PROVIDER';
