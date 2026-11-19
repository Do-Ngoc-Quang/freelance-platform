import { PublicShell, UserReviewsView } from '@/ui';

export const metadata = { title: 'Đánh giá · Freelance IT Việt Nam' };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicShell><h1 className="mb-4 text-2xl font-semibold text-text-primary">Đánh giá người dùng</h1><UserReviewsView id={id} /></PublicShell>;
}
