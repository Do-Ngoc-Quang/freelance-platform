import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ProblemFilter } from './problem';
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
import { ReviewsModule } from './reviews';
import { OpsModule } from './ops';
import { ReportsModule } from './reports';
import { AdminModule } from './admin';
import { FilesModule } from './files';
import { KycModule } from './kyc';
import { EngageModule } from './engage';
import { DiscoverModule } from './discover';
import { AnalyticsModule } from './analytics';
import { CommunityModule } from './community';
import { WorkspaceModule } from './workspace';
import { PulseModule } from './pulse';
import { LensModule } from './lens';
import { AtlasModule } from './atlas';
import { RadarModule } from './radar';
import { TempoModule } from './tempo';
import { MosaicModule } from './mosaic';
import { RatioModule } from './ratio';
import { AccountModule } from './account';

@Module({
  providers: [{ provide: APP_FILTER, useClass: ProblemFilter }],
  imports: [OpsModule, DbModule, OutboxModule, NotificationsModule, AuthModule, LegalModule, DiscoverModule, AccountModule, AnalyticsModule, ProfilesModule, JobsModule, ProposalsModule, MessagesModule, PaymentsModule, ContractsModule, DisputesModule, ReviewsModule, ReportsModule, AdminModule, FilesModule, KycModule, EngageModule, CommunityModule, WorkspaceModule, PulseModule, LensModule, AtlasModule, RadarModule, TempoModule, MosaicModule, RatioModule],
})
export class AppModule {}
