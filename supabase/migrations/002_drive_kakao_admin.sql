-- 002: 점심 차량 이동시간, 카카오맵 참고 평점, 관리자 권한
-- schema.sql → seed.sql 다음에 실행. (tastymap Supabase 프로젝트에는 적용 완료)
-- 실행 후 관리자 비밀번호 설정:
--   insert into public.admin_secret(id, pass_hash) values (1, extensions.crypt('새비밀번호', extensions.gen_salt('bf')))
--   on conflict (id) do update set pass_hash = excluded.pass_hash, updated_at = now();

alter table public.restaurants
  add column if not exists drive_min smallint check (drive_min between 0 and 240),
  add column if not exists drive_km numeric(5,1) check (drive_km between 0 and 99),
  add column if not exists drive_source text check (drive_source in ('kakao','estimate')),
  add column if not exists drive_updated_at timestamptz,
  add column if not exists kakao_rating numeric(2,1) check (kakao_rating between 0 and 5),
  add column if not exists kakao_review_count int check (kakao_review_count >= 0),
  add column if not exists kakao_place_url text check (kakao_place_url ~ '^https://(place\.)?map\.kakao\.com/'),
  add column if not exists kakao_checked_at date;

drop view if exists public.restaurant_stats;
create view public.restaurant_stats with (security_invoker = true) as
select r.*,
  coalesce(round(avg(v.rating)::numeric, 2), 0)::float8 as avg_rating,
  count(v.id)::int as review_count,
  count(v.id) filter (where v.visit_purpose in ('접대/VIP','감사대응'))::int as vip_votes
from public.restaurants r
left join public.reviews v on v.restaurant_id = r.id
group by r.id;
revoke all on public.restaurant_stats from anon, authenticated;
grant select on public.restaurant_stats to anon, authenticated;

