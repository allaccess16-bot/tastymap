-- 011 되돌리기: 011 적용 직전(마이그레이션 010까지) 상태로 복원. 데이터(가게·리뷰·메뉴·사진)는 건드리지 않음.
-- 주의: 감사 로그(admin_audit)·세션·삭제 시도 기록은 삭제됨. 필요하면 먼저 내보내기.
-- 함수 본문은 011 적용 전 DB에서 pg_get_functiondef 로 자동 추출 (scripts/db 참고)
begin;
drop trigger if exists audit_restaurants on public.restaurants;
drop trigger if exists audit_reviews on public.reviews;
drop trigger if exists audit_menu_items on public.menu_items;
drop trigger if exists audit_menu_photos on public.menu_photos;
drop function if exists public.admin_audit_list(text, int);
drop function if exists public._audit();
drop table if exists public.admin_audit;
drop function if exists public.admin_login2(text);
drop function if exists public.admin_logout(text);
drop table if exists public.admin_sessions;
drop table if exists public.review_delete_attempts;
drop index if exists public.menu_items_restaurant_name_uniq;
CREATE OR REPLACE FUNCTION public._admin_ok(p_pass text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.add_menu_items(p_restaurant_id uuid, p_items jsonb, p_by text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int;
begin
  if not exists (select 1 from restaurants where id = p_restaurant_id and status = 'approved') then
    raise exception '가게를 찾을 수 없습니다';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 40 then
    raise exception '메뉴는 한 번에 1~40개까지 넣을 수 있어요';
  end if;
  if (select count(*) from menu_items where restaurant_id = p_restaurant_id) + jsonb_array_length(p_items) > 150 then
    raise exception '이 가게의 메뉴가 너무 많아요 (최대 150개)';
  end if;
  if (select count(*) from menu_items where created_at > now() - interval '1 minute') > 120 then
    raise exception '잠시 후 다시 시도해 주세요';
  end if;
  insert into menu_items (restaurant_id, name, price, note, is_signature, created_by)
  select p_restaurant_id, nm,
         case when (x->>'price') ~ '^\d{1,8}$' then (x->>'price')::int end,
         left(nullif(trim(x->>'note'), ''), 40),
         coalesce((x->>'sig')::boolean, false),
         left(nullif(trim(p_by), ''), 20)
  from jsonb_array_elements(p_items) x
  cross join lateral (select left(trim(regexp_replace(coalesce(x->>'name', ''), '[​-‍⁠﻿­]', '', 'g')), 40) as nm) c
  where nm ~ '[가-힣A-Za-z0-9]'
    and not exists (select 1 from menu_items m where m.restaurant_id = p_restaurant_id and m.name = nm);
  get diagnostics n = row_count;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.add_review2(p_restaurant_id uuid, p_nickname text, p_rating integer, p_comment text, p_visit_purpose text, p_password text, p_photo_url text, p_photo_thumb text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare new_id uuid;
  base text := 'https://mjuamaqrynqdciwpcyje.supabase.co/storage/v1/object/public/photos/uploads/';
begin
  if char_length(coalesce(p_password, '')) < 4 then
    raise exception '삭제용 비밀번호는 4자 이상이어야 합니다';
  end if;
  if exists (select 1 from reviews where restaurant_id = p_restaurant_id and nickname = p_nickname
             and created_at > now() - interval '1 minute') then
    raise exception '잠시 후 다시 시도해 주세요';
  end if;
  if nullif(p_photo_url, '') is not null and (left(p_photo_url, length(base)) <> base or left(coalesce(p_photo_thumb, ''), length(base)) <> base) then
    raise exception '허용되지 않은 사진 주소입니다';
  end if;
  insert into reviews (restaurant_id, nickname, rating, comment, visit_purpose, password_hash, photo_url, photo_thumb_url)
  values (p_restaurant_id, trim(p_nickname), p_rating, trim(p_comment), nullif(p_visit_purpose, ''),
          crypt(p_password, gen_salt('bf')), nullif(p_photo_url, ''), nullif(p_photo_thumb, ''))
  returning id into new_id;
  if nullif(p_photo_url, '') is not null then
    update restaurants set photo_url = p_photo_url, photo_thumb_url = p_photo_thumb, photo_by = left(trim(p_nickname), 20)
     where id = p_restaurant_id and photo_url is null;
  end if;
  return new_id;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_change_password(p_pass text, p_new text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not _admin_ok(p_pass) then return false; end if;
  if char_length(coalesce(p_new, '')) < 10 then raise exception '새 비밀번호는 10자 이상이어야 합니다'; end if;
  update admin_secret set pass_hash = crypt(p_new, gen_salt('bf')), updated_at = now() where id = 1;
  return true;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_update_menu_item(p_pass text, p_id uuid, p_name text, p_price integer, p_note text, p_sig boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not _admin_ok(p_pass) then return false; end if;
  update menu_items set name = left(trim(p_name), 40), price = p_price, note = left(nullif(trim(p_note), ''), 40), is_signature = coalesce(p_sig, false)
   where id = p_id;
  return found;
end $function$;

CREATE OR REPLACE FUNCTION public.delete_review(p_id uuid, p_password text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare n int;
begin
  delete from reviews where id = p_id and password_hash = crypt(p_password, password_hash);
  get diagnostics n = row_count;
  return n > 0;
end $function$;

CREATE OR REPLACE FUNCTION public.hot_stats()
 RETURNS TABLE(restaurant_id uuid, views7 integer, reviews14 integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with v as (
    select e.restaurant_id, count(*)::int as n from events e
    where e.kind = 'place' and e.restaurant_id is not null and e.at > now() - interval '7 days'
    group by e.restaurant_id
  ), r as (
    select rv.restaurant_id, count(*)::int as n from reviews rv
    where rv.created_at > now() - interval '14 days'
    group by rv.restaurant_id
  )
  select coalesce(v.restaurant_id, r.restaurant_id), coalesce(v.n, 0), coalesce(r.n, 0)
  from v full outer join r on r.restaurant_id = v.restaurant_id
  join restaurants x on x.id = coalesce(v.restaurant_id, r.restaurant_id) and x.status = 'approved';
$function$;

CREATE OR REPLACE FUNCTION public.set_photo_if_empty(p_id uuid, p_url text, p_thumb text, p_by text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare base text := 'https://mjuamaqrynqdciwpcyje.supabase.co/storage/v1/object/public/photos/uploads/';
begin
  if left(p_url, length(base)) <> base or left(p_thumb, length(base)) <> base then
    raise exception '허용되지 않은 사진 주소입니다';
  end if;
  update restaurants set photo_url = p_url, photo_thumb_url = p_thumb, photo_by = left(nullif(trim(p_by), ''), 20)
   where id = p_id and photo_url is null;
  return found;
end $function$;

grant execute on function public.add_review(uuid, text, int, text, text, text) to anon, authenticated;
revoke all on function public._admin_ok(text) from public, anon, authenticated;
commit;
