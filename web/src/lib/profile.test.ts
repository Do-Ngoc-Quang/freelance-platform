import { describe, expect, it } from 'vitest';
import { parseSkills, ratingText, toProfilePayload, validateProfile } from './profile';
import { roleFromToken } from './session';

const base = { headline: 'Backend NestJS', bio: '', hourlyRate: '', availability: 'available', skills: '' };

describe('hồ sơ freelancer', () => {
  it('kiểm tra tiêu đề, giá giờ và trạng thái', () => {
    expect(validateProfile(base)).toEqual({});
    expect(validateProfile({ ...base, headline: 'ab' }).headline).toMatch(/ít nhất/);
    expect(validateProfile({ ...base, hourlyRate: 'abc' }).hourlyRate).toMatch(/không âm/);
    expect(validateProfile({ ...base, hourlyRate: '-5' }).hourlyRate).toBeDefined();
    expect(validateProfile({ ...base, availability: 'x' }).availability).toBeDefined();
  });
  it('payload: bỏ trường rỗng, đổi giá về số nguyên, kỹ năng không trùng', () => {
    expect(toProfilePayload({ ...base, bio: ' Giới thiệu ', hourlyRate: '300.000', skills: 'NestJS, Postgres, NestJS,, ' }))
      .toEqual({ headline: 'Backend NestJS', bio: 'Giới thiệu', hourlyRate: 300000, availability: 'available', skills: ['NestJS', 'Postgres'] });
    expect(toProfilePayload(base)).toEqual({ headline: 'Backend NestJS', availability: 'available', skills: [] });
    expect(parseSkills('')).toEqual([]);
  });
  it('văn bản điểm đánh giá', () => {
    expect(ratingText(null)).toBe('Chưa có đánh giá');
    expect(ratingText('4.50')).toMatch(/^4,5 trên 5$/);
  });
});

describe('điều hướng theo vai trò', () => {
  it('đọc vai trò từ token (chỉ để hiển thị)', () => {
    const t = `h.${Buffer.from(JSON.stringify({ role: 'freelancer' })).toString('base64url')}.s`;
    expect(roleFromToken(t)).toBe('freelancer');
    expect(roleFromToken('rác')).toBeNull();
  });
});

import { toPortfolioPayload, validatePortfolio } from './portfolio';
describe('portfolio', () => {
  it('kiểm tra tên và độ dài mô tả', () => {
    expect(validatePortfolio({ title: ' ', description: '' }).title).toBeDefined();
    expect(validatePortfolio({ title: 'x'.repeat(201), description: '' }).title).toMatch(/200/);
    expect(validatePortfolio({ title: 'ok', description: 'y'.repeat(2001) }).description).toMatch(/2000/);
    expect(validatePortfolio({ title: 'ok', description: '' })).toEqual({});
  });
  it('payload bỏ mô tả rỗng và cắt khoảng trắng', () => {
    expect(toPortfolioPayload({ title: ' A ', description: '  ' })).toEqual({ title: 'A' });
    expect(toPortfolioPayload({ title: 'A', description: ' d ' })).toEqual({ title: 'A', description: 'd' });
  });
});
