import { PaymentProvider } from './payment-provider';

/**
 * Nhà cung cấp GIẢ LẬP để phát triển và test. Không chuyển tiền thật.
 * Cùng idempotencyKey luôn trả cùng providerRef.
 */
export class SimulatedPaymentProvider implements PaymentProvider {
  async createFunding(i: { idempotencyKey: string }) { return { providerRef: `sim_fund_${i.idempotencyKey}` }; }
  async payout(i: { idempotencyKey: string }) { return { providerRef: `sim_payout_${i.idempotencyKey}` }; }
  async refund(i: { idempotencyKey: string }) { return { providerRef: `sim_refund_${i.idempotencyKey}` }; }
}
