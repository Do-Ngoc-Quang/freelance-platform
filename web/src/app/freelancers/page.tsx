import { FreelancersBrowser, PageHeader, PublicShell } from '@/ui';

export const metadata = { title: 'Freelancer · Freelance IT Việt Nam' };

export default function FreelancersPage() {
  return (
    <PublicShell current="/freelancers">
      <PageHeader title="Freelancer" description="Tìm người phù hợp theo kỹ năng, kinh nghiệm và đánh giá." />
      <FreelancersBrowser />
    </PublicShell>
  );
}