create table if not exists public.admin_secret (
  id int primary key default 1 check (id = 1),
  pass_hash text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.admin_attempts (
  at timestamptz not null default now(),
  ok boolean not null
);
alter table public.admin_secret enable row level security;
alter table public.admin_attempts enable row level security;
revoke all on public.admin_secret from anon, authenticated;
revoke all on public.admin_attempts from anon, authenticated;

-- 잠금(10분 내 실패 10회)이면 예외, 비밀번호가 틀리면 false (실패 기록이 롤백되지 않도록)
create or replace function public._admin_ok(p_pass text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean;
begin
  if (select count(*) from admin_attempts a where not a.ok and a.at > now() - interval '10 minutes') >= 10 then
    raise exception '관리자 로그인 시도가 너무 많습니다. 10분 후 다시 시도하세요';
  end if;
  select s.pass_hash = crypt(coalesce(p_pass, ''), s.pass_hash) into v_ok from admin_secret s where s.id = 1;
  v_ok := coalesce(v_ok, false);
  insert into admin_attempts(ok) values (v_ok);
  delete from admin_attempts a where a.at < now() - interval '1 day';
  return v_ok;
end $$;
revoke all on function public._admin_ok(text) from public, anon, authenticated;

create or replace function public.admin_login(p_pass text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  return _admin_ok(p_pass);
end $$;

create or replace function public.admin_change_password(p_pass text, p_new text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  if char_length(coalesce(p_new, '')) < 10 then raise exception '새 비밀번호는 10자 이상이어야 합니다'; end if;
  update admin_secret set pass_hash = crypt(p_new, gen_salt('bf')), updated_at = now() where id = 1;
  return true;
end $$;

create or replace function public.admin_update_review(p_pass text, p_id uuid, p_rating int, p_comment text, p_nickname text, p_visit_purpose text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  update reviews set rating = p_rating, comment = trim(p_comment), nickname = trim(p_nickname),
    visit_purpose = nullif(p_visit_purpose, '') where id = p_id;
  return found;
end $$;

create or replace function public.admin_delete_review(p_pass text, p_id uuid)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  delete from reviews where id = p_id;
  return found;
end $$;

create or replace function public.admin_update_restaurant(p_pass text, p_id uuid, p jsonb)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare allowed text[] := array['name','category','subcategory','area','address','address_detail','jibun_address','address_note',
  'lat','lng','signature','price_level','meal_times','hours','phone','parking','description','tags','has_private_room',
  'good_for_vip','good_for_group','location_verified','kakao_rating','kakao_review_count','kakao_place_url','kakao_checked_at',
  'drive_min','drive_km','drive_source','drive_updated_at'];
  k text;
begin
  if not _admin_ok(p_pass) then return false; end if;
  for k in select jsonb_object_keys(p) loop
    if not (k = any(allowed)) then raise exception '수정할 수 없는 필드: %', k; end if;
  end loop;
  update restaurants r set
    name = coalesce(p->>'name', r.name),
    category = coalesce(p->>'category', r.category),
    subcategory = case when p ? 'subcategory' then nullif(p->>'subcategory','') else r.subcategory end,
    area = coalesce(p->>'area', r.area),
    address = case when p ? 'address' then nullif(p->>'address','') else r.address end,
    address_detail = case when p ? 'address_detail' then nullif(p->>'address_detail','') else r.address_detail end,
    jibun_address = case when p ? 'jibun_address' then nullif(p->>'jibun_address','') else r.jibun_address end,
    address_note = case when p ? 'address_note' then nullif(p->>'address_note','') else r.address_note end,
    lat = coalesce((p->>'lat')::float8, r.lat),
    lng = coalesce((p->>'lng')::float8, r.lng),
    signature = case when p ? 'signature' then nullif(p->>'signature','') else r.signature end,
    price_level = case when p ? 'price_level' then (p->>'price_level')::smallint else r.price_level end,
    meal_times = case when p ? 'meal_times' then array(select jsonb_array_elements_text(p->'meal_times')) else r.meal_times end,
    hours = case when p ? 'hours' then nullif(p->>'hours','') else r.hours end,
    phone = case when p ? 'phone' then nullif(p->>'phone','') else r.phone end,
    parking = case when p ? 'parking' then nullif(p->>'parking','') else r.parking end,
    description = case when p ? 'description' then nullif(p->>'description','') else r.description end,
    tags = case when p ? 'tags' then array(select jsonb_array_elements_text(p->'tags')) else r.tags end,
    has_private_room = coalesce((p->>'has_private_room')::boolean, r.has_private_room),
    good_for_vip = coalesce((p->>'good_for_vip')::boolean, r.good_for_vip),
    good_for_group = coalesce((p->>'good_for_group')::boolean, r.good_for_group),
    location_verified = coalesce((p->>'location_verified')::boolean, r.location_verified),
    kakao_rating = case when p ? 'kakao_rating' then (p->>'kakao_rating')::numeric else r.kakao_rating end,
    kakao_review_count = case when p ? 'kakao_review_count' then (p->>'kakao_review_count')::int else r.kakao_review_count end,
    kakao_place_url = case when p ? 'kakao_place_url' then nullif(p->>'kakao_place_url','') else r.kakao_place_url end,
    kakao_checked_at = case when p ? 'kakao_checked_at' then (p->>'kakao_checked_at')::date else r.kakao_checked_at end,
    drive_min = case when p ? 'drive_min' then (p->>'drive_min')::smallint else r.drive_min end,
    drive_km = case when p ? 'drive_km' then (p->>'drive_km')::numeric else r.drive_km end,
    drive_source = case when p ? 'drive_source' then nullif(p->>'drive_source','') else r.drive_source end,
    drive_updated_at = case when p ? 'drive_updated_at' then (p->>'drive_updated_at')::timestamptz else r.drive_updated_at end
  where r.id = p_id;
  return found;
end $$;

create or replace function public.admin_delete_restaurant(p_pass text, p_id uuid)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  delete from restaurants where id = p_id;
  return found;
end $$;

do $$
declare f text;
begin
  foreach f in array array['admin_login(text)','admin_change_password(text,text)',
    'admin_update_review(text,uuid,integer,text,text,text)','admin_delete_review(text,uuid)',
    'admin_update_restaurant(text,uuid,jsonb)','admin_delete_restaurant(text,uuid)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
