import { Equals, IsBoolean, IsOptional } from 'class-validator';
import { Pool, PoolClient } from 'pg';
import { LEGAL_VERSIONS } from './versions';

export class ConsentInput {
  @Equals(true, { message: 'Phải đồng ý Điều khoản sử dụng' }) acceptTerms: boolean;
  @Equals(true, { message: 'Phải đồng ý Chính sách bảo mật' }) acceptPrivacy: boolean;
  @Equals(true, { message: 'Phải xác nhận đủ 18 tuổi' }) confirmAge18: boolean;
  /** Tách riêng, tuỳ chọn: không được gộp vào điều khoản. */
  @IsOptional() @IsBoolean() marketing?: boolean;
}

/** Ghi các đồng ý vào bảng chỉ-thêm trong cùng giao dịch với việc tạo tài khoản. */
export async function recordConsents(c: Pool | PoolClient, userId: string, d: ConsentInput, meta: { ip?: string; ua?: string }) {
  const rows: [string, boolean][] = [['terms', true], ['privacy', true], ['marketing', !!d.marketing]];
  for (const [purpose, granted] of rows) {
    await c.query(
      `INSERT INTO consents(user_id,purpose,version,granted,ip,user_agent) VALUES($1,$2,$3,$4,$5,$6)`,
      [userId, purpose, LEGAL_VERSIONS[purpose as keyof typeof LEGAL_VERSIONS], granted, meta.ip ?? null, meta.ua ?? null]);
  }
  await c.query('UPDATE users SET age_confirmed_at = now() WHERE id = $1', [userId]);
}
