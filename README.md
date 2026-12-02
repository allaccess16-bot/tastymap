# 청라 맛집지도 🍽

하나금융그룹 청라 HQ 반경 10km 맛집을 지도에 모아 두고, 동료들이 **별점 + 댓글**로 함께 평가하는 페이지입니다.
점심·회식은 물론, 감사 대응이나 VIP 접대 때 데려갈 식당도 평가를 근거로 고를 수 있습니다.

- **스택**: Next.js 14 (App Router) · Leaflet + OpenStreetMap(HOT 스타일 타일, 소프트 필터) · Supabase (Postgres + RLS) · Vercel
- **주요 기능**
  - HQ 중심 10km 반경 지도, 권역(HQ·코스트코·정서진·호수공원·커낼웨이·검암·루원) 필터
  - 목적별 보기: 점심 / 회식 / 접대·VIP (VIP 추천·룸·"접대/감사" 방문 평가 기준)
  - 식당별 평균 별점·리뷰 수, 방문 목적별 집계, 거리·평점·리뷰순 정렬
  - 로그인 없이 닉네임 + 삭제용 비밀번호로 평가 작성/삭제 (비밀번호는 bcrypt 해시 저장, 클라이언트에 비공개)
  - 맛집 직접 추가 (지도 클릭 또는 카카오 장소검색), 10km 밖 등록 차단
  - 식당 단위 공유 링크 (`?r=<id>`), 카카오맵/네이버지도/길찾기 바로가기
  - Supabase 환경변수가 없으면 **데모 모드**(브라우저 저장)로 동작

## 1. Supabase 설정

1. [supabase.com](https://supabase.com)에서 새 프로젝트 생성 (Region: Northeast Asia (Seoul) 권장)
2. **SQL Editor**에서 순서대로 실행
   1. `supabase/schema.sql` — 테이블, RLS, 집계 뷰, 리뷰 작성/삭제 함수
   2. `supabase/seed.sql` — 초기 맛집 22곳
3. **Project Settings → API**에서 `Project URL`, `anon public` 키 복사

## 2. 로컬 실행

```bash
cp .env.example .env.local   # 값 채우기
npm install
npm run dev                  # http://localhost:3000
```

## 3. GitHub → Vercel 배포

```bash
git remote add origin https://github.com/<계정>/cheongna-food-map.git
git push -u origin main
```

1. [vercel.com/new](https://vercel.com/new) → GitHub 저장소 Import (Framework: Next.js 자동 인식)
2. Environment Variables에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (선택: `NEXT_PUBLIC_KAKAO_JS_KEY`) 입력
3. Deploy → 이후 `main`에 push하면 자동 배포

### (선택) 카카오 장소검색
맛집 추가 시 상호명으로 검색해 **정확한 좌표**를 넣으려면 [Kakao Developers](https://developers.kakao.com)에서 앱 생성 →
JavaScript 키 발급 → 플랫폼 > Web에 Vercel 도메인(및 `http://localhost:3000`) 등록 → `NEXT_PUBLIC_KAKAO_JS_KEY` 설정.
카카오 검색으로 지정한 위치는 `location_verified = true`로 저장됩니다.

## 데이터 관리

- **초기 데이터 주의**: `data/seed.json`의 22곳은 공개 블로그·맛집 매거진 등에서 수집했습니다. 대부분 정확한 도로명 주소가 없어
  권역 중심 기준 **대략 위치**(`location_verified=false`, 지도에서 점선 핀)로 찍혀 있습니다. Supabase **Table Editor**에서 `lat`/`lng`를 보정하고
  `location_verified`를 `true`로 바꿔 주세요. 영업 여부·가격도 오픈 전 한 번 확인을 권장합니다.
- 정서진·아라뱃길 권역은 검증된 식당 정보가 부족해 비워 두었습니다. 직원들이 직접 추가하도록 안내하세요.
- 부적절한 리뷰/식당은 Table Editor에서 삭제 (익명 사용자는 수정·삭제 권한 없음, 리뷰는 작성자 비밀번호로만 삭제).
- seed를 수정했다면 `npm run seed:sql`로 `supabase/seed.sql` 재생성.
- HQ 좌표를 바꾸려면 `NEXT_PUBLIC_HQ_LAT/LNG` 환경변수와 `schema.sql`의 `km_from_hq` 함수 값을 함께 수정.

## 보안 메모

사내 공유용 익명 구조라 URL을 아는 누구나 읽고 쓸 수 있습니다. 사내 인원으로 제한하려면 Supabase Auth(회사 메일 도메인 Magic Link)나
Vercel Password Protection을 추가하세요. 같은 닉네임으로 1분 내 연속 작성은 DB에서 막습니다.

## 구조

```
app/            layout, page, globals.css
components/     App(필터·목록), MapView(Leaflet), Detail(상세·리뷰), AddPlace(맛집 추가), Stars
lib/            config(HQ·권역·분류), data(Supabase/데모 데이터 계층), geo, types
data/seed.json  초기 맛집 데이터
supabase/       schema.sql, seed.sql
scripts/        gen-seed.mjs
```
