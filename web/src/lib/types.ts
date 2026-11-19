// Kiểu phản hồi API (cột DB dạng snake_case; số tiền bigint trả về dạng chuỗi).
export interface JobDetail {
  id: string; client_id: string; title: string; description: string; status: string; currency: string;
  budget_min: string | number | null; budget_max: string | number | null; skills: string[]; created_at: string;
  proposal_count?: number; client_stats?: { jobsPosted: number; hires: number; completed: number };
}
export interface Milestone {
  id: string; position: number; title: string; amount: string | number; status: string; due_date: string | null;
  revision_count?: number; revision_note?: string | null; submission_note?: string | null; submission_file_key?: string | null;
}
export interface Contract {
  id: string; job_id: string; client_id: string; freelancer_id: string; currency: string; status: string; created_at: string;
  milestones?: Milestone[];
}

export interface FreelancerRow {
  id: string; full_name: string; headline: string; hourly_rate: string | number | null; currency: string;
  availability: string; rating_avg: string | number; rating_count: number; skills: string[];
}
export interface PortfolioItem { id: string; title: string; description: string | null; file_key?: string | null; created_at: string }
export interface FreelancerProfile extends FreelancerRow { bio: string | null; verified?: boolean; portfolio?: PortfolioItem[]; stats?: { completedContracts: number; activeContracts: number; repeatClients: number } }
export interface ReviewItem { id: string; contract_id: string; author_id: string; author_name: string; rating: number; comment: string | null; reply?: string | null; replied_at?: string | null; created_at: string }
export interface ReviewsResult { count: number; average: number | null; reviews: ReviewItem[] }
export interface MyProposal {
  id: string; job_id: string; job_title: string; job_status: string; cover_letter: string; bid_amount: string | number; status: string; created_at: string;
}
export interface NotificationItem { id: number | string; type: string; title: string; link: string | null; read_at: string | null; created_at: string }
export interface ChatMessage { id: number | string; sender_id: string; body: string; created_at: string }

export interface ContractChatPage { items: (ChatMessage & { contract_id: string })[]; nextCursor: string | null; unread: number }
export interface FreelancerPage { items: FreelancerRow[]; nextCursor: string | null }
export interface ReportRow {
  id: string; reporter_name: string; target_type: 'job' | 'user' | 'message'; target_id: string; reason: string;
  detail: string | null; status: string; note: string | null; report_count: number; created_at: string;
}
export interface AuditRow { id: number | string; action: string; entity: string; entity_id: string; detail: unknown; created_at: string; actor_id: string | null; actor_name: string | null }
export interface AuditPage { items: AuditRow[]; nextCursor: string | null }
