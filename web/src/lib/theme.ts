// Chế độ giao diện: theo hệ thống (mặc định), sáng, tối. Lưu trong localStorage của trình duyệt.
export type ThemePref = 'system' | 'light' | 'dark';
export const THEME_KEY = 'ft_theme';

export function readTheme(): ThemePref {
  try { const v = localStorage.getItem(THEME_KEY); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; }
}

export function applyTheme(pref: ThemePref) {
  const el = document.documentElement;
  if (pref === 'system') delete el.dataset.theme; else el.dataset.theme = pref;
  try { if (pref === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, pref); } catch { /* chế độ riêng tư: chỉ áp dụng cho phiên này */ }
}

/** Chạy trong <head> trước khi vẽ trang để không nháy sai màu. Giữ ngắn, không phụ thuộc gì. */
export const themeBootScript =
  `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;
