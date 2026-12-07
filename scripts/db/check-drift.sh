#!/usr/bin/env bash
# 저장소 SQL(schema.sql + migrations)로 만든 DB 구조가 운영 DB 지문(prod-fingerprint.txt)과 같은지 확인합니다.
# - 지문 파일 첫 줄의 'UPTO=NNN' 까지의 마이그레이션만 적용해서 비교 (아직 운영에 안 올린 마이그레이션은 제외)
# - 운영 지문 갱신: Supabase SQL 편집기(또는 MCP)에서 fingerprint-summary.sql 실행 → 결과로 파일 교체, UPTO 갱신
# 필요: 로컬 Postgres 16 (createdb/psql 권한). 사용: npm run db:check
set -euo pipefail
cd "$(dirname "$0")/../.."
FP=scripts/db/prod-fingerprint.txt
UPTO=$(grep -o 'UPTO=[0-9]*' "$FP" | head -1 | cut -d= -f2)
DB=tastymap_drift_$$
bash scripts/db/build-local.sh "$DB" "${UPTO:-999}" >/dev/null
trap 'dropdb --if-exists "$DB" 2>/dev/null' EXIT
psql -X -q -At -F'|' -d "$DB" -f scripts/db/fingerprint-summary.sql > /tmp/local-fp.$$
grep -v '^#' "$FP" | sort > /tmp/prod-fp.$$
sort /tmp/local-fp.$$ -o /tmp/local-fp.$$
if diff -u /tmp/prod-fp.$$ /tmp/local-fp.$$; then
  echo "OK: 저장소 SQL(마이그레이션 ${UPTO}까지) = 운영 DB 구조"
else
  echo "DRIFT: 위 종류가 다릅니다. scripts/db/fingerprint.sql 로 두 DB의 상세 목록을 비교하세요." >&2
  exit 1
fi
