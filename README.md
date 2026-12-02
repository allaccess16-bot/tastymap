# 청라 맛집지도 🍽

하나금융그룹 청라 HQ 반경 10km 맛집을 지도에 모아 두고, 동료들이 **별점 + 댓글**로 함께 평가하는 페이지입니다.
점심·회식은 물론, 감사 대응이나 VIP 접대 때 데려갈 식당도 평가를 근거로 고를 수 있습니다.

- **스택**: Next.js 14 (App Router) · Leaflet + OpenStreetMap(HOT 스타일 타일, 소프트 필터) · Supabase (Postgres + RLS) · Vercel
- **주요 기능**
  - 🎡 놀이공원 가이드맵 스타일: 존(HQ 스테이션·코스트코 마켓·정서진 선셋·호수공원 레이크·커낼웨이 스트리트 등) 영역과 간판, 번호가 붙은 스티커 핀
  - 🗺️ 가이드맵 ↔ 상세지도 전환, HQ 마커 상시 표시(화면 밖이면 방향 안내)
  - 🚗 상세 화면의 **내비 입력용 주소**: 도로명+건물번호를 크게 표시하고 원터치 복사, 건물명·층·호수·지번·주차 정보 별도 표기
  - ⭐ **7점 만점** 별점 + 리뷰(닉네임·방문 목적·삭제용 비밀번호), 점수 분포 그래프
  - 🎰 **오늘 뭐 먹지?** 점심(예산·HQ 3.5km 이내)/저녁(가볍게·회식·접대) 추천 뽑기 — 평점 높은 곳이 더 잘 나옴
  - 🍽 음식 종류: 한식·중식·일식·양식·아시안·퓨전·분식/간편식·카페/디저트·주점/바 (+세부 종류)
  - 💰 금액대(1인): ₩ ~1만 / ₩₩ 1~2만 / ₩₩₩ 2~4만 / ₩₩₩₩ 4~7만 / ₩₩₩₩₩ 7만~
  - 🚗 HQ 출발 **점심시간(평일 11:30~13:00) 차량 예상 소요시간** — 목록·상세·추천·정렬에 반영
  - ⭐ 카카오맵 평점(5점) 참고 표시 — 관리자가 입력, 동료 평점(7점)과 별도
  - 🔐 관리자 모드: 리뷰 수정·삭제, 가게 정보 수정·삭제, 이동시간 재계산, 비밀번호 변경
  - 맛집 직접 추가(지도 클릭 또는 카카오 장소검색), 식당 공유 링크, Supabase 미설정 시 데모 모드

## 1. Supabase 설정

