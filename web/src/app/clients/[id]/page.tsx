import { ClientProfileView, PageHeader, PublicShell } from '@/ui';

export const metadata = { title: 'Khách hàng · Freelance IT Việt Nam' };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicShell><PageHeader title="Hồ sơ khách hàng" /><ClientProfileView id={id} /></PublicShell>;
}
