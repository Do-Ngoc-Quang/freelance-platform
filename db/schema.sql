-- Freelance marketplace MVP schema (PostgreSQL 15+)
-- Money is stored as integer minor units (VND has no decimals; USD cents).
-- Every money movement is an append-only row in ledger_entries.

CREATE EXTENSION IF NOT EXISTS citext;

CREATE TYPE user_role        AS ENUM ('client', 'freelancer', 'admin');
CREATE TYPE job_status       AS ENUM ('draft', 'open', 'in_progress', 'closed', 'cancelled');
CREATE TYPE proposal_status  AS ENUM ('submitted', 'shortlisted', 'accepted', 'rejected', 'withdrawn');
CREATE TYPE contract_status  AS ENUM ('active', 'completed', 'cancelled', 'disputed');
CREATE TYPE milestone_status AS ENUM ('pending', 'funded', 'submitted', 'approved', 'released', 'refunded', 'disputed');
CREATE TYPE dispute_status   AS ENUM ('open', 'under_review', 'resolved_client', 'resolved_freelancer', 'resolved_split');
CREATE TYPE kyc_status       AS ENUM ('none', 'pending', 'verified', 'rejected');

CREATE TABLE users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          citext NOT NULL UNIQUE,
  password_hash  text,
  role           user_role NOT NULL,
  full_name      text NOT NULL,
  country_code   char(2) NOT NULL,
  kyc_status     kyc_status NOT NULL DEFAULT 'none',
  is_active      boolean NOT NULL DEFAULT true,
  age_confirmed_at timestamptz,      -- người dùng xác nhận đủ 18 tuổi
  anonymized_at  timestamptz,        -- đã ẩn danh theo yêu cầu xoá dữ liệu
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Phiên đăng nhập thu hồi được: token chứa sid, mỗi request kiểm tra phiên còn hiệu lực.
CREATE TABLE sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX sessions_user_idx ON sessions(user_id) WHERE revoked_at IS NULL;

CREATE TABLE freelancer_profiles (
  user_id        uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  headline       text NOT NULL,
  bio            text,
  hourly_rate    bigint CHECK (hourly_rate >= 0),
  currency       char(3) NOT NULL DEFAULT 'VND',
  availability   text NOT NULL DEFAULT 'available' CHECK (availability IN ('available','busy','away')),
  rating_avg     numeric(3,2) NOT NULL DEFAULT 0 CHECK (rating_avg BETWEEN 0 AND 5),
  rating_count   integer NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  tax_code       text CHECK (tax_code ~ '^[0-9]{10}(-[0-9]{3})?$')  -- mã số thuế (tuỳ chọn), định dạng 10 hoặc 13 số
);

CREATE TABLE skills (
  id    serial PRIMARY KEY,
  name  citext NOT NULL UNIQUE
);

CREATE TABLE freelancer_skills (
  freelancer_id uuid NOT NULL REFERENCES freelancer_profiles(user_id) ON DELETE CASCADE,
  skill_id      integer NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (freelancer_id, skill_id)
);
CREATE INDEX freelancer_skills_skill_idx ON freelancer_skills(skill_id);

CREATE TABLE portfolio_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  freelancer_id uuid NOT NULL REFERENCES freelancer_profiles(user_id) ON DELETE CASCADE,
  title         text NOT NULL,
  description   text,
  file_key      text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX portfolio_items_freelancer_idx ON portfolio_items(freelancer_id);

CREATE TABLE jobs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id     uuid NOT NULL REFERENCES users(id),
  title         text NOT NULL,
  description   text NOT NULL,
  budget_min    bigint CHECK (budget_min >= 0),
  budget_max    bigint CHECK (budget_max >= budget_min),
  currency      char(3) NOT NULL DEFAULT 'VND',
  status        job_status NOT NULL DEFAULT 'draft',
  search        tsvector GENERATED ALWAYS AS (
                  to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(description,''))
                ) STORED,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX jobs_open_idx   ON jobs(created_at DESC) WHERE status = 'open';
CREATE INDEX jobs_client_idx ON jobs(client_id);
CREATE INDEX jobs_search_idx ON jobs USING gin(search);

CREATE TABLE job_skills (
  job_id   uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  skill_id integer NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (job_id, skill_id)
);
CREATE INDEX job_skills_skill_idx ON job_skills(skill_id);

CREATE TABLE proposals (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id        uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  freelancer_id uuid NOT NULL REFERENCES users(id),
  cover_letter  text NOT NULL,
  bid_amount    bigint NOT NULL CHECK (bid_amount > 0),
  status        proposal_status NOT NULL DEFAULT 'submitted',
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, freelancer_id)
);
CREATE INDEX proposals_freelancer_idx ON proposals(freelancer_id);

