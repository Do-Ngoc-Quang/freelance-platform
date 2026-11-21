// @vitest-environment jsdom
import axe from 'axe-core';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AdminShell, AppShell, Button, Card, EmptyState, Field, FlowShell, JobCard, Modal, MoneyAmount, Pagination,
  PublicShell, StatusBadge, Table, Tabs, Toast, RegisterForm, DataSettings, LoginForm, ProposalForm, JobsBrowser, PostJobForm, ProposalsPanel, ForgotPasswordForm, ResetPasswordForm, ChangePasswordForm, ReviewForm, AdminDisputes, UserBadge, JobDetailView, DashboardView, ContractView, LegalDocument, Checkbox,
  ReviewsList, FreelancerProfileView, UserReviewsView, ProfileEditor, FreelancersBrowser, ChatPanel, MyProposalsView, NotificationsView, FilterBar, ReportButton, ContractChat, AdminReports, KycCard,
  SaveButton, SavedView, InvitesView, InviteButton, RecommendedJobs, ContractTimeline, ReceiptButton, NotificationPrefs, AdminPromos, FinanceView, AdminStats, AdminAudit, SimilarJobs, ProfileCompleteness, SessionsView, AdminUsers, DeadlinesView, PendingReviews, RatingBreakdown, CompetitionBadge, AdminOps, AdminContracts, ClientProfileView, ConversationsView, AccountForm, PublicStats, JobMatches, ContractSummary, AdminUserNotes, TasksView, InsightsView, SkillView, PopularSkills, SecurityCard, MessageSearch, AdminInsights, OutlookView, MarketPulse, AdminPulse, QualityView, MarketLens, AdminLens, MarketAtlas, JourneyView, AdminAtlas, MarketRadar, RhythmView, AdminRadar, MarketTempo, PaceView, AdminTempo, MarketMosaic, MosaicView, AdminMosaic,
} from './index';

const nav = [{ href: '/a', label: 'Tổng quan' }, { href: '/b', label: 'Job' }];

async function violations(node: React.ReactElement) {
  document.body.innerHTML = renderToStaticMarkup(node);
  // jsdom không tính được màu thực tế; độ tương phản đã được kiểm tra ở bước tokens (scripts/contrast.mjs).
  const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
}

afterEach(() => { document.body.innerHTML = ''; });

