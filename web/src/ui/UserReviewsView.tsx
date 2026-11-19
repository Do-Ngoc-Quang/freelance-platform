'use client';
import { ReviewsList } from './ReviewsList';

/** Trang đánh giá của một người dùng bất kỳ (ví dụ chủ việc). */
export function UserReviewsView({ id }: { id: string }) {
  return <div className="max-w-3xl"><ReviewsList userId={id} /></div>;
}
