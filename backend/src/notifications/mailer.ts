/** Cổng gửi thư. Chưa có nhà cung cấp email thật: chỉ có bản giả lập (ghi log, không gửi đi đâu). */
export interface MailMessage {
  /** Khoá idempotent: gửi lại cùng khoá không tạo thư mới. */
  key: string;
  to: string;
  template: string;
  data?: Record<string, unknown>;
}
export interface Mailer { send(m: MailMessage): Promise<void> }
export const MAILER = 'MAILER';

/** Giả lập: giữ thư trong bộ nhớ (để test kiểm tra) và in một dòng log có cấu trúc, không in nội dung nhạy cảm. */
export class FakeMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  private keys = new Set<string>();
  async send(m: MailMessage) {
    if (this.keys.has(m.key)) return;
    this.keys.add(m.key);
    this.sent.push(m);
    if (process.env.NODE_ENV !== 'test') {
      console.log(JSON.stringify({ level: 'info', msg: 'mail.simulated', template: m.template, key: m.key }));
    }
  }
}