CREATE TABLE contracts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id        uuid NOT NULL REFERENCES jobs(id),
  proposal_id   uuid NOT NULL UNIQUE REFERENCES proposals(id),
  client_id     uuid NOT NULL REFERENCES users(id),
  freelancer_id uuid NOT NULL REFERENCES users(id),
  currency      char(3) NOT NULL,
  platform_fee_bps integer NOT NULL CHECK (platform_fee_bps BETWEEN 0 AND 5000),
  status        contract_status NOT NULL DEFAULT 'active',
  promo_code    text,                        -- mã giảm phí đã áp dụng (phí đã trừ vào platform_fee_bps)
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (client_id <> freelancer_id)
);
CREATE INDEX contracts_client_idx     ON contracts(client_id);
CREATE INDEX contracts_freelancer_idx ON contracts(freelancer_id);

CREATE TABLE milestones (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  position    integer NOT NULL CHECK (position > 0),
  title       text NOT NULL,
  amount      bigint NOT NULL CHECK (amount > 0),
  due_date    date,
  status      milestone_status NOT NULL DEFAULT 'pending',
  revision_count integer NOT NULL DEFAULT 0 CHECK (revision_count BETWEEN 0 AND 3), -- số lần client yêu cầu chỉnh sửa
  revision_note  text,                                                               -- ghi chú của lần yêu cầu gần nhất
  reminded_at    timestamptz,                                                        -- đã nhắc sắp đến hạn (mỗi milestone nhắc một lần)
  submission_note     text,                                                          -- lời nhắn kèm bài nộp
  submission_file_key text,                                                          -- tệp đính kèm bài nộp (files.key)
  UNIQUE (contract_id, position)
);

-- Append-only ledger. Never UPDATE or DELETE rows.
CREATE TABLE ledger_entries (
  id              bigserial PRIMARY KEY,
  idempotency_key text NOT NULL UNIQUE,
  milestone_id    uuid REFERENCES milestones(id),
  account         text NOT NULL CHECK (account IN ('client','escrow','freelancer','platform_fee','refund')),
  user_id         uuid REFERENCES users(id),
  amount          bigint NOT NULL,
  currency        char(3) NOT NULL,
  provider_ref    text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_milestone_idx ON ledger_entries(milestone_id);
CREATE INDEX ledger_user_idx      ON ledger_entries(user_id);

CREATE TABLE messages (
  id          bigserial PRIMARY KEY,
  job_id      uuid REFERENCES jobs(id) ON DELETE CASCADE,
  contract_id uuid REFERENCES contracts(id) ON DELETE CASCADE,
  sender_id   uuid NOT NULL REFERENCES users(id),
  -- Chat theo job là luồng riêng giữa chủ job và MỘT freelancer; cột này xác định luồng (NULL = tin cũ/chat theo hợp đồng).
  thread_freelancer_id uuid REFERENCES users(id),
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (job_id IS NOT NULL OR contract_id IS NOT NULL)
);
CREATE INDEX messages_job_idx      ON messages(job_id, created_at);
CREATE INDEX messages_thread_idx   ON messages(job_id, thread_freelancer_id, created_at);
CREATE INDEX messages_contract_idx ON messages(contract_id, created_at);

CREATE TABLE reviews (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES contracts(id),
  author_id   uuid NOT NULL REFERENCES users(id),
  target_id   uuid NOT NULL REFERENCES users(id),
  rating      smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     text,
  reply       text,                          -- người được đánh giá trả lời công khai một lần
  replied_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contract_id, author_id)
);

CREATE TABLE disputes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id uuid NOT NULL REFERENCES milestones(id),
  opened_by    uuid NOT NULL REFERENCES users(id),
  reason       text NOT NULL,
  status       dispute_status NOT NULL DEFAULT 'open',
  resolution_note text,
  resolved_by  uuid REFERENCES users(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz
);
CREATE UNIQUE INDEX disputes_one_open_idx ON disputes(milestone_id)
  WHERE status IN ('open','under_review');

