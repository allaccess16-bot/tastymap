-- 004: 리뷰 사진 — tastymap 프로젝트에는 적용 완료 (003_photos.sql 다음)
alter table public.reviews
  add column if not exists photo_url text check (photo_url ~ '/storage/v1/object/public/photos/uploads/[A-Za-z0-9._-]+$'),
  add column if not exists photo_thumb_url text check (photo_thumb_url ~ '/storage/v1/object/public/photos/uploads/[A-Za-z0-9._-]+$');
grant select (photo_url, photo_thumb_url) on public.reviews to anon, authenticated;

-- 사진 포함 리뷰 작성 (기존 add_review 유지). 가게 대표사진이 비어 있으면 이 사진으로 채움
create or replace function public.add_review2(
  p_restaurant_id uuid, p_nickname text, p_rating int, p_comment text, p_visit_purpose text, p_password text,
  p_photo_url text, p_photo_thumb text
) returns uuid language plpgsql security definer set search_path = public, extensions as $$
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
end $$;
revoke all on function public.add_review2(uuid, text, int, text, text, text, text, text) from public;
grant execute on function public.add_review2(uuid, text, int, text, text, text, text, text) to anon, authenticated;

-- 관리자: 리뷰 사진만 내리기
create or replace function public.admin_clear_review_photo(p_pass text, p_id uuid)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  update reviews set photo_url = null, photo_thumb_url = null where id = p_id;
  return found;
end $$;
revoke all on function public.admin_clear_review_photo(text, uuid) from public;
grant execute on function public.admin_clear_review_photo(text, uuid) to anon, authenticated;
