/**
 * Phiên bản văn bản pháp lý hiện hành. Nội dung ở docs/legal/ là BẢN NHÁP, CHƯA được luật sư xác nhận.
 * Khi luật sư duyệt: đổi version, đặt LEGAL_CONFIRMED=true (biến môi trường) rồi mới mở cho người dùng thật.
 */
export const LEGAL_VERSIONS = { terms: '0.1-draft', privacy: '0.1-draft', marketing: '0.1-draft' } as const;
export const legalConfirmed = () => process.env.LEGAL_CONFIRMED === 'true';
