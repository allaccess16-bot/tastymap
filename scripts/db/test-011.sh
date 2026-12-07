#!/usr/bin/env bash
# 011 검증 전체 순서: 010까지 구성 → 백업 데이터 적재 → 011 적용 → 시나리오 테스트 → 되돌리기 → 010 지문과 같은지 → 다시 011 적용(재실행 안전)
# 사용 (postgres 사용자): bash scripts/db/test-011.sh backups/<날짜>
set -euo pipefail
cd "$(dirname "$0")/../.."
BK=${1:?백업 폴더}; DB=tastymap_t011
export PGOPTIONS="-c client_min_messages=warning"
P="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
bash scripts/db/build-local.sh $DB 10 >/dev/null
python3 scripts/db/load-backup.py "$BK" | $P
psql -X -At -d $DB -f scripts/db/fingerprint-summary.sql > /tmp/fp010.$$
echo "1) 데이터: $(psql -X -At -d $DB -c "select (select count(*) from restaurants)||'곳, 리뷰 '||(select count(*) from reviews)||', 메뉴 '||(select count(*) from menu_items)")"
$P < supabase/migrations/011_security_integrity.sql; echo "2) 011 적용 OK"
psql -X -At -v ON_ERROR_STOP=1 -d $DB < tests/db/011.test.sql | tail -1
echo "4) 데이터 보존: $(psql -X -At -d $DB -c "select (select count(*) from restaurants)||'곳, 리뷰 '||(select count(*) from reviews)||' (시나리오에서 1건 삭제), 메뉴 '||(select count(*) from menu_items)")"
$P < scripts/db/rollback/011_rollback.sql
psql -X -At -d $DB -f scripts/db/fingerprint-summary.sql > /tmp/fp-rb.$$
if diff /tmp/fp010.$$ /tmp/fp-rb.$$ >/dev/null; then echo "5) 되돌리기 후 구조 = 010 상태 OK"; else echo "5) 되돌리기 후 구조 차이:"; diff /tmp/fp010.$$ /tmp/fp-rb.$$; exit 1; fi
$P < supabase/migrations/011_security_integrity.sql; $P < supabase/migrations/011_security_integrity.sql; echo "6) 011 재적용·중복 적용 OK"
dropdb $DB; rm -f /tmp/fp010.$$ /tmp/fp-rb.$$
