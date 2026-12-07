-- 011: 독립 검수 1차 개선 — 보안·무결성 (운영 적용 전 로컬 복제 DB에서 검증, 되돌리기: 011_rollback.sql)
-- 내용
--  A. 관리자 세션 토큰: 브라우저에 비밀번호 대신 12시간짜리 토큰 보관. 기존 p_pass 인자에 토큰을 넣어도 통과 (하위 호환)
--  B. 리뷰 삭제 비밀번호 시도 제한: 리뷰 1건당 1시간에 실패 5회
--  C. 승인된 가게에만 리뷰·대표사진 등록, 쓰이지 않는 옛 add_review 실행 권한 회수
--  D. 메뉴 중복 방지: 가게별 '대소문자·공백 무시 이름' 고유 인덱스 + 같은 요청 안 중복 제거 + 동시 요청 충돌 무시
--  E. HOT 조회수: 같은 방문자는 가게별 하루(한국시간) 1회만
--  F. 관리 변경 기록(감사 로그): 가게·리뷰·메뉴의 수정·삭제와 가게 등록을 누가(관리자/일반) 했는지 남김
-- 모든 변경은 한 트랜잭션 (중간 실패 시 전부 취소)
begin;

-- ───────── A. 관리자 세션 토큰 ─────────
create table if not exists public.admin_sessions (
  token_hash text primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.admin_sessions enable row level security;
revoke all on public.admin_sessions from anon, authenticated;

-- p_pass 에 비밀번호 또는 'tok_' 로 시작하는 세션 토큰. 성공하면 이 트랜잭션 동안 app.actor='admin' (감사 로그용)
create or replace function public._admin_ok(p_pass text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean;
begin
  if (select count(*) from admin_attempts a where not a.ok and a.at > now() - interval '10 minutes') >= 10 then
    raise exception '관리자 로그인 시도가 너무 많습니다. 10분 후 다시 시도하세요';
  end if;
  if left(coalesce(p_pass, ''), 4) = 'tok_' then
    v_ok := exists (select 1 from admin_sessions s
                     where s.token_hash = encode(digest(p_pass, 'sha256'), 'hex') and s.expires_at > now());
    if v_ok then perform set_config('app.actor', 'admin', true); return true; end if;  -- 정상 토큰은 시도 기록 생략
  else
    select s.pass_hash = crypt(coalesce(p_pass, ''), s.pass_hash) into v_ok from admin_secret s where s.id = 1;
    v_ok := coalesce(v_ok, false);
  end if;
  insert into admin_attempts(ok) values (v_ok);
  delete from admin_attempts a where a.at < now() - interval '1 day';
  if v_ok then perform set_config('app.actor', 'admin', true); end if;
  return v_ok;
end $$;
revoke all on function public._admin_ok(text) from public, anon, authenticated;

-- 로그인: 비밀번호가 맞으면 토큰을 돌려줌 (틀리면 null). 만료된 세션은 이때 정리
create or replace function public.admin_login2(p_pass text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare tok text;
begin
  if left(coalesce(p_pass, ''), 4) = 'tok_' then return null; end if;  -- 토큰으로 새 토큰 발급 불가
  if not _admin_ok(p_pass) then return null; end if;
  delete from admin_sessions where expires_at < now();
  tok := 'tok_' || encode(gen_random_bytes(32), 'hex');
  insert into admin_sessions(token_hash, expires_at) values (encode(digest(tok, 'sha256'), 'hex'), now() + interval '12 hours');
  return tok;
end $$;

create or replace function public.admin_logout(p_token text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from admin_sessions where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  return found;
end $$;

-- 비밀번호 변경은 현재 비밀번호로만 (토큰 불가), 변경 시 모든 세션 만료
create or replace function public.admin_change_password(p_pass text, p_new text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if left(coalesce(p_pass, ''), 4) = 'tok_' then raise exception '현재 비밀번호를 입력해 주세요'; end if;
  if not _admin_ok(p_pass) then return false; end if;
  if char_length(coalesce(p_new, '')) < 10 then raise exception '새 비밀번호는 10자 이상이어야 합니다'; end if;
  update admin_secret set pass_hash = crypt(p_new, gen_salt('bf')), updated_at = now() where id = 1;
  delete from admin_sessions;
  return true;
end $$;

revoke all on function public.admin_login2(text) from public;
revoke all on function public.admin_logout(text) from public;
grant execute on function public.admin_login2(text) to anon, authenticated;
grant execute on function public.admin_logout(text) to anon, authenticated;

-- ───────── B. 리뷰 삭제 시도 제한 ─────────
create table if not exists public.review_delete_attempts (
  review_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists review_delete_attempts_idx on public.review_delete_attempts (review_id, at);
alter table public.review_delete_attempts enable row level security;
revoke all on public.review_delete_attempts from anon, authenticated;

create or replace function public.delete_review(p_id uuid, p_password text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if (select count(*) from review_delete_attempts a where a.review_id = p_id and a.at > now() - interval '1 hour') >= 5 then
    raise exception '비밀번호를 여러 번 틀렸어요. 1시간 후 다시 시도하거나 관리자에게 요청해 주세요';
  end if;
  delete from reviews where id = p_id and password_hash = crypt(p_password, password_hash);
  get diagnostics n = row_count;
  if n = 0 then
    insert into review_delete_attempts(review_id) values (p_id);   -- 실패만 기록 (함수가 false 로 끝나므로 기록이 남음)
  else
    delete from review_delete_attempts where review_id = p_id;
  end if;
  delete from review_delete_attempts a where a.at < now() - interval '1 day';
  return n > 0;
end $$;

-- ───────── C. 승인 상태 확인 · 옛 함수 권한 회수 ─────────
create or replace function public.add_review2(
  p_restaurant_id uuid, p_nickname text, p_rating int, p_comment text, p_visit_purpose text, p_password text,
  p_photo_url text, p_photo_thumb text
) returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare new_id uuid;
  base text := 'https://mjuamaqrynqdciwpcyje.supabase.co/storage/v1/object/public/photos/uploads/';
begin
  if not exists (select 1 from restaurants where id = p_restaurant_id and status = 'approved') then
    raise exception '가게를 찾을 수 없습니다';
  end if;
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

create or replace function public.set_photo_if_empty(p_id uuid, p_url text, p_thumb text, p_by text)
returns boolean language plpgsql security definer set search_path = public as $$
declare base text := 'https://mjuamaqrynqdciwpcyje.supabase.co/storage/v1/object/public/photos/uploads/';
begin
  if left(p_url, length(base)) <> base or left(p_thumb, length(base)) <> base then
    raise exception '허용되지 않은 사진 주소입니다';
  end if;
  update restaurants set photo_url = p_url, photo_thumb_url = p_thumb, photo_by = left(nullif(trim(p_by), ''), 20)
   where id = p_id and photo_url is null and status = 'approved';
  return found;
end $$;

-- 앱은 add_review2 만 사용. 옛 add_review 는 승인 확인·사진 검사가 없으므로 외부 실행 차단 (함수 자체는 되돌리기 쉽게 남김)
revoke execute on function public.add_review(uuid, text, int, text, text, text) from anon, authenticated, public;

-- ───────── D. 메뉴 중복 방지 ─────────
-- 2026-12-07 운영 데이터 999건 중 정규화 이름 중복 0건 확인 후 적용
create unique index if not exists menu_items_restaurant_name_uniq
  on public.menu_items (restaurant_id, lower(regexp_replace(name, '\s+', '', 'g')));

create or replace function public.add_menu_items(p_restaurant_id uuid, p_items jsonb, p_by text)
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from restaurants where id = p_restaurant_id and status = 'approved') then
    raise exception '가게를 찾을 수 없습니다';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 40 then
    raise exception '메뉴는 한 번에 1~40개까지 넣을 수 있어요';
  end if;
  -- 같은 가게에 대한 동시 요청은 차례로 처리 (150개 한도 계산이 겹치지 않도록)
  perform pg_advisory_xact_lock(hashtext('menu:' || p_restaurant_id::text));
  if (select count(*) from menu_items where restaurant_id = p_restaurant_id) + jsonb_array_length(p_items) > 150 then
    raise exception '이 가게의 메뉴가 너무 많아요 (최대 150개)';
  end if;
  if (select count(*) from menu_items where created_at > now() - interval '1 minute') > 120 then
    raise exception '잠시 후 다시 시도해 주세요';
  end if;
  insert into menu_items (restaurant_id, name, price, note, is_signature, created_by)
  select distinct on (lower(regexp_replace(nm, '\s+', '', 'g')))           -- 같은 요청 안 중복: 처음 나온 것만
         p_restaurant_id, nm,
         case when (x->>'price') ~ '^\d{1,8}$' then (x->>'price')::int end,
         left(nullif(trim(x->>'note'), ''), 40),
         coalesce((x->>'sig')::boolean, false),
         left(nullif(trim(p_by), ''), 20)
  from jsonb_array_elements(p_items) with ordinality as t(x, i)
  cross join lateral (select left(trim(regexp_replace(coalesce(x->>'name', ''), '[\u200B-\u200D\u2060\uFEFF\u00AD]', '', 'g')), 40) as nm) c
  where nm ~ '[가-힣A-Za-z0-9]'
  order by lower(regexp_replace(nm, '\s+', '', 'g')), i
  on conflict (restaurant_id, (lower(regexp_replace(name, '\s+', '', 'g')))) do nothing;  -- 이미 있는 메뉴·동시 요청
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.admin_update_menu_item(p_pass text, p_id uuid, p_name text, p_price integer, p_note text, p_sig boolean)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return false; end if;
  update menu_items set name = left(trim(p_name), 40), price = p_price, note = left(nullif(trim(p_note), ''), 40), is_signature = coalesce(p_sig, false)
   where id = p_id;
  return found;
exception when unique_violation then
  raise exception '같은 이름의 메뉴가 이미 있어요';
end $$;

-- ───────── E. HOT 조회수: 방문자·가게·날짜(한국시간)당 1회 ─────────
create or replace function public.hot_stats()
returns table(restaurant_id uuid, views7 integer, reviews14 integer)
language sql stable security definer set search_path = public as $$
  with v as (
    select e.restaurant_id, count(distinct (e.visitor, (e.at at time zone 'Asia/Seoul')::date))::int as n from events e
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
$$;

-- ───────── F. 감사 로그 ─────────
create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,               -- 'admin' (관리자 인증을 거친 변경) / 'public' (일반 사용자 기능)
  action text not null,              -- INSERT / UPDATE / DELETE
  table_name text not null,
  row_id uuid,
  old_row jsonb,                     -- 수정·삭제 전 값 (비밀번호 해시 제외)
  changed jsonb                      -- 수정: 바뀐 칸만, 등록: 전체
);
create index if not exists admin_audit_at_idx on public.admin_audit (at desc);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;

create or replace function public._audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; diff jsonb;
begin
  o := case when tg_op <> 'INSERT' then to_jsonb(old) - 'password_hash' end;
  n := case when tg_op <> 'DELETE' then to_jsonb(new) - 'password_hash' end;
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(k, n->k), '{}') into diff from jsonb_object_keys(n) k where n->k is distinct from o->k;
    if diff = '{}' then return new; end if;
  else
    diff := n;
  end if;
  insert into admin_audit(actor, action, table_name, row_id, old_row, changed)
  values (coalesce(nullif(current_setting('app.actor', true), ''), 'public'), tg_op, tg_table_name,
          coalesce((n->>'id')::uuid, (o->>'id')::uuid), o, diff);
  return coalesce(new, old);
end $$;
revoke all on function public._audit() from public, anon, authenticated;

drop trigger if exists audit_restaurants on public.restaurants;
create trigger audit_restaurants after insert or update or delete on public.restaurants for each row execute function public._audit();
drop trigger if exists audit_reviews on public.reviews;
create trigger audit_reviews after update or delete on public.reviews for each row execute function public._audit();
drop trigger if exists audit_menu_items on public.menu_items;
create trigger audit_menu_items after update or delete on public.menu_items for each row execute function public._audit();
drop trigger if exists audit_menu_photos on public.menu_photos;
create trigger audit_menu_photos after update or delete on public.menu_photos for each row execute function public._audit();

-- 관리자 화면용: 최근 변경 기록
create or replace function public.admin_audit_list(p_pass text, p_limit int default 100)
returns setof public.admin_audit language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _admin_ok(p_pass) then return; end if;
  return query select * from admin_audit order by at desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;
revoke all on function public.admin_audit_list(text, int) from public;
grant execute on function public.admin_audit_list(text, int) to anon, authenticated;

commit;
