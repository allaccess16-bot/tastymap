-- 008: 메뉴판 — 메뉴 항목(이름·가격) + 메뉴판 사진. 누구나 추가, 수정·삭제는 관리자
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  price int check (price between 0 and 10000000),
  note text check (char_length(note) <= 40),
  is_signature boolean not null default false,
  created_by text check (char_length(created_by) <= 20),
  created_at timestamptz not null default now()
);
create index if not exists menu_items_restaurant_idx on public.menu_items(restaurant_id);

create table if not exists public.menu_photos (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  photo_url text not null check (photo_url ~ '/storage/v1/object/public/photos/uploads/[A-Za-z0-9._-]+$'),
  photo_thumb_url text not null check (photo_thumb_url ~ '/storage/v1/object/public/photos/uploads/[A-Za-z0-9._-]+$'),
  created_by text check (char_length(created_by) <= 20),
  created_at timestamptz not null default now()
);
create index if not exists menu_photos_restaurant_idx on public.menu_photos(restaurant_id);

alter table public.menu_items enable row level security;
alter table public.menu_photos enable row level security;
drop policy if exists "menu items readable" on public.menu_items;
create policy "menu items readable" on public.menu_items for select to anon, authenticated using (true);
drop policy if exists "menu photos readable" on public.menu_photos;
create policy "menu photos readable" on public.menu_photos for select to anon, authenticated using (true);
revoke all on public.menu_items, public.menu_photos from anon, authenticated;
grant select on public.menu_items, public.menu_photos to anon, authenticated;

-- 메뉴 항목 여러 개 한 번에 추가: p_items = [{name, price, note, sig}]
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
  select p_restaurant_id, left(trim(x->>'name'), 40),
         case when (x->>'price') ~ '^\d{1,8}$' then (x->>'price')::int end,
         left(nullif(trim(x->>'note'), ''), 40),
         coalesce((x->>'sig')::boolean, false),
         left(nullif(trim(p_by), ''), 20)
  from jsonb_array_elements(p_items) x
  where char_length(trim(coalesce(x->>'name', ''))) between 1 and 40
    and not exists (select 1 from menu_items m where m.restaurant_id = p_restaurant_id and m.name = trim(x->>'name'));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.add_menu_items(uuid, jsonb, text) from public;
grant execute on function public.add_menu_items(uuid, jsonb, text) to anon, authenticated;

create or replace function public.add_menu_photo(p_restaurant_id uuid, p_url text, p_thumb text, p_by text)
returns uuid language plpgsql security definer set search_path = public as $$
declare base text := 'https://mjuamaqrynqdciwpcyje.supabase.co/storage/v1/object/public/photos/uploads/'; new_id uuid;
begin
  if left(p_url, length(base)) <> base or left(p_thumb, length(base)) <> base then
    raise exception '허용되지 않은 사진 주소입니다';
  end if;
  if not exists (select 1 from restaurants where id = p_restaurant_id and status = 'approved') then
    raise exception '가게를 찾을 수 없습니다';
  end if;
  if (select count(*) from menu_photos where restaurant_id = p_restaurant_id) >= 12 then
    raise exception '메뉴판 사진은 가게당 12장까지예요';
  end if;
  insert into menu_photos (restaurant_id, photo_url, photo_thumb_url, created_by)
  values (p_restaurant_id, p_url, p_thumb, left(nullif(trim(p_by), ''), 20)) returning id into new_id;
  return new_id;
end $$;
revoke all on function public.add_menu_photo(uuid, text, text, text) from public;
grant execute on function public.add_menu_photo(uuid, text, text, text) to anon, authenticated;

-- 관리자: 메뉴 항목 수정/삭제, 메뉴판 사진 삭제
create or replace function public.admin_update_menu_item(p_pass text, p_id uuid, p_name text, p_price int, p_note text, p_sig boolean)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  update menu_items set name = left(trim(p_name), 40), price = p_price, note = left(nullif(trim(p_note), ''), 40), is_signature = coalesce(p_sig, false)
   where id = p_id;
  return found;
end $$;
create or replace function public.admin_delete_menu(p_pass text, p_kind text, p_id uuid)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  if p_kind = 'photo' then delete from menu_photos where id = p_id; else delete from menu_items where id = p_id; end if;
  return found;
end $$;
revoke all on function public.admin_update_menu_item(text, uuid, text, int, text, boolean) from public;
revoke all on function public.admin_delete_menu(text, text, uuid) from public;
grant execute on function public.admin_update_menu_item(text, uuid, text, int, text, boolean) to anon, authenticated;
grant execute on function public.admin_delete_menu(text, text, uuid) to anon, authenticated;
