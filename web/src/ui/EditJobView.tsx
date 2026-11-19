'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { currentUserId } from '@/lib/session';
import type { JobDetail } from '@/lib/types';
import { PageHeader } from './PageHeader';
import { PostJobForm } from './PostJobForm';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

/** Chủ việc sửa việc đang mở. */
export function EditJobView({ id }: { id: string }) {
  const router = useRouter();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    call<JobDetail>('GET /jobs/{id}', { params: { id } }).then((j) => {
      if (j.client_id !== currentUserId()) setErr('Chỉ chủ việc mới sửa được việc này.');
      else if (j.status !== 'open') setErr('Chỉ sửa được việc đang mở.');
      else setJob(j);
    }).catch((e) => setErr(e instanceof ApiError ? (e.status === 404 ? 'Không tìm thấy việc này' : e.message) : 'Không kết nối được máy chủ'));
  }, [id]);
  if (err) return <Toast kind="danger" message={err} />;
  if (!job) return <Skeleton className="h-56 w-full" />;
  return (
    <>
      <PageHeader title="Sửa việc" description="Cập nhật mô tả, kỹ năng và ngân sách. Chỉ sửa được khi việc còn mở." />
      <PostJobForm job={job} onDone={(jid) => router.push(`/jobs/${jid}`)} />
    </>
  );
}
