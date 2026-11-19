export interface JobRow {
  id: string; title: string; budget_min: string | number | null; budget_max: string | number | null;
  created_at: string; skills?: string[]; status?: string; proposal_count?: number;
}
export interface JobCardData {
  id: string; title: string; budgetMin: number | null; budgetMax: number | null;
  skills: string[]; postedDaysAgo: number; status: 'open'; proposalCount?: number;
}

export function toCard(r: JobRow, now = Date.now()): JobCardData {
  const days = Math.max(0, Math.floor((now - new Date(r.created_at).getTime()) / 86_400_000));
  return {
    id: r.id, title: r.title,
    budgetMin: r.budget_min == null ? null : Number(r.budget_min),
    budgetMax: r.budget_max == null ? null : Number(r.budget_max),
    skills: r.skills ?? [], postedDaysAgo: days, status: 'open', proposalCount: r.proposal_count,
  };
}

export interface JobsPage { items: JobRow[]; nextCursor: string | null }