CREATE TABLE audit_log (
  id         bigserial PRIMARY KEY,
  actor_id   uuid REFERENCES users(id),
  action     text NOT NULL,
  entity     text NOT NULL,
  entity_id  text NOT NULL,
  detail     jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_entity_idx ON audit_log(entity, entity_id);

-- Outbox giao dịch: sự kiện miền được ghi cùng giao dịch với dữ liệu, rồi một worker phát đi.
CREATE TABLE outbox (
  id             bigserial PRIMARY KEY,
  event_type     text NOT NULL,
  aggregate_type text NOT NULL,
  aggregate_id   text NOT NULL,
  payload        jsonb NOT NULL DEFAULT '{}',
  created_at     timestamptz NOT NULL DEFAULT now(),
  published_at   timestamptz
);
CREATE INDEX outbox_unpublished_idx ON outbox(id) WHERE published_at IS NULL;

-- Thông báo trong ứng dụng: worker outbox ghi mỗi (sự kiện, người nhận) đúng một dòng (UNIQUE giữ idempotent).
CREATE TABLE notifications (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id   bigint NOT NULL,
  type       text NOT NULL,
  title      text NOT NULL,
  link       text,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
CREATE INDEX notifications_user_idx ON notifications(user_id, id DESC);

-- ===== Pháp lý / quyền dữ liệu (VN). Văn bản pháp lý: chưa xác nhận, xem docs/legal/ =====

-- Đồng ý theo từng mục đích và từng phiên bản văn bản; chỉ thêm, không sửa (bằng chứng đã đồng ý).
CREATE TABLE consents (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose     text NOT NULL CHECK (purpose IN ('terms','privacy','marketing')),
  version     text NOT NULL,
  granted     boolean NOT NULL,
  ip          text,
  user_agent  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consents_user_idx ON consents(user_id, purpose, id DESC);

-- Yêu cầu của chủ thể dữ liệu: xuất dữ liệu, xoá/ẩn danh.
CREATE TABLE data_requests (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('export','delete','restrict','rectify')),
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','rejected')),
  reason       text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

-- Nhật ký kiểm toán và sổ cái không được sửa/xoá (kể cả bởi lỗi code).
CREATE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END $$;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER ledger_append_only BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER consents_append_only BEFORE UPDATE OR DELETE ON consents
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Tương thích Supabase: PostgREST công khai schema public, nên bật RLS (không có policy = từ chối anon/authenticated).
-- Backend NestJS kết nối bằng vai trò chủ sở hữu (postgres/service) nên bỏ qua RLS.
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- ===== Bảo mật đăng nhập: giới hạn tốc độ và đặt lại mật khẩu =====

-- Mỗi lần đăng nhập sai ghi một dòng; đăng nhập đúng xoá các dòng của email đó.
CREATE TABLE login_failures (
  id         bigserial PRIMARY KEY,
  email      citext NOT NULL,
  ip         text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_failures_email_idx ON login_failures(email, created_at);

-- Chỉ lưu băm SHA-256 của mã đặt lại; mã dùng một lần, hết hạn nhanh.
CREATE TABLE password_resets (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE login_failures ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_resets ENABLE ROW LEVEL SECURITY;

-- ===== Quyền dữ liệu bổ sung: hạn chế xử lý, thông báo vi phạm =====
ALTER TABLE users ADD COLUMN processing_restricted_at timestamptz; -- yêu cầu hạn chế xử lý dữ liệu

-- Sự kiện vi phạm dữ liệu: ghi thời điểm phát hiện để theo dõi hạn thông báo (xem docs/legal/PHAP-LY.md, chưa xác nhận).
CREATE TABLE data_breaches (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  detected_at           timestamptz NOT NULL DEFAULT now(),
  description           text NOT NULL,
  affected_count        integer,
  authority_notified_at timestamptz,
  users_notified_at     timestamptz,
  created_by            uuid REFERENCES users(id)
);
ALTER TABLE data_breaches ENABLE ROW LEVEL SECURITY;

-- Báo cáo vi phạm: người dùng báo job/người dùng/tin nhắn; admin xử lý. Mỗi người chỉ báo một lần cho mỗi đối tượng.
CREATE TABLE reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('job','user','message')),
  target_id   text NOT NULL,
  reason      text NOT NULL CHECK (reason IN ('spam','fraud','abuse','off_platform','other')),
  detail      text,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  resolved_by uuid REFERENCES users(id),
  resolved_at timestamptz,
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, target_type, target_id)
);
CREATE INDEX reports_status_idx ON reports(status, created_at);

-- Trạng thái đã đọc của chat theo hợp đồng: tin có id lớn hơn last_message_id là chưa đọc.
CREATE TABLE message_reads (
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contract_id     uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  last_message_id bigint NOT NULL,
  PRIMARY KEY (user_id, contract_id)
);

-- Tệp tải lên (cổng Storage giả lập lưu trong CSDL; thay bằng object storage thật ở giai đoạn cuối).
CREATE TABLE files (
  key          text PRIMARY KEY,
  owner_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename     text NOT NULL,
  content_type text NOT NULL,
  size         integer NOT NULL CHECK (size > 0),
  sha256       text NOT NULL,
  data         bytea NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX files_owner_idx ON files(owner_id);

-- ===== Mở rộng đợt 8: lưu mục, lời mời, mẫu báo giá, tùy chọn thông báo, mã giảm phí =====

CREATE TABLE saved_items (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('job','freelancer')),
  target_id  uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, target_id)
);

CREATE TABLE job_invites (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id        uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  freelancer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message       text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, freelancer_id)
);
CREATE INDEX job_invites_freelancer_idx ON job_invites(freelancer_id, created_at DESC);

CREATE TABLE proposal_templates (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  freelancer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          text NOT NULL,
  body          text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX proposal_templates_owner_idx ON proposal_templates(freelancer_id);

-- Chỉ lưu các loại bị tắt/bật khác mặc định; không có dòng = bật.
CREATE TABLE notification_prefs (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type    text NOT NULL,
  enabled boolean NOT NULL,
  PRIMARY KEY (user_id, type)
);

CREATE TABLE fee_promos (
  code        text PRIMARY KEY CHECK (code ~ '^[A-Z0-9_-]{3,32}$'),
  discount_bps integer NOT NULL CHECK (discount_bps BETWEEN 1 AND 5000),
  max_uses    integer CHECK (max_uses > 0),
  used_count  integer NOT NULL DEFAULT 0,
  expires_at  timestamptz,
  first_contract_only boolean NOT NULL DEFAULT true,
  created_by  uuid REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (max_uses IS NULL OR used_count <= max_uses)
);
