import { Module } from '@nestjs/common';
import { LedgerService } from './ledger.service';
import { PAYMENT_PROVIDER } from './payment-provider';
import { SimulatedPaymentProvider } from './simulated-provider';

/**
 * Cờ `payments.live` (biến môi trường PAYMENTS_LIVE) mặc định tắt. Hiện chỉ có nhà cung cấp giả lập,
 * nên bật cờ khi chưa có nhà cung cấp thật sẽ làm ứng dụng không khởi động (không bao giờ giả vờ chuyển tiền thật).
 * Khi chốt nhà cung cấp: đăng ký provider thật ở đây và bỏ nhánh chặn.
 */
@Module({
  providers: [
    LedgerService,
    {
      provide: PAYMENT_PROVIDER,
      useFactory: () => {
        if (process.env.PAYMENTS_LIVE === 'true') {
          throw new Error('PAYMENTS_LIVE=true nhưng chưa có nhà cung cấp thanh toán thật được cấu hình');
        }
        return new SimulatedPaymentProvider();
      },
    },
  ],
  exports: [LedgerService, PAYMENT_PROVIDER],
})
export class PaymentsModule {}
