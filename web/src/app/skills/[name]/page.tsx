import { PageHeader, PublicShell, SkillView } from '@/ui';

export const metadata = { title: 'Kỹ năng · Freelance IT Việt Nam' };

export default async function SkillPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const skill = decodeURIComponent(name);
  return <PublicShell><PageHeader title={skill} description="Freelancer nổi bật và việc đang mở cho kỹ năng này." /><SkillView name={skill} /></PublicShell>;
}
