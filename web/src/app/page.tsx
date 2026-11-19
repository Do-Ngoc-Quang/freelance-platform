import { Button, Card, Field, MoneyAmount, PublicShell, StatusBadge } from '@/ui';

// Trang tạm để xem bộ component; sẽ thay bằng trang chủ công khai ở bước tiếp theo.
export default function Home() {
  return (
    <PublicShell>
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-3xl font-semibold">Bộ giao diện nền sáng</h1>
      <Card className="flex flex-col gap-4">
        <Field label="Tiêu đề job" hint="Ngắn gọn, nêu rõ công nghệ." placeholder="Ví dụ: Xây API NestJS" />
        <Field label="Ngân sách" error="Vui lòng nhập số tiền hợp lệ." defaultValue="abc" />
        <div className="flex flex-wrap gap-2">
          <Button>Đăng job</Button>
          <Button variant="secondary">Lưu nháp</Button>
          <Button variant="ghost">Hủy</Button>
          <Button variant="danger">Hủy hợp đồng</Button>
          <Button loading>Đang gửi</Button>
        </div>
      </Card>
      <Card className="flex flex-wrap items-center gap-3">
        <StatusBadge kind="milestone" value="funded" />
        <StatusBadge kind="milestone" value="submitted" />
        <StatusBadge kind="milestone" value="released" />
        <StatusBadge kind="milestone" value="disputed" />
        <MoneyAmount amount={1500000} className="font-semibold" />
      </Card>
    </div>
    </PublicShell>
  );
}
