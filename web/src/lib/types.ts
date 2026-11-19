// Kiểu phản hồi API (cột DB dạng snake_case; số tiền bigint trả về dạng chuỗi).
export interface JobDetail {
  id: string; client_id: string; title: string; description: string; status: string; currency: string;
  budget_min: string | number | null; budget_max: string | number | null; skills: string[]; created_at: string;
}
export interface Milestone { id: string; position: number; title: string; amount: string | number; status: string; due_date: string | null }
export interface Contract {
  id: string; job_id: string; client_id: string; freelancer_id: string; currency: string; status: string; created_at: string;
  milestones?: Milestone[];
}

export interface FreelancerRow {
  id: string; full_name: string; headline: string; hourly_rate: string | number | null; currency: string;
  availability: string; rating_avg: string | number; rating_count: number; skills: string[];
}
export interface PortfolioItem { id: string; title: string; description: string | null; created_at: string }
export interface FreelancerProfile extends FreelancerRow { bio: string | null; portfolio?: PortfolioItem[] }
export interface ReviewItem { id: string; contract_id: string; author_id: string; author_name: string; rating: number; comment: string | null; created_at: string }
export interface ReviewsResult { count: number; average: number | null; reviews: ReviewItem[] }
export interface MyProposal {
  id: string; job_id: string; job_title: string; job_status: string; cover_letter: string; bid_amount: string | number; status: string; created_at: string;
}
export interface NotificationItem { id: number | string; type: string; title: string; link: string | null; read_at: string | null; created_at: string }
export interface ChatMessage { id: number | string; sender_id: string; body: string; created_at: string }
