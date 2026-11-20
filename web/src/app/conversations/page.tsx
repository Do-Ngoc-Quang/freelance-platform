import { appNav } from '@/lib/nav';
import { AppShell, ConversationsView, MessageSearch, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Tin nhắn · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/conversations" userLabel={<UserBadge />}>
      <PageHeader title="Tin nhắn" description="Hội thoại theo từng hợp đồng." />
      <MessageSearch />
      <div className="mt-4"><ConversationsView /></div>
    </AppShell>
  );
}