1. [supabase.com](https://supabase.com)에서 새 프로젝트 생성 (Region: Northeast Asia (Seoul) 권장)
2. **SQL Editor**에서 순서대로 실행
   1. `supabase/schema.sql` — 테이블, RLS, 집계 뷰, 리뷰 작성/삭제 함수
   2. `supabase/seed.sql` — 초기 맛집 22곳
   3. `supabase/migrations/002_drive_kakao_admin.sql`, `003_photos.sql` — 이동시간·카카오 평점 컬럼, 관리자 함수 (파일 상단 주석대로 관리자 비밀번호 설정)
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

## 대표 음식사진

- 사진이 없는 가게 상세에 **📷 대표 음식사진 올리기** — 다녀온 누구나 한 장 등록(비어 있을 때만). 이미 있으면 관리자만 교체·삭제
- 브라우저에서 1400px JPEG + 240px 정사각 썸네일로 줄여 Supabase Storage `photos/uploads/` 에 저장 → 목록·지도 핀·상세·공유 미리보기에 표시
- 카카오맵·네이버·블로그 사진은 저작권 문제로 자동 수집하지 않습니다
- 부적절한 사진은 관리자 → 가게 정보 수정 → **사진 내리기** (파일 자체 삭제는 Supabase 대시보드 Storage에서)

## 공유 · 확산

- **친구에게 공유**: 우상단 📤, 가게 상세의 ‘친구에게 공유’, 추천 뽑기 결과의 ‘같이 갈 사람?’
  - 모바일은 기기 공유 시트(카카오톡·문자 등), PC는 ‘메시지+링크 복사’ 후 메신저에 붙여넣기
  - 가게 링크(`/r/{id}`)는 카카오톡·슬랙 등에서 **가게 이름·평점·점심 차량 시간·주소가 들어간 미리보기 카드**로 보이고, 누르면 지도 상세가 바로 열림
- **QR 코드**: 공유 창에서 QR 표시·이미지 저장
- **A4 포스터**: `/poster`(앱 홍보), `/poster?r={id}`(가게 추천) — 엘리베이터·구내식당·탕비실 게시용, 인쇄/PDF 저장
- **홈 화면에 추가(PWA)**: 앱 아이콘으로 설치해 바로 실행
- 유입 경로는 링크의 `?from=share|qr|poster|pwa` 로 구분됩니다(Vercel Analytics 등을 붙이면 집계 가능)

## 관리자

- 화면 맨 아래 **관리자** → 비밀번호 입력. 로그인 상태는 브라우저 탭을 닫으면 풀립니다.
- 로그인하면 리뷰마다 **수정/삭제**, 가게 상세에 **가게 정보 수정**(카카오 평점·주소·좌표 등)과 **가게 삭제**가 나타납니다.
- 권한 확인은 전부 DB 함수(`admin_*`)에서 bcrypt 비밀번호로 검사합니다. 10분 안에 10번 틀리면 10분간 잠깁니다.
- 관리자 메뉴에서 비밀번호를 바꿀 수 있습니다(10자 이상).

## 점심시간 차량 이동시간

- 기본값은 **추정치**입니다: OSRM 도로 경로의 자유주행 시간 × 1.35 + 2분(신호·주차).
- 정확한 값: Vercel 환경변수에 `KAKAO_REST_KEY`(Kakao Developers 앱의 REST API 키, 카카오내비 API 사용 설정)를 넣고 재배포한 뒤
  관리자 메뉴 → **전체 다시 계산**. 카카오모빌리티 미래 운행정보 API로 다음 평일 11:30·12:15·13:00 출발 예측 시간을 평균해 저장합니다.
- 새로 추가된 가게는 상세 화면에서 즉석 추정치를 보여주고, 관리자 메뉴 **빈 항목만**으로 저장할 수 있습니다.

## 카카오맵 평점

카카오는 평점을 제공하는 공식 API가 없고 자동 수집(크롤링)을 금지하므로 자동으로 가져오지 않습니다.
관리자가 카카오맵에서 확인한 평점·리뷰 수·링크를 **가게 정보 수정**에서 입력하면 확인 날짜와 함께 "카카오맵 4.3/5"처럼 참고용으로 표시됩니다.

## 데이터 관리

- **초기 데이터 주의**: `data/seed.json`의 55곳은 다이닝코드·테이블링·식신·polle·당근·블로그 등 공개 자료에서 수집했습니다(2차로 33곳 추가: 아시안·이자카야·오마카세·국밥·정서진 한식뷔페·루원시티 등).
  19곳은 도로명 주소가 있고(호가화·구공화로·우사미는 미확인), 9곳은 OSM에서 건물 단위로 좌표를 확인했습니다(`location_verified=true`).
  나머지는 도로/권역 기준 대략 위치(점선 핀)이므로 Supabase **Table Editor**에서 보정하세요. 영업시간·전화·금액대는 오픈 전 확인을 권장합니다.
- 2026년 행정구역 개편으로 '서구'가 서해구·검단구로 나뉘었습니다. 시드 주소는 출처 표기(서구)를 따랐고, 내비에는 "도로명 + 건물번호"만 입력해도 검색됩니다.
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
