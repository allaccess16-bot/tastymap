-- 청라 맛집지도 스키마 (Supabase SQL Editor에서 한 번 실행)
create extension if not exists pgcrypto with schema extensions;

-- HQ 기준 거리(km). HQ 좌표를 바꾸면 이 함수도 같이 수정하세요.
create or replace function public.km_from_hq(lat double precision, lng double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 6371 * asin(sqrt(
    power(sin(radians(lat - 37.5547) / 2), 2) +
    cos(radians(37.5547)) * cos(radians(lat)) * power(sin(radians(lng - 126.6268) / 2), 2)
  ));
$$;

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  category text not null check (category in ('한식','중식','일식','양식','아시안','퓨전','분식·간편식','카페·디저트','주점·바')),
  subcategory text check (char_length(subcategory) <= 30),
  area text not null default 'etc',
  address text check (char_length(address) <= 120),          -- 도로명 주소 (내비 입력용)
  address_detail text check (char_length(address_detail) <= 80), -- 층/호수
  jibun_address text check (char_length(jibun_address) <= 120),
  address_note text check (char_length(address_note) <= 120),  -- 주소 미확인 시 안내
  lat double precision not null,
  lng double precision not null,
  signature text check (char_length(signature) <= 120),
  price_level smallint check (price_level between 1 and 5),   -- 1인: ~1만/1~2만/2~4만/4~7만/7만~
  meal_times text[] not null default '{lunch,dinner}' check (meal_times <@ array['lunch','dinner']::text[]),
  hours text check (char_length(hours) <= 80),
  phone text check (char_length(phone) <= 20),
  parking text check (char_length(parking) <= 60),
  description text check (char_length(description) <= 500),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  has_private_room boolean not null default false,
  good_for_vip boolean not null default false,
  good_for_group boolean not null default false,
  location_verified boolean not null default false,
  source text,
  created_by text check (char_length(created_by) <= 20),
  created_at timestamptz not null default now(),
  constraint within_10km check (public.km_from_hq(lat, lng) <= 10.5)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  rating smallint not null check (rating between 1 and 7),  -- 7점 만점
  comment text not null check (char_length(comment) between 1 and 500),
  visit_purpose text check (visit_purpose in ('점심','회식','접대/VIP','감사대응','가족/개인')),
  password_hash text,
  created_at timestamptz not null default now()
);
create index if not exists reviews_restaurant_idx on public.reviews(restaurant_id, created_at desc);

-- 비밀번호 해시는 클라이언트에 노출하지 않도록 컬럼 권한 제한
revoke all on public.reviews from anon, authenticated;
grant select (id, restaurant_id, nickname, rating, comment, visit_purpose, created_at) on public.reviews to anon, authenticated;
revoke all on public.restaurants from anon, authenticated;
grant select on public.restaurants to anon, authenticated;
grant insert (name, category, subcategory, area, address, address_detail, jibun_address, address_note, lat, lng,
              signature, price_level, meal_times, hours, phone, parking, description, tags,
              has_private_room, good_for_vip, good_for_group, location_verified, created_by)
  on public.restaurants to anon, authenticated;

alter table public.restaurants enable row level security;
alter table public.reviews enable row level security;

drop policy if exists "read restaurants" on public.restaurants;
create policy "read restaurants" on public.restaurants for select using (true);
drop policy if exists "add restaurants" on public.restaurants;
create policy "add restaurants" on public.restaurants for insert with check (source is null);
drop policy if exists "read reviews" on public.reviews;
create policy "read reviews" on public.reviews for select using (true);
-- 리뷰 작성/삭제는 아래 RPC(security definer)로만 허용

-- 식당별 평점 집계 뷰
create or replace view public.restaurant_stats with (security_invoker = true) as
select r.*,
  coalesce(round(avg(v.rating)::numeric, 2), 0)::float8 as avg_rating,
  count(v.id)::int as review_count,
  count(v.id) filter (where v.visit_purpose in ('접대/VIP','감사대응'))::int as vip_votes
from public.restaurants r
left join public.reviews v on v.restaurant_id = r.id
group by r.id;
revoke all on public.restaurant_stats from anon, authenticated;
grant select on public.restaurant_stats to anon, authenticated;

-- 리뷰 작성 (삭제용 비밀번호 4자 이상)
create or replace function public.add_review(
  p_restaurant_id uuid, p_nickname text, p_rating int, p_comment text, p_visit_purpose text, p_password text
) returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare new_id uuid;
begin
  if char_length(coalesce(p_password, '')) < 4 then
    raise exception '삭제용 비밀번호는 4자 이상이어야 합니다';
  end if;
  -- 같은 닉네임 연속 도배 방지 (1분)
  if exists (select 1 from reviews where restaurant_id = p_restaurant_id and nickname = p_nickname
             and created_at > now() - interval '1 minute') then
    raise exception '잠시 후 다시 시도해 주세요';
  end if;
  insert into reviews (restaurant_id, nickname, rating, comment, visit_purpose, password_hash)
  values (p_restaurant_id, trim(p_nickname), p_rating, trim(p_comment), nullif(p_visit_purpose, ''),
          crypt(p_password, gen_salt('bf')))
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.delete_review(p_id uuid, p_password text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  delete from reviews where id = p_id and password_hash = crypt(p_password, password_hash);
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.add_review(uuid, text, int, text, text, text) from public;
revoke all on function public.delete_review(uuid, text) from public;
grant execute on function public.add_review(uuid, text, int, text, text, text) to anon, authenticated;
grant execute on function public.delete_review(uuid, text) to anon, authenticated;
