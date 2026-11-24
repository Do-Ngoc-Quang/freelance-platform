#!/usr/bin/env bash
# Chạy các bước kiểm tra (policy, backend, web, e2e) ngay trên máy; repo không còn workflow CI trên GitHub.
# Dùng:  scripts/ci-local.sh [policy] [backend] [web] [e2e] [e2e-full]   (mặc định: policy backend web)
# SKIP_PW_INSTALL=1 bỏ bước tải Chromium (khi máy đã có sẵn). Backend cần Postgres: đặt DATABASE_URL tới một CSDL THỬ (test sẽ TRUNCATE dữ liệu), hoặc để script
# tự dựng Postgres qua `docker compose up -d` (cổng 54322) nếu không có DATABASE_URL.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
steps=("$@"); [ ${#steps[@]} -eq 0 ] && steps=(policy backend web)
export JWT_SECRET="${JWT_SECRET:-ci-only-secret}"
ok=(); fail=()
LOG="${TMPDIR:-/tmp}/ci-local-backend.log"; PIDF="${TMPDIR:-/tmp}/ci-local-backend.pid"

need_db() {
  if [ -z "${DATABASE_URL:-}" ]; then
    command -v docker >/dev/null || { echo "Cần DATABASE_URL hoặc Docker để dựng Postgres"; return 1; }
    docker compose up -d >/dev/null
    export DATABASE_URL="postgres://postgres:postgres@localhost:54322/postgres"
    for _ in $(seq 1 30); do pg_isready -q -d "$DATABASE_URL" 2>/dev/null && break; sleep 1; done
    echo "Dùng Postgres của docker compose: $DATABASE_URL"
  fi
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c 'SELECT 1' >/dev/null
}
load_schema() {
  # Nạp lại schema sạch để khớp CI (CSDL mới mỗi lần chạy).
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c 'DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;' >/dev/null
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$ROOT/db/schema.sql"
}

run_policy()  { node scripts/policy/check-kill-switch.mjs && node --test scripts/policy/classify.test.mjs; }
run_backend() { need_db && load_schema && (cd backend && npm ci --silent && npx tsc --noEmit -p . && npm test); }
run_web()     { (cd web && npm ci --silent && npm run tokens && npm run lint:raw && npm run typecheck && npm test && npm run build); }
pw_install()  { [ -n "${SKIP_PW_INSTALL:-}" ] || npx playwright install chromium >/dev/null; }  # SKIP_PW_INSTALL=1 nếu đã có trình duyệt
run_e2e()     { (cd web && pw_install && CI=true npm run e2e); }
run_e2e-full() {
  need_db && load_schema
  (cd backend && npm ci --silent && npm run build)
  (cd web && npm ci --silent && pw_install)
  (cd backend && CORS_ORIGIN=http://localhost:3100 OUTBOX_WORKER_INTERVAL_MS=1000 node dist/main.js > "$LOG" 2>&1 & echo $! > "$PIDF")
  trap 'kill "$(cat "$PIDF")" 2>/dev/null || true; rm -f "$PIDF"' RETURN
  for _ in $(seq 1 30); do curl -sf http://localhost:3000/openapi.json >/dev/null && break; sleep 1; done
  (cd backend && npm run seed) && (cd web && CI=true npm run e2e:full) || { tail -n 100 "$LOG"; return 1; }
}

for s in "${steps[@]}"; do
  echo; echo "=== $s ==="
  if "run_$s"; then ok+=("$s"); else fail+=("$s"); fi
done
echo; echo "Đạt: ${ok[*]:-không có}"; echo "Lỗi: ${fail[*]:-không có}"
[ ${#fail[@]} -eq 0 ]
