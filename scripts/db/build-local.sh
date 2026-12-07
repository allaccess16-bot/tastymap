#!/usr/bin/env bash
# 저장소의 SQL만으로 로컬 Postgres에 DB를 다시 만듭니다. 사용: scripts/db/build-local.sh [DB이름] [마지막 마이그레이션 번호]
set -euo pipefail
DB=${1:-tastymap_local}; UPTO=${2:-999}
cd "$(dirname "$0")/../.."
export PGOPTIONS="-c client_min_messages=warning"
PSQL="psql -v ON_ERROR_STOP=1 -q -X"
dropdb --if-exists "$DB" 2>/dev/null || true; createdb "$DB"
$PSQL -d "$DB" -f scripts/db/supabase-shim.sql
$PSQL -d "$DB" -f supabase/schema.sql
for f in supabase/migrations/*.sql; do
  n=$(basename "$f" | cut -c1-3); [ "$((10#$n))" -le "$UPTO" ] || continue
  $PSQL -d "$DB" -f "$f"
done
echo "built $DB (migrations <= $UPTO)"
