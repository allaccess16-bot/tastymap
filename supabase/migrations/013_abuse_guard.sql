-- 013: 악의적 도배·훼손 방지 (로그인·접근 제한 없이, 이용 편의는 그대로)
-- 배경: 익명 이용자는 데이터를 지우거나 고칠 수 없음(리뷰 삭제는 작성자 비밀번호, 수정·삭제는 관리자만).
--       남은 위험은 '대량 추가'(리뷰·메뉴·사진 도배)와 '관리자 로그인 잠그기'.
-- 내용
--  A. 요청 전 검사(PostgREST pre-request): 쓰기 요청(POST 등)을 접속 IP별로 횟수 제한. 기능 함수 본문은 건드리지 않음
--  B. 사진 업로드 전체 한도: 1시간 60파일, 하루 200파일 (사진 1장 = 원본+썸네일 2파일)
--  C. 관리자 잠금 개선: 로그인된 관리자(토큰)는 잠금 영향 없음, 전체 잠금 기준 10회→30회 (IP별 제한이 따로 있음)
--  D. 쓰이지 않는 restaurants insert 정책 정리 (anon에 insert 권한이 없어 원래 효과 없음)
-- 되돌리기: scripts/db/rollback/013_rollback.sql
begin;

-- ───────── A. IP별 요청 횟수 제한 ─────────
create table if not exists public.rate_hits (
  id bigint generated always as identity primary key,
  ip text not null,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists rate_hits_ip_kind_at_idx on public.rate_hits (ip, kind, at desc);
create index if not exists rate_hits_kind_at_idx on public.rate_hits (kind, at desc);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated;

-- 한도표: kind, 10분 한도, 하루 한도 (IP별) / 전체 1시간 한도(null=없음)
create or replace function public._rate_rule(p_path text,
  out kind text, out per10 int, out perday int, out global1h int)
language sql immutable set search_path = '' as $$
  select r.kind, r.per10, r.perday, r.global1h from (values
    ('/rpc/add_review2',          'review',  5,  20,   60),
    ('/rpc/submit_restaurant',    'submit',  3,  10, null),
    ('/rpc/add_menu_items',       'menu',   10,  40,  120),
    ('/rpc/add_menu_photo',       'photo',   6,  24,   60),
    ('/rpc/set_photo_if_empty',   'photo',   6,  24,   60),
    ('/rpc/delete_review',        'delete', 10,  30, null),
    ('/rpc/admin_login2',         'login',  20,  60, null),
    ('/rpc/admin_login',          'login',  20,  60, null),
    ('/rpc/admin_change_password','login',  20,  60, null),
    ('/rpc/track_event',          'track', 300, 3000, null)
  ) as r(path, kind, per10, perday, global1h)
  where r.path = p_path
$$;

-- 요청마다 PostgREST가 먼저 부르는 함수. 읽기(GET/HEAD)와 한도표에 없는 경로는 그냥 통과.
-- 한도 초과만 오류로 막고, 이 함수 자체의 다른 문제(헤더 형식 등)는 요청을 막지 않음.
create or replace function public._req_guard()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_method text := current_setting('request.method', true);
  v_path text := current_setting('request.path', true);
  v_ip text; r record; n10 int; nday int; nglob int; v_over text;
begin
  if v_method is null or v_method in ('GET', 'HEAD', 'OPTIONS') or v_path is null then return; end if;
  begin
    select * into r from public._rate_rule(v_path);
    if r.kind is null then return; end if;
    v_ip := coalesce(nullif(trim(split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1)), ''), 'unknown');
    select count(*) filter (where h.at > now() - interval '10 minutes'), count(*)
      into n10, nday from public.rate_hits h
     where h.ip = v_ip and h.kind = r.kind and h.at > now() - interval '1 day';
    if r.global1h is not null then
      select count(*) into nglob from public.rate_hits h where h.kind = r.kind and h.at > now() - interval '1 hour';
    end if;
    if n10 >= r.per10 or nday >= r.perday or coalesce(nglob, 0) >= coalesce(r.global1h, 2147483647) then
      v_over := r.kind;
    else
      insert into public.rate_hits (ip, kind) values (v_ip, r.kind);
      if random() < 0.02 then delete from public.rate_hits h where h.at < now() - interval '1 day'; end if;
    end if;
  exception when others then
    return;  -- 검사 실패는 서비스 장애로 번지지 않게 통과
  end;
  if v_over = 'track' then
    raise exception using errcode = 'P0001', message = 'too many events';
  elsif v_over is not null then
    raise exception using errcode = 'P0001', message = '요청이 너무 많아요. 잠시 후 다시 시도해 주세요';
  end if;
end $$;
revoke all on function public._rate_rule(text) from public, anon, authenticated;
revoke all on function public._req_guard() from public;
grant execute on function public._req_guard() to anon, authenticated;

-- PostgREST에 등록 (Supabase 환경에만 있는 authenticator 역할이 있을 때)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    execute 'alter role authenticator set pgrst.db_pre_request = ''public._req_guard''';
    perform pg_notify('pgrst', 'reload config');
  end if;
end $$;

-- ───────── B. 사진 업로드 전체 한도 ─────────
create or replace function public._upload_quota_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from storage.objects o
           where o.bucket_id = 'photos' and o.created_at > now() - interval '1 hour') < 60
     and (select count(*) from storage.objects o
           where o.bucket_id = 'photos' and o.created_at > now() - interval '1 day') < 200
$$;
revoke all on function public._upload_quota_ok() from public;
grant execute on function public._upload_quota_ok() to anon, authenticated;

drop policy if exists "photos upload to uploads folder" on storage.objects;
create policy "photos upload to uploads folder" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'uploads'
              and lower(storage.extension(name)) = any (array['jpg', 'jpeg', 'webp'])
              and public._upload_quota_ok());

-- ───────── C. 관리자 잠금 개선 ─────────
create or replace function public._admin_ok(p_pass text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean;
begin
  -- 로그인된 관리자(정상 토큰)는 잠금과 무관하게 통과
  if left(coalesce(p_pass, ''), 4) = 'tok_' then
    v_ok := exists (select 1 from admin_sessions s
                     where s.token_hash = encode(digest(p_pass, 'sha256'), 'hex') and s.expires_at > now());
    if v_ok then perform set_config('app.actor', 'admin', true); return true; end if;
  end if;
  if (select count(*) from admin_attempts a where not a.ok and a.at > now() - interval '10 minutes') >= 30 then
    raise exception '관리자 로그인 시도가 너무 많습니다. 10분 후 다시 시도하세요';
  end if;
  if left(coalesce(p_pass, ''), 4) <> 'tok_' then
    select s.pass_hash = crypt(coalesce(p_pass, ''), s.pass_hash) into v_ok from admin_secret s where s.id = 1;
  end if;
  v_ok := coalesce(v_ok, false);
  insert into admin_attempts(ok) values (v_ok);
  delete from admin_attempts a where a.at < now() - interval '1 day';
  if v_ok then perform set_config('app.actor', 'admin', true); end if;
  return v_ok;
end $$;
revoke all on function public._admin_ok(text) from public, anon, authenticated;

-- ───────── D. 효과 없는 정책 정리 ─────────
drop policy if exists "add restaurants" on public.restaurants;

commit;
