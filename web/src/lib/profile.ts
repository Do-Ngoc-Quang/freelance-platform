export const AVAILABILITY: Record<string, string> = { available: 'Sẵn sàng nhận việc', busy: 'Đang bận', away: 'Tạm vắng' };

export interface ProfileValues { headline: string; bio: string; hourlyRate: string; availability: string; skills: string }
export type ProfileErrors = Partial<Record<keyof ProfileValues, string>>;

export function validateProfile(v: ProfileValues): ProfileErrors {
  const e: ProfileErrors = {};
  if (v.headline.trim().length < 5) e.headline = 'Tiêu đề hồ sơ cần ít nhất 5 ký tự';
  if (v.hourlyRate.trim()) {
    const n = Number(v.hourlyRate.replace(/[.,\s]/g, ''));
    if (!Number.isInteger(n) || n < 0) e.hourlyRate = 'Nhập số tiền là số nguyên không âm (đồng/giờ)';
  }
  if (!['available', 'busy', 'away'].includes(v.availability)) e.availability = 'Trạng thái không hợp lệ';
  return e;
}

export const parseSkills = (s: string) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))];

export function toProfilePayload(v: ProfileValues) {
  const rate = v.hourlyRate.trim() ? Number(v.hourlyRate.replace(/[.,\s]/g, '')) : undefined;
  return {
    headline: v.headline.trim(),
    ...(v.bio.trim() ? { bio: v.bio.trim() } : {}),
    ...(rate !== undefined ? { hourlyRate: rate } : {}),
    availability: v.availability,
    skills: parseSkills(v.skills),
  };
}

/** Số sao dạng chữ cho người dùng đọc màn hình: "4,5 trên 5". */
export const ratingText = (avg: number | string | null | undefined) => (avg == null ? 'Chưa có đánh giá' : `${Number(avg).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} trên 5`);
