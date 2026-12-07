-- 012: HQ 좌표를 정확한 주소(인천 서해구 에코로 132)로 수정 — 앱 lib/config.ts 와 같은 값
-- 영향: 가게 등록 시 'HQ 반경 10km' 확인에만 쓰임. 기존 가게 중 가장 먼 곳이 5.7km라 기존 데이터에는 영향 없음.
-- 되돌리기: 아래 숫자를 37.5547 / 126.6268 로 바꿔 다시 실행
create or replace function public.km_from_hq(lat double precision, lng double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 6371 * asin(sqrt(
    power(sin(radians(lat - 37.55315) / 2), 2) +
    cos(radians(37.55315)) * cos(radians(lat)) * power(sin(radians(lng - 126.62571) / 2), 2)
  ));
$$;
