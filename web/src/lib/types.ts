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
