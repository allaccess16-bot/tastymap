# 운영 문서: 백업·복구 · 오류 감시 · 외부 API 약관 · 인수인계

---

## 1. 백업과 복구

### 무엇을 어디에 백업하나
| 대상 | 방법 | 비고 |
|---|---|---|
| 가게·리뷰(공개 칸)·메뉴·메뉴사진 | `node scripts/backup-public.mjs backups/<YYYY-MM-DD>` | `.env.local`의 공개(anon) 키만 씁니다. 결과는 JSON이고, `backups/` 폴더는 git에서 제외됩니다. |
| 리뷰 삭제 비밀번호 해시, 관리자 비밀번호 해시, 알림 상태 | Supabase SQL 편집기에서 아래 SQL을 실행하고 결과를 `private.json`으로 저장 | **외부 공유 금지.** anon으로는 읽을 수 없습니다. |
| 방문 통계(events) | 필요할 때 SQL 편집기에서 CSV로 내보내기 | 분석용이라 이번 작업에서는 백업하지 않았습니다. |
| 사진 파일(Storage `photos/uploads/`) | Supabase 대시보드 > Storage에서 내려받기. 또는 service role 키로 `storage.from('photos').download()` | 현재 8파일입니다. anon 키로는 목록을 볼 수 없습니다. |
| DB 구조 | 저장소의 `supabase/schema.sql`과 `supabase/migrations/*.sql` | `npm run db:check`로 운영과 같은지 확인합니다. |

```sql
-- 비공개 데이터 내보내기 (SQL 편집기, 결과 JSON 복사)
select jsonb_build_object(
  'review_hashes', (select jsonb_agg(jsonb_build_object('id', id, 'h', password_hash)) from reviews),
  'admin_secret',  (select jsonb_agg(to_jsonb(s)) from admin_secret s),
  'notify_state',  (select jsonb_agg(to_jsonb(n)) from notify_state n),
  'storage',       (select jsonb_agg(jsonb_build_object('name', name, 'size', metadata->>'size')) from storage.objects where bucket_id = 'photos'));
```

- **주기**
  - DB 변경 전에는 반드시 백업합니다.
  - 평상시에는 월 1회를 권장합니다.
  - Supabase 무료 플랜에는 자동 백업과 시점 복구가 없습니다(추정 — 플랜 문서 확인 필요). 그래서 수동 백업이 유일한 복구 수단입니다.

### 복구 절차
1. **연습과 검증은 로컬에서 먼저 합니다** (운영에 손대지 않음).
   - `su postgres -c "bash scripts/db/build-local.sh tastymap_local"`
   - `python3 scripts/db/load-backup.py backups/<날짜> | su postgres -c "psql -d tastymap_local"`
   - 이 로더는 비밀번호 해시 대신 테스트용 값을 넣습니다.
2. **운영 부분 복구** (예: 실수로 가게 1곳 삭제)
   - 011 이후에는 감사 로그(`admin_audit.old_row`)에 지우기 전 값이 있습니다. 그 값으로 `insert`합니다.
   - 그 전이라면 백업 JSON에서 해당 행을 찾아 `json_populate_record`로 넣습니다.
3. **운영 전체 복구** (DB 손상)
   - 새 Supabase 프로젝트를 만듭니다.
   - `schema.sql`과 마이그레이션을 차례로 실행합니다.
   - `set_photo_if_empty`, `add_review2`, `add_menu_photo` 안의 프로젝트 주소를 바꿉니다.
   - 백업 JSON을 적재하고, 리뷰 해시는 `private.json`으로 `update`합니다.
   - 사진 파일을 다시 업로드합니다.
   - Vercel 환경변수를 바꿉니다.
   - 예상 소요: 반나절(추정).

### 코드·DB 되돌리기
| 대상 | 방법 |
|---|---|
| 코드 | Vercel > Deployments > 이전 배포 > **Instant Rollback** |
| DB 011 | `scripts/db/rollback/011_rollback.sql`을 SQL 편집기에서 실행합니다. 데이터는 그대로 두고 함수와 권한만 010으로 돌아갑니다. 감사 로그, 세션, 삭제 시도 기록은 삭제됩니다. |
| DB 012 | `supabase/migrations/012_hq_location.sql`의 좌표를 이전 값(37.5547, 126.6268)으로 바꿔 다시 실행합니다. 코드의 HQ 좌표(`lib/config.ts`)도 함께 되돌려야 합니다. |

---

## 2. 오류 감시

설계 문서 §4를 참고하세요. 현재는 다음 둘만 있습니다.
- Vercel 대시보드 로그
- 카톡 알림(조회·신규 등록)

**오류 알림은 없습니다.**

---

## 3. 의존성·외부 API 약관 검토

> 아래 약관 내용은 작성자가 알고 있는 공개 정책을 요약한 것입니다. **원문을 다시 확인해야 합니다(추정).** 특히 상업적 이용 여부는 회사 법무·IT 판단이 필요합니다.

