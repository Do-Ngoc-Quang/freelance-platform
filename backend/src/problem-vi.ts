/** Dịch thông báo của class-validator và thông báo mặc định của Nest sang tiếng Việt tự nhiên. */
const FIELDS: Record<string, string> = {
  email: 'Email', password: 'Mật khẩu', newPassword: 'Mật khẩu mới', fullName: 'Họ tên', countryCode: 'Quốc gia', role: 'Vai trò',
  title: 'Tiêu đề', description: 'Mô tả', coverLetter: 'Thư chào giá', bidAmount: 'Giá chào', budgetMin: 'Ngân sách tối thiểu',
  budgetMax: 'Ngân sách tối đa', skills: 'Kỹ năng', headline: 'Tiêu đề hồ sơ', bio: 'Giới thiệu', hourlyRate: 'Giá theo giờ',
  availability: 'Tình trạng sẵn sàng', amount: 'Số tiền', milestones: 'Danh sách giai đoạn', dueDate: 'Hạn', reason: 'Lý do', note: 'Ghi chú',
  body: 'Nội dung', rating: 'Điểm đánh giá', comment: 'Nhận xét', outcome: 'Kết quả', freelancerId: 'Mã freelancer', fileKey: 'Tệp đính kèm',
  targetType: 'Loại đối tượng', targetId: 'Mã đối tượng', detail: 'Chi tiết', status: 'Trạng thái', approved: 'Quyết định', token: 'Mã xác nhận',
  acceptTerms: 'Đồng ý điều khoản', acceptPrivacy: 'Đồng ý chính sách bảo mật', confirmAge18: 'Xác nhận đủ 18 tuổi', granted: 'Đồng ý',
};

const RULES: Array<[RegExp, (m: RegExpMatchArray, f: string) => string]> = [
  [/^(\S+) must be longer than or equal to (\d+) characters?$/, (m, f) => `${f} phải có ít nhất ${m[2]} ký tự`],
  [/^(\S+) must be shorter than or equal to (\d+) characters?$/, (m, f) => `${f} tối đa ${m[2]} ký tự`],
  [/^(\S+) must be an email$/, (_m, f) => `${f} không phải địa chỉ email hợp lệ`],
  [/^(\S+) should not be empty$/, (_m, f) => `${f} không được để trống`],
  [/^(\S+) must be a string$/, (_m, f) => `${f} phải là chuỗi ký tự`],
  [/^(\S+) must be an integer number$/, (_m, f) => `${f} phải là số nguyên`],
  [/^(\S+) must be a number.*$/, (_m, f) => `${f} phải là số`],
  [/^(\S+) must not be less than (\d+)$/, (m, f) => `${f} không được nhỏ hơn ${m[2]}`],
  [/^(\S+) must not be greater than (\d+)$/, (m, f) => `${f} không được lớn hơn ${m[2]}`],
  [/^(\S+) must be one of the following values: (.+)$/, (m, f) => `${f} phải là một trong các giá trị: ${m[2]}`],
  [/^(\S+) must be a UUID.*$/, (_m, f) => `${f} không hợp lệ`],
  [/^(\S+) must match .* regular expression$/, (_m, f) => `${f} không đúng định dạng`],
  [/^(\S+) must be an array$/, (_m, f) => `${f} phải là một danh sách`],
  [/^(\S+) must contain at least (\d+) elements$/, (m, f) => `${f} phải có ít nhất ${m[2]} phần tử`],
  [/^(\S+) must be a boolean value$/, (_m, f) => `${f} phải là đúng hoặc sai`],
  [/^(\S+) must be a valid ISO 8601 date string$/, (_m, f) => `${f} không phải ngày hợp lệ`],
  [/^each value in (\S+) must be a string$/, (_m, f) => `Mỗi mục trong ${f} phải là chuỗi ký tự`],
  [/^property (\S+) should not exist$/, (m) => `Trường "${m[1]}" không được phép gửi`],
];

export function translateValidation(msg: string): string {
  for (const [re, fn] of RULES) {
    const m = msg.match(re);
    if (m) { const key = m[1].replace(/\[.*$/, ''); return fn(m, FIELDS[key] ?? key); }
  }
  return msg;
}

/** Thông báo mặc định (tiếng Anh) của Nest: bỏ đi để dùng tiêu đề tiếng Việt của ProblemFilter. */
const DEFAULT_ENGLISH = new Set(['Bad Request', 'Unauthorized', 'Forbidden', 'Forbidden resource', 'Not Found', 'Conflict', 'Payload Too Large', 'Service Unavailable', 'Internal Server Error', 'Too Many Requests']);
export const isDefaultEnglish = (m: string) => DEFAULT_ENGLISH.has(m) || /^Cannot (GET|POST|PUT|DELETE|PATCH) /.test(m) || /^Validation failed/.test(m);
