const tints = ['bg-primary-soft text-on-primary-soft', 'bg-accent-soft text-on-accent-soft', 'bg-warning-soft text-on-warning-soft', 'bg-info-soft text-on-info-soft', 'bg-success-soft text-on-success-soft'];
const sizes = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-16 text-xl' };

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  if (parts.length === 0) return '?';
  const pick = parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0];
  return pick.toUpperCase();
}

/** Ảnh đại diện bằng chữ cái đầu; màu nền cố định theo tên. Trang trí: tên luôn hiện cạnh bên. */
export function Avatar({ name, size = 'md' }: { name: string; size?: keyof typeof sizes }) {
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sizes[size]} ${tints[h % tints.length]}`}>
      {initials(name)}
    </span>
  );
}
