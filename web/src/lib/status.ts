/** Nguồn duy nhất cho nhãn và màu trạng thái (docs/design/05-web-ui-spec.md, mục 6). */
export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';
export type StatusKind = 'job' | 'proposal' | 'milestone';

const MAP: Record<StatusKind, Record<string, { label: string; tone: Tone }>> = {
  job: {
    open: { label: 'Đang mở', tone: 'info' },
    in_progress: { label: 'Đang thực hiện', tone: 'info' },
    closed: { label: 'Đã đóng', tone: 'neutral' },
    draft: { label: 'Bản nháp', tone: 'neutral' },
    cancelled: { label: 'Đã hủy', tone: 'neutral' },
  },
  proposal: {
    submitted: { label: 'Đã gửi', tone: 'neutral' },
    shortlisted: { label: 'Được chọn vào danh sách', tone: 'info' },
    accepted: { label: 'Được nhận', tone: 'success' },
    rejected: { label: 'Không được chọn', tone: 'neutral' },
    withdrawn: { label: 'Đã rút', tone: 'neutral' },
  },
  milestone: {
    pending: { label: 'Chưa nạp tiền', tone: 'warning' },
    funded: { label: 'Đã nạp, đang giữ an toàn', tone: 'info' },
    submitted: { label: 'Chờ duyệt', tone: 'warning' },
    approved: { label: 'Đã duyệt', tone: 'success' },
    released: { label: 'Đã chuyển cho freelancer', tone: 'success' },
    refunded: { label: 'Đã hoàn tiền', tone: 'neutral' },
    disputed: { label: 'Đang tranh chấp', tone: 'danger' },
  },
};

export function statusInfo(kind: StatusKind, value: string) {
  const s = MAP[kind][value];
  if (!s) throw new Error(`Trạng thái không xác định: ${kind}/${value}`);
  return s;
}
export const allStatuses = MAP;
