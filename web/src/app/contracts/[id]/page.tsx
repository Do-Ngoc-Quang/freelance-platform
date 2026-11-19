import { AppShell, ContractView, UserBadge } from '@/ui';
import { appNav } from '@/lib/nav';

export const metadata = { title: 'Hợp đồng · Freelance IT Việt Nam' };

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AppShell nav={appNav} current="/dashboard" userLabel={<UserBadge />}><ContractView id={id} /></AppShell>;
}
