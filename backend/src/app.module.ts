import { Module } from '@nestjs/common';
import { DbModule } from './db';
import { AuthModule } from './auth';
import { ProfilesModule } from './profiles';
import { JobsModule } from './jobs';
import { ProposalsModule } from './proposals';
import { MessagesModule } from './messages';
import { OutboxModule } from './outbox';
import { ContractsModule } from './contracts';
import { PaymentsModule } from './payments';

@Module({
  imports: [DbModule, OutboxModule, AuthModule, ProfilesModule, JobsModule, ProposalsModule, MessagesModule, PaymentsModule, ContractsModule],
})
export class AppModule {}
