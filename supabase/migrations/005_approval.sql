-- 005: 맛집 등록 승인제 — tastymap 프로젝트에는 적용 완료
-- 익명 등록은 'pending'(비공개)으로 들어가고 관리자가 승인해야 공개. 관리자 로그인 상태 등록은 즉시 공개.
alter table public.restaurants add column if not exists status text not null default 'approved' check (status in ('pending','approved'));
alter table public.restaurants alter column status set default 'pending';
alter table public.restaurants add column if not exists submitted_note text check (char_length(submitted_note) <= 200);

-- 공개 조회는 승인된 가게만 (restaurant_stats 는 security_invoker 라 함께 적용)
alter policy "read restaurants" on public.restaurants using (status = 'approved');

-- 직접 INSERT 금지 → submit_restaurant 로만 등록
revoke insert on public.restaurants from anon, authenticated;

create or replace function public.submit_restaurant(p jsonb, p_pass text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare is_admin boolean := false; new_id uuid; st text;
begin
  if nullif(p_pass, '') is not null then is_admin := _admin_ok(p_pass); end if;
  if not is_admin and (select count(*) from restaurants where status = 'pending' and created_at > now() - interval '1 hour') >= 10 then
    raise exception '등록 신청이 많아 잠시 후 다시 시도해 주세요';
  end if;
  if exists (select 1 from restaurants where status = 'pending' and name = trim(p->>'name')) then
    raise exception '같은 이름의 가게가 이미 승인 대기 중이에요';
  end if;
  st := case when is_admin then 'approved' else 'pending' end;
  insert into restaurants (name, category, subcategory, area, address, address_detail, jibun_address, address_note, lat, lng,
    signature, price_level, meal_times, hours, phone, parking, description, tags, has_private_room, good_for_vip, good_for_group,
    location_verified, kakao_place_url, created_by, status)
  values (trim(p->>'name'), p->>'category', nullif(p->>'subcategory',''), coalesce(p->>'area','etc'),
    nullif(p->>'address',''), nullif(p->>'address_detail',''), nullif(p->>'jibun_address',''), null,
    (p->>'lat')::float8, (p->>'lng')::float8, nullif(p->>'signature',''), (p->>'price_level')::smallint,
    coalesce(array(select jsonb_array_elements_text(p->'meal_times')), '{lunch,dinner}'),
    nullif(p->>'hours',''), nullif(p->>'phone',''), nullif(p->>'parking',''), nullif(p->>'description',''),
    coalesce(array(select jsonb_array_elements_text(p->'tags')), '{}'),
    coalesce((p->>'has_private_room')::boolean, false), coalesce((p->>'good_for_vip')::boolean, false), coalesce((p->>'good_for_group')::boolean, false),
    coalesce((p->>'location_verified')::boolean, false), nullif(p->>'kakao_place_url',''), left(coalesce(nullif(trim(p->>'created_by'),''),'익명'), 20), st)
  returning id into new_id;
  return jsonb_build_object('id', new_id, 'status', st);
end $$;
revoke all on function public.submit_restaurant(jsonb, text) from public;
grant execute on function public.submit_restaurant(jsonb, text) to anon, authenticated;

create or replace function public.admin_list_pending(p_pass text)
returns setof public.restaurants language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return; end if;
  return query select * from restaurants where status = 'pending' order by created_at;
end $$;
create or replace function public.admin_decide_restaurant(p_pass text, p_id uuid, p_approve boolean)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  if p_approve then update restaurants set status = 'approved' where id = p_id and status = 'pending';
  else delete from restaurants where id = p_id and status = 'pending'; end if;
  return found;
end $$;
revoke all on function public.admin_list_pending(text) from public;
revoke all on function public.admin_decide_restaurant(text, uuid, boolean) from public;
grant execute on function public.admin_list_pending(text) to anon, authenticated;
grant execute on function public.admin_decide_restaurant(text, uuid, boolean) to anon, authenticated;
