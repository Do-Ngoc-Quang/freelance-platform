import { FreelancersBrowser, PublicShell } from '@/ui';

export const metadata = { title: 'Freelancer · Freelance IT Việt Nam' };

export default function FreelancersPage() {
  return (
    <PublicShell current="/freelancers">
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Freelancer</h1>
      <FreelancersBrowser />
    </PublicShell>
  );
}
