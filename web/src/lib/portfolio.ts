export interface PortfolioValues { title: string; description: string }
export type PortfolioErrors = Partial<Record<keyof PortfolioValues, string>>;
export const MAX_PORTFOLIO_ITEMS = 20;

export function validatePortfolio(v: PortfolioValues): PortfolioErrors {
  const e: PortfolioErrors = {};
  if (!v.title.trim()) e.title = 'Nhập tên sản phẩm';
  else if (v.title.trim().length > 200) e.title = 'Tên sản phẩm tối đa 200 ký tự';
  if (v.description.length > 2000) e.description = 'Mô tả tối đa 2000 ký tự';
  return e;
}

export const toPortfolioPayload = (v: PortfolioValues) => ({
  title: v.title.trim(),
  ...(v.description.trim() ? { description: v.description.trim() } : {}),
});
