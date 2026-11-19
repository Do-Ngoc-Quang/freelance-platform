import { describe, expect, it } from 'vitest';
import { parseLegal } from './legal';
import { emptyRegister, toPayload, validateRegister } from './register';
import { LEGAL_DOCS } from '@/generated/legal';

describe('parseLegal', () => {
  it('tách tiêu đề, mục đánh số và chữ đậm', () => {
    const b = parseLegal('# Tiêu đề\n\n1. **Dịch vụ**: nội dung\nđoạn');
    expect(b[0]).toEqual({ type: 'h1', text: 'Tiêu đề' });
    expect(b[1]).toMatchObject({ type: 'item', n: 1 });
    expect((b[1] as any).inline[0]).toEqual({ text: 'Dịch vụ', bold: true });
    expect(b[2].type).toBe('p');
  });
  it('văn bản thật đều có tiêu đề và đánh dấu bản nháp', () => {
    for (const d of Object.values(LEGAL_DOCS)) {
      expect(parseLegal(d)[0].type).toBe('h1');
      expect(d).toContain('BẢN NHÁP');
    }
  });
});

describe('validateRegister', () => {
  it('form rỗng bị chặn đủ các mục bắt buộc', () => {
    expect(Object.keys(validateRegister(emptyRegister)).sort())
      .toEqual(['acceptPrivacy', 'acceptTerms', 'confirmAge18', 'email', 'fullName', 'password', 'role']);
  });
  it('hợp lệ thì không lỗi; tiếp thị không bắt buộc', () => {
    const v = { ...emptyRegister, email: 'a@x.vn', password: 'password123', fullName: 'A', role: 'client' as const,
      acceptTerms: true, acceptPrivacy: true, confirmAge18: true };
    expect(validateRegister(v)).toEqual({});
    expect(toPayload(v)).toMatchObject({ countryCode: 'VN', marketing: false });
  });
});
