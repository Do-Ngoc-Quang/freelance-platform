import { Module } from '@nestjs/common';
import { DbModule } from './db';
import { AuthModule } from './auth';
import { ProfilesModule } from './profiles';
import { JobsModule } from './jobs';
import { ProposalsModule } from './proposals';
import { MessagesModule } from './messages';
import { OutboxModule } from './outbox';
import { ContractsModule } from './contracts';
import { LegalModule } from './legal';
import { PaymentsModule } from './payments';
import { NotificationsModule } from './notifications';
import { DisputesModule } from './disputes';

@Module({
  imports: [DbModule, OutboxModule, NotificationsModule, AuthModule, LegalModule, ProfilesModule, JobsModule, ProposalsModule, MessagesModule, PaymentsModule, ContractsModule, DisputesModule],
})
export class AppModule {}
