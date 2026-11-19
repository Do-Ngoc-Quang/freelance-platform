import { FreelancerProfileView, PublicShell } from '@/ui';

export const metadata = { title: 'Hồ sơ freelancer · Freelance IT Việt Nam' };

export default async function FreelancerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicShell current="/freelancers"><FreelancerProfileView id={id} /></PublicShell>;
}
