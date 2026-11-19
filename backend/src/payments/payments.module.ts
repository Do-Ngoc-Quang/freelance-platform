import { Module } from '@nestjs/common';
import { LedgerService } from './ledger.service';

// PaymentProvider chưa được gắn: khi chốt nhà cung cấp, đăng ký provider với token PAYMENT_PROVIDER ở đây.
@Module({ providers: [LedgerService], exports: [LedgerService] })
export class PaymentsModule {}