| 서비스 | 쓰는 곳 | 주요 조건 (요약) | 현재 준수 | 위험·권고 |
|---|---|---|---|---|
| **Vercel Hobby** | 호스팅 | Hobby 플랜은 **개인·비상업 용도**로 제한됩니다. | **확인 필요** — 회사 내부 서비스 | **높음.** 회사 업무용이면 Pro($20/월)나 사내 인프라로 옮기는 것을 검토해야 합니다. |
| Supabase Free | DB·사진 | 일정 기간(약 1주) 활동이 없으면 프로젝트가 일시 중지됩니다. 용량은 DB 500MB, Storage 1GB 수준입니다. | 현재 사용량은 매우 작습니다. | 중간. 휴가철처럼 이용이 없으면 중지될 수 있습니다. 카톡 알림 작업이 평일마다 DB를 조회하므로 중지를 막는 효과가 있습니다(추정). |
| 카카오 로컬·모빌리티(내비) API | 가게 검색, 좌표, 이동시간 | 앱별 일일 호출 한도가 있습니다. 키는 서버에서만 사용합니다. | 키는 서버 전용입니다(확인). 이번에 캐시와 속도 제한을 추가했습니다. | 낮음. 한도 수치는 developers.kakao.com에서 확인이 필요합니다. |
| 카카오 우편번호 서비스 | 주소 입력 | 무료이며 별도 키가 필요 없습니다. | 준수 | 낮음 |
| OpenStreetMap 타일 | 지도 배경 | 대량 이용 금지, 출처 표기 필수, 사용 정책 준수 | 출처 표기 있음(화면 우하단) | 중간. 이용자가 늘면 유료 타일(MapTiler 등)이나 카카오 지도로 바꿔야 합니다. |
| Nominatim | 주소 좌표 (카카오 실패 시) | 초당 1회 이하, 식별 가능한 User-Agent, 대량 일괄 처리 금지 | **이번에 준수하도록 수정했습니다** (1.1초 간격, User-Agent 지정, 캐시) | 낮음 |
| OSRM 공개 데모 서버 | 이동시간 추정 (카카오 실패 시) | 데모용이라 이용 보장이 없고, 대량 이용은 자제해야 합니다. | 관리자가 수동으로 실행할 때만 씁니다(76곳). | 낮음~중간. 언제든 막힐 수 있습니다. 카카오가 1순위라 영향은 제한적입니다. |
| 웹폰트 (Google Fonts Jua, Pretendard jsDelivr) | 글꼴 | OFL 라이선스로 상업 이용 가능 | 준수 | 낮음 |
| npm 의존성 | — | MIT·ISC·Apache 등 허용 라이선스 위주(추정) | `npm audit` 0건 | `npx license-checker --summary`로 확인을 권장합니다. |

---

## 4. 인수인계 계획

### 계정과 소유권 (현재 → 권장)
| 자원 | 현재 소유 (추정) | 권장 |
|---|---|---|
| GitHub 저장소 | 작성자 개인 계정 | 회사 조직 계정으로 이전하거나 담당자 2인 이상에게 관리 권한 부여 |
| Vercel 프로젝트 | 개인 Hobby | 팀(Pro) 계정으로 이전 (§3 약관 문제와 함께) |
| Supabase 프로젝트 | 개인 계정 | 조직(Organization)에 담당자 2인 이상 초대 |
| 카카오 개발자 앱 | 개인 계정 | 앱 관리자로 담당자 추가 |
| 관리자 비밀번호 | 작성자 | 인계할 때 반드시 변경합니다. 011 이후에는 변경하면 모든 세션이 해제됩니다. |
| 도메인 | `tastymap.vercel.app` | 그대로 쓰거나 사내 도메인 연결 (QR 포스터 재인쇄 필요) |

### 카톡 알림 작업
- 현재 Claude Code 원격 세션에 묶인 **예약 작업**으로 동작합니다.
  - 일정: 평일 09:47~19:47, 2시간마다
  - 동작: DB 함수 `notify_check`를 호출하고, 작성자 본인 카카오톡 "나에게 보내기"로 보냅니다.
- **위험**: 이 세션이 종료·보관되거나 작성자 계정의 카카오 연결이 끊기면, 알림이 **조용히 멈춥니다.**
- 인계 방안 (택일)
  1. 담당자 계정에서 같은 예약 작업을 다시 만듭니다. 기존 작업은 중지합니다.
  2. Supabase `pg_cron`과 Edge Function으로 알림을 보냅니다. 카카오 "나에게 보내기"는 받는 사람의 OAuth 토큰이 필요하므로, 담당자의 카카오 토큰을 갱신하는 로직이 필요합니다. 또는 사내 메신저·메일 웹훅으로 바꿉니다.
- DB 쪽(`notify_check`, `notify_state`)은 그대로 다시 쓸 수 있습니다.

### 인계 점검표
- [ ] 저장소 `README`, `docs/` 열람, 로컬 실행(`npm ci && npm run dev`)
- [ ] `npm run lint && npm test && npm run build` 통과 확인
- [ ] `npm run db:check` 실행 (로컬 Postgres 필요)
- [ ] 백업 1회 실습 (§1), 로컬 복구 1회 실습
- [ ] 관리자 비밀번호 변경
- [ ] 각 서비스 계정 권한 이전 (위 표)
- [ ] 카톡 알림 작업 재생성 또는 대체
- [ ] 공휴일·회사 휴무일 목록 갱신 담당 지정 (매년 12월, `lib/holidays.ts`)
