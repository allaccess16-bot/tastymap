-- 003: 가게 대표사진 (Supabase Storage) — tastymap 프로젝트에는 적용 완료
-- 다른 프로젝트에 적용할 때는 set_photo_if_empty 의 base URL(프로젝트 ref)을 바꾸세요.

-- 사진 버킷: 공개 읽기, 3MB, JPEG/WEBP
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 3145728, array['image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 업로드: uploads/ 폴더, jpg/webp만 (덮어쓰기·삭제 정책 없음 → 불가)
drop policy if exists "photos upload to uploads folder" on storage.objects;
create policy "photos upload to uploads folder" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = 'uploads'
    and lower(storage.extension(name)) in ('jpg','jpeg','webp')
  );

alter table public.restaurants
  add column if not exists photo_url text check (photo_url ~ '/storage/v1/object/public/photos/uploads/[A-Za-z0-9._-]+$'),
  add column if not exists photo_thumb_url text check (photo_thumb_url ~ '/storage/v1/object/public/photos/uploads/[A-Za-z0-9._-]+$'),
  add column if not exists photo_by text check (char_length(photo_by) <= 20);

-- r.* 고정을 풀기 위해 집계 뷰 재생성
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

-- 대표사진이 비어 있을 때만 누구나 등록 (교체·삭제는 관리자 admin_update_restaurant)
create or replace function public.set_photo_if_empty(p_id uuid, p_url text, p_thumb text, p_by text)
returns boolean language plpgsql security definer set search_path = public as $$
declare base text := 'https://mjuamaqrynqdciwpcyje.supabase.co/storage/v1/object/public/photos/uploads/';
begin
  if left(p_url, length(base)) <> base or left(p_thumb, length(base)) <> base then
    raise exception '허용되지 않은 사진 주소입니다';
  end if;
  update restaurants set photo_url = p_url, photo_thumb_url = p_thumb, photo_by = left(nullif(trim(p_by), ''), 20)
   where id = p_id and photo_url is null;
  return found;
end $$;
revoke all on function public.set_photo_if_empty(uuid, text, text, text) from public;
grant execute on function public.set_photo_if_empty(uuid, text, text, text) to anon, authenticated;

-- admin_update_restaurant: 허용 필드에 photo_url, photo_thumb_url, photo_by 추가
do $$
declare src text;
begin
  select pg_get_functiondef('public.admin_update_restaurant(text,uuid,jsonb)'::regprocedure) into src;
  if src like '%photo_thumb_url%' then return; end if;
  src := replace(src, '''drive_min'',''drive_km'',''drive_source'',''drive_updated_at''];',
                      '''drive_min'',''drive_km'',''drive_source'',''drive_updated_at'',''photo_url'',''photo_thumb_url'',''photo_by''];');
  src := replace(src, '  where r.id = p_id;',
    '  where r.id = p_id;
  if found and (p ? ''photo_url'' or p ? ''photo_thumb_url'' or p ? ''photo_by'') then
    update restaurants r set
      photo_url = case when p ? ''photo_url'' then nullif(p->>''photo_url'','''') else r.photo_url end,
      photo_thumb_url = case when p ? ''photo_thumb_url'' then nullif(p->>''photo_thumb_url'','''') else r.photo_thumb_url end,
      photo_by = case when p ? ''photo_by'' then nullif(p->>''photo_by'','''') else r.photo_by end
    where r.id = p_id;
  end if;');
  execute src;
end $$;
