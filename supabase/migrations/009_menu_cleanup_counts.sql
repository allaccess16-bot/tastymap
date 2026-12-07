-- 009: 메뉴 정리 + 관리자 '메뉴 미등록 가게' 점검용 집계
-- 1) 붙여넣기로 잘못 들어간 항목 정리: 보이지 않는 문자만 있는 이름, 가격 없는 분류 제목(탕류·튀김류·계절메뉴 …)
delete from public.menu_items
 where name !~ '[가-힣A-Za-z0-9]'
    or (price is null and (name ~ '^.{0,10}(류|메뉴)$' or name ~ '^.{0,12}\s및\s.{0,8}$'
        or name in ('음료','주류','사이드','식사','안주','세트','단품','코스','디저트','기타','추가','토핑')));

-- 2) 같은 입력이 다시 들어오지 않게: 보이지 않는 문자 제거 + 글자 없는 이름 거부
create or replace function public.add_menu_items(p_restaurant_id uuid, p_items jsonb, p_by text)
returns int language plpgsql security definer set search_path = public as $$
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
end $$;
revoke all on function public.add_menu_items(uuid, jsonb, text) from public;
grant execute on function public.add_menu_items(uuid, jsonb, text) to anon, authenticated;

-- 3) 가게별 메뉴 수·사진 수 (PostgREST 1000행 제한을 피하려고 서버에서 집계)
create or replace function public.menu_counts()
returns table(restaurant_id uuid, items int, photos int, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id,
         (select count(*)::int from menu_items m where m.restaurant_id = r.id),
         (select count(*)::int from menu_photos p where p.restaurant_id = r.id),
         greatest((select max(created_at) from menu_items m where m.restaurant_id = r.id),
                  (select max(created_at) from menu_photos p where p.restaurant_id = r.id))
  from restaurants r where r.status = 'approved';
$$;
revoke all on function public.menu_counts() from public;
grant execute on function public.menu_counts() to anon, authenticated;
