import { Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

/** Đợt 21 — tỷ lệ chuyển đổi: mỗi chỉ số là {rate (%), numerator, denominator}. Chỉ đọc, không đổi schema, không ghi sổ cái. */

const num = (v: unknown) => Number(v ?? 0);
export const rate = (n: unknown, d: unknown) => ({ rate: num(d) > 0 ? Math.round((num(n) * 1000) / num(d)) / 10 : 0, numerator: num(n), denominator: num(d) });
/** Mốc đã được nạp tiền trở đi. */
const FUNDED = `('funded','submitted','approved','released','refunded','disputed')`;

@Injectable()
class Q {
  constructor(@Inject(PG) public db: Pool) {}
  /** `sql` phải trả hai cột `n` (tử số) và `d` (mẫu số). */
  async r(sql: string, p: unknown[] = []) { const x = (await this.db.query(sql, p)).rows[0]; return rate(x?.n, x?.d); }
  async rows(sql: string, p: unknown[] = []) { return (await this.db.query(sql, p)).rows; }
}
const share = (cond: string, from: string, where = 'true') => `SELECT count(*) FILTER (WHERE ${cond})::int AS n, count(*)::int AS d FROM ${from} WHERE ${where}`;

@Injectable()
export class RatioPublicService {
  constructor(private q: Q) {}
  jobToProposal() { return this.q.r(share(`EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id)`, 'jobs j', `j.status <> 'draft'`)); }
  jobToContract() { return this.q.r(share(`EXISTS (SELECT 1 FROM contracts c WHERE c.job_id=j.id)`, 'jobs j', `j.status <> 'draft'`)); }
  proposalAccept() { return this.q.r(share(`status='accepted'`, 'proposals')); }
  proposalReject() { return this.q.r(share(`status='rejected'`, 'proposals')); }
  proposalWithdraw() { return this.q.r(share(`status='withdrawn'`, 'proposals')); }
  contractCompletion() { return this.q.r(share(`status='completed'`, 'contracts')); }
  contractCancel() { return this.q.r(share(`status='cancelled'`, 'contracts')); }
  contractDispute() { return this.q.r(share(`status='disputed'`, 'contracts')); }
  milestoneRelease() { return this.q.r(share(`status='released'`, 'milestones', `status::text IN ${FUNDED}`)); }
  milestoneFunded() { return this.q.r(share(`status::text IN ${FUNDED}`, 'milestones')); }
  reviewRate() { return this.q.r(share(`EXISTS (SELECT 1 FROM reviews r WHERE r.contract_id=c.id)`, 'contracts c', `c.status='completed'`)); }
  fiveStar() { return this.q.r(share(`rating=5`, 'reviews')); }
  revisionRate() { return this.q.r(share(`revision_count > 0`, 'milestones', `status <> 'pending'`)); }
  repeatClient() { return this.q.r(`SELECT count(*) FILTER (WHERE k >= 2)::int AS n, count(*)::int AS d FROM (SELECT count(*) AS k FROM contracts GROUP BY client_id) s`); }
  inviteResponse() { return this.q.r(share(`EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=i.job_id AND p.freelancer_id=i.freelancer_id)`, 'job_invites i')); }
  async skillRatio(name: string) {
    const s = (await this.q.rows(`SELECT id, name::text AS name FROM skills WHERE name=$1`, [name]))[0];
    if (!s) throw new NotFoundException('Không tìm thấy kỹ năng');
    const jobs = await this.q.r(share(`EXISTS (SELECT 1 FROM contracts c WHERE c.job_id=j.id)`, 'jobs j', `j.status <> 'draft' AND EXISTS (SELECT 1 FROM job_skills js WHERE js.job_id=j.id AND js.skill_id=$1)`), [s.id]);
    const proposals = await this.q.r(share(`p.status='accepted'`, 'proposals p', `EXISTS (SELECT 1 FROM job_skills js WHERE js.job_id=p.job_id AND js.skill_id=$1)`), [s.id]);
    return { skill: s.name, jobToContract: jobs, proposalAccept: proposals };
  }
}

@Injectable()
export class RatioMeService {
  constructor(private q: Q) {}
  private fl(u: AuthUser) { if (u.role !== 'freelancer') throw new ForbiddenException(); }
  private cl(u: AuthUser) { if (u.role !== 'client') throw new ForbiddenException(); }
  private any(u: AuthUser) { if (u.role !== 'client' && u.role !== 'freelancer') throw new ForbiddenException(); }
  private side(u: AuthUser) { return u.role === 'client' ? 'client_id' : 'freelancer_id'; }
  private other(u: AuthUser) { return u.role === 'client' ? 'freelancer_id' : 'client_id'; }

  // ----- Cả hai vai trò -----
  readRate(u: AuthUser) { this.any(u); return this.q.r(share(`read_at IS NOT NULL`, 'notifications', `user_id=$1`), [u.id]); }
  reviewRate(u: AuthUser) { this.any(u); return this.q.r(share(`EXISTS (SELECT 1 FROM reviews r WHERE r.contract_id=c.id AND r.author_id=$1)`, 'contracts c', `c.${this.side(u)}=$1 AND c.status='completed'`), [u.id]); }
  replyRate(u: AuthUser) { this.any(u); return this.q.r(share(`reply IS NOT NULL`, 'reviews', `target_id=$1`), [u.id]); }
  completion(u: AuthUser) { this.any(u); return this.q.r(share(`status='completed'`, 'contracts', `${this.side(u)}=$1`), [u.id]); }
  cancel(u: AuthUser) { this.any(u); return this.q.r(share(`status='cancelled'`, 'contracts', `${this.side(u)}=$1`), [u.id]); }
  disputeRate(u: AuthUser) {
    this.any(u);
    return this.q.r(share(`EXISTS (SELECT 1 FROM disputes d WHERE d.milestone_id=m.id)`, 'milestones m JOIN contracts c ON c.id=m.contract_id', `c.${this.side(u)}=$1 AND m.status <> 'pending'`), [u.id]);
  }
  revisionRate(u: AuthUser) {
    this.any(u);
    return this.q.r(share(`m.revision_count > 0`, 'milestones m JOIN contracts c ON c.id=m.contract_id', `c.${this.side(u)}=$1 AND m.status <> 'pending'`), [u.id]);
  }
  repeatPartners(u: AuthUser) {
    this.any(u);
    return this.q.r(`SELECT count(*) FILTER (WHERE k >= 2)::int AS n, count(*)::int AS d FROM (SELECT count(*) AS k FROM contracts WHERE ${this.side(u)}=$1 GROUP BY ${this.other(u)}) s`, [u.id]);
  }

  // ----- Freelancer -----
  proposalAccept(u: AuthUser) { this.fl(u); return this.q.r(share(`status='accepted'`, 'proposals', `freelancer_id=$1`), [u.id]); }
  proposalShortlist(u: AuthUser) { this.fl(u); return this.q.r(share(`status IN ('shortlisted','accepted')`, 'proposals', `freelancer_id=$1`), [u.id]); }
  proposalWithdraw(u: AuthUser) { this.fl(u); return this.q.r(share(`status='withdrawn'`, 'proposals', `freelancer_id=$1`), [u.id]); }
  inviteConversion(u: AuthUser) { this.fl(u); return this.q.r(share(`EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=i.job_id AND p.freelancer_id=i.freelancer_id)`, 'job_invites i', `i.freelancer_id=$1`), [u.id]); }
  withinBudget(u: AuthUser) { this.fl(u); return this.q.r(share(`p.bid_amount <= j.budget_max`, 'proposals p JOIN jobs j ON j.id=p.job_id', `p.freelancer_id=$1 AND j.budget_max > 0`), [u.id]); }

  // ----- Client -----
  jobResponse(u: AuthUser) { this.cl(u); return this.q.r(share(`EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id)`, 'jobs j', `j.client_id=$1 AND j.status <> 'draft'`), [u.id]); }
  jobFill(u: AuthUser) { this.cl(u); return this.q.r(share(`EXISTS (SELECT 1 FROM contracts c WHERE c.job_id=j.id)`, 'jobs j', `j.client_id=$1 AND j.status <> 'draft'`), [u.id]); }
  jobCancel(u: AuthUser) { this.cl(u); return this.q.r(share(`status='cancelled'`, 'jobs', `client_id=$1 AND status <> 'draft'`), [u.id]); }
  proposalAcceptReceived(u: AuthUser) { this.cl(u); return this.q.r(share(`p.status='accepted'`, 'proposals p JOIN jobs j ON j.id=p.job_id', `j.client_id=$1`), [u.id]); }
  milestoneRelease(u: AuthUser) { this.cl(u); return this.q.r(share(`m.status='released'`, 'milestones m JOIN contracts c ON c.id=m.contract_id', `c.client_id=$1 AND m.status::text IN ${FUNDED}`), [u.id]); }
}

@Injectable()
export class RatioAdminService {
  constructor(private q: Q) {}
  kycVerified() { return this.q.r(share(`kyc_status='verified'`, 'users', `role <> 'admin'`)); }
  kycRejected() { return this.q.r(share(`kyc_status='rejected'`, 'users', `kyc_status <> 'none'`)); }
  active() { return this.q.r(share(`is_active`, 'users')); }
  anonymized() { return this.q.r(share(`anonymized_at IS NOT NULL`, 'users')); }
  clientsPosted() { return this.q.r(share(`EXISTS (SELECT 1 FROM jobs j WHERE j.client_id=u.id AND j.status <> 'draft')`, 'users u', `u.role='client'`)); }
  freelancersProposed() { return this.q.r(share(`EXISTS (SELECT 1 FROM proposals p WHERE p.freelancer_id=u.id)`, 'users u', `u.role='freelancer'`)); }
  disputeRate() { return this.q.r(share(`EXISTS (SELECT 1 FROM disputes d WHERE d.milestone_id=m.id)`, 'milestones m', `m.status <> 'pending'`)); }
  disputeResolved() { return this.q.r(share(`status::text LIKE 'resolved%'`, 'disputes')); }
  reportResolved() { return this.q.r(share(`status <> 'pending'`, 'reports')); }
  notificationRead() { return this.q.r(share(`read_at IS NOT NULL`, 'notifications')); }
  outboxPublished() { return this.q.r(share(`published_at IS NOT NULL`, 'outbox')); }
}

@Controller()
export class RatioPublicController {
  constructor(private s: RatioPublicService) {}
  @Get('market/ratio/job-to-proposal') a() { return this.s.jobToProposal(); }
  @Get('market/ratio/job-to-contract') b() { return this.s.jobToContract(); }
  @Get('market/ratio/proposal-accept') c() { return this.s.proposalAccept(); }
  @Get('market/ratio/proposal-reject') d() { return this.s.proposalReject(); }
  @Get('market/ratio/proposal-withdraw') e() { return this.s.proposalWithdraw(); }
  @Get('market/ratio/contract-completion') f() { return this.s.contractCompletion(); }
  @Get('market/ratio/contract-cancel') g() { return this.s.contractCancel(); }
  @Get('market/ratio/contract-dispute') h() { return this.s.contractDispute(); }
  @Get('market/ratio/milestone-release') i() { return this.s.milestoneRelease(); }
  @Get('market/ratio/milestone-funded') j() { return this.s.milestoneFunded(); }
  @Get('market/ratio/review-rate') k() { return this.s.reviewRate(); }
  @Get('market/ratio/five-star') l() { return this.s.fiveStar(); }
  @Get('market/ratio/revision-rate') m() { return this.s.revisionRate(); }
  @Get('market/ratio/repeat-client') n() { return this.s.repeatClient(); }
  @Get('market/ratio/invite-response') o() { return this.s.inviteResponse(); }
  @Get('skills/:name/ratio') p(@Param('name') n: string) { return this.s.skillRatio(n); }
}

@Controller()
@UseGuards(AuthGuard)
export class RatioMeController {
  constructor(private s: RatioMeService) {}
  @Get('me/ratio/read-rate') a(@CurrentUser() u: AuthUser) { return this.s.readRate(u); }
  @Get('me/ratio/review-rate') b(@CurrentUser() u: AuthUser) { return this.s.reviewRate(u); }
  @Get('me/ratio/reply-rate') c(@CurrentUser() u: AuthUser) { return this.s.replyRate(u); }
  @Get('me/ratio/completion') d(@CurrentUser() u: AuthUser) { return this.s.completion(u); }
  @Get('me/ratio/cancel') e(@CurrentUser() u: AuthUser) { return this.s.cancel(u); }
  @Get('me/ratio/dispute-rate') f(@CurrentUser() u: AuthUser) { return this.s.disputeRate(u); }
  @Get('me/ratio/revision-rate') g(@CurrentUser() u: AuthUser) { return this.s.revisionRate(u); }
  @Get('me/ratio/repeat-partners') h(@CurrentUser() u: AuthUser) { return this.s.repeatPartners(u); }
  @Get('me/ratio/proposal-accept') i(@CurrentUser() u: AuthUser) { return this.s.proposalAccept(u); }
  @Get('me/ratio/proposal-shortlist') j(@CurrentUser() u: AuthUser) { return this.s.proposalShortlist(u); }
  @Get('me/ratio/proposal-withdraw') k(@CurrentUser() u: AuthUser) { return this.s.proposalWithdraw(u); }
  @Get('me/ratio/invite-conversion') l(@CurrentUser() u: AuthUser) { return this.s.inviteConversion(u); }
  @Get('me/ratio/within-budget') m(@CurrentUser() u: AuthUser) { return this.s.withinBudget(u); }
  @Get('me/ratio/job-response') n(@CurrentUser() u: AuthUser) { return this.s.jobResponse(u); }
  @Get('me/ratio/job-fill') o(@CurrentUser() u: AuthUser) { return this.s.jobFill(u); }
  @Get('me/ratio/job-cancel') p(@CurrentUser() u: AuthUser) { return this.s.jobCancel(u); }
  @Get('me/ratio/accept-received') q(@CurrentUser() u: AuthUser) { return this.s.proposalAcceptReceived(u); }
  @Get('me/ratio/milestone-release') r(@CurrentUser() u: AuthUser) { return this.s.milestoneRelease(u); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class RatioAdminController {
  constructor(private s: RatioAdminService) {}
  @Get('ratio/kyc-verified') a() { return this.s.kycVerified(); }
  @Get('ratio/kyc-rejected') b() { return this.s.kycRejected(); }
  @Get('ratio/active') c() { return this.s.active(); }
  @Get('ratio/anonymized') d() { return this.s.anonymized(); }
  @Get('ratio/clients-posted') e() { return this.s.clientsPosted(); }
  @Get('ratio/freelancers-proposed') f() { return this.s.freelancersProposed(); }
  @Get('ratio/dispute-rate') g() { return this.s.disputeRate(); }
  @Get('ratio/dispute-resolved') h() { return this.s.disputeResolved(); }
  @Get('ratio/report-resolved') i() { return this.s.reportResolved(); }
  @Get('ratio/notification-read') j() { return this.s.notificationRead(); }
  @Get('ratio/outbox-published') k() { return this.s.outboxPublished(); }
}

@Module({
  providers: [Q, RatioPublicService, RatioMeService, RatioAdminService],
  controllers: [RatioPublicController, RatioMeController, RatioAdminController],
})
export class RatioModule {}