describe('axe: không có vi phạm khả năng truy cập', () => {
  const cases: Array<[string, React.ReactElement]> = [
    ['PublicShell', <PublicShell key="p">nội dung</PublicShell>],
    ['AppShell', <AppShell key="a" nav={nav} current="/a" userLabel="Quang">x</AppShell>],
    ['AdminShell', <AdminShell key="ad" nav={nav} userLabel="Admin" alert="Bảo trì">x</AdminShell>],
    ['FlowShell', <FlowShell key="f" title="Đăng job" steps={['A', 'B']} currentStep={0} actions={<Button>Tiếp tục</Button>}>x</FlowShell>],
    ['Field có lỗi', <Field key="fl" label="Tiêu đề" error="Bắt buộc" />],
    ['Card + Badge + Money', <Card key="c"><StatusBadge kind="job" value="open" /><MoneyAmount amount={1000} /></Card>],
    ['Table', <Table key="t" caption="Ds" columns={[{ key: 'a', header: 'Tên', cell: (r: { a: string }) => r.a }]} rows={[{ a: 'x' }]} rowKey={(r) => r.a} />],
    ['Tabs', <Tabs key="tb" tabs={[{ id: 'a', label: 'A', content: 'a' }, { id: 'b', label: 'B', content: 'b' }]} />],
    ['Modal', <Modal key="m" open={false} title="Xác nhận" onClose={() => {}}>nd</Modal>],
    ['Pagination', <Pagination key="pg" page={2} totalPages={3} hrefFor={(p) => `?p=${p}`} />],
    ['EmptyState', <EmptyState key="e" title="Chưa có" description="Mô tả" />],
    ['JobCard', <JobCard key="j" job={{ id: 'j1', title: 'Xây API', budgetMin: 1, budgetMax: 2, skills: ['NestJS'], postedDaysAgo: 1, status: 'open' }} />],
    ['SavedView', <SavedView key="sv" />],
    ['InvitesView', <InvitesView key="iv" />],
    ['InviteButton', <InviteButton key="ib" freelancerId="f1" />],
    ['SaveButton', <SaveButton key="sb" kind="job" id="j1" />],
    ['RecommendedJobs', <RecommendedJobs key="rj" />],
    ['ContractTimeline', <ContractTimeline key="ct" contractId="c1" currency="VND" />],
    ['ReceiptButton', <ReceiptButton key="rb" milestoneId="m1" title="Giai đoạn 1" />],
    ['NotificationPrefs', <NotificationPrefs key="np" />],
    ['AdminPromos', <AdminPromos key="ap" />],
    ['FinanceView', <FinanceView key="fv" />],
    ['AdminStats', <AdminStats key="as" />],
    ['AdminAudit', <AdminAudit key="aa" />],
    ['SimilarJobs', <SimilarJobs key="sj" jobId="j1" />],
    ['ProfileCompleteness', <ProfileCompleteness key="pc" />],
    ['SessionsView', <SessionsView key="se" />],
    ['AdminUsers', <AdminUsers key="au" />],
    ['DeadlinesView', <DeadlinesView key="dl" />],
    ['PendingReviews', <PendingReviews key="pr" />],
    ['RatingBreakdown', <RatingBreakdown key="rb" userId="u1" />],
    ['CompetitionBadge', <CompetitionBadge key="cb2" jobId="j1" />],
    ['AdminOps', <AdminOps key="ao" />],
    ['AdminContracts', <AdminContracts key="ac" />],
    ['ClientProfileView', <ClientProfileView key="cp" id="u1" />],
    ['ConversationsView', <ConversationsView key="cv2" />],
    ['AccountForm', <AccountForm key="af" />],
    ['PublicStats', <PublicStats key="ps" />],
    ['JobMatches', <JobMatches key="jm" jobId="j1" />],
    ['ContractSummary', <ContractSummary key="cs" contractId="c1" />],
    ['AdminUserNotes', <AdminUserNotes key="an" userId="u1" />],
    ['RegisterForm', <RegisterForm key="rf" />],
    ['DataSettings', <DataSettings key="ds" />],
    ['LegalDocument', <LegalDocument key="ld" source={'# Điều khoản\n\n1. **A**: b'} />],
    ['Checkbox có lỗi', <Checkbox key="cb" label="Đồng ý" error="Bắt buộc" />],
    ['LoginForm', <LoginForm key="lf" />],
    ['ProposalForm', <ProposalForm key="pf" jobId="j1" />],
    ['JobDetailView (đang tải)', <JobDetailView key="jd" id="j1" />],
    ['DashboardView (đang tải)', <DashboardView key="db" />],
    ['ContractView (đang tải)', <ContractView key="cv" id="c1" />],
    ['JobsBrowser', <JobsBrowser key="jb" />],
    ['PostJobForm', <PostJobForm key="pj" />],
    ['ProposalsPanel', <ProposalsPanel key="pp" jobId="j1" />],
    ['ForgotPasswordForm', <ForgotPasswordForm key="fp" />],
    ['ResetPasswordForm', <ResetPasswordForm key="rp" token="t" />],
    ['FilterBar', <FilterBar key="fb" idPrefix="t" q="" onQ={() => {}} status="" onStatus={() => {}} options={{ a: 'A' }} label="Tìm hợp đồng" />],
    ['ReportButton', <ReportButton key="rb" targetType="job" targetId="j1" />],
    ['ContractChat', <ContractChat key="cc" contractId="c1" />],
    ['AdminReports', <AdminReports key="ar" />],
    ['KycCard', <KycCard key="kc" />],
    ['ChangePasswordForm', <ChangePasswordForm key="cp" />],
    ['ReviewForm', <ReviewForm key="rv" contractId="c1" />],
    ['AdminDisputes', <AdminDisputes key="ad2" />],
    ['UserBadge', <UserBadge key="ub" />],
    ['ReviewsList (đang tải)', <ReviewsList key="rl" userId="u1" />],
    ['FreelancerProfileView (đang tải)', <FreelancerProfileView key="fv" id="u1" />],
    ['UserReviewsView', <UserReviewsView key="uv" id="u1" />],
    ['ProfileEditor (đang tải)', <ProfileEditor key="pe" />],
    ['FreelancersBrowser', <FreelancersBrowser key="fb" />],
    ['ChatPanel', <ChatPanel key="ch" jobId="j1" freelancerId="u1" />],
    ['MyProposalsView (đang tải)', <MyProposalsView key="mp" />],
    ['NotificationsView (đang tải)', <NotificationsView key="nv" />],
    ['Toast', <Toast key="to" kind="danger" message="Lỗi" />],
    ['TasksView', <TasksView key="tv" />],
    ['InsightsView', <InsightsView key="iv" />],
    ['SkillView', <SkillView key="sv" name="Go" />],
    ['PopularSkills', <PopularSkills key="ps" />],
    ['SecurityCard', <SecurityCard key="sc" />],
    ['MessageSearch', <MessageSearch key="ms" />],
    ['AdminInsights', <AdminInsights key="ai" />],
    ['OutlookView', <OutlookView key="ov" />],
    ['MarketPulse', <MarketPulse key="mpl" />],
    ['AdminPulse', <AdminPulse key="ap" />],
    ['QualityView', <QualityView key="qv" />],
    ['MarketLens', <MarketLens key="ml" />],
    ['AdminLens', <AdminLens key="al" />],
    ['MarketAtlas', <MarketAtlas key="ma" />],
    ['JourneyView', <JourneyView key="jv" />],
    ['AdminAtlas', <AdminAtlas key="aa" />],
    ['MarketRadar', <MarketRadar key="mr" />],
    ['RhythmView', <RhythmView key="rv" />],
    ['AdminRadar', <AdminRadar key="ar" />],
    ['MarketTempo', <MarketTempo key="mt" />],
    ['PaceView', <PaceView key="pv" />],
    ['AdminTempo', <AdminTempo key="at" />],
    ['MarketMosaic', <MarketMosaic key="mm" />],
    ['MosaicView', <MosaicView key="mv" />],
    ['AdminMosaic', <AdminMosaic key="am" />],
  ];
  for (const [name, node] of cases) {
    it(name, async () => expect(await violations(node)).toEqual([]));
  }
});
